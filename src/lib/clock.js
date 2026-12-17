// The process clock.
//
// Every time-dependent decision -- rolling windows, quota resets, cooldowns,
// UTC rollovers, paid holds -- reads time through this one function, so a test
// can move time without sleeping. Production never sets it: clockNow() is
// Date.now.
//
// A null source is the production default, which also means a test that forgets
// to reset cannot leak a frozen clock into the next one: resetClock() restores
// the real time.
let source = null;

export function clockNow() {
  return source ? source() : Date.now();
}

export function setClock(fn) {
  source = typeof fn === 'function' ? fn : null;
}

export function resetClock() {
  source = null;
}
