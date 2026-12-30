package cloud.twoidiotz.app.v1.domain.station;

import cloud.twoidiotz.app.shared.error.ApiError;
import cloud.twoidiotz.app.shared.error.ValidationError;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Stop errors; an invalid ID or body is handled by InvalidRequestHandler. */
@RestControllerAdvice(assignableTypes = StationController.class)
@Order(Ordered.HIGHEST_PRECEDENCE)
public class StationExceptionHandler {
  @ExceptionHandler(StationNotFoundException.class)
  @ResponseStatus(HttpStatus.NOT_FOUND)
  public ApiError notFound() {
    return new ApiError("Stop not found");
  }

  @ExceptionHandler(StopInUseException.class)
  @ResponseStatus(HttpStatus.CONFLICT)
  public StopInUseResponse inUse(StopInUseException exception) {
    return new StopInUseResponse(exception.getMessage(), exception.getLines());
  }

  // The database decides (station_name_unique), so two administrators saving at once cannot both
  // win.
  @ExceptionHandler(DataIntegrityViolationException.class)
  public ResponseEntity<Object> rejected(DataIntegrityViolationException exception) {
    return String.valueOf(exception.getMessage()).contains("station_name_unique")
        ? ResponseEntity.status(HttpStatus.UNPROCESSABLE_CONTENT)
            .body(ValidationError.of("name", "Is already used by another stop"))
        : ResponseEntity.status(HttpStatus.CONFLICT)
            .body(new ApiError("Conflicts with existing data"));
  }
}
