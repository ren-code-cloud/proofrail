import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, expectTypeOf, it } from "vitest";

import * as coreApi from "../index.js";
import {
  findProofrailConfigFiles,
  findVeritheonConfigFiles,
} from "../initialization/initializer.js";
import {
  assertValidProofrailConfig,
  assertValidVeritheonConfig,
  loadProofrailConfigFile,
  loadVeritheonConfigFile,
  parseProofrailConfigYaml,
  parseVeritheonConfigYaml,
  serializeProofrailConfig,
  serializeVeritheonConfig,
  type LoadProofrailConfigResult,
  type LoadVeritheonConfigResult,
} from "./parse.js";
import {
  ProofrailConfigError,
  VeritheonConfigError,
  formatConfigValidationIssues,
  proofrailConfigSchema,
  validateProofrailConfigValue,
  validateVeritheonConfigValue,
  veritheonConfigSchema,
  type ProofrailConfig,
  type VeritheonConfig,
} from "./schema.js";

const tempDirs: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "proofrail-config-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

function failureMessages(text: string): string[] {
  const result = parseVeritheonConfigYaml(text);
  expect(result.success).toBe(false);
  if (result.success) {
    throw new Error("expected parse failure");
  }
  return formatConfigValidationIssues(result.issues);
}

describe("VERITHEON YAML configuration parsing", () => {
  it("parses a valid configuration", () => {
    const result = parseVeritheonConfigYaml(
      "version: 1\nprofile: strict\nverification:\n  required:\n    - lint\n    - typecheck\n  optional:\n    - format-check\n",
    );
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.config).toEqual({
        version: 1,
        profile: "strict",
        verification: { required: ["lint", "typecheck"], optional: ["format-check"] },
      });
    }
  });

  it("defaults profile to standard and optional checks to empty when omitted", () => {
    const result = parseVeritheonConfigYaml("version: 1\nverification:\n  required:\n    - lint\n");
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.config.profile).toBe("standard");
      expect(result.config.verification.optional).toEqual([]);
    }
  });

  it("parses the documented example configuration", async () => {
    const srcDir = dirname(fileURLToPath(import.meta.url));
    const examplePath = join(srcDir, "..", "..", "..", "..", "examples", "veritheon.yaml");
    const text = await readFile(examplePath, "utf8");
    const result = parseVeritheonConfigYaml(text);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.config.profile).toBe("standard");
      expect(result.config.verification.required).toEqual([
        "lint",
        "typecheck",
        "unit-tests",
        "build",
      ]);
      expect(result.config.verification.optional).toEqual(["format-check"]);
    }
  });

  it("distinguishes required from optional checks", () => {
    const result = parseVeritheonConfigYaml(
      "version: 1\nverification:\n  required: [lint]\n  optional: [build]\n",
    );
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.config.verification.required).toEqual(["lint"]);
      expect(result.config.verification.optional).toEqual(["build"]);
      expect(result.config.verification.required).not.toContain("build");
    }
  });

  it("rejects invalid YAML syntax with a useful error", () => {
    const messages = failureMessages("version: 1\nverification: [required,\n");
    expect(messages[0]).toContain("Invalid YAML");
  });

  it("rejects an empty configuration", () => {
    expect(failureMessages("  \n")[0]).toContain("empty");
    expect(failureMessages("null\n")[0]).toContain("must be a YAML object");
  });

  it("rejects a non-object top level", () => {
    expect(failureMessages("- lint\n- build\n")[0]).toContain("must be a YAML object");
  });

  it("rejects a missing schema version", () => {
    const messages = failureMessages("verification:\n  required: [lint]\n");
    expect(messages.join(" ")).toContain("version");
    expect(messages.join(" ")).toContain("Missing configuration version");
  });

  it("rejects an unsupported schema version", () => {
    const messages = failureMessages("version: 2\nverification:\n  required: [lint]\n");
    expect(messages.join(" ")).toContain("Unsupported configuration version");
  });

  it("rejects a missing verification section", () => {
    const messages = failureMessages("version: 1\nprofile: standard\n");
    expect(messages.join(" ")).toContain("verification");
  });

  it("rejects an invalid profile value", () => {
    const messages = failureMessages(
      "version: 1\nprofile: paranoid\nverification:\n  required: [lint]\n",
    );
    expect(messages.join(" ")).toContain("profile");
  });

  it("rejects unknown top-level and nested keys", () => {
    const topLevel = failureMessages(
      "version: 1\nsurprise: true\nverification:\n  required: [lint]\n",
    );
    expect(topLevel.join(" ")).toContain("surprise");
    const nested = failureMessages("version: 1\nverification:\n  required: [lint]\n  extra: []\n");
    expect(nested.join(" ")).toContain("extra");
  });

  it("rejects invalid check definitions", () => {
    const unknownCheck = failureMessages(
      "version: 1\nverification:\n  required: [lint, security-scan]\n",
    );
    expect(unknownCheck.join(" ")).toContain("security-scan");
    expect(unknownCheck.join(" ")).toContain("verification.required[1]");

    const notAnArray = failureMessages("version: 1\nverification:\n  required: lint\n");
    expect(notAnArray.join(" ")).toContain("verification.required");
  });

  it("rejects duplicate checks and checks listed as both required and optional", () => {
    const duplicates = failureMessages("version: 1\nverification:\n  required: [lint, lint]\n");
    expect(duplicates.join(" ")).toContain('Duplicate check "lint"');

    const overlap = failureMessages(
      "version: 1\nverification:\n  required: [lint]\n  optional: [lint]\n",
    );
    expect(overlap.join(" ")).toContain('Check "lint" cannot be both required and optional');
  });

  it("rejects YAML that exceeds the alias limit", () => {
    const aliases = Array.from({ length: 101 }, () => "*req").join(", ");
    const result = parseVeritheonConfigYaml(
      `version: 1\nverification:\n  required: &req [lint]\n  optional: [${aliases}]\n`,
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.issues[0]?.code).toBe("invalid-yaml");
      expect(result.issues[0]?.message).toContain("Excessive alias count");
    }
  });

  it("rejects duplicate YAML keys", () => {
    const messages = failureMessages("version: 1\nversion: 1\nverification:\n  required: [lint]\n");
    expect(messages.join(" ")).toContain("Invalid YAML");
  });

  it("loads a configuration file and reports unreadable files without throwing", async () => {
    const dir = await tempDir();
    const path = join(dir, "veritheon.yaml");
    await writeFile(path, "version: 1\nverification:\n  required: [lint]\n", "utf8");
    const loaded = await loadVeritheonConfigFile(path);
    expect(loaded.success).toBe(true);
    expect(loaded.warnings).toEqual([]);

    const missing = await loadVeritheonConfigFile(join(dir, "absent.yaml"));
    expect(missing.success).toBe(false);
    expect(missing.warnings).toEqual([]);
    if (!missing.success) {
      expect(missing.issues[0]?.code).toBe("unreadable-file");
    }
  });

  it.each(["veritheon.yaml", "veritheon.yml"])(
    "loads canonical %s without warnings",
    async (name) => {
      const dir = await tempDir();
      const path = join(dir, name);
      await writeFile(path, "version: 1\nverification:\n  required: [lint]\n", "utf8");
      const loaded = await loadVeritheonConfigFile(path);
      expect(loaded.success).toBe(true);
      expect(loaded.warnings).toEqual([]);
      if (loaded.success) {
        expect(loaded.config.verification.required).toEqual(["lint"]);
      }
    },
  );

  it.each([
    ["proofrail.yaml", "veritheon.yaml"],
    ["proofrail.yml", "veritheon.yml"],
  ])("loads legacy %s with a deprecation warning naming %s", async (name, replacement) => {
    const dir = await tempDir();
    const path = join(dir, name);
    await writeFile(path, "version: 1\nverification:\n  required: [lint]\n", "utf8");
    const loaded = await loadVeritheonConfigFile(path);
    expect(loaded.success).toBe(true);
    expect(loaded.warnings).toEqual([
      {
        code: "deprecated-config-filename",
        message: expect.stringContaining(`rename it to "${replacement}"`),
      },
    ]);
    expect(loaded.warnings[0]?.message).toContain(name);
  });

  it("carries the deprecation warning on a failed legacy load", async () => {
    const dir = await tempDir();
    const path = join(dir, "proofrail.yaml");
    await writeFile(path, "version: 2\nverification:\n  required: [lint]\n", "utf8");
    const loaded = await loadVeritheonConfigFile(path);
    expect(loaded.success).toBe(false);
    expect(loaded.warnings).toEqual([
      expect.objectContaining({ code: "deprecated-config-filename" }),
    ]);
    if (!loaded.success) {
      expect(loaded.issues.length).toBeGreaterThan(0);
    }
  });

  it("does not fall back to a legacy config when the canonical config is invalid", async () => {
    const dir = await tempDir();
    await writeFile(
      join(dir, "veritheon.yaml"),
      "version: 2\nverification:\n  required: [lint]\n",
      "utf8",
    );
    await writeFile(
      join(dir, "proofrail.yaml"),
      "version: 1\nverification:\n  required: [lint]\n",
      "utf8",
    );
    const discovered = await findVeritheonConfigFiles(dir);
    expect(discovered.map((path) => path.split(/[\\/]/u).at(-1))).toEqual([
      "veritheon.yaml",
      "proofrail.yaml",
    ]);
    const first = discovered[0];
    expect(first).toBeDefined();
    if (first === undefined) {
      throw new Error("expected a discovered canonical config");
    }
    const loaded = await loadVeritheonConfigFile(first);
    expect(loaded.success).toBe(false);
    expect(loaded.warnings).toEqual([]);
    if (!loaded.success) {
      expect(loaded.issues.map((issue) => issue.message).join(" ")).toContain(
        "Unsupported configuration version",
      );
    }
  });

  it("serializes a valid configuration that round-trips through the parser", () => {
    const yaml = serializeVeritheonConfig({
      version: 1,
      profile: "basic",
      verification: { required: ["unit-tests"], optional: ["lint"] },
    });
    expect(yaml).toContain("version: 1");
    const reparsed = parseVeritheonConfigYaml(yaml);
    expect(reparsed.success).toBe(true);
    if (reparsed.success) {
      expect(reparsed.config.verification).toEqual({
        required: ["unit-tests"],
        optional: ["lint"],
      });
    }
  });

  it("refuses to serialize an invalid configuration", () => {
    expect(() =>
      serializeVeritheonConfig({
        version: 99,
        profile: "standard",
        verification: { required: ["lint"], optional: [] },
      }),
    ).toThrowError(VeritheonConfigError);
  });
});

