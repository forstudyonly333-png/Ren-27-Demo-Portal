import { beforeEach, describe, expect, it } from "vitest";
import { _resetRateLimitBuckets, checkRateLimit } from "@/lib/rate-limit";

describe("rate limiter", () => {
  beforeEach(() => _resetRateLimitBuckets());

  it("allows up to limit and blocks extra lookups", () => {
    expect(checkRateLimit("ip:1", 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit("ip:1", 2, 60_000).allowed).toBe(true);
    const blocked = checkRateLimit("ip:1", 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });
});
