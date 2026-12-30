package cloud.twoidiotz.app;

import static org.junit.jupiter.api.Assertions.*;

import java.net.URI;
import java.net.http.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.StreamSupport;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Phase 5: routes and trips are created, replaced and deleted through the API. */
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class NetworkEditIntegrationTest {
  private static final String PREFIX = "Network edit ";

  @LocalServerPort int port;
  @Autowired JdbcTemplate sql;
  private final JsonMapper mapper = JsonMapper.builder().build();
  private String token;
  private long line;
  private List<Long> stops;

  @BeforeEach
  void createNetwork() throws Exception {
    token = AdminLogin.token(port);
    line =
        id(
            request(
                "POST",
                "/lines",
                """
                {"number":"NE1","name":"%s","type":"bus","color":"#4F46E5"}
                """
                    .formatted(PREFIX)));
    stops = new ArrayList<>();
    for (var index = 0; index < 4; index++) {
      stops.add(
          id(
              request(
                  "POST",
                  "/stops",
                  """
                  {"name":"%s%d","wheelchair_accessible":true,"has_shelter":true,
                   "has_ticket_machine":false}
                  """
                      .formatted(PREFIX, index))));
    }
  }

  @AfterEach
  void removeNetwork() {
    var ours = " IN (SELECT id FROM line WHERE name LIKE ?)";
    sql.update(
        "DELETE FROM trip WHERE route_id IN (SELECT id FROM route WHERE line_id" + ours + ")",
        PREFIX + "%");
    sql.update("DELETE FROM route WHERE line_id" + ours, PREFIX + "%");
    sql.update("DELETE FROM line WHERE name LIKE ?", PREFIX + "%");
    sql.update("DELETE FROM station WHERE name LIKE ?", PREFIX + "%");
  }

  @Test
  void createsReadsReplacesAndDeletesRoutes() throws Exception {
    var created = request("POST", "/routes", route("outbound", stops.subList(0, 3)));
    assertEquals(201, created.statusCode(), created.body());
    var route = mapper.readTree(created.body());
    var path = "/routes/" + route.get("id").asLong();
    assertEquals("/api/v1" + path, created.headers().firstValue("Location").orElseThrow());
    assertEquals(Set.of("id", "line_id", "direction", "stops"), Set.copyOf(route.propertyNames()));
    assertEquals(line, route.get("line_id").asLong());
    assertEquals("outbound", route.get("direction").asString());
    assertEquals(stops.subList(0, 3), stopIds(route));
    assertEquals(PREFIX + "1", route.at("/stops/1/stop/name").asString());
    assertEquals(2, route.at("/stops/1/stop_order").asInt());
    assertEquals(route, mapper.readTree(request("GET", path, null).body()));

    var reversed = List.of(stops.get(3), stops.get(1), stops.get(0));
    var replaced = request("PUT", path, route("inbound", reversed));
    assertEquals(200, replaced.statusCode(), replaced.body());
    assertEquals(reversed, stopIds(mapper.readTree(replaced.body())));
    // The line shows the change at once, in the order given.
    var detail = mapper.readTree(request("GET", "/lines/" + line, null).body());
    assertEquals(1, detail.get("routes").size());
    assertEquals("inbound", detail.at("/routes/0/bound").asString());
    assertEquals(
        reversed,
        StreamSupport.stream(detail.at("/routes/0/stops").spliterator(), false)
            .map(stop -> stop.get("id").asLong())
            .toList());

    assertEquals(204, request("DELETE", path, null).statusCode());
    for (var method : List.of("GET", "DELETE")) {
      assertEquals(404, request(method, path, null).statusCode());
    }
    assertEquals(404, request("PUT", path, route("inbound", reversed)).statusCode());
    assertEquals(204, request("DELETE", "/lines/" + line, null).statusCode());
    for (var id : List.of("0", "x")) {
      for (var method : List.of("GET", "DELETE")) {
        assertEquals(400, request(method, "/routes/" + id, null).statusCode());
      }
      assertRefused("PUT", "/routes/" + id, route("inbound", reversed), "id");
    }
  }

  @Test
  void invalidRoutesNameTheField() throws Exception {
    assertEquals(
        201, request("POST", "/routes", route("outbound", stops.subList(0, 2))).statusCode());
    assertInvalid("/routes", route("outbound", stops.subList(0, 2)), "direction");
    assertInvalid("/routes", route("sideways", stops.subList(0, 2)), "direction");
    assertInvalid("/routes", route("inbound", stops.subList(0, 1)), "stop_ids");
    assertInvalid("/routes", route("inbound", List.of()), "stop_ids");
    assertInvalid("/routes", route("inbound", List.of(stops.get(0), 9999999L)), "stop_ids");
    assertInvalid("/routes", route("inbound", List.of(stops.get(0), stops.get(0))), "stop_ids");
    assertInvalid(
        "/routes", route("inbound", stops).replace("" + stops.get(3), "null"), "stop_ids");
    assertInvalid(
        "/routes", route("inbound", stops).replace("" + stops.get(3), "\"x\""), "stop_ids");
    assertInvalid(
        "/routes",
        route("inbound", stops).replace("\"line_id\":" + line, "\"line_id\":9999999"),
        "line_id");
    assertInvalid("/routes", "{}", "line_id", "direction", "stop_ids");
    var reasons =
        request("POST", "/routes", route("inbound", List.of(stops.get(0), stops.get(0), 9999999L)))
            .body();
    assertTrue(reasons.contains("Stop " + stops.get(0) + " appears on the route more than once"));
    assertTrue(reasons.contains("Stop 9999999 does not exist"));
    assertEquals(
        1, sql.queryForObject("SELECT count(*) FROM route WHERE line_id = ?", int.class, line));
  }

  @Test
  void routeWithTripsKeepsItsStops() throws Exception {
    var route = id(request("POST", "/routes", route("outbound", stops.subList(0, 3))));
    var trip = id(request("POST", "/trips", trip(route, 9 * 60, stops.subList(0, 3))));
    var path = "/routes/" + route;
    var timetable = request("GET", "/trips/" + trip, null).body();
    assertError(409, "Route has trips, delete them first", request("DELETE", path, null));
    assertError(
        409, "Line has routes, delete them first", request("DELETE", "/lines/" + line, null));
    for (var other :
        List.of(stops, stops.subList(0, 2), stops.subList(0, 3).reversed(), stops.subList(1, 4))) {
      assertError(
          409,
          "Route has trips, its stops cannot change",
          request("PUT", path, route("outbound", other)));
    }
    assertEquals(timetable, request("GET", "/trips/" + trip, null).body());

    // The line and direction may change, and the trips follow.
    var target =
        id(
            request(
                "POST",
                "/lines",
                """
                {"number":"NE2","name":"%s2","type":"bus","color":"#4F46E5"}
                """
                    .formatted(PREFIX)));
    var moved =
        request(
            "PUT",
            path,
            route("inbound", stops.subList(0, 3))
                .replace("\"line_id\":" + line, "\"line_id\":" + target));
    assertEquals(200, moved.statusCode(), moved.body());
    var detail = mapper.readTree(request("GET", "/trips/" + trip, null).body());
    assertEquals("inbound", detail.get("direction").asString());
    assertEquals("NE2", detail.at("/line/number").asString());
    assertEquals(stops.subList(0, 3), stopIds(detail));
    assertEquals(204, request("DELETE", "/lines/" + line, null).statusCode());
    line = target;
    assertEquals(204, request("DELETE", "/trips/" + trip, null).statusCode());
    assertEquals(200, request("PUT", path, route("inbound", stops)).statusCode());
  }

  @Test
  void createsReplacesAndDeletesTrips() throws Exception {
    var route = id(request("POST", "/routes", route("outbound", stops)));
    var created = request("POST", "/trips", trip(route, 23 * 60 + 55, stops));
    assertEquals(201, created.statusCode(), created.body());
    var trip = mapper.readTree(created.body());
    var path = "/trips/" + trip.get("id").asLong();
    assertEquals("/api/v1" + path, created.headers().firstValue("Location").orElseThrow());
    assertEquals(trip, mapper.readTree(request("GET", path, null).body()));
    assertEquals("23:55", trip.get("departure_time").asString());
    assertEquals("00:01", trip.at("/stops/2/arrival_time").asString());
    assertEquals(1, trip.at("/stops/2/arrival_day_offset").asInt());
    assertTrue(trip.get("block_ref").isNull());
    assertEquals(1, departures(stops.get(1), trip));

    // Moved to another route of the line, with a wait before the start and after the end.
    var back = id(request("POST", "/routes", route("inbound", stops.subList(0, 3).reversed())));
    var waiting =
        trip(back, 8 * 60, stops.subList(0, 3).reversed())
            .replaceFirst("\"arrival_time\":\"08:00\"", "\"arrival_time\":\"07:50\"")
            .replaceFirst("\"departure_time\":\"08:06\"", "\"departure_time\":\"08:15\"");
    var replaced = request("PUT", path, waiting);
    assertEquals(200, replaced.statusCode(), replaced.body());
    var moved = mapper.readTree(replaced.body());
    assertEquals(trip.get("id"), moved.get("id"));
    assertEquals(back, moved.get("route_id").asLong());
    assertEquals("inbound", moved.get("direction").asString());
    assertEquals(stops.subList(0, 3).reversed(), stopIds(moved));
    assertEquals("08:00", moved.get("departure_time").asString());
    assertEquals("07:50", moved.at("/stops/0/arrival_time").asString());
    assertEquals("08:15", moved.at("/stops/2/departure_time").asString());
    assertEquals(0, departures(stops.get(3), trip));

    // The same trip may be saved again without colliding with itself.
    assertEquals(200, request("PUT", path, trip(route, 8 * 60, stops)).statusCode());
    var other = id(request("POST", "/trips", trip(route, 10 * 60, stops)));
    var kept = request("GET", path, null).body();
    assertRefused("PUT", path, trip(route, 10 * 60, stops), "stops[1].departure_time");
    assertRefused("PUT", path, trip(route, 9 * 60, stops.subList(0, 3)), "stops");
    assertEquals(kept, request("GET", path, null).body());

    assertEquals(204, request("DELETE", path, null).statusCode());
    assertEquals(204, request("DELETE", "/trips/" + other, null).statusCode());
    for (var method : List.of("GET", "DELETE")) {
      assertEquals(404, request(method, path, null).statusCode());
    }
    assertEquals(404, request("PUT", path, trip(route, 8 * 60, stops)).statusCode());
    assertError(400, "Invalid trip ID", request("DELETE", "/trips/x", null));
    assertRefused("PUT", "/trips/-1", trip(route, 8 * 60, stops), "id");
    assertEquals(204, request("DELETE", "/routes/" + back, null).statusCode());
  }

  @Test
  void invalidTripsNameTheField() throws Exception {
    var route = id(request("POST", "/routes", route("outbound", stops.subList(0, 3))));
    var valid = trip(route, 9 * 60, stops.subList(0, 3));
    assertInvalid("/trips", valid.replace("09:03", "25:00"), "stops[2].arrival_time");
    assertInvalid("/trips", valid.replace("09:03", "9:03"), "stops[2].arrival_time");
    assertInvalid("/trips", valid.replace("09:03", "08:59"), "stops[2].arrival_time");
    assertInvalid(
        "/trips",
        valid.replace("\"stop_id\":" + stops.get(2), "\"stop_id\":null"),
        "stops[3].stop_id");
    assertInvalid("/trips", trip(route, 9 * 60, stops), "stops[4].stop_id");
    assertInvalid(
        "/trips", trip(route, 9 * 60, stops.reversed().subList(1, 4)), "stops[2].stop_id");
    assertInvalid("/trips", trip(route, 9 * 60, stops.subList(0, 2)), "stops");
    assertInvalid("/trips", trip(route, 9 * 60, stops.subList(0, 1)), "stops");
    assertInvalid("/trips", trip(9999999, 9 * 60, stops.subList(0, 3)), "route_id");
    assertInvalid("/trips", "{}", "route_id", "stops");
    assertInvalid("/trips", valid.replace("\"09:03\"", "[]"), "stops[2].arrival_time");
    assertInvalid("/trips", "{\"route_id\":%d,\"stops\":[null,null]}".formatted(route), "stops");
    assertInvalid(
        "/trips",
        valid.replace("\"departure_day_offset\":0", "\"departure_day_offset\":2"),
        "stops[1].departure_day_offset",
        "stops[2].departure_day_offset",
        "stops[3].departure_day_offset");
    assertEquals(
        0, sql.queryForObject("SELECT count(*) FROM trip WHERE route_id = ?", int.class, route));
  }

  @Test
  void simultaneousTripsCannotLeaveAtTheSameTime() throws Exception {
    var route = id(request("POST", "/routes", route("outbound", stops)));
    try (var pool = Executors.newFixedThreadPool(6)) {
      Callable<Integer> create =
          () -> request("POST", "/trips", trip(route, 9 * 60, stops)).statusCode();
      var answers = new ArrayList<Integer>();
      for (var future : pool.invokeAll(IntStream.range(0, 6).mapToObj(index -> create).toList())) {
        answers.add(future.get());
      }
      assertEquals(1, answers.stream().filter(status -> status == 201).count(), "" + answers);
      assertEquals(5, answers.stream().filter(status -> status == 400).count(), "" + answers);
    }
  }

  @Test
  void simultaneousRoutesCannotShareADirection() throws Exception {
    try (var pool = Executors.newFixedThreadPool(6)) {
      Callable<Integer> create =
          () -> request("POST", "/routes", route("outbound", stops)).statusCode();
      var answers = new ArrayList<Integer>();
      for (var future : pool.invokeAll(IntStream.range(0, 6).mapToObj(index -> create).toList())) {
        answers.add(future.get());
      }
      assertEquals(1, answers.stream().filter(status -> status == 201).count(), "" + answers);
      assertEquals(5, answers.stream().filter(status -> status == 400).count(), "" + answers);
    }
  }

  private String route(String direction, List<Long> stopIds) {
    return "{\"line_id\":%d,\"direction\":\"%s\",\"stop_ids\":%s}"
        .formatted(line, direction, stopIds);
  }

  /** Three minutes between stops, no waiting. */
  private static String trip(long route, int start, List<Long> stopIds) {
    return IntStream.range(0, stopIds.size())
        .mapToObj(
            index -> {
              var minute = start + 3 * index;
              var time = "%02d:%02d".formatted(minute / 60 % 24, minute % 60);
              return """
                  {"stop_id":%d,"arrival_time":"%s","arrival_day_offset":%d,
                   "departure_time":"%s","departure_day_offset":%d}
                  """
                  .formatted(stopIds.get(index), time, minute / 1440, time, minute / 1440);
            })
        .collect(Collectors.joining(",", "{\"route_id\":" + route + ",\"stops\":[", "]}"));
  }

  private long departures(long stop, JsonNode trip) throws Exception {
    var list = mapper.readTree(request("GET", "/stops/" + stop + "/departures", null).body());
    return StreamSupport.stream(list.spliterator(), false)
        .filter(item -> item.get("trip_id").equals(trip.get("id")))
        .count();
  }

  private void assertInvalid(String path, String body, String... fields) throws Exception {
    assertRefused("POST", path, body, fields);
  }

  private void assertError(int status, String error, HttpResponse<String> response)
      throws Exception {
    assertEquals(status, response.statusCode(), response.body());
    assertEquals(
        mapper.readTree("{\"error\":\"" + error + "\"}"), mapper.readTree(response.body()));
  }

  private void assertRefused(String method, String path, String body, String... fields)
      throws Exception {
    var response = request(method, path, body);
    assertEquals(400, response.statusCode(), body + response.body());
    var error = mapper.readTree(response.body());
    assertFalse(error.get("error").asString().isBlank());
    var named =
        StreamSupport.stream(error.get("details").spliterator(), false)
            .map(detail -> detail.get("field").asString())
            .collect(Collectors.toSet());
    for (var field : fields) assertTrue(named.contains(field), field + " in " + response.body());
  }

  private static List<Long> stopIds(JsonNode record) {
    return StreamSupport.stream(record.get("stops").spliterator(), false)
        .map(call -> call.at("/stop/id").asLong())
        .toList();
  }

  private long id(HttpResponse<String> created) {
    assertEquals(201, created.statusCode(), created.body());
    return mapper.readTree(created.body()).get("id").asLong();
  }

  private HttpResponse<String> request(String method, String path, String body) throws Exception {
    var request =
        HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path))
            .header("Authorization", "Bearer " + token)
            .header("Content-Type", "application/json")
            .method(
                method,
                body == null
                    ? HttpRequest.BodyPublishers.noBody()
                    : HttpRequest.BodyPublishers.ofString(body))
            .build();
    return HttpClient.newHttpClient().send(request, HttpResponse.BodyHandlers.ofString());
  }
}
