import { describe, expect, it } from "vitest";
import { toPlainEnglishEmailError } from "@/lib/email/errors";

describe("plain-English email error mapper", () => {
  it("translates SMTP 550 unknown mailbox", () => {
    expect(toPlainEnglishEmailError("550 5.1.1 User unknown")).toMatch(
      /does not exist/i
    );
  });

  it("translates simulated mock failure", () => {
    expect(
      toPlainEnglishEmailError('Simulated mock failure: matched "fail"')
    ).toMatch(/mock mode/i);
  });

  it("translates SMTP rate limit", () => {
    expect(toPlainEnglishEmailError("421 4.7.0 Too many requests")).toMatch(
      /rate limit/i
    );
  });

  it("translates auth failure", () => {
    expect(toPlainEnglishEmailError("EAUTH 535 Invalid login")).toMatch(
      /App Password/i
    );
  });
});
