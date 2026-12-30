package cloud.twoidiotz.app.v1.domain.station;

import cloud.twoidiotz.app.v1.domain.line.LineResponse;
import java.util.List;
import java.util.stream.Collectors;
import lombok.Getter;

@Getter
public class StopInUseException extends RuntimeException {
  private final transient List<LineResponse> lines;

  public StopInUseException(List<LineResponse> lines) {
    super(
        lines.stream()
            .map(LineResponse::number)
            .collect(
                Collectors.joining(
                    ", ",
                    lines.size() == 1 ? "Stop is used by line " : "Stop is used by lines ",
                    "")));
    this.lines = lines;
  }
}
