package cloud.twoidiotz.app.v1.domain.auth;

import cloud.twoidiotz.app.shared.auth.BearerToken;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

/** Administrator logins: random opaque tokens, stored only as a hash and valid for a fixed time. */
@Service
public class AuthService {
  private static final int TOKEN_BYTES = 32;

  private final UserRepository users;
  private final UserSessionRepository sessions;
  private final Duration ttl;
  private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder(12);
  private final SecureRandom random = new SecureRandom();

  /** Compared for unknown usernames, so they take as long to reject as a wrong password. */
  private final String unknownUserHash = passwords.encode(newToken());

  public AuthService(
      UserRepository users,
      UserSessionRepository sessions,
      @Value("${app.session-ttl}") Duration ttl) {
    if (ttl.toSeconds() < 1) {
      throw new IllegalStateException("app.session-ttl must be at least one second");
    }
    this.users = users;
    this.sessions = sessions;
    this.ttl = ttl;
  }

  // Not one transaction: hashing is slow on purpose and must not hold a database connection.
  public LoginResponse login(LoginRequest input) {
    var user = findUser(input.username());
    var hash = user.map(UserModel::getPasswordHash).orElse(unknownUserHash);
    var matches = passwords.matches(input.password(), hash);
    if (user.isEmpty() || !matches) throw new InvalidCredentialsException();

    var now = Instant.now().truncatedTo(ChronoUnit.MILLIS);
    sessions.deleteExpired(now);
    var token = newToken();
    var session = new UserSessionModel();
    session.setUser(user.get());
    session.setTokenHash(hash(token));
    session.setCreatedAt(now);
    session.setExpiresAt(now.plus(ttl));
    sessions.save(session);
    return new LoginResponse(
        token, LoginResponse.TokenType.BEARER, Math.toIntExact(ttl.toSeconds()));
  }

  /** The user a valid, unexpired token in this Authorization header belongs to. */
  public Optional<UserModel> authenticate(String authorization) {
    return BearerToken.from(authorization)
        .flatMap(token -> sessions.findUser(hash(token), Instant.now()));
  }

  public UserResponse me(String authorization) {
    return authenticate(authorization)
        .map(user -> new UserResponse(user.getId(), user.getUsername()))
        .orElseThrow(UnauthorizedException::new);
  }

  /** Ends this login only; the same user stays logged in on other devices. */
  public void logout(String authorization) {
    authenticate(authorization).orElseThrow(UnauthorizedException::new);
    BearerToken.from(authorization).map(AuthService::hash).ifPresent(sessions::deleteByTokenHash);
  }

  private Optional<UserModel> findUser(String username) {
    // PostgreSQL text cannot hold NUL, so no such user can exist and the query would fail.
    return username.indexOf('\0') >= 0 ? Optional.empty() : users.findByUsername(username);
  }

  private String newToken() {
    var bytes = new byte[TOKEN_BYTES];
    random.nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }

  // A fast hash is enough here: the token is 256 random bits, not a guessable password.
  private static String hash(String token) {
    try {
      var digest = MessageDigest.getInstance("SHA-256");
      return HexFormat.of().formatHex(digest.digest(token.getBytes(StandardCharsets.UTF_8)));
    } catch (NoSuchAlgorithmException exception) {
      throw new IllegalStateException(exception);
    }
  }
}
