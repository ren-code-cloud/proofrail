import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { PluginRegistry } from "./registry.js";
import type { ApprovalPolicySnapshot, DiscoveryRoot } from "./types.js";

const tempDirs: string[] = [];

async function tempRoot(name: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "proofrail-discovery-"));
  tempDirs.push(dir);
  const root = join(dir, name);
  await mkdir(root, { recursive: true });
  return root;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

function manifestText(id: string, version = "1.0.0", extra = ""): string {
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
    "providesChecks:",
    "  - unit-tests",
    extra,
    "",
  ].join("\n");
}

const CANONICAL_MANIFEST_FILE_NAME = "veritheon.plugin.yaml";
const LEGACY_MANIFEST_FILE_NAME = "proofrail.plugin.yaml";

interface WrittenPlugin {
  readonly dir: string;
  readonly manifestPath: string;
  readonly digest: string;
}

async function writePlugin(
  root: string,
  dirName: string,
  id: string,
  options: {
    readonly version?: string;
    readonly manifest?: string;
    readonly manifestFileName?: string;
    readonly withEntrypoint?: boolean;
    readonly withConfigSchema?: boolean;
  } = {},
): Promise<WrittenPlugin> {
  const dir = join(root, dirName);
  await mkdir(join(dir, "dist"), { recursive: true });
  if (options.withEntrypoint !== false) {
    await writeFile(
      join(dir, "dist", "index.js"),
      "// sentinel entrypoint (never executed)\n",
      "utf8",
    );
  }
  if (options.withConfigSchema === true) {
    await mkdir(join(dir, "schemas"), { recursive: true });
    await writeFile(join(dir, "schemas", "config.schema.json"), "{}\n", "utf8");
  }
  const text = options.manifest ?? manifestText(id, options.version);
  const manifestPath = join(dir, options.manifestFileName ?? LEGACY_MANIFEST_FILE_NAME);
  await writeFile(manifestPath, text, "utf8");
  return { dir, manifestPath, digest: createHash("sha256").update(text).digest("hex") };
}

function registryWith(policy: ApprovalPolicySnapshot, fanOut?: number): PluginRegistry {
  return new PluginRegistry({
    coreVersion: "0.2.0",
    contractVersion: "1.0.0",
    hostOperatingSystem: "linux",
    policy,
    ...(fanOut !== undefined ? { discoveryFanOutLimit: fanOut } : {}),
  });
}

function approvalFor(plugin: WrittenPlugin, id: string, version = "1.0.0") {
  return {
    pluginId: id,
    pluginVersion: version,
    manifestDigest: plugin.digest,
    authority: { kind: "user" as const, id: "alice" },
  };
}

