/**
 * lobby.js
 * Rules of an online lobby, as pure functions. Only the host runs these;
 * other devices receive `viewFor()` snapshots. No DOM, React or network.
 */
import { shuffle } from './shuffle';
import { isCorrectText, buildMcOptions, normalize } from './countryUtils';
import { countriesForCategory } from './categories';

export const MAX_PLAYERS = 16;
export const MAX_NAME = 20;
const SPEED_WINDOW_MS = 20000;
export const CODE_LENGTH = 7; // XX-XXXX, counting the dash
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ'; // no I, L or O, which are easy to misread

const withDash = (letters) => (letters.length > 2 ? `${letters.slice(0, 2)}-${letters.slice(2)}` : letters);

export function makeCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH - 1));
  return withDash(Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join(''));
}

/** Accepts a code typed any way ("ab cdef", "AB-CDEF") or a pasted invite link. */
export function cleanCode(raw) {
  const last = String(raw || '').replace(/\/+$/, '').split('/').pop();
  return withDash(last.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH - 1));
}

export function createLobby(settings) {
  return { phase: 'waiting', settings, players: [], questions: [], index: 0, options: null, askedAt: 0, flagEndsAt: null, endsAt: null };
}

function uniqueName(players, raw) {
  const base = String(raw || '').trim().slice(0, MAX_NAME) || 'Player';
  let name = base;
  for (let n = 2; players.some((p) => normalize(p.name) === normalize(name) && p.name); n++) name = `${base} (${n})`;
  return name;
}

const fresh = { score: 0, correct: 0, streak: 0, answer: null };

/** Adds a player, or reconnects one who was here before (same id keeps the score). */
export function join(state, id, name) {
  if (state.players.some((p) => p.id === id)) return { state: setConnected(state, id, true) };
  if (state.players.length >= MAX_PLAYERS) return { state, error: 'This lobby is full.' };
  const player = { id, name: uniqueName(state.players, name), connected: true, spectator: false, ...fresh };
  return { state: { ...state, players: [...state.players, player] } };
}

export function setConnected(state, id, connected) {
  return { ...state, players: state.players.map((p) => (p.id === id ? { ...p, connected } : p)) };
}

/** Spectators watch and may guess privately. Anyone, the host included, can switch. */
export function setSpectator(state, id, spectator) {
  return { ...state, players: state.players.map((p) => (p.id === id ? { ...p, spectator: !!spectator } : p)) };
}

const playing = (state) => state.players.filter((p) => p.connected && !p.spectator);

/** A game needs company (two or more here) and at least one of them playing. */
export function canStart(state) {
  return state.players.filter((p) => p.connected).length >= 2 && playing(state).length >= 1;
}

export function remove(state, id) {
  return { ...state, players: state.players.filter((p) => p.id !== id) };
}

function ask(state, index, allCountries, now) {
  const pool = countriesForCategory(state.settings.categoryId, allCountries);
  return {
    ...state,
    phase: 'question',
    index,
    askedAt: now,
    flagEndsAt: state.settings.seconds ? now + state.settings.seconds * 1000 : null, // 0 means none
    options: state.settings.difficulty === 'easy' ? buildMcOptions(pool, state.questions[index], allCountries) : null,
    players: state.players.map((p) => ({ ...p, answer: null })),
  };
}

export function start(state, allCountries, now) {
  const pool = countriesForCategory(state.settings.categoryId, allCountries);
  if (!pool.length || !canStart(state)) return state;
  const { count, timerEnabled, timerMinutes } = state.settings;
  const questions = shuffle(pool).slice(0, Math.min(count, pool.length));
  const players = state.players.filter((p) => p.connected).map((p) => ({ ...p, ...fresh }));
  // As in Solo, the optional timer covers the whole round, not each flag.
  const endsAt = timerEnabled ? now + Math.round(timerMinutes * 60000) : null;
  return ask({ ...state, questions, players, endsAt }, 0, allCountries, now);
}

const timeIsUp = (state, now) => state.endsAt !== null && now >= state.endsAt;

const flagTimeIsUp = (state, now) => state.flagEndsAt !== null && now >= state.flagEndsAt;

