import { refreshNetwork } from '$lib/features/network/lines.svelte';
import { refreshStops } from '$lib/features/network/stops-store.svelte';
import { forgetStop } from '$lib/features/stops/selected-stop';

/** One thing the server refused about a record: which field, and why (already in Czech). */
export type Problem = { field: string; message: string };

export type Outcome<T, Conflict> =
  | { kind: 'done'; data: T }
  | { kind: 'invalid'; problems: Problem[] }
  /** Refused because other records depend on this one. */
  | { kind: 'conflict'; body: Conflict }
  /** Somebody else deleted the record in the meantime. */
  | { kind: 'missing' }
  | { kind: 'login' }
  | { kind: 'unavailable' };

/** The API answers in English; these are the reasons its validation gives. */
const REASONS: Record<string, string> = {
  'Is required': 'Toto pole je povinné.',
  'Must be a valid URL': 'Zadejte celou webovou adresu, například https://example.com/foto.jpg.',
  'Must be 1 to 255 characters long': 'Text musí mít 1 až 255 znaků.',
  'Must be at most 255 characters long': 'Text může mít nejvýš 255 znaků.',
  'Must contain text, without control characters': 'Zadejte běžný text.',
  'Is already used by another stop': 'Zastávka s tímto názvem už existuje.',
  'Must be a number between -1000000 and 1000000': 'Zadejte číslo.',
  'Must be a number': 'Zadejte číslo.',
  'Is required when x is set': 'Zadejte obě souřadnice, nebo žádnou.',
  'Is required when y is set': 'Zadejte obě souřadnice, nebo žádnou.'
};

function problemsOf(body: unknown): Problem[] {
  const details = (body as { details?: Problem[] } | null)?.details;
  return Array.isArray(details)
    ? details.map(({ field, message }) => ({ field, message: REASONS[message] ?? message }))
    : [];
}

/** Sends one create, update or delete and sorts out how it ended. */
export async function save<T, Conflict = unknown>(
  call: (signal: AbortSignal) => Promise<{ data?: T; error?: unknown; response?: Response }>
): Promise<Outcome<T, Conflict>> {
  const { data, error, response } = await call(AbortSignal.timeout(15_000)).catch(() => ({
    data: undefined,
    error: undefined,
    response: undefined
  }));
  if (response?.ok) {
    // Passenger pages opened next must not show what they remember from before the change.
    forgetStop();
    void refreshStops();
    void refreshNetwork();
    return { kind: 'done', data: data as T };
  }
  switch (response?.status) {
    case 401:
      return { kind: 'login' };
    case 404:
      return { kind: 'missing' };
    case 409:
      return { kind: 'conflict', body: error as Conflict };
    case 400:
    case 422:
      return { kind: 'invalid', problems: problemsOf(error) };
    default:
      return { kind: 'unavailable' };
  }
}
