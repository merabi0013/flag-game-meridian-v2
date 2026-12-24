import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ALL_COUNTRIES } from '../data/countries';
import { useAuthContext } from '../context/AuthContext';
import { useGame } from '../hooks/useGame';
import { useEnterToAdvance } from '../hooks/useEnterToAdvance';
import { GameTopbar, FlagCard } from '../components/PlayArea';
import Button from '../components/Button';
import Results from './Results';
import {
  DAILY_CATEGORY,
  DAILY_DIFFICULTY,
  DAILY_QUESTION_COUNT,
  currentStreak,
  dailyQuestions,
  dayKey,
  msUntilNextDay,
  readDaily,
  restoreProgress,
  saveProgress,
  saveResult,
} from '../utils/daily';
import { submitDaily } from '../utils/leaderboardApi';

function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function countdown(ms) {
  const s = Math.floor(ms / 1000);
  return [s / 3600, (s % 3600) / 60, s % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':');
}

/** Today's result: submits it once signed in, and counts down to the next one. */
function DailyResult({ date, result }) {
  const { user, checked, backendReachable } = useAuthContext();
  const now = useNow();
  const [status, setStatus] = useState(null);

  useEffect(() => {
    if (!user || result.submittedBy) return;
    submitDaily(date, result, user.id).then(setStatus);
  }, [user, date, result]);

  let note = 'Saved to this browser.';
  if (checked && backendReachable && !user) note = 'Saved to this browser. Sign in today to put it on the leaderboard.';
  if (user && result.submittedBy && result.submittedBy !== user.id) note = 'This result was posted from another account.';
  else if (status === 'saved' || (user && result.submittedBy === user.id)) note = 'Posted to the leaderboard.';
  if (status === 'duplicate') note = 'Your account already has a result for today. The first one counts.';
  if (status === 'failed') note = "Couldn't reach the leaderboard. Open this page again to retry.";

  const streak = currentStreak(readDaily().history);

  return (
    <>
      <Results result={result} heading={`Daily Challenge · ${date}`} syncNote={note}>
        <Link className="btn btn-primary" to="/leaderboard">
          Leaderboard
        </Link>
      </Results>
      <p className="daily-meta">
        Streak: {streak} {streak === 1 ? 'day' : 'days'} · Next challenge in {countdown(msUntilNextDay(now))}
      </p>
    </>
  );
}

function DailyRound({ date }) {
  const { user } = useAuthContext();
  const config = useMemo(
    () => ({
      categoryId: DAILY_CATEGORY,
      difficulty: DAILY_DIFFICULTY,
      allCountries: ALL_COUNTRIES,
      questions: dailyQuestions(date, ALL_COUNTRIES),
      resume: restoreProgress(date, ALL_COUNTRIES),
    }),
    [date]
  );
  const { state, country, submitAnswer, useHint, skip, advance } = useGame(config, user);
  useEnterToAdvance(!state.ended && state.answered, advance);

  // Save after every move, so a refresh resumes rather than restarts.
  useEffect(() => {
    if (state.ended) saveResult(date, state.result);
    else saveProgress(date, state);
  }, [date, state]);

  const result = useMemo(() => (state.ended ? saveResult(date, state.result) : null), [date, state.ended, state.result]);

  return (
    <>
      {!state.ended && <GameTopbar title={`Daily Challenge · ${date}`} state={state} />}
      <div className="play-area">
        {result ? (
          <DailyResult date={date} result={result} />
        ) : (
          <FlagCard
            state={state}
            country={country}
            pool={ALL_COUNTRIES}
            submitAnswer={submitAnswer}
            useHint={useHint}
            skip={skip}
            advance={advance}
          />
        )}
      </div>
    </>
  );
}

export default function DailyChallenge() {
  // The date is fixed when the page opens, so a round can't change under the player at midnight.
  const [date] = useState(() => dayKey());
  const [saved] = useState(() => readDaily());
  const done = saved.history[date];
  const [started, setStarted] = useState(saved.progress?.date === date);
  const streak = currentStreak(saved.history, date);

  return (
    <main className="game-shell">
      <div className="container">
        {done ? (
          <div className="play-area">
            <DailyResult date={date} result={done} />
          </div>
        ) : started ? (
          <DailyRound date={date} />
        ) : (
          <div className="play-area">
            <div className="summary-card">
              <span className="eyebrow">Daily Challenge · {date}</span>
              <h2>{DAILY_QUESTION_COUNT} flags. One try.</h2>
              <p className="summary-sub">
                Everyone gets the same flags from the whole world. A new set arrives at 00:00 UTC.
                {streak > 0 && ` Your streak: ${streak} ${streak === 1 ? 'day' : 'days'}.`}
              </p>
              <div className="summary-actions">
                <Button variant="primary" onClick={() => setStarted(true)}>
                  Start today's challenge
                </Button>
                <Link className="btn btn-ghost" to="/leaderboard">
                  Leaderboard
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
