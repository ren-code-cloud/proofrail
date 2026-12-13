import { createHash } from "node:crypto";
import { access, mkdir, mkdtemp, open, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  loadPluginManifest,
  parseManifestBytes,
  readBoundedBytes,
  readManifestFile,
} from "./manifest-loader.js";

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

async function writeManifest(
  dir: string,
  text: string,
  fileName = "proofrail.plugin.yaml",
): Promise<string> {
  const path = join(dir, fileName);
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

  it("rejects oversized manifests before parsing", async () => {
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

  it("reads at most limit + 1 bytes from a handle even when the file exceeds the limit", async () => {
    const dir = await tempDir();
    const path = join(dir, "big.yaml");
    const pattern = Buffer.alloc(70_000);
    for (let i = 0; i < pattern.length; i += 1) {
      pattern[i] = i % 251;
    }
    await writeFile(path, pattern);
    const handle = await open(path, "r");
    try {
      const result = await readBoundedBytes(handle, 65_536);
      expect(result.exceeded).toBe(true);
      const next = Buffer.alloc(1);
      const { bytesRead } = await handle.read(next, 0, 1, null);
      expect(bytesRead).toBe(1);
      expect(next[0]).toBe(65_537 % 251);
    } finally {
      await handle.close();
    }
  });

  it("recomputes the digest instead of trusting a caller-supplied digest", () => {
    const bytes = new TextEncoder().encode(manifestYaml());
    const expected = createHash("sha256").update(bytes).digest("hex");
    const forged = parseManifestBytes({ bytes, digest: "0".repeat(64) });
    expect(forged.success).toBe(true);
    if (forged.success) {
      expect(forged.digest).toBe(expected);
    }
  });

  it("returns bytes disconnected from the caller's array with a matching digest", () => {
    const bytes = new TextEncoder().encode(manifestYaml());
    const digest = createHash("sha256").update(bytes).digest("hex");
    const parsed = parseManifestBytes({ bytes, digest });
    expect(parsed.success).toBe(true);
    const nameIndex = manifestYaml().indexOf("Vitest");
    bytes[nameIndex] = 88;
    if (parsed.success) {
      expect(new TextDecoder().decode(parsed.bytes)).toContain("Vitest");
      expect(createHash("sha256").update(parsed.bytes).digest("hex")).toBe(parsed.digest);
      expect(parsed.digest).toBe(digest);
    }
    const mutated = parseManifestBytes({ bytes, digest });
    expect(mutated.success).toBe(true);
    if (mutated.success) {
      expect(mutated.digest).toBe(createHash("sha256").update(bytes).digest("hex"));
      expect(mutated.digest).not.toBe(digest);
    }
  });

  it("applies identical security checks under canonical and legacy filenames", async () => {
    for (const fileName of ["veritheon.plugin.yaml", "proofrail.plugin.yaml"] as const) {
      const oversizedDir = await tempDir();
      const oversizedPath = await writeManifest(oversizedDir, "x".repeat(70_000), fileName);
      const oversized = await readManifestFile(oversizedPath);
      expect(oversized.success, fileName).toBe(false);
      if (!oversized.success) {
        expect(oversized.diagnostics[0]?.code, fileName).toBe("manifest-size-exceeded");
      }

      const utf8Dir = await tempDir();
      const utf8Path = join(utf8Dir, fileName);
      const corrupted = Buffer.from(manifestYaml(), "utf8");
      corrupted[manifestYaml().indexOf("Vitest")] = 0xff;
      await writeFile(utf8Path, corrupted);
      const utf8 = await loadPluginManifest(utf8Path);
      expect(utf8.success, fileName).toBe(false);
      if (!utf8.success) {
        expect(utf8.diagnostics[0]?.code, fileName).toBe("invalid-encoding");
      }

      const schemaDir = await tempDir();
      const schemaPath = await writeManifest(
        schemaDir,
        manifestYaml({ contractVersion: ">=1.0.0" }),
        fileName,
      );
      expect((await loadPluginManifest(schemaPath)).success, fileName).toBe(false);

      const digestDir = await tempDir();
      const text = manifestYaml();
      const digestPath = await writeManifest(digestDir, text, fileName);
      const loaded = await loadPluginManifest(digestPath);
      expect(loaded.success, fileName).toBe(true);
      if (loaded.success) {
        expect(loaded.digest, fileName).toBe(createHash("sha256").update(text).digest("hex"));
      }
    }
  });

  it("rejects invalid and truncated UTF-8 with a structured diagnostic", () => {
    const valid = new TextEncoder().encode(manifestYaml());
    const nameIndex = manifestYaml().indexOf("Vitest");

    const invalidByte = new Uint8Array(valid);
    invalidByte[nameIndex] = 0xff;
    const invalidResult = parseManifestBytes({ bytes: invalidByte, digest: "0".repeat(64) });
    expect(invalidResult.success).toBe(false);
    if (!invalidResult.success) {
      expect(invalidResult.diagnostics).toEqual([
        { code: "invalid-encoding", path: "", message: "Manifest is not valid UTF-8" },
      ]);
    }

    const truncated = new Uint8Array(valid.length + 1);
    truncated.set(valid, 0);
    truncated.set([0xc3, 0x28], nameIndex);
    truncated[truncated.length - 1] = valid[valid.length - 1]!;
    const truncatedResult = parseManifestBytes({
      bytes: truncated,
      digest: "0".repeat(64),
    });
    expect(truncatedResult.success).toBe(false);
    if (!truncatedResult.success) {
      expect(truncatedResult.diagnostics[0]?.code).toBe("invalid-encoding");
    }

    const truncatedEof = new Uint8Array(valid.length + 2);
    truncatedEof.set(valid, 0);
    truncatedEof.set([0xe2, 0x82], valid.length);
    const eofResult = parseManifestBytes({ bytes: truncatedEof, digest: "0".repeat(64) });
    expect(eofResult.success).toBe(false);
    if (!eofResult.success) {
      expect(eofResult.diagnostics[0]?.code).toBe("invalid-encoding");
    }
  });
});
