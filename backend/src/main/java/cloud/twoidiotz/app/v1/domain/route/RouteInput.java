package cloud.twoidiotz.app.v1.domain.route;

import cloud.twoidiotz.app.shared.serialization.SnakeCase;
import cloud.twoidiotz.app.v1.domain.line.RouteDirection;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

@SnakeCase
@Schema(name = "RouteInput", additionalProperties = Schema.AdditionalPropertiesValue.FALSE)
public record RouteInput(
    @NotNull(message = "is required")
        @Min(value = 1, message = "must be a line ID")
        @Schema(example = "1")
        Long lineId,
    @NotNull(message = "is required") RouteDirection direction,
    @NotNull(message = "is required")
        @Size(min = 2, message = "must name at least two stops")
        @ArraySchema(
            arraySchema =
                @Schema(
                    description = "Stop IDs in travel order, each at most once.",
                    example = "[1, 2, 3]"))
        List<@NotNull(message = "is required") @Min(value = 1, message = "must be a stop ID") Long>
            stopIds) {}
