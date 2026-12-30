package cloud.twoidiotz.app.v1.domain.station;

import cloud.twoidiotz.app.shared.serialization.SnakeCase;
import cloud.twoidiotz.app.shared.validation.AbsoluteUri;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;

@SnakeCase
@Schema(
    name = "Stop",
    additionalProperties = Schema.AdditionalPropertiesValue.FALSE,
    requiredProperties = {
      "id",
      "name",
      "image_url",
      "wheelchair_accessible",
      "has_shelter",
      "has_ticket_machine",
      "x",
      "y",
      "has_bench",
      "has_display",
      "is_transfer"
    })
public record StationResponse(
    @Schema(accessMode = Schema.AccessMode.READ_ONLY) long id,
    @Schema(minLength = 1, maxLength = 255) String name,
    @AbsoluteUri @Size(max = 255) String imageUrl,
    boolean wheelchairAccessible,
    boolean hasShelter,
    boolean hasTicketMachine,
    @Schema(
            types = {"number", "null"},
            description = "Horizontal position of the stop on the campus map. `null` when unknown.",
            example = "39.37")
        Double x,
    @Schema(
            types = {"number", "null"},
            description = "Vertical position of the stop on the campus map. `null` when unknown.",
            example = "24.84")
        Double y,
    boolean hasBench,
    boolean hasDisplay,
    @Schema(
            accessMode = Schema.AccessMode.READ_ONLY,
            description =
                "`true` when routes of at least two different lines pass through the stop. Computed"
                    + " by the server from routes, never sent by the client.")
        boolean isTransfer) {}
