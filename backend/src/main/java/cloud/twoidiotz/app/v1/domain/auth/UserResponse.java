package cloud.twoidiotz.app.v1.domain.auth;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(
    name = "User",
    description = "Never contains the password or its hash.",
    requiredProperties = {"id", "username"})
public record UserResponse(
    @Schema(minimum = "1", example = "1") long id, @Schema(example = "admin") String username) {}
