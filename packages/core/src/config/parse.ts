import { readFile } from "node:fs/promises";
import { basename } from "node:path";

import { parse as parseYaml, stringify as stringifyYaml } from "yaml";

import {
  PROOFRAIL_CONFIG_ALT_FILE_NAME,
  PROOFRAIL_CONFIG_FILE_NAME,
  VERITHEON_CONFIG_ALT_FILE_NAME,
  VERITHEON_CONFIG_FILE_NAME,
  VeritheonConfigError,
  toConfigValidationIssues,
  validateVeritheonConfigValue,
  veritheonConfigSchema,
  type ConfigValidationIssue,
  type VeritheonConfig,
} from "./schema.js";

export type ParseVeritheonConfigResult =
  { success: true; config: VeritheonConfig } | { success: false; issues: ConfigValidationIssue[] };

/** @deprecated Use ParseVeritheonConfigResult. */
export type ParseProofrailConfigResult = ParseVeritheonConfigResult;

export interface ConfigLoadWarning {
  code: string;
  message: string;
}

export type LoadVeritheonConfigResult =
  | { success: true; config: VeritheonConfig; warnings: ConfigLoadWarning[] }
  | { success: false; issues: ConfigValidationIssue[]; warnings: ConfigLoadWarning[] };

/** @deprecated Use LoadVeritheonConfigResult. */
export type LoadProofrailConfigResult = LoadVeritheonConfigResult;

function warningsForPath(path: string): ConfigLoadWarning[] {
  const name = basename(path);
  const lowerName = name.toLowerCase();
  const canonicalReplacement =
    lowerName === PROOFRAIL_CONFIG_FILE_NAME
      ? VERITHEON_CONFIG_FILE_NAME
      : lowerName === PROOFRAIL_CONFIG_ALT_FILE_NAME
        ? VERITHEON_CONFIG_ALT_FILE_NAME
        : undefined;
  if (canonicalReplacement === undefined) {
    return [];
  }
  return [
    {
      code: "deprecated-config-filename",
      message: `Configuration file "${name}" is deprecated; rename it to "${canonicalReplacement}"`,
    },
  ];
}

function failure(code: string, message: string): ParseVeritheonConfigResult {
  return { success: false, issues: [{ code, path: "", message }] };
}

export function parseVeritheonConfigYaml(text: string): ParseVeritheonConfigResult {
  if (text.trim() === "") {
    return failure(
      "empty",
      "Configuration is empty; expected a YAML object with version, profile, and verification",
    );
  }

  let parsed: unknown;
  try {
    parsed = parseYaml(text, { maxAliasCount: 100 });
  } catch (error) {
    const detail =
      error instanceof Error ? (error.message.split("\n")[0] ?? error.message) : String(error);
    return failure("invalid-yaml", `Invalid YAML: ${detail}`);
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return failure(
      "invalid-yaml",
      "Configuration must be a YAML object with version, profile, and verification",
    );
  }

  return validateVeritheonConfigValue(parsed);
}

/** @deprecated Use parseVeritheonConfigYaml. */
export const parseProofrailConfigYaml = parseVeritheonConfigYaml;

export async function loadVeritheonConfigFile(path: string): Promise<LoadVeritheonConfigResult> {
  const warnings = warningsForPath(path);
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      success: false,
      issues: [
        {
          code: "unreadable-file",
          path: "",
          message: `Cannot read configuration file "${path}": ${detail}`,
        },
      ],
      warnings,
    };
  }
  return { ...parseVeritheonConfigYaml(text), warnings };
}

/** @deprecated Use loadVeritheonConfigFile. */
export const loadProofrailConfigFile = loadVeritheonConfigFile;

export function serializeVeritheonConfig(value: unknown): string {
  const result = veritheonConfigSchema.safeParse(value);
  if (!result.success) {
    throw new VeritheonConfigError(toConfigValidationIssues(result.error));
  }
  return stringifyYaml(result.data, { indent: 2, lineWidth: 0 });
}

/** @deprecated Use serializeVeritheonConfig. */
export const serializeProofrailConfig = serializeVeritheonConfig;

export function assertValidVeritheonConfig(value: unknown): VeritheonConfig {
  const result = validateVeritheonConfigValue(value);
  if (!result.success) {
    throw new VeritheonConfigError(result.issues);
  }
  return result.config;
}

/** @deprecated Use assertValidVeritheonConfig. */
export const assertValidProofrailConfig = assertValidVeritheonConfig;
