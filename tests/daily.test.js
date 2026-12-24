import { beforeEach, describe, expect, it } from 'vitest';
import { ALL_COUNTRIES } from '../src/data/countries';
import { createInitialState, gameReducer } from '../src/utils/gameLogic';
import {
  currentStreak,
  dailyQuestions,
  dayKey,
  previousDay,
  readDaily,
  restoreProgress,
  saveProgress,
  saveResult,
} from '../src/utils/daily';

const ids = (list) => list.map((c) => c.id);

beforeEach(() => {
  const store = {};
  globalThis.localStorage = {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => (store[k] = String(v)),
  };
});

describe('daily flag set', () => {
  it('is the same for a date however the dataset is ordered', () => {
    const a = ids(dailyQuestions('2026-12-24', ALL_COUNTRIES));
    const b = ids(dailyQuestions('2026-12-24', [...ALL_COUNTRIES].reverse()));
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(10);
  });

  it('changes from day to day', () => {
    expect(ids(dailyQuestions('2026-12-24', ALL_COUNTRIES))).not.toEqual(ids(dailyQuestions('2026-12-25', ALL_COUNTRIES)));
  });

  it('rolls over at UTC midnight', () => {
    expect(dayKey(new Date('2026-12-24T23:59:59Z'))).toBe('2026-12-24');
    expect(previousDay('2027-01-01')).toBe('2026-12-31');
  });
});

describe('saved progress', () => {
  it('resumes mid-round with the same queue and score', () => {
    const questions = dailyQuestions('2026-12-24', ALL_COUNTRIES);
    let state = createInitialState({ categoryId: 'world', difficulty: 'normal', allCountries: ALL_COUNTRIES, questions });
    state = gameReducer(state, { type: 'SKIP' });
    state = gameReducer(state, { type: 'SUBMIT_ANSWER', value: state.questions[0].name });
    saveProgress('2026-12-24', state);
    const restored = restoreProgress('2026-12-24', ALL_COUNTRIES);
    expect(ids(restored.questions)).toEqual(ids(state.questions));
    expect(restored.score).toBe(state.score);
    expect(restored.answered).toBe(true);
    expect(restoreProgress('2026-12-25', ALL_COUNTRIES)).toBeNull();
  });

  it('keeps only the first result for a day', () => {
    saveResult('2026-12-24', { score: 500 });
    saveResult('2026-12-24', { score: 900 });
    expect(readDaily().history['2026-12-24'].score).toBe(500);
  });

  it('counts consecutive days, allowing today to be unplayed', () => {
    const history = { '2026-12-22': {}, '2026-12-23': {} };
    expect(currentStreak(history, '2026-12-24')).toBe(2);
    expect(currentStreak(history, '2026-12-26')).toBe(0);
  });
});
