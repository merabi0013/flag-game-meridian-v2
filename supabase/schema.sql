-- Meridian database for Supabase. Paste this whole file into the SQL Editor and run it once.
-- Safe to run again after changes.
--
-- Security model: the browser only holds the publishable key, so every rule is
-- enforced here: explicit grants, row level security, and checked functions.

-- ---------- Tables ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default 'Player',
  is_admin boolean not null default false,
  status text not null default 'active' check (status in ('active', 'disabled')),
  created_at timestamptz not null default now()
);

create table if not exists public.games (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  category_id text not null check (char_length(category_id) between 1 and 64),
  difficulty text not null check (difficulty in ('easy', 'normal', 'hard')),
  score int not null check (score >= 0),
  correct int not null check (correct >= 0),
  incorrect int not null check (incorrect >= 0),
  total_questions int not null check (total_questions between 1 and 300),
  best_streak int not null,
  duration_seconds int not null check (duration_seconds between 0 and 86400),
  reason text check (char_length(reason) <= 32),
  is_daily boolean not null default false,
  created_at timestamptz not null default now(),
  check (correct + incorrect <= total_questions),
  check (best_streak between 0 and correct),
  check (score <= correct * 150)
);
create index if not exists games_user on public.games (user_id);
create index if not exists games_board on public.games (category_id, difficulty, total_questions);

create table if not exists public.daily_results (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  date date not null,
  score int not null,
  correct int not null check (correct between 0 and 10),
  best_streak int not null,
  duration_seconds int not null check (duration_seconds between 0 and 172800),
  created_at timestamptz not null default now(),
  primary key (user_id, date),
  check (best_streak between 0 and correct),
  check (score between 0 and correct * 150)
);
create index if not exists daily_date on public.daily_results (date);

create table if not exists public.multiplayer_games (
  id bigint generated always as identity primary key,
  host_user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  category_id text not null check (char_length(category_id) between 1 and 64),
  difficulty text not null check (difficulty in ('easy', 'normal', 'hard')),
  total_questions int not null check (total_questions between 1 and 300),
  guessing_order text not null check (guessing_order in ('written', 'randomized')),
  players jsonb not null check (
    jsonb_typeof(players) = 'array' and jsonb_array_length(players) >= 2
    and octet_length(players::text) <= 200000),
  created_at timestamptz not null default now()
);
create index if not exists multiplayer_host on public.multiplayer_games (host_user_id);

create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  admin_id uuid not null,
  action text not null,
  target_user_id uuid,
  summary text,
  created_at timestamptz not null default now()
);

-- ---------- A profile for every new sign-in ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name) values (
    new.id,
    left(coalesce(
      nullif(new.raw_user_meta_data -> 'custom_claims' ->> 'global_name', ''),
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.raw_user_meta_data ->> 'name', ''),
      'Player'), 40))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Helpers ----------
create or replace function public.is_active() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = auth.uid() and status = 'active') $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = auth.uid() and is_admin and status = 'active') $$;

-- ---------- Grants and row level security ----------
alter table public.profiles enable row level security;
alter table public.games enable row level security;
alter table public.daily_results enable row level security;
alter table public.multiplayer_games enable row level security;
alter table public.admin_audit_log enable row level security;

revoke all on public.profiles, public.games, public.daily_results,
  public.multiplayer_games, public.admin_audit_log from anon, authenticated;

grant select on public.profiles to authenticated;
grant select on public.games, public.daily_results, public.multiplayer_games to authenticated;
-- Only these columns can be written: owner and timestamps are set by the database.
grant insert (category_id, difficulty, score, correct, incorrect, total_questions,
  best_streak, duration_seconds, reason, is_daily) on public.games to authenticated;
grant insert (date, score, correct, best_streak, duration_seconds) on public.daily_results to authenticated;
grant insert (category_id, difficulty, total_questions, guessing_order, players)
  on public.multiplayer_games to authenticated;

drop policy if exists own_profile on public.profiles;
create policy own_profile on public.profiles for select to authenticated using (id = auth.uid());

drop policy if exists read_own on public.games;
create policy read_own on public.games for select to authenticated using (user_id = auth.uid());
drop policy if exists add_own on public.games;
create policy add_own on public.games for insert to authenticated
  with check (user_id = auth.uid() and public.is_active());

