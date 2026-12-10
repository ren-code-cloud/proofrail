import {
  CURRENT_PLUGIN_CONTRACT_VERSION,
  SUPPORTED_OPERATING_SYSTEMS,
  formatValidationIssues,
  parseStrictVersion,
  type SupportedOperatingSystem,
  type ValidationIssue,
  type ValidationResult,
} from "@proofrail/plugin-sdk";

import { validateApprovalPolicySnapshot } from "./snapshot.js";
import type { ApprovalPolicySnapshot } from "./types.js";

export const DEFAULT_DISCOVERY_FAN_OUT_LIMIT = 256;

export interface RegistryHostContextInput {
  readonly coreVersion: string;
  readonly contractVersion: string;
  readonly hostOperatingSystem: string;
  readonly policy: ApprovalPolicySnapshot;
  readonly discoveryFanOutLimit?: number;
}

export interface ValidatedRegistryHostContext {
  readonly coreVersion: string;
  readonly contractVersion: typeof CURRENT_PLUGIN_CONTRACT_VERSION;
  readonly hostOperatingSystem: SupportedOperatingSystem;
  /** Replaced atomically only via PluginRegistry.updatePolicySnapshot. */
  policy: ApprovalPolicySnapshot;
  readonly discoveryFanOutLimit: number;
}

export class RegistryHostContextError extends Error {
  readonly issues: readonly ValidationIssue[];

  constructor(issues: readonly ValidationIssue[]) {
    super(formatValidationIssues(issues).join("; "));
    this.name = "RegistryHostContextError";
    this.issues = [...issues];
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateRegistryHostContext(
  value: unknown,
): ValidationResult<ValidatedRegistryHostContext> {
  const issues: ValidationIssue[] = [];
  if (!isPlainObject(value)) {
    return {
      success: false,
      issues: [
        {
          code: "invalid-host-context",
          path: "",
          message: "Registry host context must be an object",
        },
      ],
    };
  }

  for (const key of Object.keys(value)) {
    if (
      ![
        "coreVersion",
        "contractVersion",
        "hostOperatingSystem",
        "policy",
        "discoveryFanOutLimit",
      ].includes(key)
    ) {
      issues.push({
        code: "invalid-host-context",
        path: key,
        message: `Unknown host context field "${key}"`,
      });
    }
  }

  const coreVersion = value["coreVersion"];
  if (typeof coreVersion !== "string" || parseStrictVersion(coreVersion) === undefined) {
    issues.push({
      code: "invalid-core-version",
      path: "coreVersion",
      message:
        "Core version must be a strict MAJOR.MINOR.PATCH version with safe numeric components",
    });
  }

  const contractVersion = value["contractVersion"];
  if (contractVersion !== CURRENT_PLUGIN_CONTRACT_VERSION) {
    issues.push({
      code: "unsupported-contract-version",
      path: "contractVersion",
      message: `Contract version must be exactly ${CURRENT_PLUGIN_CONTRACT_VERSION}`,
    });
  }

  const hostOperatingSystem = value["hostOperatingSystem"];
  const osValid =
    typeof hostOperatingSystem === "string" &&
    (SUPPORTED_OPERATING_SYSTEMS as readonly string[]).includes(hostOperatingSystem);
  if (!osValid) {
    issues.push({
      code: "unsupported-operating-system",
      path: "hostOperatingSystem",
      message: `Host operating system must be one of: ${SUPPORTED_OPERATING_SYSTEMS.join(", ")}`,
    });
  }

  let discoveryFanOutLimit = DEFAULT_DISCOVERY_FAN_OUT_LIMIT;
  const fanOutValue = value["discoveryFanOutLimit"];
  if (fanOutValue !== undefined) {
    if (typeof fanOutValue !== "number" || !Number.isSafeInteger(fanOutValue) || fanOutValue < 1) {
      issues.push({
        code: "invalid-discovery-fan-out-limit",
        path: "discoveryFanOutLimit",
        message: "Discovery fan-out limit must be a positive safe integer",
      });
    } else {
      discoveryFanOutLimit = fanOutValue;
    }
  }

  const policyResult = validateApprovalPolicySnapshot(value["policy"]);
  if (!policyResult.success) {
    for (const issue of policyResult.issues) {
      issues.push({
        ...issue,
        path: issue.path === "" ? "policy" : `policy.${issue.path}`,
      });
    }
  }

  if (issues.length > 0 || !policyResult.success) {
    return { success: false, issues };
  }

  return {
    success: true,
    value: {
      coreVersion: coreVersion as string,
      contractVersion: CURRENT_PLUGIN_CONTRACT_VERSION,
      hostOperatingSystem: hostOperatingSystem as SupportedOperatingSystem,
      policy: policyResult.value,
      discoveryFanOutLimit,
    },
  };
}

export function assertValidRegistryHostContext(value: unknown): ValidatedRegistryHostContext {
  const result = validateRegistryHostContext(value);
  if (!result.success) {
    throw new RegistryHostContextError(result.issues);
  }
  return result.value;
}
