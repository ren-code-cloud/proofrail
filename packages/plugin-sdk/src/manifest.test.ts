import { describe, expect, it } from "vitest";

import {
  LEGACY_PLUGIN_MANIFEST_FILE_NAME,
  PLUGIN_MANIFEST_FILE_NAME,
  PLUGIN_MANIFEST_FILE_NAMES,
  PLUGIN_MANIFEST_VERSION,
  validatePluginManifestValue,
  type PluginManifest,
} from "./manifest.js";

function validManifest(): PluginManifest {
  return {
    manifestVersion: 1,
    id: "org.example.vitest",
    name: "Vitest Verification Plugin",
    description: "Runs Vitest verification checks.",
    publisher: { name: "Example Org", url: "https://example.org/plugins" },
    version: "1.2.3",
    compatibility: { contractVersion: "^1.0.0", coreVersion: "^0.2.0" },
    entryPoint: { kind: "node-process", path: "dist/index.js" },
    providesChecks: ["unit-tests"],
    permissions: ["process.spawn", "filesystem.read-project"],
    supportedOperatingSystems: ["windows", "linux"],
    configuration: { schemaPath: "schemas/config.schema.json" },
  };
}

function issuesOf(manifest: unknown): string[] {
  const result = validatePluginManifestValue(manifest);
  expect(result.success).toBe(false);
  if (result.success) {
    throw new Error("expected validation failure");
  }
  return result.issues.map((issue) => `${issue.path}: ${issue.message}`);
}