describe("plugin discovery and registration", () => {
  it("discovers, registers, and resolves an official bundled plugin", async () => {
    const root = await tempRoot("official");
    await writePlugin(root, "vitest", "org.example.vitest");
    const registry = registryWith({ approvals: [], disabledPlugins: [] });

    const result = await registry.discoverFromRoots([{ kind: "official-bundled", path: root }]);
    expect(result.outcomes).toHaveLength(1);
    expect(result.outcomes[0]?.status).toBe("registered");
    const descriptor = registry.list()[0]!;
    expect(descriptor.origin).toBe("official");
    expect(descriptor.approval).toEqual({
      state: "not-required",
      provenance: "official-bundled-root",
    });
    expect(descriptor.lifecycleState).toBe("available");

    const resolved = await registry.resolveExact("org.example.vitest", "1.0.0");
    expect("id" in resolved && resolved.id).toBe("org.example.vitest");
    expect(registry.get("org.example.vitest", "1.0.0").status).toBe("found");
    expect(registry.get("org.example.vitest", "9.9.9").status).toBe("not-found");
  });

  it("keeps unapproved third-party plugins awaiting approval, then approves via update", async () => {
    const root = await tempRoot("third");
    const plugin = await writePlugin(root, "vitest", "org.example.vitest");
    const registry = registryWith({ approvals: [], disabledPlugins: [] });

    const result = await registry.discoverFromRoots([{ kind: "third-party", path: root }]);
    expect(result.outcomes[0]?.status).toBe("registered");
    expect(registry.list()[0]?.lifecycleState).toBe("awaiting-approval");
    const early = await registry.resolveExact("org.example.vitest", "1.0.0");
    expect("diagnostics" in early).toBe(true);

    const update = registry.updatePolicySnapshot({
      approvals: [approvalFor(plugin, "org.example.vitest")],
      disabledPlugins: [],
    });
    expect(update.success).toBe(true);
    expect(registry.list()[0]?.lifecycleState).toBe("available");
    const resolved = await registry.resolveExact("org.example.vitest", "1.0.0");
    expect("id" in resolved).toBe(true);
  });

  it("requires digest-exact approval matching", async () => {
    const root = await tempRoot("third");
    const plugin = await writePlugin(root, "vitest", "org.example.vitest");
    const wrongDigestApproval = {
      pluginId: "org.example.vitest",
      pluginVersion: "1.0.0",
      manifestDigest: "0".repeat(64),
      authority: { kind: "user" as const, id: "alice" },
    };
    void plugin;
    const registry = registryWith({ approvals: [wrongDigestApproval], disabledPlugins: [] });
    await registry.discoverFromRoots([{ kind: "third-party", path: root }]);
    expect(registry.list()[0]?.lifecycleState).toBe("awaiting-approval");
  });

  it("orders candidates deterministically and handles duplicates across roots", async () => {
    const rootA = await tempRoot("root-a");
    const rootB = await tempRoot("root-b");
    await writePlugin(rootA, "zeta", "org.example.zeta");
    await writePlugin(rootA, "alpha", "org.example.alpha");
    await writePlugin(rootB, "alpha-copy", "org.example.alpha");
    const registry = registryWith({ approvals: [], disabledPlugins: [] });

    const result = await registry.discoverFromRoots([
      { kind: "official-bundled", path: rootA },
      { kind: "official-bundled", path: rootB },
    ]);
    const registeredIds = result.outcomes
      .filter((outcome) => outcome.status === "registered")
      .map((outcome) => (outcome.status === "registered" ? outcome.descriptor.id : ""));
    expect(registeredIds).toEqual(["org.example.alpha", "org.example.zeta"]);
    expect(
      result.diagnostics.some((diagnostic) => diagnostic.code === "duplicate-plugin-version"),
    ).toBe(true);
    expect(registry.list()).toHaveLength(2);
  });

  it("registers multiple versions of one plugin and resolves by check", async () => {
    const root = await tempRoot("multi");
    await writePlugin(root, "v1", "org.example.vitest", { version: "1.0.0" });
    await writePlugin(root, "v2", "org.example.vitest", { version: "2.0.0" });
    const registry = registryWith({ approvals: [], disabledPlugins: [] });
    await registry.discoverFromRoots([{ kind: "official-bundled", path: root }]);
    expect(registry.list().map((d) => d.version)).toEqual(["1.0.0", "2.0.0"]);
    const byCheck = await registry.resolveByCheck("unit-tests");
    expect(byCheck.map((d) => d.version)).toEqual(["1.0.0", "2.0.0"]);
    expect(await registry.resolveByCheck("no-such-check")).toEqual([]);
    expect(await registry.resolveByCheck("Invalid Check!")).toEqual([]);
  });

  it("classifies incompatible and disabled plugins with precedence", async () => {
    const root = await tempRoot("mixed");
    await writePlugin(root, "incompat", "org.example.incompat", {
      manifest: manifestText("org.example.incompat").replace(
        "contractVersion: ^1.0.0",
        "contractVersion: ^2.0.0",
      ),
    });
    await writePlugin(root, "pending", "org.example.pending");
    const registry = registryWith({
      approvals: [],
      disabledPlugins: [
        { pluginId: "org.example.incompat", pluginVersion: "1.0.0" },
        { pluginId: "org.example.pending", pluginVersion: "1.0.0" },
      ],
    });
    await registry.discoverFromRoots([{ kind: "third-party", path: root }]);
    const byId = new Map(registry.list().map((d) => [d.id, d.lifecycleState]));
    expect(byId.get("org.example.incompat")).toBe("incompatible");
    expect(byId.get("org.example.pending")).toBe("disabled");
  });

  it("skips hidden directories, reports non-directory entries, and continues past invalid candidates", async () => {
    const root = await tempRoot("edges");
    await writePlugin(root, ".hidden", "org.example.hidden");
    await writeFile(join(root, "README.txt"), "not a plugin\n", "utf8");
    await writePlugin(root, "broken", "org.example.broken", {
      manifest: "manifestVersion: 1\nid: broken\n",
    });
    await writePlugin(root, "good", "org.example.good");
    await mkdir(join(root, "no-manifest-here"));
    const registry = registryWith({ approvals: [], disabledPlugins: [] });

    const result = await registry.discoverFromRoots([{ kind: "official-bundled", path: root }]);
    const codes = result.diagnostics.map((d) => d.code);
    expect(codes).toContain("hidden-directory-skipped");
    expect(codes).toContain("non-directory-entry");
    expect(codes).toContain("missing-manifest");
    expect(registry.list().map((d) => d.id)).toEqual(["org.example.good"]);
  });

  it("reports missing roots and respects the fan-out limit per root", async () => {
    const root = await tempRoot("bounded");
    await writePlugin(root, "a-one", "org.example.one");
    await writePlugin(root, "b-two", "org.example.two");
    await writePlugin(root, "c-three", "org.example.three");
    const registry = registryWith({ approvals: [], disabledPlugins: [] }, 2);

    const result = await registry.discoverFromRoots([
      { kind: "official-bundled", path: join(root, "does-not-exist") },
      { kind: "official-bundled", path: root },
    ]);
    const codes = result.diagnostics.map((d) => d.code);
    expect(codes).toContain("discovery-root-unreadable");
    expect(codes).toContain("discovery-limit-exceeded");
    expect(registry.list().map((d) => d.id)).toEqual(["org.example.one", "org.example.two"]);
  });

  it("is idempotent on repeated discovery (state unchanged, duplicates reported)", async () => {
    const root = await tempRoot("repeat");
    await writePlugin(root, "vitest", "org.example.vitest");
    const registry = registryWith({ approvals: [], disabledPlugins: [] });
    const roots: DiscoveryRoot[] = [{ kind: "official-bundled", path: root }];
    await registry.discoverFromRoots(roots);
    const second = await registry.discoverFromRoots(roots);
    expect(second.outcomes.every((outcome) => outcome.status === "rejected")).toBe(true);
    expect(registry.list()).toHaveLength(1);
  });

  it("rejects candidates with missing entrypoint or configuration schema files", async () => {
    const root = await tempRoot("missing-files");
    await writePlugin(root, "no-entry", "org.example.noentry", { withEntrypoint: false });
    const withConfig = manifestText("org.example.noconfig").replace(
      "providesChecks:",
      "configuration:\n  schemaPath: schemas/config.schema.json\nprovidesChecks:",
    );
    await writePlugin(root, "no-config", "org.example.noconfig", { manifest: withConfig });
    const registry = registryWith({ approvals: [], disabledPlugins: [] });

    const result = await registry.discoverFromRoots([{ kind: "official-bundled", path: root }]);
    const codes = result.diagnostics.map((d) => d.code);
    expect(codes).toContain("entrypoint-missing");
    expect(codes).toContain("configuration-schema-missing");
    expect(registry.list()).toEqual([]);
  });

  it("accepts matching in-memory candidate bytes and rejects mismatched bytes", async () => {
    const root = await tempRoot("memory");
    const plugin = await writePlugin(root, "vitest", "org.example.vitest");
    const registry = registryWith({ approvals: [], disabledPlugins: [] });
    const source = {
      rootKind: "official-bundled" as const,
      discoveryRoot: root,
      pluginRoot: plugin.dir,
      manifestPath: plugin.manifestPath,
    };
    const bytes = new Uint8Array(await readFile(plugin.manifestPath));
    const matching = await registry.registerCandidate({ source, manifestBytes: bytes });
    expect(matching.status).toBe("registered");

    const root2 = await tempRoot("memory2");
    const plugin2 = await writePlugin(root2, "vitest", "org.example.vitest");
    const registry2 = registryWith({ approvals: [], disabledPlugins: [] });
    const mismatched = await registry2.registerCandidate({
      source: {
        rootKind: "official-bundled",
        discoveryRoot: root2,
        pluginRoot: plugin2.dir,
        manifestPath: plugin2.manifestPath,
      },
      manifestBytes: new TextEncoder().encode(manifestText("org.example.vitest", "9.9.9")),
    });
    expect(mismatched.status).toBe("rejected");
    expect(registry2.list()).toEqual([]);
  });

  it("rejects symlink candidates escaping the root (where symlinks are creatable)", async (ctx) => {
    const root = await tempRoot("links");
    const outside = await tempRoot("outside");
    await writePlugin(outside, "escaped", "org.example.escaped");
    try {
      await symlink(join(outside, "escaped"), join(root, "escaped-link"), "junction");
    } catch {
      ctx.skip();
      return;
    }
    const registry = registryWith({ approvals: [], disabledPlugins: [] });
    const result = await registry.discoverFromRoots([{ kind: "official-bundled", path: root }]);
    expect(result.diagnostics.map((d) => d.code)).toContain("symlink-escape");
    expect(registry.list()).toEqual([]);
  });

  it("discovers and registers a canonically-named official plugin with its digest", async () => {
    const root = await tempRoot("canonical-official");
    const plugin = await writePlugin(root, "vitest", "org.example.vitest", {
      manifestFileName: CANONICAL_MANIFEST_FILE_NAME,
    });
    const registry = registryWith({ approvals: [], disabledPlugins: [] });

    const result = await registry.discoverFromRoots([{ kind: "official-bundled", path: root }]);
    expect(result.outcomes).toHaveLength(1);
    expect(result.outcomes[0]?.status).toBe("registered");
    const descriptor = registry.list()[0]!;
    expect(descriptor.id).toBe("org.example.vitest");
    expect(descriptor.version).toBe("1.0.0");
    expect(descriptor.manifestDigest).toBe(plugin.digest);
    expect(descriptor.manifestPath).toBe(plugin.manifestPath);
    expect(descriptor.manifestPath.endsWith(CANONICAL_MANIFEST_FILE_NAME)).toBe(true);
    expect(descriptor.approval).toEqual({
      state: "not-required",
      provenance: "official-bundled-root",
    });
    expect(descriptor.lifecycleState).toBe("available");
    const codes = result.diagnostics.map((d) => d.code);
    expect(codes).not.toContain("deprecated-manifest-filename");
    expect(codes).not.toContain("legacy-manifest-ignored");
  });

  it("discovers a legacy-named plugin and reports the deprecated filename", async () => {
    const root = await tempRoot("legacy");
    const plugin = await writePlugin(root, "vitest", "org.example.vitest", {
      manifestFileName: LEGACY_MANIFEST_FILE_NAME,
    });
    const registry = registryWith({ approvals: [], disabledPlugins: [] });

    const result = await registry.discoverFromRoots([{ kind: "official-bundled", path: root }]);
    expect(result.outcomes[0]?.status).toBe("registered");
    const descriptor = registry.list()[0]!;
    expect(descriptor.manifestPath).toBe(plugin.manifestPath);
    expect(descriptor.manifestDigest).toBe(plugin.digest);
    const diagnostic = result.diagnostics.find((d) => d.code === "deprecated-manifest-filename");
    expect(diagnostic?.path).toBe(plugin.manifestPath);
    expect(diagnostic?.message).toContain(LEGACY_MANIFEST_FILE_NAME);
    expect(diagnostic?.message).toContain(CANONICAL_MANIFEST_FILE_NAME);
    expect(result.diagnostics.map((d) => d.code)).not.toContain("legacy-manifest-ignored");
  });

  it("prefers the canonical manifest when both filenames exist and reports the legacy file as ignored", async () => {
    const root = await tempRoot("both");
    const canonical = await writePlugin(root, "vitest", "org.example.canonical", {
      manifestFileName: CANONICAL_MANIFEST_FILE_NAME,
    });
    const legacy = await writePlugin(root, "vitest", "org.example.legacy", {
      version: "2.0.0",
      manifestFileName: LEGACY_MANIFEST_FILE_NAME,
    });
    const registry = registryWith({ approvals: [], disabledPlugins: [] });

    const result = await registry.discoverFromRoots([{ kind: "official-bundled", path: root }]);
    expect(result.outcomes).toHaveLength(1);
    expect(registry.list().map((d) => d.id)).toEqual(["org.example.canonical"]);
    expect(registry.list()[0]?.manifestDigest).toBe(canonical.digest);
    expect(registry.list()[0]?.manifestPath).toBe(canonical.manifestPath);
    expect(registry.get("org.example.legacy", "2.0.0").status).toBe("not-found");
    const diagnostic = result.diagnostics.find((d) => d.code === "legacy-manifest-ignored");
    expect(diagnostic?.path).toBe(legacy.manifestPath);
    expect(diagnostic?.message).toContain(LEGACY_MANIFEST_FILE_NAME);
    expect(diagnostic?.message).toContain(CANONICAL_MANIFEST_FILE_NAME);
    expect(result.diagnostics.map((d) => d.code)).not.toContain("deprecated-manifest-filename");
  });

  it("surfaces an invalid canonical manifest error without falling back to a valid legacy manifest", async () => {
    const root = await tempRoot("invalid-canonical");
    await writePlugin(root, "vitest", "org.example.canonical", {
      manifestFileName: CANONICAL_MANIFEST_FILE_NAME,
      manifest: manifestText("org.example.canonical").replace(
        "manifestVersion: 1",
        "manifestVersion: 2",
      ),
    });
    const legacy = await writePlugin(root, "vitest", "org.example.legacy", {
      manifestFileName: LEGACY_MANIFEST_FILE_NAME,
    });
    const registry = registryWith({ approvals: [], disabledPlugins: [] });

    const result = await registry.discoverFromRoots([{ kind: "official-bundled", path: root }]);
    expect(result.outcomes).toHaveLength(1);
    expect(result.outcomes[0]?.status).toBe("rejected");
    expect(registry.list()).toEqual([]);
    expect(registry.get("org.example.legacy", "1.0.0").status).toBe("not-found");
    const outcome = result.outcomes[0]!;
    expect(outcome.status).toBe("rejected");
    if (outcome.status === "rejected") {
      expect(outcome.diagnostics.map((d) => d.path)).toContain("manifestVersion");
    }
    const ignored = result.diagnostics.find((d) => d.code === "legacy-manifest-ignored");
    expect(ignored?.path).toBe(legacy.manifestPath);
  });

  it("reports missing-manifest naming both probed filenames when neither manifest exists", async () => {
    const root = await tempRoot("neither");
    const emptyDir = join(root, "empty-plugin");
    await mkdir(emptyDir);
    const registry = registryWith({ approvals: [], disabledPlugins: [] });

    const result = await registry.discoverFromRoots([{ kind: "official-bundled", path: root }]);
    expect(result.outcomes).toEqual([]);
    expect(registry.list()).toEqual([]);
    const diagnostic = result.diagnostics.find((d) => d.code === "missing-manifest");
    expect(diagnostic?.path).toBe(join(emptyDir, CANONICAL_MANIFEST_FILE_NAME));
    expect(diagnostic?.message).toContain(CANONICAL_MANIFEST_FILE_NAME);
    expect(diagnostic?.message).toContain(LEGACY_MANIFEST_FILE_NAME);
  });

  it("still requires approval for a canonically-named third-party plugin", async () => {
    const root = await tempRoot("canonical-third");
    await writePlugin(root, "vitest", "org.example.vitest", {
      manifestFileName: CANONICAL_MANIFEST_FILE_NAME,
    });
    const registry = registryWith({ approvals: [], disabledPlugins: [] });

    await registry.discoverFromRoots([{ kind: "third-party", path: root }]);
    expect(registry.list()[0]?.lifecycleState).toBe("awaiting-approval");
    expect(registry.list()[0]?.approval).toEqual({ state: "pending" });
    const resolved = await registry.resolveExact("org.example.vitest", "1.0.0");
    expect("diagnostics" in resolved).toBe(true);
  });

  it("applies identical manifest security checks under canonical and legacy filenames", async () => {
    for (const manifestFileName of [
      CANONICAL_MANIFEST_FILE_NAME,
      LEGACY_MANIFEST_FILE_NAME,
    ] as const) {
      const label = manifestFileName === CANONICAL_MANIFEST_FILE_NAME ? "canonical" : "legacy";

      const oversizedRoot = await tempRoot(`security-oversized-${label}`);
      await writePlugin(oversizedRoot, "big", "org.example.big", {
        manifestFileName,
        manifest: "x".repeat(70_000),
      });
      const oversizedRegistry = registryWith({ approvals: [], disabledPlugins: [] });
      const oversized = await oversizedRegistry.discoverFromRoots([
        { kind: "official-bundled", path: oversizedRoot },
      ]);
      expect(oversized.outcomes[0]?.status, label).toBe("rejected");
      expect(oversizedRegistry.list(), label).toEqual([]);
      expect(
        oversized.diagnostics.map((d) => d.code),
        label,
      ).toContain("manifest-size-exceeded");

      const utf8Root = await tempRoot(`security-utf8-${label}`);
      const utf8Plugin = await writePlugin(utf8Root, "bytes", "org.example.bytes", {
        manifestFileName,
      });
      const corrupted = Buffer.from(manifestText("org.example.bytes"), "utf8");
      corrupted[10] = 0xff;
      await writeFile(utf8Plugin.manifestPath, corrupted);
      const utf8Registry = registryWith({ approvals: [], disabledPlugins: [] });
      const utf8 = await utf8Registry.discoverFromRoots([
        { kind: "official-bundled", path: utf8Root },
      ]);
      expect(utf8.outcomes[0]?.status, label).toBe("rejected");
      expect(utf8Registry.list(), label).toEqual([]);
      expect(
        utf8.diagnostics.map((d) => d.code),
        label,
      ).toContain("invalid-encoding");

      const schemaRoot = await tempRoot(`security-schema-${label}`);
      await writePlugin(schemaRoot, "bad", "org.example.bad", {
        manifestFileName,
        manifest: manifestText("org.example.bad").replace("id: org.example.bad", "id: broken"),
      });
      const schemaRegistry = registryWith({ approvals: [], disabledPlugins: [] });
      const schema = await schemaRegistry.discoverFromRoots([
        { kind: "official-bundled", path: schemaRoot },
      ]);
      expect(schema.outcomes[0]?.status, label).toBe("rejected");
      expect(schemaRegistry.list(), label).toEqual([]);
      const schemaOutcome = schema.outcomes[0]!;
      expect(schemaOutcome.status).toBe("rejected");
      if (schemaOutcome.status === "rejected") {
        expect(
          schemaOutcome.diagnostics.map((d) => d.path),
          label,
        ).toContain("id");
      }
    }
  });

  it("rejects symlink candidates escaping the root when carrying a canonical manifest (where symlinks are creatable)", async (ctx) => {
    const root = await tempRoot("canonical-links");
    const outside = await tempRoot("canonical-outside");
    await writePlugin(outside, "escaped", "org.example.escaped", {
      manifestFileName: CANONICAL_MANIFEST_FILE_NAME,
    });
    try {
      await symlink(join(outside, "escaped"), join(root, "escaped-link"), "junction");
    } catch {
      ctx.skip();
      return;
    }
    const registry = registryWith({ approvals: [], disabledPlugins: [] });
    const result = await registry.discoverFromRoots([{ kind: "official-bundled", path: root }]);
    expect(result.diagnostics.map((d) => d.code)).toContain("symlink-escape");
    expect(registry.list()).toEqual([]);
  });

  it("does not fall back to a valid legacy manifest when the canonical path is a symlink to a directory (where symlinks are creatable)", async (ctx) => {
    const root = await tempRoot("canonical-symlink-target");
    const outsideDir = await tempRoot("outside-directory");
    const legacy = await writePlugin(root, "vitest", "org.example.legacy", {
      manifestFileName: LEGACY_MANIFEST_FILE_NAME,
    });
    try {
      await symlink(outsideDir, join(legacy.dir, CANONICAL_MANIFEST_FILE_NAME), "junction");
    } catch {
      ctx.skip();
      return;
    }
    const registry = registryWith({ approvals: [], disabledPlugins: [] });
    const result = await registry.discoverFromRoots([{ kind: "official-bundled", path: root }]);
    expect(result.outcomes).toHaveLength(1);
    expect(result.outcomes[0]?.status).toBe("rejected");
    expect(registry.list()).toEqual([]);
    expect(registry.get("org.example.legacy", "1.0.0").status).toBe("not-found");
    expect(result.diagnostics.map((d) => d.code)).toContain("invalid-manifest-file-type");
    expect(result.diagnostics.map((d) => d.code)).toContain("legacy-manifest-ignored");
  });

  // Non-ENOENT lstat probe failures (for example EACCES or ELOOP from a parent
  // component) are not reliably constructible in a portable test here. The
  // candidate directory has already been verified as a readable directory
  // inside its root before probing, and permission-bit tricks differ between
  // Windows ACLs and POSIX modes and would also break enumeration. The
  // terminal-error branch therefore shares code with the dangling-symlink
  // cases below instead of gaining a flaky permission-based test.

  it("treats a dangling canonical symlink as an existing entry and does not fall back to a valid legacy manifest (where symlinks are creatable)", async (ctx) => {
    const root = await tempRoot("dangling-canonical");
    const legacy = await writePlugin(root, "vitest", "org.example.legacy", {
      manifestFileName: LEGACY_MANIFEST_FILE_NAME,
    });
    try {
      await symlink(
        join(legacy.dir, "missing-canonical-target"),
        join(legacy.dir, CANONICAL_MANIFEST_FILE_NAME),
        "junction",
      );
    } catch {
      ctx.skip();
      return;
    }
    const registry = registryWith({ approvals: [], disabledPlugins: [] });
    const result = await registry.discoverFromRoots([{ kind: "official-bundled", path: root }]);
    expect(result.outcomes).toHaveLength(1);
    expect(result.outcomes[0]?.status).toBe("rejected");
    expect(registry.list()).toEqual([]);
    expect(registry.get("org.example.legacy", "1.0.0").status).toBe("not-found");
    expect(result.diagnostics.map((d) => d.code)).not.toContain("deprecated-manifest-filename");
    expect(result.diagnostics.map((d) => d.code)).toContain("legacy-manifest-ignored");
    expect(result.diagnostics.map((d) => d.code)).toContain("unreadable-file");
    const outcome = result.outcomes[0]!;
    expect(outcome.status).toBe("rejected");
    if (outcome.status === "rejected") {
      expect(outcome.diagnostics.map((d) => d.code)).toContain("unreadable-file");
    }
  });

  it("treats a dangling legacy symlink as an existing entry when no canonical manifest exists (where symlinks are creatable)", async (ctx) => {
    const root = await tempRoot("dangling-legacy");
    const dir = join(root, "vitest");
    await mkdir(join(dir, "dist"), { recursive: true });
    await writeFile(join(dir, "dist", "index.js"), "// sentinel entrypoint\n", "utf8");
    try {
      await symlink(
        join(dir, "missing-legacy-target"),
        join(dir, LEGACY_MANIFEST_FILE_NAME),
        "junction",
      );
    } catch {
      ctx.skip();
      return;
    }
    const registry = registryWith({ approvals: [], disabledPlugins: [] });
    const result = await registry.discoverFromRoots([{ kind: "official-bundled", path: root }]);
    expect(result.outcomes).toHaveLength(1);
    expect(result.outcomes[0]?.status).toBe("rejected");
    expect(registry.list()).toEqual([]);
    expect(result.diagnostics.map((d) => d.code)).not.toContain("missing-manifest");
    expect(result.diagnostics.map((d) => d.code)).toContain("unreadable-file");
  });

  it("reports a dangling legacy symlink as ignored when a valid canonical manifest exists (where symlinks are creatable)", async (ctx) => {
    const root = await tempRoot("dangling-legacy-ignored");
    const canonical = await writePlugin(root, "vitest", "org.example.canonical", {
      manifestFileName: CANONICAL_MANIFEST_FILE_NAME,
    });
    const legacyPath = join(canonical.dir, LEGACY_MANIFEST_FILE_NAME);
    try {
      await symlink(join(canonical.dir, "missing-legacy-target"), legacyPath, "junction");
    } catch {
      ctx.skip();
      return;
    }
    const registry = registryWith({ approvals: [], disabledPlugins: [] });
    const result = await registry.discoverFromRoots([{ kind: "official-bundled", path: root }]);
    expect(result.outcomes[0]?.status).toBe("registered");
    expect(registry.list().map((d) => d.id)).toEqual(["org.example.canonical"]);
    const diagnostic = result.diagnostics.find((d) => d.code === "legacy-manifest-ignored");
    expect(diagnostic?.path).toBe(legacyPath);
    expect(result.diagnostics.map((d) => d.code)).not.toContain("deprecated-manifest-filename");
  });
});
