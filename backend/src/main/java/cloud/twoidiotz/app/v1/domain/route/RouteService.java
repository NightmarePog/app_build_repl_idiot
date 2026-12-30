package cloud.twoidiotz.app.v1.domain.route;

import cloud.twoidiotz.app.shared.error.FieldError;
import cloud.twoidiotz.app.shared.error.InvalidFieldException;
import cloud.twoidiotz.app.v1.domain.station.StationModel;
import cloud.twoidiotz.app.v1.domain.station.StationRepository;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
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
  private final StationRepository stations;

  @Transactional(readOnly = true)
  public RouteResponse get(long id) {
    var route = routes.find(id).orElseThrow(() -> new RouteNotFoundException(id));
    return new RouteResponse(id, route.lineId(), route.direction(), routes.stops(id));
  }

  public RouteResponse create(RouteInput input) {
    check(input, NONE);
    var id = routes.insert(input);
    routes.replaceStops(id, input.stopIds());
    return get(id);
  }

  public RouteResponse update(long id, RouteInput input) {
    routes.findLocked(id).orElseThrow(() -> new RouteNotFoundException(id));
    check(input, id);
    if (!routes.stops(id).stream().map(call -> call.stop().id()).toList().equals(input.stopIds())) {
      if (routes.hasTrips(id)) throw RouteInUseException.onChange();
      routes.replaceStops(id, input.stopIds());
    }
    routes.update(id, input);
    return get(id);
  }

  public void delete(long id) {
    routes.findLocked(id).orElseThrow(() -> new RouteNotFoundException(id));
    if (routes.hasTrips(id)) throw RouteInUseException.onDelete();
    routes.delete(id);
  }

  private void check(RouteInput input, long id) {
    var wrong = new ArrayList<FieldError>();
    if (!routes.lockLine(input.lineId())) {
      wrong.add(new FieldError("line_id", "Line " + input.lineId() + " does not exist"));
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
    return stopIds.stream()
        .map(
            id ->
                !known.contains(id)
                    ? "Stop " + id + " does not exist"
                    : seen.add(id) ? null : "Stop " + id + " appears on the route more than once")
        .filter(Objects::nonNull)
        .distinct()
        .map(message -> new FieldError("stop_ids", message))
        .toList();
  }
}
