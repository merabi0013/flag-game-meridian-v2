/**
 * daily.js
 * The Daily Challenge rules: same flags for everyone on a given UTC day,
 * one attempt per browser, resumable after a refresh. No DOM/React here.
 */
export const DAILY_QUESTION_COUNT = 10;
export const DAILY_DIFFICULTY = 'normal';
export const DAILY_CATEGORY = 'world';

const STORE_KEY = 'meridian_daily_v1';
const DAY_MS = 24 * 60 * 60 * 1000;

export function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10); // UTC, so every player rolls over together
}

export function previousDay(key) {
  return dayKey(new Date(Date.parse(`${key}T00:00:00Z`) - DAY_MS));
}

export function msUntilNextDay(now = Date.now()) {
  return DAY_MS - (now % DAY_MS);
}

// FNV-1a hash of the date, fed to the mulberry32 generator.
function seededRandom(seed) {
  let a = 2166136261;
  for (const ch of seed) a = Math.imul(a ^ ch.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dailyQuestions(key, allCountries) {
  const rand = seededRandom(`meridian-daily-${key}`);
  const a = [...allCountries].sort((x, y) => x.id.localeCompare(y.id));
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, DAILY_QUESTION_COUNT);
}

/* ---------- saved progress and history (this browser) ---------- */

export function readDaily() {
  try {
    const data = JSON.parse(localStorage.getItem(STORE_KEY));
    return { progress: data?.progress || null, history: data?.history || {} };
  } catch {
    return { progress: null, history: {} };
  }
}

function writeDaily(data) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('[daily] could not save progress', err);
  }
}

/** Saves an in-progress round. The dataset and pool are left out and rebuilt on restore. */
export function saveProgress(date, state) {
  const { allCountries, pool, questions, ...rest } = state;
  const data = readDaily();
  data.progress = { date, state: { ...rest, questionIds: questions.map((c) => c.id) } };
  writeDaily(data);
}

export function restoreProgress(date, allCountries) {
  const { progress } = readDaily();
  if (!progress || progress.date !== date) return null;
  const { questionIds, ...rest } = progress.state;
  const byId = new Map(allCountries.map((c) => [c.id, c]));
  const questions = questionIds.map((id) => byId.get(id));
  if (questions.some((c) => !c)) return null;
  return { ...rest, questions, allCountries, pool: allCountries };
}

export function saveResult(date, result) {
  const data = readDaily();
  if (data.history[date]) return data.history[date]; // the first attempt is the one that counts
  data.history[date] = { ...result, submittedBy: null };
  data.progress = null;
  writeDaily(data);
  return data.history[date];
}

export function markSubmitted(date, userId) {
  const data = readDaily();
  if (!data.history[date]) return;
  data.history[date].submittedBy = userId;
  writeDaily(data);
}

/** Consecutive days played, ending today (or yesterday, if today is still open). */
export function currentStreak(history, today = dayKey()) {
  let key = history[today] ? today : previousDay(today);
  let streak = 0;
  while (history[key]) {
    streak += 1;
    key = previousDay(key);
  }
  return streak;
}
