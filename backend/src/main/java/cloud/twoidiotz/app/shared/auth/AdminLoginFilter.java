package cloud.twoidiotz.app.shared.auth;

import cloud.twoidiotz.app.shared.error.ApiError;
import cloud.twoidiotz.app.v1.domain.auth.AuthService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.json.JsonMapper;

/**
 * Rejects writes without a valid administrator login before any controller, validation or data
 * change runs, also for paths that do not support the method.
 */
@Component
public class AdminLoginFilter extends OncePerRequestFilter {
  private final AuthService auth;
  private final JsonMapper mapper;

  public AdminLoginFilter(AuthService auth, JsonMapper mapper) {
    this.auth = auth;
    this.mapper = mapper;
  }

  @Override
  protected boolean shouldNotFilter(HttpServletRequest request) {
    return !AdminLoginPolicy.requiresLogin(
        HttpMethod.valueOf(request.getMethod()), request.getServletPath());
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    if (auth.authenticate(request.getHeader(HttpHeaders.AUTHORIZATION)).isPresent()) {
      chain.doFilter(request, response);
      return;
    }
    response.setStatus(HttpStatus.UNAUTHORIZED.value());
    response.setHeader(HttpHeaders.WWW_AUTHENTICATE, BearerToken.SCHEME);
    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
    response.setCharacterEncoding(StandardCharsets.UTF_8.name());
    mapper.writeValue(response.getOutputStream(), new ApiError("Unauthorized"));
  }
}
