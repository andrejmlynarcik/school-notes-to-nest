import { createRemoteJWKSet, jwtVerify } from "jose";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { firebaseConfig } from "@/lib/firebase-config";
import { emailFromFirebaseClaims } from "@/lib/firebase-claims";

const JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

/** Verifies a Firebase ID token and returns a one-time hash the browser trades for a SchoolHub session. */
export async function sessionHashFromFirebaseToken(idToken: string): Promise<string | null> {
  let email: string | null = null;
  try {
    const { payload } = await jwtVerify(idToken, createRemoteJWKSet(new URL(JWKS_URL)), {
      issuer: `https://securetoken.google.com/${firebaseConfig.projectId}`,
      audience: firebaseConfig.projectId,
      algorithms: ["RS256"],
    });
    if (!payload.sub) return null;
    email = emailFromFirebaseClaims(payload);
  } catch {
    return null;
  }
  if (!email) return null;

  // Creates the account on first sign-in; an existing account with this email is reused.
  const created = await supabaseAdmin.auth.admin.createUser({ email, email_confirm: true });
  const isNew = !created.error;

  const link = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error || !link.data.properties?.hashed_token) {
    console.error("Firebase sign-in: could not open session", link.error?.message);
    throw new Error("Could not sign you in. Please try again.");
  }
  // An account someone registered with this email but never confirmed may carry a password
  // chosen by a stranger: replace it before Google ownership confirms the account.
  if (!isNew && !link.data.user.email_confirmed_at) {
    const reset = await supabaseAdmin.auth.admin.updateUserById(link.data.user.id, {
      password: crypto.randomUUID() + crypto.randomUUID(),
    });
    if (reset.error) throw new Error("Could not sign you in. Please try again.");
  }
  return link.data.properties.hashed_token;
}
