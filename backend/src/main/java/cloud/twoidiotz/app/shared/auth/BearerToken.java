package cloud.twoidiotz.app.shared.auth;

import java.util.Optional;

/** Reads the token from an {@code Authorization: Bearer <token>} header. */
public final class BearerToken {
  public static final String SCHEME = "Bearer";

  private BearerToken() {}

  public static Optional<String> from(String authorization) {
    if (authorization == null) return Optional.empty();
    var parts = authorization.trim().split("\\s+", 2);
    return parts.length == 2 && parts[0].equalsIgnoreCase(SCHEME)
        ? Optional.of(parts[1])
        : Optional.empty();
  }
}
