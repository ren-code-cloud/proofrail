import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { ProjectInspectionError, inspectProject } from "./project-inspector.js";

const tempDirs: string[] = [];

async function tempProject(name = "project"): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "proofrail-inspect-"));
  const project = join(dir, name);
  await mkdir(project, { recursive: true });
  tempDirs.push(dir);
  return project;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function writeRichProject(project: string): Promise<void> {
  await writeFile(
    join(project, "package.json"),
    JSON.stringify(
      {
        name: "fixture",
        packageManager: "pnpm@10.0.0",
        engines: { node: ">=26" },
        scripts: { build: "tsc -p .", test: "vitest run" },
        dependencies: { react: "^19", pg: "^8" },
        devDependencies: { typescript: "^5", eslint: "^10", vitest: "^5", prettier: "^3" },
      },
      null,
      2,
    ),
    "utf8",
  );
  await writeFile(join(project, "tsconfig.json"), '{ "compilerOptions": {} }\n', "utf8");
  await writeFile(join(project, "eslint.config.mjs"), "export default [];\n", "utf8");
  await writeFile(join(project, "vitest.config.ts"), "export default {};\n", "utf8");
  await writeFile(join(project, ".prettierrc.json"), "{}\n", "utf8");
  await writeFile(join(project, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n", "utf8");
  await mkdir(join(project, ".git"));
  await writeFile(join(project, ".git", "HEAD"), "ref: refs/heads/main\n", "utf8");
}

describe("project inspection", () => {
  it("detects multiple technologies with traceable evidence", async () => {
    const project = await tempProject();
    await writeRichProject(project);
    const report = await inspectProject(project);

    const ids = report.capabilities.map((capability) => capability.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "build",
        "eslint",
        "prettier",
        "node",
        "pnpm",
        "postgresql",
        "react",
        "typescript",
        "vitest",
      ]),
    );
    expect(report.manifests).toContain("package.json");
    expect(report.git).toEqual({ detected: true, headRef: "refs/heads/main" });
    expect(report.veritheonConfigFiles).toEqual([]);
    expect(report.proofrailConfigFiles).toBe(report.veritheonConfigFiles);

    const typescript = report.capabilities.find((capability) => capability.id === "typescript");
    expect(typescript?.confidence).toBe("high");
    expect(typescript?.evidence.every((entry) => entry.source.length > 0)).toBe(true);
  });

  it("rejects missing paths and files instead of substituting another directory", async () => {
    const project = await tempProject();
    await expect(inspectProject(join(project, "does-not-exist"))).rejects.toThrowError(
      ProjectInspectionError,
    );
    const filePath = join(project, "package.json");
    await writeFile(filePath, "{}\n", "utf8");
    await expect(inspectProject(filePath)).rejects.toThrowError(/not a directory/u);
  });

  it("handles projects with paths containing spaces", async () => {
    const project = await tempProject("project with spaces");
    await writeFile(join(project, "package.json"), "{}\n", "utf8");
    const report = await inspectProject(project);
    expect(report.projectRoot).toContain("project with spaces");
    expect(report.capabilities.map((c) => c.id)).toContain("node");
  });

  it("reports missing metadata as inconclusive instead of inventing capabilities", async () => {
    const project = await tempProject();
    const report = await inspectProject(project);
    expect(report.capabilities).toEqual([]);
    expect(report.git.detected).toBe(false);
    expect(report.diagnostics).toContainEqual(
      expect.objectContaining({ code: "no-supported-manifest" }),
    );
  });

  it("continues with file evidence when package.json is invalid JSON", async () => {
    const project = await tempProject();
    await writeFile(join(project, "package.json"), "{ not json\n", "utf8");
    await writeFile(join(project, "tsconfig.json"), "{}\n", "utf8");
    const report = await inspectProject(project);
    expect(report.diagnostics).toContainEqual(
      expect.objectContaining({ code: "invalid-manifest" }),
    );
    expect(report.capabilities.find((c) => c.id === "typescript")?.confidence).toBe("medium");
    expect(report.capabilities.some((c) => c.id === "node")).toBe(false);
  });

  it("treats a directory named package.json as unreadable, not a manifest", async () => {
    const project = await tempProject();
    await mkdir(join(project, "package.json"));
    await writeFile(join(project, "eslint.config.mjs"), "export default [];\n", "utf8");
    const report = await inspectProject(project);
    expect(report.diagnostics).toContainEqual(
      expect.objectContaining({ code: "unreadable-file", source: "package.json" }),
    );
    expect(report.capabilities.find((c) => c.id === "eslint")?.confidence).toBe("medium");
  });

  it("flags ambiguous package managers from multiple lockfiles", async () => {
    const project = await tempProject();
    await writeFile(join(project, "package.json"), "{}\n", "utf8");
    await writeFile(join(project, "package-lock.json"), "{}\n", "utf8");
    await writeFile(join(project, "yarn.lock"), "# yarn\n", "utf8");
    const report = await inspectProject(project);
    expect(report.diagnostics).toContainEqual(
      expect.objectContaining({ code: "ambiguous-package-manager" }),
    );
  });

  it("records unsupported manifests as diagnostics, not capabilities", async () => {
    const project = await tempProject();
    await writeFile(join(project, "pyproject.toml"), '[project]\nname = "fixture"\n', "utf8");
    const report = await inspectProject(project);
    expect(report.manifests).toContain("pyproject.toml");
    expect(report.capabilities).toEqual([]);
    expect(report.diagnostics).toContainEqual(
      expect.objectContaining({ code: "unsupported-ecosystem-manifest" }),
    );
  });

  it("reports malformed Git HEAD as detected with an unknown revision", async () => {
    const project = await tempProject();
    await writeFile(join(project, "package.json"), "{}\n", "utf8");
    await mkdir(join(project, ".git"));
    await writeFile(join(project, ".git", "HEAD"), "not-a-ref\n", "utf8");
    const report = await inspectProject(project);
    expect(report.git.detected).toBe(true);
    expect(report.git.headRef).toBeUndefined();
    expect(report.diagnostics).toContainEqual(
      expect.objectContaining({ code: "invalid-git-head" }),
    );
  });

  it("resolves an absolute gitdir reference from a .git file (linked worktree)", async () => {
    const root = await tempProject("root");
    const project = join(root, "project");
    const gitDir = join(root, "main", ".git", "worktrees", "wt");
    await mkdir(project, { recursive: true });
    await mkdir(gitDir, { recursive: true });
    await writeFile(join(project, "package.json"), "{}\n", "utf8");
    await writeFile(join(gitDir, "HEAD"), "ref: refs/heads/feature\n", "utf8");
    await writeFile(join(project, ".git"), `gitdir: ${gitDir}\n`, "utf8");

    const report = await inspectProject(project);
    expect(report.git).toEqual({ detected: true, headRef: "refs/heads/feature" });
  });

  it("resolves a relative gitdir reference from a .git file", async () => {
    const root = await tempProject("root");
    const project = join(root, "project");
    const gitDir = join(root, "main", ".git", "worktrees", "wt");
    await mkdir(project, { recursive: true });
    await mkdir(gitDir, { recursive: true });
    await writeFile(join(project, "package.json"), "{}\n", "utf8");
    await writeFile(join(gitDir, "HEAD"), "ref: refs/heads/topic\n", "utf8");
    await writeFile(join(project, ".git"), "gitdir: ../main/.git/worktrees/wt\n", "utf8");

    const report = await inspectProject(project);
    expect(report.git).toEqual({ detected: true, headRef: "refs/heads/topic" });
  });

  it("reports a detached HEAD without inventing a ref", async () => {
    const project = await tempProject();
    await writeFile(join(project, "package.json"), "{}\n", "utf8");
    await mkdir(join(project, ".git"));
    await writeFile(
      join(project, ".git", "HEAD"),
      "0123456789abcdef0123456789abcdef01234567\n",
      "utf8",
    );

    const report = await inspectProject(project);
    expect(report.git).toEqual({ detected: true, detachedHead: true });
    expect(report.git.headRef).toBeUndefined();
    expect(report.diagnostics.some((d) => d.code === "invalid-git-head")).toBe(false);
  });

  it("reports an existing VERITHEON configuration without modifying it", async () => {
    const project = await tempProject();
    await writeFile(join(project, "package.json"), "{}\n", "utf8");
    const configText = "version: 1\nverification:\n  required: [lint]\n";
    await writeFile(join(project, "veritheon.yaml"), configText, "utf8");
    const report = await inspectProject(project);
    expect(report.veritheonConfigFiles).toEqual(["veritheon.yaml"]);
    expect(report.proofrailConfigFiles).toBe(report.veritheonConfigFiles);
    expect(report.proofrailConfigFiles).toEqual(["veritheon.yaml"]);
    expect(report.diagnostics.some((d) => d.code === "deprecated-config-filename")).toBe(false);
    expect(report.diagnostics.some((d) => d.code === "legacy-config-ignored")).toBe(false);
    expect(await readFile(join(project, "veritheon.yaml"), "utf8")).toBe(configText);
  });

  it("reports legacy-only configurations with deprecation diagnostics", async () => {
    const project = await tempProject();
    await writeFile(join(project, "package.json"), "{}\n", "utf8");
    await writeFile(join(project, "proofrail.yml"), "version: 1\n", "utf8");
    await writeFile(join(project, "proofrail.yaml"), "version: 1\n", "utf8");
    const report = await inspectProject(project);
    expect(report.veritheonConfigFiles).toEqual(["proofrail.yaml", "proofrail.yml"]);
    expect(report.proofrailConfigFiles).toBe(report.veritheonConfigFiles);
    expect(report.diagnostics).toContainEqual(
      expect.objectContaining({
        severity: "warning",
        code: "deprecated-config-filename",
        source: "proofrail.yaml",
        message: expect.stringContaining('rename it to "veritheon.yaml"'),
      }),
    );
    expect(report.diagnostics).toContainEqual(
      expect.objectContaining({
        severity: "warning",
        code: "deprecated-config-filename",
        source: "proofrail.yml",
        message: expect.stringContaining('rename it to "veritheon.yml"'),
      }),
    );
  });

  it("lists canonical configs first and warns that legacy configs are ignored", async () => {
    const project = await tempProject();
    await writeFile(join(project, "package.json"), "{}\n", "utf8");
    for (const name of ["proofrail.yml", "veritheon.yml", "proofrail.yaml", "veritheon.yaml"]) {
      await writeFile(join(project, name), "version: 1\n", "utf8");
    }
    const report = await inspectProject(project);
    expect(report.veritheonConfigFiles).toEqual([
      "veritheon.yaml",
      "veritheon.yml",
      "proofrail.yaml",
      "proofrail.yml",
    ]);
    expect(report.proofrailConfigFiles).toBe(report.veritheonConfigFiles);
    expect(report.diagnostics).toContainEqual(
      expect.objectContaining({
        severity: "warning",
        code: "legacy-config-ignored",
        source: "proofrail.yaml",
        message: expect.stringContaining('ignored in favor of "veritheon.yaml"'),
      }),
    );
    expect(report.diagnostics).toContainEqual(
      expect.objectContaining({
        severity: "warning",
        code: "legacy-config-ignored",
        source: "proofrail.yml",
        message: expect.stringContaining('ignored in favor of "veritheon.yaml"'),
      }),
    );
    expect(report.diagnostics.some((d) => d.code === "deprecated-config-filename")).toBe(false);
  });

  it("is read-only: never executes project scripts and leaves the tree unchanged", async () => {
    const project = await tempProject();
    const marker = join(project, "executed.txt");
    await writeFile(
      join(project, "package.json"),
      JSON.stringify({
        scripts: {
          build: `node -e "require('node:fs').writeFileSync('${marker.replaceAll("\\", "/")}', 'ran')"`,
        },
      }),
      "utf8",
    );
    await writeFile(join(project, "tsconfig.json"), "{}\n", "utf8");

    async function snapshot(dir: string, prefix = ""): Promise<Record<string, string>> {
      const result: Record<string, string> = {};
      for (const entry of await readdir(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
        if (entry.isDirectory()) {
          Object.assign(result, await snapshot(path, relative));
        } else {
          result[relative] = await readFile(path, "utf8");
        }
      }
      return result;
    }

    const before = await snapshot(project);
    const report = await inspectProject(project);
    const after = await snapshot(project);

    expect(report.capabilities.map((c) => c.id)).toContain("build");
    expect(after).toEqual(before);
    await expect(readFile(marker, "utf8")).rejects.toThrow();
  });
});
