import { expect, it } from 'vitest';
import { ALL_COUNTRIES } from '../src/data/countries';
import { allCategories, countriesForCategory } from '../src/utils/categories';
import SIZES from '../server/lib/categorySizes.json';

it('gives the server the same category sizes as the game', () => {
  const free = allCategories().filter((c) => c.access === 'free');
  expect(SIZES).toEqual(Object.fromEntries(free.map((c) => [c.id, countriesForCategory(c.id, ALL_COUNTRIES).length])));
});
