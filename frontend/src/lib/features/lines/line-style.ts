import type { Line } from '$lib/api/generated';

/** Line types the network uses; the API sends `type` as free text, so others fall back. */
export const LINE_TYPES: Record<string, string> = {
  bus: 'autobus',
  tram: 'tramvaj',
  trolleybus: 'trolejbus',
  metro: 'metro',
  night: 'noční linka',
  shuttle: 'kyvadlová doprava',
  replacement: 'náhradní doprava'
};

/** Short mode label for compact meta lines ("autobus"), falling back to the raw API value. */
export function typeNoun(type: Line['type']) {
  return LINE_TYPES[type.toLowerCase()] ?? type;
}

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex: string) {
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** Near-black or white text, whichever reads better on the line colour. */
export function inkFor(hex: string) {
  const l = luminance(hex);
  return (l + 0.05) / 0.05 >= 1.05 / (l + 0.05)
    ? 'var(--ink-on-line-dark)'
    : 'var(--ink-on-line-light)';
}

/**
 * Pale line colours (under 3:1 against white, WCAG 1.4.11) get a dark keyline on light
 * surfaces, the way TfL cases the yellow Circle line. Apply the `line-cased` class.
 */
export function isPale(hex: string) {
  return 1.05 / (luminance(hex) + 0.05) < 3;
}
