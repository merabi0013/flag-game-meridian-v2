import { describe, expect, it } from 'vitest';
import { ALL_COUNTRIES } from '../src/data/countries';
import * as L from '../src/utils/lobby';

const settings = { categoryId: 'europe', difficulty: 'normal', count: 2, seconds: 20 };
function started() {
  let s = L.createLobby(settings);
  s = L.join(s, 'host', 'Ana').state;
  s = L.join(s, 'b', 'ana').state;
  return L.start(s, ALL_COUNTRIES, 0);
}

describe('lobby rules', () => {
  it('makes xx-xxxx letter codes and cleans typed or pasted ones', () => {
    expect(L.makeCode()).toMatch(/^[A-Z]{2}-[A-Z]{4}$/);
    expect(L.cleanCode(' ab cdef ')).toBe('AB-CDEF');
    expect(L.cleanCode('https://x.github.io/app/multiplayer/ab-cdef/')).toBe('AB-CDEF');
    expect(L.cleanCode('ab')).toBe('AB');
  });

  it('keeps names unique and caps the room size', () => {
    let s = started();
    expect(s.players.map((p) => p.name)).toEqual(['Ana', 'ana (2)']);
    for (let i = 2; i < L.MAX_PLAYERS; i++) s = L.join(s, `p${i}`, 'x').state;
    expect(L.join(s, 'late', 'x').error).toBeTruthy();
  });

  it('hides the answer until the reveal', () => {
    const s = started();
    const during = L.viewFor(s, 'b', 0);
    expect(during.answerName).toBeNull();
    expect(during.flag.name).toBeUndefined();
    expect(L.viewFor(L.reveal(s), 'b', 0).answerName).toBe(s.questions[0].name);
  });

  it('scores speed, accepts one answer each and ignores late ones', () => {
    let s = started();
    const right = s.questions[0].name;
    s = L.answer(s, 'host', right, 0);
    s = L.answer(s, 'host', right, 0);
    expect(s.players[0].score).toBe(155);
    expect(L.answer(s, 'b', right, 20001).players[1].score).toBe(0);
    s = L.answer(s, 'b', right, 10000);
    expect(s.players[1].score).toBe(130);
    expect(L.everyoneAnswered(s)).toBe(true);
  });

  it('keeps a score across a reconnect and finishes after the last flag', () => {
    let s = started();
    s = L.answer(s, 'b', s.questions[0].name, 0);
    s = L.setConnected(s, 'b', false);
    s = L.join(s, 'b', 'ana').state;
    expect(s.players[1]).toMatchObject({ score: 155, connected: true });
    s = L.next(L.reveal(s), ALL_COUNTRIES, 0);
    s = L.next(L.reveal(s), ALL_COUNTRIES, 0);
    expect(s.phase).toBe('finished');
    expect(L.backToLobby(s).players.every((p) => p.score === 0)).toBe(true);
  });
});
