package cloud.twoidiotz.app.v1.domain.route;

/** Trips call at the stops of this route, so it cannot be deleted or led elsewhere. */
public class RouteInUseException extends RuntimeException {
  private RouteInUseException(String message) {
    super(message);
  }

  static RouteInUseException onDelete() {
    return new RouteInUseException("Route has trips, delete them first");
  }

  static RouteInUseException onChange() {
    return new RouteInUseException("Route has trips, its stops cannot change");
  }
}
