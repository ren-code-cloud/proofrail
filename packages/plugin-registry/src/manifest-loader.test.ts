import { createHash } from "node:crypto";
import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { loadPluginManifest, readManifestFile } from "./manifest-loader.js";

const tempDirs: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "proofrail-loader-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

function manifestYaml(overrides: Record<string, string> = {}): string {
  const fields: Record<string, string> = {
    id: "org.example.vitest",
    name: "Vitest",
    version: "1.2.3",
    contractVersion: "^1.0.0",
    coreVersion: "^0.2.0",
    entryPath: "dist/index.js",
    ...overrides,
  };
  return [
    "manifestVersion: 1",
    `id: ${fields["id"]}`,
    `name: ${fields["name"]}`,
    "publisher:",
    "  name: Example Org",
    `version: ${fields["version"]}`,
    "compatibility:",
    `  contractVersion: ${fields["contractVersion"]}`,
    `  coreVersion: ${fields["coreVersion"]}`,
    "entryPoint:",
    "  kind: node-process",
    `  path: ${fields["entryPath"]}`,
    "providesChecks:",
    "  - unit-tests",
    "",
  ].join("\n");
}

async function writeManifest(dir: string, text: string): Promise<string> {
  const path = join(dir, "proofrail.plugin.yaml");
  await writeFile(path, text, "utf8");
  return path;
}

describe("manifest loader", () => {
  it("loads a valid manifest and computes the canonical digest over exact bytes", async () => {
    const dir = await tempDir();
    const text = manifestYaml();
    const path = await writeManifest(dir, text);
    const loaded = await loadPluginManifest(path);
    expect(loaded.success).toBe(true);
    if (loaded.success) {
      expect(loaded.manifest.id).toBe("org.example.vitest");
      expect(loaded.digest).toBe(createHash("sha256").update(text).digest("hex"));
      expect(loaded.digest).toMatch(/^[0-9a-f]{64}$/u);
    }
  });

  it("rejects malformed YAML, duplicate keys, and empty input", async () => {
    const dir = await tempDir();
    const malformed = await writeManifest(dir, "manifestVersion: [1,\n");
    const malformedResult = await loadPluginManifest(malformed);
    expect(malformedResult.success).toBe(false);
    if (!malformedResult.success) {
      expect(malformedResult.diagnostics[0]?.code).toBe("invalid-yaml");
    }

    const duplicate = await writeManifest(dir, "manifestVersion: 1\nmanifestVersion: 1\n");
    const duplicateResult = await loadPluginManifest(duplicate);
    expect(duplicateResult.success).toBe(false);

    const empty = await writeManifest(dir, "  \n");
    const emptyResult = await loadPluginManifest(empty);
    expect(emptyResult.success).toBe(false);
    if (!emptyResult.success) {
      expect(emptyResult.diagnostics[0]?.code).toBe("invalid-manifest");
    }
  });

  it("rejects YAML alias floods beyond the limit", async () => {
    const dir = await tempDir();
    const aliases = Array.from({ length: 101 }, () => "*d").join(", ");
    const text = [
      "manifestVersion: 1",
      "id: org.example.vitest",
      "name: Vitest",
      "description: &d text",
      "publisher:",
      "  name: Example Org",
      "version: 1.0.0",
      "compatibility:",
      "  contractVersion: ^1.0.0",
      "  coreVersion: ^0.2.0",
      "entryPoint:",
      "  kind: node-process",
      "  path: dist/index.js",
      `providesChecks: [${aliases}]`,
      "",
    ].join("\n");
    const path = await writeManifest(dir, text);
    const result = await loadPluginManifest(path);
    expect(result.success).toBe(false);
  });

  it("rejects oversized manifests by stat size before parsing", async () => {
    const dir = await tempDir();
    const path = await writeManifest(dir, "x".repeat(70_000));
    const result = await readManifestFile(path);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.diagnostics[0]?.code).toBe("manifest-size-exceeded");
    }
  });

  it("rejects missing files and non-regular manifest paths", async () => {
    const dir = await tempDir();
    expect((await loadPluginManifest(join(dir, "absent.yaml"))).success).toBe(false);
    const subdir = join(dir, "proofrail.plugin.yaml");
    await mkdir(subdir);
    const result = await loadPluginManifest(subdir);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.diagnostics[0]?.code).toBe("invalid-manifest-file-type");
    }
  });

  it("rejects schema violations, unsupported versions, and invalid ranges via the SDK", async () => {
    const dir = await tempDir();
    const badVersion = await writeManifest(dir, manifestYaml({ version: "9007199254740992.0.0" }));
    expect((await loadPluginManifest(badVersion)).success).toBe(false);
    await writeManifest(dir, manifestYaml({ contractVersion: ">=1.0.0" }));
    expect((await loadPluginManifest(join(dir, "proofrail.plugin.yaml"))).success).toBe(false);
    await writeManifest(dir, manifestYaml({ entryPath: "../outside.js" }));
    expect((await loadPluginManifest(join(dir, "proofrail.plugin.yaml"))).success).toBe(false);
    const wrongManifestVersion = manifestYaml().replace("manifestVersion: 1", "manifestVersion: 2");
    await writeManifest(dir, wrongManifestVersion);
    const result = await loadPluginManifest(join(dir, "proofrail.plugin.yaml"));
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.diagnostics.map((d) => d.path)).toContain("manifestVersion");
    }
  });

  it("never reads or executes the entrypoint sentinel", async () => {
    const dir = await tempDir();
    const marker = join(dir, "executed.txt");
    await mkdir(join(dir, "dist"));
    await writeFile(
      join(dir, "dist", "index.js"),
      `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "ran")`,
      "utf8",
    );
    const path = await writeManifest(dir, manifestYaml());
    expect((await loadPluginManifest(path)).success).toBe(true);
    await expect(access(marker)).rejects.toThrow();
  });
});
