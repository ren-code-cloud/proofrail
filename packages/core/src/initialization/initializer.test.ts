import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { loadVeritheonConfigFile } from "../config/parse.js";
import type { VerificationCheckId } from "../config/schema.js";
import { findVeritheonConfigFiles, initializeProject } from "./initializer.js";

const tempDirs: string[] = [];

async function tempProject(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "proofrail-init-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function writeTypeScriptProject(project: string): Promise<void> {
  await writeFile(
    join(project, "package.json"),
    JSON.stringify({
      scripts: { build: "tsc -p ." },
      devDependencies: { typescript: "^5", eslint: "^10", vitest: "^2" },
    }),
    "utf8",
  );
  await writeFile(join(project, "tsconfig.json"), "{}\n", "utf8");
  await writeFile(join(project, "eslint.config.mjs"), "export default [];\n", "utf8");
  await writeFile(join(project, "vitest.config.ts"), "export default {};\n", "utf8");
}

async function expectNoConfig(project: string): Promise<void> {
  await expect(readFile(join(project, "veritheon.yaml"), "utf8")).rejects.toThrow();
}

describe("project initialization", () => {
  it("proposes a configuration without writing anything when approval was not provided", async () => {
    const project = await tempProject();
    await writeTypeScriptProject(project);
    const result = await initializeProject({ projectRoot: project });

    expect(result.status).toBe("awaiting-approval");
    expect(result.approval.state).toBe("not-provided");
    expect(result.recommendations.map((r) => r.checkId)).toContain("lint");
    if (result.status === "awaiting-approval") {
      expect(result.proposedConfig?.profile).toBe("standard");
      expect(result.proposedConfig?.verification.required).toEqual(
        expect.arrayContaining(["lint", "typecheck", "unit-tests", "build"]),
      );
    }
    await expectNoConfig(project);
  });

  it("writes a validated configuration only after an explicit selection", async () => {
    const project = await tempProject();
    await writeTypeScriptProject(project);
    const result = await initializeProject({
      projectRoot: project,
      selectedChecks: ["lint", "unit-tests"],
    });

    expect(result.status).toBe("created");
    expect(result.approval.state).toBe("explicit-selection-provided");
    if (result.status === "created") {
      expect(result.config).toEqual({
        version: 1,
        profile: "standard",
        verification: { required: ["lint", "unit-tests"], optional: [] },
      });
      expect(basename(result.configPath)).toBe("veritheon.yaml");
      const written = await readFile(result.configPath, "utf8");
      expect(written).toBe(result.yaml);
      const loaded = await loadVeritheonConfigFile(result.configPath);
      expect(loaded.success).toBe(true);
      expect(loaded.warnings).toEqual([]);
    }
  });

  it("selects the Standard profile by default", async () => {
    const project = await tempProject();
    await writeTypeScriptProject(project);
    const result = await initializeProject({ projectRoot: project, selectedChecks: [] });
    expect(result.status).toBe("created");
    if (result.status === "created") {
      expect(result.config.profile).toBe("standard");
      expect(result.warnings.join(" ")).toContain("contains no checks");
    }
  });

  it("never overwrites an existing configuration without explicit overwrite approval", async () => {
    const project = await tempProject();
    await writeTypeScriptProject(project);
    const sentinel = "version: 1\nverification:\n  required: [lint]\n";
    await writeFile(join(project, "veritheon.yaml"), sentinel, "utf8");

    const blocked = await initializeProject({ projectRoot: project, selectedChecks: ["lint"] });
    expect(blocked.status).toBe("existing-config");
    expect(await readFile(join(project, "veritheon.yaml"), "utf8")).toBe(sentinel);

    const overwritten = await initializeProject({
      projectRoot: project,
      selectedChecks: ["lint"],
      overwriteExisting: true,
    });
    expect(overwritten.status).toBe("created");
    const loaded = await loadVeritheonConfigFile(join(project, "veritheon.yaml"));
    expect(loaded.success).toBe(true);
    expect(loaded.warnings).toEqual([]);
    if (loaded.success) {
      expect(loaded.config.verification.required).toEqual(["lint"]);
    }
  });

  it.each(["veritheon.yaml", "veritheon.yml", "proofrail.yaml", "proofrail.yml"])(
    "never overwrites an existing %s configuration",
    async (name) => {
      const project = await tempProject();
      await writeTypeScriptProject(project);
      const sentinel = "version: 1\nverification:\n  required: [lint]\n";
      await writeFile(join(project, name), sentinel, "utf8");
      const result = await initializeProject({ projectRoot: project, selectedChecks: ["lint"] });
      expect(result.status).toBe("existing-config");
      if (result.status === "existing-config") {
        expect(result.existingConfigFiles.map((path) => basename(path))).toContain(name);
      }
      expect(await readFile(join(project, name), "utf8")).toBe(sentinel);
    },
  );

  it("discovers all config files in canonical precedence order", async () => {
    const project = await tempProject();
    for (const name of ["proofrail.yml", "proofrail.yaml", "veritheon.yml", "veritheon.yaml"]) {
      await writeFile(join(project, name), "version: 1\n", "utf8");
    }
    const found = await findVeritheonConfigFiles(project);
    expect(found.map((path) => basename(path))).toEqual([
      "veritheon.yaml",
      "veritheon.yml",
      "proofrail.yaml",
      "proofrail.yml",
    ]);
  });

  it("discovers a canonical config before a legacy config", async () => {
    const project = await tempProject();
    await writeFile(join(project, "proofrail.yaml"), "version: 1\n", "utf8");
    await writeFile(join(project, "veritheon.yml"), "version: 1\n", "utf8");
    const found = await findVeritheonConfigFiles(project);
    expect(found.map((path) => basename(path))).toEqual(["veritheon.yml", "proofrail.yaml"]);
  });

  it("treats an existing proofrail.yml as a blocking configuration", async () => {
    const project = await tempProject();
    await writeTypeScriptProject(project);
    await writeFile(join(project, "proofrail.yml"), "version: 1\n", "utf8");
    const result = await initializeProject({ projectRoot: project, selectedChecks: ["lint"] });
    expect(result.status).toBe("existing-config");
    await expectNoConfig(project);
  });

  it("rejects approved checks that detection does not support", async () => {
    const project = await tempProject();
    await writeFile(join(project, "package.json"), "{}\n", "utf8");
    const result = await initializeProject({ projectRoot: project, selectedChecks: ["lint"] });
    expect(result.status).toBe("invalid-selection");
    if (result.status === "invalid-selection") {
      expect(result.errors.join(" ")).toContain("not recommended");
    }
    await expectNoConfig(project);
  });

  it("rejects unsupported check identifiers instead of generating an invalid configuration", async () => {
    const project = await tempProject();
    await writeTypeScriptProject(project);
    const result = await initializeProject({
      projectRoot: project,
      selectedChecks: ["security-scan" as VerificationCheckId],
    });
    expect(result.status).toBe("invalid-selection");
    await expectNoConfig(project);
  });

  it("rejects an invalid custom configuration before writing any file", async () => {
    const project = await tempProject();
    await writeTypeScriptProject(project);
    const result = await initializeProject({
      projectRoot: project,
      profile: "custom",
      customVerification: { required: ["lint"], optional: ["lint"] },
    });
    expect(result.status).toBe("invalid-selection");
    await expectNoConfig(project);
  });

  it("allows an explicit custom configuration but warns when detection evidence is missing", async () => {
    const project = await tempProject();
    await writeFile(join(project, "package.json"), "{}\n", "utf8");
    const result = await initializeProject({
      projectRoot: project,
      profile: "custom",
      customVerification: { required: ["lint"], optional: [] },
    });
    expect(result.status).toBe("created");
    expect(result.warnings.join(" ")).toContain("without supporting detection evidence");
    const loaded = await loadVeritheonConfigFile(join(project, "veritheon.yaml"));
    expect(loaded.success).toBe(true);
    expect(loaded.warnings).toEqual([]);
  });

  it("does not fabricate a custom proposal without explicit lists", async () => {
    const project = await tempProject();
    await writeTypeScriptProject(project);
    const result = await initializeProject({ projectRoot: project, profile: "custom" });
    expect(result.status).toBe("awaiting-approval");
    expect(result.approval.state).toBe("not-provided");
    expect(result.warnings.join(" ")).toContain("customVerification");
    await expectNoConfig(project);
  });

  it("rejects duplicate selected checks before writing", async () => {
    const project = await tempProject();
    await writeTypeScriptProject(project);
    const result = await initializeProject({
      projectRoot: project,
      selectedChecks: ["lint", "lint"],
    });
    expect(result.status).toBe("invalid-selection");
    if (result.status === "invalid-selection") {
      expect(result.errors.join(" ")).toContain("more than once");
    }
    await expectNoConfig(project);
  });

  it("reports write-failed instead of created when the config path cannot be written", async () => {
    const project = await tempProject();
    await writeFile(join(project, "package.json"), "{}\n", "utf8");
    await mkdir(join(project, "veritheon.yaml"));
    const result = await initializeProject({
      projectRoot: project,
      profile: "custom",
      customVerification: { required: ["lint"], optional: [] },
      overwriteExisting: true,
    });
    expect(result.status).toBe("write-failed");
    if (result.status === "write-failed") {
      expect(result.errors[0]).toContain("Cannot write configuration file");
    }
  });

  it("creates the configuration exactly once under concurrent initialization", async () => {
    const project = await tempProject();
    await writeTypeScriptProject(project);
    const results = await Promise.all([
      initializeProject({ projectRoot: project, selectedChecks: ["lint"] }),
      initializeProject({ projectRoot: project, selectedChecks: ["lint"] }),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual(["created", "existing-config"]);
    const loaded = await loadVeritheonConfigFile(join(project, "veritheon.yaml"));
    expect(loaded.success).toBe(true);
    expect(loaded.warnings).toEqual([]);
    if (loaded.success) {
      expect(loaded.config.verification.required).toEqual(["lint"]);
    }
  });

  it("handles inspection failures without throwing or writing files", async () => {
    const project = await tempProject();
    const missing = join(project, "no-such-project");
    const result = await initializeProject({ projectRoot: missing, selectedChecks: [] });
    expect(result.status).toBe("inspection-failed");
    expect(result.approval.state).toBe("not-provided");
    if (result.status === "inspection-failed") {
      expect(result.errors[0]).toContain("does not exist");
    }
  });
});
