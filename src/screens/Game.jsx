import { useMemo } from 'react';
import { useSearchParams, useLocation, useNavigate, Link } from 'react-router-dom';
import { ALL_COUNTRIES } from '../data/countries';
import { labelForCategory, countriesForCategory, isPaidCategory } from '../utils/categories';
import { useGame } from '../hooks/useGame';
import { useAuthContext } from '../context/AuthContext';
import { usePaidCategoryCountries } from '../hooks/usePaidCategoryCountries';
import { useWarnBeforeUnload } from '../hooks/useWarnBeforeUnload';
import { useEnterToAdvance } from '../hooks/useEnterToAdvance';
import { GameTopbar, FlagCard } from '../components/PlayArea';
import Results from './Results';
import MultiplayerGameSession from './MultiplayerGame';

function ErrorPanel({ title, message }) {
  return (
    <main className="game-shell">
      <div className="container">
        <div className="state-block">
          <svg className="compass-rose" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
          </svg>
          <h3>{title}</h3>
          <p>{message}</p>
          <Link to="/" className="btn btn-primary" style={{ marginTop: 14 }}>
            Back to category picker
          </Link>
        </div>
      </div>
    </main>
  );
}

/**
 * Outer gate: for a paid category, this is where "does the backend
 * actually say I own this" gets checked before any gameplay renders at
 * all -- GET /api/categories/:id/countries re-verifies auth + entitlement
 * server-side regardless of what the Home screen's UI showed (see
 * server/routes/categories.js). A free category skips straight to
 * GameSession, unchanged from before paid categories existed.
 */
export default function Game() {
  const [params] = useSearchParams();
  const categoryId = params.get('category') || 'world';
  const paid = isPaidCategory(categoryId);

  const { countries: paidCountries, loading: paidLoading, error: paidError } = usePaidCategoryCountries(categoryId, paid);

  if (paid && paidLoading) {
    return (
      <main className="game-shell">
        <div className="container state-block">
          <div className="spinner" />
          <p>Checking access…</p>
        </div>
      </main>
    );
  }

  if (paid && paidError) {
    return (
      <ErrorPanel
        title="You don't have access to this category"
        message={`${paidError} Head back to the category picker to purchase it.`}
      />
    );
  }

  return <ModeRouter categoryId={categoryId} paidPool={paid ? paidCountries : null} params={params} />;
}

function ModeRouter({ categoryId, paidPool, params }) {
  // Every navigation (including "Play again" to an identical URL) gets a
  // fresh location.key, which remounts the session and therefore starts a
  // brand-new game — the session's state is only initialised on mount.
  const { key } = useLocation();
  if (params.get('mode') === 'multiplayer') {
    return <MultiplayerGameSession key={key} categoryId={categoryId} paidPool={paidPool} params={params} ErrorPanel={ErrorPanel} />;
  }
  return <GameSession key={key} categoryId={categoryId} paidPool={paidPool} params={params} />;
}

function GameSession({ categoryId, paidPool, params }) {
  const { user } = useAuthContext();
  const navigate = useNavigate();

  const config = useMemo(
    () => ({
      categoryId,
      difficulty: params.get('difficulty') || 'normal',
      timerEnabled: params.get('timer') === '1',
      timerMinutes: parseFloat(params.get('minutes')) || 3,
      questionCount: parseInt(params.get('count'), 10) || 20,
      allCountries: ALL_COUNTRIES,
      pool: paidPool || undefined,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [categoryId, params.toString(), paidPool]
  );

  const { state, country, submitAnswer, useHint, skip, advance } = useGame(config, user);
  useWarnBeforeUnload(!state.ended && !state.error && state.questions?.length > 0);
  // Enter = "Next flag", but only while that button is actually enabled.
  useEnterToAdvance(!state.ended && !state.error && state.answered, advance);

  function handlePlayAgain() {
    const usp = new URLSearchParams({
      category: config.categoryId,
      difficulty: config.difficulty,
      timer: config.timerEnabled ? '1' : '0',
      minutes: String(config.timerMinutes),
      count: String(config.questionCount),
    });
    // Client-side navigation: react-router applies its basename (so this
    // stays under /flag-game-meridian on GitHub Pages) and no server
    // request is made. A full page load of /flag-game-meridian/game would
    // hit GitHub Pages' 404 fallback instead of the app.
    navigate({ pathname: '/game', search: `?${usp.toString()}` });
  }

  if (state.error) {
    return <ErrorPanel title="No flags found for this category" message="Something's off with that selection." />;
  }

  const pool = paidPool || countriesForCategory(config.categoryId, ALL_COUNTRIES);

  return (
    <main className="game-shell">
      <div className="container">
        {!state.ended && <GameTopbar title={labelForCategory(config.categoryId)} state={state} />}

        <div className="play-area">
          {state.ended && state.result ? (
            <Results
              result={state.result}
              onPlayAgain={handlePlayAgain}
              syncNote={
                user
                  ? 'Saved to your account.'
                  : 'Saved to this browser. Sign in to keep results across devices.'
              }
            />
          ) : (
            <FlagCard
              state={state}
              country={country}
              pool={pool}
              submitAnswer={submitAnswer}
              useHint={useHint}
              skip={skip}
              advance={advance}
            />
          )}
        </div>
      </div>
    </main>
  );
}
