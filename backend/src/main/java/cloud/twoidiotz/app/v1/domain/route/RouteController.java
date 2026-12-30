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

  @ApiGet("/routes/{id}")
  public ResponseEntity<RouteDetailResponse> get(@PathVariable @Min(1) long id) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(routes.get(id));
  }

  @ApiPost("/routes")
  public ResponseEntity<RouteDetailResponse> create(@Valid @RequestBody RouteInput input) {
    var route = routes.create(input);
    return ResponseEntity.created(URI.create("/api/v1/routes/" + route.id())).body(route);
  }

  @ApiPut(
      value = "/routes/{id}",
      description = "Replaces a route. A route with trips keeps its line, direction and stops.")
  @ApiResponse(
      responseCode = "409",
      description = "The route has trips that would no longer fit it",
      content =
          @Content(
              mediaType = MediaType.APPLICATION_JSON_VALUE,
              schema = @Schema(implementation = ApiError.class)))
  public RouteDetailResponse update(
      @PathVariable @Min(1) long id, @Valid @RequestBody RouteInput input) {
    return routes.update(id, input);
  }

  @ApiDelete("/routes/{id}")
  @ApiResponse(
      responseCode = "409",
      description = "The route has trips and cannot be deleted",
      content =
          @Content(
              mediaType = MediaType.APPLICATION_JSON_VALUE,
              schema = @Schema(implementation = ApiError.class)))
  public void delete(@PathVariable @Min(1) long id) {
    routes.delete(id);
  }
}
