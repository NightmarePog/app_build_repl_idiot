package cloud.twoidiotz.app.shared.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpMethod;
import org.springframework.stereotype.Component;

/**
 * Reads stay public; every request that can change data needs the admin key or an administrator's
 * login token as a Bearer token. Only logging in itself is open.
 */
@Component
public class AdminApiKeyPolicy {
  public static final String LOGIN_PATH = "/auth/login";
  private static final Set<HttpMethod> PUBLIC =
      Set.of(HttpMethod.GET, HttpMethod.HEAD, HttpMethod.OPTIONS);

  private final byte[] key;

  public AdminApiKeyPolicy(@Value("${app.admin-api-key}") String key) {
    if (key == null || key.isBlank()) {
      throw new IllegalStateException("app.admin-api-key must not be blank");
    }
    this.key = key.getBytes(StandardCharsets.UTF_8);
  }

  public static boolean requiresAdminKey(HttpMethod method, String path) {
    return !PUBLIC.contains(method) && !LOGIN_PATH.equals(path);
  }

  public boolean authorizes(String authorization) {
    return BearerToken.from(authorization)
        .map(token -> MessageDigest.isEqual(key, token.getBytes(StandardCharsets.UTF_8)))
        .orElse(false);
  }
}
