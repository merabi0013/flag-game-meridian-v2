import { ALL_COUNTRIES } from '../data/countries';
import { countriesForCategory } from './categories';
import { markSubmitted } from './daily';
import { getSupabase } from './supabase';

/** Sends a finished daily result. A duplicate means this account already has one for that day. */
export async function submitDaily(date, result, userId) {
  const supabase = await getSupabase();
  if (!supabase) return 'failed';
  const { error } = await supabase.from('daily_results').insert({
    date,
    score: result.score,
    correct: result.correct,
    best_streak: result.bestStreak,
    duration_seconds: result.durationSeconds,
  });
  if (error && error.code !== '23505') return 'failed';
  markSubmitted(date, userId);
  return error ? 'duplicate' : 'saved';
}

async function board(name, args) {
  const supabase = await getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc(name, args);
  return error ? null : data;
}

/** period: 'today' | 'yesterday' | 'all'. Returns null when there is no leaderboard. */
export const fetchLeaderboard = (period) => board('leaderboard_daily', { p_period: period });

/** length: '10' | '20' | 'all'. Returns null when there is no leaderboard. */
export const fetchSoloLeaderboard = (category, difficulty, length) =>
  board('leaderboard_solo', {
    p_category: category,
    p_difficulty: difficulty,
    p_questions: length === 'all' ? countriesForCategory(category, ALL_COUNTRIES).length : Number(length),
  });
