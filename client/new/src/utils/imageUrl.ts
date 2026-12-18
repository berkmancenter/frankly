const PLACEHOLDER_IMAGE_HOST = "picsum.photos";

/** True for a URL served by the random-picture service older records used as a stand-in image. */
export function isPlaceholderImageUrl(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return (
      hostname === PLACEHOLDER_IMAGE_HOST ||
      hostname.endsWith(`.${PLACEHOLDER_IMAGE_HOST}`)
    );
  } catch {
    // A malformed URL is left to the image's own error fallback.
    return false;
  }
}

/** `url` unless it is a stored placeholder picture, in which case there is no real image. */
export function resolvedImageUrl(url: string | undefined): string | undefined {
  return url && isPlaceholderImageUrl(url) ? undefined : url;
}
