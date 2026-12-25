import { describe, expect, it } from 'vitest';
import { ALL_COUNTRIES } from '../src/data/countries';
import FACTS from '../src/data/flagFacts.json';

describe('flag facts', () => {
  it('covers every country the Factbook has, and nothing else', () => {
    expect(ALL_COUNTRIES.filter((c) => !FACTS[c.id]).map((c) => c.name)).toEqual(['Palestine']);
    expect(Object.keys(FACTS).filter((id) => !ALL_COUNTRIES.some((c) => c.id === id))).toEqual([]);
  });

  it('holds only Factbook fields', () => {
    const fields = new Set(Object.values(FACTS).flatMap(Object.keys));
    expect([...fields].sort()).toEqual(['description', 'history', 'meaning']);
  });

  it('keeps the two Congos apart', () => {
    expect(FACTS.cd.description).not.toBe(FACTS.cg.description);
  });
});
