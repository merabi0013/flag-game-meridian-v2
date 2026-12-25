import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuthContext } from '../context/AuthContext';
import { ALL_COUNTRIES } from '../data/countries';
import { allCategories, countriesForCategory } from '../utils/categories';
import { readGuestStats } from '../utils/storage';
import { fetchSoloLeaderboard } from '../utils/leaderboardApi';

const CATEGORIES = allCategories().filter((c) => c.access === 'free');
const DIFFICULTIES = [
  { id: 'easy', label: 'Easy' },
  { id: 'normal', label: 'Normal' },
  { id: 'hard', label: 'Hard' },
];
const sizeOf = (id) => countriesForCategory(id, ALL_COUNTRIES).length;

function Choice({ label, options, value, onChange }) {
  return (
    <div className="segmented lb-tabs" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" className={value === o.id ? 'active' : ''} aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function SoloLeaderboard() {
  const { user } = useAuthContext();
  const [category, setCategory] = useState('world');
  const [difficulty, setDifficulty] = useState('normal');
  const [wanted, setLength] = useState('10');
  const [board, setBoard] = useState({ loading: true, data: null });

  const size = sizeOf(category);
  // 10 and 20 only where the set is bigger than that; "All" covers the rest.
  const lengths = [
    ...[10, 20].filter((n) => n < size).map((n) => ({ id: String(n), label: `${n} flags` })),
    { id: 'all', label: `All ${size}` },
  ];
  const length = lengths.some((l) => l.id === wanted) ? wanted : 'all';
  const questions = length === 'all' ? size : Number(length);

  useEffect(() => {
    let cancelled = false;
    setBoard({ loading: true, data: null });
    fetchSoloLeaderboard(category, difficulty, length).then((data) => !cancelled && setBoard({ loading: false, data }));
    return () => {
      cancelled = true;
    };
  }, [category, difficulty, length, user]);

  const { loading, data } = board;
  const rows = data ? [...data.entries, ...(data.you && data.you.rank > data.entries.length ? [data.you] : [])] : [];
  const mine = readGuestStats()
    .recentGames.filter((g) => !g.daily && g.categoryId === category && g.difficulty === difficulty && g.totalQuestions === questions)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  return (
    <>
      <div className="panel">
        <h2>Solo leaderboard</h2>
        <p className="panel-sub">Each player&apos;s best game. Ties go to the faster time.</p>
        <label className="option-group lb-tabs">
          <span className="option-label">Category</span>
          <select className="answer-input" value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
                {c.group === 'region' ? ' (region)' : ''}
              </option>
            ))}
          </select>
        </label>
        <Choice label="Difficulty" options={DIFFICULTIES} value={difficulty} onChange={setDifficulty} />
        <Choice label="Number of flags" options={lengths} value={length} onChange={setLength} />

        {loading ? (
          <div className="spinner" />
        ) : !data ? (
          <p className="panel-sub">The global leaderboard isn&apos;t available right now. Your own games are below.</p>
        ) : rows.length === 0 ? (
          <p className="panel-sub">
            No scores yet. <Link to="/">Be the first.</Link>
          </p>
        ) : (
          <table className="lb-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Player</th>
                <th>Score</th>
                <th>Flags</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.rank} className={r.isYou ? 'lb-you' : undefined}>
                  <td>{r.rank}</td>
                  <td className="lb-name">
                    {r.name}
                    {r.isYou && ' (you)'}
                  </td>
                  <td>{r.score}</td>
                  <td>
                    {r.correct}/{questions}
                  </td>
                  <td>{r.durationSeconds}s</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!loading && data && !user && <p className="panel-sub">Sign in to appear on the leaderboard.</p>}
      </div>

      <div className="panel">
        <h2>Your best recent games</h2>
        <p className="panel-sub">This browser only, for the category and settings above.</p>
        {mine.length === 0 ? (
          <p className="panel-sub">Nothing among your recent games.</p>
        ) : (
          <table className="lb-table">
            <tbody>
              {mine.map((g) => (
                <tr key={g.at}>
                  <td>{g.at.slice(0, 10)}</td>
                  <td>{g.score}</td>
                  <td>
                    {g.correct}/{g.totalQuestions}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
