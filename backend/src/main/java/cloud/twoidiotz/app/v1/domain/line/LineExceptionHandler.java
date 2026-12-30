package cloud.twoidiotz.app.v1.domain.line;

import cloud.twoidiotz.app.shared.error.ApiError;
import cloud.twoidiotz.app.shared.error.ValidationError;
import cloud.twoidiotz.app.v1.domain.station.StationNotFoundException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Line errors; an invalid ID or body is handled by InvalidRequestHandler. */
@RestControllerAdvice(assignableTypes = LineController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class LineExceptionHandler {
  @ExceptionHandler(LineNotFoundException.class)
  @ResponseStatus(HttpStatus.NOT_FOUND)
  public ApiError notFound() {
    return new ApiError("Line not found");
  }

  @ExceptionHandler(StationNotFoundException.class)
  @ResponseStatus(HttpStatus.NOT_FOUND)
  public ApiError stopNotFound() {
    return new ApiError("Stop not found");
  }

  @ExceptionHandler(LineInUseException.class)
  @ResponseStatus(HttpStatus.CONFLICT)
  public ApiError inUse() {
    return new ApiError("Line has routes, delete them first");
  }

  // The database decides (line_number_key), so two administrators saving at once cannot both win.
  @ExceptionHandler(DataIntegrityViolationException.class)
  public ResponseEntity<Object> rejected(DataIntegrityViolationException exception) {
    return String.valueOf(exception.getMessage()).contains("line_number_key")
        ? ResponseEntity.badRequest()
            .body(ValidationError.of("number", "Is already used by another line"))
        : ResponseEntity.status(HttpStatus.CONFLICT)
            .body(new ApiError("Conflicts with existing data"));
  }
}
