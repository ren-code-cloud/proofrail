import { lstat, readdir, stat } from "node:fs/promises";
import { join } from "node:path";

import {
  LEGACY_PLUGIN_MANIFEST_FILE_NAME,
  PLUGIN_MANIFEST_FILE_NAME,
  PLUGIN_MANIFEST_FILE_NAMES,
} from "@veritheon/plugin-sdk";

import { canonicalPath, isWithinDirectory } from "./containment.js";
import type { CandidateSource, DiscoveryRoot, RegistryDiagnostic } from "./types.js";

export interface DiscoveryResult {
  readonly candidates: readonly CandidateSource[];
  readonly diagnostics: readonly RegistryDiagnostic[];
}

function compareCodePoints(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

type ManifestProbe =
  | { readonly kind: "present" }
  | { readonly kind: "absent" }
  | { readonly kind: "error"; readonly error: unknown };

async function probeManifestEntry(probedPath: string): Promise<ManifestProbe> {
  try {
    await lstat(probedPath);
    return { kind: "present" };
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? (error as { readonly code: unknown }).code
        : undefined;
    return code === "ENOENT" ? { kind: "absent" } : { kind: "error", error };
  }
}

function unreadableManifestDiagnostic(probedPath: string, error: unknown): RegistryDiagnostic {
  return {
    code: "unreadable-manifest",
    path: probedPath,
    message: `Cannot inspect plugin manifest "${probedPath}": ${error instanceof Error ? error.message : String(error)}`,
  };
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

      let selectedManifestPath: string | undefined;
      let probeFailed = false;
      for (const fileName of PLUGIN_MANIFEST_FILE_NAMES) {
        const probedPath = join(entryPath, fileName);
        const probe = await probeManifestEntry(probedPath);
        if (probe.kind === "present") {
          selectedManifestPath = probedPath;
          break;
        }
        if (probe.kind === "error") {
          diagnostics.push(unreadableManifestDiagnostic(probedPath, probe.error));
          probeFailed = true;
          break;
        }
      }
      if (probeFailed) {
        continue;
      }
      if (selectedManifestPath === undefined) {
        diagnostics.push({
          code: "missing-manifest",
          path: join(entryPath, PLUGIN_MANIFEST_FILE_NAME),
          message: `Candidate directory "${entryPath}" does not contain ${PLUGIN_MANIFEST_FILE_NAME} or ${LEGACY_PLUGIN_MANIFEST_FILE_NAME}`,
        });
        continue;
      }

      if (selectedManifestPath === join(entryPath, PLUGIN_MANIFEST_FILE_NAME)) {
        const legacyManifestPath = join(entryPath, LEGACY_PLUGIN_MANIFEST_FILE_NAME);
        const legacyProbe = await probeManifestEntry(legacyManifestPath);
        if (legacyProbe.kind === "present") {
          diagnostics.push({
            code: "legacy-manifest-ignored",
            path: legacyManifestPath,
            message: `Legacy plugin manifest "${LEGACY_PLUGIN_MANIFEST_FILE_NAME}" in candidate directory "${entryPath}" is ignored in favor of "${PLUGIN_MANIFEST_FILE_NAME}"`,
          });
        } else if (legacyProbe.kind === "error") {
          diagnostics.push(unreadableManifestDiagnostic(legacyManifestPath, legacyProbe.error));
        }
      } else {
        diagnostics.push({
          code: "deprecated-manifest-filename",
          path: selectedManifestPath,
          message: `Plugin manifest file "${LEGACY_PLUGIN_MANIFEST_FILE_NAME}" in candidate directory "${entryPath}" is deprecated; rename it to "${PLUGIN_MANIFEST_FILE_NAME}"`,
        });
      }

      candidates.push({
        rootKind: root.kind,
        discoveryRoot: root.path,
        pluginRoot: entryPath,
        manifestPath: selectedManifestPath,
      });
    }
  }

  return { candidates, diagnostics };
}
