-- Phase 5 trip management: a timetable has every stop of the route exactly once.
--
-- Since V25 and V27 a stop on a route, a route with trips and the stops of such a route are kept,
-- so no trip loses a call any more and the repairs for that case (V15, V17) go away.
DROP TRIGGER stop_time_fold_terminal_dwell ON stop_time;
DROP FUNCTION trip_fold_terminal_dwell();

ALTER TABLE stop_time DROP CONSTRAINT stop_time_route_stop_fkey;
ALTER TABLE stop_time ADD CONSTRAINT stop_time_route_stop_fkey
    FOREIGN KEY (route_stop_id, route_id) REFERENCES route_stop (id, route_id) ON DELETE RESTRICT;

-- V14 let a route with trips grow at its end; those trips would miss the new stop.
CREATE OR REPLACE FUNCTION route_stop_keep_timetable_order() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM trip WHERE route_id = NEW.route_id) THEN
        RAISE EXCEPTION 'route % has trips, no stop can be added to it', NEW.route_id
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END $$;

-- Replaces the V17 body. The bus may wait at the first and the last stop as at any other: it comes
-- there before it leaves (stop_time_arrival_before_departure), at most an hour earlier (V13).
CREATE OR REPLACE FUNCTION trip_check_timetable() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    checked BIGINT;
    checked_route BIGINT;
BEGIN
    -- Each branch only touches fields its table has; plpgsql resolves record fields lazily.
    IF TG_TABLE_NAME = 'trip' THEN
        checked := NEW.id;
    ELSIF TG_OP = 'DELETE' THEN
        checked := OLD.trip_id;
    ELSE
        checked := NEW.trip_id;
    END IF;
    SELECT route_id INTO checked_route FROM trip WHERE id = checked;
    IF NOT FOUND THEN
        RETURN NULL; -- the whole trip was deleted
    END IF;
    -- No stop can be there twice (primary key) or belong to another route (foreign key).
    IF (SELECT count(*) FROM stop_time WHERE trip_id = checked)
        <> (SELECT count(*) FROM route_stop WHERE route_id = checked_route) THEN
        RAISE EXCEPTION 'trip % does not have every stop of its route', checked
            USING ERRCODE = 'check_violation';
    END IF;
    IF (SELECT st.departure_time
        FROM stop_time st JOIN route_stop rs ON rs.id = st.route_stop_id
        WHERE st.trip_id = checked ORDER BY rs.position LIMIT 1) >= INTERVAL '24 hours' THEN
        RAISE EXCEPTION 'trip % must start before 24:00 of its operating day', checked
            USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (
        SELECT 1 FROM (
            SELECT st.arrival_time,
                lag(st.departure_time) OVER (ORDER BY rs.position) AS previous
            FROM stop_time st JOIN route_stop rs ON rs.id = st.route_stop_id
            WHERE st.trip_id = checked
        ) ordered WHERE arrival_time < previous) THEN
        RAISE EXCEPTION 'trip % arrives at a stop before leaving the previous one', checked
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NULL;
END $$;
