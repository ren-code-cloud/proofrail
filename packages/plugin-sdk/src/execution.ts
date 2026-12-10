import { z } from "zod";

import { pluginIdSchema, pluginVersionSchema } from "./manifest.js";
import { isAbsolutePath, isSafeRelativePosixPath } from "./paths.js";
import { CURRENT_PLUGIN_CONTRACT_VERSION } from "./version.js";
import {
  hasControlCharacters,
  toValidationIssues,
  type ValidationIssue,
  type ValidationResult,
} from "./validation.js";

export const PLUGIN_REPORTED_STATUSES = ["passed", "failed", "error", "skipped"] as const;
export type PluginReportedStatus = (typeof PLUGIN_REPORTED_STATUSES)[number];

export const SUPERVISOR_OWNED_STATUSES = ["timeout", "cancelled"] as const;
export type SupervisorOwnedStatus = (typeof SUPERVISOR_OWNED_STATUSES)[number];

export const PLUGIN_EXECUTION_STATUSES = [
  ...PLUGIN_REPORTED_STATUSES,
  ...SUPERVISOR_OWNED_STATUSES,
] as const;
export type PluginExecutionStatus = (typeof PLUGIN_EXECUTION_STATUSES)[number];

export const FINDING_SEVERITIES = ["critical", "high", "medium", "low", "info"] as const;
export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];

export const pluginReportedStatusSchema = z.enum(PLUGIN_REPORTED_STATUSES);
export const executionStatusSchema = z.enum(PLUGIN_EXECUTION_STATUSES);

const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u;
const SHA256_PATTERN = /^[0-9a-f]{64}$/u;

const identifierSchema = (label: string) =>
  z
    .string()
    .min(1)
    .max(128)
    .regex(
      IDENTIFIER_PATTERN,
      `${label} must start alphanumeric and contain only alphanumerics, '.', '_' or '-'`,
    );

const boundedIdSchema = (label: string, max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .refine((value) => !hasControlCharacters(value), {
      error: `${label} must not contain control characters`,
    });

const contractVersionSchema = z.literal(CURRENT_PLUGIN_CONTRACT_VERSION, {
  error: (issue) =>
    `Unsupported contract version ${JSON.stringify(issue.input)}; expected exactly ${CURRENT_PLUGIN_CONTRACT_VERSION}`,
});

const safeRelativePathSchema = z.string().refine((value) => isSafeRelativePosixPath(value), {
  error: "Path must be a safe relative POSIX path",
});

const positiveIntegerSchema = z
  .number()
  .int()
  .min(1)
  .refine((value) => Number.isSafeInteger(value), {
    error: "Value must be a safe positive integer",
  });

export const executionRequestSchema = z.strictObject({
  contractVersion: contractVersionSchema,
  executionId: boundedIdSchema("Execution ID", 128),
  runId: boundedIdSchema("Run ID", 128),
  pluginId: pluginIdSchema,
  pluginVersion: pluginVersionSchema,
  projectPath: boundedIdSchema("Project path", 4096).refine(isAbsolutePath, {
    error: "Project path must be an absolute path",
  }),
  sourceRevision: boundedIdSchema("Source revision", 256).optional(),
  configuration: z.unknown().refine((value) => value !== undefined, {
    error: "Configuration is required and must not be undefined",
  }),
});
export type ExecutionRequest = z.infer<typeof executionRequestSchema>;

export const findingLocationSchema = z
  .strictObject({
    path: safeRelativePathSchema,
    line: positiveIntegerSchema.optional(),
    column: positiveIntegerSchema.optional(),
  })
  .superRefine((location, ctx) => {
    if (location.column !== undefined && location.line === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["column"],
        message: "Finding column must not be supplied without line",
      });
    }
  });
export type FindingLocation = z.infer<typeof findingLocationSchema>;

export const findingSchema = z.strictObject({
  id: identifierSchema("Finding ID"),
  severity: z.enum(FINDING_SEVERITIES),
  message: z.string().min(1).max(4096),
  ruleId: z.string().min(1).max(128).optional(),
  location: findingLocationSchema.optional(),
  evidenceRef: identifierSchema("Evidence reference").optional(),
});
export type Finding = z.infer<typeof findingSchema>;

