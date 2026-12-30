package cloud.twoidiotz.app;

import static org.junit.jupiter.api.Assertions.*;

import cloud.twoidiotz.app.v1.domain.station.StationRepository;
import java.net.URI;
import java.net.http.*;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class StopApiIntegrationTest {
  @LocalServerPort int port;
  @Autowired StationRepository stations;

  private String token;

  @BeforeEach
  void logIn() throws Exception {
    token = AdminLogin.token(port);
  }

  private final JsonMapper mapper = JsonMapper.builder().build();
  private static final String INPUT =
      """
      {"name":"Cejl","wheelchair_accessible":true,"has_shelter":true,"has_ticket_machine":false}
      """;

  @Test
  void createsReadsReplacesAndDeletesStops() throws Exception {
    var created = request("POST", "/stops", INPUT);
    assertEquals(201, created.statusCode());
    var body = mapper.readTree(created.body());
    var id = body.get("id").asLong();
    try {
      assertEquals("/api/v1/stops/" + id, created.headers().firstValue("Location").orElseThrow());
      assertEquals(
          Set.of(
              "id",
              "name",
              "image_url",
              "wheelchair_accessible",
              "has_shelter",
              "has_ticket_machine",
              "x",
              "y",
              "has_bench",
              "has_display",
              "is_transfer"),
          new HashSet<>(body.propertyNames()));
      assertTrue(body.get("image_url").isNull());
      assertEquals("Cejl", body.get("name").asString());
      assertTrue(body.get("wheelchair_accessible").asBoolean());
      var stored = stations.findById(id).orElseThrow();
      assertNull(stored.getX());
      assertNull(stored.getY());
      assertEquals(body, mapper.readTree(request("GET", "/stops/" + id, null).body()));
      var list = request("GET", "/stops", null);
      assertEquals(200, list.statusCode());
      assertEquals("no-store", list.headers().firstValue("Cache-Control").orElseThrow());
      boolean found = false;
      for (var stop : mapper.readTree(list.body())) if (stop.get("id").asLong() == id) found = true;
      assertTrue(found);
      var update =
          request("PUT", "/stops/" + id, INPUT.replace("Cejl", "Updated").replace("true", "false"));
      assertEquals(200, update.statusCode());
      assertEquals("Updated", mapper.readTree(update.body()).get("name").asString());
      assertFalse(stations.findById(id).orElseThrow().isWheelchairAccessible());
      var deleted = request("DELETE", "/stops/" + id, null);
      assertEquals(204, deleted.statusCode());
      assertEquals("", deleted.body());
      assertFalse(stations.existsById(id));
      assertEquals(404, request("GET", "/stops/" + id, null).statusCode());
      assertEquals(404, request("PUT", "/stops/" + id, INPUT).statusCode());
      assertEquals(404, request("DELETE", "/stops/" + id, null).statusCode());
    } finally {
      stations.deleteById(id);
    }
  }

  @Test
  void replacementResetsEverythingTheInputLeavesOut() throws Exception {
    var full =
        """
        {"name":"Cejl","image_url":"https://example.com/old.png","wheelchair_accessible":true,
         "has_shelter":true,"has_ticket_machine":true,"x":-12.5,"y":39.123456789012345,
         "has_bench":true,"has_display":true}
        """;
    var created = mapper.readTree(request("POST", "/stops", full).body());
    var id = created.get("id").asLong();
    try {
      var expected = (ObjectNode) mapper.readTree(full);
      expected.put("id", id).put("is_transfer", false);
      assertEquals(fields(expected), fields(created));
      var replaced = request("PUT", "/stops/" + id, INPUT);
      assertEquals(200, replaced.statusCode(), replaced.body());
      var stop = mapper.readTree(replaced.body());
      for (var field : List.of("image_url", "x", "y")) assertTrue(stop.get(field).isNull(), field);
      for (var field : List.of("has_bench", "has_display", "has_ticket_machine")) {
        assertFalse(stop.get(field).asBoolean(), field);
      }
      assertEquals(stop, mapper.readTree(request("GET", "/stops/" + id, null).body()));
      var nulls = input().putNull("image_url").putNull("x").putNull("y");
      assertEquals(200, request("PUT", "/stops/" + id, nulls.toString()).statusCode());
    } finally {
      stations.deleteById(id);
    }
  }

  @Test
  void invalidDataNamesTheFieldAndChangesNothing() throws Exception {
    var created = request("POST", "/stops", INPUT);
    var id = mapper.readTree(created.body()).get("id").asLong();
    var count = stations.count();
    try {
      var invalid = new ArrayList<Map.Entry<String, String>>();
      for (var field :
          List.of("name", "wheelchair_accessible", "has_shelter", "has_ticket_machine")) {
        invalid.add(Map.entry(field, input().without(field).toString()));
        for (var value : List.of("null", "42", "0", "[]", "{}", "\"\"")) {
          invalid.add(Map.entry(field, with(field, value)));
        }
      }
      for (var value : List.of("null", "\"true\"", "1")) {
        invalid.add(Map.entry("has_bench", with("has_bench", value)));
        invalid.add(Map.entry("has_display", with("has_display", value)));
      }
      for (var value : List.of("\"  \"", "\"a\\u0000b\"", "\"a\\nb\"", text("x".repeat(256)))) {
        invalid.add(Map.entry("name", with("name", value)));
      }
      for (var image :
          List.of(
              "",
              " ",
              "images/test.png",
              "/image.png",
              "not a URL",
              "https://",
              "mailto:a@example.com",
              "javascript:alert(1)",
              "https://example.com/a b.png",
              "https://example.com/" + "x".repeat(236))) {
        invalid.add(Map.entry("image_url", with("image_url", text(image))));
      }
      invalid.add(Map.entry("image_url", with("image_url", "false")));
      for (var value : List.of("\"1\"", "true", "[]", "1e999", "-1e999", "1000001", "-1000001")) {
        invalid.add(Map.entry("x", with("y", "1").replace("{", "{\"x\":" + value + ",")));
      }
      invalid.add(Map.entry("y", with("x", "1")));
      invalid.add(Map.entry("x", with("y", "1")));
      for (var extra : List.of("id", "is_transfer", "imageUrl", "unknown")) {
        invalid.add(Map.entry(extra, with(extra, "1")));
      }
      for (var body : List.of("null", "[]", "{", "", "5")) invalid.add(Map.entry("body", body));

      for (var entry : invalid) {
        assertInvalid(entry.getKey(), request("POST", "/stops", entry.getValue()), entry);
        assertInvalid(entry.getKey(), request("PUT", "/stops/" + id, entry.getValue()), entry);
      }
      assertEquals(count, stations.count());
      assertEquals(
          mapper.readTree(created.body()),
          mapper.readTree(request("GET", "/stops/" + id, null).body()));
    } finally {
      stations.deleteById(id);
    }
  }

  @Test
  void everyWrongFieldIsReportedAtOnce() throws Exception {
    var response =
        request("POST", "/stops", "{\"name\":\"\",\"image_url\":\"nope\",\"has_shelter\":true}");
    var details = mapper.readTree(response.body()).get("details");
    assertEquals(
        List.of("has_ticket_machine", "image_url", "name", "wheelchair_accessible"),
        details.valueStream().map(detail -> detail.get("field").asString()).toList());
    assertEquals("Must be a valid URL", details.get(1).get("message").asString());
    assertEquals("Is required", details.get(0).get("message").asString());
  }

  @Test
  void acceptsTheLongestValuesAndUrlsInAnyCase() throws Exception {
    var id = mapper.readTree(request("POST", "/stops", INPUT).body()).get("id").asLong();
    try {
      for (var image :
          List.of(
              "https://example.com/stops/cejl.jpg",
              "HTTPS://EXAMPLE.com/a.png",
              "https://example.com/" + "x".repeat(235))) {
        var input = input().put("name", "x".repeat(255)).put("image_url", image);
        var saved = request("PUT", "/stops/" + id, input.toString());
        assertEquals(200, saved.statusCode(), saved.body());
        assertEquals(image, mapper.readTree(saved.body()).get("image_url").asString());
      }
    } finally {
      stations.deleteById(id);
    }
  }

  @Test
  void twoStopsCannotShareAName() throws Exception {
    var id = mapper.readTree(request("POST", "/stops", INPUT).body()).get("id").asLong();
    try {
      for (var name : List.of("Kernel Hub", " kernel hub ")) {
        var taken = input().put("name", name).toString();
        assertInvalid("name", request("POST", "/stops", taken), name);
        assertInvalid("name", request("PUT", "/stops/" + id, taken), name);
      }
      // Its own name in another case is not a conflict.
      var renamed = input().put("name", "CEJL").toString();
      assertEquals(200, request("PUT", "/stops/" + id, renamed).statusCode());
    } finally {
      stations.deleteById(id);
    }
  }

  @Test
  void aStopOnARouteCannotBeDeleted() throws Exception {
    var hub = stop("Kernel Hub");
    var path = "/stops/" + hub.get("id").asLong();
    var response = request("DELETE", path, null);
    assertEquals(409, response.statusCode());
    var body = mapper.readTree(response.body());
    assertEquals(Set.of("error", "lines"), new HashSet<>(body.propertyNames()));
    assertEquals("Stop is used by lines B, C", body.get("error").asString());
    assertEquals(
        Set.of("id", "number", "name", "type", "color"),
        new HashSet<>(body.get("lines").get(0).propertyNames()));
    assertEquals(hub, mapper.readTree(request("GET", path, null).body()));
    var single = request("DELETE", "/stops/" + stop("Pixel Park").get("id").asLong(), null);
    assertEquals("Stop is used by line A", mapper.readTree(single.body()).get("error").asString());
  }

  @Test
  void aRenamedStopStaysOnItsRoutesTripsAndDepartures() throws Exception {
    var hub = (ObjectNode) stop("Kernel Hub");
    var id = hub.get("id").asLong();
    var path = "/stops/" + id;
    var departures = mapper.readTree(request("GET", path + "/departures", null).body());
    var trip = departures.get(0).get("trip_id").asLong();
    var line = mapper.readTree(request("GET", path + "/lines", null).body()).get(0).get("id");
    var before =
        List.of(
            request("GET", "/lines/" + line.asLong(), null).body(),
            request("GET", "/trips/" + trip, null).body());
    var original = hub.deepCopy();
    original.remove(List.of("id", "is_transfer"));
    try {
      var renamed = original.deepCopy().put("name", "Renamed Hub");
      assertEquals(200, request("PUT", path, renamed.toString()).statusCode());
      assertTrue(stop("Renamed Hub").get("is_transfer").asBoolean());
      assertEquals(
          before.stream().map(body -> body.replace("Kernel Hub", "Renamed Hub")).toList(),
          List.of(
              request("GET", "/lines/" + line.asLong(), null).body(),
              request("GET", "/trips/" + trip, null).body()));
      assertEquals(departures, mapper.readTree(request("GET", path + "/departures", null).body()));
    } finally {
      assertEquals(200, request("PUT", path, original.toString()).statusCode());
    }
    // Saving the form unchanged keeps the seeded image a local path, not this host's address.
    assertEquals(
        "/api/v1/stops-images/kernelHub.png", stations.findById(id).orElseThrow().getImageUrl());
  }

  @Test
  void returnsContractErrorsForInvalidAndMissingIds() throws Exception {
    for (var method : new String[] {"GET", "PUT", "DELETE"}) {
      for (var id : new String[] {"0", "-1", "1.5", "abc", "9223372036854775808"}) {
        assertError(400, request(method, "/stops/" + id, method.equals("PUT") ? INPUT : null));
      }
      assertError(
          404, request(method, "/stops/9223372036854775807", method.equals("PUT") ? INPUT : null));
    }
  }

  @Test
  void seededImageUrlsUseThePublicProxyOrigin() throws Exception {
    assertSeededImageUrls("https", "transit.example.com:80", "443", "https://transit.example.com");
  }

  @Test
  void seededImageUrlsPreserveTheLocalDockerPort() throws Exception {
    assertSeededImageUrls("http", "localhost:8080", "8080", "http://localhost:8080");
  }

  private void assertSeededImageUrls(String scheme, String host, String publicPort, String origin)
      throws Exception {
    var response =
        HttpClient.newHttpClient()
            .send(
                HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/stops"))
                    .header("X-Forwarded-Proto", scheme)
                    .header("X-Forwarded-Host", host)
                    .header("X-Forwarded-Port", publicPort)
                    .build(),
                HttpResponse.BodyHandlers.ofString());
    assertEquals(200, response.statusCode());
    var stops = mapper.readTree(response.body());
    assertEquals(
        origin + "/api/v1/stops-images/turingTerminal.png",
        stops.get(0).get("image_url").asString());
    var quantum = stations.findById(15L).orElseThrow();
    assertEquals("Quantum Commons", quantum.getName());
    for (var stop : stops) {
      if (stop.get("id").asLong() == quantum.getId()) {
        assertEquals(
            origin + "/api/v1/stops-images/quantumCommons.png", stop.get("image_url").asString());
        return;
      }
    }
    fail("Quantum Commons missing from stop list");
  }

  private void assertError(int status, HttpResponse<String> response) throws Exception {
    assertEquals(status, response.statusCode(), response.body());
    assertTrue(
        response.headers().firstValue("Content-Type").orElse("").startsWith("application/json"));
    var body = mapper.readTree(response.body());
    assertEquals(Set.of("error"), new HashSet<>(body.propertyNames()));
    assertTrue(body.get("error").isString());
    assertFalse(body.get("error").asString().isEmpty());
  }

  private void assertInvalid(String field, HttpResponse<String> response, Object label)
      throws Exception {
    assertEquals(422, response.statusCode(), label + " " + response.body());
    var body = mapper.readTree(response.body());
    assertEquals(Set.of("error", "details"), new HashSet<>(body.propertyNames()));
    assertEquals("Invalid request data", body.get("error").asString());
    assertEquals(
        List.of(field),
        body.get("details").valueStream().map(d -> d.get("field").asString()).toList(),
        label + " " + response.body());
    assertFalse(body.get("details").get(0).get("message").asString().isBlank());
  }

  private ObjectNode input() {
    return (ObjectNode) mapper.readTree(INPUT);
  }

  private String with(String field, String json) {
    return input().set(field, mapper.readTree(json)).toString();
  }

  private String text(String value) {
    return mapper.writeValueAsString(value);
  }

  private static Map<String, String> fields(JsonNode stop) {
    return stop.propertyStream()
        .collect(Collectors.toMap(Map.Entry::getKey, field -> field.getValue().toString()));
  }

  private JsonNode stop(String name) throws Exception {
    return mapper
        .readTree(request("GET", "/stops", null).body())
        .valueStream()
        .filter(stop -> stop.get("name").asString().equals(name))
        .findFirst()
        .orElseThrow();
  }

  private HttpResponse<String> request(String method, String path, String body) throws Exception {
    var builder = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1" + path));
    if (body != null) builder.header("Content-Type", "application/json");
    if (!method.equals("GET")) builder.header("Authorization", "Bearer " + token);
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
