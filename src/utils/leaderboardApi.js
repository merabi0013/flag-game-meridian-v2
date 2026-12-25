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

async function fetchBoard(path) {
  const res = await authedFetch(path);
  if (!res || !res.ok) return null;
  try {
    const data = await res.json();
    return Array.isArray(data.entries) ? data : null;
  } catch {
    return null;
  }
}

/** period: 'today' | 'yesterday' | 'all'. Returns null when there is no leaderboard server. */
export const fetchLeaderboard = (period) => fetchBoard(`/api/leaderboard?period=${period}`);

/** length: '10' | '20' | 'all'. Returns null when there is no leaderboard server. */
export const fetchSoloLeaderboard = (category, difficulty, length) =>
  fetchBoard(`/api/leaderboard/solo?${new URLSearchParams({ category, difficulty, length })}`);
