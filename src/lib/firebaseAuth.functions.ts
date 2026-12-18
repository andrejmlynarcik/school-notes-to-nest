import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { sessionHashFromFirebaseToken } from "@/lib/firebaseSession.server";

// Public by design: the caller proves who they are with the Firebase ID token itself.
export const exchangeFirebaseToken = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ idToken: z.string().min(20).max(5000) }).parse(d))
  .handler(async ({ data }) => {
    const tokenHash = await sessionHashFromFirebaseToken(data.idToken);
    return tokenHash ? { ok: true as const, tokenHash } : { ok: false as const };
  });
