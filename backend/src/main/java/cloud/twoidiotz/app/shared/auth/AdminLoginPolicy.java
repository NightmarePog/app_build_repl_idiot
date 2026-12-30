package cloud.twoidiotz.app.shared.auth;

import java.util.Set;
import org.springframework.http.HttpMethod;

/**
 * Reads stay public; every request that can change data needs an administrator's login token. Only
 * logging in itself is open.
 */
public final class AdminLoginPolicy {
  public static final String LOGIN_PATH = "/auth/login";
  private static final Set<HttpMethod> PUBLIC =
      Set.of(HttpMethod.GET, HttpMethod.HEAD, HttpMethod.OPTIONS);

  private AdminLoginPolicy() {}

  public static boolean requiresLogin(HttpMethod method, String path) {
    return !PUBLIC.contains(method) && !LOGIN_PATH.equals(path);
  }
}
