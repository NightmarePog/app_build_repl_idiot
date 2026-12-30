package cloud.twoidiotz.app.shared.error;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotEmpty;
import java.util.List;

/** The answer to an unusable request body: which fields of the request are wrong and why. */
@Schema(
    name = "ValidationError",
    additionalProperties = Schema.AdditionalPropertiesValue.FALSE,
    requiredProperties = {"error", "details"})
public record ValidationError(
    @Schema(example = "Invalid request data") String error, @NotEmpty List<FieldError> details)
    implements ErrorBody {
  public static ValidationError of(List<FieldError> details) {
    return new ValidationError("Invalid request data", details);
  }

  public static ValidationError of(String field, String message) {
    return of(List.of(new FieldError(field, message)));
  }
}
