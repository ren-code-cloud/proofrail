import { describe, expect, it } from "vitest";

import { detectCapabilities, type DetectorInput } from "./detectors.js";
import { parsePackageJsonText } from "./manifest.js";

function inputWith(fileNames: readonly string[], packageJsonText?: string): DetectorInput {
  return {
    fileNames,
    packageJson:
      packageJsonText === undefined ? null : parsePackageJsonText(packageJsonText).summary,
  };
}

function capability(input: DetectorInput, id: string) {
  return detectCapabilities(input).capabilities.find((entry) => entry.id === id);
}

describe("pure project detectors", () => {
  it("rates TypeScript high only when config and dependency agree", () => {
    const both = inputWith(
      ["package.json", "tsconfig.json"],
      JSON.stringify({ dependencies: { typescript: "^5" } }),
    );
    expect(capability(both, "typescript")?.confidence).toBe("high");
    expect(
      capability(both, "typescript")
        ?.evidence.map((e) => e.source)
        .sort(),
    ).toEqual(["package.json", "tsconfig.json"]);

    const configOnly = inputWith(["package.json", "tsconfig.json"], "{}");
    expect(capability(configOnly, "typescript")?.confidence).toBe("medium");
    expect(detectCapabilities(configOnly).diagnostics).toContainEqual(
      expect.objectContaining({ code: "typescript-config-without-dependency" }),
    );

    const dependencyOnly = inputWith(
      ["package.json"],
      JSON.stringify({ dependencies: { typescript: "^5" } }),
    );
    expect(capability(dependencyOnly, "typescript")?.confidence).toBe("medium");
  });

  it("does not treat a Vite configuration as Vitest evidence", () => {
    const viteOnly = inputWith(["package.json", "vite.config.ts"], "{}");
    expect(capability(viteOnly, "vitest")).toBeUndefined();

    const vitestDep = inputWith(
      ["package.json"],
      JSON.stringify({ devDependencies: { vitest: "^5" } }),
    );
    expect(capability(vitestDep, "vitest")?.confidence).toBe("medium");
  });

  it("does not infer tools from script names alone", () => {
    const scriptsOnly = inputWith(
      ["package.json"],
      JSON.stringify({ scripts: { lint: "eslint .", test: "vitest run", build: "tsc" } }),
    );
    expect(capability(scriptsOnly, "eslint")).toBeUndefined();
    expect(capability(scriptsOnly, "vitest")).toBeUndefined();
    expect(capability(scriptsOnly, "build")?.confidence).toBe("medium");
  });

  it("detects a build capability from TypeScript plus a build script at high confidence", () => {
    const input = inputWith(
      ["package.json", "tsconfig.json"],
      JSON.stringify({ dependencies: { typescript: "^5" }, scripts: { build: "tsc -p ." } }),
    );
    expect(capability(input, "build")?.confidence).toBe("high");
  });

  it("does not rate build above its premise for a tsconfig-only project", () => {
    const input = inputWith(["package.json", "tsconfig.json"], "{}");
    expect(capability(input, "typescript")?.confidence).toBe("medium");
    expect(capability(input, "build")?.confidence).toBe("medium");
  });

  it("rates build high from corroborating tsconfig and typescript dependency without a script", () => {
    const input = inputWith(
      ["package.json", "tsconfig.json"],
      JSON.stringify({ dependencies: { typescript: "^5" } }),
    );
    expect(capability(input, "build")?.confidence).toBe("high");
  });

  it("detects ESLint from configuration and upgrades confidence with a dependency", () => {
    const configOnly = inputWith(["package.json", "eslint.config.mjs"], "{}");
    expect(capability(configOnly, "eslint")?.confidence).toBe("medium");
    const both = inputWith(
      ["package.json", "eslint.config.mjs"],
      JSON.stringify({ devDependencies: { eslint: "^10" } }),
    );
    expect(capability(both, "eslint")?.confidence).toBe("high");
  });

  it("reports multiple lockfiles as an ambiguous package manager", () => {
    const input = inputWith(["package.json", "package-lock.json", "yarn.lock"], "{}");
    const output = detectCapabilities(input);
    expect(output.capabilities.map((c) => c.id)).toContain("npm");
    expect(output.capabilities.map((c) => c.id)).toContain("yarn");
    expect(output.diagnostics).toContainEqual(
      expect.objectContaining({ code: "ambiguous-package-manager" }),
    );
  });

  it("detects a declared packageManager field without a lockfile", () => {
    const input = inputWith(["package.json"], JSON.stringify({ packageManager: "pnpm@10.0.0" }));
    expect(capability(input, "pnpm")?.confidence).toBe("high");
  });

  it("detects frameworks and databases from dependency declarations only", () => {
    const input = inputWith(
      ["package.json"],
      JSON.stringify({ dependencies: { react: "^19", pg: "^8", mongoose: "^8" } }),
    );
    expect(capability(input, "react")?.kind).toBe("framework");
    expect(capability(input, "postgresql")?.kind).toBe("database");
    expect(capability(input, "mongodb")?.kind).toBe("database");
  });

  it("records unsupported ecosystem manifests without inventing capabilities", () => {
    const input = inputWith(["pyproject.toml"]);
    const output = detectCapabilities(input);
    expect(output.manifests).toEqual(["pyproject.toml"]);
    expect(output.capabilities).toEqual([]);
    expect(output.diagnostics).toContainEqual(
      expect.objectContaining({ code: "unsupported-ecosystem-manifest" }),
    );
    expect(output.diagnostics.some((d) => d.code === "no-supported-manifest")).toBe(false);
  });

  it("reports inconclusive inspection when no supported manifest exists", () => {
    const output = detectCapabilities(inputWith([]));
    expect(output.capabilities).toEqual([]);
    expect(output.diagnostics).toContainEqual(
      expect.objectContaining({ code: "no-supported-manifest" }),
    );
  });

  it("ignores peerDependencies-only declarations", () => {
    const input = inputWith(
      ["package.json"],
      JSON.stringify({ peerDependencies: { vitest: "^5" } }),
    );
    expect(capability(input, "vitest")).toBeUndefined();
  });
});
