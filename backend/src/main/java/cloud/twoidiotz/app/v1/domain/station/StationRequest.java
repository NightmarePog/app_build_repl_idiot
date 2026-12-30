package cloud.twoidiotz.app.v1.domain.station;

import cloud.twoidiotz.app.shared.serialization.OptionalFlag;
import cloud.twoidiotz.app.shared.serialization.SnakeCase;
import cloud.twoidiotz.app.shared.validation.AbsoluteUri;
import cloud.twoidiotz.app.shared.validation.PlainText;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.annotation.JsonDeserialize;

@SnakeCase
@Schema(name = "StopInput", additionalProperties = Schema.AdditionalPropertiesValue.FALSE)
public record StationRequest(
    @NotNull(message = REQUIRED)
        @Size(min = 1, max = 255, message = "must be 1 to 255 characters long")
        @PlainText
        String name,
    @AbsoluteUri @Size(max = 255, message = "must be at most 255 characters long") String imageUrl,
    @NotNull(message = REQUIRED) Boolean wheelchairAccessible,
    @NotNull(message = REQUIRED) Boolean hasShelter,
    @NotNull(message = REQUIRED) Boolean hasTicketMachine,
    @DecimalMin(value = MIN, message = RANGE)
        @DecimalMax(value = MAX, message = RANGE)
        @Schema(
            types = {"number", "null"},
            description = "Horizontal position on the campus map. Defaults to `null`.",
            example = "39.37")
        Double x,
    @DecimalMin(value = MIN, message = RANGE)
        @DecimalMax(value = MAX, message = RANGE)
        @Schema(
            types = {"number", "null"},
            description = "Vertical position on the campus map. Defaults to `null`.",
            example = "24.84")
        Double y,
    @JsonDeserialize(using = OptionalFlag.class) @Schema(defaultValue = "false") Boolean hasBench,
    @JsonDeserialize(using = OptionalFlag.class) @Schema(defaultValue = "false")
        Boolean hasDisplay) {
  private static final String REQUIRED = "is required";
  // The campus is about 100 units wide; the limit only keeps out numbers that are not a place.
  private static final String MIN = "-1000000";
  private static final String MAX = "1000000";
  private static final String RANGE = "must be a number between -1000000 and 1000000";
}
