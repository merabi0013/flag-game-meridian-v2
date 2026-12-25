import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ALL_COUNTRIES } from '../data/countries';
import { allCategories, countriesForCategory, labelForCategory } from '../utils/categories';
import { CODE_LENGTH, MAX_NAME, MAX_PLAYERS, cleanCode } from '../utils/lobby';
import { LearnPanel, LearningToggle } from '../components/LearningMode';
import { useLobby } from '../hooks/useLobby';
import { useWarnBeforeUnload } from '../hooks/useWarnBeforeUnload';
import FlagDisplay from '../components/FlagDisplay';
import AnswerInput from '../components/AnswerInput';
import Button from '../components/Button';
import GameModeSelector from '../components/GameModeSelector';
import DifficultySelector from '../components/DifficultySelector';
import TimerToggle from '../components/TimerToggle';

const FREE = allCategories().filter((c) => c.access === 'free');

// Kept for this tab, so refreshing an invite link doesn't ask for the name again.
function savedName() {
  try {
    return sessionStorage.getItem('meridian_player_name') || '';
  } catch {
    return '';
  }
}

function rememberName(name) {
  try {
    sessionStorage.setItem('meridian_player_name', name);
  } catch {
    // Private browsing can block storage; the name just isn't remembered.
  }
}

const roomPath = (code) => `${import.meta.env.BASE_URL}multiplayer/${code}`;

function Entry({ lobby }) {
  const [params] = useSearchParams();
  const invited = cleanCode(useParams().code || params.get('code'));
  const [name, setName] = useState(savedName);
  const [code, setCode] = useState(invited);
  const [tab, setTab] = useState(invited || !params.get('category') ? 'join' : 'host');
  const asked = params.get('category');
  const [categoryId, setCategory] = useState(FREE.some((c) => c.id === asked) ? asked : 'world');
  const [difficulty, setDifficulty] = useState(params.get('difficulty') || 'easy');
  const [length, setLength] = useState(params.get('length') || '10');
  const [customLength, setCustomLength] = useState(Number(params.get('custom')) || 1);
  const [timerEnabled, setTimerEnabled] = useState(params.get('timer') === '1');
  const [timerMinutes, setTimerMinutes] = useState(Number(params.get('minutes')) || 3);
  const [perFlag, setPerFlag] = useState('0');
  const [customSeconds, setCustomSeconds] = useState(15);
  const busy = lobby.status === 'connecting';
  const ready = name.trim() && !busy && (tab === 'host' || code.length === CODE_LENGTH);
  const max = countriesForCategory(categoryId, ALL_COUNTRIES).length;

  const count = length === 'all' ? max : Math.min(length === 'custom' ? customLength : Number(length), max);

  function submit(e) {
    e.preventDefault();
    if (!ready) return;
    rememberName(name);
    if (tab === 'host') {
      const minutes = Math.min(30, Math.max(0.5, timerMinutes));
      const seconds = perFlag === 'custom' ? Math.min(120, Math.max(5, Math.round(customSeconds) || 15)) : Number(perFlag);
      lobby.host(name, { categoryId, difficulty, count, seconds, timerEnabled, timerMinutes: minutes });
    }
    else lobby.join(code, name);
  }

  return (
    <form className="panel" onSubmit={submit}>
      <h2>Online lobby</h2>
      <p className="panel-sub">Everyone plays on their own device.</p>
      <div className="option-group">
        <span className="option-label">I want to</span>
        <div className="segmented">
          {[['join', 'Join a lobby'], ['host', 'Host a lobby']].map(([id, text]) => (
            <button key={id} type="button" className={tab === id ? 'active' : ''} aria-pressed={tab === id} onClick={() => setTab(id)}>
              {text}
            </button>
          ))}
        </div>
      </div>

      <label className="option-group lobby-field">
        <span className="option-label">Your name</span>
        <input className="answer-input" value={name} maxLength={MAX_NAME} onChange={(e) => setName(e.target.value)} />
      </label>

      {tab === 'join' ? (
        <label className="option-group lobby-field">
          <span className="option-label">Lobby code</span>
          <input
            className="answer-input lobby-code-input"
            value={code}
            autoCapitalize="characters"
            autoComplete="off"
            onChange={(e) => setCode(cleanCode(e.target.value))}
          />
        </label>
      ) : (
        <>
          <label className="option-group lobby-field">
            <span className="option-label">Category</span>
            <select className="answer-input" value={categoryId} onChange={(e) => setCategory(e.target.value)}>
              {FREE.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                  {c.group === 'region' ? ' (region)' : ''}
                </option>
              ))}
            </select>
          </label>
          <GameModeSelector
            length={length}
            onLengthChange={setLength}
            customLength={customLength}
            onCustomLengthChange={setCustomLength}
            maxAvailable={max}
          />
          <DifficultySelector difficulty={difficulty} onChange={setDifficulty} />
          <div className="option-group">
            <span className="option-label">Seconds per flag</span>
            <div className="segmented">
              {[['0', 'None'], ['10', '10'], ['20', '20'], ['30', '30'], ['custom', 'Custom']].map(([id, text]) => (
                <button key={id} type="button" className={perFlag === id ? 'active' : ''} aria-pressed={perFlag === id} onClick={() => setPerFlag(id)}>
                  {text}
                </button>
              ))}
            </div>
            {perFlag === 'custom' && (
              <div className="inline-number-row">
                <input type="number" min={5} max={120} value={customSeconds} aria-label="Seconds per flag" onChange={(e) => setCustomSeconds(e.target.value)} />
                <span className="option-label" style={{ margin: 0 }}>seconds (5–120)</span>
              </div>
            )}
          </div>
          <span className="option-label">Whole round</span>
          <TimerToggle enabled={timerEnabled} onToggle={setTimerEnabled} minutes={timerMinutes} onMinutesChange={setTimerMinutes} />
        </>
      )}

      {lobby.error && <p className="lobby-error" role="alert">{lobby.error}</p>}
      <Button variant="primary" block type="submit" disabled={!ready}>
        {busy ? 'Connecting…' : tab === 'host' ? 'Create lobby' : 'Join'}
      </Button>
    </form>
  );
}

