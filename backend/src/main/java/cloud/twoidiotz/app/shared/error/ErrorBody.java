package cloud.twoidiotz.app.shared.error;

/** A body that says what went wrong, at least as {"error": "..."}. */
public sealed interface ErrorBody permits ApiError, ValidationError {}