drop policy if exists read_own on public.daily_results;
create policy read_own on public.daily_results for select to authenticated using (user_id = auth.uid());
drop policy if exists add_own on public.daily_results;
create policy add_own on public.daily_results for insert to authenticated
  with check (
    user_id = auth.uid() and public.is_active()
    -- Today, or yesterday for a round finished just before midnight (UTC).
    and date between (now() at time zone 'utc')::date - 1 and (now() at time zone 'utc')::date);

drop policy if exists read_own on public.multiplayer_games;
create policy read_own on public.multiplayer_games for select to authenticated using (host_user_id = auth.uid());
drop policy if exists add_own on public.multiplayer_games;
create policy add_own on public.multiplayer_games for insert to authenticated
  with check (host_user_id = auth.uid() and public.is_active());

-- ---------- Leaderboards: display names only, never ids or emails ----------
create or replace function public.leaderboard_daily(p_period text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with d as (select (now() at time zone 'utc')::date as today),
  totals as (
    select r.user_id, sum(r.score) as score, sum(r.correct) as correct,
           sum(r.duration_seconds) as seconds, count(*) as days, min(r.created_at) as first
    from public.daily_results r, d
    where p_period = 'all'
       or r.date = case when p_period = 'yesterday' then d.today - 1 else d.today end
    group by r.user_id
  ),
  ranked as (
    select row_number() over (order by t.score desc, t.seconds, t.first) as rank,
           p.name, t.score, t.correct, t.seconds, t.days, coalesce(p.id = auth.uid(), false) as is_you
    from totals t join public.profiles p on p.id = t.user_id and p.status = 'active'
  ),
  rows as (
    select rank, is_you, jsonb_build_object('rank', rank, 'name', name, 'score', score,
      'correct', correct, 'durationSeconds', seconds, 'days', days, 'isYou', is_you) as j
    from ranked
  )
  select jsonb_build_object(
    'entries', coalesce((select jsonb_agg(j order by rank) from rows where rank <= 50), '[]'::jsonb),
    'you', (select j from rows where is_you),
    'total', (select count(*) from rows))
$$;

create or replace function public.leaderboard_solo(p_category text, p_difficulty text, p_questions int)
returns jsonb language sql stable security definer set search_path = '' as $$
  with best as (
    select distinct on (g.user_id) g.user_id, g.score, g.correct, g.duration_seconds, g.created_at
    from public.games g
    where not g.is_daily and g.category_id = p_category
      and g.difficulty = p_difficulty and g.total_questions = p_questions
    order by g.user_id, g.score desc, g.duration_seconds, g.created_at
  ),
  ranked as (
    select row_number() over (order by b.score desc, b.duration_seconds, b.created_at) as rank,
           p.name, b.score, b.correct, b.duration_seconds, coalesce(p.id = auth.uid(), false) as is_you
    from best b join public.profiles p on p.id = b.user_id and p.status = 'active'
  ),
  rows as (
    select rank, is_you, jsonb_build_object('rank', rank, 'name', name, 'score', score,
      'correct', correct, 'durationSeconds', duration_seconds, 'isYou', is_you) as j
    from ranked
  )
  select jsonb_build_object(
    'entries', coalesce((select jsonb_agg(j order by rank) from rows where rank <= 50), '[]'::jsonb),
    'you', (select j from rows where is_you),
    'total', (select count(*) from rows))
$$;

-- ---------- The signed-in player's statistics (row level security applies) ----------
create or replace function public.my_stats() returns jsonb
language sql stable security invoker set search_path = '' as $$
  with mine as (select * from public.games where user_id = auth.uid())
  select jsonb_build_object(
    'gamesPlayed', count(*),
    'questionsAnswered', coalesce(sum(total_questions), 0),
    'correct', coalesce(sum(correct), 0),
    'incorrect', coalesce(sum(incorrect), 0),
    'totalScore', coalesce(sum(score), 0),
    'bestScore', coalesce(max(score), 0),
    'bestStreak', coalesce(max(best_streak), 0),
    'categoryStats', coalesce((select jsonb_object_agg(category_id, jsonb_build_object('asked', a, 'correct', c))
      from (select category_id, sum(total_questions) as a, sum(correct) as c from mine group by category_id) x),
      '{}'::jsonb),
    'recentGames', coalesce((select jsonb_agg(jsonb_build_object('categoryId', category_id, 'difficulty', difficulty,
      'score', score, 'totalQuestions', total_questions, 'correct', correct, 'at', created_at) order by created_at desc)
      from (select * from mine order by created_at desc limit 15) y), '[]'::jsonb))
  from mine
$$;

-- ---------- Administration: list, pause, resume, delete ----------
create or replace function public.require_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Administrator access required' using errcode = '42501'; end if;
end $$;

create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return (select jsonb_build_object('totalUsers', count(*),
    'totalAdmins', count(*) filter (where is_admin),
    'disabledUsers', count(*) filter (where status = 'disabled')) from public.profiles);
end $$;

create or replace function public.admin_users(p_search text, p_page int, p_size int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  size int := least(greatest(coalesce(p_size, 20), 1), 100);
  page int := greatest(coalesce(p_page, 1), 1);
  term text := lower(left(trim(coalesce(p_search, '')), 100));
  total bigint;
  list jsonb;
begin
  perform public.require_admin();
  select count(*) into total from public.profiles p join auth.users u on u.id = p.id
    where term = '' or position(term in lower(p.name || ' ' || coalesce(u.email, ''))) > 0;
  select coalesce(jsonb_agg(row), '[]'::jsonb) into list from (
    select jsonb_build_object('id', p.id, 'name', p.name, 'email', u.email,
      'provider', u.raw_app_meta_data ->> 'provider', 'isAdmin', p.is_admin, 'status', p.status,
      'createdAt', p.created_at,
      'gamesPlayed', (select count(*) from public.games g where g.user_id = p.id)) as row
    from public.profiles p join auth.users u on u.id = p.id
    where term = '' or position(term in lower(p.name || ' ' || coalesce(u.email, ''))) > 0
    order by p.created_at desc limit size offset (page - 1) * size
  ) x;
  return jsonb_build_object('users', list, 'pagination', jsonb_build_object(
    'page', page, 'pageSize', size, 'total', total, 'totalPages', greatest(1, ceil(total::numeric / size))));
end $$;

create or replace function public.admin_set_status(p_user uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare who text;
begin
  perform public.require_admin();
  if p_status not in ('active', 'disabled') then raise exception 'Unknown status'; end if;
  if p_user = auth.uid() then raise exception 'You can''t pause your own account.'; end if;
  update public.profiles set status = p_status where id = p_user and status <> p_status returning name into who;
  if who is not null then
    insert into public.admin_audit_log (admin_id, action, target_user_id, summary) values (auth.uid(),
      case when p_status = 'disabled' then 'PAUSE_USER' else 'RESUME_USER' end, p_user,
      case when p_status = 'disabled' then 'Paused ' else 'Resumed ' end || who);
  end if;
end $$;

create or replace function public.admin_delete_user(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare who text;
begin
  perform public.require_admin();
  if p_user = auth.uid() then raise exception 'You can''t delete your own account.'; end if;
  select name into who from public.profiles where id = p_user;
  if who is null then raise exception 'User not found'; end if;
  delete from auth.users where id = p_user; -- profile and game history cascade
  insert into public.admin_audit_log (admin_id, action, target_user_id, summary)
    values (auth.uid(), 'DELETE_USER', p_user, 'Deleted ' || who || ' and their game history');
end $$;

create or replace function public.admin_audit(p_limit int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return (select jsonb_build_object('entries', coalesce(jsonb_agg(row), '[]'::jsonb)) from (
    select jsonb_build_object('id', l.id, 'action', l.action, 'summary', l.summary,
      'adminName', p.name, 'at', l.created_at) as row
    from public.admin_audit_log l left join public.profiles p on p.id = l.admin_id
    order by l.created_at desc, l.id desc limit least(greatest(coalesce(p_limit, 25), 1), 100)
  ) x);
end $$;

-- ---------- Who may call what ----------
revoke execute on function
  public.handle_new_user(), public.is_active(), public.is_admin(), public.require_admin(),
  public.leaderboard_daily(text), public.leaderboard_solo(text, text, int), public.my_stats(),
  public.admin_overview(), public.admin_users(text, int, int), public.admin_set_status(uuid, text),
  public.admin_delete_user(uuid), public.admin_audit(int)
from public, anon, authenticated;

grant execute on function public.leaderboard_daily(text), public.leaderboard_solo(text, text, int)
  to anon, authenticated;
grant execute on function
  public.is_active(), public.my_stats(), public.admin_overview(), public.admin_users(text, int, int),
  public.admin_set_status(uuid, text), public.admin_delete_user(uuid), public.admin_audit(int)
to authenticated;