describe("VERITHEON / Proofrail API compatibility aliases", () => {
  it("legacy functions and schema are the same implementations as canonical VERITHEON exports", () => {
    expect(parseProofrailConfigYaml).toBe(parseVeritheonConfigYaml);
    expect(loadProofrailConfigFile).toBe(loadVeritheonConfigFile);
    expect(serializeProofrailConfig).toBe(serializeVeritheonConfig);
    expect(assertValidProofrailConfig).toBe(assertValidVeritheonConfig);
    expect(validateProofrailConfigValue).toBe(validateVeritheonConfigValue);
    expect(proofrailConfigSchema).toBe(veritheonConfigSchema);
    expect(findProofrailConfigFiles).toBe(findVeritheonConfigFiles);
  });

  it("package index re-exports canonical VERITHEON names identical to module implementations", () => {
    expect(coreApi.parseVeritheonConfigYaml).toBe(parseVeritheonConfigYaml);
    expect(coreApi.parseProofrailConfigYaml).toBe(parseVeritheonConfigYaml);
    expect(coreApi.veritheonConfigSchema).toBe(veritheonConfigSchema);
    expect(coreApi.VeritheonConfigError).toBe(VeritheonConfigError);
    expect(coreApi.ProofrailConfigError).toBe(VeritheonConfigError);
    expect(coreApi.findVeritheonConfigFiles).toBe(findVeritheonConfigFiles);
    expect(coreApi.VERITHEON_VERSION).toBe(coreApi.PROOFRAIL_VERSION);
    expect(coreApi.VERITHEON_CONFIG_VERSION).toBe(coreApi.PROOFRAIL_CONFIG_VERSION);
    expect(coreApi.VERITHEON_CONFIG_FILE_NAME).toBe("veritheon.yaml");
    expect(coreApi.VERITHEON_CONFIG_ALT_FILE_NAME).toBe("veritheon.yml");
    expect(coreApi.PROOFRAIL_CONFIG_FILE_NAME).toBe("proofrail.yaml");
    expect(coreApi.PROOFRAIL_CONFIG_ALT_FILE_NAME).toBe("proofrail.yml");
    expect(coreApi.VERITHEON_CONFIG_FILE_NAMES).toEqual([
      "veritheon.yaml",
      "veritheon.yml",
      "proofrail.yaml",
      "proofrail.yml",
    ]);
  });

  it("LoadProofrailConfigResult is identical to LoadVeritheonConfigResult", () => {
    expectTypeOf<LoadProofrailConfigResult>().toEqualTypeOf<LoadVeritheonConfigResult>();
  });

  it("VeritheonConfig and ProofrailConfig types are interchangeable", () => {
    const canonical: VeritheonConfig = {
      version: 1,
      profile: "standard",
      verification: { required: [], optional: [] },
    };
    const legacy: ProofrailConfig = canonical;
    expect(legacy).toBe(canonical);
  });

  it("ProofrailConfigError is the same constructor as VeritheonConfigError and preserves legacy .name", () => {
    expect(ProofrailConfigError).toBe(VeritheonConfigError);
    const error = new VeritheonConfigError([]);
    expect(error).toBeInstanceOf(VeritheonConfigError);
    expect(error).toBeInstanceOf(ProofrailConfigError);
    expect(error.name).toBe("ProofrailConfigError");
  });

  it("errors thrown through canonical APIs match both error names", () => {
    expect(() => serializeVeritheonConfig({ version: 99 })).toThrowError(ProofrailConfigError);
    expect(() => assertValidVeritheonConfig({})).toThrowError(VeritheonConfigError);
  });
});
