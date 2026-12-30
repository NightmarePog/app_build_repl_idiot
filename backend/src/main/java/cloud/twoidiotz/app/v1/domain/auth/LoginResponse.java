package cloud.twoidiotz.app.v1.domain.auth;

import cloud.twoidiotz.app.shared.serialization.SnakeCase;
import com.fasterxml.jackson.annotation.JsonProperty;
import io.swagger.v3.oas.annotations.media.Schema;

@SnakeCase
@Schema(
    name = "LoginResponse",
    requiredProperties = {"token", "token_type", "expires_in"})
public record LoginResponse(
    @Schema(minLength = 1, description = "Access token for the `Authorization` header.")
        String token,
    TokenType tokenType,
    @Schema(
            minimum = "1",
            description = "Number of seconds until the token expires.",
            example = "28800")
        int expiresIn) {
  public enum TokenType {
    @JsonProperty("Bearer")
    BEARER
  }
}
