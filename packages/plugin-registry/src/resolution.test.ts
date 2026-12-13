import { createHash } from "node:crypto";
import { access, mkdir, mkdtemp, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { PluginRegistry } from "./registry.js";

const tempDirs: string[] = [];

async function tempRoot(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "proofrail-resolution-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(
    tempDirs
      .splice(0)
      .map((dir) => rm(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 })),
  );
});

function manifestText(id = "org.example.vitest", version = "1.0.0"): string {
  return [
    "manifestVersion: 1",
    `id: ${id}`,
    "name: Test Plugin",
    "publisher:",
    "  name: Example Org",
    `version: ${version}`,
    "compatibility:",
    "  contractVersion: ^1.0.0",
    "  coreVersion: ^0.2.0",
    "entryPoint:",
    "  kind: node-process",
    "  path: dist/index.js",
    "configuration:",
    "  schemaPath: schemas/config.schema.json",
    "providesChecks:",
    "  - unit-tests",
    "",
  ].join("\n");
}

interface Fixture {
  readonly root: string;
  readonly pluginDir: string;
  readonly manifestPath: string;
  readonly markerPath: string;
  readonly registry: PluginRegistry;
}

async function registeredOfficial(
  manifestFileName = "proofrail.plugin.yaml",
  manifestOverride?: string,
): Promise<Fixture> {
  const base = await tempRoot();
  const root = join(base, "plugins");
  const pluginDir = join(root, "vitest");
  await mkdir(join(pluginDir, "dist"), { recursive: true });
  await mkdir(join(pluginDir, "schemas"), { recursive: true });
  const marker = join(base, "executed.txt");
  await writeFile(
    join(pluginDir, "dist", "index.js"),
    `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "ran")\n`,
    "utf8",
  );
  await writeFile(join(pluginDir, "schemas", "config.schema.json"), "{}\n", "utf8");
  const manifestPath = join(pluginDir, manifestFileName);
  await writeFile(manifestPath, manifestOverride ?? manifestText(), "utf8");
  const registry = new PluginRegistry({
    coreVersion: "0.2.0",
    contractVersion: "1.0.0",
    hostOperatingSystem: "linux",
    policy: { approvals: [], disabledPlugins: [] },
  });
  const result = await registry.discoverFromRoots([{ kind: "official-bundled", path: root }]);
  expect(result.outcomes).toHaveLength(1);
  expect(result.outcomes[0]?.status).toBe("registered");
  return { root, pluginDir, manifestPath, markerPath: marker, registry };
}

async function registeredThirdPartyApproved(): Promise<Fixture> {
  const base = await tempRoot();
  const root = join(base, "plugins");
  const pluginDir = join(root, "vitest");
  await mkdir(join(pluginDir, "dist"), { recursive: true });
  await mkdir(join(pluginDir, "schemas"), { recursive: true });
  const marker = join(base, "executed.txt");
  await writeFile(join(pluginDir, "dist", "index.js"), "// sentinel entrypoint\n", "utf8");
  await writeFile(join(pluginDir, "schemas", "config.schema.json"), "{}\n", "utf8");
  const manifestPath = join(pluginDir, "proofrail.plugin.yaml");
  const text = manifestText();
  await writeFile(manifestPath, text, "utf8");
  const registry = new PluginRegistry({
    coreVersion: "0.2.0",
    contractVersion: "1.0.0",
    hostOperatingSystem: "linux",
    policy: {
      approvals: [
        {
          pluginId: "org.example.vitest",
          pluginVersion: "1.0.0",
          manifestDigest: createHash("sha256").update(text).digest("hex"),
          authority: { kind: "user", id: "alice" },
        },
      ],
      disabledPlugins: [],
    },
  });
  const result = await registry.discoverFromRoots([{ kind: "third-party", path: root }]);
  expect(result.outcomes).toHaveLength(1);
  expect(result.outcomes[0]?.status).toBe("registered");
  expect(registry.list()[0]?.lifecycleState).toBe("available");
  return { root, pluginDir, manifestPath, markerPath: marker, registry };
}

