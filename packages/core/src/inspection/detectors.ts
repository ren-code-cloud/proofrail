import { VERITHEON_CONFIG_FILE_NAMES } from "../config/schema.js";
import type { PackageJsonSummary } from "./manifest.js";
import type {
  CapabilityKind,
  DetectedCapability,
  DetectionConfidence,
  DetectionEvidence,
  InspectionDiagnostic,
} from "./types.js";

export interface DetectorInput {
  fileNames: readonly string[];
  packageJson: PackageJsonSummary | null;
}

export interface DetectorOutput {
  capabilities: DetectedCapability[];
  diagnostics: InspectionDiagnostic[];
  manifests: string[];
}

const CONFIDENCE_RANK: Record<DetectionConfidence, number> = { medium: 1, high: 2 };

const ESLINT_CONFIG_FILES = [
  "eslint.config.js",
  "eslint.config.mjs",
  "eslint.config.cjs",
  "eslint.config.ts",
  "eslint.config.mts",
  "eslint.config.cts",
  ".eslintrc",
  ".eslintrc.js",
  ".eslintrc.cjs",
  ".eslintrc.json",
  ".eslintrc.yaml",
  ".eslintrc.yml",
];

const VITEST_CONFIG_FILES = [
  "vitest.config.js",
  "vitest.config.mjs",
  "vitest.config.cjs",
  "vitest.config.ts",
  "vitest.config.mts",
  "vitest.config.cts",
  "vitest.workspace.js",
  "vitest.workspace.ts",
];

const JEST_CONFIG_FILES = [
  "jest.config.js",
  "jest.config.mjs",
  "jest.config.cjs",
  "jest.config.ts",
  "jest.config.json",
];

const PRETTIER_CONFIG_FILES = [
  ".prettierrc",
  ".prettierrc.json",
  ".prettierrc.yml",
  ".prettierrc.yaml",
  ".prettierrc.js",
  ".prettierrc.cjs",
  ".prettierrc.mjs",
  ".prettierrc.ts",
  "prettier.config.js",
  "prettier.config.cjs",
  "prettier.config.mjs",
  "prettier.config.ts",
];

const LOCKFILE_PACKAGE_MANAGERS: readonly (readonly [string, string, string])[] = [
  ["pnpm-lock.yaml", "pnpm", "pnpm"],
  ["package-lock.json", "npm", "npm"],
  ["yarn.lock", "yarn", "yarn"],
  ["bun.lockb", "bun", "bun"],
  ["bun.lock", "bun", "bun"],
];

const FRAMEWORK_DEPENDENCIES: readonly (readonly [string, string, string, string])[] = [
  ["react", "react", "React", "dependency"],
  ["next", "nextjs", "Next.js", "dependency"],
  ["vue", "vue", "Vue", "dependency"],
  ["@angular/core", "angular", "Angular", "dependency"],
  ["express", "express", "Express", "dependency"],
  ["fastify", "fastify", "Fastify", "dependency"],
  ["@nestjs/core", "nestjs", "NestJS", "dependency"],
];

const DATABASE_DEPENDENCIES: readonly (readonly [string, string, string])[] = [
  ["pg", "postgresql", "PostgreSQL"],
  ["mysql2", "mysql", "MySQL"],
  ["mongodb", "mongodb", "MongoDB"],
  ["mongoose", "mongodb", "MongoDB"],
  ["redis", "redis", "Redis"],
  ["ioredis", "redis", "Redis"],
  ["better-sqlite3", "sqlite", "SQLite"],
  ["sqlite3", "sqlite", "SQLite"],
];

const UNSUPPORTED_MANIFESTS: readonly (readonly [string, string])[] = [
  ["pyproject.toml", "Python"],
  ["requirements.txt", "Python"],
  ["setup.py", "Python"],
  ["go.mod", "Go"],
  ["Cargo.toml", "Rust"],
  ["pom.xml", "Java"],
  ["build.gradle", "Java"],
  ["build.gradle.kts", "Java"],
];

export function isTsconfigFileName(lowerName: string): boolean {
  return lowerName === "tsconfig.json" || /^tsconfig\.[^./]+\.json$/u.test(lowerName);
}

export function isVeritheonConfigFileName(lowerName: string): boolean {
  return (VERITHEON_CONFIG_FILE_NAMES as readonly string[]).includes(lowerName);
}

