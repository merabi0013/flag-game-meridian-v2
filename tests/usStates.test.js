import { describe, expect, it } from 'vitest';
import { ALL_COUNTRIES, getCountryById } from '../src/data/countries';
import { US_STATES } from '../src/data/usStates';
import { countriesForCategory } from '../src/utils/categories';
import { isCorrectText } from '../src/utils/countryUtils';
import { createInitialState, gameReducer } from '../src/utils/gameLogic';

const state = (name) => US_STATES.find((s) => s.name === name);
const country = (name) => ALL_COUNTRIES.find((c) => c.name === name);

describe('US States category', () => {
  it('has 50 unique states with ids that cannot clash with countries', () => {
    expect(countriesForCategory('us-states', ALL_COUNTRIES)).toHaveLength(50);
    expect(new Set(US_STATES.map((s) => s.name)).size).toBe(50);
    expect(US_STATES.filter((s) => getCountryById(s.id))).toEqual([]);
    for (const s of US_STATES) expect(s.flagSvg).toBe(`https://flagcdn.com/${s.id}.svg`);
  });

  it('leaves the World set as countries only', () => {
    expect(countriesForCategory('world', ALL_COUNTRIES)).toHaveLength(ALL_COUNTRIES.length);
  });

  it('allows typos but never another real name', () => {
    expect(isCorrectText(state('Arkansas'), 'Arkanas', 'normal')).toBe(true);
    expect(isCorrectText(state('Arkansas'), 'Kansas', 'normal')).toBe(false);
    expect(isCorrectText(state('North Dakota'), 'South Dakota', 'normal')).toBe(false);
    expect(isCorrectText(country('Iran'), 'Iraq', 'normal')).toBe(false);
  });

  it('plays a round with options drawn from states and a readable hint', () => {
    const easy = createInitialState({ categoryId: 'us-states', allCountries: ALL_COUNTRIES, difficulty: 'easy' });
    expect(easy.questions).toHaveLength(50);
    expect(easy.currentOptions.every((o) => o.id.startsWith('us-'))).toBe(true);
    const normal = createInitialState({ categoryId: 'us-states', allCountries: ALL_COUNTRIES, difficulty: 'normal' });
    expect(gameReducer(normal, { type: 'USE_HINT' }).lastHint.text).toMatch(/^US state · /);
  });
});
