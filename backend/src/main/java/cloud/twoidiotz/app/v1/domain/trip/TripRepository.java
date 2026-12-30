package cloud.twoidiotz.app.v1.domain.trip;

import cloud.twoidiotz.app.shared.sql.SqlFile;
import cloud.twoidiotz.app.v1.domain.line.RouteDirection;
import cloud.twoidiotz.app.v1.domain.trip.TripRow.Departure;
import cloud.twoidiotz.app.v1.domain.trip.TripRow.Line;
import cloud.twoidiotz.app.v1.domain.trip.TripRow.Stop;
import cloud.twoidiotz.app.v1.domain.trip.TripRow.StopTime;
import cloud.twoidiotz.app.v1.domain.trip.TripRow.Trip;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Optional;
import java.util.SequencedMap;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/** The timetable in plain SQL (resources/sql/trip); times are INTERVALs handled as minutes. */
@Repository
class TripRepository {
  private static final String TRIP = SqlFile.read("trip/trip.sql");
  private static final String LINE_TRIPS = SqlFile.read("trip/line-trips.sql");
  private static final String STOPS = SqlFile.read("trip/stops.sql");
  private static final String INSERT_CALL = SqlFile.read("trip/insert-call.sql");
  private static final String DEPARTURES = SqlFile.read("trip/departures.sql");

  private final NamedParameterJdbcTemplate jdbc;

  TripRepository(NamedParameterJdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  Optional<Trip> trip(long tripId) {
    return jdbc
        .query(TRIP, new MapSqlParameterSource("tripId", tripId), (row, index) -> trip(row))
        .stream()
        .findFirst();
  }

  List<Trip> ofLine(long lineId) {
    return jdbc.query(
        LINE_TRIPS, new MapSqlParameterSource("lineId", lineId), (row, index) -> trip(row));
  }

  List<StopTime> stops(long tripId) {
    return jdbc.query(
        STOPS,
        new MapSqlParameterSource("tripId", tripId),
        (row, index) ->
            new StopTime(
                row.getInt("stop_order"),
                stop(row, "id", "name", "image_url"),
                row.getInt("arrival_minute"),
                row.getInt("departure_minute")));
  }

  List<Departure> departures(long stopId) {
    return jdbc.query(
        DEPARTURES,
        new MapSqlParameterSource("stopId", stopId),
        (row, index) ->
            new Departure(
                row.getLong("trip_id"),
                line(row),
                RouteDirection.valueOf(row.getString("direction")),
                stop(row, "dest_id", "dest_name", "dest_image"),
                row.getInt("arrival_minute"),
                row.getInt("departure_minute"),
                row.getString("block_ref")));
  }

  /** Holds the route until commit, so its stops cannot change under a trip being saved. */
  boolean lockRoute(long routeId) {
    return !jdbc.queryForList(
            "SELECT id FROM route WHERE id = :routeId FOR UPDATE",
            new MapSqlParameterSource("routeId", routeId),
            Long.class)
        .isEmpty();
  }

  /** Stop IDs of a route in travel order, each with the ID of its route stop. */
  SequencedMap<Long, Long> routeStops(long routeId) {
    var stops = new LinkedHashMap<Long, Long>();
    jdbc.query(
        "SELECT stop_id, id FROM route_stop WHERE route_id = :routeId ORDER BY position",
        new MapSqlParameterSource("routeId", routeId),
        (RowCallbackHandler) row -> stops.put(row.getLong("stop_id"), row.getLong("id")));
    return stops;
  }

  long insert(long routeId) {
    return jdbc.queryForObject(
        "INSERT INTO trip (route_id) VALUES (:routeId) RETURNING id",
        new MapSqlParameterSource("routeId", routeId),
        Long.class);
  }

  /** Moves a trip to a route without its calls; false when there is no such trip. */
  boolean clear(long tripId, long routeId) {
    var parameters = new MapSqlParameterSource("tripId", tripId).addValue("routeId", routeId);
    jdbc.update("DELETE FROM stop_time WHERE trip_id = :tripId", parameters);
    return jdbc.update("UPDATE trip SET route_id = :routeId WHERE id = :tripId", parameters) > 0;
  }

  void insertCalls(long tripId, long routeId, List<Timetable.Call> calls) {
    jdbc.batchUpdate(
        INSERT_CALL,
        calls.stream()
            .map(
                call ->
                    new MapSqlParameterSource("tripId", tripId)
                        .addValue("routeId", routeId)
                        .addValue("routeStopId", call.routeStopId())
                        .addValue("arrival", call.arrival())
                        .addValue("departure", call.departure()))
            .toArray(MapSqlParameterSource[]::new));
    // The timetable rules are checked at commit by default, too late to answer with the reason.
    jdbc.getJdbcOperations().execute("SET CONSTRAINTS ALL IMMEDIATE");
  }

  boolean delete(long tripId) {
    return jdbc.update(
            "DELETE FROM trip WHERE id = :tripId", new MapSqlParameterSource("tripId", tripId))
        > 0;
  }

  private static Trip trip(ResultSet row) throws SQLException {
    return new Trip(
        row.getLong("trip_id"),
        row.getLong("route_id"),
        line(row),
        RouteDirection.valueOf(row.getString("direction")),
        stop(row, "origin_id", "origin_name", "origin_image"),
        stop(row, "dest_id", "dest_name", "dest_image"),
        row.getInt("start_minute"),
        row.getString("block_ref"));
  }

  private static Line line(ResultSet row) throws SQLException {
    return new Line(
        row.getLong("line_id"),
        row.getString("number"),
        row.getString("line_name"),
        row.getString("type"),
        row.getString("color"));
  }

  private static Stop stop(ResultSet row, String id, String name, String image)
      throws SQLException {
    return new Stop(row.getLong(id), row.getString(name), row.getString(image));
  }
}
