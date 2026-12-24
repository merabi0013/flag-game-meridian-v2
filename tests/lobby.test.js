import { describe, expect, it } from 'vitest';
import { ALL_COUNTRIES } from '../src/data/countries';
import * as L from '../src/utils/lobby';

const settings = { categoryId: 'europe', difficulty: 'normal', count: 2, timerEnabled: false, timerMinutes: 3 };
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

  it('lets a spectator, host included, guess privately without affecting play', () => {
    let s = L.setSpectator(started(), 'host', true);
    const right = s.questions[0].name;
    s = L.answer(s, 'host', right, 0);
    expect(s.players[0].score).toBe(0);
    expect(L.viewFor(s, 'host', 0).myAnswer.correct).toBe(true);
    expect(L.viewFor(s, 'b', 0).players[0].answered).toBe(false);
    expect(L.everyoneAnswered(s)).toBe(false);
    s = L.answer(s, 'b', right, 0);
    expect(L.everyoneAnswered(s)).toBe(true);
    // Coming back doesn't give a second, scored try at the same flag.
    s = L.answer(L.setSpectator(s, 'host', false), 'host', right, 0);
    expect(s.players[0].score).toBe(0);
  });

  it('needs someone playing to start', () => {
    let s = L.createLobby(settings);
    s = L.join(s, 'host', 'Ana').state;
    s = L.join(s, 'b', 'Bo').state;
    s = L.setSpectator(s, 'host', true);
    expect(L.canStart(s)).toBe(true);
    expect(L.canStart(L.setSpectator(s, 'b', true))).toBe(false);
  });

  it('runs one optional timer for the whole round', () => {
    let s = L.createLobby({ ...settings, timerEnabled: true, timerMinutes: 1 });
    s = L.join(s, 'host', 'Ana').state;
    s = L.join(s, 'b', 'Bo').state;
    s = L.start(s, ALL_COUNTRIES, 0);
    s = L.next(L.reveal(s), ALL_COUNTRIES, 30000);
    expect(L.viewFor(s, 'b', 30000).remainingMs).toBe(30000);
    expect(L.answer(s, 'b', s.questions[1].name, 60000)).toBe(s);
    expect(L.expire(s, 59999).phase).toBe('question');
    expect(L.expire(s, 60000).phase).toBe('finished');
  });

  it('closes a flag when its own timer ends, and never when set to none', () => {
    let s = L.createLobby({ ...settings, seconds: 10 });
    s = L.join(s, 'host', 'Ana').state;
    s = L.join(s, 'b', 'Bo').state;
    s = L.start(s, ALL_COUNTRIES, 0);
    expect(L.nextDeadline(s)).toBe(10000);
    expect(L.answer(s, 'b', s.questions[0].name, 10000)).toBe(s);
    expect(L.expire(s, 9999).phase).toBe('question');
    expect(L.expire(s, 10000).phase).toBe('reveal');
    const untimed = started();
    expect(L.nextDeadline(untimed)).toBeNull();
    expect(L.expire(untimed, 1e9).phase).toBe('question');
  });
});
