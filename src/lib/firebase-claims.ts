// Decides whether a verified Firebase ID token may open a SchoolHub session.
// Only Google sign-ins with an email Google has verified are accepted.
export type FirebaseClaims = Record<string, unknown> & {
  email?: unknown;
  email_verified?: unknown;
  firebase?: unknown;
};

export function emailFromFirebaseClaims(claims: FirebaseClaims): string | null {
  const fb = claims.firebase;
  const provider =
    fb !== null && typeof fb === "object" && "sign_in_provider" in fb ? fb.sign_in_provider : null;
  if (provider !== "google.com") return null;
  if (claims.email_verified !== true) return null;
  if (typeof claims.email !== "string") return null;
  const email = claims.email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}
