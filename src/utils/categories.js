/**
 * categories.js
 * -----------------------------------------------------------------------
 * Continents (incl. Eurasia as a landmass union), regions, and World.
 * Pure data + predicates over a country array — ported from the previous
 * vanilla-JS js/categories.js with identical category ids and labels, so
 * existing localStorage guest stats (keyed by these ids) stay valid.
 * -----------------------------------------------------------------------
 */
import { US_STATES } from '../data/usStates';

const CONTINENT_DEFS = [
  { id: 'world', label: 'World', group: 'world', access: 'free' },
  { id: 'europe', label: 'Europe', group: 'continent', access: 'free', match: (c) => c.continent === 'Europe' },
  { id: 'asia', label: 'Asia', group: 'continent', access: 'free', match: (c) => c.continent === 'Asia' },
  { id: 'eurasia', label: 'Eurasia', group: 'continent', access: 'free', match: (c) => c.eurasia === true },
  { id: 'africa', label: 'Africa', group: 'continent', access: 'free', match: (c) => c.continent === 'Africa' },
  { id: 'north-america', label: 'North America', group: 'continent', access: 'free', match: (c) => c.continent === 'North America' },
  { id: 'south-america', label: 'South America', group: 'continent', access: 'free', match: (c) => c.continent === 'South America' },
  { id: 'oceania', label: 'Australia / Oceania', group: 'continent', access: 'free', match: (c) => c.continent === 'Oceania' },
];

const REGION_DEFS = [
  { id: 'middle-east', label: 'Middle East', region: 'Middle East' },
  { id: 'western-europe', label: 'Western Europe', region: 'Western Europe' },
  { id: 'northern-europe', label: 'Northern Europe', region: 'Northern Europe' },
  { id: 'southern-europe', label: 'Southern Europe', region: 'Southern Europe' },
  { id: 'eastern-europe', label: 'Eastern Europe', region: 'Eastern Europe' },
  { id: 'central-europe', label: 'Central Europe', region: 'Central Europe' },
  { id: 'caucasus', label: 'Caucasus', region: 'Caucasus' },
  { id: 'southeast-asia', label: 'Southeast Asia', region: 'Southeast Asia' },
  { id: 'east-asia', label: 'East Asia', region: 'East Asia' },
  { id: 'south-asia', label: 'South Asia', region: 'South Asia' },
  { id: 'central-asia', label: 'Central Asia', region: 'Central Asia' },
  { id: 'north-africa', label: 'North Africa', region: 'North Africa' },
  { id: 'sub-saharan-africa', label: 'Sub-Saharan Africa', region: 'Sub-Saharan Africa' },
  { id: 'central-america', label: 'Central America', region: 'Central America' },
  { id: 'caribbean', label: 'Caribbean', region: 'Caribbean' },
  { id: 'south-america-region', label: 'South America', region: 'South America' },
  { id: 'north-america-region', label: 'North America', region: 'North America' },
  { id: 'oceania-region', label: 'Oceania', region: 'Oceania' },
].map((r) => ({ ...r, group: 'region', access: 'free', match: (c) => c.regions.includes(r.region) }));

// Sets with their own flags rather than a filter over the countries.
const US_DEFS = [{ id: 'us-states', label: 'US States', group: 'us', access: 'free', dataset: US_STATES }];

const ALL_DEFS = [...CONTINENT_DEFS, ...REGION_DEFS, ...US_DEFS];

export function allCategories() {
  return ALL_DEFS;
}

export function categoriesByGroup(group) {
  return ALL_DEFS.filter((c) => c.group === group);
}

export function getCategoryDef(id) {
  return ALL_DEFS.find((c) => c.id === id);
}

/** The flags in a category, from the bundled datasets. Unknown ids give []. */
export function countriesForCategory(id, allCountries) {
  const def = getCategoryDef(id);
  if (!def) return [];
  if (def.dataset) return def.dataset.slice();
  if (def.id === 'world') return allCountries.slice();
  return allCountries.filter(def.match);
}

export function labelForCategory(id) {
  const def = getCategoryDef(id);
  return def ? def.label : id;
}
