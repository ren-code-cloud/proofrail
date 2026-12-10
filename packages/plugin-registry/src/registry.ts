import type { ValidationResult } from "@proofrail/plugin-sdk";

import { frozenClone } from "./clone.js";
import {
  assertValidRegistryHostContext,
  type ValidatedRegistryHostContext,
} from "./host-context.js";
import { RegistryStore } from "./registry-store.js";
import { validateApprovalPolicySnapshot } from "./snapshot.js";
import type { ApprovalPolicySnapshot } from "./types.js";

export class PluginRegistry {
  readonly #hostContext: ValidatedRegistryHostContext;
  readonly #store = new RegistryStore();

  constructor(hostContext: unknown) {
    this.#hostContext = assertValidRegistryHostContext(hostContext);
  }

  get hostContext(): ValidatedRegistryHostContext {
    return frozenClone(this.#hostContext);
  }

  getPolicySnapshot(): ApprovalPolicySnapshot {
    return frozenClone(this.#hostContext.policy);
  }

  updatePolicySnapshot(snapshot: unknown): ValidationResult<ApprovalPolicySnapshot> {
    const result = validateApprovalPolicySnapshot(snapshot);
    if (!result.success) {
      return result;
    }
    this.#hostContext.policy = result.value;
    this.#store.applyPolicySnapshot(result.value);
    return { success: true, value: frozenClone(result.value) };
  }
}
