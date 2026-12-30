INSERT INTO stop_time (trip_id, route_id, route_stop_id, arrival_time, departure_time)
VALUES (:tripId, :routeId, :routeStopId, make_interval(mins => :arrival), make_interval(mins => :departure))
