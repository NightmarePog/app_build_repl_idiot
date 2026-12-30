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
            arraySchema = @Schema(description = "Calls at the stops of the route, in its order."))
        List<@NotNull(message = "is required") @Valid StopTimeInput> stops) {}
