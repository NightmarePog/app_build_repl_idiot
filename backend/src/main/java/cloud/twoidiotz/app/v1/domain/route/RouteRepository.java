package cloud.twoidiotz.app.v1.domain.route;

import cloud.twoidiotz.app.shared.sql.SqlFile;
import cloud.twoidiotz.app.shared.web.PublicUrls;
import cloud.twoidiotz.app.v1.domain.line.RouteDirection;
import cloud.twoidiotz.app.v1.domain.trip.StopSummaryResponse;
import java.util.List;
import java.util.Optional;
import java.util.stream.IntStream;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Routes with their stops in plain SQL: route stops have their own IDs that calls of trips refer
 * to, which JPA cannot keep when it writes a list of stops (see RouteModel).
 */
@Repository
@RequiredArgsConstructor
class RouteRepository {
  private static final String STOPS = SqlFile.read("route/stops.sql");

  record Route(long id, long lineId, RouteDirection direction) {}

  private final NamedParameterJdbcTemplate jdbc;

  Optional<Route> find(long id) {
    return find("SELECT id, line_id, direction FROM route WHERE id = :routeId", id);
  }

  /** Holds the route until commit, so no trip can be added while it changes. */
  Optional<Route> findLocked(long id) {
    return find("SELECT id, line_id, direction FROM route WHERE id = :routeId FOR UPDATE", id);
  }

  List<RouteStopResponse> stops(long id) {
    return jdbc.query(
        STOPS,
        route(id),
        (row, index) ->
            new RouteStopResponse(
                row.getInt("stop_order"),
                new StopSummaryResponse(
                    row.getLong("id"),
                    row.getString("name"),
                    PublicUrls.imageUrl(row.getString("image_url")))));
  }

  boolean hasTrips(long id) {
    return Boolean.TRUE.equals(
        jdbc.queryForObject(
            "SELECT EXISTS (SELECT 1 FROM trip WHERE route_id = :routeId)",
            route(id),
            Boolean.class));
  }

  /** Holds the line until commit, so it cannot be deleted or get the same route twice. */
  boolean lockLine(long lineId) {
    return !jdbc.queryForList(
            "SELECT id FROM line WHERE id = :lineId FOR UPDATE",
            new MapSqlParameterSource("lineId", lineId),
            Long.class)
        .isEmpty();
  }

  /** Whether another route already runs on the line in this direction. */
  boolean taken(RouteInput input, long exceptId) {
    return Boolean.TRUE.equals(
        jdbc.queryForObject(
            """
            SELECT EXISTS (SELECT 1 FROM route
            WHERE line_id = :lineId AND direction = :direction::route_direction AND id <> :routeId)
            """,
            values(input).addValue("routeId", exceptId),
            Boolean.class));
  }

  long insert(RouteInput input) {
    return jdbc.queryForObject(
        """
        INSERT INTO route (line_id, direction)
        VALUES (:lineId, :direction::route_direction) RETURNING id
        """,
        values(input),
        Long.class);
  }

  void update(long id, RouteInput input) {
    jdbc.update(
        """
        UPDATE route SET line_id = :lineId, direction = :direction::route_direction
        WHERE id = :routeId
        """,
        values(input).addValue("routeId", id));
  }

  void replaceStops(long id, List<Long> stopIds) {
    jdbc.update("DELETE FROM route_stop WHERE route_id = :routeId", route(id));
    jdbc.batchUpdate(
        "INSERT INTO route_stop (route_id, stop_id, position) VALUES (:routeId, :stopId, :position)",
        IntStream.range(0, stopIds.size())
            .mapToObj(
                index ->
                    route(id)
                        .addValue("stopId", stopIds.get(index))
                        .addValue("position", index + 1))
            .toArray(MapSqlParameterSource[]::new));
  }

  void delete(long id) {
    jdbc.update("DELETE FROM route WHERE id = :routeId", route(id));
  }

  private Optional<Route> find(String sql, long id) {
    return jdbc
        .query(
            sql,
            route(id),
            (row, index) ->
                new Route(
                    row.getLong("id"),
                    row.getLong("line_id"),
                    RouteDirection.valueOf(row.getString("direction"))))
        .stream()
        .findFirst();
  }

  private static MapSqlParameterSource route(long id) {
    return new MapSqlParameterSource("routeId", id);
  }

  private static MapSqlParameterSource values(RouteInput input) {
    return new MapSqlParameterSource("lineId", input.lineId())
        .addValue("direction", input.direction().name());
  }
}
