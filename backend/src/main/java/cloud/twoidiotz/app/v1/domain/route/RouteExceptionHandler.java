package cloud.twoidiotz.app.v1.domain.route;

import cloud.twoidiotz.app.shared.error.ApiError;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Route errors; an invalid ID or body is handled by InvalidRequestHandler. */
@RestControllerAdvice(assignableTypes = RouteController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RouteExceptionHandler {
  @ExceptionHandler(RouteNotFoundException.class)
  @ResponseStatus(HttpStatus.NOT_FOUND)
  public ApiError notFound() {
    return new ApiError("Route not found");
  }

  @ExceptionHandler(RouteInUseException.class)
  @ResponseStatus(HttpStatus.CONFLICT)
  public ApiError inUse(RouteInUseException exception) {
    return new ApiError(exception.getMessage());
  }
}
