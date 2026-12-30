package cloud.twoidiotz.app.v1.domain.route;

/** Trips call at the stops of this route, so it cannot be deleted or led elsewhere. */
public class RouteInUseException extends RuntimeException {
  public RouteInUseException(long id) {
    super("Route has trips: " + id);
  }
}
