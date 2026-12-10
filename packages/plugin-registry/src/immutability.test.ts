import { describe, expect, it } from "vitest";

import { PluginRegistry } from "./registry.js";

const DIGEST = "a".repeat(64);

function attempt(fn: () => void): void {
  try {
    fn();
  } catch {
    // Frozen-object assignment throws in strict mode; either way the
    // internal state assertions below are the actual requirement.
  }
}

function mutableRecord() {
  return {
    pluginId: "org.example.vitest",
    pluginVersion: "1.2.3",
    manifestDigest: DIGEST,
    authority: { kind: "organization" as const, id: "acme" },
  };
}

describe("Registry runtime immutability", () => {
  it("is unaffected by mutation of the original constructor input", () => {
    const record = mutableRecord();
    const input = {
      coreVersion: "0.2.0",
      contractVersion: "1.0.0",
      hostOperatingSystem: "linux",
      policy: {
        approvals: [record],
        disabledPlugins: [{ pluginId: "org.example.old", pluginVersion: "0.1.0" }],
      },
      discoveryFanOutLimit: 16,
    };
    const registry = new PluginRegistry(input);

    input.coreVersion = "9.9.9";
    input.discoveryFanOutLimit = 1;
    record.manifestDigest = "0".repeat(64);
    record.authority.id = "attacker";
    input.policy.approvals.push({
      ...mutableRecord(),
      pluginId: "org.example.evil",
    });
    input.policy.disabledPlugins.push({ pluginId: "org.example.vitest", pluginVersion: "1.2.3" });

    expect(registry.hostContext.coreVersion).toBe("0.2.0");
    expect(registry.hostContext.discoveryFanOutLimit).toBe(16);
    const snapshot = registry.getPolicySnapshot();
    expect(snapshot.approvals).toHaveLength(1);
    expect(snapshot.approvals[0]?.manifestDigest).toBe(DIGEST);
    expect(snapshot.approvals[0]?.authority.id).toBe("acme");
    expect(snapshot.disabledPlugins).toHaveLength(1);
  });

  it("protects internal state from mutation through the returned host context", () => {
    const registry = new PluginRegistry({
      coreVersion: "0.2.0",
      contractVersion: "1.0.0",
      hostOperatingSystem: "linux",
      policy: { approvals: [mutableRecord()], disabledPlugins: [] },
    });
    const exposed = registry.hostContext;
    attempt(() => {
      (exposed as { coreVersion: string }).coreVersion = "9.9.9";
    });
    attempt(() => {
      (exposed.policy.approvals as unknown[]).push(mutableRecord());
    });
    attempt(() => {
      (exposed.policy.approvals[0]!.authority as { id: string }).id = "attacker";
    });
    attempt(() => {
      (exposed.policy.approvals[0] as { manifestDigest: string }).manifestDigest = "0".repeat(64);
    });

    expect(Object.isFrozen(exposed)).toBe(true);
    expect(registry.hostContext.coreVersion).toBe("0.2.0");
    expect(registry.getPolicySnapshot().approvals).toHaveLength(1);
    expect(registry.getPolicySnapshot().approvals[0]?.authority.id).toBe("acme");
    expect(registry.getPolicySnapshot().approvals[0]?.manifestDigest).toBe(DIGEST);
  });

  it("protects internal state from mutation through getPolicySnapshot()", () => {
    const registry = new PluginRegistry({
      coreVersion: "0.2.0",
      contractVersion: "1.0.0",
      hostOperatingSystem: "linux",
      policy: { approvals: [mutableRecord()], disabledPlugins: [] },
    });
    const snapshot = registry.getPolicySnapshot();
    attempt(() => {
      (snapshot.approvals as unknown[]).push(mutableRecord());
    });
    attempt(() => {
      (snapshot.approvals[0]!.authority as { id: string }).id = "attacker";
    });
    attempt(() => {
      (snapshot.disabledPlugins as unknown[]).push({
        pluginId: "org.example.vitest",
        pluginVersion: "1.2.3",
      });
    });

    const current = registry.getPolicySnapshot();
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(current.approvals).toHaveLength(1);
    expect(current.approvals[0]?.authority.id).toBe("acme");
    expect(current.disabledPlugins).toHaveLength(0);
  });

  it("protects internal state from mutation through update inputs and results", () => {
    const registry = new PluginRegistry({
      coreVersion: "0.2.0",
      contractVersion: "1.0.0",
      hostOperatingSystem: "linux",
      policy: { approvals: [], disabledPlugins: [] },
    });
    const updateRecord = mutableRecord();
    const update = { approvals: [updateRecord], disabledPlugins: [] };
    const result = registry.updatePolicySnapshot(update);
    expect(result.success).toBe(true);

    updateRecord.manifestDigest = "0".repeat(64);
    updateRecord.authority.id = "attacker";
    update.approvals.push({ ...mutableRecord(), pluginId: "org.example.evil" });

    if (result.success) {
      attempt(() => {
        (result.value.approvals as unknown[]).push(mutableRecord());
      });
      attempt(() => {
        (result.value.approvals[0]!.authority as { id: string }).id = "attacker";
      });
    }

    const current = registry.getPolicySnapshot();
    expect(current.approvals).toHaveLength(1);
    expect(current.approvals[0]?.manifestDigest).toBe(DIGEST);
    expect(current.approvals[0]?.authority.id).toBe("acme");
  });
});
