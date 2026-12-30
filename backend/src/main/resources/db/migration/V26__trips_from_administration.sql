-- Trips added in the administration have no reference to the assignment's trips.json. Seeded trips
-- keep theirs; the format check stays, because a NULL passes it.
ALTER TABLE trip ALTER COLUMN source_ref DROP NOT NULL;
