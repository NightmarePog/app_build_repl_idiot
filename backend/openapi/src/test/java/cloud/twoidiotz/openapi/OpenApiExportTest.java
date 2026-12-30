package cloud.twoidiotz.openapi;

import static org.junit.jupiter.api.Assertions.*;

import cloud.twoidiotz.app.Application;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

@Tag("openapi")
@ActiveProfiles("test")
@SpringBootTest(
    classes = {Application.class, OpenApiConfiguration.class},
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {
      "springdoc.api-docs.enabled=true",
      "springdoc.writer-with-order-by-keys=true",
      "springdoc.override-with-generic-response=false"
    })
class OpenApiExportTest {
  @LocalServerPort int port;

  @Value("${server.servlet.context-path}")
  String contextPath;

  @Test
  void exportsContractAndLiveResponse() throws Exception {
    var mapper = JsonMapper.builder().build();
    var client = HttpClient.newHttpClient();
    var origin = "http://localhost:" + port + contextPath;
    var docs =
        client.send(
            HttpRequest.newBuilder(URI.create(origin + "/v3/api-docs")).build(),
            HttpResponse.BodyHandlers.ofString());
    assertEquals(200, docs.statusCode());
    var contract = (ObjectNode) mapper.readTree(docs.body());
    // Keep the public prefix, but never generate a client tied to a random test port.
    contract.putArray("servers").addObject().put("url", contextPath);
    assertEquals("getHealth", contract.at("/paths/~1health/get/operationId").asString());
    assertEquals(
        "ok",
        contract.at("/components/schemas/HealthResponse/properties/status/enum/0").asString());
    assertEquals("status", contract.at("/components/schemas/HealthResponse/required/0").asString());

    var health =
        client.send(
            HttpRequest.newBuilder(URI.create(origin + "/health")).build(),
            HttpResponse.BodyHandlers.ofString());
    assertEquals(200, health.statusCode());
    assertEquals("getTeam", contract.at("/paths/~1team/get/operationId").asString());
    var team =
        client.send(
            HttpRequest.newBuilder(URI.create(origin + "/team")).build(),
            HttpResponse.BodyHandlers.ofString());
    assertEquals(200, team.statusCode());
    assertFalse(mapper.readTree(team.body()).get("members").isEmpty());
    assertEquals("3.1.0", contract.get("openapi").asString());
    assertEquals("getStops", contract.at("/paths/~1stops/get/operationId").asString());
    assertEquals("createStop", contract.at("/paths/~1stops/post/operationId").asString());
    assertEquals("getStop", contract.at("/paths/~1stops~1{id}/get/operationId").asString());
    assertEquals("updateStop", contract.at("/paths/~1stops~1{id}/put/operationId").asString());
    assertEquals("deleteStop", contract.at("/paths/~1stops~1{id}/delete/operationId").asString());
    assertTrue(contract.at("/paths/~1stops/post/responses").has("201"));
    assertTrue(contract.at("/paths/~1stops~1{id}/delete/responses").has("204"));
    assertEquals("1.2.0", contract.at("/info/version").asString());
    assertEquals("http", contract.at("/components/securitySchemes/bearerAuth/type").asString());
    assertEquals("bearer", contract.at("/components/securitySchemes/bearerAuth/scheme").asString());
    for (var path : new String[] {"~1stops/post", "~1stops~1{id}/put", "~1stops~1{id}/delete"}) {
      var operation = contract.at("/paths/" + path);
      assertTrue(operation.at("/security/0").has("bearerAuth"), path);
      assertEquals(
          "Missing, invalid or expired access token",
          operation.at("/responses/401/description").asString());
      assertEquals(
          "#/components/schemas/Error",
          operation.at("/responses/401/content/application~1json/schema/$ref").asString());
    }
    for (var path : new String[] {"~1health", "~1team", "~1stops", "~1stops~1{id}"}) {
      var operation = contract.at("/paths/" + path + "/get");
      assertFalse(operation.has("security"), path);
      assertFalse(operation.at("/responses").has("401"), path);
    }
    for (var method : new String[] {"get", "put", "delete"}) {
      var operation = contract.at("/paths/~1stops~1{id}/" + method);
      assertEquals("Stop not found", operation.at("/responses/404/description").asString());
      assertEquals("Invalid stop ID", operation.at("/responses/400/description").asString());
      assertEquals(1, operation.at("/parameters/0/schema/minimum").asInt());
      for (var status : new String[] {"400", "404"}) {
        assertEquals(
            "#/components/schemas/Error",
            operation
                .at("/responses/" + status + "/content/application~1json/schema/$ref")
                .asString());
      }
    }
    assertFalse(contract.at("/paths/~1stops/post/responses").has("404"));
    for (var path : new String[] {"~1health", "~1team", "~1stops"}) {
      var responses = contract.at("/paths/" + path + "/get/responses");
      assertFalse(responses.has("400"));
      assertFalse(responses.has("404"));
    }
    assertFalse(contract.at("/paths/~1stops/post/responses").has("400"));
    for (var path : new String[] {"~1stops/post", "~1stops~1{id}/put"}) {
      assertEquals(
          "#/components/schemas/ValidationError",
          contract
              .at("/paths/" + path + "/responses/422/content/application~1json/schema/$ref")
              .asString());
    }
    for (var schema : new String[] {"Stop", "StopInput", "Error"}) {
      assertFalse(
          contract.at("/components/schemas/" + schema + "/additionalProperties").asBoolean(true));
    }
    assertEquals(1, contract.at("/components/schemas/StopInput/properties/name/minLength").asInt());
    var stopSchema = contract.at("/components/schemas/Stop");
    assertEquals("int64", stopSchema.at("/properties/id/format").asString());
    assertTrue(stopSchema.at("/properties/id/readOnly").asBoolean());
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
        stopSchema
            .get("required")
            .valueStream()
            .map(node -> node.asString())
            .collect(Collectors.toSet()));
    for (var schemaName : new String[] {"Stop", "StopInput"}) {
      var properties = contract.at("/components/schemas/" + schemaName + "/properties");
      assertTrue(properties.has("image_url"));
      assertTrue(properties.has("wheelchair_accessible"));
      assertFalse(properties.has("imageUrl"));
      assertEquals("uri", properties.get("image_url").get("format").asString());
    }
    var stops =
        client.send(
            HttpRequest.newBuilder(URI.create(origin + "/stops")).build(),
            HttpResponse.BodyHandlers.ofString());
    assertEquals(200, stops.statusCode());
    assertTrue(mapper.readTree(stops.body()).isArray());
    var output = Path.of(System.getProperty("openapi.output"));
    Files.createDirectories(output);
    Files.writeString(
        output.resolve("openapi.json"),
        mapper.writerWithDefaultPrettyPrinter().writeValueAsString(contract) + "\n");
    Files.writeString(output.resolve("health.json"), health.body());
    Files.writeString(output.resolve("team.json"), team.body());
    Files.writeString(output.resolve("stops.json"), stops.body());
  }

  /** The three phase-4 paths must match the binding contract in docs/assignment/phase-4. */
  @Test
  @SuppressWarnings("unchecked")
  void matchesPhaseFourContract() throws Exception {
    var mapper = JsonMapper.builder().build();
    var docs =
        HttpClient.newHttpClient()
            .send(
                HttpRequest.newBuilder(
                        URI.create("http://localhost:" + port + contextPath + "/v3/api-docs"))
                    .build(),
                HttpResponse.BodyHandlers.ofString());
    var generated = mapper.readTree(docs.body());
    Map<String, Object> binding;
    try (var input =
        Files.newInputStream(Path.of("../docs/assignment/phase-4/phase-4.openapi.yaml"))) {
      binding = new org.yaml.snakeyaml.Yaml().load(input);
    }
    var paths = (Map<String, Map<String, Map<String, Object>>>) binding.get("paths");
    for (var entry : paths.entrySet()) {
      var path = entry.getKey().replaceFirst("^/api/v1", "");
      var expected = entry.getValue().get("get");
      var actual = generated.get("paths").get(path).get("get");
      assertEquals(expected.get("operationId"), actual.get("operationId").asString(), path);
      assertEquals(
          ((Map<String, Object>) expected.get("responses")).keySet(),
          Set.copyOf(actual.get("responses").propertyNames()),
          path);
    }
    var schemas =
        (Map<String, Map<String, Object>>)
            ((Map<String, Object>) binding.get("components")).get("schemas");
    for (var name :
        Set.of("TripSummary", "TripDetail", "TripStopTime", "Departure", "StopSummary", "Error")) {
      var expected = flatten(schemas, schemas.get(name));
      var actual = generated.get("components").get("schemas").get(name);
      assertNotNull(actual, name);
      assertEquals(
          expected.get("required"),
          actual.get("required").valueStream().map(n -> n.asString()).collect(Collectors.toSet()),
          name);
      // Every contract property is kept; the only extra is the optional vehicle (block_ref).
      var extra = new java.util.HashSet<>(actual.get("properties").propertyNames());
      extra.removeAll(expected.get("properties"));
      assertTrue(
          actual.get("properties").propertyNames().containsAll(expected.get("properties")), name);
      assertTrue(Set.of("block_ref").containsAll(extra), name + " extras " + extra);
    }
  }

  /** Each phase-5 contract in docs/assignment/phase-5 is binding for the paths it lists. */
  @ParameterizedTest
  @ValueSource(strings = {"auth", "stops", "lines-routes", "trips"})
  @SuppressWarnings("unchecked")
  void matchesPhaseFiveContract(String part) throws Exception {
    var docs =
        HttpClient.newHttpClient()
            .send(
                HttpRequest.newBuilder(
                        URI.create("http://localhost:" + port + contextPath + "/v3/api-docs"))
                    .build(),
                HttpResponse.BodyHandlers.ofString());
    var generated = JsonMapper.builder().build().readTree(docs.body());
    Map<String, Object> binding;
    try (var input =
        Files.newInputStream(
            Path.of("../docs/assignment/phase-5/phase-5-" + part + ".openapi.yaml"))) {
      binding = new org.yaml.snakeyaml.Yaml().load(input);
    }
    var paths = (Map<String, Map<String, Map<String, Object>>>) binding.get("paths");
    for (var path : paths.entrySet()) {
      for (var operation : path.getValue().entrySet()) {
        if (operation.getKey().equals("parameters")) continue;
        var name = operation.getKey() + " " + path.getKey();
        var actual = generated.get("paths").get(path.getKey()).get(operation.getKey());
        assertEquals(
            operation.getValue().get("operationId"), actual.get("operationId").asString(), name);
        var responses = (Map<String, Map<String, Object>>) operation.getValue().get("responses");
        assertEquals(responses.keySet(), Set.copyOf(actual.get("responses").propertyNames()), name);
        for (var response : responses.entrySet()) {
          assertEquals(
              bodySchema(binding, response.getValue()),
              actual
                  .at("/responses/" + response.getKey() + "/content/application~1json/schema/$ref")
                  .asString("")
                  .replaceFirst(".*/", ""),
              name + " " + response.getKey());
        }
        var security =
            (java.util.List<?>)
                operation.getValue().getOrDefault("security", binding.get("security"));
        assertEquals(!security.isEmpty(), actual.has("security"), name);
      }
    }
    var schemas =
        (Map<String, Map<String, Object>>)
            ((Map<String, Object>) binding.get("components")).get("schemas");
    for (var name : schemas.keySet()) {
      // A number or an enum such as Id and Direction is written out where it is used.
      if (Set.of("integer", "string").contains(schemas.get(name).getOrDefault("type", ""))) {
        continue;
      }
      var expected = flatten(schemas, schemas.get(name));
      var actual = generated.get("components").get("schemas").get(name);
      assertNotNull(actual, name);
      assertEquals(
          expected.get("required"),
          actual.get("required").valueStream().map(n -> n.asString()).collect(Collectors.toSet()),
          name);
      var properties = new java.util.HashSet<>(actual.get("properties").propertyNames());
      // The vehicle is shown to passengers on top of what the contract asks for.
      if (name.equals("TripDetail")) properties.remove("block_ref");
      assertEquals(expected.get("properties"), properties, name);
    }
  }

  /** Name of the schema a response body refers to; empty for no body or an array. */
  @SuppressWarnings("unchecked")
  private static String bodySchema(Map<String, Object> binding, Map<String, Object> response) {
    var ref = (String) response.get("$ref");
    if (ref != null) {
      var components = (Map<String, Map<String, Map<String, Object>>>) binding.get("components");
      return bodySchema(
          binding, components.get("responses").get(ref.substring(ref.lastIndexOf('/') + 1)));
    }
    var content = (Map<String, Map<String, Map<String, Object>>>) response.get("content");
    if (content == null) return "";
    var schema = content.get("application/json").get("schema").get("$ref");
    return schema == null ? "" : ((String) schema).replaceFirst(".*/", "");
  }

  /** Required and property names of a binding schema, with allOf parts and $refs merged. */
  @SuppressWarnings("unchecked")
  private static Map<String, Set<String>> flatten(
      Map<String, Map<String, Object>> schemas, Map<String, Object> schema) {
    var required = new java.util.HashSet<String>();
    var properties = new java.util.HashSet<String>();
    var parts = (java.util.List<Map<String, Object>>) schema.get("allOf");
    for (var part : parts == null ? java.util.List.of(schema) : parts) {
      var ref = (String) part.get("$ref");
      var resolved = ref == null ? part : schemas.get(ref.substring(ref.lastIndexOf('/') + 1));
      var names = (java.util.List<String>) resolved.get("required");
      if (names != null) required.addAll(names);
      var props = (Map<String, Object>) resolved.get("properties");
      if (props != null) properties.addAll(props.keySet());
    }
    return Map.of("required", required, "properties", properties);
  }
}
