import { useMemo, useState } from 'react';
import { ALL_COUNTRIES } from '../data/countries';
import FACTS from '../data/flagFacts.json';
import { normalize, acceptedStrings } from '../utils/countryUtils';

const CONTINENTS = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'];
const SORTED = [...ALL_COUNTRIES].sort((a, b) => a.name.localeCompare(b.name));

function AtlasCard({ country }) {
  const { meaning, history, description } = FACTS[country.id] || {};
  return (
    <li className="atlas-card">
      <div className="atlas-flag">
        <img src={country.flagPng} alt={`Flag of ${country.name}`} loading="lazy" />
      </div>
      <div>
        <h3>{country.name}</h3>
        {meaning && <p>{meaning}</p>}
        {history && <p>{history}</p>}
        {!meaning && !history && <p>{description || 'No verified information for this flag yet.'}</p>}
      </div>
    </li>
  );
}

export default function Atlas() {
  const [query, setQuery] = useState('');
  const [continent, setContinent] = useState('All');

  const matches = useMemo(() => {
    const q = normalize(query);
    return SORTED.filter(
      (c) =>
        (continent === 'All' || c.continent === continent) &&
        (!q || acceptedStrings(c).some((name) => name.includes(q)))
    );
  }, [query, continent]);

  return (
    <main className="game-shell">
      <div className="container">
        <span className="eyebrow">Atlas</span>
        <h1>Every flag, and what it shows</h1>
        <p className="panel-sub">Text from the CIA World Factbook (archived 2026). Some flags have more detail than others.</p>

        <input
          type="search"
          className="answer-input atlas-search"
          placeholder="Search countries…"
          aria-label="Search countries"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="atlas-filters">
          {['All', ...CONTINENTS].map((name) => (
            <button
              key={name}
              type="button"
              className={`tab-btn${continent === name ? ' active' : ''}`}
              aria-pressed={continent === name}
              onClick={() => setContinent(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <p className="panel-sub">
          {matches.length} {matches.length === 1 ? 'flag' : 'flags'}
        </p>

        {CONTINENTS.map((name) => {
          const group = matches.filter((c) => c.continent === name);
          if (!group.length) return null;
          return (
            <section key={name}>
              <h2 className="atlas-heading">{name}</h2>
              <ul className="atlas-grid">
                {group.map((c) => (
                  <AtlasCard key={c.id} country={c} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </main>
  );
}
