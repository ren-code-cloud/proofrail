export { PluginRegistry } from "./registry.js";
export {
  DEFAULT_DISCOVERY_FAN_OUT_LIMIT,
  RegistryHostContextError,
  assertValidRegistryHostContext,
  validateRegistryHostContext,
  type RegistryHostContextInput,
  type ValidatedRegistryHostContext,
} from "./host-context.js";
export { validateApprovalPolicySnapshot } from "./snapshot.js";
export {
  deriveLifecycleState,
  type ApprovalStateForDerivation,
  type LifecycleDerivationInput,
} from "./lifecycle.js";
export type {
  ApprovalAuthority,
  ApprovalPolicySnapshot,
  CandidateInput,
  CandidateSource,
  DescriptorApproval,
  DisabledPluginEntry,
  DiscoveryRoot,
  LifecycleState,
  PluginLookupResult,
  PluginOrigin,
  RegisteredPluginCompatibility,
  RegisteredPluginDescriptor,
  RegistrationOutcome,
  RegistryDiagnostic,
  RegistryDiscoveryResult,
  ResolutionFailure,
  ThirdPartyApprovalRecord,
} from "./types.js";
