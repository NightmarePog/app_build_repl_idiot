package cloud.twoidiotz.app.v1.domain.auth;

import cloud.twoidiotz.app.shared.auth.BearerToken;
import cloud.twoidiotz.app.shared.error.ApiError;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice(assignableTypes = AuthController.class)
public class AuthExceptionHandler {
  @ExceptionHandler(InvalidCredentialsException.class)
  public ResponseEntity<ApiError> invalidCredentials() {
    return unauthorized("Invalid username or password");
  }

  @ExceptionHandler(UnauthorizedException.class)
  public ResponseEntity<ApiError> unauthorized() {
    return unauthorized("Unauthorized");
  }

  @ExceptionHandler({
    HttpMessageNotReadableException.class,
    MethodArgumentNotValidException.class,
    HttpMediaTypeNotSupportedException.class
  })
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  public ApiError invalidInput() {
    return new ApiError("Missing or malformed username or password");
  }

  private static ResponseEntity<ApiError> unauthorized(String message) {
    return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
        .header(HttpHeaders.WWW_AUTHENTICATE, BearerToken.SCHEME)
        .body(new ApiError(message));
  }
}
