package cloud.twoidiotz.app.v1.domain.route;

public class RouteNotFoundException extends RuntimeException {
  public RouteNotFoundException(long id) {
    super("Route not found: " + id);
  }
}
