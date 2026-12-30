import { refreshNetwork } from '$lib/features/network/lines.svelte';
import { refreshStops } from '$lib/features/network/stops-store.svelte';
import { forgetStop } from '$lib/features/stops/selected-stop';
import { forgetTrips } from '$lib/features/timetable/trips';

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

/** Why a record was not saved. */
export type Failure = Exclude<Outcome<unknown, unknown>['kind'], 'done'>;

const ROUTE_CHANGED = 'Trasa má mezitím jiné zastávky, otevřete prosím formulář znovu.';

/** The API answers in English; these are the reasons its validation gives. */
const REASONS: Record<string, string> = {
  'Is required': 'Toto pole je povinné.',
  'Must be a valid URL': 'Zadejte celou webovou adresu, například https://example.com/foto.jpg.',
  'Must be 1 to 255 characters long': 'Text musí mít 1 až 255 znaků.',
  'Must contain text, without control characters': 'Zadejte běžný text.',
  'Is already used by another stop': 'Zastávka s tímto názvem už existuje.',
  'Is already used by another line': 'Linka s tímto číslem už existuje.',
  'Is already used by another route of this line': 'Linka už tímto směrem trasu má.',
  'Must be a color like #4F46E5': 'Zadejte barvu, například #4F46E5.',
  'Must name at least two stops': 'Trasa musí mít aspoň dvě zastávky.',
  'Must be a number between -1000000 and 1000000': 'Zadejte číslo.',
  'Must be a number': 'Zadejte číslo.',
  'Is not an existing route': 'Trasa už neexistuje, někdo ji mezitím smazal.',
  'Is already the start of another trip of this route':
    'V tuhle dobu už po trase jiný spoj vyjíždí.',
  'Must be 0 at the first stop': 'Z první zastávky musí autobus odjet ještě před půlnocí.',
  'Is before the arrival': 'Odjezd je dřív než příjezd.',
  'Is more than an hour after the arrival': 'Autobus tu stojí přes hodinu.',
  'Is before the departure from the previous stop':
    'Příjezd je dřív než odjezd z předchozí zastávky.',
  'Is more than 2 hours after the previous stop': 'Cesta sem trvá víc než 2 hodiny.',
  'Must be within 12 hours of the start': 'Celá jízda může trvat nejvýš 12 hodin.',
  'Is not a stop of this route': ROUTE_CHANGED,
  'Is not in the order of the route': ROUTE_CHANGED,
  'Is there more than once': ROUTE_CHANGED,
  'Is required when x is set': 'Zadejte obě souřadnice, nebo žádnou.',
  'Is required when y is set': 'Zadejte obě souřadnice, nebo žádnou.'
};

const PATTERNS: [RegExp, string][] = [
  [/^Stop \d+ is missing$/, ROUTE_CHANGED],
  [/^Must be at most (\d+) characters long$/, 'Text může mít nejvýš $1 znaků.'],
  [/^Line \d+ does not exist$/, 'Linka už neexistuje, někdo ji mezitím smazal.'],
  [/^Stop \d+ does not exist$/, 'Některá zastávka už neexistuje, někdo ji mezitím smazal.'],
  [/^Stop \d+ appears on the route more than once$/, 'Každá zastávka může být na trase jen jednou.']
];

function inCzech(message: string) {
  const [pattern, text] = PATTERNS.find(([known]) => known.test(message)) ?? [];
  return REASONS[message] ?? (pattern && text ? message.replace(pattern, text) : message);
}

function problemsOf(body: unknown): Problem[] {
  const details = (body as { details?: Problem[] } | null)?.details;
  return Array.isArray(details)
    ? details.map(({ field, message }) => ({ field, message: inCzech(message) }))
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
    forgetTrips();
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
