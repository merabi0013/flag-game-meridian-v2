/**
 * routes/leaderboard.js
 * Daily Challenge submissions, and the daily and solo leaderboards.
 *
 * Trust model: the user comes from the session, one result per user per
 * day, and numbers must be possible under the scoring rules. The game runs
 * in the browser, so this stops junk payloads, not a determined cheater.
 */
const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/requireAuth');
const { VALID_DIFFICULTIES } = require('../lib/limits');
// Flags per category; tests/leaderboard.test.js keeps it in step with the frontend.
const CATEGORY_SIZES = require('../lib/categorySizes.json');

// Keep in sync with src/utils/daily.js.
const DAILY_QUESTION_COUNT = 10;
const LIMIT = 50;
const DAY_MS = 24 * 60 * 60 * 1000;
const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Highest score possible with `correct` right answers: 100 each plus the streak bonus. */
function maxScore(correct) {
  let total = 0;
  for (let i = 1; i <= correct; i++) total += 100 + Math.min(i * 5, 50);
  return total;
}

function validate(b, now) {
  const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
  // Yesterday is accepted so a round finished just before midnight still counts.
  if (b.date !== dayKey(now) && b.date !== dayKey(now - DAY_MS)) return 'date must be today or yesterday (UTC)';
  if (!int(b.correct, 0, DAILY_QUESTION_COUNT)) return 'correct out of range';
  if (!int(b.score, 0, maxScore(b.correct))) return 'score out of range';
  if (!int(b.bestStreak, 0, b.correct)) return 'bestStreak out of range';
  if (!int(b.durationSeconds, 0, 2 * 24 * 60 * 60)) return 'durationSeconds out of range';
  return null;
}

// Higher score wins; ties go to the faster player, then the earlier one.
function ranked(period, now) {
  if (period === 'all') {
    return db
      .prepare(
        `SELECT r.user_id as userId, u.name, SUM(r.score) as score, SUM(r.correct) as correct,
                SUM(r.duration_seconds) as durationSeconds, COUNT(*) as days
         FROM daily_results r JOIN users u ON u.id = r.user_id
         WHERE u.status = 'active'
         GROUP BY r.user_id
         ORDER BY score DESC, durationSeconds ASC, MIN(r.created_at) ASC`
      )
      .all();
  }
  return db
    .prepare(
      `SELECT r.user_id as userId, u.name, r.score, r.correct, r.duration_seconds as durationSeconds, 1 as days
       FROM daily_results r JOIN users u ON u.id = r.user_id
       WHERE u.status = 'active' AND r.date = ?
       ORDER BY r.score DESC, r.duration_seconds ASC, r.created_at ASC`
    )
    .all(dayKey(period === 'yesterday' ? now - DAY_MS : now));
}

/** Which solo board a query asks for, or null if there is no such board. */
function soloBoard({ category, difficulty, length }) {
  if (!Object.hasOwn(CATEGORY_SIZES, category) || !VALID_DIFFICULTIES.has(difficulty)) return null;
  const size = CATEGORY_SIZES[category];
  if (length === 'all') return { category, difficulty, questions: size };
  const questions = Number(length);
  return [10, 20].includes(questions) && questions <= size ? { category, difficulty, questions } : null;
}

/** Each player's best game on one board: score, then time, then who got there first. */
function rankedSolo({ category, difficulty, questions }) {
  const rows = db
    .prepare(
      `SELECT g.user_id as userId, u.name, g.score, g.correct, g.duration_seconds as durationSeconds
       FROM games g JOIN users u ON u.id = g.user_id
       WHERE u.status = 'active' AND g.is_daily = 0
         AND g.category_id = ? AND g.difficulty = ? AND g.total_questions = ?
       ORDER BY g.score DESC, g.duration_seconds ASC, g.created_at ASC`
    )
    .all(category, difficulty, questions);
  const seen = new Set();
  return rows.filter((r) => {
    if (r.correct > questions || r.score > maxScore(r.correct) || seen.has(r.userId)) return false;
    seen.add(r.userId);
    return true;
  });
}

/** Only display names leave the server: never ids or emails. */
function publicBoard(req, ranking) {
  const myId = req.isAuthenticated && req.isAuthenticated() ? req.user.id : null;
  const rows = ranking.map(({ userId, name, ...row }, i) => ({
    rank: i + 1,
    name: name || 'Player',
    ...row,
    isYou: userId === myId,
  }));
  return { entries: rows.slice(0, LIMIT), you: rows.find((r) => r.isYou) || null, total: rows.length };
}

function buildLeaderboardRouter() {
  const router = express.Router();

  router.post('/api/daily-results', requireAuth, (req, res) => {
    const b = req.body || {};
    const now = Date.now();
    const error = validate(b, now);
    if (error) return res.status(400).json({ error });

    const info = db
      .prepare(
        `INSERT OR IGNORE INTO daily_results
           (user_id, date, score, correct, best_streak, duration_seconds, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(req.user.id, b.date, b.score, b.correct, b.bestStreak, b.durationSeconds, new Date(now).toISOString());

    if (!info.changes) return res.status(409).json({ error: 'You already have a result for that day.' });
    res.status(201).json({ ok: true });
  });

  router.get('/api/leaderboard', (req, res) => {
    const period = ['today', 'yesterday', 'all'].includes(req.query.period) ? req.query.period : 'today';
    res.json({ period, ...publicBoard(req, ranked(period, Date.now())) });
  });

  router.get('/api/leaderboard/solo', (req, res) => {
    const board = soloBoard(req.query);
    if (!board) return res.status(400).json({ error: 'No such leaderboard' });
    res.json({ ...board, ...publicBoard(req, rankedSolo(board)) });
  });

  return router;
}

module.exports = { buildLeaderboardRouter, maxScore, validate, soloBoard };