/** @deprecated Use isVeritheonConfigFileName. */
export const isProofrailConfigFileName = isVeritheonConfigFileName;

export function isKnownProjectFileName(name: string): boolean {
  const lower = name.toLowerCase();
  if (isTsconfigFileName(lower) || isVeritheonConfigFileName(lower)) {
    return true;
  }
  if (
    ESLINT_CONFIG_FILES.includes(lower) ||
    VITEST_CONFIG_FILES.includes(lower) ||
    JEST_CONFIG_FILES.includes(lower) ||
    PRETTIER_CONFIG_FILES.includes(lower)
  ) {
    return true;
  }
  const known = new Set<string>([
    "package.json",
    "pnpm-lock.yaml",
    "package-lock.json",
    "yarn.lock",
    "bun.lockb",
    "bun.lock",
    ...UNSUPPORTED_MANIFESTS.map(([file]) => file),
  ]);
  return known.has(lower) || lower.endsWith(".csproj") || lower.endsWith(".sln");
}

class CapabilityBuilder {
  readonly capabilities = new Map<string, DetectedCapability>();

  add(
    id: string,
    kind: CapabilityKind,
    name: string,
    confidence: DetectionConfidence,
    evidence: DetectionEvidence,
  ): void {
    const existing = this.capabilities.get(id);
    if (existing === undefined) {
      this.capabilities.set(id, { id, kind, name, confidence, evidence: [evidence] });
      return;
    }
    if (CONFIDENCE_RANK[confidence] > CONFIDENCE_RANK[existing.confidence]) {
      existing.confidence = confidence;
    }
    const duplicate = existing.evidence.some(
      (entry) =>
        entry.source === evidence.source &&
        entry.detail === evidence.detail &&
        entry.kind === evidence.kind,
    );
    if (!duplicate) {
      existing.evidence.push(evidence);
    }
  }

  has(id: string): boolean {
    return this.capabilities.has(id);
  }
}

