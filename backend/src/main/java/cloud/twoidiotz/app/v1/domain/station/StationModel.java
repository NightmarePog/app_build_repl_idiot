package cloud.twoidiotz.app.v1.domain.station;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import lombok.Data;
import org.hibernate.annotations.Formula;

@Data
@Entity(name = "Station")
public class StationModel {
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @NotNull
  @Size(min = 1, max = 255)
  private String name;

  @Size(max = 255)
  private String imageUrl;

  /** Routes of at least two lines stop here; computed, so it cannot disagree with the routes. */
  @Formula(
      "(SELECT count(DISTINCT route.line_id) > 1 FROM route_stop"
          + " JOIN route ON route.id = route_stop.route_id WHERE route_stop.stop_id = id)")
  private boolean isTransfer;

  private BigDecimal x;
  private BigDecimal y;

  private boolean wheelchairAccessible;
  private boolean hasShelter;
  private boolean hasBench;
  private boolean hasTicketMachine;
  private boolean hasDisplay;
}
