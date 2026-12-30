package cloud.twoidiotz.app.v1.domain.auth;

import cloud.twoidiotz.app.shared.api.ApiGet;
import cloud.twoidiotz.app.shared.auth.AdminApiKeyPolicy;
import cloud.twoidiotz.app.shared.error.ApiError;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@Tag(name = "Auth", description = "Administrator login")
@RequiredArgsConstructor
public class AuthController {
  private static final String UNAUTHORIZED = "Missing, invalid or expired access token";

  private final AuthService auth;

  // No `consumes`: a body that is not JSON is malformed input (400), as the contract describes.
  @PostMapping(path = AdminApiKeyPolicy.LOGIN_PATH, produces = MediaType.APPLICATION_JSON_VALUE)
  @Operation(operationId = "login", summary = "Log in as administrator")
  @ApiResponse(responseCode = "200", description = "Login successful")
  @ApiResponse(
      responseCode = "400",
      description = "Missing or malformed username or password",
      content =
          @Content(
              mediaType = MediaType.APPLICATION_JSON_VALUE,
              schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "401",
      description =
          "Wrong username or password. The response is identical in both cases, so it does not reveal which one was wrong.",
      content =
          @Content(
              mediaType = MediaType.APPLICATION_JSON_VALUE,
              schema = @Schema(implementation = ApiError.class)))
  public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest input) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(auth.login(input));
  }

  @ApiGet(value = "/auth/me", operationId = "getMe", summary = "Get the logged-in user")
  @SecurityRequirement(name = "bearerAuth")
  @ApiResponse(
      responseCode = "401",
      description = UNAUTHORIZED,
      content =
          @Content(
              mediaType = MediaType.APPLICATION_JSON_VALUE,
              schema = @Schema(implementation = ApiError.class)))
  public ResponseEntity<UserResponse> me(
      @Parameter(hidden = true) @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false)
          String authorization) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(auth.me(authorization));
  }

  @PostMapping("/auth/logout")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(
      operationId = "logout",
      summary = "Log out",
      description = "Invalidates the access token the request was sent with.")
  @ApiResponse(responseCode = "204", description = "Logged out")
  @ApiResponse(
      responseCode = "401",
      description = UNAUTHORIZED,
      content =
          @Content(
              mediaType = MediaType.APPLICATION_JSON_VALUE,
              schema = @Schema(implementation = ApiError.class)))
  public void logout(
      @Parameter(hidden = true) @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false)
          String authorization) {
    auth.logout(authorization);
  }
}
