package cloud.twoidiotz.app.v1.domain.trip;

import cloud.twoidiotz.app.shared.api.ApiDelete;
import cloud.twoidiotz.app.shared.api.ApiPost;
import cloud.twoidiotz.app.shared.api.ApiPut;
import cloud.twoidiotz.app.shared.api.ApiResource;
import cloud.twoidiotz.app.shared.error.ApiError;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import java.net.URI;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@ApiResource("Trip")
@Tag(name = "Trips")
@RequiredArgsConstructor
public class TripEditController {
  private final TripEditor editor;
  private final TripService trips;

  @ApiPost("/trips")
  public ResponseEntity<TripDetailResponse> create(@Valid @RequestBody TripInput input) {
    var id = editor.create(input);
    return ResponseEntity.created(URI.create("/api/v1/trips/" + id)).body(trips.get(id));
  }

  @ApiPut(value = "/trips/{tripId}", description = "Replaces the route and all times of a trip.")
  public TripDetailResponse update(
      @PathVariable @Min(1) long tripId, @Valid @RequestBody TripInput input) {
    editor.update(tripId, input);
    return trips.get(tripId);
  }

  // */* stays next to JSON: the contract check treats a removed media type as a breaking change.
  @ApiResponse(
      responseCode = "404",
      description = "Trip not found",
      content = {
        @Content(
            mediaType = MediaType.APPLICATION_JSON_VALUE,
            schema = @Schema(implementation = ApiError.class)),
        @Content(mediaType = MediaType.ALL_VALUE, schema = @Schema(implementation = ApiError.class))
      })
  @ApiDelete("/trips/{tripId}")
  public void delete(@PathVariable @Min(1) long tripId) {
    editor.delete(tripId);
  }
}
