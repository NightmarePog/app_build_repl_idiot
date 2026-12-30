import type { Line, LineInput, LineRoute } from '$lib/api/generated';
import { LINE_TYPES } from '$lib/features/lines/line-style';

export type LineDraft = LineInput;
export type LineErrors = Partial<Record<keyof LineDraft, string>>;

/** Both directions of a line in the order they are shown. */
export const BOUNDS: { bound: LineRoute['bound']; label: string; hint: string }[] = [
  { bound: 'outbound', label: 'Tam', hint: 'Od první zastávky linky' },
  { bound: 'inbound', label: 'Zpět', hint: 'Zpátky k první zastávce linky' }
];

export const boundLabel = (bound: LineRoute['bound']) =>
  BOUNDS.find((item) => item.bound === bound)!.label;

/** Types stand alone in the administration, unlike in a passenger's "autobus, 7 zastávek". */
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Types to choose from; one the network does not know stays available on its own line. */
export function typeOptions(current: string) {
  const known = Object.entries(LINE_TYPES).map(([value, label]) => ({
    value,
    label: capital(label)
  }));
  return LINE_TYPES[current] ? known : [...known, { value: current, label: current }];
}

export const lineDraft = (line: Line | null): LineDraft => ({
  number: line?.number ?? '',
  name: line?.name ?? '',
  type: line?.type ?? 'bus',
  color: line?.color ?? '#E8590C'
});

/** The colour as the API wants it ("4f46e5" is enough to type), or null. */
export function colorOf(text: string) {
  const value = text.trim().replace(/^#?/, '#').toUpperCase();
  return /^#[0-9A-F]{6}$/.test(value) ? value : null;
}

/** The same rules the API applies, so nothing it would refuse is sent. */
export function checkLine(draft: LineDraft): LineErrors {
  const errors: LineErrors = {};
  const [number, name] = [draft.number.trim(), draft.name.trim()];
  if (!number) errors.number = 'Vyplňte číslo linky.';
  else if (number.length > 20) errors.number = 'Číslo může mít nejvýš 20 znaků.';
  if (!name) errors.name = 'Vyplňte název linky.';
  else if (name.length > 255) errors.name = 'Název může mít nejvýš 255 znaků.';
  if (!colorOf(draft.color)) errors.color = 'Zadejte barvu, například #4F46E5.';
  return errors;
}

/** What is sent once `checkLine` finds nothing. */
export const lineInput = (draft: LineDraft): LineInput => ({
  number: draft.number.trim(),
  name: draft.name.trim(),
  type: draft.type,
  color: colorOf(draft.color) ?? draft.color
});
