package cloud.twoidiotz.app.v1.domain.trip;

import cloud.twoidiotz.app.shared.api.ApiDelete;
import cloud.twoidiotz.app.shared.api.ApiPost;
import cloud.twoidiotz.app.shared.api.ApiPut;
import cloud.twoidiotz.app.shared.api.ApiResource;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import java.net.URI;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@ApiResource(value = "Trip", invalidBody = HttpStatus.UNPROCESSABLE_CONTENT)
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

  @TripNotFound
  @ApiPut(value = "/trips/{tripId}", description = "Replaces the route and all times of a trip.")
  public TripDetailResponse update(
      @PathVariable @Min(1) long tripId, @Valid @RequestBody TripInput input) {
    editor.update(tripId, input);
    return trips.get(tripId);
  }

  @TripNotFound
  @ApiDelete("/trips/{tripId}")
  public void delete(@PathVariable @Min(1) long tripId) {
    editor.delete(tripId);
  }
}
