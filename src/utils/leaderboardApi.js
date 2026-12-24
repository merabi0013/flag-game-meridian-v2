import { authedFetch } from '../hooks/useAuth';
import { markSubmitted } from './daily';

/** Sends a finished daily result. 409 means this account already has one for that day. */
export async function submitDaily(date, result, userId) {
  const res = await authedFetch('/api/daily-results', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      date,
      score: result.score,
      correct: result.correct,
      bestStreak: result.bestStreak,
      durationSeconds: result.durationSeconds,
    }),
  });
  if (res && (res.ok || res.status === 409)) {
    markSubmitted(date, userId);
    return res.ok ? 'saved' : 'duplicate';
  }
  return 'failed';
}

/** period: 'today' | 'yesterday' | 'all'. Returns null when there is no leaderboard server. */
export async function fetchLeaderboard(period) {
  const res = await authedFetch(`/api/leaderboard?period=${period}`);
  if (!res || !res.ok) return null;
  try {
    const data = await res.json();
    return Array.isArray(data.entries) ? data : null;
  } catch {
    return null;
  }
}
