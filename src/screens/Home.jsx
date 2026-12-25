import { useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { allCategories, countriesForCategory, labelForCategory, isPaidCategory } from '../utils/categories';
import { ALL_COUNTRIES } from '../data/countries';
import { US_STATES } from '../data/usStates';
import { LearningToggle } from '../components/LearningMode';
import { useAuthContext } from '../context/AuthContext';
import { usePaidAccess } from '../hooks/usePaidAccess';
import { usePaidCategoryCountries } from '../hooks/usePaidCategoryCountries';
import CategoryGrid from '../components/CategoryGrid';
import GameModeSelector from '../components/GameModeSelector';
import GameModeToggle from '../components/GameModeToggle';
import { FEATURE_FLAGS } from '../config/appConfig';
import DifficultySelector from '../components/DifficultySelector';
import TimerToggle from '../components/TimerToggle';
import Button from '../components/Button';
import PurchaseModal from '../components/PurchaseModal';

const SET_COUNT = allCategories().filter((c) => c.access === 'free' && (c.group === 'continent' || c.group === 'region')).length;

const DIFFICULTY_HELP = {
  easy: 'Pick the answer from four choices.',
  normal: 'Type the name. Suggestions appear and small typos are accepted.',
  hard: 'Type the name with no suggestions. Only a tiny typo is accepted.',
};

export default function Home() {
  const navigate = useNavigate();
  const { user, backendReachable } = useAuthContext();
  const { paidCategories } = usePaidAccess(user);

  const [tab, setTab] = useState('continent');
  const [categoryId, setCategoryId] = useState(null);
  const [length, setLength] = useState('20');
  const [customLength, setCustomLength] = useState(1);
  const [difficulty, setDifficulty] = useState('normal');
  const [timerEnabled, setTimerEnabled] = useState(false);
  const [timerMinutes, setTimerMinutes] = useState(3);
  const [gameMode, setGameMode] = useState('solo');
  const [multiplayerStyle, setMultiplayerStyle] = useState('toss');
  const isLobby = gameMode === 'multiplayer' && multiplayerStyle === 'lobby';
  const [purchaseCategoryId, setPurchaseCategoryId] = useState(null);

  const selectedIsPaid = categoryId ? isPaidCategory(categoryId) : false;
  const selectedPaidAccess = selectedIsPaid ? paidCategories[categoryId] : null;
  const canPlaySelectedPaid = selectedPaidAccess && (selectedPaidAccess.owned || selectedPaidAccess.viaAdmin);

  // For a paid category, the real flag count only comes from the
  // entitlement-gated endpoint — the bundled ALL_COUNTRIES has nothing
  // for it (see utils/categories.js). Only fetched once access is
  // actually confirmed, same rule the backend itself enforces.
  const { countries: paidCountries } = usePaidCategoryCountries(categoryId, selectedIsPaid && canPlaySelectedPaid);

  const categoryCount = useMemo(() => {
    if (!categoryId) return 0;
    if (selectedIsPaid) return paidCountries ? paidCountries.length : 0;
    return countriesForCategory(categoryId, ALL_COUNTRIES).length;
  }, [categoryId, selectedIsPaid, paidCountries]);

  const effectiveCount = useMemo(() => {
    if (!categoryId || !categoryCount) return 0;
    if (length === 'all') return categoryCount;
    if (length === 'custom') return Math.min(Math.max(1, customLength), categoryCount);
    return Math.min(parseInt(length, 10), categoryCount);
  }, [categoryId, length, customLength, categoryCount]);

  function selectCategory(id) {
    setCategoryId(id);
    if (!isPaidCategory(id)) {
      const max = countriesForCategory(id, ALL_COUNTRIES).length || 1;
      if (customLength > max) setCustomLength(max);
    }
  }

  function countFor(id) {
    return countriesForCategory(id, ALL_COUNTRIES).length;
  }

  function handlePlay() {
    if (isLobby) {
      // Joining needs no category, so the lobby opens with or without one.
      const lobbyParams = new URLSearchParams({ difficulty, timer: timerEnabled ? '1' : '0', minutes: String(timerMinutes) });
      if (categoryId && !selectedIsPaid) {
        lobbyParams.set('category', categoryId);
        lobbyParams.set('length', length);
        lobbyParams.set('custom', String(customLength));
      }
      navigate(`/lobby?${lobbyParams.toString()}`);
      return;
    }
    if (!categoryId || (selectedIsPaid && !canPlaySelectedPaid)) return;
    const params = new URLSearchParams({
      category: categoryId,
      difficulty,
      timer: timerEnabled ? '1' : '0',
      minutes: String(timerMinutes),
      count: String(effectiveCount),
    });
    if (gameMode === 'multiplayer') {
      navigate(`/multiplayer/setup?${params.toString()}`);
    } else {
      navigate(`/game?${params.toString()}`);
    }
  }

  // The mode cards choose the style, then take the player to the setup below.
  function setUp(mode) {
    setGameMode(mode);
    setMultiplayerStyle('toss');
    document.getElementById('setup')?.scrollIntoView({ behavior: 'smooth' });
  }

  const purchaseCategory = purchaseCategoryId ? paidCategories[purchaseCategoryId] : null;

  return (
    <>
      <header className="hero">
        <div className="graticule" />
        <div className="container">
          <span className="eyebrow hero-kicker">World flag atlas</span>
          <h1>
            Learn the world,
            <br />
            one flag at a time.
          </h1>
          <p className="hero-sub">
            Guess flags on your own, take today's challenge, or play with friends. It's free to play and you don't need
            an account.
          </p>
          <div className="hero-actions">
            <a href="#modes" className="btn btn-primary">
              Choose how to play
            </a>
            <Link to="/daily" className="btn btn-ghost">
              Today's challenge
            </Link>
          </div>
          <div className="hero-stat-strip">
            <div className="hero-stat">
              <b>{ALL_COUNTRIES.length}</b>
              <span>Country flags</span>
            </div>
            <div className="hero-stat">
              <b>{US_STATES.length}</b>
              <span>US state flags</span>
            </div>
            <div className="hero-stat">
              <b>{SET_COUNT}</b>
              <span>Continent &amp; region sets</span>
            </div>
            <div className="hero-stat">
              <b>3</b>
              <span>Difficulty levels</span>
            </div>
          </div>
        </div>
      </header>

      <main>
        <section className="modes" id="modes">
          <div className="container">
            <h2>Ways to play</h2>
            <div className="mode-grid">
              <button type="button" className="mode-card" onClick={() => setUp('solo')}>
                <h3>Solo</h3>
                <p>Practise any set of flags at your own pace, with an optional timer.</p>
                <span>Set up a game →</span>
              </button>
              <Link to="/daily" className="mode-card">
                <h3>Daily Challenge</h3>
                <p>10 flags, the same for everyone. One try a day, and keep your streak going.</p>
                <span>Play today →</span>
              </Link>
              <Link to="/lobby" className="mode-card">
                <h3>Online Lobby</h3>
                <p>Up to 16 people, each on their own device. Share a code or link, play or spectate.</p>
                <span>Host or join →</span>
              </Link>
              {FEATURE_FLAGS.multiplayer && (
                <button type="button" className="mode-card" onClick={() => setUp('multiplayer')}>
                  <h3>Toss and Play</h3>
                  <p>Friends in the same room take turns on one device.</p>
                  <span>Set up a game →</span>
                </button>
              )}
              <Link to="/atlas" className="mode-card">
                <h3>Atlas</h3>
                <p>Browse every flag and read what it shows, from the CIA World Factbook.</p>
                <span>Open the atlas →</span>
              </Link>
              <Link to="/leaderboard" className="mode-card">
                <h3>Leaderboard</h3>
                <p>Daily Challenge results: yours, and everyone's when online scores are available.</p>
                <span>See scores →</span>
              </Link>
            </div>
          </div>
        </section>

        <section className="setup" id="setup">
          <div className="container">
            <div className="setup-grid">
              <div className="panel">
                <h2>1. Choose your flags</h2>
                <p className="panel-sub">A continent, a region, the whole world, or the US states.</p>
                <CategoryGrid
                  allCountries={ALL_COUNTRIES}
                  tab={tab}
                  onTabChange={setTab}
                  categoryId={categoryId}
                  onSelectCategory={selectCategory}
                  countFor={countFor}
                  paidCategories={paidCategories}
                  onOpenPurchase={setPurchaseCategoryId}
                />
              </div>

              <div className="panel">
                <h2>2. Set up the game</h2>
                <p className="panel-sub">For Solo, Toss and Play, or a new Lobby.</p>
                <LearningToggle />

                {FEATURE_FLAGS.multiplayer && <GameModeToggle
                    mode={gameMode}
                    onChange={setGameMode}
                    style={multiplayerStyle}
                    onStyleChange={setMultiplayerStyle}
                  />}

                <GameModeSelector
                  length={length}
                  onLengthChange={setLength}
                  customLength={customLength}
                  onCustomLengthChange={setCustomLength}
                  maxAvailable={categoryCount || 1}
                />

                <DifficultySelector difficulty={difficulty} onChange={setDifficulty} />
                <p className="difficulty-help">{DIFFICULTY_HELP[difficulty]}</p>

                <TimerToggle
                  enabled={timerEnabled}
                  onToggle={setTimerEnabled}
                  minutes={timerMinutes}
                  onMinutesChange={setTimerMinutes}
                />

                <div className="option-group" style={{ marginBottom: 0 }}>
                  <Button
                    variant="primary"
                    block
                    className="play-cta"
                    disabled={!isLobby && (!categoryId || (selectedIsPaid && !canPlaySelectedPaid) || !categoryCount)}
                    onClick={handlePlay}
                  >
                    {isLobby
                      ? 'Create or join a lobby'
                      : !categoryId
                      ? 'Select a category to play'
                      : selectedIsPaid && !canPlaySelectedPaid
                      ? 'Purchase this category to play'
                      : selectedIsPaid && !categoryCount
                      ? 'Loading category…'
                      : gameMode === 'multiplayer'
                      ? 'Setup Teams'
                      : `Play ${labelForCategory(categoryId)} — ${effectiveCount} flag${effectiveCount === 1 ? '' : 's'}`}
                  </Button>
                  {categoryId && categoryCount > 0 && (
                    <p className="selection-summary">
                      {labelForCategory(categoryId)} · {effectiveCount} flags · {difficulty} ·{' '}
                      {timerEnabled ? `${timerMinutes} min timer` : 'free run'}
                      {gameMode === 'multiplayer' ? ' · multiplayer' : ''}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="how-it-works">
          <div className="container">
            <h2>Good to know</h2>
            <div className="hiw-grid">
              <div className="hiw-card">
                <h3>Scoring</h3>
                <p>
                  100 points for a correct answer, plus a bonus of up to 50 for a streak. A hint costs 25. The Online
                  Lobby also rewards speed.
                </p>
              </div>
              <div className="hiw-card">
                <h3>Stuck on a flag?</h3>
                <p>In Solo and the Daily Challenge, use a hint, or skip and the flag comes back later.</p>
              </div>
              <div className="hiw-card">
                <h3>Your progress</h3>
                <p>
                  Solo and Daily results are saved in this browser.
                  {backendReachable ? ' Sign in with Google or Discord to keep them across devices.' : ''}
                </p>
                <Link to="/profile">View your stats</Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {purchaseCategory && (
        <PurchaseModal category={purchaseCategory} user={user} onClose={() => setPurchaseCategoryId(null)} />
      )}
    </>
  );
}
