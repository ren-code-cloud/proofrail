import { readFile } from "node:fs/promises";

import { parse as parseYaml, stringify as stringifyYaml } from "yaml";

import {
  ProofrailConfigError,
  proofrailConfigSchema,
  toConfigValidationIssues,
  validateProofrailConfigValue,
  type ConfigValidationIssue,
  type ProofrailConfig,
} from "./schema.js";

export type ParseProofrailConfigResult =
  { success: true; config: ProofrailConfig } | { success: false; issues: ConfigValidationIssue[] };

export type LoadProofrailConfigResult = ParseProofrailConfigResult;

function failure(code: string, message: string): ParseProofrailConfigResult {
  return { success: false, issues: [{ code, path: "", message }] };
}

export function parseProofrailConfigYaml(text: string): ParseProofrailConfigResult {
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

  return validateProofrailConfigValue(parsed);
}

export async function loadProofrailConfigFile(path: string): Promise<LoadProofrailConfigResult> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return failure("unreadable-file", `Cannot read configuration file "${path}": ${detail}`);
  }
  return parseProofrailConfigYaml(text);
}

export function serializeProofrailConfig(value: unknown): string {
  const result = proofrailConfigSchema.safeParse(value);
  if (!result.success) {
    throw new ProofrailConfigError(toConfigValidationIssues(result.error));
  }
  return stringifyYaml(result.data, { indent: 2, lineWidth: 0 });
}

export function assertValidProofrailConfig(value: unknown): ProofrailConfig {
  const result = validateProofrailConfigValue(value);
  if (!result.success) {
    throw new ProofrailConfigError(result.issues);
  }
  return result.config;
}
