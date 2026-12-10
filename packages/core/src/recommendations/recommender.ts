import type { VerificationCheckId } from "../config/schema.js";
import type { DetectedCapability, InspectionReport } from "../inspection/types.js";

export type RecommendationState = "recommended";

export interface VerificationRecommendation {
  checkId: VerificationCheckId;
  state: RecommendationState;
  rationale: string;
  basedOnCapabilityIds: string[];
}

function capabilityById(
  capabilities: readonly DetectedCapability[],
  id: string,
): DetectedCapability | undefined {
  return capabilities.find((capability) => capability.id === id);
}

function describe(capability: DetectedCapability): string {
  const sources = capability.evidence.map((entry) => entry.source).join(", ");
  return `${capability.name} detected (${capability.confidence} confidence) from ${sources}`;
}

export function recommendVerifications(
  inspection: Pick<InspectionReport, "capabilities">,
): VerificationRecommendation[] {
  const { capabilities } = inspection;
  const recommendations: VerificationRecommendation[] = [];

  const eslint = capabilityById(capabilities, "eslint");
  if (eslint !== undefined) {
    recommendations.push({
      checkId: "lint",
      state: "recommended",
      rationale: describe(eslint),
      basedOnCapabilityIds: [eslint.id],
    });
  }

  const typescript = capabilityById(capabilities, "typescript");
  if (typescript !== undefined) {
    recommendations.push({
      checkId: "typecheck",
      state: "recommended",
      rationale: describe(typescript),
      basedOnCapabilityIds: [typescript.id],
    });
  }

  const vitest = capabilityById(capabilities, "vitest");
  const jest = capabilityById(capabilities, "jest");
  const testCapabilities = [vitest, jest].filter(
    (capability): capability is DetectedCapability => capability !== undefined,
  );
  if (testCapabilities.length > 0) {
    recommendations.push({
      checkId: "unit-tests",
      state: "recommended",
      rationale: testCapabilities.map(describe).join("; "),
      basedOnCapabilityIds: testCapabilities.map((capability) => capability.id),
    });
  }

  const build = capabilityById(capabilities, "build");
  if (build !== undefined) {
    recommendations.push({
      checkId: "build",
      state: "recommended",
      rationale: describe(build),
      basedOnCapabilityIds: [build.id],
    });
  }

  const prettier = capabilityById(capabilities, "prettier");
  if (prettier !== undefined) {
    recommendations.push({
      checkId: "format-check",
      state: "recommended",
      rationale: describe(prettier),
      basedOnCapabilityIds: [prettier.id],
    });
  }

  return recommendations;
}
