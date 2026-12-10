import { describe, expect, it } from "vitest";

import { validateApprovalPolicySnapshot } from "./snapshot.js";
import { RegistryHostContextError } from "./host-context.js";
import { PluginRegistry } from "./registry.js";

const DIGEST = "a".repeat(64);

function validHostContext(): Record<string, unknown> {
  return {
    coreVersion: "0.2.0",
    contractVersion: "1.0.0",
    hostOperatingSystem: "linux",
    policy: { approvals: [], disabledPlugins: [] },
  };
}

describe("PluginRegistry foundation", () => {
  it("constructs with a valid host context and defaults fan-out to 256", () => {
    const registry = new PluginRegistry(validHostContext());
    expect(registry.hostContext.coreVersion).toBe("0.2.0");
    expect(registry.hostContext.discoveryFanOutLimit).toBe(256);
    expect(registry.getPolicySnapshot()).toEqual({ approvals: [], disabledPlugins: [] });
  });

  it("rejects construction with invalid host context or invalid initial snapshot", () => {
    expect(() => new PluginRegistry({ ...validHostContext(), coreVersion: "bogus" })).toThrow(
      RegistryHostContextError,
    );
    expect(
      () =>
        new PluginRegistry({
          ...validHostContext(),
          policy: { approvals: [{ pluginId: "org.example.x" }], disabledPlugins: [] },
        }),
    ).toThrow(RegistryHostContextError);
    expect(validateApprovalPolicySnapshot(null).success).toBe(false);
  });

  it("applies a valid policy update atomically and preserves the old snapshot on failure", () => {
    const registry = new PluginRegistry(validHostContext());
    const validUpdate = {
      approvals: [
        {
          pluginId: "org.example.vitest",
          pluginVersion: "1.2.3",
          manifestDigest: DIGEST,
          authority: { kind: "user", id: "alice" },
        },
      ],
      disabledPlugins: [],
    };
    const applied = registry.updatePolicySnapshot(validUpdate);
    expect(applied.success).toBe(true);
    expect(registry.getPolicySnapshot().approvals).toHaveLength(1);

    const failed = registry.updatePolicySnapshot({
      approvals: [{ pluginId: "org.example.vitest" }],
      disabledPlugins: [],
    });
    expect(failed.success).toBe(false);
    expect(registry.getPolicySnapshot().approvals).toHaveLength(1);
    expect(registry.getPolicySnapshot().approvals[0]?.authority.id).toBe("alice");
  });
});
