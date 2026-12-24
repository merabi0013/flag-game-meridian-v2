import { useCallback, useEffect, useRef, useState } from 'react';
import { ALL_COUNTRIES } from '../data/countries';
import * as rules from '../utils/lobby';
import { openGuest, openHost } from '../utils/lobbyNet';

const HOST_ID = 'host';

// Kept per tab, so a refresh rejoins as the same player with the same score.
function playerId() {
  try {
    let id = sessionStorage.getItem('meridian_player_id');
    if (!id) sessionStorage.setItem('meridian_player_id', (id = crypto.randomUUID()));
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

/** One lobby connection, as host or guest. `view` is what this device should show. */
export function useLobby() {
  const [view, setView] = useState(null);
  const [code, setCode] = useState('');
  const [role, setRole] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | connecting | open
  const [error, setError] = useState('');
  const net = useRef(null);
  const game = useRef(null);
  const session = useRef(0); // ignores anything that arrives after leaving

  const publish = useCallback(() => {
    if (!game.current) return;
    const now = Date.now();
    setView(rules.viewFor(game.current, HOST_ID, now));
    for (const p of game.current.players) {
      if (p.id !== HOST_ID) net.current?.send(p.id, { type: 'view', view: rules.viewFor(game.current, p.id, now) });
    }
  }, []);

  const update = useCallback(
    (change) => {
      if (!game.current) return;
      let state = change(game.current);
      if (rules.everyoneAnswered(state)) state = rules.reveal(state);
      game.current = state;
      publish();
    },
    [publish]
  );

  const leave = useCallback(() => {
    session.current += 1;
    net.current?.close();
    net.current = null;
    game.current = null;
    setView(null);
    setRole(null);
    setStatus('idle');
  }, []);

  useEffect(() => leave, [leave]);

  const host = useCallback(
    async (name, settings) => {
      leave();
      const mine = session.current;
      setError('');
      setStatus('connecting');
      const handlers = {
        onJoin(id, playerName) {
          if (id === HOST_ID) return 'That player id is reserved.';
          const known = game.current.players.some((p) => p.id === id);
          if (!known && game.current.phase !== 'waiting') return 'That game has already started. Ask the host to open a new round.';
          const result = rules.join(game.current, id, playerName);
          if (result.error) return result.error;
          // Publish after the network layer has registered the guest.
          game.current = result.state;
          queueMicrotask(publish);
          return null;
        },
        onMessage(id, msg) {
          if (msg?.type === 'answer' && msg.index === game.current.index) {
            update((s) => rules.answer(s, id, msg.value, Date.now()));
          } else if (msg?.type === 'role') {
            update((s) => rules.setSpectator(s, id, msg.spectator));
          }
        },
        onDrop(id) {
          update((s) => (s.phase === 'waiting' ? rules.remove(s, id) : rules.setConnected(s, id, false)));
        },
      };
      // A code can already be taken on the shared server, so try a few.
      for (let attempt = 0; attempt < 3; attempt++) {
        const candidate = rules.makeCode();
        try {
          const opened = await openHost(candidate, handlers);
          if (mine !== session.current) return opened.close();
          net.current = opened;
          game.current = rules.join(rules.createLobby(settings), HOST_ID, name).state;
          setCode(candidate);
          setRole('host');
          setStatus('open');
          publish();
          return undefined;
        } catch (err) {
          if (mine !== session.current) return undefined;
          if (err.type !== 'unavailable-id') break;
        }
      }
      setStatus('idle');
      setError("Couldn't create a lobby. Check your connection and try again.");
      return undefined;
    },
    [leave, publish, update]
  );

  const join = useCallback(
    async (joinCode, name) => {
      leave();
      const mine = session.current;
      setError('');
      setStatus('connecting');
      try {
        const opened = await openGuest(joinCode, { id: playerId(), name }, {
          onView(next) {
            if (mine !== session.current) return;
            setView(next);
            setStatus('open');
          },
          onEnd(reason) {
            if (mine !== session.current) return;
            leave();
            setError(reason);
          },
        });
        if (mine !== session.current) return opened.close();
        net.current = opened;
        setCode(joinCode);
        setRole('guest');
      } catch {
        if (mine !== session.current) return undefined;
        setStatus('idle');
        setError("Couldn't reach the lobby service. Check your connection and try again.");
      }
      return undefined;
    },
    [leave]
  );

  // Host clock: finish the round when the timer runs out.
  useEffect(() => {
    const running = view?.phase === 'question' || view?.phase === 'reveal';
    if (role !== 'host' || !running || game.current.endsAt === null) return undefined;
    const id = setTimeout(() => update((s) => rules.expire(s, Date.now())), game.current.endsAt - Date.now() + 50);
    return () => clearTimeout(id);
  }, [role, view?.phase, view?.index, update]);

  return {
    view,
    code,
    role,
    status,
    error,
    host,
    join,
    leave,
    start: () => update((s) => rules.start(s, ALL_COUNTRIES, Date.now())),
    next: () => update((s) => rules.next(s, ALL_COUNTRIES, Date.now())),
    reveal: () => update(rules.reveal),
    backToLobby: () => update(rules.backToLobby),
    kick(id) {
      net.current?.kick(id);
      update((s) => rules.remove(s, id));
    },
    setSpectator(spectator) {
      if (role === 'host') update((s) => rules.setSpectator(s, HOST_ID, spectator));
      else net.current?.send({ type: 'role', spectator });
    },
    submit(value) {
      if (role === 'host') update((s) => rules.answer(s, HOST_ID, value, Date.now()));
      else net.current?.send({ type: 'answer', index: view.index, value });
    },
  };
}
