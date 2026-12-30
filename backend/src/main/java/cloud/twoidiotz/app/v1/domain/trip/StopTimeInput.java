package cloud.twoidiotz.app.v1.domain.trip;

import cloud.twoidiotz.app.shared.serialization.SnakeCase;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

@SnakeCase
@Schema(name = "TripStopTimeInput", additionalProperties = Schema.AdditionalPropertiesValue.FALSE)
public record StopTimeInput(
    @NotNull(message = REQUIRED)
        @Min(value = 1, message = "must be a stop ID")
        @Schema(example = "8")
        Long stopId,
    @NotNull(message = REQUIRED)
        @Pattern(regexp = Clock.PATTERN, message = TIME)
        @Schema(example = "07:04")
        String arrivalTime,
    @NotNull(message = REQUIRED)
        @Min(value = 0, message = OFFSET)
        @Max(value = 1, message = OFFSET)
        @Schema(example = "0", description = "Calendar days after the day the trip starts.")
        Integer arrivalDayOffset,
    @NotNull(message = REQUIRED)
        @Pattern(regexp = Clock.PATTERN, message = TIME)
        @Schema(example = "07:05")
        String departureTime,
    @NotNull(message = REQUIRED)
        @Min(value = 0, message = OFFSET)
        @Max(value = 1, message = OFFSET)
        @Schema(example = "0", description = "Calendar days after the day the trip starts.")
        Integer departureDayOffset) {
  private static final String REQUIRED = "is required";
  private static final String TIME = "must be a time from 00:00 to 23:59";
  private static final String OFFSET = "must be 0 or 1";

  int arrival() {
    return Clock.minutes(arrivalTime, arrivalDayOffset);
  }

  int departure() {
    return Clock.minutes(departureTime, departureDayOffset);
  }
}
