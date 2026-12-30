package cloud.twoidiotz.app.shared.error;

import cloud.twoidiotz.app.shared.api.ApiResource;
import cloud.twoidiotz.app.v1.domain.line.LineController;
import cloud.twoidiotz.app.v1.domain.route.RouteController;
import cloud.twoidiotz.app.v1.domain.station.StationController;
import cloud.twoidiotz.app.v1.domain.trip.TripEditController;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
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
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DatabindException;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.exc.MismatchedInputException;
import tools.jackson.databind.exc.UnrecognizedPropertyException;

/**
 * Management endpoints: an ID that is not a positive integer answers 400, an unusable body answers
 * what the resource declares (see ApiResource) and names the wrong fields.
 */
@RestControllerAdvice(
    assignableTypes = {
      StationController.class,
      LineController.class,
      RouteController.class,
      TripEditController.class
    })
@Order(Ordered.HIGHEST_PRECEDENCE)
public class InvalidRequestHandler {
  private static final String BODY = "body";
  private static final Pattern INDEX = Pattern.compile("\\[(\\d+)]");
  private static final Pattern LIST_ITEM = Pattern.compile("(.+)\\[(\\d+)]");
  private static final PropertyNamingStrategies.SnakeCaseStrategy SNAKE_CASE =
      new PropertyNamingStrategies.SnakeCaseStrategy();

  @ExceptionHandler(MethodArgumentTypeMismatchException.class)
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  public ErrorBody invalidId(HandlerMethod endpoint) {
    var error = "Invalid " + resource(endpoint).value().toLowerCase(Locale.ROOT) + " ID";
    // Where the body answers 400 too, the contract has one shape for both.
    return acceptsBody(endpoint) && bodyStatus(endpoint) == HttpStatus.BAD_REQUEST
        ? new ValidationError(error, List.of(new FieldError("id", "Must be a positive integer")))
        : new ApiError(error);
  }

  // Raised instead of MethodArgumentNotValidException when the ID is constrained as well.
  @ExceptionHandler(HandlerMethodValidationException.class)
  public ResponseEntity<ErrorBody> invalid(
      HandlerMethodValidationException exception, HandlerMethod endpoint) {
    return exception.getValueResults().isEmpty()
        ? invalidBody(
            endpoint,
            details(exception.getBeanResults().stream().flatMap(r -> r.getFieldErrors().stream())))
        : ResponseEntity.badRequest().body(invalidId(endpoint));
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  public ResponseEntity<ErrorBody> invalid(
      MethodArgumentNotValidException exception, HandlerMethod endpoint) {
    return invalidBody(endpoint, details(exception.getFieldErrors().stream()));
  }

  @ExceptionHandler(InvalidFieldException.class)
  public ResponseEntity<ErrorBody> invalidField(
      InvalidFieldException exception, HandlerMethod endpoint) {
    return invalidBody(endpoint, exception.getDetails());
  }

  @ExceptionHandler(HttpMessageNotReadableException.class)
  public ResponseEntity<ErrorBody> unreadable(
      HttpMessageNotReadableException exception, HandlerMethod endpoint) {
    return invalidBody(
        endpoint,
        exception.getCause() instanceof DatabindException cause
            ? named(field(cause), reason(cause))
            : new FieldError(
                BODY,
                exception.getCause() instanceof JacksonException
                    ? "Must be valid JSON"
                    : "Must be a JSON object"));
  }

  @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
  public ResponseEntity<ErrorBody> notJson(HandlerMethod endpoint) {
    return invalidBody(endpoint, new FieldError(BODY, "Must be sent as application/json"));
  }

  private static ResponseEntity<ErrorBody> invalidBody(HandlerMethod endpoint, FieldError detail) {
    return invalidBody(endpoint, List.of(detail));
  }

  private static ResponseEntity<ErrorBody> invalidBody(
      HandlerMethod endpoint, List<FieldError> details) {
    return ResponseEntity.status(bodyStatus(endpoint)).body(ValidationError.of(details));
  }

  private static HttpStatus bodyStatus(HandlerMethod endpoint) {
    return resource(endpoint).invalidBody();
  }

  private static ApiResource resource(HandlerMethod endpoint) {
    return AnnotationUtils.findAnnotation(endpoint.getBeanType(), ApiResource.class);
  }

  private static boolean acceptsBody(HandlerMethod endpoint) {
    return Arrays.stream(endpoint.getMethodParameters())
        .anyMatch(parameter -> parameter.hasParameterAnnotation(RequestBody.class));
  }

  private static List<FieldError> details(
      Stream<org.springframework.validation.FieldError> errors) {
    return errors
        .map(
            error ->
                named(
                    SNAKE_CASE.nameForField(null, null, error.getField()),
                    error.getDefaultMessage()))
        .distinct()
        .sorted(Comparator.comparing(FieldError::field).thenComparing(FieldError::message))
        .toList();
  }

  /**
   * Items count from 1 in the answer, like stop_order. A plain value in a list has no field name of
   * its own: the list is the field, not "stop_ids[2]".
   */
  private static FieldError named(String field, String message) {
    var counted =
        INDEX
            .matcher(field)
            .replaceAll(index -> "[" + (Integer.parseInt(index.group(1)) + 1) + "]");
    var item = LIST_ITEM.matcher(counted);
    return item.matches()
        ? new FieldError(item.group(1), "Item " + item.group(2) + " " + message)
        : new FieldError(counted, sentence(message));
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
      case UnrecognizedPropertyException unknown -> "is not a known field";
      case MismatchedInputException mismatch when mismatch.getTargetType() != null ->
          "must be " + typeName(mismatch.getTargetType());
      default -> "has an invalid value";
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
