/**
 * Sanitizes post-authentication redirect paths so open redirects, protocol-relative URLs,
 * and backslash bypasses (e.g. "/\\evil.com") are safely rejected.
 */
export function sanitizeAuthRedirectPath(
  target: string | null | undefined,
  fallback = "/app/dashboard"
): string {
  if (!target) return fallback;
  const trimmed = target.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  if (/[\x00-\x1f\x7f]/.test(trimmed)) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
