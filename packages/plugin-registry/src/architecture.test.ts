import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import * as registryPublicApi from "./index.js";

const srcDir = dirname(fileURLToPath(import.meta.url));

const ALLOWED_RUNTIME_DEPENDENCIES = new Set(["@proofrail/plugin-sdk", "yaml"]);
const ALLOWED_NODE_MODULES = new Set(["node:fs/promises", "node:path", "node:crypto"]);
const FORBIDDEN_DEPENDENCIES = new Set([
  "@proofrail/core",
  "zod",
  "commander",
  "eslint",
  "fastify",
  "playwright",
  "prettier",
  "typescript",
  "vitest",
]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(path);
    }
    return entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts") ? [path] : [];
  });
}

function importSpecifiers(source: string): string[] {
  const specifiers: string[] = [];
  const pattern = /(?:\bfrom\s+|\bimport\s+(?:\(\s*)?|\brequire\s*\(\s*)["']([^"']+)["']/g;
  for (const match of source.matchAll(pattern)) {
    const specifier = match[1];
    if (specifier !== undefined) {
      specifiers.push(specifier);
    }
  }
  return specifiers;
}

function rootPackageName(specifier: string): string {
  const parts = specifier.split("/");
  if (specifier.startsWith("@")) {
    return `${parts[0]}/${parts[1] ?? ""}`;
  }
  return parts[0] ?? specifier;
}

describe("Registry package boundaries", () => {
  it("runtime sources import only relative, SDK, yaml, or allowlisted node: specifiers", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(srcDir)) {
      for (const specifier of importSpecifiers(readFileSync(file, "utf8"))) {
        if (specifier.startsWith(".")) {
          continue;
        }
        if (specifier.startsWith("node:")) {
          if (!ALLOWED_NODE_MODULES.has(specifier)) {
            offenders.push(`${file}: ${specifier}`);
          }
          continue;
        }
        if (!ALLOWED_RUNTIME_DEPENDENCIES.has(rootPackageName(specifier))) {
          offenders.push(`${file}: ${specifier}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("declares only the workspace SDK and yaml dependencies", () => {
    const manifest = JSON.parse(readFileSync(join(srcDir, "..", "package.json"), "utf8")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const declared = Object.keys(manifest.dependencies ?? {});
    expect(declared).toEqual(["@proofrail/plugin-sdk", "yaml"]);
    expect(declared.filter((name) => FORBIDDEN_DEPENDENCIES.has(name))).toEqual([]);
    expect(
      Object.keys(manifest.devDependencies ?? {}).filter((name) =>
        FORBIDDEN_DEPENDENCIES.has(name),
      ),
    ).toEqual([]);
  });

  it("contains no process, database, network, or dynamic-loading APIs", () => {
    const banned = [
      "node:child_process",
      "child_process",
      "node:net",
      "node:http",
      "node:https",
      "node:worker_threads",
      "import(",
    ];
    const offenders: string[] = [];
    for (const file of sourceFiles(srcDir)) {
      const source = readFileSync(file, "utf8");
      for (const token of banned) {
        if (source.includes(token)) {
          offenders.push(`${file}: ${token}`);
        }
      }
      for (const specifier of importSpecifiers(source)) {
        if (specifier.startsWith("@proofrail/") && specifier !== "@proofrail/plugin-sdk") {
          offenders.push(`${file}: ${specifier}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("exposes the intended public foundation API", () => {
    expect(typeof registryPublicApi.PluginRegistry).toBe("function");
    expect(typeof registryPublicApi.validateRegistryHostContext).toBe("function");
    expect(typeof registryPublicApi.assertValidRegistryHostContext).toBe("function");
    expect(typeof registryPublicApi.validateApprovalPolicySnapshot).toBe("function");
    expect(typeof registryPublicApi.deriveLifecycleState).toBe("function");
    expect(registryPublicApi.DEFAULT_DISCOVERY_FAN_OUT_LIMIT).toBe(256);
  });
});
