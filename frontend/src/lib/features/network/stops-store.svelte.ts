import { browser } from '$app/environment';
import { getStops, type Stop } from '$lib/api/generated';
import { placeStops } from './lines.svelte';

/** One shared stops request for the header menus and the home page. */
let stops = $state<Stop[] | null>(null);
let failed = $state(false);
let pending: Promise<void> | null = null;

export function stopsList() {
  return stops;
}

export function stopsFailed() {
  return failed;
}

/** Counts the changes made in the administration; an answer from before one is out of date. */
let generation = 0;

export function loadStops(signal?: AbortSignal): Promise<void> {
  if (!browser) return Promise.resolve();
  if (stops || pending) return pending ?? Promise.resolve();
  return request(signal);
}

/** `quiet` keeps the list there is when no other one arrives. */
function request(signal?: AbortSignal, quiet = false): Promise<void> {
  const asked = generation;
  failed = false;
  const answer = getStops({
    throwOnError: true,
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(10_000)])
      : AbortSignal.timeout(10_000)
  })
    .then(({ data }) => {
      if (asked !== generation) return;
      if (JSON.stringify(data) === JSON.stringify(stops)) return;
      placeStops(data);
      stops = data;
    })
    .catch(() => {
      if (asked !== generation || signal?.aborted || quiet) return;
      failed = true;
      stops = null;
    })
    .finally(() => {
      if (asked === generation) pending = null;
    });
  pending = answer;
  return answer;
}

/**
 * After a change in the administration, or quietly when somebody comes back to the window. The old
 * list stays until the new one arrives.
 */
export function refreshStops(quiet = false): Promise<void> {
  if (!stops && !pending) return Promise.resolve();
  generation++;
  return request(undefined, quiet && !!stops);
}
