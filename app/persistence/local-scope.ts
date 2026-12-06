/** Keep the original database for existing CoachLoop users and root deployments; isolate additional subpath copies. */
export function localScopeSuffix(
  pathname = typeof window !== "undefined" && window.location ? window.location.pathname : "",
  baseUrl = import.meta.env?.BASE_URL ?? "/CoachLoop/",
) {
  const path = pathname.replace(/index\.html$/, "").replace(/\/$/, "");
  const normalizedBase = baseUrl.replace(/\/$/, "");
  if (!path || path === "/CoachLoop" || path.startsWith("/CoachLoop/")) return "";
  if (!normalizedBase || normalizedBase === "/") return "";
  if (path === normalizedBase || path.startsWith(`${normalizedBase}/`)) return "";
  return `:${path}`;
}
