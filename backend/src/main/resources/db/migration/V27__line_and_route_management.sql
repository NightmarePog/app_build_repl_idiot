-- Phase 5 line and route management.
--
-- A line with routes and a route with trips cannot be deleted any more. Until now everything
-- below them, down to the calls of every trip, was deleted with them.
ALTER TABLE route DROP CONSTRAINT route_line_id_fkey;
ALTER TABLE route ADD CONSTRAINT route_line_id_fkey
    FOREIGN KEY (line_id) REFERENCES line (id) ON DELETE RESTRICT;
ALTER TABLE trip DROP CONSTRAINT trip_route_id_fkey;
ALTER TABLE trip ADD CONSTRAINT trip_route_id_fkey
    FOREIGN KEY (route_id) REFERENCES route (id) ON DELETE RESTRICT;

-- V16 kept the line and direction of a route with trips. The administrator may change both: the
-- timetable depends only on the stops and their order, which stay guarded.
DROP TRIGGER route_keep_timetable ON route;
DROP FUNCTION route_keep_timetable();
