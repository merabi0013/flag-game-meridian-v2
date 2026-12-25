import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SoloLeaderboard from '../components/SoloLeaderboard';
import { useAuthContext } from '../context/AuthContext';
import { currentStreak, readDaily } from '../utils/daily';
import { fetchLeaderboard } from '../utils/leaderboardApi';

const PERIODS = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'all', label: 'All time' },
];

function Row({ entry, period }) {
  return (
    <tr className={entry.isYou ? 'lb-you' : undefined}>
      <td>{entry.rank}</td>
      <td className="lb-name">
        {entry.name}
        {entry.isYou && ' (you)'}
      </td>
      <td>{entry.score}</td>
      <td>{period === 'all' ? `${entry.days} d` : `${entry.correct}/10`}</td>
      <td>{entry.durationSeconds}s</td>
    </tr>
  );
}

function DailyLeaderboard() {
  const { user } = useAuthContext();
  const [period, setPeriod] = useState('today');
  const [board, setBoard] = useState({ loading: true, data: null });
  const { history } = readDaily();
  const mine = Object.entries(history).sort(([a], [b]) => b.localeCompare(a)).slice(0, 7);
  const streak = currentStreak(history);

  useEffect(() => {
    let cancelled = false;
    setBoard({ loading: true, data: null });
    fetchLeaderboard(period).then((data) => !cancelled && setBoard({ loading: false, data }));
    return () => {
      cancelled = true;
    };
  }, [period, user]);

  const { loading, data } = board;
  const youBelowList = data?.you && data.you.rank > data.entries.length;

  return (
    <>
        <div className="panel">
          <h2>Daily Challenge leaderboard</h2>
          <p className="panel-sub">Ties go to the faster time.</p>
          <div className="segmented lb-tabs">
            {PERIODS.map((p) => (
              <button key={p.id} type="button" className={period === p.id ? 'active' : ''} onClick={() => setPeriod(p.id)}>
                {p.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="spinner" />
          ) : !data ? (
            <p className="panel-sub">The global leaderboard isn't available right now. Your own results are below.</p>
          ) : data.entries.length === 0 ? (
            <p className="panel-sub">No scores yet. {period !== 'yesterday' && <Link to="/daily">Be the first.</Link>}</p>
          ) : (
            <table className="lb-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Player</th>
                  <th>Score</th>
                  <th>{period === 'all' ? 'Played' : 'Flags'}</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {data.entries.map((entry) => (
                  <Row key={entry.rank} entry={entry} period={period} />
                ))}
                {youBelowList && <Row entry={data.you} period={period} />}
              </tbody>
            </table>
          )}
          {!loading && data && !user && <p className="panel-sub">Sign in to appear on the leaderboard.</p>}
        </div>

        <div className="panel">
          <h2>Your last results</h2>
          <p className="panel-sub">
            This browser only · streak {streak} {streak === 1 ? 'day' : 'days'}
          </p>
          {mine.length === 0 ? (
            <p className="panel-sub">
              Nothing yet. <Link to="/daily">Play today's challenge.</Link>
            </p>
          ) : (
            <table className="lb-table">
              <tbody>
                {mine.map(([date, r]) => (
                  <tr key={date}>
                    <td>{date}</td>
                    <td>{r.score}</td>
                    <td>{r.correct}/{r.totalQuestions}</td>
                    <td>{r.durationSeconds}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
    </>
  );
}

const BOARDS = [
  { id: 'daily', label: 'Daily Challenge' },
  { id: 'solo', label: 'Solo' },
];

export default function Leaderboard() {
  const [params, setParams] = useSearchParams();
  const board = params.get('board') === 'solo' ? 'solo' : 'daily';

  return (
    <main className="game-shell">
      <div className="container lb-wrap">
        <div className="segmented">
          {BOARDS.map((b) => (
            <button
              key={b.id}
              type="button"
              className={board === b.id ? 'active' : ''}
              aria-pressed={board === b.id}
              onClick={() => setParams({ board: b.id }, { replace: true })}
            >
              {b.label}
            </button>
          ))}
        </div>
        {board === 'solo' ? <SoloLeaderboard /> : <DailyLeaderboard />}
      </div>
    </main>
  );
}
