package cloud.twoidiotz.app.v1.domain.station;

import cloud.twoidiotz.app.v1.domain.line.LineResponse;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotEmpty;
import java.util.List;

/** The 409 body: the stop stays, because these lines still use it. */
@Schema(
    name = "StopInUseError",
    additionalProperties = Schema.AdditionalPropertiesValue.FALSE,
    requiredProperties = {"error", "lines"})
public record StopInUseResponse(
    @Schema(example = "Stop is used by lines B, C") String error,
    @NotEmpty @Schema(description = "Lines with at least one route through this stop.")
        List<LineResponse> lines) {}
