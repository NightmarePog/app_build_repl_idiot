package cloud.twoidiotz.app.v1.domain.trip;

import cloud.twoidiotz.app.shared.error.FieldError;
import cloud.twoidiotz.app.shared.error.InvalidFieldException;
import java.util.ArrayList;
import java.util.List;
import java.util.SequencedMap;

/**
 * Checks the calls of one trip. The database enforces the same rules (V13, V14, V28); here they are
 * checked first, so the answer can name the wrong field.
 */
final class Timetable {
  private static final int LONGEST_DWELL = 60;
  private static final int LONGEST_HOP = 2 * 60;
  private static final int LONGEST_TRIP = 12 * 60;

  /** A call at a route stop; minutes count from midnight of the operating day. */
  record Call(long routeStopId, int arrival, int departure) {}

  private final List<StopTimeInput> stops;
  private final List<FieldError> wrong = new ArrayList<>();

  private Timetable(List<StopTimeInput> stops) {
    this.stops = stops;
  }

  /**
   * @param routeStops stop IDs of the route in travel order, each with its route stop ID
   */
  static List<Call> calls(SequencedMap<Long, Long> routeStops, List<StopTimeInput> stops) {
    var timetable = new Timetable(stops);
    timetable.checkStops(List.copyOf(routeStops.sequencedKeySet()));
    timetable.checkTimes();
    if (!timetable.wrong.isEmpty()) throw new InvalidFieldException(timetable.wrong);
    return stops.stream()
        .map(stop -> new Call(routeStops.get(stop.stopId()), stop.arrival(), stop.departure()))
        .toList();
  }

  private void checkStops(List<Long> route) {
    var ids = stops.stream().map(StopTimeInput::stopId).toList();
    var last = -1;
    for (var index = 0; index < ids.size(); index++) {
      var id = ids.get(index);
      var place = route.indexOf(id);
      if (place < 0) wrong(index, "stop_id", "Is not a stop of this route");
      else if (ids.indexOf(id) < index) wrong(index, "stop_id", "Is there more than once");
      else if (place < last) wrong(index, "stop_id", "Is not in the order of the route");
      else last = place;
    }
    for (var id : route) {
      if (!ids.contains(id)) wrong.add(new FieldError("stops", "Stop " + id + " is missing"));
    }
  }

  private void checkTimes() {
    var start = stops.getFirst().departure();
    if (start >= Clock.DAY) wrong(0, "departure_day_offset", "Must be 0 at the first stop");
    for (var index = 0; index < stops.size(); index++) {
      checkDwell(index);
      if (index > 0) checkHop(index);
    }
    if (wrong.isEmpty() && stops.getLast().arrival() - start > LONGEST_TRIP) {
      wrong(stops.size() - 1, "arrival_time", "Must be within 12 hours of the start");
    }
  }

  private void checkDwell(int index) {
    var dwell = stops.get(index).departure() - stops.get(index).arrival();
    if (dwell < 0) wrong(index, "departure_time", "Is before the arrival");
    if (dwell > LONGEST_DWELL) {
      wrong(index, "departure_time", "Is more than an hour after the arrival");
    }
  }

  private void checkHop(int index) {
    var hop = stops.get(index).arrival() - stops.get(index - 1).departure();
    if (hop < 0) wrong(index, "arrival_time", "Is before the departure from the previous stop");
    if (hop > LONGEST_HOP) {
      wrong(index, "arrival_time", "Is more than 2 hours after the previous stop");
    }
  }

  /** Stops are numbered from 1 in the answer, like stop_order everywhere in the API. */
  private void wrong(int index, String field, String message) {
    wrong.add(new FieldError("stops[" + (index + 1) + "]." + field, message));
  }
}
