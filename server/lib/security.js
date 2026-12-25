/**
 * Production safety checks and request hardening. The repository is public, so
 * nothing here may rely on a value that can be read in the source.
 * Secrets come from environment variables only (see SECURITY.md).
 */
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');

const PAIRS = [
  ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_CALLBACK_URL'],
  ['DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'DISCORD_CALLBACK_URL'],
];

/** Everything wrong with a production environment. Empty means safe to start. */
function productionProblems(env) {
  const problems = [];
  const secret = env.SESSION_SECRET || '';
  if (secret.length < 32 || secret.startsWith('replace-with')) {
    problems.push('SESSION_SECRET must be a random value of at least 32 characters');
  }
  if (!/^https:\/\//.test(env.CLIENT_URL || '')) problems.push('CLIENT_URL must be an https:// address');
  for (const [id, secretName, callback] of PAIRS) {
    if (env[id] && env[secretName] && !/^https:\/\//.test(env[callback] || '')) {
      problems.push(`${callback} must be an https:// address`);
    }
  }
  return problems;
}

/** A missing secret is fatal in production, and random (never a known string) in development. */
function sessionSecret(env) {
  return env.SESSION_SECRET || crypto.randomBytes(48).toString('hex');
}

/** The origin of CLIENT_URL: browsers never send the path (e.g. /repo-name). */
function originOf(url) {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

function securityHeaders(isProd) {
  return (req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    });
    if (isProd) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  };
}

/** Cross-site request forgery guard: cookies are sent cross-site, so check who is asking. */
function sameOriginWrites(clientOrigin) {
  return (req, res, next) => {
    const origin = req.get('origin');
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || !origin) return next();
    if (origin === clientOrigin || origin === `${req.protocol}://${req.get('host')}`) return next();
    return res.status(403).json({ error: 'Origin not allowed.' });
  };
}

const limiter = (limit) => rateLimit({ windowMs: 15 * 60 * 1000, limit, standardHeaders: true, legacyHeaders: false });

module.exports = { productionProblems, sessionSecret, originOf, securityHeaders, sameOriginWrites, limiter };
