import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const srcDir = dirname(fileURLToPath(import.meta.url));

const ALLOWED_RUNTIME_DEPENDENCIES = new Set(["yaml", "zod"]);
const FORBIDDEN_TOOL_DEPENDENCIES = new Set([
  "@playwright/test",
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

describe("package boundaries", () => {
  it("core sources import only relative, node:, or allowlisted generic libraries", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(srcDir)) {
      for (const specifier of importSpecifiers(readFileSync(file, "utf8"))) {
        if (specifier.startsWith(".") || specifier.startsWith("node:")) {
          continue;
        }
        if (!ALLOWED_RUNTIME_DEPENDENCIES.has(rootPackageName(specifier))) {
          offenders.push(`${file}: ${specifier}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("core declares no runtime dependency on a specific verification tool", () => {
    const manifest = JSON.parse(readFileSync(join(srcDir, "..", "package.json"), "utf8")) as {
      dependencies?: Record<string, string>;
    };
    const declared = Object.keys(manifest.dependencies ?? {});
    expect(declared.filter((name) => !ALLOWED_RUNTIME_DEPENDENCIES.has(name))).toEqual([]);
    expect(declared.filter((name) => FORBIDDEN_TOOL_DEPENDENCIES.has(name))).toEqual([]);
  });
});