export const pluginDiagnosticSchema = z.strictObject({
  code: identifierSchema("Diagnostic code"),
  message: z.string().min(1).max(4096),
});
export type PluginDiagnostic = z.infer<typeof pluginDiagnosticSchema>;

export const artifactReferenceSchema = z.strictObject({
  id: identifierSchema("Artifact ID"),
  kind: z.string().min(1).max(64),
  path: safeRelativePathSchema,
  mediaType: z.string().min(1).max(128).optional(),
  sha256: z
    .string()
    .regex(SHA256_PATTERN, "Artifact sha256 must be exactly 64 lowercase hexadecimal characters")
    .optional(),
});
export type ArtifactReference = z.infer<typeof artifactReferenceSchema>;

export const executionResponseSchema = z
  .strictObject({
    contractVersion: contractVersionSchema,
    pluginId: pluginIdSchema,
    pluginVersion: pluginVersionSchema,
    executionId: boundedIdSchema("Execution ID", 128),
    status: pluginReportedStatusSchema,
    findings: z.array(findingSchema).max(1000),
    diagnostics: z.array(pluginDiagnosticSchema).max(100),
    artifacts: z.array(artifactReferenceSchema).max(100),
    summary: z.string().max(1024).optional(),
  })
  .superRefine((response, ctx) => {
    const findingIds = new Set<string>();
    for (const finding of response.findings) {
      if (findingIds.has(finding.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["findings"],
          message: `Finding ID "${finding.id}" is duplicated`,
        });
      }
      findingIds.add(finding.id);
    }
    const artifactIds = new Set<string>();
    for (const artifact of response.artifacts) {
      if (artifactIds.has(artifact.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["artifacts"],
          message: `Artifact ID "${artifact.id}" is duplicated`,
        });
      }
      artifactIds.add(artifact.id);
    }
    for (const finding of response.findings) {
      if (finding.evidenceRef !== undefined && !artifactIds.has(finding.evidenceRef)) {
        ctx.addIssue({
          code: "custom",
          path: ["findings"],
          message: `Finding "${finding.id}" evidenceRef "${finding.evidenceRef}" does not resolve to an artifact in this response`,
        });
      }
    }
  });
export type ExecutionResponse = z.infer<typeof executionResponseSchema>;

export interface VerificationPlugin {
  execute(request: ExecutionRequest): Promise<ExecutionResponse>;
}

export interface ExpectedExecutionIdentity {
  readonly pluginId: string;
  readonly pluginVersion: string;
  readonly executionId: string;
}

export function validateExecutionRequestValue(value: unknown): ValidationResult<ExecutionRequest> {
  const result = executionRequestSchema.safeParse(value);
  return result.success
    ? { success: true, value: result.data }
    : { success: false, issues: toValidationIssues(result.error) };
}

export function validateExecutionResponseValue(
  value: unknown,
): ValidationResult<ExecutionResponse> {
  const result = executionResponseSchema.safeParse(value);
  return result.success
    ? { success: true, value: result.data }
    : { success: false, issues: toValidationIssues(result.error) };
}

export function validateExecutionResponseForIdentity(
  value: unknown,
  expected: ExpectedExecutionIdentity,
): ValidationResult<ExecutionResponse> {
  const result = validateExecutionResponseValue(value);
  if (!result.success) {
    return result;
  }
  const issues: ValidationIssue[] = [];
  if (result.value.pluginId !== expected.pluginId) {
    issues.push({
      code: "custom",
      path: "pluginId",
      message: `Response pluginId "${result.value.pluginId}" does not match expected "${expected.pluginId}"`,
    });
  }
  if (result.value.pluginVersion !== expected.pluginVersion) {
    issues.push({
      code: "custom",
      path: "pluginVersion",
      message: `Response pluginVersion "${result.value.pluginVersion}" does not match expected "${expected.pluginVersion}"`,
    });
  }
  if (result.value.executionId !== expected.executionId) {
    issues.push({
      code: "custom",
      path: "executionId",
      message: `Response executionId "${result.value.executionId}" does not match expected "${expected.executionId}"`,
    });
  }
  return issues.length === 0 ? result : { success: false, issues };
}
