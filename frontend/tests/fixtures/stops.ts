import { fakerCS_CZ as faker } from '@faker-js/faker';
import type { Stop } from '../../src/lib/api/generated/types.gen';
import { STOP_PLACES } from '../../src/lib/features/network/routes.geo';

export function createStop(id: number, overrides: Partial<Stop> = {}): Stop {
  faker.seed(id);
  return {
    id,
    name: faker.location.street(),
    image_url: null,
    wheelchair_accessible: faker.datatype.boolean(),
    has_shelter: faker.datatype.boolean(),
    has_ticket_machine: faker.datatype.boolean(),
    has_bench: false,
    has_display: false,
    is_transfer: false,
    // A seeded name comes with its place on the map; any other stop has none.
    x: STOP_PLACES[overrides.name ?? '']?.[0] ?? null,
    y: STOP_PLACES[overrides.name ?? '']?.[1] ?? null,
    ...overrides
  };
}
