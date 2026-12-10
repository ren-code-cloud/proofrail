import type { LifecycleState, PluginOrigin } from "./types.js";

export type ApprovalStateForDerivation = "not-required" | "approved" | "pending";

export interface LifecycleDerivationInput {
  readonly origin: PluginOrigin;
  readonly approvalState: ApprovalStateForDerivation;
  readonly compatible: boolean;
  readonly disabled: boolean;
  readonly integrityValid: boolean;
}

export function deriveLifecycleState(input: LifecycleDerivationInput): LifecycleState {
  if (!input.integrityValid) {
    return "rejected";
  }
  if (!input.compatible) {
    return "incompatible";
  }
  if (input.disabled) {
    return "disabled";
  }
  if (input.origin === "third-party" && input.approvalState !== "approved") {
    return "awaiting-approval";
  }
  return "available";
}