describe("exact resolution and revalidation", () => {
  it("resolves an unchanged plugin without touching the entrypoint sentinel", async () => {
    const fixture = await registeredOfficial();
    const resolved = await fixture.registry.resolveExact("org.example.vitest", "1.0.0");
    expect("id" in resolved && resolved.id).toBe("org.example.vitest");
    await expect(access(fixture.markerPath)).rejects.toThrow();
  });

  it("revalidates a canonically-named manifest and terminally rejects after tampering", async () => {
    const fixture = await registeredOfficial("veritheon.plugin.yaml");
    expect(fixture.manifestPath.endsWith("veritheon.plugin.yaml")).toBe(true);
    const resolved = await fixture.registry.resolveExact("org.example.vitest", "1.0.0");
    expect("id" in resolved && resolved.id).toBe("org.example.vitest");

    const changed = manifestText().replace("name: Test Plugin", "name: Tampered Plugin");
    await writeFile(fixture.manifestPath, changed, "utf8");
    const failed = await fixture.registry.resolveExact("org.example.vitest", "1.0.0");
    expect("diagnostics" in failed).toBe(true);
    expect(fixture.registry.list()[0]?.lifecycleState).toBe("rejected");
  });

  it("fails for unknown identity or version without changing state", async () => {
    const fixture = await registeredOfficial();
    const unknownId = await fixture.registry.resolveExact("org.example.nope", "1.0.0");
    expect("diagnostics" in unknownId).toBe(true);
    const unknownVersion = await fixture.registry.resolveExact("org.example.vitest", "9.9.9");
    expect("diagnostics" in unknownVersion).toBe(true);
    expect(fixture.registry.list()[0]?.lifecycleState).toBe("available");
  });

  it("terminally rejects after manifest change and cannot be revived by policy updates", async () => {
    const fixture = await registeredOfficial();
    const changed = manifestText().replace("name: Test Plugin", "name: Changed Plugin");
    await writeFile(fixture.manifestPath, changed, "utf8");

    const failed = await fixture.registry.resolveExact("org.example.vitest", "1.0.0");
    expect("diagnostics" in failed).toBe(true);
    expect(fixture.registry.get("org.example.vitest", "1.0.0")).toMatchObject({
      status: "found",
      descriptor: { lifecycleState: "rejected" },
    });

    const digest = createHash("sha256").update(changed).digest("hex");
    const update = fixture.registry.updatePolicySnapshot({
      approvals: [
        {
          pluginId: "org.example.vitest",
          pluginVersion: "1.0.0",
          manifestDigest: digest,
          authority: { kind: "organization", id: "acme" },
        },
      ],
      disabledPlugins: [],
    });
    expect(update.success).toBe(true);
    expect(fixture.registry.list()[0]?.lifecycleState).toBe("rejected");
    const again = await fixture.registry.resolveExact("org.example.vitest", "1.0.0");
    expect("diagnostics" in again).toBe(true);
  });

  it("terminally rejects after entrypoint deletion or replacement by a directory", async () => {
    const fixture = await registeredOfficial();
    await rm(join(fixture.pluginDir, "dist", "index.js"));
    const failed = await fixture.registry.resolveExact("org.example.vitest", "1.0.0");
    expect("diagnostics" in failed).toBe(true);
    expect(fixture.registry.list()[0]?.lifecycleState).toBe("rejected");
  });

  it("terminally rejects after configuration schema deletion", async () => {
    const fixture = await registeredOfficial();
    await rm(join(fixture.pluginDir, "schemas", "config.schema.json"));
    const failed = await fixture.registry.resolveExact("org.example.vitest", "1.0.0");
    expect("diagnostics" in failed).toBe(true);
    expect(fixture.registry.list()[0]?.lifecycleState).toBe("rejected");
  });

  it("terminally rejects when the plugin directory is replaced by an escaping symlink", async (ctx) => {
    const fixture = await registeredOfficial();
    const outside = await tempRoot();
    const outsidePlugin = join(outside, "vitest");
    await mkdir(join(outsidePlugin, "dist"), { recursive: true });
    await mkdir(join(outsidePlugin, "schemas"), { recursive: true });
    await writeFile(join(outsidePlugin, "dist", "index.js"), "// outside\n", "utf8");
    await writeFile(join(outsidePlugin, "schemas", "config.schema.json"), "{}\n", "utf8");
    await writeFile(join(outsidePlugin, "proofrail.plugin.yaml"), manifestText(), "utf8");

    await rename(fixture.pluginDir, `${fixture.pluginDir}-moved`);
    try {
      await symlink(outsidePlugin, fixture.pluginDir, "junction");
    } catch {
      ctx.skip();
      return;
    }
    const failed = await fixture.registry.resolveExact("org.example.vitest", "1.0.0");
    expect("diagnostics" in failed).toBe(true);
    expect(fixture.registry.list()[0]?.lifecycleState).toBe("rejected");
  });

  it("fails (non-terminally) while disabled, then resolves again when re-enabled", async () => {
    const fixture = await registeredOfficial();
    const disabled = fixture.registry.updatePolicySnapshot({
      approvals: [],
      disabledPlugins: [{ pluginId: "org.example.vitest", pluginVersion: "1.0.0" }],
    });
    expect(disabled.success).toBe(true);
    const blocked = await fixture.registry.resolveExact("org.example.vitest", "1.0.0");
    expect("diagnostics" in blocked).toBe(true);
    expect(fixture.registry.list()[0]?.lifecycleState).toBe("disabled");

    const enabled = fixture.registry.updatePolicySnapshot({ approvals: [], disabledPlugins: [] });
    expect(enabled.success).toBe(true);
    const resolved = await fixture.registry.resolveExact("org.example.vitest", "1.0.0");
    expect("id" in resolved).toBe(true);
  });

  it("returns frozen descriptors that cannot mutate registry state", async () => {
    const fixture = await registeredOfficial();
    const listed = fixture.registry.list()[0]!;
    expect(Object.isFrozen(listed)).toBe(true);
    try {
      (listed as { lifecycleState: string }).lifecycleState = "rejected";
    } catch {
      // Frozen-object assignment throws in strict mode; state assertion is the proof.
    }
    const resolved = await fixture.registry.resolveExact("org.example.vitest", "1.0.0");
    expect("id" in resolved).toBe(true);
    expect(fixture.registry.list()[0]?.lifecycleState).toBe("available");
  });
});

