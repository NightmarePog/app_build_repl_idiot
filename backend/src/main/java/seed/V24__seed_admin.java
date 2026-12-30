package seed;

import java.nio.charset.StandardCharsets;
import java.util.zip.CRC32;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

/**
 * Creates the administrator account given by the assignment. Flyway runs this once per database, so
 * a restart never adds a second account or resets a changed password.
 */
public class V24__seed_admin extends BaseJavaMigration {
  private static final String USERNAME = "admin";
  private static final String PASSWORD = "Th1nk_D1ff3r3nt_Ac4d3my";

  @Override
  public Integer getChecksum() {
    var checksum = new CRC32();
    checksum.update((USERNAME + "\n" + PASSWORD).getBytes(StandardCharsets.UTF_8));
    return (int) checksum.getValue();
  }

  @Override
  public void migrate(Context context) throws Exception {
    try (var insert =
        context
            .getConnection()
            .prepareStatement("INSERT INTO users (username, password_hash) VALUES (?, ?)")) {
      insert.setString(1, USERNAME);
      insert.setString(2, new BCryptPasswordEncoder(12).encode(PASSWORD));
      insert.executeUpdate();
    }
  }
}
