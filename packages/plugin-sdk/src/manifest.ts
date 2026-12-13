import { z } from "zod";

import {
  hasConfigurationSchemaExtension,
  hasEntrypointExtension,
  isSafeRelativePosixPath,
} from "./paths.js";
import { parseStrictVersion, parseVersionRange } from "./version.js";
import { hasControlCharacters, toValidationIssues, type ValidationResult } from "./validation.js";

export const PLUGIN_MANIFEST_FILE_NAME = "veritheon.plugin.yaml";
/** Legacy file name, still recognized for discovery and loading. */
export const LEGACY_PLUGIN_MANIFEST_FILE_NAME = "proofrail.plugin.yaml";
/** All recognized plugin manifest file names in canonical precedence order. */
export const PLUGIN_MANIFEST_FILE_NAMES = [
  PLUGIN_MANIFEST_FILE_NAME,
  LEGACY_PLUGIN_MANIFEST_FILE_NAME,
] as const;
export const PLUGIN_MANIFEST_VERSION = 1;

export const PLUGIN_PERMISSIONS = [
  "filesystem.read-project",
  "filesystem.write-artifacts",
  "process.spawn",
  "network.access",
] as const;
export type PluginPermission = (typeof PLUGIN_PERMISSIONS)[number];

export const SUPPORTED_OPERATING_SYSTEMS = ["windows", "linux", "macos"] as const;
export type SupportedOperatingSystem = (typeof SUPPORTED_OPERATING_SYSTEMS)[number];

export const PLUGIN_ENTRYPOINT_KINDS = ["node-process"] as const;
export type PluginEntrypointKind = (typeof PLUGIN_ENTRYPOINT_KINDS)[number];

const PLUGIN_ID_PATTERN =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/u;
const CHECK_ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;

export const pluginIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(
    PLUGIN_ID_PATTERN,
    "Plugin ID must be a lowercase reverse-domain identifier with at least two labels",
  );

export const pluginVersionSchema = z
  .string()
  .refine((value) => parseStrictVersion(value) !== undefined, {
    error:
      "Plugin version must be strict MAJOR.MINOR.PATCH without prerelease or build metadata and with safe numeric components",
  });

export const compatibilityRangeSchema = z
  .string()
  .min(1)
  .max(64)
  .refine((value) => parseVersionRange(value) !== undefined, {
    error: "Compatibility range must be an exact version or a caret range",
  });

export const checkIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(CHECK_ID_PATTERN, "Check ID must be lowercase kebab-case starting with a letter");

function duplicateIssues<T>(
  values: readonly T[],
  path: readonly PropertyKey[],
  label: string,
  ctx: z.RefinementCtx,
): void {
  const seen = new Set<T>();
  for (const value of values) {
    if (seen.has(value)) {
      ctx.addIssue({
        code: "custom",
        path: [...path],
        message: `${label} "${String(value)}" is duplicated`,
      });
    }
    seen.add(value);
  }
}

function boundedText(max: number, label: string, allowTabAndNewline = false) {
  return z
    .string()
    .min(1)
    .max(max)
    .refine((value) => !hasControlCharacters(value, allowTabAndNewline), {
      error: `${label} must not contain control characters`,
    });
}

const httpsUrlSchema = z
  .string()
  .min(1)
  .max(512)
  .refine((value) => !hasControlCharacters(value), {
    error: "Publisher URL must not contain control characters",
  })
  .refine(
    (value) => {
      try {
        const url = new URL(value);
        return url.protocol === "https:" && url.username === "" && url.password === "";
      } catch {
        return false;
      }
    },
    { error: "Publisher URL must be a valid HTTPS URL without embedded credentials" },
  );

const entryPointPathSchema = z
  .string()
  .refine((value) => isSafeRelativePosixPath(value) && hasEntrypointExtension(value), {
    error: "Entrypoint path must be a safe relative POSIX path ending in .js, .mjs, or .cjs",
  });

const configurationSchemaPathSchema = z
  .string()
  .refine((value) => isSafeRelativePosixPath(value) && hasConfigurationSchemaExtension(value), {
    error: "Configuration schema path must be a safe relative POSIX path ending in .json",
  });

export const pluginManifestSchema = z
  .strictObject({
    manifestVersion: z.literal(PLUGIN_MANIFEST_VERSION, {
      error: (issue) =>
        issue.input === undefined
          ? `Missing manifest version; required; expected ${PLUGIN_MANIFEST_VERSION}`
          : `Unsupported manifest version ${JSON.stringify(issue.input)}; expected ${PLUGIN_MANIFEST_VERSION}`,
    }),
    id: pluginIdSchema,
    name: boundedText(128, "Plugin name").refine((value) => value.trim() !== "", {
      error: "Plugin name must be non-empty after trimming",
    }),
    description: boundedText(1024, "Plugin description", true).optional(),
    publisher: z.strictObject({
      name: boundedText(128, "Publisher name").refine((value) => value.trim() !== "", {
        error: "Publisher name must be non-empty after trimming",
      }),
      url: httpsUrlSchema.optional(),
    }),
    version: pluginVersionSchema,
    compatibility: z.strictObject({
      contractVersion: compatibilityRangeSchema,
      coreVersion: compatibilityRangeSchema,
    }),
    entryPoint: z.strictObject({
      kind: z.enum(PLUGIN_ENTRYPOINT_KINDS),
      path: entryPointPathSchema,
    }),
    providesChecks: z.array(checkIdSchema).min(1).max(32),
    permissions: z.array(z.enum(PLUGIN_PERMISSIONS)).max(4).optional(),
    supportedOperatingSystems: z.array(z.enum(SUPPORTED_OPERATING_SYSTEMS)).max(3).optional(),
    configuration: z
      .strictObject({
        schemaPath: configurationSchemaPathSchema,
      })
      .optional(),
  })
  .superRefine((manifest, ctx) => {
    duplicateIssues(manifest.providesChecks, ["providesChecks"], "Check ID", ctx);
    if (manifest.permissions !== undefined) {
      duplicateIssues(manifest.permissions, ["permissions"], "Permission", ctx);
    }
    if (manifest.supportedOperatingSystems !== undefined) {
      duplicateIssues(
        manifest.supportedOperatingSystems,
        ["supportedOperatingSystems"],
        "Operating system",
        ctx,
      );
    }
  });

export type PluginManifest = z.infer<typeof pluginManifestSchema>;
export type PluginPublisher = PluginManifest["publisher"];
export type PluginCompatibility = PluginManifest["compatibility"];
export type PluginEntryPoint = PluginManifest["entryPoint"];

export function validatePluginManifestValue(value: unknown): ValidationResult<PluginManifest> {
  const result = pluginManifestSchema.safeParse(value);
  if (result.success) {
    return { success: true, value: result.data };
  }
  return { success: false, issues: toValidationIssues(result.error) };
}