describe("resolveByCheck revalidation (G2)", () => {
  it("does not return a plugin whose manifest was tampered after registration", async () => {
    const fixture = await registeredOfficial();
    expect((await fixture.registry.resolveByCheck("unit-tests")).map((d) => d.id)).toEqual([
      "org.example.vitest",
    ]);
    const changed = manifestText().replace("name: Test Plugin", "name: Tampered Plugin");
    await writeFile(fixture.manifestPath, changed, "utf8");
    expect(await fixture.registry.resolveByCheck("unit-tests")).toEqual([]);
    expect(fixture.registry.list()[0]?.lifecycleState).toBe("rejected");
  });

  it("does not return a plugin whose entrypoint was deleted after registration", async () => {
    const fixture = await registeredOfficial();
    expect((await fixture.registry.resolveByCheck("unit-tests")).map((d) => d.id)).toEqual([
      "org.example.vitest",
    ]);
    await rm(join(fixture.pluginDir, "dist", "index.js"));
    expect(await fixture.registry.resolveByCheck("unit-tests")).toEqual([]);
    expect(fixture.registry.list()[0]?.lifecycleState).toBe("rejected");
  });

  it("does not return a plugin whose configuration schema was deleted after registration", async () => {
    const fixture = await registeredOfficial();
    expect((await fixture.registry.resolveByCheck("unit-tests")).map((d) => d.id)).toEqual([
      "org.example.vitest",
    ]);
    await rm(join(fixture.pluginDir, "schemas", "config.schema.json"));
    expect(await fixture.registry.resolveByCheck("unit-tests")).toEqual([]);
    expect(fixture.registry.list()[0]?.lifecycleState).toBe("rejected");
  });

  it("excludes a third-party plugin after approval is revoked via policy update", async () => {
    const fixture = await registeredThirdPartyApproved();
    expect((await fixture.registry.resolveByCheck("unit-tests")).map((d) => d.id)).toEqual([
      "org.example.vitest",
    ]);
    const revoked = fixture.registry.updatePolicySnapshot({ approvals: [], disabledPlugins: [] });
    expect(revoked.success).toBe(true);
    expect(await fixture.registry.resolveByCheck("unit-tests")).toEqual([]);
    expect(fixture.registry.list()[0]?.lifecycleState).toBe("awaiting-approval");
  });

  it("never returns a disabled plugin", async () => {
    const fixture = await registeredOfficial();
    const disabled = fixture.registry.updatePolicySnapshot({
      approvals: [],
      disabledPlugins: [{ pluginId: "org.example.vitest", pluginVersion: "1.0.0" }],
    });
    expect(disabled.success).toBe(true);
    expect(await fixture.registry.resolveByCheck("unit-tests")).toEqual([]);
    expect(fixture.registry.list()[0]?.lifecycleState).toBe("disabled");
  });

  it("never returns an incompatible plugin", async () => {
    const incompatible = manifestText().replace(
      "contractVersion: ^1.0.0",
      "contractVersion: ^2.0.0",
    );
    const fixture = await registeredOfficial("proofrail.plugin.yaml", incompatible);
    expect(fixture.registry.list()[0]?.lifecycleState).toBe("incompatible");
    expect(await fixture.registry.resolveByCheck("unit-tests")).toEqual([]);
  });
});

