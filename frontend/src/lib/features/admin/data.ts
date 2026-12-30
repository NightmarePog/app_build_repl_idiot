import {
  getLine,
  getLines,
  getStops,
  getTrip,
  listLineTrips,
  type LineDetail,
  type Stop,
  type TripDetail,
  type TripSummary
} from '$lib/api/generated';
import { ResourceError, unwrap } from '$lib/api/resource.svelte';
import { placeStops } from '$lib/features/network/lines.svelte';
import { minutesOf } from '$lib/features/timetable/time';

/** Fresh data for the administration; the passenger pages keep their own shared copies. */
export async function fetchStops(signal: AbortSignal): Promise<Stop[]> {
  const stops = await unwrap(getStops({ signal }));
  placeStops(stops);
  return stops;
}

export async function fetchLines(signal: AbortSignal): Promise<LineDetail[]> {
  const lines = await unwrap(getLines({ signal }));
  return Promise.all(lines.map(({ id }) => unwrap(getLine({ path: { id }, signal }))));
}

export type LineWithTrips = { line: LineDetail; trips: TripSummary[] };

/** The id in an address; one that cannot be an id names no record. */
function recordId(id: string) {
  if (!/^\d{1,15}$/.test(id)) throw new ResourceError('missing');
  return Number(id);
}

/** One line and its trips; a missing record for an address that names none. */
export async function fetchLine(id: string, signal: AbortSignal): Promise<LineWithTrips> {
  const lineId = recordId(id);
  const [line, trips] = await Promise.all([
    unwrap(getLine({ path: { id: lineId }, signal })),
    unwrap(listLineTrips({ path: { lineId }, signal }))
  ]);
  return { line, trips };
}

/** One trip as it is now; passenger pages may still remember an older timetable. */
export async function fetchTrip(id: string, signal: AbortSignal): Promise<TripDetail> {
  return unwrap(getTrip({ path: { tripId: recordId(id) }, signal }));
}

/** Every trip of every line, in the order they leave. */
export async function fetchTrips(signal: AbortSignal): Promise<TripSummary[]> {
  const lines = await unwrap(getLines({ signal }));
  const trips = await Promise.all(
    lines.map(({ id }) => unwrap(listLineTrips({ path: { lineId: id }, signal })))
  );
  const start = (trip: TripSummary) => minutesOf(trip.departure_time, trip.departure_day_offset);
  return trips.flat().sort((a, b) => start(a) - start(b) || a.id - b.id);
}

export type StopWithLines = Stop & { lines: LineDetail[] };

export function withLines(stops: Stop[], lines: LineDetail[]): StopWithLines[] {
  return stops.map((stop) => ({
    ...stop,
    lines: lines.filter((line) =>
      line.routes.some((route) => route.stops.some(({ id }) => id === stop.id))
    )
  }));
}

export async function fetchStopsWithLines(signal: AbortSignal): Promise<StopWithLines[]> {
  return withLines(...(await Promise.all([fetchStops(signal), fetchLines(signal)])));
}
