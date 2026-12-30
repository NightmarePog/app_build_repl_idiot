package cloud.twoidiotz.app.v1.domain.trip;

import cloud.twoidiotz.app.shared.error.ApiError;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Documents the 404 of endpoints that work with one trip. */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
@Documented
@ApiResponse(
    responseCode = "404",
    description = "Trip not found (`{\"error\": \"Trip not found\"}`).",
    content = @Content(schema = @Schema(implementation = ApiError.class)))
@interface TripNotFound {}
