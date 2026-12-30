package cloud.twoidiotz.app.v1.domain.trip;

import cloud.twoidiotz.app.shared.serialization.SnakeCase;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

@SnakeCase
@Schema(name = "TripInput", additionalProperties = Schema.AdditionalPropertiesValue.FALSE)
public record TripInput(
    @NotNull(message = "is required")
        @Min(value = 1, message = "must be a route ID")
        @Schema(example = "3")
        Long routeId,
    @NotNull(message = "is required")
        @Size(min = 2, message = "must have at least two stops")
        @ArraySchema(
            arraySchema =
                @Schema(
                    description =
                        "Timetable of the trip: every stop of the route exactly once, in route order. A"
                            + " bus leaves a stop at or after its arrival and gets to the next one at or"
                            + " after that. It waits an hour at most, reaches the next stop within 2 hours"
                            + " and the last one within 12 hours of the start."))
        List<@NotNull(message = "is required") @Valid StopTimeInput> stops) {}
