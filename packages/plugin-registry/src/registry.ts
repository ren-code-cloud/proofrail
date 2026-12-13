import { join } from "node:path";

import {
  evaluateCompatibility,
  type PluginManifest,
  type ValidationResult,
} from "@veritheon/plugin-sdk";

import { frozenClone } from "./clone.js";
import { canonicalPath, isWithinDirectory, statRegularFile } from "./containment.js";
import { discoverCandidates } from "./discovery.js";
import {
  assertValidRegistryHostContext,
  type ValidatedRegistryHostContext,
} from "./host-context.js";
import { deriveLifecycleState, type ApprovalStateForDerivation } from "./lifecycle.js";
import { parseManifestBytes, readManifestFile } from "./manifest-loader.js";
import { RegistryStore, type StoredPluginRecord } from "./registry-store.js";
import { validateApprovalPolicySnapshot } from "./snapshot.js";
import type {
  ApprovalPolicySnapshot,
  CandidateInput,
  DescriptorApproval,
  DiscoveryRoot,
  PluginLookupResult,
  RegisteredPluginDescriptor,
  RegistrationOutcome,
  RegistryDiagnostic,
  RegistryDiscoveryResult,
  ResolutionFailure,
} from "./types.js";

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) {
    return false;
  }
  for (let i = 0; i < a.byteLength; i += 1) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

