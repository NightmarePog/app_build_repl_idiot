package cloud.twoidiotz.app.shared.error;

import java.util.List;
import lombok.Getter;

/** Fields that are well formed but wrong in context, for example a name that is already taken. */
@Getter
public class InvalidFieldException extends RuntimeException {
  private final List<FieldError> details;

  public InvalidFieldException(List<FieldError> details) {
    super("Invalid request data: " + details);
    this.details = details;
  }

  public InvalidFieldException(String field, String message) {
    this(List.of(new FieldError(field, message)));
  }
}
