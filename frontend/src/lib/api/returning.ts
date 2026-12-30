/**
 * A page left open shows what was true when it loaded. When somebody comes back to its window,
 * everything on it is asked for again, quietly: what is there stays until the answer arrives, and
 * stays for good when none does.
 */
const refreshers = new Set<() => void>();

/** Coming back fires more than one event; data this fresh is not asked for again. */
const FRESH = 1_000;

/** Runs `refresh` whenever somebody comes back, until the returned function is called. */
export function onReturn(refresh: () => void) {
  refreshers.add(refresh);
  return () => {
    refreshers.delete(refresh);
  };
}

/** Listens for the whole app; `first` lets go of what is remembered before anything reloads. */
export function watchReturns(first: () => void) {
  let last = Date.now();
  function back() {
    if (document.visibilityState !== 'visible' || Date.now() - last < FRESH) return;
    last = Date.now();
    first();
    for (const refresh of refreshers) refresh();
  }
  window.addEventListener('focus', back);
  document.addEventListener('visibilitychange', back);
  return () => {
    window.removeEventListener('focus', back);
    document.removeEventListener('visibilitychange', back);
  };
}
