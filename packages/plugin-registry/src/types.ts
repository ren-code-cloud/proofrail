import type {
  CompatibilityEvaluation,
  PluginEntrypointKind,
  PluginManifest,
  PluginPermission,
  SupportedOperatingSystem,
  ValidationIssue,
} from "@veritheon/plugin-sdk";

export type PluginOrigin = "official" | "third-party";

export type LifecycleState =
  "available" | "awaiting-approval" | "incompatible" | "disabled" | "rejected";

export interface ApprovalAuthority {
  readonly kind: "user" | "organization";
  readonly id: string;
}

export interface ThirdPartyApprovalRecord {
  readonly pluginId: string;
  readonly pluginVersion: string;
  readonly manifestDigest: string;
  readonly authority: ApprovalAuthority;
}

export interface DisabledPluginEntry {
  readonly pluginId: string;
  readonly pluginVersion: string;
}

export interface ApprovalPolicySnapshot {
  readonly approvals: readonly ThirdPartyApprovalRecord[];
  readonly disabledPlugins: readonly DisabledPluginEntry[];
}

export type DescriptorApproval =
  | { readonly state: "not-required"; readonly provenance: "official-bundled-root" }
  | { readonly state: "approved"; readonly authority: ApprovalAuthority }
  | { readonly state: "pending"; readonly authority?: ApprovalAuthority };

export interface DiscoveryRoot {
  readonly kind: "official-bundled" | "third-party";
  readonly path: string;
}

export interface CandidateSource {
  readonly rootKind: "official-bundled" | "third-party";
  readonly discoveryRoot: string;
  readonly pluginRoot: string;
  readonly manifestPath: string;
}

export interface CandidateInput {
  readonly source: CandidateSource;
  readonly manifestBytes?: Uint8Array;
}

export interface RegisteredPluginCompatibility {
  readonly contractVersionRange: string;
  readonly coreVersionRange: string;
  readonly evaluation: CompatibilityEvaluation;
}

export interface RegisteredPluginDescriptor {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly manifestVersion: number;
  readonly manifestDigest: string;
  readonly publisher: PluginManifest["publisher"];
  readonly entryPoint: { readonly kind: PluginEntrypointKind; readonly path: string };
  readonly providesChecks: readonly string[];
  readonly permissions: readonly PluginPermission[] | undefined;
  readonly supportedOperatingSystems: readonly SupportedOperatingSystem[] | undefined;
  readonly origin: PluginOrigin;
  readonly approval: DescriptorApproval;
  readonly compatibility: RegisteredPluginCompatibility;
  readonly lifecycleState: LifecycleState;
  readonly diagnostics: readonly ValidationIssue[];
  readonly pluginRoot: string;
  readonly discoveryRoot: string;
  readonly manifestPath: string;
}

export interface RegistryDiagnostic extends ValidationIssue {
  readonly pluginId?: string;
  readonly pluginVersion?: string;
}

export type RegistrationOutcome =
  | { readonly status: "registered"; readonly descriptor: RegisteredPluginDescriptor }
  | {
      readonly status: "rejected";
      readonly diagnostics: readonly RegistryDiagnostic[];
    };

export interface ResolutionFailure {
  readonly diagnostics: readonly RegistryDiagnostic[];
}

export type PluginLookupResult =
  | { readonly status: "found"; readonly descriptor: RegisteredPluginDescriptor }
  | { readonly status: "not-found"; readonly diagnostics: readonly RegistryDiagnostic[] };

export interface RegistryDiscoveryResult {
  readonly outcomes: readonly RegistrationOutcome[];
  readonly diagnostics: readonly RegistryDiagnostic[];
}
