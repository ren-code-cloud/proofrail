import {
  parseStrictVersion,
  pluginIdSchema,
  type ValidationIssue,
  type ValidationResult,
} from "@veritheon/plugin-sdk";

import type { ApprovalPolicySnapshot } from "./types.js";

const SHA256_PATTERN = /^[0-9a-f]{64}$/u;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unknownKeyIssues(
  value: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  issues: ValidationIssue[],
): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      issues.push({
        code: "invalid-snapshot",
        path: path === "" ? key : `${path}.${key}`,
        message: `Unknown snapshot field "${key}"`,
      });
    }
  }
}

function validatePluginIdentity(
  record: Record<string, unknown>,
  path: string,
  issues: ValidationIssue[],
): { pluginId?: string; pluginVersion?: string } {
  let pluginId: string | undefined;
  let pluginVersion: string | undefined;
  const idValue = record["pluginId"];
  if (typeof idValue === "string" && pluginIdSchema.safeParse(idValue).success) {
    pluginId = idValue;
  } else {
    issues.push({
      code: "invalid-plugin-id",
      path: `${path}.pluginId`,
      message: "Plugin ID must be a valid lowercase reverse-domain identifier",
    });
  }
  const versionValue = record["pluginVersion"];
  if (typeof versionValue === "string" && parseStrictVersion(versionValue) !== undefined) {
    pluginVersion = versionValue;
  } else {
    issues.push({
      code: "invalid-plugin-version",
      path: `${path}.pluginVersion`,
      message: "Plugin version must be strict MAJOR.MINOR.PATCH with safe numeric components",
    });
  }
  return {
    ...(pluginId !== undefined ? { pluginId } : {}),
    ...(pluginVersion !== undefined ? { pluginVersion } : {}),
  };
}

export function validateApprovalPolicySnapshot(
  value: unknown,
): ValidationResult<ApprovalPolicySnapshot> {
  const issues: ValidationIssue[] = [];
  if (!isPlainObject(value)) {
    return {
      success: false,
      issues: [
        {
          code: "invalid-snapshot",
          path: "",
          message: "Approval policy snapshot must be an object with approvals and disabledPlugins",
        },
      ],
    };
  }
  unknownKeyIssues(value, ["approvals", "disabledPlugins"], "", issues);

  const approvalsValue = value["approvals"];
  const disabledValue = value["disabledPlugins"];
  if (!Array.isArray(approvalsValue)) {
    issues.push({
      code: "invalid-snapshot",
      path: "approvals",
      message: "Snapshot approvals field is required and must be an array",
    });
  }
  if (!Array.isArray(disabledValue)) {
    issues.push({
      code: "invalid-snapshot",
      path: "disabledPlugins",
      message: "Snapshot disabledPlugins field is required and must be an array",
    });
  }
  if (issues.length > 0) {
    return { success: false, issues };
  }

  const approvals: ApprovalPolicySnapshot["approvals"][number][] = [];
  const seenApprovals = new Set<string>();
  (approvalsValue as unknown[]).forEach((entry, index) => {
    const path = `approvals[${index}]`;
    if (!isPlainObject(entry)) {
      issues.push({
        code: "invalid-approval-record",
        path,
        message: "Approval record must be an object",
      });
      return;
    }
    unknownKeyIssues(
      entry,
      ["pluginId", "pluginVersion", "manifestDigest", "authority"],
      path,
      issues,
    );
    const identity = validatePluginIdentity(entry, path, issues);

    const digest = entry["manifestDigest"];
    const digestValid = typeof digest === "string" && SHA256_PATTERN.test(digest);
    if (!digestValid) {
      issues.push({
        code: "invalid-manifest-digest",
        path: `${path}.manifestDigest`,
        message:
          "Manifest digest must be exactly 64 lowercase hexadecimal characters with no prefix",
      });
    }

    const authorityValue = entry["authority"];
    let authority: { kind: "user" | "organization"; id: string } | undefined;
    if (!isPlainObject(authorityValue)) {
      issues.push({
        code: "missing-authority-provenance",
        path: `${path}.authority`,
        message: "Approval record authority provenance is required",
      });
    } else {
      unknownKeyIssues(authorityValue, ["kind", "id"], `${path}.authority`, issues);
      const kind = authorityValue["kind"];
      const id = authorityValue["id"];
      if (kind !== "user" && kind !== "organization") {
        issues.push({
          code: "invalid-authority-provenance",
          path: `${path}.authority.kind`,
          message: 'Authority kind must be "user" or "organization"',
        });
      }
      if (typeof id !== "string" || id.trim() === "") {
        issues.push({
          code: "invalid-authority-provenance",
          path: `${path}.authority.id`,
          message: "Authority id must be a non-empty string",
        });
      }
      if (
        (kind === "user" || kind === "organization") &&
        typeof id === "string" &&
        id.trim() !== ""
      ) {
        authority = { kind, id };
      }
    }

    if (
      identity.pluginId !== undefined &&
      identity.pluginVersion !== undefined &&
      digestValid &&
      authority !== undefined
    ) {
      const tuple = `${identity.pluginId}@${identity.pluginVersion}#${digest as string}`;
      if (seenApprovals.has(tuple)) {
        issues.push({
          code: "duplicate-approval",
          path,
          message: `Duplicate approval tuple for ${identity.pluginId}@${identity.pluginVersion}`,
        });
        return;
      }
      seenApprovals.add(tuple);
      approvals.push({
        pluginId: identity.pluginId,
        pluginVersion: identity.pluginVersion,
        manifestDigest: digest as string,
        authority,
      });
    }
  });

  const disabledPlugins: ApprovalPolicySnapshot["disabledPlugins"][number][] = [];
  const seenDisabled = new Set<string>();
  (disabledValue as unknown[]).forEach((entry, index) => {
    const path = `disabledPlugins[${index}]`;
    if (!isPlainObject(entry)) {
      issues.push({
        code: "invalid-disabled-entry",
        path,
        message: "Disabled plugin entry must be an object",
      });
      return;
    }
    unknownKeyIssues(entry, ["pluginId", "pluginVersion"], path, issues);
    const identity = validatePluginIdentity(entry, path, issues);
    if (identity.pluginId === undefined || identity.pluginVersion === undefined) {
      return;
    }
    const key = `${identity.pluginId}@${identity.pluginVersion}`;
    if (seenDisabled.has(key)) {
      issues.push({
        code: "duplicate-disabled-plugin",
        path,
        message: `Duplicate disabled entry for ${key}`,
      });
      return;
    }
    seenDisabled.add(key);
    disabledPlugins.push({ pluginId: identity.pluginId, pluginVersion: identity.pluginVersion });
  });

  if (issues.length > 0) {
    return { success: false, issues };
  }
  return { success: true, value: { approvals, disabledPlugins } };
}
