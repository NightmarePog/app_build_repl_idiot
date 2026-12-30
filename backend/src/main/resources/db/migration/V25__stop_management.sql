-- Phase 5 stop management.
--
-- Whether a stop is a transfer follows from the routes, so it is computed when read (see
-- StationModel) instead of stored next to them, where editing a route would leave it stale.
ALTER TABLE station DROP COLUMN is_transfer;

-- A stop on a route cannot be deleted any more. Until now its route stops, and through them the
-- calls of every trip, were deleted with it.
ALTER TABLE route_stop DROP CONSTRAINT route_stop_stop_id_fkey;
ALTER TABLE route_stop ADD CONSTRAINT route_stop_stop_id_fkey
    FOREIGN KEY (stop_id) REFERENCES station (id) ON DELETE RESTRICT;

-- V22 with the scheme in any case: HTTPS://example.com is a valid URL too.
ALTER TABLE station DROP CONSTRAINT station_image_url_form;
ALTER TABLE station ADD CONSTRAINT station_image_url_form
    CHECK (image_url IS NULL OR image_url ~* '^(/|(https?|ftp)://)[^[:space:]]+$');
