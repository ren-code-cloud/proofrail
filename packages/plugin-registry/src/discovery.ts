import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";

import { PLUGIN_MANIFEST_FILE_NAME } from "@proofrail/plugin-sdk";

import { canonicalPath, isWithinDirectory } from "./containment.js";
import type { CandidateSource, DiscoveryRoot, RegistryDiagnostic } from "./types.js";

export interface DiscoveryResult {
  readonly candidates: readonly CandidateSource[];
  readonly diagnostics: readonly RegistryDiagnostic[];
}

function compareCodePoints(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export async function discoverCandidates(
  roots: readonly DiscoveryRoot[],
  discoveryFanOutLimit: number,
): Promise<DiscoveryResult> {
  const candidates: CandidateSource[] = [];
  const diagnostics: RegistryDiagnostic[] = [];

  for (const root of roots) {
    let entries;
    try {
      entries = await readdir(root.path, { withFileTypes: true });
    } catch (error) {
      diagnostics.push({
        code: "discovery-root-unreadable",
        path: root.path,
        message: `Cannot read discovery root "${root.path}": ${error instanceof Error ? error.message : String(error)}`,
      });
      continue;
    }
    const rootReal = await canonicalPath(root.path);
    if (rootReal === undefined) {
      diagnostics.push({
        code: "discovery-root-unreadable",
        path: root.path,
        message: `Discovery root "${root.path}" cannot be resolved`,
      });
      continue;
    }
    const rootStats = await stat(rootReal).catch(() => undefined);
    if (rootStats === undefined || !rootStats.isDirectory()) {
      diagnostics.push({
        code: "discovery-root-unreadable",
        path: root.path,
        message: `Discovery root "${root.path}" is not a directory`,
      });
      continue;
    }

    const sorted = [...entries].sort((a, b) => compareCodePoints(a.name, b.name));
    let inspectedDirectories = 0;
    for (const entry of sorted) {
      const entryPath = join(root.path, entry.name);
      let entryStats;
      try {
        entryStats = await stat(entryPath);
      } catch (error) {
        diagnostics.push({
          code: "unreadable-candidate",
          path: entryPath,
          message: `Cannot inspect discovery entry "${entryPath}": ${error instanceof Error ? error.message : String(error)}`,
        });
        continue;
      }
      if (!entryStats.isDirectory()) {
        diagnostics.push({
          code: "non-directory-entry",
          path: entryPath,
          message: `Discovery entry "${entryPath}" is not a directory and was ignored`,
        });
        continue;
      }

      inspectedDirectories += 1;
      if (inspectedDirectories > discoveryFanOutLimit) {
        diagnostics.push({
          code: "discovery-limit-exceeded",
          path: root.path,
          message: `Discovery fan-out limit of ${discoveryFanOutLimit} candidate directories exceeded for root "${root.path}"`,
        });
        break;
      }

      if (entry.name.startsWith(".")) {
        diagnostics.push({
          code: "hidden-directory-skipped",
          path: entryPath,
          message: `Hidden directory "${entryPath}" was skipped during discovery`,
        });
        continue;
      }

      const pluginReal = await canonicalPath(entryPath);
      if (pluginReal === undefined || !isWithinDirectory(pluginReal, rootReal)) {
        diagnostics.push({
          code: "symlink-escape",
          path: entryPath,
          message: `Candidate directory "${entryPath}" resolves outside its discovery root`,
        });
        continue;
      }

      const manifestPath = join(entryPath, PLUGIN_MANIFEST_FILE_NAME);
      const manifestStats = await stat(manifestPath).catch(() => undefined);
      if (manifestStats === undefined) {
        diagnostics.push({
          code: "missing-manifest",
          path: manifestPath,
          message: `Candidate directory "${entryPath}" does not contain ${PLUGIN_MANIFEST_FILE_NAME}`,
        });
        continue;
      }

      candidates.push({
        rootKind: root.kind,
        discoveryRoot: root.path,
        pluginRoot: entryPath,
        manifestPath,
      });
    }
  }

  return { candidates, diagnostics };
}
