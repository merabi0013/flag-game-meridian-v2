// Host and guest talking through the relay when PeerJS is unavailable.
import { afterEach, expect, it, vi } from 'vitest';

const channels = new Set();
const fake = {
  channel(name) {
    const channel = {
      name,
      on(_type, _filter, fn) {
        channel.deliver = fn;
        return channel;
      },
      subscribe(fn) {
        setTimeout(() => {
          channels.add(channel);
          fn('SUBSCRIBED');
        }, 1);
      },
      async send({ payload }) {
        for (const other of channels) {
          if (other !== channel && other.name === name) setTimeout(() => other.deliver({ payload }), 1);
        }
      },
    };
    return channel;
  },
  removeChannel: (c) => channels.delete(c),
};

vi.mock('../src/utils/supabase', () => ({ getSupabase: () => Promise.resolve(fake), hasBackend: true }));
vi.mock('peerjs', () => ({
  Peer: class {
    constructor() {
      this.handlers = {};
    }
    once(event, fn) {
      if (event === 'error') setTimeout(() => fn({ type: 'network' }), 1);
    }
    on() {}
    off() {}
    destroy() {}
  },
}));

const { openHost, openGuest } = await import('../src/utils/lobbyNet');
const wait = (ms = 50) => new Promise((r) => setTimeout(r, ms));

afterEach(() => channels.clear());

it('joins, exchanges messages and closes over the relay', async () => {
  const events = [];
  const host = await openHost('AB-CDEF', {
    onJoin: (id, name) => {
      events.push(['join', id, name]);
      queueMicrotask(() => host.send(id, { type: 'view', view: 'hello' }));
    },
    onMessage: (id, msg) => events.push(['msg', id, msg.value]),
    onDrop: (id) => events.push(['drop', id]),
  });
  const guest = await openGuest('AB-CDEF', { id: 'g1', name: 'Bo' }, {
    onView: (v) => events.push(['view', v]),
    onEnd: (reason) => events.push(['end', reason]),
  });
  await wait();
  guest.send({ type: 'answer', value: 'Chad' });
  await wait();
  expect(events).toEqual([['join', 'g1', 'Bo'], ['view', 'hello'], ['msg', 'g1', 'Chad']]);
  host.close();
  await wait(500);
  expect(events).toContainEqual(['end', 'The host closed the lobby.']);
  expect(channels.size).toBe(0);
});
