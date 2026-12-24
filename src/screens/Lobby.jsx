import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ALL_COUNTRIES } from '../data/countries';
import { allCategories, countriesForCategory, labelForCategory } from '../utils/categories';
import { CODE_LENGTH, MAX_NAME, MAX_PLAYERS, cleanCode } from '../utils/lobby';
import { useLobby } from '../hooks/useLobby';
import { useWarnBeforeUnload } from '../hooks/useWarnBeforeUnload';
import FlagDisplay from '../components/FlagDisplay';
import AnswerInput from '../components/AnswerInput';
import Button from '../components/Button';

const FREE = allCategories().filter((c) => c.access === 'free');

function Choice({ label, value, options, onChange }) {
  return (
    <div className="option-group">
      <span className="option-label">{label}</span>
      <div className="segmented">
        {options.map(([id, text]) => (
          <button key={id} type="button" className={value === id ? 'active' : ''} aria-pressed={value === id} onClick={() => onChange(id)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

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
  const [count, setCount] = useState(Number(params.get('count')) || 10);
  const [seconds, setSeconds] = useState(20);
  const busy = lobby.status === 'connecting';
  const ready = name.trim() && !busy && (tab === 'host' || code.length === CODE_LENGTH);
  const max = countriesForCategory(categoryId, ALL_COUNTRIES).length;

  function submit(e) {
    e.preventDefault();
    if (!ready) return;
    rememberName(name);
    if (tab === 'host') lobby.host(name, { categoryId, difficulty, count: Math.min(count, max), seconds });
    else lobby.join(code, name);
  }

  return (
    <form className="panel" onSubmit={submit}>
      <h2>Online lobby</h2>
      <p className="panel-sub">Everyone plays on their own device.</p>
      <Choice label="I want to" value={tab} onChange={setTab} options={[['join', 'Join a lobby'], ['host', 'Host a lobby']]} />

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
          <Choice label="Difficulty" value={difficulty} onChange={setDifficulty} options={[['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']]} />
          <Choice label="Flags" value={count} onChange={setCount} options={[...new Set([5, 10, 20, Math.min(count, max)])].sort((a, b) => a - b).map((n) => [n, String(n)])} />
          <Choice label="Seconds per flag" value={seconds} onChange={setSeconds} options={[[10, '10'], [20, '20'], [30, '30']]} />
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
  const sorted = scores ? [...view.players].sort((a, b) => b.score - a.score || b.correct - a.correct) : view.players;
  return (
    <ol className="lobby-players">
      {sorted.map((p, i) => (
        <li key={p.id} className={p.id === view.you ? 'me' : ''}>
          <span className="lobby-name">
            {scores ? `${i + 1}. ` : ''}
            {p.name}
            {p.id === view.you ? ' (you)' : ''}
            {p.id === 'host' ? ' · host' : ''}
            {!p.connected ? ' · disconnected' : ''}
          </span>
          {view.phase === 'question' && p.answered && <span aria-label="answered">✓</span>}
          {scores && <b>{p.score}</b>}
          {onKick && p.id !== view.you && (
            <Button variant="ghost" size="sm" type="button" onClick={() => onKick(p.id)}>
              Remove
            </Button>
          )}
        </li>
      ))}
    </ol>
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
        {labelForCategory(settings.categoryId)} · {settings.difficulty} · {settings.count} flags · {settings.seconds}s each
      </p>
      <Button variant="ghost" onClick={share}>Share invite link</Button>
      {copied && <p className="panel-sub lobby-link">{copied}</p>}
      <h3>
        Players {view.players.length}/{MAX_PLAYERS}
      </h3>
      <Players view={view} onKick={role === 'host' ? lobby.kick : null} />
      {role === 'host' ? (
        <>
          <Button variant="primary" block disabled={view.players.length < 2} onClick={lobby.start}>
            {view.players.length < 2 ? 'Waiting for players…' : 'Start game'}
          </Button>
          <p className="panel-sub">Keep this page open. Your device runs the game.</p>
        </>
      ) : (
        <p className="panel-sub">Waiting for the host to start…</p>
      )}
    </div>
  );
}

function useCountdown(view) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (view.phase !== 'question') return undefined;
    const end = Date.now() + view.remainingMs;
    const tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
    // Restarted only for a new question, not for every update about it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.phase, view.index]);
  return left;
}

function Question({ lobby }) {
  const { view, role } = lobby;
  const left = useCountdown(view);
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

  let feedback = locked ? 'Answer sent. Waiting for the others…' : '';
  if (shown) {
    if (view.myAnswer?.correct) feedback = `Correct: ${view.answerName} (+${view.myAnswer.gained})`;
    else feedback = `${view.myAnswer ? 'Not quite' : "Time's up"}. That's ${view.answerName}.`;
  }

  return (
    <>
      <div className="lobby-status">
        <span>
          Flag {view.index + 1} of {view.total}
        </span>
        <b>{shown ? '' : `${left}s`}</b>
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
          <div className={`feedback-line${shown ? (view.myAnswer?.correct ? ' correct' : ' wrong') : ''}`} aria-live="polite">
            {feedback}
          </div>
        </div>
      </div>
      <div className="panel">
        <Players view={view} scores />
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
