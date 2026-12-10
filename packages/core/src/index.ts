export { PROOFRAIL_VERSION } from "./version.js";

export {
  PROOFRAIL_CONFIG_ALT_FILE_NAME,
  PROOFRAIL_CONFIG_FILE_NAME,
  PROOFRAIL_CONFIG_VERSION,
  ProofrailConfigError,
  VERIFICATION_CHECK_IDS,
  VERIFICATION_PROFILES,
  formatConfigValidationIssues,
  formatIssuePath,
  proofrailConfigSchema,
  toConfigValidationIssues,
  validateProofrailConfigValue,
  type ConfigValidationIssue,
  type ProofrailConfig,
  type ProofrailProfile,
  type ProofrailVerificationConfig,
  type VerificationCheckId,
  type VerificationProfile,
} from "./config/schema.js";

export {
  loadProofrailConfigFile,
  parseProofrailConfigYaml,
  serializeProofrailConfig,
  assertValidProofrailConfig,
  type LoadProofrailConfigResult,
  type ParseProofrailConfigResult,
} from "./config/parse.js";

export { ProjectInspectionError, inspectProject } from "./inspection/project-inspector.js";

export {
  detectCapabilities,
  type DetectorInput,
  type DetectorOutput,
} from "./inspection/detectors.js";
export {
  parsePackageJsonText,
  type PackageJsonParseOutcome,
  type PackageJsonSummary,
} from "./inspection/manifest.js";

export type {
  CapabilityKind,
  DetectedCapability,
  DetectionConfidence,
  DetectionEvidence,
  EvidenceKind,
  GitInspection,
  InspectionDiagnostic,
  InspectionReport,
} from "./inspection/types.js";

export {
  recommendVerifications,
  type RecommendationState,
  type VerificationRecommendation,
} from "./recommendations/recommender.js";

export {
  ProfileResolutionError,
  resolveVerificationForProfile,
  type CustomVerificationSelection,
} from "./recommendations/profiles.js";

export {
  findProofrailConfigFiles,
  initializeProject,
  type ApprovalState,
  type InitializationBase,
  type InitializationResult,
  type InitializeProjectOptions,
} from "./initialization/initializer.js";
