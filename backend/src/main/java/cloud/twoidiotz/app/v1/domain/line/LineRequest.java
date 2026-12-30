package cloud.twoidiotz.app.v1.domain.line;

import cloud.twoidiotz.app.shared.serialization.SnakeCase;
import cloud.twoidiotz.app.shared.validation.PlainText;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

@SnakeCase
@Schema(name = "LineInput", additionalProperties = Schema.AdditionalPropertiesValue.FALSE)
public record LineRequest(
    @NotBlank(message = REQUIRED)
        @Size(max = 20, message = "must be at most 20 characters long")
        @PlainText
        @Schema(example = "42")
        String number,
    @NotBlank(message = REQUIRED)
        @Size(max = 255, message = "must be at most 255 characters long")
        @PlainText
        @Schema(example = "Campus Express")
        String name,
    @NotBlank(message = REQUIRED)
        @Size(max = 50, message = "must be at most 50 characters long")
        @PlainText
        @Schema(example = "bus")
        String type,
    @NotNull(message = REQUIRED)
        @Pattern(regexp = COLOR, message = "must be a color like #4F46E5")
        @Schema(example = "#4F46E5")
        String color) {
  public static final String COLOR = "^#[0-9A-Fa-f]{6}$";
  private static final String REQUIRED = "is required";
}
