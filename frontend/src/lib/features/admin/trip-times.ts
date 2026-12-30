import { clock, minutesOf } from '../timetable/time';

/** The API's limits: longer than this is a typo, not a bus. */
const LONGEST_WAIT = 60;
const LONGEST_HOP = 2 * 60;
const LONGEST_TRIP = 12 * 60;
/** Minutes between stops before anybody says how long the bus really takes. */
export const USUAL_HOP = 3;

/** Times at one stop as they are typed. */
export type Times = { arrival: string; departure: string };
/** Times at one stop in minutes after midnight of the day the trip starts (00:14 is 1454). */
export type Minutes = { arrival: number; departure: number };
export type TimeErrors = Partial<Times>[];

/** "7:30", "7.30", "730" and "0730" are all 07:30; null for anything that is no time. */
export function timeOf(text: string) {
  const [, hours, minutes] = /^(\d{1,2})[:.,\s]?(\d{2})$/.exec(text.trim()) ?? [];
  if (!hours || Number(hours) > 23 || Number(minutes) > 59) return null;
  return `${hours.padStart(2, '0')}:${minutes}`;
}

/** Times at every stop when the bus leaves the first one at `start`. */
export function timesFrom(pattern: Minutes[], start: number): Times[] {
  const shift = start - (pattern[0]?.departure ?? 0);
  return pattern.map(({ arrival, departure }) => ({
    arrival: clock(arrival + shift),
    departure: clock(departure + shift)
  }));
}

export const usualPattern = (stops: number): Minutes[] =>
  Array.from({ length: stops }, (_, index) => ({
    arrival: index * USUAL_HOP,
    departure: index * USUAL_HOP
  }));

const problem = (text: string) => (text.trim() ? 'Zadejte čas, například 07:30.' : 'Vyplňte čas.');

/**
 * Reads the typed timetable. Nobody has to say which times fall on the next day: a time that is
 * earlier on the clock is after midnight when the bus could have got there by then (23:58, then
 * 00:04), otherwise it is a mistake (10:05, then 10:04).
 */
export function readTimes(rows: Times[]): { minutes: Minutes[]; errors: TimeErrors } {
  const errors: TimeErrors = rows.map(() => ({}));
  const minutes = rows.map(() => ({ arrival: NaN, departure: NaN }));
  let last = NaN;

  /** The first moment after `last` with this time; far ahead means it was meant before it. */
  function next(time: string) {
    if (Number.isNaN(last)) return { at: minutesOf(time), gap: 0 };
    const gap = (((minutesOf(time) - last) % 1440) + 1440) % 1440;
    return gap > 720 ? { at: last + gap - 1440, gap: -1 } : { at: last + gap, gap };
  }

  rows.forEach((row, index) => {
    const [arrival, departure] = [timeOf(row.arrival), timeOf(row.departure)];
    // The rest is measured from the last time that made sense, so one mistake is reported once.
    let arrived = false;
    if (!arrival) errors[index].arrival = problem(row.arrival);
    else {
      const { at, gap } = next(arrival);
      minutes[index].arrival = at;
      if (gap < 0) errors[index].arrival = 'Příjezd je dřív než odjezd z předchozí zastávky.';
      else {
        if (gap > LONGEST_HOP) errors[index].arrival = 'Cesta sem trvá víc než 2 hodiny.';
        arrived = true;
        last = at;
      }
    }
    if (!departure) errors[index].departure = problem(row.departure);
    else {
      const { at, gap } = next(departure);
      minutes[index].departure = at;
      if (arrived && gap < 0) errors[index].departure = 'Odjezd je dřív než příjezd.';
      if (arrived && gap > LONGEST_WAIT) errors[index].departure = 'Autobus tu stojí přes hodinu.';
      if (gap >= 0) last = at;
    }
  });

  // The first departure fills in the rest, so an empty timetable misses just that one.
  if (rows.length && rows.every((row) => !row.arrival.trim() && !row.departure.trim()))
    return {
      minutes,
      errors: rows.map((_, i) => (i ? {} : { departure: 'Vyplňte první odjezd.' }))
    };

  if (minutes[0]?.departure >= 1440)
    errors[0].departure ??= 'Z první zastávky musí autobus odjet ještě před půlnocí.';
  const end = rows.length - 1;
  if (end > 0 && minutes[end].arrival - minutes[0].departure > LONGEST_TRIP)
    errors[end].arrival ??= 'Celá jízda může trvat nejvýš 12 hodin.';
  return { minutes, errors };
}

export const hasErrors = (errors: TimeErrors) =>
  errors.some(({ arrival, departure }) => arrival || departure);
