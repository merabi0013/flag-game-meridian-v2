/**
 * lobbyNet.js
 * Connects lobby devices two ways. First choice is PeerJS (WebRTC), directly
 * between devices. If that fails and Supabase is configured, the guest uses
 * the relay in lobbyRelay.js. To use your own PeerServer, set
 * VITE_PEER_HOST / VITE_PEER_PORT / VITE_PEER_PATH.
 */
import { connectRelay, listenRelay } from './lobbyRelay';
import { getSupabase } from './supabase';

const PREFIX = 'meridian-lobby-v1-';
const PING_MS = 3000;
const SILENT_MS = 12000;
const DIRECT_MS = 8000; // how long to wait for a direct link before using the relay

async function newPeer(id) {
  const { Peer } = await import('peerjs');
  const { VITE_PEER_HOST: host, VITE_PEER_PORT: port, VITE_PEER_PATH: path } = import.meta.env;
  const options = host ? { host, port: Number(port) || 443, path: path || '/', secure: host !== 'localhost' } : {};
  const peer = id ? new Peer(id, options) : new Peer(options);
  // Phones drop the signalling socket when the app is in the background.
  peer.on('disconnected', () => setTimeout(() => !peer.destroyed && peer.reconnect(), 1000));
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => fail({ type: 'timeout' }), 15000);
    function fail(err) {
      clearTimeout(timer);
      peer.destroy();
      reject(err);
    }
    peer.once('error', fail);
    peer.once('open', () => {
      clearTimeout(timer);
      peer.off('error', fail);
      peer.on('error', (err) => console.warn('[lobby]', err.type));
      resolve(peer);
    });
  });
}

/** Host side. handlers: onJoin(id, name) -> error text or nothing, onMessage(id, msg), onDrop(id) */
export async function openHost(code, handlers) {
  const guests = new Map(); // playerId -> { conn, seen }

  function drop(id, conn) {
    if (guests.get(id)?.conn !== conn) return;
    guests.delete(id);
    conn.close();
    handlers.onDrop(id);
  }

  function accept(conn) {
    let id = null;
    conn.on('data', (msg) => {
      if (msg?.type === 'join' && typeof msg.id === 'string' && !id) {
        const playerId = msg.id.slice(0, 40);
        guests.get(playerId)?.conn.close();
        id = playerId;
        guests.set(id, { conn, seen: Date.now() });
        const error = handlers.onJoin(id, msg.name);
        if (error) {
          conn.send({ type: 'rejected', reason: error });
          guests.delete(id);
          setTimeout(() => conn.close(), 500);
        }
        return;
      }
      const guest = guests.get(id);
      if (!guest || guest.conn !== conn) return;
      guest.seen = Date.now();
      if (msg?.type === 'leave') drop(id, conn);
      else if (msg?.type !== 'ping') handlers.onMessage(id, msg);
    });
    conn.on('close', () => id && drop(id, conn));
  }

  const supabase = await getSupabase().catch(() => null);
  const relay = supabase ? await listenRelay(supabase, code, accept).catch(() => null) : null;
  let peer = null;
  try {
    peer = await newPeer(PREFIX + code);
    peer.on('connection', accept);
  } catch (err) {
    // A taken code always fails; otherwise the relay alone can run the lobby.
    if (!relay || err.type === 'unavailable-id') {
      relay?.close();
      throw err;
    }
  }

  const beat = setInterval(() => {
    for (const [id, { conn, seen }] of guests) {
      if (Date.now() - seen > SILENT_MS) drop(id, conn);
      else if (conn.open) conn.send({ type: 'ping' });
    }
  }, PING_MS);

  return {
    send(id, msg) {
      const guest = guests.get(id);
      if (guest?.conn.open) guest.conn.send(msg);
    },
    kick(id) {
      const guest = guests.get(id);
      if (!guest) return;
      guests.delete(id);
      guest.conn.send({ type: 'rejected', reason: 'The host removed you from the lobby.' });
      setTimeout(() => guest.conn.close(), 500);
    },
    close() {
      clearInterval(beat);
      for (const { conn } of guests.values()) if (conn.open) conn.send({ type: 'closed' });
      setTimeout(() => {
        for (const { conn } of guests.values()) conn.close();
        relay?.close();
        peer?.destroy();
      }, 300);
    },
  };
}

/** Guest side. handlers: onView(view), onEnd(reason) */
export async function openGuest(code, me, handlers) {
  const supabase = await getSupabase().catch(() => null);
  let peer = null;
  try {
    peer = await newPeer();
  } catch (err) {
    if (!supabase) throw err;
  }
  let relayed = !peer;
  let conn = null;
  let seen = Date.now();
  let joined = false;
  let attempts = 0;
  let done = false;

  function end(reason) {
    if (done) return;
    done = true;
    clearInterval(beat);
    conn?.close();
    peer?.destroy();
    handlers.onEnd(reason);
  }

  function connect() {
    conn?.close();
    const next = relayed ? connectRelay(supabase, code) : peer.connect(PREFIX + code, { reliable: true });
    conn = next;
    seen = Date.now();
    next.on('open', () => next.send({ type: 'join', id: me.id, name: me.name }));
    next.on('data', (msg) => {
      if (next !== conn) return;
      seen = Date.now();
      if (msg.type === 'view') {
        joined = true;
        attempts = 0;
        handlers.onView(msg.view);
      } else if (msg.type === 'rejected') end(msg.reason);
      else if (msg.type === 'closed') end('The host closed the lobby.');
    });
  }

  function useRelay() {
    relayed = true;
    connect();
  }

  peer?.on('error', (err) => {
    if (err.type !== 'peer-unavailable' || joined || relayed) return;
    // The host may only be reachable through the relay.
    if (supabase) useRelay();
    else end(`No lobby found with the code ${code}.`);
  });

  const beat = setInterval(() => {
    if (conn.open) conn.send({ type: 'ping' });
    const trying = !relayed && !joined && supabase;
    if (Date.now() - seen <= (trying ? DIRECT_MS : SILENT_MS)) return;
    if (trying) useRelay();
    else if (++attempts > 3) {
      end(joined ? 'Lost the connection to the host.' : "Couldn't connect. Check the lobby code, or try another network.");
    } else connect();
  }, PING_MS);

  connect();

  return {
    send: (msg) => conn.open && conn.send(msg),
    close() {
      if (done) return;
      done = true;
      clearInterval(beat);
      if (conn.open) conn.send({ type: 'leave' });
      setTimeout(() => {
        conn.close();
        peer?.destroy();
      }, 300);
    },
  };
}
