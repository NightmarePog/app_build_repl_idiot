import { untrack } from 'svelte';
import { onReturn } from './returning';

/** Why a load failed: there is no such record, or the server did not give it. */
export class ResourceError extends Error {
  constructor(readonly kind: 'missing' | 'unavailable') {
    super(kind);
  }
}

/** The SDK result without throwOnError: data, or a ResourceError for 404 and other failures. */
export async function unwrap<T>(call: Promise<{ data?: T; response?: Response }>): Promise<T> {
  const { data, response } = await call;
  // A malformed id (400) is as much "no such record" as an unknown one (404).
  if (response?.status === 404 || response?.status === 400) throw new ResourceError('missing');
  if (data === undefined || !response?.ok) throw new ResourceError('unavailable');
  return data;
}

/**
 * One fetch pattern for every page: abort on change, 10 s timeout, retry, and a typed failure.
 * `load` throws a `ResourceError`; `unwrap` does that for a generated SDK call. While a retry
 * loads, the previous data stays on screen (`loading` is true). When `key` changes (another trip,
 * another line) the old data is dropped at once, so a page never shows the previous record under
 * the new id. A `live` resource also loads again when somebody comes back to the window; that
 * shows nothing unless it succeeds or the record is gone.
 */
export function createResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  key: () => unknown = () => null,
  { live = false } = {}
) {
  let data = $state<T | null>(null);
  let error = $state<'missing' | 'unavailable' | null>(null);
  let loading = $state(true);
  let attempt = $state(0);
  let lastKey: unknown = undefined;
  let quietly = false;

  if (live)
    $effect(() =>
      onReturn(() => {
        quietly = true;
        attempt++;
      })
    );

  $effect(() => {
    void attempt;
    const current = key();
    if (current !== lastKey) {
      data = null;
      lastKey = current;
    }
    const quiet = quietly && untrack(() => data) !== null;
    quietly = false;
    if (!quiet) {
      loading = true;
      error = null;
    }
    const controller = new AbortController();
    load(AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]))
      .then((value) => {
        if (!controller.signal.aborted) data = value;
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        const kind = cause instanceof ResourceError ? cause.kind : 'unavailable';
        if (quiet && kind === 'unavailable') return;
        data = null;
        error = kind;
      })
      .finally(() => {
        if (!controller.signal.aborted) loading = false;
      });
    return () => controller.abort();
  });

  return {
    get data() {
      return data;
    },
    get error() {
      return error;
    },
    get loading() {
      return loading;
    },
    retry: () => attempt++
  };
}