function Players({ view, onKick, scores }) {
  const active = view.players.filter((p) => !p.spectator);
  const watching = view.players.filter((p) => p.spectator);
  if (scores) active.sort((a, b) => b.score - a.score || b.correct - a.correct);
  const asking = view.phase === 'question';

  function row(p, rank) {
    return (
      <li key={p.id} className={p.id === view.you ? 'me' : ''}>
        <span className="lobby-name">
          {rank ? `${rank}. ` : ''}
          {p.name}
          {p.id === view.you ? ' (you)' : ''}
          {p.id === 'host' ? ' · host' : ''}
          {!p.connected ? ' · disconnected' : ''}
        </span>
        {asking && !p.spectator && <span className="lobby-done">{p.answered ? '✓ done' : 'thinking…'}</span>}
        {scores && !p.spectator && <b>{p.score}</b>}
        {onKick && p.id !== view.you && (
          <Button variant="ghost" size="sm" type="button" onClick={() => onKick(p.id)}>
            Remove
          </Button>
        )}
      </li>
    );
  }

  return (
    <>
      <ol className="lobby-players">{active.map((p, i) => row(p, scores ? i + 1 : 0))}</ol>
      {watching.length > 0 && (
        <>
          <span className="option-label">Spectators ({watching.length})</span>
          <ul className="lobby-players">{watching.map((p) => row(p))}</ul>
        </>
      )}
    </>
  );
}

function RoleSwitch({ lobby }) {
  const { spectating } = lobby.view;
  return (
    <Button variant="ghost" type="button" onClick={() => lobby.setSpectator(!spectating)}>
      {spectating ? 'Join as a player' : 'Move to spectators'}
    </Button>
  );
}

function Waiting({ lobby }) {
  const { view, code, role } = lobby;
  const [copied, setCopied] = useState('');
  const link = `${window.location.origin}${roomPath(code)}`;
  const { settings } = view;

  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: 'Meridian lobby', text: `Join my flag game: ${code}`, url: link });
      else {
        await navigator.clipboard.writeText(link);
        setCopied('Invite link copied.');
      }
    } catch (err) {
      if (err.name !== 'AbortError') setCopied(link);
    }
  }

  return (
    <div className="panel lobby-center">
      <span className="eyebrow">Lobby code</span>
      <div className="lobby-code">{code}</div>
      <p className="panel-sub lobby-link">{link}</p>
      <p className="panel-sub">
        {labelForCategory(settings.categoryId)} · {settings.difficulty} · {settings.count} flags ·{' '}
        {settings.seconds ? `${settings.seconds}s per flag` : 'no flag timer'} ·{' '}
        {settings.timerEnabled ? `${settings.timerMinutes} min round` : 'no round timer'}
      </p>
      <Button variant="ghost" onClick={share}>Share invite link</Button>
      {copied && <p className="panel-sub lobby-link">{copied}</p>}
      <h3>
        Players {view.players.length}/{MAX_PLAYERS}
      </h3>
      <Players view={view} onKick={role === 'host' ? lobby.kick : null} />
      <RoleSwitch lobby={lobby} />
      {role === 'host' ? (
        <>
          <Button variant="primary" block disabled={!view.canStart} onClick={lobby.start}>
            {view.canStart ? 'Start game' : 'Waiting for players…'}
          </Button>
          <p className="panel-sub">Keep this page open. Your device runs the game.</p>
        </>
      ) : (
        <p className="panel-sub">Waiting for the host to start…</p>
      )}
    </div>
  );
}

