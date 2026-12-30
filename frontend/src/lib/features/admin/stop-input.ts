import type { Stop, StopInput } from '$lib/api/generated';
import { mapPosition } from '$lib/features/network/place';
import type { EquipmentField } from '$lib/features/stops/amenities';

/** The stop form as typed: coordinates stay text until the form is saved. */
export type StopDraft = Record<EquipmentField, boolean> & {
  name: string;
  image_url: string;
  x: string;
  y: string;
};

export type StopErrors = Partial<Record<'name' | 'image_url' | 'x' | 'y', string>>;

/** Coordinates are shown and read the Czech way, with a decimal comma. */
export const coordinate = (value: number | null) =>
  value === null ? '' : String(value).replace('.', ',');

/** Null for an empty field, NaN for text that is not a number. */
export function parseCoordinate(text: string): number | null {
  const value = text.trim().replace(',', '.').replace('−', '-');
  if (!value) return null;
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(value) ? Number(value) : NaN;
}

export function stopDraft(stop: Stop | null): StopDraft {
  return {
    name: stop?.name ?? '',
    image_url: stop?.image_url ?? '',
    x: coordinate(stop?.x ?? null),
    y: coordinate(stop?.y ?? null),
    wheelchair_accessible: stop?.wheelchair_accessible ?? false,
    has_shelter: stop?.has_shelter ?? false,
    has_ticket_machine: stop?.has_ticket_machine ?? false,
    has_bench: stop?.has_bench ?? false,
    has_display: stop?.has_display ?? false
  };
}

function isWebAddress(text: string) {
  if (/\s/.test(text) || !URL.canParse(text)) return false;
  return /^https?:$/.test(new URL(text).protocol) && /^https?:\/\/[^/]/i.test(text);
}

/** The same rules the API applies, so nothing it would refuse is sent. */
export function checkStop(draft: StopDraft): StopErrors {
  const errors: StopErrors = {};
  const name = draft.name.trim();
  if (!name) errors.name = 'Vyplňte název zastávky.';
  else if (name.length > 255) errors.name = 'Název může mít nejvýš 255 znaků.';

  const image = draft.image_url.trim();
  if (image && !isWebAddress(image))
    errors.image_url = 'Zadejte celou webovou adresu, například https://example.com/foto.jpg.';
  else if (image.length > 255) errors.image_url = 'Adresa může mít nejvýš 255 znaků.';

  const [x, y] = [parseCoordinate(draft.x), parseCoordinate(draft.y)];
  if (Number.isNaN(x)) errors.x = 'Zadejte číslo, například 39,37.';
  if (Number.isNaN(y)) errors.y = 'Zadejte číslo, například 24,84.';
  if (!errors.x && !errors.y) {
    if (x === null && y !== null) errors.x = 'Zadejte obě souřadnice, nebo žádnou.';
    else if (y === null && x !== null) errors.y = 'Zadejte obě souřadnice, nebo žádnou.';
    else if (x !== null && y !== null && !mapPosition(x, y))
      errors.x = 'Tohle místo leží mimo mapu kampusu.';
  }
  return errors;
}

/** What is sent once `checkStop` finds nothing. */
export function stopInput(draft: StopDraft): StopInput {
  const { name, image_url, x, y, ...equipment } = draft;
  return {
    ...equipment,
    name: name.trim(),
    image_url: image_url.trim() || null,
    x: parseCoordinate(x),
    y: parseCoordinate(y)
  };
}
