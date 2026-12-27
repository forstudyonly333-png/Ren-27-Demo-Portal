import { describe, expect, it } from "vitest";
import { maskEmail, maskName, maskPhone } from "@/lib/masking";

describe("masking helpers", () => {
  it("masks names without exposing full surnames", () => {
    expect(maskName("Aarav Sharma")).toBe("A*** S***");
  });

  it("masks email local parts while keeping domain visible", () => {
    expect(maskEmail("aarav.sharma@jecrc.ac.in")).toBe("a***@jecrc.ac.in");
  });

  it("masks phone numbers showing only last 4 digits", () => {
    expect(maskPhone("9876543210")).toBe("******3210");
  });
});
