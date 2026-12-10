import { describe, expect, it } from "vitest";

import { PROOFRAIL_VERSION } from "./version.js";

describe("PROOFRAIL_VERSION", () => {
  it("is a non-empty version string", () => {
    expect(PROOFRAIL_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
