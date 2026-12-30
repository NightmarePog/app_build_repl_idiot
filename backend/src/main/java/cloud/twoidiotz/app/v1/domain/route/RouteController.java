package cloud.twoidiotz.app.v1.domain.route;

import cloud.twoidiotz.app.shared.api.ApiDelete;
import cloud.twoidiotz.app.shared.api.ApiGet;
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
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@ApiResource("Route")
@Tag(name = "Routes", description = "The stops a line calls at, one route per direction")
@RequiredArgsConstructor
public class RouteController {
  private final RouteService routes;

  @ApiGet(value = "/routes/{id}", description = "Returns the route including its stops in order.")
  public ResponseEntity<RouteResponse> get(@PathVariable @Min(1) long id) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(routes.get(id));
  }

  @ApiPost("/routes")
  public ResponseEntity<RouteResponse> create(@Valid @RequestBody RouteInput input) {
    var route = routes.create(input);
    return ResponseEntity.created(URI.create("/api/v1/routes/" + route.id())).body(route);
  }

  @ApiPut(
      value = "/routes/{id}",
      description =
          "Replaces the data of an existing route. When the route already has trips, its stops and"
              + " their order cannot change; the line and direction can.")
  @ApiResponse(
      responseCode = "409",
      description = "The route has trips, so its stops cannot change",
      content =
          @Content(
              mediaType = MediaType.APPLICATION_JSON_VALUE,
              schema = @Schema(implementation = ApiError.class)))
  public RouteResponse update(@PathVariable @Min(1) long id, @Valid @RequestBody RouteInput input) {
    return routes.update(id, input);
  }

  @ApiDelete(
      value = "/routes/{id}",
      description = "A route can be deleted only when it has no trips.")
  @ApiResponse(
      responseCode = "409",
      description = "The route still has trips. Delete them first.",
      content =
          @Content(
              mediaType = MediaType.APPLICATION_JSON_VALUE,
              schema = @Schema(implementation = ApiError.class)))
  public void delete(@PathVariable @Min(1) long id) {
    routes.delete(id);
  }
}
