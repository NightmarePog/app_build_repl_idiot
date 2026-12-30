package cloud.twoidiotz.app.v1.domain.route;

import cloud.twoidiotz.app.shared.error.FieldError;
import cloud.twoidiotz.app.shared.error.InvalidFieldException;
import cloud.twoidiotz.app.v1.domain.line.LineRepository;
import cloud.twoidiotz.app.v1.domain.route.RouteRepository.Route;
import cloud.twoidiotz.app.v1.domain.station.StationModel;
import cloud.twoidiotz.app.v1.domain.station.StationRepository;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
@RequiredArgsConstructor
public class RouteService {
  private static final long NONE = 0;

  private final RouteRepository routes;
  private final LineRepository lines;
  private final StationRepository stations;

  @Transactional(readOnly = true)
  public RouteDetailResponse get(long id) {
    var route = routes.find(id).orElseThrow(() -> new RouteNotFoundException(id));
    return new RouteDetailResponse(id, route.lineId(), route.direction(), routes.stops(id));
  }

  public RouteDetailResponse create(RouteInput input) {
    check(input, NONE);
    var id = routes.insert(input);
    routes.replaceStops(id, input.stopIds());
    return get(id);
  }

  public RouteDetailResponse update(long id, RouteInput input) {
    var route = routes.findLocked(id).orElseThrow(() -> new RouteNotFoundException(id));
    check(input, id);
    if (!same(route, input)) {
      if (routes.hasTrips(id)) throw new RouteInUseException(id);
      routes.update(id, input);
      routes.replaceStops(id, input.stopIds());
    }
    return get(id);
  }

  public void delete(long id) {
    routes.findLocked(id).orElseThrow(() -> new RouteNotFoundException(id));
    if (routes.hasTrips(id)) throw new RouteInUseException(id);
    routes.delete(id);
  }

  private boolean same(Route route, RouteInput input) {
    return route.lineId() == input.lineId()
        && route.direction() == input.direction()
        && routes.stops(route.id()).stream()
            .map(call -> call.stop().id())
            .toList()
            .equals(input.stopIds());
  }

  private void check(RouteInput input, long id) {
    var wrong = new ArrayList<FieldError>();
    if (!lines.existsById(input.lineId())) {
      wrong.add(new FieldError("line_id", "Is not an existing line"));
    } else if (routes.taken(input, id)) {
      wrong.add(new FieldError("direction", "Is already used by another route of this line"));
    }
    wrong.addAll(wrongStops(input.stopIds()));
    if (!wrong.isEmpty()) throw new InvalidFieldException(wrong);
  }

  private List<FieldError> wrongStops(List<Long> stopIds) {
    var known =
        stations.findAllById(stopIds).stream().map(StationModel::getId).collect(Collectors.toSet());
    var seen = new HashSet<Long>();
    var wrong = new ArrayList<FieldError>();
    for (var index = 0; index < stopIds.size(); index++) {
      var field = "stop_ids[" + index + "]";
      if (!known.contains(stopIds.get(index))) {
        wrong.add(new FieldError(field, "Is not an existing stop"));
      } else if (!seen.add(stopIds.get(index))) {
        wrong.add(new FieldError(field, "Is on the route more than once"));
      }
    }
    return wrong;
  }
}
