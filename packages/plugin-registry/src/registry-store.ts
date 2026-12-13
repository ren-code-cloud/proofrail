import { deepClone } from "./clone.js";
import { deriveLifecycleState, type ApprovalStateForDerivation } from "./lifecycle.js";
import type {
  ApprovalPolicySnapshot,
  DescriptorApproval,
  RegisteredPluginDescriptor,
  RegistryDiagnostic,
} from "./types.js";

export interface StoredPluginRecord {
  descriptor: RegisteredPluginDescriptor;
  compatible: boolean;
  integrityValid: boolean;
  configurationSchemaPath?: string;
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

  has(pluginId: string, pluginVersion: string): boolean {
    return this.#records.has(registryKey(pluginId, pluginVersion));
  }

  get(pluginId: string, pluginVersion: string): StoredPluginRecord | undefined {
    const record = this.#records.get(registryKey(pluginId, pluginVersion));
    return record === undefined ? undefined : deepClone(record);
  }

  markRejected(pluginId: string, pluginVersion: string): boolean {
    const key = registryKey(pluginId, pluginVersion);
    const record = this.#records.get(key);
    if (record === undefined) {
      return false;
    }
    record.integrityValid = false;
    const { descriptor } = record;
    const diagnostics: RegistryDiagnostic[] = descriptor.diagnostics.filter(
      (diagnostic) =>
        diagnostic.code !== "disabled-plugin" &&
        diagnostic.code !== "pending-approval" &&
        diagnostic.code !== "manifest-integrity-mismatch",
    );
    diagnostics.push({
      code: "manifest-integrity-mismatch",
      path: descriptor.manifestPath,
      message: `Plugin ${descriptor.id}@${descriptor.version} was terminally rejected after an integrity or filesystem revalidation failure`,
      pluginId: descriptor.id,
      pluginVersion: descriptor.version,
    });
    record.descriptor = { ...descriptor, lifecycleState: "rejected", diagnostics };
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
      const { descriptor } = record;
      const diagnostics: RegistryDiagnostic[] = descriptor.diagnostics.filter(
        (diagnostic) =>
          diagnostic.code !== "disabled-plugin" && diagnostic.code !== "pending-approval",
      );
      if (disabled) {
        diagnostics.push({
          code: "disabled-plugin",
          path: "pluginId",
          message: `Plugin ${descriptor.id}@${descriptor.version} is administratively disabled`,
          pluginId: descriptor.id,
          pluginVersion: descriptor.version,
        });
      }
      if (approvalState === "pending") {
        diagnostics.push({
          code: "pending-approval",
          path: "pluginId",
          message: `Plugin ${descriptor.id}@${descriptor.version} requires user/organization approval`,
          pluginId: descriptor.id,
          pluginVersion: descriptor.version,
        });
      }
      record.descriptor = {
        ...descriptor,
        approval,
        lifecycleState: deriveLifecycleState({
          origin: descriptor.origin,
          approvalState,
          compatible: record.compatible,
          disabled,
          integrityValid: record.integrityValid,
        }),
        diagnostics,
      };
    }
  }
}
