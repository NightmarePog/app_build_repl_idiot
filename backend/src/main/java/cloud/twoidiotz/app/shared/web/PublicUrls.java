package cloud.twoidiotz.app.shared.web;

import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

/** Turns stored paths into the absolute URIs the public contract exposes, and back. */
public final class PublicUrls {
  private static final String IMAGES = "/api/v1/stops-images/";

  private PublicUrls() {}

  // Seeded images are stored as local paths; the public contract exposes absolute URIs.
  public static String imageUrl(String imageUrl) {
    return imageUrl == null || !imageUrl.startsWith("/") ? imageUrl : absolute(imageUrl);
  }

  /**
   * The value to store. A client that edits a stop sends back the absolute address of a seeded
   * image; it stays a local path, so the image still loads when the app moves to another host.
   */
  public static String storedImage(String imageUrl) {
    var images = absolute(IMAGES);
    return imageUrl == null || !imageUrl.startsWith(images)
        ? imageUrl
        : IMAGES + imageUrl.substring(images.length());
  }

  private static String absolute(String path) {
    return ServletUriComponentsBuilder.fromCurrentRequestUri()
        .replacePath(path)
        .replaceQuery(null)
        .build()
        .toUriString();
  }
}
