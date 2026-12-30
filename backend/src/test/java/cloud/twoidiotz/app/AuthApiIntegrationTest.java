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
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@ActiveProfiles("test")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class AuthApiIntegrationTest {
  private static final String PASSWORD = "Th1nk_D1ff3r3nt_Ac4d3my";

  @LocalServerPort int port;
  @Autowired JdbcTemplate sql;

  @Value("${app.admin-api-key}")
  String adminKey;

  private final HttpClient client = HttpClient.newHttpClient();
  private final JsonMapper mapper = JsonMapper.builder().build();

  @Test
  void adminLogsInAndReadsTheirAccount() throws Exception {
    var response = login("admin", PASSWORD);
    assertEquals(200, response.statusCode(), response.body());
    assertEquals("no-store", response.headers().firstValue("Cache-Control").orElseThrow());
    var session = mapper.readTree(response.body());
    assertEquals(Set.of("token", "token_type", "expires_in"), names(session));
    assertEquals("Bearer", session.get("token_type").asString());
    assertEquals(28_800, session.get("expires_in").asInt());

    var me = request("GET", "/auth/me", null, bearer(session));
    assertEquals(200, me.statusCode(), me.body());
    assertEquals("no-store", me.headers().firstValue("Cache-Control").orElseThrow());
    var user = mapper.readTree(me.body());
    assertEquals(Set.of("id", "username"), names(user));
    assertEquals("admin", user.get("username").asString());
    assertTrue(user.get("id").asLong() >= 1);
  }

  @Test
  void storesOnlyHashesOfThePasswordAndToken() throws Exception {
    var token = mapper.readTree(login("admin", PASSWORD).body()).get("token").asString();
    assertEquals(1, count("SELECT count(*) FROM users"));
    var hash =
        sql.queryForObject(
            "SELECT password_hash FROM users WHERE username = 'admin'", String.class);
    assertTrue(hash.startsWith("$2"), "bcrypt");
    assertFalse(hash.contains(PASSWORD));
    assertEquals(
        0, count("SELECT count(*) FROM user_session WHERE token_hash LIKE ?", "%" + token + "%"));
  }

  @Test
  void wrongUsernameAndWrongPasswordAreIndistinguishable() throws Exception {
    var expected = login("admin", "wrong");
    assertUnauthorized(expected);
    for (var attempt :
        List.of(
            login("nobody", PASSWORD),
            login("Admin", PASSWORD),
            login("admin ", PASSWORD),
            login("admin", PASSWORD + " "),
            login("admin", PASSWORD.toLowerCase()),
            login("admin", "x".repeat(5_000)),
            login("admin\\u0000", PASSWORD),
            login("' OR 1=1 --", PASSWORD))) {
      assertUnauthorized(attempt);
      assertEquals(expected.body(), attempt.body());
    }
  }

  @Test
  void malformedLoginsAreBadRequests() throws Exception {
    for (var body :
        List.of(
            "",
            "{",
            "[]",
            "null",
            "{}",
            "{\"username\":\"admin\"}",
            "{\"password\":\"x\"}",
            "{\"username\":\"\",\"password\":\"x\"}",
            "{\"username\":\"admin\",\"password\":\"\"}",
            "{\"username\":null,\"password\":\"x\"}",
            "{\"username\":1,\"password\":\"x\"}",
            "{\"username\":\"admin\",\"password\":true}")) {
      var response = request("POST", "/auth/login", body, null);
      assertEquals(400, response.statusCode(), body);
      assertEquals(Set.of("error"), names(mapper.readTree(response.body())), body);
    }
    var form =
        client.send(
            HttpRequest.newBuilder(uri("/auth/login"))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString("username=admin&password=" + PASSWORD))
                .build(),
            HttpResponse.BodyHandlers.ofString());
    assertEquals(400, form.statusCode(), form.body());
  }

  @Test
  void rejectsMissingInvalidAndExpiredTokens() throws Exception {
    var session = mapper.readTree(login("admin", PASSWORD).body());
    var token = session.get("token").asString();
    for (var header :
        Arrays.asList(
            null,
            "",
            "Bearer",
            "Bearer x",
            token,
            "Basic " + token,
            bearer(session) + "x",
            // The API key is not a login, so it belongs to no user.
            "Bearer " + adminKey)) {
      assertUnauthorized(request("GET", "/auth/me", null, header));
      assertUnauthorized(request("POST", "/auth/logout", null, header));
    }
    assertEquals(200, request("GET", "/auth/me", null, bearer(session)).statusCode());

    sql.update(
        """
        UPDATE user_session SET created_at = now() - interval '9 hours',
            expires_at = now() - interval '1 second'
        WHERE token_hash = encode(sha256(?::bytea), 'hex')
        """,
        token);
    assertUnauthorized(request("GET", "/auth/me", null, bearer(session)));
    assertUnauthorized(request("DELETE", "/stops/9000000", null, bearer(session)));
    login("admin", PASSWORD);
    assertEquals(0, count("SELECT count(*) FROM user_session WHERE expires_at <= now()"));
  }

  @Test
  void logoutEndsOnlyThatLogin() throws Exception {
    var first = mapper.readTree(login("admin", PASSWORD).body());
    var second = mapper.readTree(login("admin", PASSWORD).body());
    assertNotEquals(first.get("token").asString(), second.get("token").asString());
    assertEquals(204, request("POST", "/auth/logout", null, bearer(first)).statusCode());
    assertUnauthorized(request("GET", "/auth/me", null, bearer(first)));
    assertUnauthorized(request("POST", "/auth/logout", null, bearer(first)));
    assertEquals(200, request("GET", "/auth/me", null, bearer(second)).statusCode());
  }

  @Test
  void loginTokenAuthorizesMutations() throws Exception {
    var session = mapper.readTree(login("admin", PASSWORD).body());
    var input =
        """
        {"name":"Login token stop","wheelchair_accessible":true,"has_shelter":true,
         "has_ticket_machine":false}
        """;
    var created = request("POST", "/stops", input, bearer(session));
    assertEquals(201, created.statusCode(), created.body());
    var path = "/stops/" + mapper.readTree(created.body()).get("id").asLong();
    assertEquals(204, request("DELETE", path, null, bearer(session)).statusCode());

    request("POST", "/auth/logout", null, bearer(session));
    assertUnauthorized(request("POST", "/stops", input, bearer(session)));
  }

  private HttpResponse<String> login(String username, String password) throws Exception {
    return request(
        "POST",
        "/auth/login",
        "{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}",
        null);
  }

  private void assertUnauthorized(HttpResponse<String> response) {
    assertEquals(401, response.statusCode(), response.body());
    assertEquals("Bearer", response.headers().firstValue("WWW-Authenticate").orElseThrow());
    assertEquals(Set.of("error"), names(mapper.readTree(response.body())));
  }

  private int count(String query, Object... arguments) {
    return sql.queryForObject(query, Integer.class, arguments);
  }

  private static Set<String> names(JsonNode node) {
    return new HashSet<>(node.propertyNames());
  }

  private static String bearer(JsonNode session) {
    return "Bearer " + session.get("token").asString();
  }

  private URI uri(String path) {
    return URI.create("http://localhost:" + port + "/api/v1" + path);
  }

  private HttpResponse<String> request(String method, String path, String body, String auth)
      throws Exception {
    var builder = HttpRequest.newBuilder(uri(path));
    if (body != null) builder.header("Content-Type", "application/json");
    if (auth != null) builder.header("Authorization", auth);
    return client.send(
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
