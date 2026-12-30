package cloud.twoidiotz.app.shared.error;

import cloud.twoidiotz.app.shared.api.ApiResource;
import cloud.twoidiotz.app.v1.domain.route.RouteController;
import cloud.twoidiotz.app.v1.domain.station.StationController;
import cloud.twoidiotz.app.v1.domain.trip.TripEditController;
import java.util.Comparator;
import java.util.Locale;
import java.util.stream.Stream;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.AnnotationUtils;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DatabindException;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.exc.MismatchedInputException;
import tools.jackson.databind.exc.UnrecognizedPropertyException;

/**
 * Phase 5 management endpoints: an ID that is not a positive integer answers 400, an unusable body
 * answers 422 and names the wrong fields.
 */
@RestControllerAdvice(
    assignableTypes = {StationController.class, RouteController.class, TripEditController.class})
@Order(Ordered.HIGHEST_PRECEDENCE)
public class InvalidRequestHandler {
  private static final String BODY = "body";
  private static final PropertyNamingStrategies.SnakeCaseStrategy SNAKE_CASE =
      new PropertyNamingStrategies.SnakeCaseStrategy();

  @ExceptionHandler(MethodArgumentTypeMismatchException.class)
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  public ApiError invalidId(MethodArgumentTypeMismatchException exception) {
    return invalidId(exception.getParameter().getContainingClass());
  }

  // Raised instead of MethodArgumentNotValidException when the ID is constrained as well.
  @ExceptionHandler(HandlerMethodValidationException.class)
  public ResponseEntity<Object> invalid(HandlerMethodValidationException exception) {
    return exception.getValueResults().isEmpty()
        ? ResponseEntity.unprocessableContent()
            .body(
                details(
                    exception.getBeanResults().stream().flatMap(r -> r.getFieldErrors().stream())))
        : ResponseEntity.badRequest()
            .body(
                invalidId(
                    exception
                        .getValueResults()
                        .getFirst()
                        .getMethodParameter()
                        .getContainingClass()));
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  @ResponseStatus(HttpStatus.UNPROCESSABLE_CONTENT)
  public ValidationError invalid(MethodArgumentNotValidException exception) {
    return details(exception.getFieldErrors().stream());
  }

  @ExceptionHandler(InvalidFieldException.class)
  @ResponseStatus(HttpStatus.UNPROCESSABLE_CONTENT)
  public ValidationError invalidField(InvalidFieldException exception) {
    return ValidationError.of(exception.getDetails());
  }

  @ExceptionHandler(HttpMessageNotReadableException.class)
  @ResponseStatus(HttpStatus.UNPROCESSABLE_CONTENT)
  public ValidationError unreadable(HttpMessageNotReadableException exception) {
    return exception.getCause() instanceof DatabindException cause
        ? ValidationError.of(field(cause), reason(cause))
        : ValidationError.of(
            BODY,
            exception.getCause() instanceof JacksonException
                ? "Must be valid JSON"
                : "Must be a JSON object");
  }

  @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
  @ResponseStatus(HttpStatus.UNPROCESSABLE_CONTENT)
  public ValidationError notJson() {
    return ValidationError.of(BODY, "Must be sent as application/json");
  }

  private static ApiError invalidId(Class<?> controller) {
    var resource = AnnotationUtils.findAnnotation(controller, ApiResource.class).value();
    return new ApiError("Invalid " + resource.toLowerCase(Locale.ROOT) + " ID");
  }

  private static ValidationError details(Stream<org.springframework.validation.FieldError> errors) {
    return ValidationError.of(
        errors
            .map(
                error ->
                    new FieldError(
                        SNAKE_CASE.nameForField(null, null, error.getField()),
                        sentence(error.getDefaultMessage())))
            .distinct()
            .sorted(Comparator.comparing(FieldError::field).thenComparing(FieldError::message))
            .toList());
  }

  /** "stop_ids[1]" or "stops[0].arrival_time"; the whole body when no field is to blame. */
  private static String field(DatabindException exception) {
    var path = new StringBuilder();
    for (var reference : exception.getPath()) {
      if (reference.getPropertyName() == null) {
        path.append('[').append(reference.getIndex()).append(']');
      } else {
        path.append(path.isEmpty() ? "" : ".").append(reference.getPropertyName());
      }
    }
    return path.isEmpty() ? BODY : path.toString();
  }

  private static String reason(DatabindException exception) {
    return switch (exception) {
      case UnrecognizedPropertyException unknown -> "Is not a known field";
      case MismatchedInputException mismatch when mismatch.getTargetType() != null ->
          "Must be " + typeName(mismatch.getTargetType());
      default -> "Has an invalid value";
    };
  }

  private static String typeName(Class<?> type) {
    if (type == Boolean.class || type == boolean.class) return "true or false";
    if (type == Long.class || type == long.class || type == Integer.class || type == int.class) {
      return "a whole number";
    }
    if (Number.class.isAssignableFrom(type)) return "a number";
    if (type == String.class) return "a string";
    if (Iterable.class.isAssignableFrom(type)) return "a list";
    if (type.isEnum()) return "one of the allowed values";
    return "a JSON object";
  }

  private static String sentence(String message) {
    return Character.toUpperCase(message.charAt(0)) + message.substring(1);
  }
}
