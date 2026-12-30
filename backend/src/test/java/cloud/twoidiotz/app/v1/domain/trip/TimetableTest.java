package cloud.twoidiotz.app.v1.domain.trip;

import static org.junit.jupiter.api.Assertions.*;

import cloud.twoidiotz.app.shared.error.FieldError;
import cloud.twoidiotz.app.shared.error.InvalidFieldException;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import org.junit.jupiter.api.Test;

class TimetableTest {
  private static final LinkedHashMap<Long, Long> ROUTE = new LinkedHashMap<>();

  static {
    for (var stop = 1L; stop <= 4; stop++) ROUTE.put(stop, 100 + stop);
  }

  @Test
  void acceptsTheEdgesOfEveryRule() {
    assertEquals(
        List.of(
            new Timetable.Call(101, 1439, 1439),
            new Timetable.Call(102, 1559, 1619),
            new Timetable.Call(103, 1619, 1619)),
        Timetable.calls(
            ROUTE,
            List.of(
                stop(1, "23:59", 0, "23:59", 0),
                stop(2, "01:59", 1, "02:59", 1),
                stop(3, "02:59", 1, "02:59", 1))));
  }

  @Test
  void namesTheWrongField() {
    // Arrival and departure in minutes, one pair per stop.
    assertWrong("stops[0].departure_day_offset", 1440, 1440, 1450, 1450);
    assertWrong("stops[0].arrival_time", 595, 600, 610, 610);
    assertWrong("stops[1].departure_time", 600, 600, 610, 612);
    assertWrong("stops[1].departure_time", 600, 600, 610, 609, 620, 620);
    assertWrong("stops[1].departure_time", 600, 600, 610, 671, 680, 680);
    assertWrong("stops[1].arrival_time", 600, 600, 599, 599);
    assertWrong("stops[1].arrival_time", 600, 600, 721, 721);
    assertWrong("stops[2].arrival_time", 600, 600, 610, 612, 611, 611);
  }

  @Test
  void limitsTheWholeTrip() {
    var route = new LinkedHashMap<Long, Long>();
    for (var stop = 1L; stop <= 8; stop++) route.put(stop, stop);
    var stops =
        route.keySet().stream()
            .map(
                stop -> {
                  var minute = 300 + (int) (stop - 1) * 110;
                  return stop(
                      stop, Clock.time(minute), minute / 1440, Clock.time(minute), minute / 1440);
                })
            .toList();
    assertEquals(7, Timetable.calls(route, stops.subList(0, 7)).size());
    var error = assertThrows(InvalidFieldException.class, () -> Timetable.calls(route, stops));
    assertEquals("stops[7].arrival_time", error.getDetails().getFirst().field());
  }

  private static void assertWrong(String field, int... minutes) {
    var stops =
        java.util.stream.IntStream.range(0, minutes.length / 2)
            .mapToObj(
                index ->
                    stop(
                        index + 1,
                        Clock.time(minutes[2 * index]),
                        Clock.dayOffset(minutes[2 * index]),
                        Clock.time(minutes[2 * index + 1]),
                        Clock.dayOffset(minutes[2 * index + 1])))
            .toList();
    var error = assertThrows(InvalidFieldException.class, () -> Timetable.calls(ROUTE, stops));
    assertEquals(
        List.of(field),
        error.getDetails().stream().map(FieldError::field).toList(),
        Arrays.toString(minutes));
  }

  private static StopTimeInput stop(
      long id, String arrival, int arrivalDay, String departure, int departureDay) {
    return new StopTimeInput(id, arrival, arrivalDay, departure, departureDay);
  }
}
