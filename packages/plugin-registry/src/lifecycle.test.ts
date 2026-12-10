import { describe, expect, it } from "vitest";

import { deriveLifecycleState, type LifecycleDerivationInput } from "./lifecycle.js";

function input(overrides: Partial<LifecycleDerivationInput>): LifecycleDerivationInput {
  return {
    origin: "third-party",
    approvalState: "approved",
    compatible: true,
    disabled: false,
    integrityValid: true,
    ...overrides,
  };
}

describe("lifecycle derivation precedence", () => {
  it.each([
    ["accessible third-party approved", {}, "available"],
    ["official not-required", { origin: "official", approvalState: "not-required" }, "available"],
    ["third-party pending", { approvalState: "pending" }, "awaiting-approval"],
    [
      "incompatible and disabled -> incompatible",
      { compatible: false, disabled: true },
      "incompatible",
    ],
    [
      "incompatible and pending -> incompatible",
      { compatible: false, approvalState: "pending" },
      "incompatible",
    ],
    ["disabled and pending -> disabled", { disabled: true, approvalState: "pending" }, "disabled"],
    ["disabled but approved -> disabled", { disabled: true }, "disabled"],
    [
      "official but disabled -> disabled",
      { origin: "official", approvalState: "not-required", disabled: true },
      "disabled",
    ],
    [
      "official but incompatible -> incompatible",
      { origin: "official", approvalState: "not-required", compatible: false },
      "incompatible",
    ],
    [
      "integrity failure beats everything",
      { integrityValid: false, compatible: false, disabled: true, approvalState: "pending" },
      "rejected",
    ],
    ["integrity failure when otherwise available", { integrityValid: false }, "rejected"],
  ] as const)("%s", (_label, overrides, expected) => {
    expect(deriveLifecycleState(input(overrides))).toBe(expected);
  });

  it("does not collapse origin into lifecycle state", () => {
    // Same lifecycle outcome reachable from both origins; origin remains a separate input.
    expect(deriveLifecycleState(input({ origin: "official", approvalState: "not-required" }))).toBe(
      deriveLifecycleState(input({ origin: "third-party", approvalState: "approved" })),
    );
  });
});
