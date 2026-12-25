// Runs supabase/schema.sql in an in-memory Postgres with a stand-in for Supabase Auth.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const ADMIN = '00000000-0000-0000-0000-00000000000a';
const PLAYER = '00000000-0000-0000-0000-00000000000b';
let db;

/** Runs a query as a browser would: anonymous, or signed in as `id`. */
async function as(id, sql, params) {
  await db.exec(`set role ${id ? 'authenticated' : 'anon'}; set test.uid = '${id || ''}';`);
  try {
    return (await db.query(sql, params)).rows;
  } finally {
    await db.exec('reset role');
  }
}
const today = () => new Date().toISOString().slice(0, 10);
const daily = (id, date = today(), score = 200) =>
  as(id, 'insert into public.daily_results (date, score, correct, best_streak, duration_seconds) values ($1, $2, 2, 2, 30)', [date, score]);
const board = async (id) => (await as(id, "select public.leaderboard_daily('today') as b"))[0].b;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb, raw_app_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant usage on schema public to anon, authenticated;
  `);
  const schema = readFileSync('supabase/schema.sql', 'utf8');
  await db.exec(schema);
  await db.exec(schema); // running it again must work
  await db.exec(`
    insert into auth.users values
      ('${ADMIN}', 'a@example.com', '{"full_name":"Ada"}', '{"provider":"google"}'),
      ('${PLAYER}', 'b@example.com', '{"custom_claims":{"global_name":"Bo"}}', '{"provider":"discord"}');
    update public.profiles set is_admin = true where id = '${ADMIN}';
  `);
});

describe('database rules', () => {
  it('accepts one possible daily result and shows names only', async () => {
    await daily(PLAYER);
    await expect(daily(PLAYER)).rejects.toThrow(/duplicate/);
    await expect(daily(ADMIN, today(), 9999)).rejects.toThrow(/check/);
    await expect(daily(ADMIN, '2020-01-01')).rejects.toThrow(/row-level security/);
    const b = await board(null);
    expect(b.entries).toEqual([expect.objectContaining({ rank: 1, name: 'Bo', isYou: false })]);
    expect(JSON.stringify(b)).not.toMatch(/example\.com|0000000b/);
    expect((await board(PLAYER)).you.isYou).toBe(true);
  });

  it('keeps players out of admin tools and other accounts', async () => {
    await expect(as(PLAYER, 'select public.admin_overview()')).rejects.toThrow(/Administrator/);
    await expect(as(PLAYER, 'update public.profiles set is_admin = true')).rejects.toThrow(/permission denied/);
    await expect(as(null, 'select * from public.profiles')).rejects.toThrow(/permission denied/);
    await expect(as(null, 'select public.admin_overview()')).rejects.toThrow(/permission denied/);
    await expect(
      as(PLAYER, 'insert into public.daily_results (user_id, date, score, correct, best_streak, duration_seconds) values ($1, $2, 0, 0, 0, 1)', [ADMIN, today()])
    ).rejects.toThrow(/permission denied/);
    expect(await as(PLAYER, 'select id from public.profiles')).toHaveLength(1);
  });

  it('records games, statistics and the solo board', async () => {
    await as(PLAYER, `insert into public.games (category_id, difficulty, score, correct, incorrect, total_questions, best_streak, duration_seconds)
      values ('world', 'normal', 105, 1, 9, 10, 1, 40)`);
    expect((await as(PLAYER, 'select public.my_stats() as s'))[0].s).toMatchObject({ gamesPlayed: 1, bestScore: 105 });
    const solo = (await as(null, "select public.leaderboard_solo('world', 'normal', 10) as b"))[0].b;
    expect(solo.total).toBe(1);
  });

  it('lets an admin pause, resume and delete', async () => {
    await as(ADMIN, "select public.admin_set_status($1, 'disabled')", [PLAYER]);
    expect((await board(null)).total).toBe(0);
    await expect(daily(PLAYER)).rejects.toThrow(/row-level security|duplicate/);
    await expect(as(ADMIN, "select public.admin_set_status($1, 'disabled')", [ADMIN])).rejects.toThrow(/own account/);
    const list = (await as(ADMIN, "select public.admin_users('b@', 1, 20) as u"))[0].u;
    expect(list.users).toEqual([expect.objectContaining({ name: 'Bo', provider: 'discord', gamesPlayed: 1 })]);
    await as(ADMIN, 'select public.admin_delete_user($1)', [PLAYER]);
    expect((await db.query('select * from public.games')).rows).toHaveLength(0);
    const log = (await as(ADMIN, 'select public.admin_audit(10) as l'))[0].l;
    expect(log.entries.map((e) => e.action)).toEqual(['DELETE_USER', 'PAUSE_USER']);
  });
});
