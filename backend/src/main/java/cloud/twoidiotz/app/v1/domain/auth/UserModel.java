package cloud.twoidiotz.app.v1.domain.auth;

import jakarta.persistence.*;
import lombok.Data;
import lombok.ToString;

@Data
@Entity(name = "User")
@Table(name = "users")
public class UserModel {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  private String username;

  @ToString.Exclude private String passwordHash;
}
