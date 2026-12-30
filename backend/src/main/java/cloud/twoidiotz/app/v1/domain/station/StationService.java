package cloud.twoidiotz.app.v1.domain.station;

import cloud.twoidiotz.app.shared.error.InvalidFieldException;
import cloud.twoidiotz.app.shared.web.PublicUrls;
import cloud.twoidiotz.app.v1.domain.line.LineService;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
@RequiredArgsConstructor
public class StationService {
  private final StationRepository stations;
  private final LineService lines;

  public List<StationResponse> list() {
    return stations.findAll(Sort.by("id")).stream().map(StationService::toResponse).toList();
  }

  public StationResponse get(long id) {
    return toResponse(find(id));
  }

  @Transactional
  public StationResponse create(StationRequest input) {
    var station = new StationModel();
    apply(input, station);
    return toResponse(stations.save(station));
  }

  @Transactional
  public StationResponse update(long id, StationRequest input) {
    var station = find(id);
    apply(input, station);
    return toResponse(station);
  }

  @Transactional
  public void delete(long id) {
    var station = stations.findLocked(id).orElseThrow(() -> new StationNotFoundException(id));
    var serving = lines.servingStop(id);
    if (!serving.isEmpty()) throw new StopInUseException(serving);
    stations.delete(station);
  }

  private StationModel find(long id) {
    return stations.findById(id).orElseThrow(() -> new StationNotFoundException(id));
  }

  private static void apply(StationRequest input, StationModel station) {
    if (input.x() == null && input.y() != null) throw missingCoordinate("x", "y");
    if (input.y() == null && input.x() != null) throw missingCoordinate("y", "x");
    station.setName(input.name());
    station.setImageUrl(PublicUrls.storedImage(input.imageUrl()));
    station.setX(decimal(input.x()));
    station.setY(decimal(input.y()));
    station.setWheelchairAccessible(input.wheelchairAccessible());
    station.setHasShelter(input.hasShelter());
    station.setHasTicketMachine(input.hasTicketMachine());
    station.setHasBench(input.hasBench());
    station.setHasDisplay(input.hasDisplay());
  }

  private static InvalidFieldException missingCoordinate(String missing, String present) {
    return new InvalidFieldException(missing, "Is required when " + present + " is set");
  }

  private static BigDecimal decimal(Double value) {
    return Optional.ofNullable(value).map(BigDecimal::valueOf).orElse(null);
  }

  private static Double number(BigDecimal value) {
    return Optional.ofNullable(value).map(BigDecimal::doubleValue).orElse(null);
  }

  private static StationResponse toResponse(StationModel station) {
    return new StationResponse(
        station.getId(),
        station.getName(),
        PublicUrls.imageUrl(station.getImageUrl()),
        station.isWheelchairAccessible(),
        station.isHasShelter(),
        station.isHasTicketMachine(),
        number(station.getX()),
        number(station.getY()),
        station.isHasBench(),
        station.isHasDisplay(),
        station.isTransfer());
  }
}
