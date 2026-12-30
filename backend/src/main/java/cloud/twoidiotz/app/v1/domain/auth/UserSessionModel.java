package cloud.twoidiotz.app.v1.domain.auth;

import jakarta.persistence.*;
import java.time.Instant;
import lombok.Data;

@Data
@Entity(name = "UserSession")
public class UserSessionModel {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  private UserModel user;

  private String tokenHash;
  private Instant createdAt;
  private Instant expiresAt;
}
