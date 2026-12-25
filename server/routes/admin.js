/**
 * Administration is deliberately narrow: see accounts, pause or resume them,
 * and remove them. There is no route that creates or edits anything else.
 * requireAuth and requireAdmin run in front of every route (see index.js).
 */
const express = require('express');
const db = require('../db');
const { recordAdminAction, recentAdminActions } = require('../lib/auditLog');

const publicAdminUser = (row) => ({
  id: row.id,
  name: row.name,
  email: row.email,
  provider: row.provider,
  isAdmin: !!row.is_admin,
  status: row.status,
  createdAt: row.created_at,
  gamesPlayed: row.gamesPlayed || 0,
});

// Every table that points at a user. The last two exist only in databases made
// by older versions, and would otherwise block deletion.
const USER_DATA = [
  ['games', 'user_id'],
  ['daily_results', 'user_id'],
  ['multiplayer_games', 'host_user_id'],
  ['entitlements', 'user_id'],
  ['transactions', 'user_id'],
];

function deleteUser(id) {
  const hasTable = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?");
  db.transaction(() => {
    for (const [table, column] of USER_DATA) {
      if (hasTable.get(table)) db.prepare(`DELETE FROM ${table} WHERE ${column} = ?`).run(id);
    }
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
  })();
}

function buildAdminRouter() {
  const router = express.Router();
  const findUser = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  const label = (row) => row.name || row.email || row.id;

  router.get('/overview', (req, res) => {
    const count = (sql) => db.prepare(sql).get().n;
    res.json({
      totalUsers: count('SELECT COUNT(*) as n FROM users'),
      totalAdmins: count('SELECT COUNT(*) as n FROM users WHERE is_admin = 1'),
      disabledUsers: count("SELECT COUNT(*) as n FROM users WHERE status = 'disabled'"),
    });
  });

  router.get('/users', (req, res) => {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize, 10) || 20));
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
    const where = search ? 'WHERE u.name LIKE ? OR u.email LIKE ?' : '';
    const params = search ? [`%${search}%`, `%${search}%`] : [];

    const total = db.prepare(`SELECT COUNT(*) as n FROM users u ${where}`).get(...params).n;
    const rows = db
      .prepare(
        `SELECT u.*, (SELECT COUNT(*) FROM games g WHERE g.user_id = u.id) as gamesPlayed
         FROM users u ${where} ORDER BY u.created_at DESC LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, (page - 1) * pageSize);

    res.json({
      users: rows.map(publicAdminUser),
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    });
  });

  // Pause ('disabled') or resume ('active'). Nothing else can be changed.
  router.patch('/users/:id', (req, res) => {
    const body = req.body || {};
    if (Object.keys(body).join() !== 'status' || !['active', 'disabled'].includes(body.status)) {
      return res.status(400).json({ error: "Only status ('active' or 'disabled') can be changed." });
    }
    if (req.params.id === req.user.id) return res.status(400).json({ error: "You can't pause your own account." });
    const row = findUser(req.params.id);
    if (!row) return res.status(404).json({ error: 'User not found' });

    if (row.status !== body.status) {
      db.prepare('UPDATE users SET status = ?, updated_at = ? WHERE id = ?').run(body.status, new Date().toISOString(), row.id);
      const paused = body.status === 'disabled';
      recordAdminAction({
        adminId: req.user.id,
        action: paused ? 'PAUSE_USER' : 'RESUME_USER',
        targetUserId: row.id,
        summary: `${paused ? 'Paused' : 'Resumed'} "${label(row)}"`,
      });
    }
    res.json({ user: publicAdminUser(findUser(row.id)) });
  });

  router.delete('/users/:id', (req, res) => {
    if (req.params.id === req.user.id) return res.status(400).json({ error: "You can't delete your own account." });
    const row = findUser(req.params.id);
    if (!row) return res.status(404).json({ error: 'User not found' });

    deleteUser(row.id);
    recordAdminAction({
      adminId: req.user.id,
      action: 'DELETE_USER',
      targetUserId: row.id,
      summary: `Deleted "${label(row)}" (${row.provider}) and their game history`,
    });
    res.json({ ok: true });
  });

  router.get('/audit-log', (req, res) => {
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
    res.json({ entries: recentAdminActions(limit) });
  });

  return router;
}

module.exports = { buildAdminRouter };