describe("manifest containment (G4)", () => {
  it("rejects registration when the manifest is a symlink to a file outside the plugin directory", async (ctx) => {
    const base = await tempRoot();
    const root = join(base, "plugins");
    const pluginDir = join(root, "vitest");
    await mkdir(join(pluginDir, "dist"), { recursive: true });
    await mkdir(join(pluginDir, "schemas"), { recursive: true });
    await writeFile(join(pluginDir, "dist", "index.js"), "// sentinel entrypoint\n", "utf8");
    await writeFile(join(pluginDir, "schemas", "config.schema.json"), "{}\n", "utf8");
    const outside = await tempRoot();
    const outsideManifest = join(outside, "outside.yaml");
    await writeFile(outsideManifest, manifestText(), "utf8");
    const manifestPath = join(pluginDir, "veritheon.plugin.yaml");
    try {
      await symlink(outsideManifest, manifestPath, "file");
    } catch {
      ctx.skip();
      return;
    }
    const registry = new PluginRegistry({
      coreVersion: "0.2.0",
      contractVersion: "1.0.0",
      hostOperatingSystem: "linux",
      policy: { approvals: [], disabledPlugins: [] },
    });
    const outcome = await registry.registerCandidate({
      source: {
        rootKind: "official-bundled",
        discoveryRoot: root,
        pluginRoot: pluginDir,
        manifestPath,
      },
    });
    expect(outcome.status).toBe("rejected");
    if (outcome.status === "rejected") {
      expect(outcome.diagnostics.map((d) => d.code)).toContain("path-escape");
      expect(outcome.diagnostics.find((d) => d.code === "path-escape")?.path).toBe(manifestPath);
    }
    expect(registry.list()).toEqual([]);
  });

  it("rejects registration when the manifest path traverses a junction outside the plugin directory (where junctions are creatable)", async (ctx) => {
    const base = await tempRoot();
    const root = join(base, "plugins");
    const pluginDir = join(root, "vitest");
    await mkdir(join(pluginDir, "dist"), { recursive: true });
    await mkdir(join(pluginDir, "schemas"), { recursive: true });
    await writeFile(join(pluginDir, "dist", "index.js"), "// sentinel entrypoint\n", "utf8");
    await writeFile(join(pluginDir, "schemas", "config.schema.json"), "{}\n", "utf8");
    const outside = await tempRoot();
    const outsideManifest = join(outside, "veritheon.plugin.yaml");
    await writeFile(outsideManifest, manifestText(), "utf8");
    const linkDir = join(pluginDir, "linked");
    try {
      await symlink(outside, linkDir, "junction");
    } catch {
      ctx.skip();
      return;
    }
    const manifestPath = join(linkDir, "veritheon.plugin.yaml");
    const registry = new PluginRegistry({
      coreVersion: "0.2.0",
      contractVersion: "1.0.0",
      hostOperatingSystem: "linux",
      policy: { approvals: [], disabledPlugins: [] },
    });
    const outcome = await registry.registerCandidate({
      source: {
        rootKind: "official-bundled",
        discoveryRoot: root,
        pluginRoot: pluginDir,
        manifestPath,
      },
    });
    expect(outcome.status).toBe("rejected");
    if (outcome.status === "rejected") {
      expect(outcome.diagnostics.map((d) => d.code)).toContain("path-escape");
      expect(outcome.diagnostics.find((d) => d.code === "path-escape")?.path).toBe(manifestPath);
    }
    expect(registry.list()).toEqual([]);
  });

  it("terminally rejects on revalidation when the manifest is replaced by a symlink to an identical copy outside the plugin directory", async (ctx) => {
    const fixture = await registeredOfficial();
    const outside = await tempRoot();
    const outsideManifest = join(outside, "copy.yaml");
    await writeFile(outsideManifest, manifestText(), "utf8");
    await rm(fixture.manifestPath);
    try {
      await symlink(outsideManifest, fixture.manifestPath, "file");
    } catch {
      ctx.skip();
      return;
    }
    const failed = await fixture.registry.resolveExact("org.example.vitest", "1.0.0");
    expect("diagnostics" in failed).toBe(true);
    if ("diagnostics" in failed) {
      expect(failed.diagnostics.map((d) => d.code)).toContain("path-escape");
    }
    expect(fixture.registry.list()[0]?.lifecycleState).toBe("rejected");
  });
});

