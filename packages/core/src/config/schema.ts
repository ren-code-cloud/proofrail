import { z } from "zod";

export const PROOFRAIL_CONFIG_VERSION = 1;
export const PROOFRAIL_CONFIG_FILE_NAME = "proofrail.yaml";
export const PROOFRAIL_CONFIG_ALT_FILE_NAME = "proofrail.yml";

export const VERIFICATION_PROFILES = ["basic", "standard", "strict", "custom"] as const;
export type VerificationProfile = (typeof VERIFICATION_PROFILES)[number];
export type ProofrailProfile = VerificationProfile;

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

export const proofrailConfigSchema = z
  .strictObject({
    version: z.literal(PROOFRAIL_CONFIG_VERSION, {
      error: (issue) =>
        issue.input === undefined
          ? `Missing configuration version; required; expected ${PROOFRAIL_CONFIG_VERSION}`
          : `Unsupported configuration version ${JSON.stringify(issue.input)}; expected ${PROOFRAIL_CONFIG_VERSION}`,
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

export type ProofrailConfig = z.infer<typeof proofrailConfigSchema>;
export type ProofrailVerificationConfig = ProofrailConfig["verification"];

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

export function validateProofrailConfigValue(
  value: unknown,
):
  { success: true; config: ProofrailConfig } | { success: false; issues: ConfigValidationIssue[] } {
  const result = proofrailConfigSchema.safeParse(value);
  if (result.success) {
    return { success: true, config: result.data };
  }
  return { success: false, issues: toConfigValidationIssues(result.error) };
}

export class ProofrailConfigError extends Error {
  readonly issues: ConfigValidationIssue[];

  constructor(issues: readonly ConfigValidationIssue[]) {
    super(formatConfigValidationIssues(issues).join("; "));
    this.name = "ProofrailConfigError";
    this.issues = [...issues];
  }
}
