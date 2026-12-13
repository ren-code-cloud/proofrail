import { describe, expect, it } from "vitest";

import { PROOFRAIL_VERSION, VERITHEON_VERSION } from "./version.js";

describe("VERITHEON_VERSION", () => {
  it("is a non-empty version string", () => {
    expect(VERITHEON_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("PROOFRAIL_VERSION deprecated alias has the identical value", () => {
    expect(PROOFRAIL_VERSION).toBe(VERITHEON_VERSION);
  });
});
