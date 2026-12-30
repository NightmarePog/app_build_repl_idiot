package cloud.twoidiotz.app.shared.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** An absolute HTTP, HTTPS or FTP URL with a host. Null is valid. */
@Documented
@Constraint(validatedBy = AbsoluteUriValidator.class)
@Target({ElementType.FIELD, ElementType.METHOD, ElementType.PARAMETER, ElementType.TYPE_USE})
@Retention(RetentionPolicy.RUNTIME)
public @interface AbsoluteUri {
  String message() default "must be a valid URL";

  Class<?>[] groups() default {};

  Class<? extends Payload>[] payload() default {};
}