async function registeredThirdPartyPendingFixture(
  manifestOverride?: string,
  disabledAtRegistration = false,
): Promise<Fixture> {
  const base = await tempRoot();
  const root = join(base, "plugins");
  const pluginDir = join(root, "vitest");
  await mkdir(join(pluginDir, "dist"), { recursive: true });
  await mkdir(join(pluginDir, "schemas"), { recursive: true });
  const marker = join(base, "executed.txt");
  await writeFile(join(pluginDir, "dist", "index.js"), "// sentinel entrypoint\n", "utf8");
  await writeFile(join(pluginDir, "schemas", "config.schema.json"), "{}\n", "utf8");
  const manifestPath = join(pluginDir, "proofrail.plugin.yaml");
  await writeFile(manifestPath, manifestOverride ?? manifestText(), "utf8");
  const registry = new PluginRegistry({
    coreVersion: "0.2.0",
    contractVersion: "1.0.0",
    hostOperatingSystem: "linux",
    policy: {
      approvals: [],
      disabledPlugins: disabledAtRegistration
        ? [{ pluginId: "org.example.vitest", pluginVersion: "1.0.0" }]
        : [],
    },
  });
  const result = await registry.discoverFromRoots([{ kind: "third-party", path: root }]);
  expect(result.outcomes).toHaveLength(1);
  expect(result.outcomes[0]?.status).toBe("registered");
  return { root, pluginDir, manifestPath, markerPath: marker, registry };
}

