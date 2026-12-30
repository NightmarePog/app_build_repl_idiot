package cloud.twoidiotz.openapi;

import cloud.twoidiotz.app.shared.error.ApiError;
import cloud.twoidiotz.app.shared.error.ValidationError;
import io.swagger.v3.core.converter.ModelConverters;
import io.swagger.v3.oas.models.Operation;
import io.swagger.v3.oas.models.media.Content;
import io.swagger.v3.oas.models.media.MediaType;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.responses.ApiResponse;
import io.swagger.v3.oas.models.responses.ApiResponses;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.stream.Stream;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springdoc.core.customizers.OperationCustomizer;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.web.method.HandlerMethod;

/** Documents applicable runtime advice errors using the shared CRUD conventions. */
@Configuration
public class OpenApiErrorConfiguration {
  @Bean
  OpenApiCustomizer errorSchema() {
    return api ->
        Stream.of(ApiError.class, ValidationError.class)
            .flatMap(type -> ModelConverters.getInstance(true).readAll(type).entrySet().stream())
            .forEach(schema -> api.schema(schema.getKey(), schema.getValue()));
  }

  @Bean
  OperationCustomizer errorResponses(ApplicationContext context) {
    var advice = AdviceErrorResponses.discover(context);
    return (operation, handler) -> {
      ResourceNames.resource(handler)
          .ifPresent(
              resource -> {
                // First, so that it describes a 400 that an invalid ID shares with the body.
                addInvalidBodyResponse(operation, handler, advice, resource.invalidBody());
                addBadRequestResponse(operation, handler, advice);
                addNotFoundResponse(operation, handler, advice);
              });
      return operation;
    };
  }

  private static void addBadRequestResponse(
      Operation operation, HandlerMethod handler, List<AdviceErrorResponses> advice) {
    Optional.of(handler)
        .filter(ResourceErrorRules::acceptsPathOrQuery)
        .filter(value -> supports(advice, value, 400))
        .map(
            value ->
                "Invalid " + ResourceNames.singular(value, "").toLowerCase(Locale.ROOT) + " ID")
        .ifPresent(description -> addErrorResponse(operation, "400", description));
  }

  private static void addInvalidBodyResponse(
      Operation operation,
      HandlerMethod handler,
      List<AdviceErrorResponses> advice,
      HttpStatus status) {
    Optional.of(handler)
        .filter(ResourceErrorRules::acceptsBody)
        .filter(value -> supports(advice, value, 400))
        .map(
            value ->
                status == HttpStatus.BAD_REQUEST && ResourceErrorRules.acceptsPathOrQuery(value)
                    ? "The request body or the ID is invalid. Nothing is saved."
                    : "The request body is invalid. Nothing is saved.")
        .ifPresent(
            description ->
                responses(operation)
                    .computeIfAbsent(
                        String.valueOf(status.value()),
                        ignored -> response(description, "ValidationError")));
  }

  private static void addNotFoundResponse(
      Operation operation, HandlerMethod handler, List<AdviceErrorResponses> advice) {
    Optional.of(handler)
        .filter(ResourceErrorRules::looksUpResource)
        .filter(value -> supports(advice, value, 404))
        .map(value -> ResourceNames.singular(value, "") + " not found")
        .ifPresent(description -> addErrorResponse(operation, "404", description));
  }

  private static boolean supports(
      List<AdviceErrorResponses> advice, HandlerMethod handler, int status) {
    return advice.stream().anyMatch(value -> value.supports(handler.getBeanType(), status));
  }

  static void addErrorResponse(Operation operation, String status, String description) {
    // An explicitly documented response takes precedence over the shared default.
    responses(operation).computeIfAbsent(status, ignored -> response(description, "Error"));
  }

  private static ApiResponses responses(Operation operation) {
    return Optional.ofNullable(operation.getResponses())
        .orElseGet(() -> operation.responses(new ApiResponses()).getResponses());
  }

  private static ApiResponse response(String description, String schema) {
    return new ApiResponse().description(description).content(errorContent(schema));
  }

  private static Content errorContent(String schema) {
    return new Content()
        .addMediaType(
            "application/json",
            new MediaType().schema(new Schema<>().$ref("#/components/schemas/" + schema)));
  }
}
