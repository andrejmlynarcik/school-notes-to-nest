/** Emails allowed into the admin page, from ADMIN_EMAILS (comma-separated, any case). */
export function adminEmails(env: Record<string, string | undefined> = process.env): string[] {
  return (env["ADMIN_EMAILS"] ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** Only a verified sign-in email on the list counts. */
export function isAdminClaims(
  claims: Record<string, unknown> | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const email = typeof claims?.["email"] === "string" ? claims["email"].toLowerCase() : "";
  if (!email) return false;
  const meta = claims?.["user_metadata"] as { email_verified?: boolean } | undefined;
  if (meta && meta.email_verified === false) return false;
  return adminEmails(env).includes(email);
}

export const DELETE_ALL_CONFIRMATION = "DELETE ALL DATA";
