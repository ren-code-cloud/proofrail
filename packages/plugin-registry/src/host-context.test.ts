import { describe, expect, it } from "vitest";

import {
  DEFAULT_DISCOVERY_FAN_OUT_LIMIT,
  RegistryHostContextError,
  assertValidRegistryHostContext,
  validateRegistryHostContext,
} from "./host-context.js";
import { PluginRegistry } from "./registry.js";

function validInput(): Record<string, unknown> {
  return {
    coreVersion: "0.2.0",
    contractVersion: "1.0.0",
    hostOperatingSystem: "linux",
    policy: { approvals: [], disabledPlugins: [] },
  };
}

describe("registry host context validation", () => {
  it("accepts a valid context and applies the default fan-out limit of 256", () => {
    const result = validateRegistryHostContext(validInput());
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.value.discoveryFanOutLimit).toBe(256);
      expect(DEFAULT_DISCOVERY_FAN_OUT_LIMIT).toBe(256);
      expect(result.value.coreVersion).toBe("0.2.0");
      expect(result.value.contractVersion).toBe("1.0.0");
    }
  });

  it("accepts valid strict Core versions including the safe-integer boundary", () => {
    for (const coreVersion of ["0.0.0", "9007199254740991.0.0", "10.20.30"]) {
      expect(
        validateRegistryHostContext({ ...validInput(), coreVersion }).success,
        coreVersion,
      ).toBe(true);
    }
  });

  it("rejects invalid Core versions", () => {
    for (const coreVersion of ["v1.0.0", "1.0", "01.0.0", "9007199254740992.0.0", "", 42]) {
      const result = validateRegistryHostContext({ ...validInput(), coreVersion });
      expect(result.success, String(coreVersion)).toBe(false);
      if (!result.success) {
        expect(result.issues.map((issue) => issue.path)).toContain("coreVersion");
      }
    }
  });

  it("requires the exact supported contract version", () => {
    for (const contractVersion of ["1.1.0", "1.0.1", "2.0.0", ""]) {
      expect(
        validateRegistryHostContext({ ...validInput(), contractVersion }).success,
        contractVersion,
      ).toBe(false);
    }
  });

  it("validates host operating system against supported values", () => {
    for (const hostOperatingSystem of ["windows", "linux", "macos"]) {
      expect(
        validateRegistryHostContext({ ...validInput(), hostOperatingSystem }).success,
        hostOperatingSystem,
      ).toBe(true);
    }
    for (const hostOperatingSystem of ["solaris", "Windows", "win32", ""]) {
      expect(
        validateRegistryHostContext({ ...validInput(), hostOperatingSystem }).success,
        hostOperatingSystem,
      ).toBe(false);
    }
  });

  it("accepts a valid fan-out override", () => {
    const result = validateRegistryHostContext({ ...validInput(), discoveryFanOutLimit: 16 });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.value.discoveryFanOutLimit).toBe(16);
    }
  });

  it("rejects zero, negative, fractional, unsafe, and non-number fan-out limits", () => {
    for (const discoveryFanOutLimit of [0, -1, 1.5, Number.NaN, 9007199254740992, "256"]) {
      expect(
        validateRegistryHostContext({ ...validInput(), discoveryFanOutLimit }).success,
        String(discoveryFanOutLimit),
      ).toBe(false);
    }
  });

  it("rejects unknown fields and missing required fields", () => {
    expect(validateRegistryHostContext({ ...validInput(), extra: true }).success).toBe(false);
    const missing = validInput();
    delete missing["policy"];
    expect(validateRegistryHostContext(missing).success).toBe(false);
    expect(validateRegistryHostContext(null).success).toBe(false);
    expect(validateRegistryHostContext([]).success).toBe(false);
  });

  it("propagates snapshot validation issues under the policy path", () => {
    const result = validateRegistryHostContext({
      ...validInput(),
      policy: { approvals: [{ pluginId: "org.example.x" }], disabledPlugins: [] },
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.issues.some((issue) => issue.path.startsWith("policy.approvals"))).toBe(true);
    }
  });

  it("throws RegistryHostContextError from the asserting variant and constructor", () => {
    expect(() => assertValidRegistryHostContext({ ...validInput(), coreVersion: "bogus" })).toThrow(
      RegistryHostContextError,
    );
    expect(() => new PluginRegistry({ ...validInput(), contractVersion: "2.0.0" })).toThrow(
      RegistryHostContextError,
    );
    const registry = new PluginRegistry(validInput());
    expect(registry.hostContext.coreVersion).toBe("0.2.0");
    expect(registry.hostContext.discoveryFanOutLimit).toBe(256);
  });
});
