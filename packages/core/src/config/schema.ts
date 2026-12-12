import { z } from "zod";

export const VERITHEON_CONFIG_VERSION = 1;

/** @deprecated Use VERITHEON_CONFIG_VERSION. */
export const PROOFRAIL_CONFIG_VERSION = VERITHEON_CONFIG_VERSION;
export const VERITHEON_CONFIG_FILE_NAME = "veritheon.yaml";
export const VERITHEON_CONFIG_ALT_FILE_NAME = "veritheon.yml";
/** Legacy file name, still recognized for discovery and loading. */
export const PROOFRAIL_CONFIG_FILE_NAME = "proofrail.yaml";
/** Legacy file name, still recognized for discovery and loading. */
export const PROOFRAIL_CONFIG_ALT_FILE_NAME = "proofrail.yml";
/** All recognized configuration file names in canonical precedence order. */
export const VERITHEON_CONFIG_FILE_NAMES = [
  VERITHEON_CONFIG_FILE_NAME,
  VERITHEON_CONFIG_ALT_FILE_NAME,
  PROOFRAIL_CONFIG_FILE_NAME,
  PROOFRAIL_CONFIG_ALT_FILE_NAME,
] as const;

export const VERIFICATION_PROFILES = ["basic", "standard", "strict", "custom"] as const;
export type VerificationProfile = (typeof VERIFICATION_PROFILES)[number];
export type VeritheonProfile = VerificationProfile;

/** @deprecated Use VeritheonProfile. */
export type ProofrailProfile = VeritheonProfile;

export const VERIFICATION_CHECK_IDS = [
  "lint",
  "typecheck",
  "unit-tests",
  "build",
  "format-check",
] as const;
export type VerificationCheckId = (typeof VERIFICATION_CHECK_IDS)[number];

const checkIdSchema = z.enum(VERIFICATION_CHECK_IDS, {
  error: (issue) =>
    `Unknown check ${JSON.stringify(issue.input)}; expected one of: ${VERIFICATION_CHECK_IDS.join(", ")}`,
});

function duplicateIssues(
  checks: readonly string[],
  listName: "required" | "optional",
  ctx: z.RefinementCtx,
): void {
  const seen = new Set<string>();
  for (const check of checks) {
    if (seen.has(check)) {
      ctx.addIssue({
        code: "custom",
        path: ["verification", listName],
        message: `Duplicate check "${check}" in verification.${listName}`,
      });
    }
    seen.add(check);
  }
}

export const veritheonConfigSchema = z
  .strictObject({
    version: z.literal(VERITHEON_CONFIG_VERSION, {
      error: (issue) =>
        issue.input === undefined
          ? `Missing configuration version; required; expected ${VERITHEON_CONFIG_VERSION}`
          : `Unsupported configuration version ${JSON.stringify(issue.input)}; expected ${VERITHEON_CONFIG_VERSION}`,
    }),
    profile: z.enum(VERIFICATION_PROFILES).default("standard"),
    verification: z.strictObject({
      required: z.array(checkIdSchema).default([]),
      optional: z.array(checkIdSchema).default([]),
    }),
  })
  .superRefine((config, ctx) => {
    duplicateIssues(config.verification.required, "required", ctx);
    duplicateIssues(config.verification.optional, "optional", ctx);
    for (const check of config.verification.required) {
      if (config.verification.optional.includes(check)) {
        ctx.addIssue({
          code: "custom",
          path: ["verification", "optional"],
          message: `Check "${check}" cannot be both required and optional`,
        });
      }
    }
  });

/** @deprecated Use veritheonConfigSchema. */
export const proofrailConfigSchema = veritheonConfigSchema;

export type VeritheonConfig = z.infer<typeof veritheonConfigSchema>;
export type VeritheonVerificationConfig = VeritheonConfig["verification"];

/** @deprecated Use VeritheonConfig. */
export type ProofrailConfig = VeritheonConfig;

/** @deprecated Use VeritheonVerificationConfig. */
export type ProofrailVerificationConfig = VeritheonVerificationConfig;

export interface ConfigValidationIssue {
  code: string;
  path: string;
  message: string;
}

export function formatIssuePath(path: readonly PropertyKey[]): string {
  let formatted = "";
  for (const segment of path) {
    if (typeof segment === "number") {
      formatted += `[${segment}]`;
    } else {
      formatted += formatted === "" ? String(segment) : `.${String(segment)}`;
    }
  }
  return formatted;
}

export function toConfigValidationIssues(error: z.ZodError): ConfigValidationIssue[] {
  return error.issues.map((issue) => ({
    code: issue.code,
    path: formatIssuePath(issue.path),
    message: issue.message,
  }));
}

export function formatConfigValidationIssues(issues: readonly ConfigValidationIssue[]): string[] {
  return issues.map((issue) =>
    issue.path === "" ? issue.message : `${issue.path}: ${issue.message}`,
  );
}

export function validateVeritheonConfigValue(
  value: unknown,
):
  { success: true; config: VeritheonConfig } | { success: false; issues: ConfigValidationIssue[] } {
  const result = veritheonConfigSchema.safeParse(value);
  if (result.success) {
    return { success: true, config: result.data };
  }
  return { success: false, issues: toConfigValidationIssues(result.error) };
}

/** @deprecated Use validateVeritheonConfigValue. */
export const validateProofrailConfigValue = validateVeritheonConfigValue;

export class VeritheonConfigError extends Error {
  readonly issues: ConfigValidationIssue[];

  constructor(issues: readonly ConfigValidationIssue[]) {
    super(formatConfigValidationIssues(issues).join("; "));
    this.name = "ProofrailConfigError";
    this.issues = [...issues];
  }
}

/** @deprecated Use VeritheonConfigError. */
export const ProofrailConfigError = VeritheonConfigError;
