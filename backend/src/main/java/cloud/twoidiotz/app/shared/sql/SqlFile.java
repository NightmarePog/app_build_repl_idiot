package cloud.twoidiotz.app.shared.sql;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import org.springframework.core.io.ClassPathResource;

/** Queries kept as files under resources/sql. */
public final class SqlFile {
  private SqlFile() {}

  public static String read(String file) {
    try {
      return new ClassPathResource("sql/" + file).getContentAsString(StandardCharsets.UTF_8);
    } catch (IOException exception) {
      throw new UncheckedIOException("Cannot read SQL resource " + file, exception);
    }
  }
}
