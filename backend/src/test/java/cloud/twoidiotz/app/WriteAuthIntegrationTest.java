package cloud.twoidiotz.app;

import static org.junit.jupiter.api.Assertions.*;

import java.net.URI;
import java.net.http.*;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import tools.jackson.databind.json.JsonMapper;

/** Phase 5 "API Security": reads are public, writes need an administrator's login token. */
@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class WriteAuthIntegrationTest {
  private static final String OLD_API_KEY = "Kyqc49jIM+5+D0Sed8ZQ671gxkd7W/bBTWjDtZ0Zrgk=";
  private static final String STOP =
      """
      {"name":"Cejl","wheelchair_accessible":true,"has_shelter":true,"has_ticket_machine":false}
      """;
  private static final String LINE =
      """
      {"number":"42","name":"Campus Express","type":"bus","color":"#4F46E5"}
      """;
  private static final String ROUTE =
      """
      {"line_id":2,"direction":"outbound","stop_ids":[1,2]}
      """;
  private static final String TRIP =
      """
      {"route_id":3,"stops":[]}
      """;

  @LocalServerPort int port;
  @Autowired JdbcTemplate sql;
  private final JsonMapper mapper = JsonMapper.builder().build();

  @Test
  void rejectsWritesWithoutAValidLoginAndChangesNothing() throws Exception {
    var token = AdminLogin.token(port);
    var ended = AdminLogin.token(port);
    assertEquals(204, request("POST", "/auth/logout", null, "Bearer " + ended).statusCode());
    var headers =
        Arrays.asList(
            null,
            "",
            "Bearer",
            "Bearer ",
            "Bearer wrong",
            "Bearer " + OLD_API_KEY,
            "Bearer " + ended,
            "Bearer " + token + " extra",
            "Bearer " + token.substring(1),
            "Basic " + token,
            "Token " + token,
            token);
    var before = snapshot();
    for (var header : headers) {
      for (var write :
          List.of(
              List.of("POST", "/stops", STOP),
              List.of("PUT", "/stops/1", STOP),
              List.of("DELETE", "/stops/1"),
              List.of("POST", "/lines", LINE),
              List.of("PUT", "/lines/2", LINE),
              List.of("DELETE", "/lines/2"),
              List.of("POST", "/routes", ROUTE),
              List.of("PUT", "/routes/3", ROUTE),
              List.of("DELETE", "/routes/3"),
              List.of("POST", "/trips", TRIP),
              List.of("PUT", "/trips/1", TRIP),
              List.of("DELETE", "/trips/1"),
              // The login is checked first: invalid input or IDs never reach validation.
              List.of("PUT", "/stops/1", "{"),
              List.of("PUT", "/stops/abc", STOP),
              List.of("DELETE", "/stops/9223372036854775807"),
              List.of("POST", "/team", "{}"))) {
        assertUnauthorized(
            request(write.get(0), write.get(1), write.size() > 2 ? write.get(2) : null, header));
      }
    }
    assertEquals(before, snapshot());
  }

  @Test
  void readsStayPublicRegardlessOfTheHeader() throws Exception {
    var trip = "/trips/" + sql.queryForObject("SELECT min(id) FROM trip", Long.class);
    for (var header : Arrays.asList(null, "Bearer wrong", "Bearer " + OLD_API_KEY)) {
      for (var path : List.of("/stops", "/stops/1", "/lines", "/lines/1", trip, "/health")) {
        assertEquals(200, request("GET", path, null, header).statusCode(), path);
      }
    }
  }

  @Test
  void acceptsALoginTokenAsBearerToken() throws Exception {
    var token = AdminLogin.token(port);
    for (var scheme : List.of("Bearer", "bearer", "BEARER")) {
      var authorization = scheme + " " + token;
      var created = request("POST", "/stops", STOP, authorization);
      assertEquals(201, created.statusCode(), created.body());
      var path = "/stops/" + mapper.readTree(created.body()).get("id").asLong();
      try {
        var updated = request("PUT", path, STOP.replace("Cejl", "Renamed"), authorization);
        assertEquals(200, updated.statusCode(), updated.body());
      } finally {
        assertEquals(204, request("DELETE", path, null, authorization).statusCode());
      }
    }
  }

  /** Every row the writes above could touch. */
  private List<String> snapshot() {
    return List.of("station", "line", "route", "route_stop", "trip", "stop_time").stream()
        .map(
            table ->
                sql.queryForObject(
                    "SELECT coalesce(string_agg(t::text, '|' ORDER BY t::text), '') FROM "
                        + table
                        + " t",
                    String.class))
        .toList();
  }

  private void assertUnauthorized(HttpResponse<String> response) throws Exception {
    assertEquals(401, response.statusCode(), response.body());
    assertEquals("Bearer", response.headers().firstValue("WWW-Authenticate").orElseThrow());
    assertTrue(
        response.headers().firstValue("Content-Type").orElse("").startsWith("application/json"));
    var body = mapper.readTree(response.body());
    assertEquals(Set.of("error"), new HashSet<>(body.propertyNames()));
    assertFalse(body.get("error").asString().isEmpty());
  }

  private HttpResponse<String> request(String method, String path, String body, String auth)
      throws Exception {
    var builder = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path));
    if (body != null) builder.header("Content-Type", "application/json");
    if (auth != null) builder.header("Authorization", auth);
    return HttpClient.newHttpClient()
        .send(
            builder
                .method(
                    method,
                    body == null
                        ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(body))
                .build(),
            HttpResponse.BodyHandlers.ofString());
  }
}
