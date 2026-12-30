package cloud.twoidiotz.app.shared.auth;

import cloud.twoidiotz.app.shared.error.ApiError;
import cloud.twoidiotz.app.v1.domain.auth.AuthService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerMapping;
import tools.jackson.databind.json.JsonMapper;

/** Rejects unauthorized mutations before any controller, validation or database work runs. */
@Component
public class AdminApiKeyFilter extends OncePerRequestFilter {
  private final AdminApiKeyPolicy policy;
  private final AuthService auth;
  private final JsonMapper mapper;
  private final HandlerMapping handlers;

  public AdminApiKeyFilter(
      AdminApiKeyPolicy policy,
      AuthService auth,
      JsonMapper mapper,
      @Qualifier("requestMappingHandlerMapping") HandlerMapping handlers) {
    this.policy = policy;
    this.auth = auth;
    this.mapper = mapper;
    this.handlers = handlers;
  }

  @Override
  protected boolean shouldNotFilter(HttpServletRequest request) {
    return !AdminApiKeyPolicy.requiresAdminKey(
        HttpMethod.valueOf(request.getMethod()), request.getServletPath());
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    var authorization = request.getHeader(HttpHeaders.AUTHORIZATION);
    if (policy.authorizes(authorization)
        || auth.authenticate(authorization).isPresent()
        || methodNotSupported(request)) {
      chain.doFilter(request, response);
      return;
    }
    response.setStatus(HttpStatus.UNAUTHORIZED.value());
    response.setHeader(HttpHeaders.WWW_AUTHENTICATE, BearerToken.SCHEME);
    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
    response.setCharacterEncoding(StandardCharsets.UTF_8.name());
    mapper.writeValue(response.getOutputStream(), new ApiError("Unauthorized"));
  }

  // A POST to a read-only endpoint is a 405, not an auth problem; let MVC answer it.
  private boolean methodNotSupported(HttpServletRequest request) {
    try {
      handlers.getHandler(request);
      return false;
    } catch (HttpRequestMethodNotSupportedException exception) {
      return true;
    } catch (Exception exception) {
      return false;
    }
  }
}
