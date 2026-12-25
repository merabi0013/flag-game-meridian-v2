/**
 * Second route for lobbies: Supabase Realtime, over an ordinary secure web
 * connection, for networks that block device-to-device traffic.
 * A relay connection behaves like a PeerJS one (on, send, close, open).
 *
 * Guests knock on the lobby's shared channel with a random key; everything
 * after that travels on a channel named by that key, so players don't
 * receive each other's screens.
 */
const PREFIX = 'meridian-lobby-v1:';
const KNOCK_MS = 2000;

function emitter() {
  const handlers = {};
  return {
    on: (event, fn) => (handlers[event] ||= []).push(fn),
    emit: (event, value) => handlers[event]?.forEach((fn) => fn(value)),
  };
}

/** Subscribes, and resolves once the server has confirmed. */
function subscribe(supabase, name, onMessage) {
  const channel = supabase.channel(name).on('broadcast', { event: 'm' }, ({ payload }) => onMessage(payload));
  return new Promise((resolve, reject) => {
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') resolve(channel);
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        supabase.removeChannel(channel);
        reject(new Error(status));
      }
    });
  });
}

const post = (channel, payload) => channel.send({ type: 'broadcast', event: 'm', payload });

/** One side of a private pipe. */
function pipe(supabase, channel) {
  const events = emitter();
  let closed = false;
  const conn = {
    open: true,
    on: events.on,
    emit: events.emit,
    send: (msg) => !closed && post(channel, msg),
    async close(silent) {
      if (closed) return;
      closed = true;
      conn.open = false;
      if (!silent) await post(channel, { type: 'bye' });
      supabase.removeChannel(channel);
      events.emit('close');
    },
    receive(msg) {
      if (msg?.type === 'bye') conn.close(true);
      else if (!closed) events.emit('data', msg);
    },
  };
  return conn;
}

/** Host: calls onConnection(conn) for every guest arriving over the relay. */
export async function listenRelay(supabase, code, onConnection) {
  const seen = new Set();
  const inbox = await subscribe(supabase, PREFIX + code, async (knock) => {
    const { key, msg } = knock || {};
    if (typeof key !== 'string' || key.length > 64 || seen.has(key)) return;
    seen.add(key);
    let conn = null;
    try {
      const channel = await subscribe(supabase, `${PREFIX}${code}:${key}`, (m) => conn?.receive(m));
      conn = pipe(supabase, channel);
      onConnection(conn);
      conn.receive(msg);
    } catch {
      seen.delete(key); // the guest knocks again
    }
  });
  return { close: () => supabase.removeChannel(inbox) };
}

/** Guest: returns a connection at once; 'open' fires when it can send. */
export function connectRelay(supabase, code) {
  const events = emitter();
  const key = crypto.randomUUID();
  let conn = null;
  let inbox = null;
  let knock = null;
  let timer = null;
  let closed = false;

  const stopKnocking = () => {
    clearInterval(timer);
    if (inbox) supabase.removeChannel(inbox);
    inbox = null;
  };
  const link = {
    open: false,
    on: events.on,
    send(msg) {
      if (closed || !conn) return;
      if (!knock) {
        // The first message is the join request: repeat it until the host answers.
        knock = { key, msg };
        post(inbox, knock);
        timer = setInterval(() => post(inbox, knock), KNOCK_MS);
      } else if (!inbox) conn.send(msg);
    },
    close() {
      if (closed) return;
      closed = true;
      link.open = false;
      stopKnocking();
      conn?.close();
    },
  };

  (async () => {
    try {
      const channel = await subscribe(supabase, `${PREFIX}${code}:${key}`, (m) => {
        if (inbox) stopKnocking();
        conn?.receive(m);
      });
      if (closed) return supabase.removeChannel(channel);
      conn = pipe(supabase, channel);
      conn.on('data', (m) => events.emit('data', m));
      conn.on('close', () => events.emit('close'));
      inbox = await subscribe(supabase, PREFIX + code, () => {});
      if (closed) return stopKnocking();
      link.open = true;
      events.emit('open');
    } catch {
      // The caller's silence timeout handles it.
    }
    return undefined;
  })();

  return link;
}
