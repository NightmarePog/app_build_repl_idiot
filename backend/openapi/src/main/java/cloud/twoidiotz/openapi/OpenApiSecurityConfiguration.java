package cloud.twoidiotz.openapi;

import cloud.twoidiotz.app.shared.auth.AdminLoginPolicy;
import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import java.util.Arrays;
import java.util.Optional;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springdoc.core.customizers.OperationCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.method.HandlerMethod;

/** Documents the administrator login exactly where the runtime filter enforces it. */
@Configuration
public class OpenApiSecurityConfiguration {
  static final String SCHEME = "bearerAuth";

  @Bean
  OpenApiCustomizer adminLoginScheme() {
    return api ->
        Optional.ofNullable(api.getComponents())
            .orElseGet(() -> api.components(new Components()).getComponents())
            .addSecuritySchemes(
                SCHEME,
                new SecurityScheme()
                    .type(SecurityScheme.Type.HTTP)
                    .scheme("bearer")
                    .description("Access token from `POST /auth/login`"));
  }

  @Bean
  OperationCustomizer adminLoginRequirement() {
    return (operation, handler) -> {
      if (requiresLogin(handler)) {
        operation.addSecurityItem(new SecurityRequirement().addList(SCHEME));
        OpenApiErrorConfiguration.addErrorResponse(
            operation, "401", "Missing, invalid or expired access token");
      }
      return operation;
    };
  }

  private static boolean requiresLogin(HandlerMethod handler) {
    return Optional.ofNullable(handler.getMethodAnnotation(RequestMapping.class)).stream()
        .flatMap(
            mapping ->
                Arrays.stream(mapping.method())
                    .map(RequestMethod::asHttpMethod)
                    .flatMap(
                        method ->
                            Arrays.stream(mapping.path())
                                .map(path -> AdminLoginPolicy.requiresLogin(method, path))))
        .anyMatch(Boolean::booleanValue);
  }
}
