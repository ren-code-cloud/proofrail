import { readFile, readdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";

import {
  PROOFRAIL_CONFIG_ALT_FILE_NAME,
  PROOFRAIL_CONFIG_FILE_NAME,
  VERITHEON_CONFIG_ALT_FILE_NAME,
  VERITHEON_CONFIG_FILE_NAME,
  VERITHEON_CONFIG_FILE_NAMES,
} from "../config/schema.js";
import { detectCapabilities, isKnownProjectFileName } from "./detectors.js";
import { parsePackageJsonText } from "./manifest.js";
import type { GitInspection, InspectionDiagnostic, InspectionReport } from "./types.js";

export class ProjectInspectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProjectInspectionError";
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function errorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : "";
  }
  return "";
}

async function readGitHead(
  projectRoot: string,
  diagnostics: InspectionDiagnostic[],
): Promise<GitInspection> {
  const gitPath = join(projectRoot, ".git");
  let gitStat;
  try {
    gitStat = await stat(gitPath);
  } catch {
    return { detected: false };
  }

  let headPath = join(gitPath, "HEAD");
  if (!gitStat.isDirectory()) {
    let linkText: string;
    try {
      linkText = await readFile(gitPath, "utf8");
    } catch (error) {
      diagnostics.push({
        severity: "warning",
        code: "unreadable-file",
        source: ".git",
        message: `Cannot read .git file: ${errorMessage(error)}`,
      });
      return { detected: true };
    }
    const firstLine = linkText.split(/\r?\n/u)[0] ?? "";
    const match = /^gitdir:\s*(.+)$/u.exec(firstLine.trim());
    if (match?.[1] === undefined) {
      diagnostics.push({
        severity: "warning",
        code: "invalid-git-head",
        source: ".git",
        message: ".git file does not contain a valid gitdir reference; source revision is unknown",
      });
      return { detected: true };
    }
    headPath = resolve(projectRoot, match[1], "HEAD");
  }

  let headText: string;
  try {
    headText = await readFile(headPath, "utf8");
  } catch (error) {
    diagnostics.push({
      severity: "warning",
      code: "unreadable-file",
      source: ".git/HEAD",
      message: `Cannot read Git HEAD: ${errorMessage(error)}`,
    });
    return { detected: true };
  }

  const trimmed = headText.trim();
  const refMatch = /^ref:\s*(refs\/[A-Za-z0-9._/-]+)$/u.exec(trimmed);
  if (refMatch?.[1] !== undefined) {
    return { detected: true, headRef: refMatch[1] };
  }
  if (/^[0-9a-f]{40,64}$/iu.test(trimmed)) {
    return { detected: true, detachedHead: true };
  }
  diagnostics.push({
    severity: "warning",
    code: "invalid-git-head",
    source: ".git/HEAD",
    message: "Git HEAD content is not a recognized ref or revision; source revision is unknown",
  });
  return { detected: true };
}

export async function inspectProject(projectRootInput: string): Promise<InspectionReport> {
  const projectRoot = resolve(projectRootInput);

  let rootStat;
  try {
    rootStat = await stat(projectRoot);
  } catch (error) {
    if (errorCode(error) === "ENOENT" || errorCode(error) === "ENOTDIR") {
      throw new ProjectInspectionError(`Project path does not exist: ${projectRoot}`);
    }
    throw new ProjectInspectionError(
      `Cannot access project path "${projectRoot}": ${errorMessage(error)}`,
    );
  }
  if (!rootStat.isDirectory()) {
    throw new ProjectInspectionError(`Project path is not a directory: ${projectRoot}`);
  }

  let entries;
  try {
    entries = await readdir(projectRoot, { withFileTypes: true });
  } catch (error) {
    throw new ProjectInspectionError(
      `Cannot read project directory "${projectRoot}": ${errorMessage(error)}`,
    );
  }

  const diagnostics: InspectionDiagnostic[] = [];
  const fileNames: string[] = [];
  const seenLowerNames = new Set<string>();

  for (const entry of entries) {
    const lowerName = entry.name.toLowerCase();
    if (seenLowerNames.has(lowerName)) {
      diagnostics.push({
        severity: "warning",
        code: "duplicate-entry-case",
        source: entry.name,
        message: `Duplicate project-root entry differing only by case: ${entry.name}`,
      });
      continue;
    }
    seenLowerNames.add(lowerName);

    if (entry.isDirectory()) {
      if (isKnownProjectFileName(entry.name)) {
        diagnostics.push({
          severity: "warning",
          code: "unreadable-file",
          source: entry.name,
          message: `"${entry.name}" is a directory, expected a file; it was ignored`,
        });
      }
      continue;
    }
    if (entry.isFile() || entry.isSymbolicLink()) {
      fileNames.push(entry.name);
    }
  }

  const veritheonConfigFiles = VERITHEON_CONFIG_FILE_NAMES.flatMap((name) => {
    const actual = fileNames.find((fileName) => fileName.toLowerCase() === name);
    return actual === undefined ? [] : [actual];
  });
  const canonicalNames = new Set<string>([
    VERITHEON_CONFIG_FILE_NAME,
    VERITHEON_CONFIG_ALT_FILE_NAME,
  ]);
  const legacyReplacement = new Map<string, string>([
    [PROOFRAIL_CONFIG_FILE_NAME, VERITHEON_CONFIG_FILE_NAME],
    [PROOFRAIL_CONFIG_ALT_FILE_NAME, VERITHEON_CONFIG_ALT_FILE_NAME],
  ]);
  const hasCanonicalConfig = veritheonConfigFiles.some((name) =>
    canonicalNames.has(name.toLowerCase()),
  );
  const firstConfigFile = veritheonConfigFiles[0];
  for (const name of veritheonConfigFiles) {
    const replacement = legacyReplacement.get(name.toLowerCase());
    if (replacement === undefined) {
      continue;
    }
    if (hasCanonicalConfig && firstConfigFile !== undefined) {
      diagnostics.push({
        severity: "warning",
        code: "legacy-config-ignored",
        source: name,
        message: `Legacy configuration file "${name}" is ignored in favor of "${firstConfigFile}"; remove "${name}" to silence this warning`,
      });
    } else {
      diagnostics.push({
        severity: "warning",
        code: "deprecated-config-filename",
        source: name,
        message: `Configuration file "${name}" is deprecated; rename it to "${replacement}"`,
      });
    }
  }

  let packageJsonSummary = null;
  const packageJsonName = fileNames.find((name) => name.toLowerCase() === "package.json");
  if (packageJsonName !== undefined) {
    try {
      const text = await readFile(join(projectRoot, packageJsonName), "utf8");
      const outcome = parsePackageJsonText(text);
      packageJsonSummary = outcome.summary;
      diagnostics.push(...outcome.diagnostics);
    } catch (error) {
      diagnostics.push({
        severity: "warning",
        code: "unreadable-file",
        source: packageJsonName,
        message: `Cannot read package.json: ${errorMessage(error)}`,
      });
    }
  }

  const git = await readGitHead(projectRoot, diagnostics);
  const detected = detectCapabilities({ fileNames, packageJson: packageJsonSummary });
  diagnostics.push(...detected.diagnostics);

  return {
    projectRoot,
    manifests: detected.manifests,
    capabilities: detected.capabilities,
    diagnostics,
    git,
    veritheonConfigFiles,
    proofrailConfigFiles: veritheonConfigFiles,
  };
}