/** When the host's clock next has something to do, or null if nothing is timed. */
export function nextDeadline(state) {
  const times = [];
  if ((state.phase === 'question' || state.phase === 'reveal') && state.endsAt !== null) times.push(state.endsAt);
  if (state.phase === 'question' && state.flagEndsAt !== null) times.push(state.flagEndsAt);
  return times.length ? Math.min(...times) : null;
}

/** Ends the round, or just the current flag, once its time has run out. */
export function expire(state, now) {
  const running = state.phase === 'question' || state.phase === 'reveal';
  if (running && timeIsUp(state, now)) return { ...state, phase: 'finished' };
  return flagTimeIsUp(state, now) ? reveal(state) : state;
}

/**
 * 100 for a correct answer, up to 50 for speed, up to 50 for a streak.
 * A spectator's guess is recorded for them alone and changes no score.
 */
export function answer(state, id, value, now) {
  const player = state.players.find((p) => p.id === id);
  if (state.phase !== 'question' || !player || player.answer || timeIsUp(state, now) || flagTimeIsUp(state, now)) return state;
  const { difficulty } = state.settings;
  const country = state.questions[state.index];
  const correct = difficulty === 'easy' ? value === country.id : isCorrectText(country, String(value), difficulty);
  let updated = { ...player, answer: { correct, gained: 0 } };
  if (!player.spectator) {
    const streak = correct ? player.streak + 1 : 0;
    const speed = Math.max(0, Math.round(50 * (1 - (now - state.askedAt) / SPEED_WINDOW_MS)));
    const gained = correct ? 100 + speed + Math.min(streak * 5, 50) : 0;
    updated = {
      ...player,
      streak,
      score: player.score + gained,
      correct: player.correct + (correct ? 1 : 0),
      answer: { correct, gained },
    };
  }
  return { ...state, players: state.players.map((p) => (p.id === id ? updated : p)) };
}

/** True once nobody who is still connected has an answer outstanding. */
export function everyoneAnswered(state) {
  const here = playing(state);
  return state.phase === 'question' && here.length > 0 && here.every((p) => p.answer);
}

export function reveal(state) {
  if (state.phase !== 'question') return state;
  return {
    ...state,
    phase: 'reveal',
    players: state.players.map((p) => (p.answer || p.spectator ? p : { ...p, streak: 0 })),
  };
}

export function next(state, allCountries, now) {
  if (state.phase !== 'reveal') return state;
  if (timeIsUp(state, now)) return expire(state, now);
  if (state.index + 1 >= state.questions.length) return { ...state, phase: 'finished' };
  return ask(state, state.index + 1, allCountries, now);
}

export function backToLobby(state) {
  return {
    ...state,
    phase: 'waiting',
    questions: [],
    index: 0,
    players: state.players.filter((p) => p.connected).map((p) => ({ ...p, ...fresh })),
  };
}

/** What one device is allowed to see. The country name is only sent after the reveal. */
export function viewFor(state, id, now) {
  const country = state.phase === 'question' || state.phase === 'reveal' ? state.questions[state.index] : null;
  const me = state.players.find((p) => p.id === id);
  return {
    phase: state.phase,
    settings: state.settings,
    index: state.index,
    total: state.questions.length,
    remainingMs: state.endsAt === null ? null : Math.max(0, state.endsAt - now),
    flag: country && { id: country.id, flagSvg: country.flagSvg, flagPng: country.flagPng },
    answerName: state.phase === 'reveal' ? country.name : null,
    options: state.options && state.options.map((c) => ({ id: c.id, name: c.name })),
    // Players learn the outcome at the reveal; a spectator's private guess is marked at once.
    flagRemainingMs:
      state.phase === 'question' && state.flagEndsAt !== null ? Math.max(0, state.flagEndsAt - now) : null,
    myAnswer: me?.answer ? (state.phase === 'reveal' || me.spectator ? me.answer : { sent: true }) : null,
    spectating: !!me?.spectator,
    canStart: canStart(state),
    you: id,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      score: p.score,
      correct: p.correct,
      connected: p.connected,
      spectator: p.spectator,
      answered: !p.spectator && !!p.answer,
    })),
  };
}