interface FilesystemCheckFailure {
  readonly diagnostics: readonly RegistryDiagnostic[];
}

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

  async registerCandidate(input: CandidateInput): Promise<RegistrationOutcome> {
    const source = input?.source;
    if (
      source === undefined ||
      typeof source !== "object" ||
      typeof source.discoveryRoot !== "string" ||
      typeof source.pluginRoot !== "string" ||
      typeof source.manifestPath !== "string" ||
      (source.rootKind !== "official-bundled" && source.rootKind !== "third-party")
    ) {
      return {
        status: "rejected",
        diagnostics: [
          {
            code: "invalid-candidate-source",
            path: "source",
            message:
              "Candidate source must declare a root kind, discovery root, plugin root, and manifest path",
          },
        ],
      };
    }

    const manifestContainment = await this.#checkManifestContained(
      source.pluginRoot,
      source.manifestPath,
    );
    if (manifestContainment !== undefined) {
      return { status: "rejected", diagnostics: manifestContainment.diagnostics };
    }
    const read = await readManifestFile(source.manifestPath);
    if (!read.success) {
      return { status: "rejected", diagnostics: read.diagnostics };
    }
    if (input.manifestBytes !== undefined && !bytesEqual(input.manifestBytes, read.value.bytes)) {
      return {
        status: "rejected",
        diagnostics: [
          {
            code: "manifest-bytes-mismatch",
            path: source.manifestPath,
            message: "Supplied in-memory manifest bytes do not match the filesystem manifest bytes",
          },
        ],
      };
    }
    const parsed = parseManifestBytes(read.value);
    if (!parsed.success) {
      return { status: "rejected", diagnostics: parsed.diagnostics };
    }
    const { manifest, digest } = parsed;

    const fsFailure = await this.#checkFilesystem(
      source.discoveryRoot,
      source.pluginRoot,
      manifest,
    );
    if (fsFailure !== undefined) {
      return { status: "rejected", diagnostics: fsFailure.diagnostics };
    }

    if (this.#store.has(manifest.id, manifest.version)) {
      return {
        status: "rejected",
        diagnostics: [
          {
            code: "duplicate-plugin-version",
            path: source.manifestPath,
            message: `Plugin ${manifest.id}@${manifest.version} is already registered`,
            pluginId: manifest.id,
            pluginVersion: manifest.version,
          },
        ],
      };
    }

    const origin = source.rootKind === "official-bundled" ? "official" : "third-party";
    const policy = this.#hostContext.policy;
    const compatibility = evaluateCompatibility(
      {
        contractVersionRange: manifest.compatibility.contractVersion,
        coreVersionRange: manifest.compatibility.coreVersion,
      },
      {
        contractVersion: this.#hostContext.contractVersion,
        coreVersion: this.#hostContext.coreVersion,
      },
    );
    const osCompatible =
      manifest.supportedOperatingSystems === undefined ||
      manifest.supportedOperatingSystems.includes(this.#hostContext.hostOperatingSystem);
    const compatible = compatibility.compatible && osCompatible;

    let approval: DescriptorApproval;
    let approvalState: ApprovalStateForDerivation;
    if (origin === "official") {
      approval = { state: "not-required", provenance: "official-bundled-root" };
      approvalState = "not-required";
    } else {
      const match = policy.approvals.find(
        (entry) =>
          entry.pluginId === manifest.id &&
          entry.pluginVersion === manifest.version &&
          entry.manifestDigest === digest,
      );
      approval =
        match === undefined
          ? { state: "pending" }
          : { state: "approved", authority: { ...match.authority } };
      approvalState = approval.state;
    }

    const disabled = policy.disabledPlugins.some(
      (entry) => entry.pluginId === manifest.id && entry.pluginVersion === manifest.version,
    );
    const lifecycleState = deriveLifecycleState({
      origin,
      approvalState,
      compatible,
      disabled,
      integrityValid: true,
    });

    const diagnostics: RegistryDiagnostic[] = [];
    if (!compatibility.compatible) {
      for (const failure of compatibility.failures) {
        diagnostics.push({
          code: failure,
          path: "compatibility",
          message: `Plugin ${manifest.id}@${manifest.version} is incompatible: ${failure}`,
          pluginId: manifest.id,
          pluginVersion: manifest.version,
        });
      }
    }
    if (!osCompatible) {
      diagnostics.push({
        code: "unsupported-operating-system",
        path: "supportedOperatingSystems",
        message: `Plugin ${manifest.id}@${manifest.version} does not support host operating system ${this.#hostContext.hostOperatingSystem}`,
        pluginId: manifest.id,
        pluginVersion: manifest.version,
      });
    }
    if (disabled) {
      diagnostics.push({
        code: "disabled-plugin",
        path: "pluginId",
        message: `Plugin ${manifest.id}@${manifest.version} is administratively disabled`,
        pluginId: manifest.id,
        pluginVersion: manifest.version,
      });
    }
    if (approvalState === "pending") {
      diagnostics.push({
        code: "pending-approval",
        path: "pluginId",
        message: `Plugin ${manifest.id}@${manifest.version} requires user/organization approval`,
        pluginId: manifest.id,
        pluginVersion: manifest.version,
      });
    }

    const descriptor: RegisteredPluginDescriptor = {
      id: manifest.id,
      name: manifest.name,
      version: manifest.version,
      manifestVersion: manifest.manifestVersion,
      manifestDigest: digest,
      publisher: manifest.publisher,
      entryPoint: manifest.entryPoint,
      providesChecks: manifest.providesChecks,
      permissions: manifest.permissions,
      supportedOperatingSystems: manifest.supportedOperatingSystems,
      origin,
      approval,
      compatibility: {
        contractVersionRange: manifest.compatibility.contractVersion,
        coreVersionRange: manifest.compatibility.coreVersion,
        evaluation: compatibility,
      },
      lifecycleState,
      diagnostics,
      pluginRoot: source.pluginRoot,
      discoveryRoot: source.discoveryRoot,
      manifestPath: source.manifestPath,
    };
    const stored: StoredPluginRecord = {
      descriptor,
      compatible,
      integrityValid: true,
      ...(manifest.configuration !== undefined
        ? { configurationSchemaPath: manifest.configuration.schemaPath }
        : {}),
    };
    if (!this.#store.add(stored)) {
      return {
        status: "rejected",
        diagnostics: [
          {
            code: "duplicate-plugin-version",
            path: source.manifestPath,
            message: `Plugin ${manifest.id}@${manifest.version} is already registered`,
            pluginId: manifest.id,
            pluginVersion: manifest.version,
          },
        ],
      };
    }
    return { status: "registered", descriptor: frozenClone(descriptor) };
  }

  async discoverFromRoots(roots: readonly DiscoveryRoot[]): Promise<RegistryDiscoveryResult> {
    if (!Array.isArray(roots)) {
      return {
        outcomes: [],
        diagnostics: [
          {
            code: "invalid-discovery-root",
            path: "roots",
            message: "Discovery roots must be an array of origin-bearing root entries",
          },
        ],
      };
    }
    const diagnostics: RegistryDiagnostic[] = [];
    const validRoots: DiscoveryRoot[] = [];
    roots.forEach((root, index) => {
      if (
        root === null ||
        typeof root !== "object" ||
        (root.kind !== "official-bundled" && root.kind !== "third-party") ||
        typeof root.path !== "string" ||
        root.path === ""
      ) {
        diagnostics.push({
          code: "invalid-discovery-root",
          path: `roots[${index}]`,
          message: "Discovery root must declare kind official-bundled or third-party and a path",
        });
        return;
      }
      validRoots.push(root);
    });

    const discovered = await discoverCandidates(validRoots, this.#hostContext.discoveryFanOutLimit);
    diagnostics.push(...discovered.diagnostics);

    const outcomes: RegistrationOutcome[] = [];
    for (const candidate of discovered.candidates) {
      const outcome = await this.registerCandidate({ source: candidate });
      outcomes.push(outcome);
      if (outcome.status === "rejected") {
        diagnostics.push(...outcome.diagnostics);
      }
    }
    return { outcomes, diagnostics };
  }

  list(filter?: {
    readonly lifecycleState?: RegisteredPluginDescriptor["lifecycleState"];
    readonly origin?: RegisteredPluginDescriptor["origin"];
  }): readonly RegisteredPluginDescriptor[] {
    const descriptors = this.#store
      .list()
      .map((record) => record.descriptor)
      .filter(
        (descriptor) =>
          (filter?.lifecycleState === undefined ||
            descriptor.lifecycleState === filter.lifecycleState) &&
          (filter?.origin === undefined || descriptor.origin === filter.origin),
      )
      .map((descriptor) => frozenClone(descriptor));
    return Object.freeze(descriptors);
  }

  get(pluginId: string, pluginVersion: string): PluginLookupResult {
    const record = this.#store.get(pluginId, pluginVersion);
    if (record === undefined) {
      return {
        status: "not-found",
        diagnostics: [
          {
            code: "plugin-not-found",
            path: "pluginId",
            message: `Plugin ${pluginId}@${pluginVersion} is not registered`,
            pluginId,
            pluginVersion,
          },
        ],
      };
    }
    return { status: "found", descriptor: frozenClone(record.descriptor) };
  }

  async resolveExact(
    pluginId: string,
    pluginVersion: string,
  ): Promise<RegisteredPluginDescriptor | ResolutionFailure> {
    const record = this.#store.get(pluginId, pluginVersion);
    if (record === undefined) {
      return {
        diagnostics: [
          {
            code: "plugin-not-found",
            path: "pluginId",
            message: `Plugin ${pluginId}@${pluginVersion} is not registered`,
            pluginId,
            pluginVersion,
          },
        ],
      };
    }
    const { descriptor } = record;
    if (descriptor.lifecycleState === "rejected") {
      return {
        diagnostics: [
          {
            code: "manifest-integrity-mismatch",
            path: descriptor.manifestPath,
            message: `Plugin ${pluginId}@${pluginVersion} was terminally rejected after an integrity or filesystem revalidation failure`,
            pluginId,
            pluginVersion,
          },
        ],
      };
    }
    if (descriptor.lifecycleState !== "available") {
      const diagnostics: readonly RegistryDiagnostic[] =
        descriptor.diagnostics.length > 0
          ? descriptor.diagnostics
          : [
              {
                code: descriptor.lifecycleState,
                path: "lifecycleState",
                message: `Plugin ${pluginId}@${pluginVersion} is not available (state: ${descriptor.lifecycleState})`,
                pluginId,
                pluginVersion,
              },
            ];
      return { diagnostics };
    }

    const failure = await this.#revalidateRecord(record);
    if (failure !== undefined) {
      this.#store.markRejected(pluginId, pluginVersion);
      return { diagnostics: failure.diagnostics };
    }
    return frozenClone(descriptor);
  }

  async resolveByCheck(checkId: string): Promise<readonly RegisteredPluginDescriptor[]> {
    const available = this.list({ lifecycleState: "available" }).filter((descriptor) =>
      descriptor.providesChecks.includes(checkId),
    );
    const resolvedDescriptors: RegisteredPluginDescriptor[] = [];
    for (const descriptor of available) {
      const resolved = await this.resolveExact(descriptor.id, descriptor.version);
      if ("id" in resolved) {
        resolvedDescriptors.push(resolved);
      }
    }
    return Object.freeze(resolvedDescriptors);
  }

  async #checkFilesystem(
    discoveryRoot: string,
    pluginRoot: string,
    manifest: PluginManifest,
  ): Promise<FilesystemCheckFailure | undefined> {
    const rootReal = await canonicalPath(discoveryRoot);
    if (rootReal === undefined) {
      return {
        diagnostics: [
          {
            code: "discovery-root-unreadable",
            path: discoveryRoot,
            message: `Discovery root "${discoveryRoot}" cannot be resolved`,
          },
        ],
      };
    }
    const pluginReal = await canonicalPath(pluginRoot);
    if (pluginReal === undefined) {
      return {
        diagnostics: [
          {
            code: "candidate-directory-missing",
            path: pluginRoot,
            message: `Plugin directory "${pluginRoot}" cannot be resolved`,
          },
        ],
      };
    }
    if (!isWithinDirectory(pluginReal, rootReal)) {
      return {
        diagnostics: [
          {
            code: "symlink-escape",
            path: pluginRoot,
            message: `Plugin directory "${pluginRoot}" resolves outside its discovery root`,
          },
        ],
      };
    }

    const entryFailure = await this.#checkContainedFile(
      pluginReal,
      join(pluginRoot, manifest.entryPoint.path),
      "entrypoint",
    );
    if (entryFailure !== undefined) {
      return entryFailure;
    }
    if (manifest.configuration !== undefined) {
      const configFailure = await this.#checkContainedFile(
        pluginReal,
        join(pluginRoot, manifest.configuration.schemaPath),
        "configuration-schema",
      );
      if (configFailure !== undefined) {
        return configFailure;
      }
    }
    return undefined;
  }

  async #checkContainedFile(
    pluginReal: string,
    filePath: string,
    kind: "entrypoint" | "configuration-schema",
  ): Promise<FilesystemCheckFailure | undefined> {
    const label = kind === "entrypoint" ? "Entrypoint" : "Configuration schema";
    const real = await canonicalPath(filePath);
    if (real === undefined) {
      return {
        diagnostics: [
          {
            code: kind === "entrypoint" ? "entrypoint-missing" : "configuration-schema-missing",
            path: filePath,
            message: `${label} "${filePath}" does not exist`,
          },
        ],
      };
    }
    if (!isWithinDirectory(real, pluginReal)) {
      return {
        diagnostics: [
          {
            code: "path-escape",
            path: filePath,
            message: `${label} "${filePath}" resolves outside the plugin directory`,
          },
        ],
      };
    }
    if (!(await statRegularFile(real))) {
      return {
        diagnostics: [
          {
            code:
              kind === "entrypoint" ? "entrypoint-not-regular" : "configuration-schema-not-regular",
            path: filePath,
            message: `${label} "${filePath}" is not a regular file`,
          },
        ],
      };
    }
    return undefined;
  }

  async #checkManifestContained(
    pluginRoot: string,
    manifestPath: string,
  ): Promise<FilesystemCheckFailure | undefined> {
    const pluginReal = await canonicalPath(pluginRoot);
    if (pluginReal === undefined) {
      return undefined;
    }
    const manifestReal = await canonicalPath(manifestPath);
    if (manifestReal === undefined) {
      return undefined;
    }
    if (!(await statRegularFile(manifestReal))) {
      return undefined;
    }
    if (!isWithinDirectory(manifestReal, pluginReal)) {
      return {
        diagnostics: [
          {
            code: "path-escape",
            path: manifestPath,
            message: `Manifest "${manifestPath}" resolves outside the plugin directory`,
          },
        ],
      };
    }
    return undefined;
  }

  async #revalidateRecord(record: StoredPluginRecord): Promise<FilesystemCheckFailure | undefined> {
    const { descriptor } = record;
    const manifestContainment = await this.#checkManifestContained(
      descriptor.pluginRoot,
      descriptor.manifestPath,
    );
    if (manifestContainment !== undefined) {
      return {
        diagnostics: manifestContainment.diagnostics.map((diagnostic) => ({
          ...diagnostic,
          pluginId: descriptor.id,
          pluginVersion: descriptor.version,
        })),
      };
    }
    const read = await readManifestFile(descriptor.manifestPath);
    if (!read.success) {
      return {
        diagnostics: read.diagnostics.map((diagnostic) => ({
          ...diagnostic,
          code: "manifest-integrity-mismatch",
          pluginId: descriptor.id,
          pluginVersion: descriptor.version,
        })),
      };
    }
    const parsed = parseManifestBytes(read.value);
    if (!parsed.success) {
      return {
        diagnostics: parsed.diagnostics.map((diagnostic) => ({
          ...diagnostic,
          code: "manifest-integrity-mismatch",
          pluginId: descriptor.id,
          pluginVersion: descriptor.version,
        })),
      };
    }
    if (
      parsed.digest !== descriptor.manifestDigest ||
      parsed.manifest.id !== descriptor.id ||
      parsed.manifest.version !== descriptor.version
    ) {
      return {
        diagnostics: [
          {
            code: "manifest-integrity-mismatch",
            path: descriptor.manifestPath,
            message: `Manifest for ${descriptor.id}@${descriptor.version} changed after registration`,
            pluginId: descriptor.id,
            pluginVersion: descriptor.version,
          },
        ],
      };
    }
    return this.#checkFilesystem(descriptor.discoveryRoot, descriptor.pluginRoot, parsed.manifest);
  }
}
