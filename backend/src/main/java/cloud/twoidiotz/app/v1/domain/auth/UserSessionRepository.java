package cloud.twoidiotz.app.v1.domain.auth;

import java.time.Instant;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

public interface UserSessionRepository extends JpaRepository<UserSessionModel, Long> {
  @Query(
      """
      SELECT session.user FROM UserSession session
      WHERE session.tokenHash = :tokenHash AND session.expiresAt > :now
      """)
  Optional<UserModel> findUser(String tokenHash, Instant now);

  @Modifying
  @Transactional
  @Query("DELETE FROM UserSession session WHERE session.tokenHash = :tokenHash")
  void deleteByTokenHash(String tokenHash);

  @Modifying
  @Transactional
  @Query("DELETE FROM UserSession session WHERE session.expiresAt <= :now")
  void deleteExpired(Instant now);
}