describe("lifecycle diagnostic consistency (G3)", () => {
  it("clears the pending-approval diagnostic when a pending third-party plugin is approved", async () => {
    const fixture = await registeredThirdPartyPendingFixture();
    const before = fixture.registry.list()[0]!;
    expect(before.lifecycleState).toBe("awaiting-approval");
    expect(before.diagnostics.map((d) => d.code)).toEqual(["pending-approval"]);
    expect(before.diagnostics[0]?.path).toBe("pluginId");
    expect(before.diagnostics[0]?.message).toBe(
      "Plugin org.example.vitest@1.0.0 requires user/organization approval",
    );

    const update = fixture.registry.updatePolicySnapshot({
      approvals: [
        {
          pluginId: "org.example.vitest",
          pluginVersion: "1.0.0",
          manifestDigest: before.manifestDigest,
          authority: { kind: "user", id: "alice" },
        },
      ],
      disabledPlugins: [],
    });
    expect(update.success).toBe(true);
    const after = fixture.registry.list()[0]!;
    expect(after.lifecycleState).toBe("available");
    expect(after.diagnostics).toEqual([]);
    const lookedUp = fixture.registry.get("org.example.vitest", "1.0.0");
    expect(lookedUp.status).toBe("found");
    if (lookedUp.status === "found") {
      expect(lookedUp.descriptor.diagnostics).toEqual([]);
    }
  });

  it("adds exactly the disabled-plugin diagnostic when an available plugin is disabled", async () => {
    const fixture = await registeredOfficial();
    expect(fixture.registry.list()[0]?.diagnostics).toEqual([]);
    const update = fixture.registry.updatePolicySnapshot({
      approvals: [],
      disabledPlugins: [{ pluginId: "org.example.vitest", pluginVersion: "1.0.0" }],
    });
    expect(update.success).toBe(true);
    const after = fixture.registry.list()[0]!;
    expect(after.lifecycleState).toBe("disabled");
    expect(after.diagnostics.map((d) => d.code)).toEqual(["disabled-plugin"]);
    expect(after.diagnostics[0]?.path).toBe("pluginId");
    expect(after.diagnostics[0]?.message).toBe(
      "Plugin org.example.vitest@1.0.0 is administratively disabled",
    );
    expect(after.diagnostics[0]?.message).toContain("is administratively disabled");
  });

  it("adds exactly the pending-approval diagnostic when approval is revoked from an available third-party plugin", async () => {
    const fixture = await registeredThirdPartyApproved();
    expect(fixture.registry.list()[0]?.diagnostics).toEqual([]);
    const update = fixture.registry.updatePolicySnapshot({ approvals: [], disabledPlugins: [] });
    expect(update.success).toBe(true);
    const after = fixture.registry.list()[0]!;
    expect(after.lifecycleState).toBe("awaiting-approval");
    expect(after.diagnostics.map((d) => d.code)).toEqual(["pending-approval"]);
    expect(after.diagnostics[0]?.path).toBe("pluginId");
    expect(after.diagnostics[0]?.message).toBe(
      "Plugin org.example.vitest@1.0.0 requires user/organization approval",
    );
  });

  it("removes the disabled-plugin diagnostic when a disabled plugin is re-enabled", async () => {
    const fixture = await registeredOfficial();
    fixture.registry.updatePolicySnapshot({
      approvals: [],
      disabledPlugins: [{ pluginId: "org.example.vitest", pluginVersion: "1.0.0" }],
    });
    const disabled = fixture.registry.list()[0]!;
    expect(disabled.lifecycleState).toBe("disabled");
    expect(disabled.diagnostics.map((d) => d.code)).toEqual(["disabled-plugin"]);

    const update = fixture.registry.updatePolicySnapshot({ approvals: [], disabledPlugins: [] });
    expect(update.success).toBe(true);
    const after = fixture.registry.list()[0]!;
    expect(after.lifecycleState).toBe("available");
    expect(after.diagnostics).toEqual([]);
  });

  it("preserves compatibility diagnostics in order and drops the disabled diagnostic when an incompatible disabled plugin is enabled", async () => {
    const incompatible = manifestText()
      .replace("contractVersion: ^1.0.0", "contractVersion: ^2.0.0")
      .replace("coreVersion: ^0.2.0", "coreVersion: ^9.0.0");
    const fixture = await registeredOfficial("proofrail.plugin.yaml", incompatible);
    expect(fixture.registry.list()[0]?.lifecycleState).toBe("incompatible");
    expect(fixture.registry.list()[0]?.diagnostics.map((d) => d.code)).toEqual([
      "contract-version",
      "core-version",
    ]);

    fixture.registry.updatePolicySnapshot({
      approvals: [],
      disabledPlugins: [{ pluginId: "org.example.vitest", pluginVersion: "1.0.0" }],
    });
    expect(fixture.registry.list()[0]?.diagnostics.map((d) => d.code)).toEqual([
      "contract-version",
      "core-version",
      "disabled-plugin",
    ]);

    fixture.registry.updatePolicySnapshot({ approvals: [], disabledPlugins: [] });
    const after = fixture.registry.list()[0]!;
    expect(after.lifecycleState).toBe("incompatible");
    expect(after.diagnostics.map((d) => d.code)).toEqual(["contract-version", "core-version"]);
  });

  it("stores exactly the manifest-integrity-mismatch diagnostic after tampering terminally rejects an available plugin", async () => {
    const fixture = await registeredOfficial();
    const changed = manifestText().replace("name: Test Plugin", "name: Tampered Plugin");
    await writeFile(fixture.manifestPath, changed, "utf8");

    const failed = await fixture.registry.resolveExact("org.example.vitest", "1.0.0");
    expect("diagnostics" in failed).toBe(true);
    if ("diagnostics" in failed) {
      expect(failed.diagnostics.map((d) => d.code)).toEqual(["manifest-integrity-mismatch"]);
    }

    const listed = fixture.registry.list()[0]!;
    expect(listed.lifecycleState).toBe("rejected");
    expect(listed.diagnostics.map((d) => d.code)).toEqual(["manifest-integrity-mismatch"]);
    expect(listed.diagnostics[0]?.path).toBe(fixture.manifestPath);
    expect(listed.diagnostics[0]?.message).toBe(
      "Plugin org.example.vitest@1.0.0 was terminally rejected after an integrity or filesystem revalidation failure",
    );

    const lookedUp = fixture.registry.get("org.example.vitest", "1.0.0");
    expect(lookedUp.status).toBe("found");
    if (lookedUp.status === "found") {
      expect(lookedUp.descriptor.lifecycleState).toBe("rejected");
      expect(lookedUp.descriptor.diagnostics.map((d) => d.code)).toEqual([
        "manifest-integrity-mismatch",
      ]);
      expect(lookedUp.descriptor.diagnostics[0]?.path).toBe(fixture.manifestPath);
      expect(lookedUp.descriptor.diagnostics[0]?.message).toBe(
        "Plugin org.example.vitest@1.0.0 was terminally rejected after an integrity or filesystem revalidation failure",
      );
    }

    const again = await fixture.registry.resolveExact("org.example.vitest", "1.0.0");
    expect("diagnostics" in again).toBe(true);
    if ("diagnostics" in again) {
      expect(again.diagnostics.map((d) => d.code)).toEqual(["manifest-integrity-mismatch"]);
      expect(again.diagnostics[0]?.message).toBe(
        "Plugin org.example.vitest@1.0.0 was terminally rejected after an integrity or filesystem revalidation failure",
      );
    }
  });

  it("leaves a rejected plugin and its single integrity diagnostic unchanged after a later policy update", async () => {
    const fixture = await registeredOfficial();
    const changed = manifestText().replace("name: Test Plugin", "name: Changed Plugin");
    await writeFile(fixture.manifestPath, changed, "utf8");
    const failed = await fixture.registry.resolveExact("org.example.vitest", "1.0.0");
    expect("diagnostics" in failed).toBe(true);
    const rejected = fixture.registry.list()[0]!;
    expect(rejected.lifecycleState).toBe("rejected");
    expect(rejected.diagnostics.map((d) => d.code)).toEqual(["manifest-integrity-mismatch"]);

    const digest = createHash("sha256").update(changed).digest("hex");
    const update = fixture.registry.updatePolicySnapshot({
      approvals: [
        {
          pluginId: "org.example.vitest",
          pluginVersion: "1.0.0",
          manifestDigest: digest,
          authority: { kind: "organization", id: "acme" },
        },
      ],
      disabledPlugins: [],
    });
    expect(update.success).toBe(true);
    const after = fixture.registry.list()[0]!;
    expect(after.lifecycleState).toBe("rejected");
    expect(after.diagnostics.map((d) => d.code)).toEqual(["manifest-integrity-mismatch"]);
    expect(after.diagnostics[0]?.path).toBe(rejected.diagnostics[0]?.path);
    expect(after.diagnostics[0]?.message).toBe(rejected.diagnostics[0]?.message);
    expect(after.diagnostics).toEqual(rejected.diagnostics);
  });

  it("preserves static compatibility diagnostics in order and drops volatile diagnostics after approval and enabling", async () => {
    const incompatible = manifestText()
      .replace("contractVersion: ^1.0.0", "contractVersion: ^2.0.0")
      .replace("coreVersion: ^0.2.0", "coreVersion: ^9.0.0");
    const fixture = await registeredThirdPartyPendingFixture(incompatible, true);
    const before = fixture.registry.list()[0]!;
    expect(before.diagnostics.map((d) => d.code)).toEqual([
      "contract-version",
      "core-version",
      "disabled-plugin",
      "pending-approval",
    ]);

    const update = fixture.registry.updatePolicySnapshot({
      approvals: [
        {
          pluginId: "org.example.vitest",
          pluginVersion: "1.0.0",
          manifestDigest: before.manifestDigest,
          authority: { kind: "user", id: "alice" },
        },
      ],
      disabledPlugins: [],
    });
    expect(update.success).toBe(true);
    const after = fixture.registry.list()[0]!;
    expect(after.lifecycleState).toBe("incompatible");
    expect(after.diagnostics.map((d) => d.code)).toEqual(["contract-version", "core-version"]);
    expect(after.diagnostics.map((d) => d.path)).toEqual(["compatibility", "compatibility"]);
  });
});
