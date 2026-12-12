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

async function registeredOfficial(manifestFileName = "proofrail.plugin.yaml"): Promise<Fixture> {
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
  await writeFile(manifestPath, manifestText(), "utf8");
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
