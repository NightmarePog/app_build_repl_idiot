package cloud.twoidiotz.app.v1.domain.route;

import cloud.twoidiotz.app.shared.serialization.SnakeCase;
import cloud.twoidiotz.app.v1.domain.line.RouteDirection;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@SnakeCase
@Schema(
    name = "Route",
    requiredProperties = {"id", "line_id", "direction", "stops"})
public record RouteResponse(
    @Schema(minimum = "1", example = "3") long id,
    @Schema(minimum = "1", example = "1") long lineId,
    RouteDirection direction,
    @ArraySchema(
            arraySchema = @Schema(description = "Stops in travel order."),
            schema = @Schema(implementation = RouteStopResponse.class))
        List<RouteStopResponse> stops) {}
