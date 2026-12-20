// @vitest-environment node
import { describe, expect, it } from "vitest";
import { forwardedFrom, isManualForward, stripHtml } from "@/lib/email-processing.server";
import { matchingRules } from "@/lib/rules";

const gmailHtml = `<div dir="ltr"><br><br><div class="gmail_quote"><div dir="ltr" class="gmail_attr">---------- Forwarded message ---------<br>From: <strong class="gmail_sendername" dir="auto">ParentMail</strong> <span dir="auto">&lt;info@parentmail.co.uk&gt;</span><br>Date: Fri, 18 Dec 2026 at 15:02<br>Subject: Newsletter<br>To: &lt;parent@example.com&gt;<br></div><br><p>Christmas fair on Friday.</p></div></div>`;

describe("hand-forwarded emails", () => {
  it("reads the original sender from a Gmail forward", () => {
    const email = { subject: "Fwd: Newsletter", body: stripHtml(gmailHtml) };
    expect(forwardedFrom(email)).toBe("ParentMail <info@parentmail.co.uk>");
    expect(isManualForward(email)).toBe(true);
  });

  it("reads Apple Mail and Outlook forwards", () => {
    expect(
      forwardedFrom({
        subject: "Fw: x",
        body: "Begin forwarded message:\n\nFrom: School <a@school.org>\nSubject: x",
      }),
    ).toBe("School <a@school.org>");
    expect(
      forwardedFrom({ subject: "x", body: "hi\n-----Original Message-----\nFrom: b@school.org\n" }),
    ).toBe("b@school.org");
  });

  it("leaves ordinary emails alone", () => {
    const email = { subject: "Newsletter", body: "From: someone in the text\nhello" };
    expect(forwardedFrom(email)).toBeNull();
    expect(isManualForward(email)).toBe(false);
  });

  it("lets a sender rule match the original sender", () => {
    const rule = {
      id: "r",
      name: "School",
      match_from: "parentmail.co.uk",
      match_keywords: null,
      instructions: null,
      child_id: null,
      enabled: true,
    };
    const body = stripHtml(gmailHtml);
    const from = `Parent <parent@gmail.com>\n${forwardedFrom({ subject: "", body })}`;
    expect(matchingRules([rule], { from, subject: "Fwd: Newsletter", body })).toHaveLength(1);
  });
});