describe("plugin manifest schema", () => {
  it("exports canonical and legacy manifest filenames in precedence order", () => {
    expect(PLUGIN_MANIFEST_FILE_NAME).toBe("veritheon.plugin.yaml");
    expect(LEGACY_PLUGIN_MANIFEST_FILE_NAME).toBe("proofrail.plugin.yaml");
    expect(PLUGIN_MANIFEST_FILE_NAMES).toEqual(["veritheon.plugin.yaml", "proofrail.plugin.yaml"]);
    expect(PLUGIN_MANIFEST_VERSION).toBe(1);
  });

  it("accepts a complete valid manifest", () => {
    const result = validatePluginManifestValue(validManifest());
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.value).toEqual(validManifest());
    }
  });

  it("accepts a manifest with every optional field omitted", () => {
    const manifest = validManifest();
    delete manifest.description;
    delete manifest.publisher.url;
    delete manifest.permissions;
    delete manifest.supportedOperatingSystems;
    delete manifest.configuration;
    const result = validatePluginManifestValue(manifest);
    expect(result.success).toBe(true);
  });

  it("rejects missing required fields", () => {
    for (const field of [
      "manifestVersion",
      "id",
      "name",
      "publisher",
      "version",
      "compatibility",
      "entryPoint",
      "providesChecks",
    ] as const) {
      const manifest = { ...validManifest() } as Record<string, unknown>;
      delete manifest[field];
      expect(issuesOf(manifest).join(" "), field).toContain(field);
    }
    const noPublisherName = validManifest();
    delete (noPublisherName.publisher as { name?: string }).name;
    expect(issuesOf(noPublisherName).join(" ")).toContain("publisher.name");
    const noEntryKind = validManifest() as unknown as Record<string, Record<string, unknown>>;
    delete noEntryKind["entryPoint"]?.["kind"];
    expect(issuesOf(noEntryKind).join(" ")).toContain("entryPoint.kind");
  });

  it("rejects unknown fields at every level", () => {
    expect(issuesOf({ ...validManifest(), trusted: true }).join(" ")).toContain("trusted");
    expect(issuesOf({ ...validManifest(), official: true }).join(" ")).toContain("official");
    const nested = validManifest();
    (nested.publisher as Record<string, unknown>)["homepage"] = "https://example.org";
    expect(issuesOf(nested).join(" ")).toContain("publisher");
    expect(issuesOf(nested).join(" ")).toContain("homepage");
    const compat = validManifest() as unknown as Record<string, Record<string, unknown>>;
    compat["compatibility"] = { ...(compat["compatibility"] ?? {}), node: ">=20" };
    expect(issuesOf(compat).join(" ")).toContain("compatibility");
  });

  it("requires manifestVersion exactly 1", () => {
    for (const value of [2, 0, "1", 1.5]) {
      expect(issuesOf({ ...validManifest(), manifestVersion: value }).join(" ")).toContain(
        "manifestVersion",
      );
    }
  });

  it("validates plugin IDs against the reverse-domain grammar", () => {
    for (const id of ["a.b", "org.example.vitest", "a1.b-2.c", "x9.y"]) {
      expect(validatePluginManifestValue({ ...validManifest(), id }).success, id).toBe(true);
    }
    for (const id of [
      "Vitest",
      "vitest",
      "org..vitest",
      "org.-example.vitest",
      "org.example-.vitest",
      "org.example.vitest!",
      "-org.example",
      "org.example-",
      "UPPER.example",
      `${"a".repeat(64)}.${"b".repeat(65)}`,
    ]) {
      expect(validatePluginManifestValue({ ...validManifest(), id }).success, id).toBe(false);
    }
  });

  it("validates strict plugin versions and numeric bounds", () => {
    for (const version of ["1.0.0", "0.0.0", "9007199254740991.0.0", "0.0.9007199254740991"]) {
      expect(validatePluginManifestValue({ ...validManifest(), version }).success, version).toBe(
        true,
      );
    }
    for (const version of [
      "v1.0.0",
      "1.0",
      "01.0.0",
      "1.0.0-beta.1",
      "1.0.0+build",
      "9007199254740992.0.0",
      "99999999999999999999.0.0",
    ]) {
      expect(validatePluginManifestValue({ ...validManifest(), version }).success, version).toBe(
        false,
      );
    }
  });

  it("validates compatibility ranges", () => {
    for (const range of ["1.0.0", "^1.0.0", "^0.2.3"]) {
      const manifest = validManifest();
      manifest.compatibility.coreVersion = range;
      expect(validatePluginManifestValue(manifest).success, range).toBe(true);
    }
    for (const range of [
      "~1.0.0",
      ">=1.0.0",
      "1.x",
      "*",
      "^1.0",
      "^1.0.0 || ^2.0.0",
      "9007199254740992.0.0",
    ]) {
      const manifest = validManifest();
      manifest.compatibility.contractVersion = range;
      expect(validatePluginManifestValue(manifest).success, range).toBe(false);
    }
  });

  it("validates text bounds and publisher URL", () => {
    expect(validatePluginManifestValue({ ...validManifest(), name: "   " }).success).toBe(false);
    expect(validatePluginManifestValue({ ...validManifest(), name: "a".repeat(129) }).success).toBe(
      false,
    );
    expect(validatePluginManifestValue({ ...validManifest(), name: "bad\u0000name" }).success).toBe(
      false,
    );
    expect(
      validatePluginManifestValue({ ...validManifest(), description: "x".repeat(1025) }).success,
    ).toBe(false);
    const httpUrl = validManifest();
    httpUrl.publisher.url = "http://example.org";
    expect(validatePluginManifestValue(httpUrl).success).toBe(false);
    const credentialUrl = validManifest();
    credentialUrl.publisher.url = "https://user:pass@example.org";
    expect(validatePluginManifestValue(credentialUrl).success).toBe(false);
  });

  it("rejects DEL and C1 controls in name, description, and publisher name", () => {
    for (const control of ["\u007f", "\u0085", "\u009b"]) {
      expect(
        validatePluginManifestValue({ ...validManifest(), name: `bad${control}name` }).success,
        JSON.stringify(control),
      ).toBe(false);
      expect(
        validatePluginManifestValue({ ...validManifest(), description: `bad${control}text` })
          .success,
        JSON.stringify(control),
      ).toBe(false);
      const publisher = validManifest();
      publisher.publisher.name = `bad${control}name`;
      expect(validatePluginManifestValue(publisher).success, JSON.stringify(control)).toBe(false);
    }
  });

  it("rejects tab and LF in name and publisher name but allows them in description", () => {
    for (const control of ["\u0009", "\u000a"]) {
      expect(
        validatePluginManifestValue({ ...validManifest(), name: `bad${control}name` }).success,
        JSON.stringify(control),
      ).toBe(false);
      const publisher = validManifest();
      publisher.publisher.name = `bad${control}name`;
      expect(validatePluginManifestValue(publisher).success, JSON.stringify(control)).toBe(false);
      expect(
        validatePluginManifestValue({
          ...validManifest(),
          description: `good${control}text`,
        }).success,
        JSON.stringify(control),
      ).toBe(true);
    }
    expect(
      validatePluginManifestValue({ ...validManifest(), description: "good\rtext" }).success,
    ).toBe(true);
  });

  it("accepts ordinary Unicode text in name and description", () => {
    expect(
      validatePluginManifestValue({
        ...validManifest(),
        name: "Café Plugin — テスト",
        description: "Vérifie ünïtellé ✓",
      }).success,
    ).toBe(true);
  });

  it("rejects tab, LF, CR, and C1 controls in publisher URL", () => {
    for (const control of ["\u0009", "\u000a", "\u000d", "\u0085"]) {
      const manifest = validManifest();
      manifest.publisher.url = `https://example.com/a${control}b`;
      expect(validatePluginManifestValue(manifest).success, JSON.stringify(control)).toBe(false);
      expect(issuesOf(manifest).join(" ")).toContain("publisher.url");
    }
  });

  it("enforces entrypoint kind and extensions", () => {
    for (const path of ["dist/index.js", "dist/index.mjs", "bin/run.cjs", "a/b/c.js"]) {
      const manifest = validManifest();
      manifest.entryPoint.path = path;
      expect(validatePluginManifestValue(manifest).success, path).toBe(true);
    }
    for (const path of ["dist/index.ts", "dist/index", "dist/index.JPG", "dist/index.js.map"]) {
      const manifest = validManifest();
      manifest.entryPoint.path = path;
      expect(validatePluginManifestValue(manifest).success, path).toBe(false);
    }
    // Uppercase extension must be rejected (case-sensitive lowercase allowlist).
    const upper = validManifest();
    upper.entryPoint.path = "dist/index.JS";
    expect(validatePluginManifestValue(upper).success).toBe(false);
    const wrongKind = validManifest() as unknown as Record<string, Record<string, unknown>>;
    wrongKind["entryPoint"] = { kind: "script", path: "dist/index.js" };
    expect(issuesOf(wrongKind).join(" ")).toContain("entryPoint.kind");
  });

  it("requires a lowercase .json configuration schema extension", () => {
    for (const schemaPath of ["schemas/config.schema.json", "config.json"]) {
      const manifest = validManifest();
      manifest.configuration = { schemaPath };
      expect(validatePluginManifestValue(manifest).success, schemaPath).toBe(true);
    }
    for (const schemaPath of ["schemas/config.yaml", "schemas/config.JSON", "schemas/config"]) {
      const manifest = validManifest();
      manifest.configuration = { schemaPath };
      expect(validatePluginManifestValue(manifest).success, schemaPath).toBe(false);
    }
  });

  it("enforces check ID grammar, size, and uniqueness", () => {
    for (const check of ["unit-tests", "typecheck", "a", "a1-b2"]) {
      const manifest = validManifest();
      manifest.providesChecks = [check];
      expect(validatePluginManifestValue(manifest).success, check).toBe(true);
    }
    for (const check of [
      "Unit-tests",
      "1unit",
      "-unit",
      "unit-",
      "unit_tests",
      "unit--tests",
      "",
    ]) {
      const manifest = validManifest();
      manifest.providesChecks = [check];
      expect(validatePluginManifestValue(manifest).success, check).toBe(false);
    }
    const duplicate = validManifest();
    duplicate.providesChecks = ["lint", "lint"];
    expect(issuesOf(duplicate).join(" ")).toContain("duplicated");
    const empty = validManifest();
    empty.providesChecks = [];
    expect(validatePluginManifestValue(empty).success).toBe(false);
    const tooMany = validManifest();
    tooMany.providesChecks = Array.from({ length: 33 }, (_, i) => `check-${i}`);
    expect(validatePluginManifestValue(tooMany).success).toBe(false);
  });

  it("enforces permission and operating-system enums and uniqueness", () => {
    const badPermission = validManifest();
    badPermission.permissions = ["shell.execute" as never];
    expect(validatePluginManifestValue(badPermission).success).toBe(false);
    const dupPermission = validManifest();
    dupPermission.permissions = ["process.spawn", "process.spawn"];
    expect(issuesOf(dupPermission).join(" ")).toContain("duplicated");
    const badOs = validManifest();
    badOs.supportedOperatingSystems = ["solaris" as never];
    expect(validatePluginManifestValue(badOs).success).toBe(false);
    const dupOs = validManifest();
    dupOs.supportedOperatingSystems = ["linux", "linux"];
    expect(issuesOf(dupOs).join(" ")).toContain("duplicated");
  });

  it("rejects unsafe entrypoint paths", () => {
    const badPaths = [
      "/abs/index.js",
      "C:/abs/index.js",
      "C:\\abs\\index.js",
      "//server/share/index.js",
      "../index.js",
      "dist/../index.js",
      "./index.js",
      "dist\\index.js",
      "dist//index.js",
      "dist/index.js/",
      "",
      "dist/index?.js",
      "dist/index.js ",
      "dist/index.js.",
      "CON.js",
      "con.txt.js",
      "dist/COM1.js",
      "dist/con/index.js",
      "a\u0000b.js",
      "a\u007fb.js",
      "a\u0085b.js",
      `${"a".repeat(510)}.js`,
    ];
    for (const path of badPaths) {
      const manifest = validManifest();
      manifest.entryPoint.path = path;
      expect(validatePluginManifestValue(manifest).success, JSON.stringify(path)).toBe(false);
    }
  });

  it("accepts Unicode paths without normalization and enforces code-point limits", () => {
    const unicode = validManifest();
    unicode.entryPoint.path = "café/ünïtellé.js";
    expect(validatePluginManifestValue(unicode).success).toBe(true);
    const decomposed = validManifest();
    decomposed.entryPoint.path = "café/index.js";
    expect(validatePluginManifestValue(decomposed).success).toBe(true);
    const atLimit = validManifest();
    atLimit.entryPoint.path = `${"é".repeat(509)}.js`;
    expect(validatePluginManifestValue(atLimit).success).toBe(true);
    const overLimit = validManifest();
    overLimit.entryPoint.path = `${"é".repeat(510)}.js`;
    expect(validatePluginManifestValue(overLimit).success).toBe(false);
  });
});
