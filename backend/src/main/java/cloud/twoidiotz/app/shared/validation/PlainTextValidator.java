package cloud.twoidiotz.app.shared.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

public class PlainTextValidator implements ConstraintValidator<PlainText, String> {
  @Override
  public boolean isValid(String value, ConstraintValidatorContext context) {
    // An empty string is reported once, by the length constraint.
    return value == null
        || value.isEmpty()
        || (!value.isBlank() && value.chars().noneMatch(Character::isISOControl));
  }
}
