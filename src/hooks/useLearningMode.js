import { useSyncExternalStore } from 'react';

// One switch per device, shared by every game screen and remembered.
const KEY = 'meridian:learning';
const listeners = new Set();
let value = read();

function read() {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

function set(on) {
  value = on;
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // Private mode: the choice lasts until the page is closed.
  }
  listeners.forEach((notify) => notify());
}

const subscribe = (notify) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};

export function useLearningMode() {
  return [useSyncExternalStore(subscribe, () => value, () => false), set];
}
