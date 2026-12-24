export const NEXT_COOKIE = "tr_next";

// Only these areas of the app can be returned to after signing in.
const ALLOWED = /^\/(dashboard|admin|facility|radiologist|notifications)(\/|$)/;

/**
 * Returns a safe in-app path to go to after sign-in, or null. It refuses anything that
 * could leave the site, including "//host", backslashes and control characters.
 */
export function safeNextPath(value: string | undefined | null): string | null {
  if (!value || value.length > 300) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(value)) return null;

  let url: URL;
  try {
    url = new URL(value, "http://localhost");
  } catch {
    return null;
  }
  if (url.origin !== "http://localhost") return null;
  if (!ALLOWED.test(url.pathname)) return null;
  return `${url.pathname}${url.search}`;
}