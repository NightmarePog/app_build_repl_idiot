-- Stops of a route in travel order; stop_order counts them without the gaps position may have.
SELECT station.id, station.name, station.image_url,
    row_number() OVER (ORDER BY route_stop.position)::INT AS stop_order
FROM route_stop JOIN station ON station.id = route_stop.stop_id
WHERE route_stop.route_id = :routeId
ORDER BY route_stop.position
