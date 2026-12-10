import { deepClone } from "./clone.js";
import { deriveLifecycleState, type ApprovalStateForDerivation } from "./lifecycle.js";
import type {
  ApprovalPolicySnapshot,
  DescriptorApproval,
  RegisteredPluginDescriptor,
} from "./types.js";

export interface StoredPluginRecord {
  descriptor: RegisteredPluginDescriptor;
  compatible: boolean;
  integrityValid: boolean;
}

function registryKey(pluginId: string, pluginVersion: string): string {
  return `${pluginId}@${pluginVersion}`;
}

function approvalStateFor(
  descriptor: RegisteredPluginDescriptor,
  policy: ApprovalPolicySnapshot,
): DescriptorApproval {
  if (descriptor.origin === "official") {
    return { state: "not-required", provenance: "official-bundled-root" };
  }
  const match = policy.approvals.find(
    (record) =>
      record.pluginId === descriptor.id &&
      record.pluginVersion === descriptor.version &&
      record.manifestDigest === descriptor.manifestDigest,
  );
  return match === undefined
    ? { state: "pending" }
    : { state: "approved", authority: { ...match.authority } };
}

export class RegistryStore {
  readonly #records = new Map<string, StoredPluginRecord>();

  add(record: StoredPluginRecord): boolean {
    const key = registryKey(record.descriptor.id, record.descriptor.version);
    if (this.#records.has(key)) {
      return false;
    }
    this.#records.set(key, deepClone(record));
    return true;
  }

  list(): readonly StoredPluginRecord[] {
    return [...this.#records.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([, record]) => deepClone(record));
  }

  applyPolicySnapshot(policy: ApprovalPolicySnapshot): void {
    for (const record of this.#records.values()) {
      if (record.descriptor.lifecycleState === "rejected") {
        continue;
      }
      const approval = approvalStateFor(record.descriptor, policy);
      const approvalState: ApprovalStateForDerivation = approval.state;
      const disabled = policy.disabledPlugins.some(
        (entry) =>
          entry.pluginId === record.descriptor.id &&
          entry.pluginVersion === record.descriptor.version,
      );
      record.descriptor = {
        ...record.descriptor,
        approval,
        lifecycleState: deriveLifecycleState({
          origin: record.descriptor.origin,
          approvalState,
          compatible: record.compatible,
          disabled,
          integrityValid: record.integrityValid,
        }),
      };
    }
  }
}
