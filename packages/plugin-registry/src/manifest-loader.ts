import { createHash } from "node:crypto";
import { open, stat, type FileHandle } from "node:fs/promises";

import {
  validatePluginManifestValue,
  type PluginManifest,
  type ValidationIssue,
} from "@veritheon/plugin-sdk";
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

export async function readBoundedBytes(
  handle: FileHandle,
  limit: number,
): Promise<{ readonly exceeded: false; readonly bytes: Buffer } | { readonly exceeded: true }> {
  const chunks: Buffer[] = [];
  let total = 0;
  const buffer = Buffer.alloc(4096);
  for (;;) {
    const allowed = limit + 1 - total;
    if (allowed <= 1 && total > limit) {
      return { exceeded: true };
    }
    const toRead = Math.min(buffer.length, Math.max(allowed, 1));
    const { bytesRead } = await handle.read(buffer, 0, toRead, null);
    if (bytesRead === 0) {
      break;
    }
    total += bytesRead;
    if (total > limit) {
      return { exceeded: true };
    }
    chunks.push(Buffer.from(buffer.subarray(0, bytesRead)));
  }
  return { exceeded: false, bytes: Buffer.concat(chunks, total) };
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
  let handle: FileHandle;
  try {
    handle = await open(manifestPath, "r");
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
  try {
    const handleStats = await handle.stat();
    if (!handleStats.isFile()) {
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
    const bounded = await readBoundedBytes(handle, MAX_MANIFEST_BYTES);
    if (bounded.exceeded) {
      return {
        success: false,
        diagnostics: [
          diagnostic(
            "manifest-size-exceeded",
            `Manifest size exceeds the ${MAX_MANIFEST_BYTES}-byte limit`,
          ),
        ],
      };
    }
    const bytes = new Uint8Array(bounded.bytes);
    return {
      success: true,
      value: { bytes, digest: createHash("sha256").update(bytes).digest("hex") },
    };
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
  } finally {
    await handle.close().catch(() => undefined);
  }
}

export function parseManifestBytes(input: ManifestBytes): ManifestParseResult {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(input.bytes);
  } catch {
    return {
      success: false,
      diagnostics: [diagnostic("invalid-encoding", "Manifest is not valid UTF-8")],
    };
  }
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
  const bytesCopy = new Uint8Array(input.bytes);
  return {
    success: true,
    manifest: validated.value,
    digest: createHash("sha256").update(bytesCopy).digest("hex"),
    bytes: bytesCopy,
  };
}

export async function loadPluginManifest(manifestPath: string): Promise<ManifestParseResult> {
  const read = await readManifestFile(manifestPath);
  if (!read.success) {
    return read;
  }
  return parseManifestBytes(read.value);
}
