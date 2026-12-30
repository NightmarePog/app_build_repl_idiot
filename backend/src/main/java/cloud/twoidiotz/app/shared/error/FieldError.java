package cloud.twoidiotz.app.shared.error;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(
    name = "FieldError",
    additionalProperties = Schema.AdditionalPropertiesValue.FALSE,
    requiredProperties = {"field", "message"})
public record FieldError(
    @Schema(description = "Name of the invalid field from the request body.", example = "image_url")
        String field,
    @Schema(description = "Why the value is invalid.", example = "Must be a valid URL")
        String message) {}
