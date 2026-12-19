import { describe, expect, it } from "vitest";
import { emailFromFirebaseClaims } from "@/lib/firebase-claims";

const google = { sign_in_provider: "google.com" };

describe("Firebase sign-in claims", () => {
  it("accepts a Google sign-in with a verified email", () => {
    expect(
      emailFromFirebaseClaims({
        email: "Parent@Example.com",
        email_verified: true,
        firebase: google,
      }),
    ).toBe("parent@example.com");
  });
  it("rejects an unverified email", () => {
    expect(
      emailFromFirebaseClaims({
        email: "parent@example.com",
        email_verified: false,
        firebase: google,
      }),
    ).toBeNull();
  });
  it("rejects sign-ins that did not come from Google", () => {
    expect(
      emailFromFirebaseClaims({
        email: "parent@example.com",
        email_verified: true,
        firebase: { sign_in_provider: "password" },
      }),
    ).toBeNull();
    expect(
      emailFromFirebaseClaims({ email: "parent@example.com", email_verified: true }),
    ).toBeNull();
  });
  it("rejects a missing email", () => {
    expect(emailFromFirebaseClaims({ email_verified: true, firebase: google })).toBeNull();
  });
});
