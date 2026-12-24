import { expect, it } from 'vitest';
import { ALL_COUNTRIES } from '../src/data/countries';
import HISTORY from '../src/data/flagHistory.json';

it('has a year and a history for every country, and nothing extra', () => {
  expect(Object.keys(HISTORY).sort()).toEqual(ALL_COUNTRIES.map((c) => c.id).sort());
  for (const { year, history } of Object.values(HISTORY)) {
    expect(year).toBeGreaterThan(1500);
    expect(history.length).toBeGreaterThan(30);
  }
});
