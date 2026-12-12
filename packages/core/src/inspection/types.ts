export type DetectionConfidence = "high" | "medium";

export type CapabilityKind =
  "language" | "runtime" | "framework" | "package-manager" | "tool" | "database";

export type EvidenceKind =
  "file-present" | "dependency" | "manifest-field" | "script-present" | "config-key";

export interface DetectionEvidence {
  source: string;
  detail: string;
  kind: EvidenceKind;
}

export interface DetectedCapability {
  id: string;
  kind: CapabilityKind;
  name: string;
  confidence: DetectionConfidence;
  evidence: DetectionEvidence[];
}

export interface InspectionDiagnostic {
  severity: "warning" | "info";
  code: string;
  message: string;
  source?: string;
}

export interface GitInspection {
  detected: boolean;
  headRef?: string;
  detachedHead?: boolean;
}

export interface InspectionReport {
  projectRoot: string;
  manifests: string[];
  capabilities: DetectedCapability[];
  diagnostics: InspectionDiagnostic[];
  git: GitInspection;
  veritheonConfigFiles: readonly string[];
  /** @deprecated Use veritheonConfigFiles. Both fields reference the same array instance. */
  proofrailConfigFiles: readonly string[];
}