export function detectCapabilities(input: DetectorInput): DetectorOutput {
  const byLowerName = new Map<string, string>();
  for (const name of input.fileNames) {
    byLowerName.set(name.toLowerCase(), name);
  }
  const actualName = (lowerName: string): string | undefined => byLowerName.get(lowerName);
  const hasFile = (lowerName: string): boolean => byLowerName.has(lowerName);
  const hasAnyFile = (lowerNames: readonly string[]): string | undefined => {
    for (const lowerName of lowerNames) {
      const actual = actualName(lowerName);
      if (actual !== undefined) {
        return actual;
      }
    }
    return undefined;
  };

  const packageJson = input.packageJson;
  const dependencies = packageJson?.dependencies ?? new Set<string>();
  const builder = new CapabilityBuilder();
  const diagnostics: InspectionDiagnostic[] = [];
  const manifests: string[] = [];

  const packageJsonName = actualName("package.json");
  if (packageJsonName !== undefined) {
    manifests.push(packageJsonName);
  }
  if (packageJsonName !== undefined && packageJson !== null) {
    builder.add("node", "runtime", "Node.js", "medium", {
      source: packageJsonName,
      kind: "file-present",
      detail: "Node.js package manifest present at the project root",
    });
    if (packageJson?.hasNodeEngine === true) {
      builder.add("node", "runtime", "Node.js", "medium", {
        source: packageJsonName,
        kind: "manifest-field",
        detail: 'package.json "engines.node" declared',
      });
    }
  }

  const tsconfigName = input.fileNames.find((name) => isTsconfigFileName(name.toLowerCase()));
  const hasTypeScriptDependency = dependencies.has("typescript");
  if (tsconfigName !== undefined && hasTypeScriptDependency) {
    builder.add("typescript", "language", "TypeScript", "high", {
      source: tsconfigName,
      kind: "file-present",
      detail: "TypeScript configuration present at the project root",
    });
    builder.add("typescript", "language", "TypeScript", "high", {
      source: "package.json",
      kind: "dependency",
      detail: 'Dependency "typescript" declared in package.json',
    });
  } else if (tsconfigName !== undefined) {
    builder.add("typescript", "language", "TypeScript", "medium", {
      source: tsconfigName,
      kind: "file-present",
      detail: "TypeScript configuration present at the project root",
    });
    diagnostics.push({
      severity: "info",
      code: "typescript-config-without-dependency",
      source: tsconfigName,
      message: "TypeScript configuration found without a declared typescript dependency",
    });
  } else if (hasTypeScriptDependency) {
    builder.add("typescript", "language", "TypeScript", "medium", {
      source: "package.json",
      kind: "dependency",
      detail: 'Dependency "typescript" declared in package.json',
    });
  }

  const hasBuildScript = packageJson?.scriptNames.has("build") === true;
  if (tsconfigName !== undefined && builder.has("typescript")) {
    builder.add("build", "tool", "Build", hasTypeScriptDependency ? "high" : "medium", {
      source: tsconfigName,
      kind: "file-present",
      detail: "TypeScript configuration present at the project root",
    });
  }
  if (hasBuildScript) {
    builder.add(
      "build",
      "tool",
      "Build",
      tsconfigName !== undefined && hasTypeScriptDependency ? "high" : "medium",
      {
        source: "package.json",
        kind: "script-present",
        detail:
          'package.json script "build" present (script content is never executed by inspection)',
      },
    );
  }

  const eslintConfigName = hasAnyFile(ESLINT_CONFIG_FILES);
  const hasEslintDependency = dependencies.has("eslint");
  if (eslintConfigName !== undefined || hasEslintDependency) {
    const confidence: DetectionConfidence =
      eslintConfigName !== undefined && hasEslintDependency ? "high" : "medium";
    if (eslintConfigName !== undefined) {
      builder.add("eslint", "tool", "ESLint", confidence, {
        source: eslintConfigName,
        kind: "file-present",
        detail: "ESLint configuration present at the project root",
      });
    }
    if (hasEslintDependency) {
      builder.add("eslint", "tool", "ESLint", confidence, {
        source: "package.json",
        kind: "dependency",
        detail: 'Dependency "eslint" declared in package.json',
      });
    }
  }

  const vitestConfigName = hasAnyFile(VITEST_CONFIG_FILES);
  const hasVitestDependency = dependencies.has("vitest");
  if (vitestConfigName !== undefined || hasVitestDependency) {
    const confidence: DetectionConfidence =
      vitestConfigName !== undefined && hasVitestDependency ? "high" : "medium";
    if (vitestConfigName !== undefined) {
      builder.add("vitest", "tool", "Vitest", confidence, {
        source: vitestConfigName,
        kind: "file-present",
        detail: "Vitest configuration present at the project root",
      });
    }
    if (hasVitestDependency) {
      builder.add("vitest", "tool", "Vitest", confidence, {
        source: "package.json",
        kind: "dependency",
        detail: 'Dependency "vitest" declared in package.json',
      });
    }
  }

  const jestConfigName = hasAnyFile(JEST_CONFIG_FILES);
  const jestDependency = ["jest", "@jest/core"].find((name) => dependencies.has(name));
  const hasJestConfigKey = packageJson?.hasJestConfigKey === true;
  if (jestConfigName !== undefined || jestDependency !== undefined || hasJestConfigKey) {
    const sources = [
      jestConfigName !== undefined,
      jestDependency !== undefined,
      hasJestConfigKey,
    ].filter(Boolean).length;
    const confidence: DetectionConfidence = sources > 1 ? "high" : "medium";
    if (jestConfigName !== undefined) {
      builder.add("jest", "tool", "Jest", confidence, {
        source: jestConfigName,
        kind: "file-present",
        detail: "Jest configuration present at the project root",
      });
    }
    if (jestDependency !== undefined) {
      builder.add("jest", "tool", "Jest", confidence, {
        source: "package.json",
        kind: "dependency",
        detail: `Dependency "${jestDependency}" declared in package.json`,
      });
    }
    if (hasJestConfigKey) {
      builder.add("jest", "tool", "Jest", confidence, {
        source: "package.json",
        kind: "config-key",
        detail: 'package.json "jest" configuration key present',
      });
    }
  }

  const prettierConfigName = hasAnyFile(PRETTIER_CONFIG_FILES);
  const hasPrettierDependency = dependencies.has("prettier");
  const hasPrettierConfigKey = packageJson?.hasPrettierConfigKey === true;
  if (prettierConfigName !== undefined || hasPrettierDependency || hasPrettierConfigKey) {
    const sources = [
      prettierConfigName !== undefined,
      hasPrettierDependency,
      hasPrettierConfigKey,
    ].filter(Boolean).length;
    const confidence: DetectionConfidence = sources > 1 ? "high" : "medium";
    if (prettierConfigName !== undefined) {
      builder.add("prettier", "tool", "Prettier", confidence, {
        source: prettierConfigName,
        kind: "file-present",
        detail: "Prettier configuration present at the project root",
      });
    }
    if (hasPrettierDependency) {
      builder.add("prettier", "tool", "Prettier", confidence, {
        source: "package.json",
        kind: "dependency",
        detail: 'Dependency "prettier" declared in package.json',
      });
    }
    if (hasPrettierConfigKey) {
      builder.add("prettier", "tool", "Prettier", confidence, {
        source: "package.json",
        kind: "config-key",
        detail: 'package.json "prettier" configuration key present',
      });
    }
  }

  const detectedPackageManagers = new Set<string>();
  for (const [lockfile, id, name] of LOCKFILE_PACKAGE_MANAGERS) {
    const lockfileName = actualName(lockfile);
    if (lockfileName !== undefined) {
      detectedPackageManagers.add(id);
      builder.add(id, "package-manager", name, "high", {
        source: lockfileName,
        kind: "file-present",
        detail: `${name} lockfile present at the project root`,
      });
    }
  }
  const declaredPackageManager = packageJson?.packageManager;
  if (declaredPackageManager !== undefined) {
    const id = declaredPackageManager.split("@")[0] ?? "";
    const known = LOCKFILE_PACKAGE_MANAGERS.find(([, candidate]) => candidate === id);
    if (known !== undefined) {
      detectedPackageManagers.add(known[1]);
      builder.add(known[1], "package-manager", known[2], "high", {
        source: "package.json",
        kind: "manifest-field",
        detail: `package.json "packageManager" declares "${declaredPackageManager}"`,
      });
    }
  }
  if (detectedPackageManagers.size > 1) {
    diagnostics.push({
      severity: "warning",
      code: "ambiguous-package-manager",
      message: `Multiple package managers detected (${[...detectedPackageManagers].sort().join(", ")}); the active package manager is ambiguous`,
    });
  }

  for (const [dependency, id, name] of FRAMEWORK_DEPENDENCIES) {
    if (dependencies.has(dependency)) {
      builder.add(id, "framework", name, "medium", {
        source: "package.json",
        kind: "dependency",
        detail: `Dependency "${dependency}" declared in package.json`,
      });
    }
  }

  for (const [dependency, id, name] of DATABASE_DEPENDENCIES) {
    if (dependencies.has(dependency)) {
      builder.add(id, "database", name, "medium", {
        source: "package.json",
        kind: "dependency",
        detail: `Dependency "${dependency}" declared in package.json`,
      });
    }
  }

  const prismaDependency = ["prisma", "@prisma/client"].find((name) => dependencies.has(name));
  if (prismaDependency !== undefined) {
    builder.add("prisma", "tool", "Prisma", "medium", {
      source: "package.json",
      kind: "dependency",
      detail: `Dependency "${prismaDependency}" declared in package.json`,
    });
  }

  const unsupported: string[] = [];
  for (const [fileName, ecosystem] of UNSUPPORTED_MANIFESTS) {
    const actual = actualName(fileName);
    if (actual !== undefined) {
      manifests.push(actual);
      unsupported.push(`${actual} (${ecosystem})`);
    }
  }
  const dotnetManifest = input.fileNames.find((name) => {
    const lower = name.toLowerCase();
    return lower.endsWith(".csproj") || lower.endsWith(".sln");
  });
  if (dotnetManifest !== undefined) {
    manifests.push(dotnetManifest);
    unsupported.push(`${dotnetManifest} (.NET)`);
  }
  if (unsupported.length > 0) {
    diagnostics.push({
      severity: "info",
      code: "unsupported-ecosystem-manifest",
      message: `Unsupported ecosystem manifest(s) detected: ${unsupported.join(", ")}; no checks are recommended for them in this milestone`,
    });
  }

  if (packageJsonName === undefined && unsupported.length === 0 && !hasFile("package.json")) {
    diagnostics.push({
      severity: "warning",
      code: "no-supported-manifest",
      message:
        "No supported project manifest found at the project root; inspection is inconclusive for package-derived capabilities",
    });
  }

  const capabilities = [...builder.capabilities.values()].sort((a, b) => a.id.localeCompare(b.id));
  for (const capability of capabilities) {
    capability.evidence.sort((a, b) =>
      `${a.source}:${a.detail}`.localeCompare(`${b.source}:${b.detail}`),
    );
  }

  return { capabilities, diagnostics, manifests };
}
