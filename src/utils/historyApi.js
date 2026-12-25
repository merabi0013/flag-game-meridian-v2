/** A signed-in player's saved games. Every call is a no-op without a backend. */
import { getSupabase } from './supabase';

export async function saveGame(r) {
  const supabase = await getSupabase();
  await supabase?.from('games').insert({
    category_id: r.categoryId,
    difficulty: r.difficulty,
    score: r.score,
    correct: r.correct,
    incorrect: r.incorrect,
    total_questions: r.totalQuestions,
    best_streak: r.bestStreak,
    duration_seconds: r.durationSeconds,
    reason: r.reason || null,
    is_daily: r.daily === true,
  });
}

export async function saveMultiplayerGame(r) {
  const supabase = await getSupabase();
  await supabase?.from('multiplayer_games').insert({
    category_id: r.categoryId,
    difficulty: r.difficulty,
    total_questions: r.totalQuestions,
    guessing_order: r.guessingOrder,
    players: r.players,
  });
}

/** Server statistics, or null if they can't be loaded. */
export async function fetchMyStats() {
  const supabase = await getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('my_stats');
  if (error) return null;
  return { ...data, accuracy: data.questionsAnswered ? Math.round((data.correct / data.questionsAnswered) * 100) : 0 };
}

export async function fetchMyMultiplayerGames() {
  const supabase = await getSupabase();
  if (!supabase) return [];
  const { data } = await supabase
    .from('multiplayer_games')
    .select('id, category_id, difficulty, total_questions, guessing_order, players, created_at')
    .order('created_at', { ascending: false })
    .limit(15);
  return (data || []).map((g) => ({
    id: g.id,
    categoryId: g.category_id,
    difficulty: g.difficulty,
    totalQuestions: g.total_questions,
    guessingOrder: g.guessing_order,
    playerCount: g.players.length,
    players: g.players,
    at: g.created_at,
  }));
}
