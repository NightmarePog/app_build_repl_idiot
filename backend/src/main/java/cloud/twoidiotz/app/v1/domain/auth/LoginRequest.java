package cloud.twoidiotz.app.v1.domain.auth;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotEmpty;

/** Unlike the stop and line inputs, the contract does not forbid extra properties here. */
@JsonIgnoreProperties(ignoreUnknown = true)
@Schema(name = "LoginInput")
public record LoginRequest(
    @NotEmpty @Schema(example = "admin") String username,
    @NotEmpty @Schema(format = "password") String password) {
  /** Keeps the password out of logs. */
  @Override
  public String toString() {
    return "LoginRequest[username=" + username + "]";
  }
}
