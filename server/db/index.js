const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const dbPath = process.env.DB_PATH || './data/meridian.sqlite3';
const resolved = path.resolve(__dirname, '..', dbPath);
fs.mkdirSync(path.dirname(resolved), { recursive: true });

const db = new Database(resolved);
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    provider_id TEXT NOT NULL,
    email TEXT,
    name TEXT,
    created_at TEXT NOT NULL,
    UNIQUE(provider, provider_id)
  );

  CREATE TABLE IF NOT EXISTS games (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL REFERENCES users(id),
    category_id TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    score INTEGER NOT NULL,
    correct INTEGER NOT NULL,
    incorrect INTEGER NOT NULL,
    total_questions INTEGER NOT NULL,
    best_streak INTEGER NOT NULL,
    duration_seconds INTEGER NOT NULL,
    reason TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_games_user ON games(user_id);
`);

/**
 * Small idempotent migration helper: SQLite has no
 * "ADD COLUMN IF NOT EXISTS", so we check pragma table_info first. Safe to
 * run on every startup, including against a database created by an older
 * version of this schema.
 */
function ensureColumn(table, column, definition) {
  const existing = db.prepare(`PRAGMA table_info(${table})`).all();
  if (existing.some((c) => c.name === column)) return;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

// --- Admin system columns (added on top of the original schema above) ---
// is_admin: the ONLY thing any backend authorization check ever reads.
//   Never settable through any user-facing or admin-facing API endpoint —
//   see server/README "How administrator authorization works".
// status: 'active' | 'disabled'. A disabled account can't establish a new
//   session (checked in passport-config.js's deserializeUser).
// is_verified_identity and created_by_admin are no longer used; they stay so
// existing databases keep working.
ensureColumn('users', 'is_admin', "INTEGER NOT NULL DEFAULT 0");
ensureColumn('users', 'status', "TEXT NOT NULL DEFAULT 'active'");
ensureColumn('users', 'is_verified_identity', "INTEGER NOT NULL DEFAULT 1");
ensureColumn('users', 'created_by_admin', "TEXT");
ensureColumn('users', 'updated_at', "TEXT");

db.exec(`
  CREATE TABLE IF NOT EXISTS admin_audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_id TEXT NOT NULL,
    action TEXT NOT NULL,
    target_user_id TEXT,
    summary TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_audit_created ON admin_audit_log(created_at);
`);

// --- Multiplayer history -----------------------------------------------
// A deliberately separate table from `games` (solo history) — see
// README "Solo vs multiplayer statistics". `players_json` is a JSON
// array of per-player results ({name, score, correct, incorrect,
// bestStreak, turnsTaken, accuracy}); it's read-only history, not
// something queried per-field, so one JSON column is simpler than a
// second child table for this first version.
db.exec(`
  CREATE TABLE IF NOT EXISTS multiplayer_games (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    host_user_id TEXT NOT NULL REFERENCES users(id),
    category_id TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    total_questions INTEGER NOT NULL,
    guessing_order TEXT NOT NULL,
    player_count INTEGER NOT NULL,
    players_json TEXT NOT NULL,
    reason TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_multiplayer_host ON multiplayer_games(host_user_id);
`);

// Daily rounds are stored with solo games but must not rank on the solo boards.
ensureColumn('games', 'is_daily', 'INTEGER NOT NULL DEFAULT 0');
db.exec('CREATE INDEX IF NOT EXISTS idx_games_board ON games(category_id, difficulty, total_questions)');

// --- Daily Challenge results (one per user per UTC day) ----------------
db.exec(`
  CREATE TABLE IF NOT EXISTS daily_results (
    user_id TEXT NOT NULL REFERENCES users(id),
    date TEXT NOT NULL,
    score INTEGER NOT NULL,
    correct INTEGER NOT NULL,
    best_streak INTEGER NOT NULL,
    duration_seconds INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, date)
  );

  CREATE INDEX IF NOT EXISTS idx_daily_date ON daily_results(date);
`);

module.exports = db;
