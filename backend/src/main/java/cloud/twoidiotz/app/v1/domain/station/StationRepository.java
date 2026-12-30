package cloud.twoidiotz.app.v1.domain.station;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface StationRepository extends JpaRepository<StationModel, Long> {
  /** Holds the stop until commit, so no route can start using it between the check and delete. */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("SELECT station FROM Station station WHERE station.id = :id")
  Optional<StationModel> findLocked(long id);
}
