import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";

import {
  validatePluginManifestValue,
  type PluginManifest,
  type ValidationIssue,
} from "@proofrail/plugin-sdk";
import { parse as parseYaml } from "yaml";

import type { RegistryDiagnostic } from "./types.js";

export const MAX_MANIFEST_BYTES = 65_536;
export const MAX_YAML_ALIASES = 100;

export interface ManifestBytes {
  readonly bytes: Uint8Array;
  readonly digest: string;
}

export type ManifestReadResult =
  | { readonly success: true; readonly value: ManifestBytes }
  | { readonly success: false; readonly diagnostics: readonly RegistryDiagnostic[] };

export type ManifestParseResult =
  | {
      readonly success: true;
      readonly manifest: PluginManifest;
      readonly digest: string;
      readonly bytes: Uint8Array;
    }
  | { readonly success: false; readonly diagnostics: readonly RegistryDiagnostic[] };

function diagnostic(code: string, message: string, path = ""): RegistryDiagnostic {
  return { code, path, message };
}

export async function readManifestFile(manifestPath: string): Promise<ManifestReadResult> {
  let stats;
  try {
    stats = await stat(manifestPath);
  } catch (error) {
    return {
      success: false,
      diagnostics: [
        diagnostic(
          "unreadable-file",
          `Cannot read manifest file "${manifestPath}": ${error instanceof Error ? error.message : String(error)}`,
        ),
      ],
    };
  }
  if (!stats.isFile()) {
    return {
      success: false,
      diagnostics: [
        diagnostic(
          "invalid-manifest-file-type",
          `Manifest path "${manifestPath}" is not a regular file`,
        ),
      ],
    };
  }
  if (stats.size > MAX_MANIFEST_BYTES) {
    return {
      success: false,
      diagnostics: [
        diagnostic(
          "manifest-size-exceeded",
          `Manifest size ${stats.size} bytes exceeds the ${MAX_MANIFEST_BYTES}-byte limit`,
        ),
      ],
    };
  }
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await readFile(manifestPath));
  } catch (error) {
    return {
      success: false,
      diagnostics: [
        diagnostic(
          "unreadable-file",
          `Cannot read manifest file "${manifestPath}": ${error instanceof Error ? error.message : String(error)}`,
        ),
      ],
    };
  }
  if (bytes.byteLength > MAX_MANIFEST_BYTES) {
    return {
      success: false,
      diagnostics: [
        diagnostic(
          "manifest-size-exceeded",
          `Manifest size ${bytes.byteLength} bytes exceeds the ${MAX_MANIFEST_BYTES}-byte limit`,
        ),
      ],
    };
  }
  return {
    success: true,
    value: { bytes, digest: createHash("sha256").update(bytes).digest("hex") },
  };
}

export function parseManifestBytes(input: ManifestBytes): ManifestParseResult {
  const text = new TextDecoder().decode(input.bytes);
  if (text.trim() === "") {
    return {
      success: false,
      diagnostics: [diagnostic("invalid-manifest", "Manifest is empty; expected a YAML object")],
    };
  }
  let parsed: unknown;
  try {
    parsed = parseYaml(text, { maxAliasCount: MAX_YAML_ALIASES });
  } catch (error) {
    return {
      success: false,
      diagnostics: [
        diagnostic(
          "invalid-yaml",
          `Invalid YAML: ${error instanceof Error ? (error.message.split("\n")[0] ?? error.message) : String(error)}`,
        ),
      ],
    };
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      success: false,
      diagnostics: [diagnostic("invalid-manifest", "Manifest must be a YAML object")],
    };
  }
  const validated = validatePluginManifestValue(parsed);
  if (!validated.success) {
    const diagnostics: RegistryDiagnostic[] = validated.issues.map((issue: ValidationIssue) => ({
      ...issue,
    }));
    return { success: false, diagnostics };
  }
  return {
    success: true,
    manifest: validated.value,
    digest: input.digest,
    bytes: input.bytes,
  };
}

export async function loadPluginManifest(manifestPath: string): Promise<ManifestParseResult> {
  const read = await readManifestFile(manifestPath);
  if (!read.success) {
    return read;
  }
  return parseManifestBytes(read.value);
}
