import type { LineDetail, TripSummary } from '$lib/api/generated';
import type { StopWithLines } from './data';

export type LineOverview = {
  line: LineDetail;
  /** Both ends of the outbound route; null while the line has no route. */
  ends: { from: string; to: string } | null;
  trips: number;
  first: TripSummary | null;
  last: TripSummary | null;
};

/** One row per line. `trips` come in the order they leave (see fetchTrips). */
export function lineOverviews(lines: LineDetail[], trips: TripSummary[]): LineOverview[] {
  return lines.map((line) => {
    const own = trips.filter((trip) => trip.line.id === line.id);
    const route = line.routes.find(({ bound }) => bound === 'outbound') ?? line.routes.at(0);
    const from = route?.stops.at(0);
    const to = route?.stops.at(-1);
    return {
      line,
      ends: from && to ? { from: from.name, to: to.name } : null,
      trips: own.length,
      first: own.at(0) ?? null,
      last: own.at(-1) ?? null
    };
  });
}

/** Records a passenger cannot use yet: a stop nothing serves, a line nothing runs on. */
export function loose(stops: StopWithLines[], rows: LineOverview[]) {
  return {
    stops: stops.filter((stop) => !stop.lines.length),
    lines: rows.filter((row) => !row.trips).map(({ line }) => line)
  };
}