/** Whole seconds left of `ms` (from the latest view), or null when not timed. */
function useCountdown(view, ms) {
  const [left, setLeft] = useState(null);
  useEffect(() => {
    if (ms === null) return setLeft(null);
    const end = Date.now() + ms;
    const tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [view, ms]);
  return left;
}

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function Question({ lobby }) {
  const { view, role } = lobby;
  const left = useCountdown(view, view.remainingMs);
  const flagLeft = useCountdown(view, view.flagRemainingMs);
  const [sent, setSent] = useState({ index: -1, value: null });
  const shown = view.phase === 'reveal';
  const chosen = sent.index === view.index ? sent.value : null;
  const locked = shown || !!view.myAnswer || chosen !== null;
  const { difficulty, categoryId } = view.settings;

  function submit(value) {
    if (locked) return;
    setSent({ index: view.index, value });
    lobby.submit(value);
  }

  const { spectating } = view;
  let feedback = locked ? 'Answer sent. Waiting for the others…' : '';
  let tone = '';
  if (spectating && !shown) {
    if (view.myAnswer && 'correct' in view.myAnswer) {
      feedback = view.myAnswer.correct ? 'Your private guess is right.' : 'Your private guess is wrong.';
      tone = view.myAnswer.correct ? ' correct' : ' wrong';
    } else feedback = locked ? 'Checking your guess…' : 'Spectating. Guess if you like; only you see it.';
  }
  if (spectating && shown && !view.myAnswer) feedback = `It was ${view.answerName}.`;
  else if (shown) {
    tone = view.myAnswer?.correct ? ' correct' : ' wrong';
    if (view.myAnswer?.correct) feedback = `Correct: ${view.answerName}${spectating ? '' : ` (+${view.myAnswer.gained})`}`;
    else feedback = `${view.myAnswer ? 'Not quite' : "Time's up"}. That's ${view.answerName}.`;
  }

  return (
    <>
      <div className="lobby-status">
        <span>
          Flag {view.index + 1} of {view.total}
        </span>
        <b>
          {flagLeft === null || shown ? '' : `${flagLeft}s`}
          {left === null ? '' : ` · round ${clock(left)}`}
        </b>
      </div>
      <div className="flag-card">
        <FlagDisplay country={view.flag} />
        <div className="answer-zone">
          {view.options ? (
            <div className="mc-grid">
              {view.options.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  className={`mc-option${shown && o.name === view.answerName ? ' correct' : chosen === o.id ? (shown ? ' wrong' : ' chosen') : ''}`}
                  disabled={locked}
                  onClick={() => submit(o.id)}
                >
                  {o.name}
                </button>
              ))}
            </div>
          ) : (
            !shown && (
              <AnswerInput
                pool={countriesForCategory(categoryId, ALL_COUNTRIES)}
                difficulty={difficulty}
                answered={locked}
                lastAnswer={null}
                questionKey={view.index}
                onSubmit={submit}
                onAdvance={() => {}}
              />
            )
          )}
          <div className={`feedback-line${tone}`} aria-live="polite">
            {feedback}
          </div>
          <LearningToggle />
          {shown && <LearnPanel id={view.flag?.id} name={view.answerName} />}
        </div>
      </div>
      <div className="panel">
        <Players view={view} scores />
        <RoleSwitch lobby={lobby} />
        {role === 'host' && (
          <Button variant="primary" block onClick={shown ? lobby.next : lobby.reveal}>
            {!shown ? 'End question now' : view.index + 1 >= view.total ? 'Show final results' : 'Next flag →'}
          </Button>
        )}
      </div>
    </>
  );
}

export default function Lobby() {
  const lobby = useLobby();
  const { view, role, status } = lobby;
  const inRoom = status === 'open' && view;
  useWarnBeforeUnload(!!inRoom);

  // Show the room's own link in the address bar. replaceState leaves the
  // router alone, so the screen (and the connection) is not remounted.
  const { code } = lobby;
  useEffect(() => {
    if (!inRoom) return undefined;
    const before = window.location.pathname + window.location.search;
    window.history.replaceState(window.history.state, '', roomPath(code));
    return () => {
      // Only undo it if the player is still here, not if they navigated away.
      if (window.location.pathname === roomPath(code)) window.history.replaceState(window.history.state, '', before);
    };
  }, [inRoom, code]);

  return (
    <main className="game-shell">
      <div className="container lb-wrap">
        {!inRoom ? (
          <>
            <Entry lobby={lobby} />
            <Link to="/" className="btn btn-ghost">Back</Link>
          </>
        ) : (
          <>
            {view.phase === 'waiting' && <Waiting lobby={lobby} />}
            {(view.phase === 'question' || view.phase === 'reveal') && <Question lobby={lobby} />}
            {view.phase === 'finished' && (
              <div className="panel lobby-center">
                <span className="eyebrow">Final results</span>
                <Players view={view} scores />
                <RoleSwitch lobby={lobby} />
                {role === 'host' ? (
                  <Button variant="primary" block onClick={lobby.backToLobby}>Play again with this lobby</Button>
                ) : (
                  <p className="panel-sub">Stay here if you want another round.</p>
                )}
              </div>
            )}
            <Button variant="danger-ghost" onClick={lobby.leave}>
              {role === 'host' ? 'Close lobby' : 'Leave lobby'}
            </Button>
          </>
        )}
      </div>
    </main>
  );
}
