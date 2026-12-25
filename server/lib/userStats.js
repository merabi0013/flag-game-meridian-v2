/** A signed-in player's statistics, computed from their saved games. */
const db = require('../db');

function computeAggregate(userId) {
  const totals = db
    .prepare(
      `SELECT
         COUNT(*) as gamesPlayed,
         COALESCE(SUM(total_questions), 0) as questionsAnswered,
         COALESCE(SUM(correct), 0) as correct,
         COALESCE(SUM(incorrect), 0) as incorrect,
         COALESCE(SUM(score), 0) as totalScore,
         COALESCE(MAX(score), 0) as bestScore,
         COALESCE(MAX(best_streak), 0) as bestStreak
       FROM games WHERE user_id = ?`
    )
    .get(userId);

  const byCategory = db
    .prepare(
      `SELECT category_id as categoryId,
              COALESCE(SUM(total_questions), 0) as asked,
              COALESCE(SUM(correct), 0) as correct
       FROM games WHERE user_id = ? GROUP BY category_id`
    )
    .all(userId);

  const categoryStats = {};
  byCategory.forEach((row) => {
    categoryStats[row.categoryId] = { asked: row.asked, correct: row.correct };
  });

  const recentGames = db
    .prepare(
      `SELECT category_id as categoryId, difficulty, score, total_questions as totalQuestions,
              correct, created_at as at
       FROM games WHERE user_id = ? ORDER BY created_at DESC LIMIT 15`
    )
    .all(userId);

  return { ...totals, categoryStats, recentGames };
}

function getStats(user) {
  const stats = computeAggregate(user.id);
  stats.accuracy = stats.questionsAnswered ? Math.round((stats.correct / stats.questionsAnswered) * 100) : 0;
  return stats;
}

module.exports = { getStats };
