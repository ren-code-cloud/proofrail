import { z } from "zod";

export interface ValidationIssue {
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

export function toValidationIssues(error: z.ZodError): ValidationIssue[] {
  return error.issues.map((issue) => ({
    code: issue.code,
    path: formatIssuePath(issue.path),
    message: issue.message,
  }));
}

export function formatValidationIssues(issues: readonly ValidationIssue[]): string[] {
  return issues.map((issue) =>
    issue.path === "" ? issue.message : `${issue.path}: ${issue.message}`,
  );
}

export type ValidationResult<T> =
  { success: true; value: T } | { success: false; issues: ValidationIssue[] };

export function hasControlCharacters(value: string, allowTabAndNewline = false): boolean {
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    if (allowTabAndNewline && (code === 0x09 || code === 0x0a || code === 0x0d)) {
      continue;
    }
    if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) {
      return true;
    }
  }
  return false;
}
