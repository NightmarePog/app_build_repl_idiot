package cloud.twoidiotz.app.shared.serialization;

import tools.jackson.core.JsonParser;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;

/** A boolean that may be left out (then false) but not sent as null, which Jackson cannot tell. */
public class OptionalFlag extends ValueDeserializer<Boolean> {
  @Override
  public Boolean deserialize(JsonParser parser, DeserializationContext context) {
    return switch (parser.currentToken()) {
      case VALUE_TRUE -> true;
      case VALUE_FALSE -> false;
      default -> (Boolean) context.handleUnexpectedToken(Boolean.class, parser);
    };
  }

  @Override
  public Boolean getAbsentValue(DeserializationContext context) {
    return false;
  }

  @Override
  public Boolean getNullValue(DeserializationContext context) {
    return context.reportInputMismatch(Boolean.class, "null is not a boolean");
  }
}
