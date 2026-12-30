package cloud.twoidiotz.app.v1.domain.route;

import cloud.twoidiotz.app.shared.serialization.SnakeCase;
import cloud.twoidiotz.app.v1.domain.trip.StopSummaryResponse;
import io.swagger.v3.oas.annotations.media.Schema;

@SnakeCase
@Schema(
    name = "RouteStop",
    requiredProperties = {"stop_order", "stop"})
public record RouteStopResponse(
    @Schema(minimum = "1", example = "2", description = "1-based position on the route.")
        int stopOrder,
    StopSummaryResponse stop) {}
