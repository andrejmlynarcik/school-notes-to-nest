import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { newInboundToken, tokenFromRecipients, verifyWebhookSignature } from "@/lib/inbound.server";
import { isGmailForwardingConfirmation, stripHtml } from "@/lib/email-processing.server";

const secretBytes = Buffer.from("schoolhub-test-secret-0123456789");
const secret = `whsec_${secretBytes.toString("base64")}`;
const sign = (id: string, ts: string, body: string) =>
  `v1,${createHmac("sha256", secretBytes).update(`${id}.${ts}.${body}`).digest("base64")}`;

describe("webhook signature", () => {
  const body = '{"type":"email.received"}';
  const now = 1_800_000_000;
  const ts = String(now);
  it("accepts a correctly signed request", () => {
    const headers = { id: "msg_1", timestamp: ts, signature: sign("msg_1", ts, body) };
    expect(verifyWebhookSignature(secret, headers, body, now)).toBe(true);
  });
  it("accepts when one of several signatures matches", () => {
    const signature = `v1,bm90LWl0 ${sign("msg_1", ts, body)}`;
    expect(
      verifyWebhookSignature(secret, { id: "msg_1", timestamp: ts, signature }, body, now),
    ).toBe(true);
  });
  it("rejects a changed body", () => {
    const headers = { id: "msg_1", timestamp: ts, signature: sign("msg_1", ts, body) };
    expect(verifyWebhookSignature(secret, headers, body + " ", now)).toBe(false);
  });
  it("rejects an old delivery", () => {
    const headers = { id: "msg_1", timestamp: ts, signature: sign("msg_1", ts, body) };
    expect(verifyWebhookSignature(secret, headers, body, now + 600)).toBe(false);
  });
  it("rejects missing headers", () => {
    expect(
      verifyWebhookSignature(secret, { id: null, timestamp: ts, signature: "x" }, body, now),
    ).toBe(false);
  });
});

describe("forwarding address", () => {
  const domain = "abc123.resend.app";
  it("makes 16-character lowercase tokens", () => {
    expect(newInboundToken()).toMatch(/^[a-z0-9]{16}$/);
    expect(newInboundToken()).not.toBe(newInboundToken());
  });
  it("finds the token in a recipient with a display name", () => {
    expect(tokenFromRecipients(["SchoolHub <K3j9x0abcd12ef34@ABC123.resend.app>"], domain)).toBe(
      "k3j9x0abcd12ef34",
    );
  });
  it("ignores other domains and malformed tokens", () => {
    expect(
      tokenFromRecipients(["k3j9x0abcd12ef34@other.app", "short@abc123.resend.app"], domain),
    ).toBeNull();
  });
  it("ignores a +tag", () => {
    expect(tokenFromRecipients(["k3j9x0abcd12ef34+school@abc123.resend.app"], domain)).toBe(
      "k3j9x0abcd12ef34",
    );
  });
});

describe("email helpers", () => {
  it("recognises Gmail's forwarding confirmation", () => {
    expect(
      isGmailForwardingConfirmation({
        from: "Gmail Team <forwarding-noreply@google.com>",
        subject: "(#123456) Gmail Forwarding Confirmation - Receive Mail from parent@gmail.com",
      }),
    ).toBe(true);
    expect(
      isGmailForwardingConfirmation({
        from: "info@parentmail.co.uk",
        subject: "Forwarding confirmation",
      }),
    ).toBe(false);
  });
  it("turns HTML into readable text", () => {
    expect(
      stripHtml(
        "<style>p{}</style><p>Trip on <b>Friday</b></p><p>Bring&nbsp;lunch &amp; water</p>",
      ),
    ).toBe("Trip on Friday\nBring lunch & water");
  });
});
