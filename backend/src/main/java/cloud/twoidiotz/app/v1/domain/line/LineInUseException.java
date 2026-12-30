package cloud.twoidiotz.app.v1.domain.line;

/** The line still has routes, so it cannot be deleted. */
public class LineInUseException extends RuntimeException {
  public LineInUseException(long id) {
    super("Line has routes: " + id);
  }
}
