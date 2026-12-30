package cloud.twoidiotz.app.v1.domain.trip;

import cloud.twoidiotz.app.shared.error.InvalidFieldException;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Changes to the timetable; TripService reads it. */
@Service
@Transactional
@RequiredArgsConstructor
public class TripEditor {
  private final TripRepository trips;

  /** Returns the ID of the new trip. */
  public long create(TripInput input) {
    var calls = calls(input);
    return save(trips.insert(input.routeId()), input, calls);
  }

  public void update(long tripId, TripInput input) {
    if (trips.trip(tripId).isEmpty()) throw new TripNotFoundException(tripId);
    var calls = calls(input);
    if (!trips.clear(tripId, input.routeId())) throw new TripNotFoundException(tripId);
    save(tripId, input, calls);
  }

  public void delete(long tripId) {
    if (!trips.delete(tripId)) throw new TripNotFoundException(tripId);
  }

  private List<Timetable.Call> calls(TripInput input) {
    if (!trips.lockRoute(input.routeId())) {
      throw new InvalidFieldException("route_id", "Is not an existing route");
    }
    return Timetable.calls(trips.routeStops(input.routeId()), input.stops());
  }

  private long save(long tripId, TripInput input, List<Timetable.Call> calls) {
    try {
      trips.insertCalls(tripId, input.routeId(), calls);
    } catch (DuplicateKeyException exception) {
      throw new InvalidFieldException(
          "stops[0].departure_time", "Is already the start of another trip of this route");
    }
    return tripId;
  }
}
