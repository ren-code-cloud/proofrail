import { describe, expect, it } from "vitest";

import { RegistryStore, type StoredPluginRecord } from "./registry-store.js";
import type { RegisteredPluginDescriptor } from "./types.js";

const DIGEST = "a".repeat(64);

function descriptor(
  overrides: Partial<RegisteredPluginDescriptor> = {},
): RegisteredPluginDescriptor {
  return {
    id: "org.example.vitest",
    name: "Vitest",
    version: "1.2.3",
    manifestVersion: 1,
    manifestDigest: DIGEST,
    publisher: { name: "Example Org" },
    entryPoint: { kind: "node-process", path: "dist/index.js" },
    providesChecks: ["unit-tests"],
    permissions: undefined,
    supportedOperatingSystems: undefined,
    origin: "third-party",
    approval: { state: "approved", authority: { kind: "organization", id: "acme" } },
    compatibility: {
      contractVersionRange: "^1.0.0",
      coreVersionRange: "^0.2.0",
      evaluation: { compatible: true },
    },
    lifecycleState: "available",
    diagnostics: [],
    pluginRoot: "/plugins/vitest",
    discoveryRoot: "/plugins",
    manifestPath: "/plugins/vitest/proofrail.plugin.yaml",
    ...overrides,
  };
}

function record(
  overrides: Partial<RegisteredPluginDescriptor> = {},
  stored: Partial<StoredPluginRecord> = {},
): StoredPluginRecord {
  return {
    descriptor: descriptor(overrides),
    compatible: stored.compatible ?? true,
    integrityValid: stored.integrityValid ?? true,
  };
}

describe("RegistryStore internal seam", () => {
  it("coexists multiple versions under exact identity keys, first record wins", () => {
    const store = new RegistryStore();
    expect(store.add(record({ version: "1.0.0" }))).toBe(true);
    expect(store.add(record({ version: "2.0.0" }))).toBe(true);
    expect(store.add(record({ version: "1.0.0", name: "Replacement attempt" }))).toBe(false);
    const stored = store.list();
    expect(stored).toHaveLength(2);
    expect(stored.map((entry) => entry.descriptor.version)).toEqual(["1.0.0", "2.0.0"]);
    expect(stored[0]?.descriptor.name).toBe("Vitest");
  });

  it("clones records on insertion so caller mutation cannot reach stored state", () => {
    const store = new RegistryStore();
    const original = record();
    store.add(original);
    (original.descriptor as { lifecycleState: string }).lifecycleState = "rejected";
    (original.descriptor as { manifestDigest: string }).manifestDigest = "0".repeat(64);
    original.integrityValid = false;
    const stored = store.list()[0]!;
    expect(stored.descriptor.lifecycleState).toBe("available");
    expect(stored.descriptor.manifestDigest).toBe(DIGEST);
    expect(stored.integrityValid).toBe(true);
  });

  it("returns clones so mutating listed records cannot reach stored state", () => {
    const store = new RegistryStore();
    store.add(record());
    const listed = store.list()[0]!;
    (listed.descriptor as { lifecycleState: string }).lifecycleState = "rejected";
    (listed.descriptor as { manifestDigest: string }).manifestDigest = "0".repeat(64);
    listed.integrityValid = false;
    const again = store.list()[0]!;
    expect(again.descriptor.lifecycleState).toBe("available");
    expect(again.descriptor.manifestDigest).toBe(DIGEST);
    expect(again.integrityValid).toBe(true);
  });

  it("re-derives lifecycle on policy application with disabled precedence over pending", () => {
    const store = new RegistryStore();
    store.add(record());
    store.applyPolicySnapshot({ approvals: [], disabledPlugins: [] });
    expect(store.list()[0]?.descriptor.lifecycleState).toBe("awaiting-approval");
    expect(store.list()[0]?.descriptor.approval).toEqual({ state: "pending" });

    store.applyPolicySnapshot({
      approvals: [],
      disabledPlugins: [{ pluginId: "org.example.vitest", pluginVersion: "1.2.3" }],
    });
    expect(store.list()[0]?.descriptor.lifecycleState).toBe("disabled");
  });

  it("never revives terminally integrity-rejected records via policy or replacement", () => {
    const store = new RegistryStore();
    store.add(record({ lifecycleState: "rejected" }, { integrityValid: false }));
    store.applyPolicySnapshot({
      approvals: [
        {
          pluginId: "org.example.vitest",
          pluginVersion: "1.2.3",
          manifestDigest: DIGEST,
          authority: { kind: "organization", id: "acme" },
        },
      ],
      disabledPlugins: [],
    });
    expect(store.list()[0]?.descriptor.lifecycleState).toBe("rejected");
    expect(store.add(record({ lifecycleState: "available" }))).toBe(false);
    expect(store.list()[0]?.descriptor.lifecycleState).toBe("rejected");
  });

  it("keeps official records not-required across policy applications", () => {
    const store = new RegistryStore();
    store.add(
      record({
        origin: "official",
        approval: { state: "not-required", provenance: "official-bundled-root" },
      }),
    );
    store.applyPolicySnapshot({ approvals: [], disabledPlugins: [] });
    const stored = store.list()[0]!;
    expect(stored.descriptor.approval).toEqual({
      state: "not-required",
      provenance: "official-bundled-root",
    });
    expect(stored.descriptor.lifecycleState).toBe("available");
  });

  it("does not alias snapshot authority objects into descriptors", () => {
    const store = new RegistryStore();
    store.add(record({ approval: { state: "pending" } }));
    const policy = {
      approvals: [
        {
          pluginId: "org.example.vitest",
          pluginVersion: "1.2.3",
          manifestDigest: DIGEST,
          authority: { kind: "organization" as const, id: "acme" },
        },
      ],
      disabledPlugins: [],
    };
    store.applyPolicySnapshot(policy);
    policy.approvals[0]!.authority.id = "attacker";
    const stored = store.list()[0]!;
    expect(stored.descriptor.lifecycleState).toBe("available");
    if (stored.descriptor.approval.state === "approved") {
      expect(stored.descriptor.approval.authority.id).toBe("acme");
    } else {
      throw new Error("expected approved descriptor");
    }
  });
});
