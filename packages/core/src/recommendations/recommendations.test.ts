import { describe, expect, it } from "vitest";

import type { VerificationCheckId } from "../config/schema.js";
import type { DetectedCapability, InspectionReport } from "../inspection/types.js";
import { ProfileResolutionError, resolveVerificationForProfile } from "./profiles.js";
import { recommendVerifications, type VerificationRecommendation } from "./recommender.js";

function approved(...checkIds: VerificationCheckId[]): VerificationRecommendation[] {
  return checkIds.map((checkId) => ({
    checkId,
    state: "recommended",
    rationale: `test recommendation for ${checkId}`,
    basedOnCapabilityIds: ["test-capability"],
  }));
}

function capability(id: string, name = id): DetectedCapability {
  return {
    id,
    kind: "tool",
    name,
    confidence: "high",
    evidence: [{ source: "package.json", detail: `test evidence for ${id}`, kind: "dependency" }],
  };
}

function reportWith(...ids: string[]): Pick<InspectionReport, "capabilities"> {
  return { capabilities: ids.map((id) => capability(id)) };
}

const ALL_CHECKS: VerificationCheckId[] = [
  "lint",
  "typecheck",
  "unit-tests",
  "build",
  "format-check",
];

describe("verification recommendations", () => {
  it("recommends checks only from supporting detected capabilities", () => {
    const recommendations = recommendVerifications(
      reportWith("typescript", "eslint", "vitest", "prettier", "build"),
    );
    expect(recommendations.map((r) => r.checkId)).toEqual([
      "lint",
      "typecheck",
      "unit-tests",
      "build",
      "format-check",
    ]);
    expect(recommendations.every((r) => r.state === "recommended")).toBe(true);
    expect(recommendations.find((r) => r.checkId === "typecheck")?.basedOnCapabilityIds).toEqual([
      "typescript",
    ]);
  });

  it("makes no recommendation without detection evidence", () => {
    expect(recommendVerifications(reportWith())).toEqual([]);
    expect(recommendVerifications(reportWith("react", "postgresql"))).toEqual([]);
  });

  it("cites both Vitest and Jest when both are detected, as one unit-tests recommendation", () => {
    const recommendations = recommendVerifications(reportWith("vitest", "jest"));
    expect(recommendations).toHaveLength(1);
    expect(recommendations[0]?.checkId).toBe("unit-tests");
    expect(recommendations[0]?.basedOnCapabilityIds).toEqual(["vitest", "jest"]);
  });

  it("never marks a recommendation as required, configured, or executed", () => {
    const recommendations = recommendVerifications(reportWith("eslint"));
    const recommendation = recommendations[0];
    expect(recommendation?.state).toBe("recommended");
    expect(recommendation).not.toHaveProperty("required");
    expect(recommendation).not.toHaveProperty("configured");
    expect(recommendation).not.toHaveProperty("executed");
  });
});

describe("verification profiles", () => {
  it("Basic requires only unit-tests and keeps other approved checks optional", () => {
    const resolved = resolveVerificationForProfile({
      profile: "basic",
      approvedRecommendations: approved(...ALL_CHECKS),
    });
    expect(resolved).toEqual({
      required: ["unit-tests"],
      optional: ["lint", "typecheck", "build", "format-check"],
    });
  });

  it("Standard requires lint, typecheck, unit-tests, and build among approved checks", () => {
    const resolved = resolveVerificationForProfile({
      profile: "standard",
      approvedRecommendations: approved(...ALL_CHECKS),
    });
    expect(resolved).toEqual({
      required: ["lint", "typecheck", "unit-tests", "build"],
      optional: ["format-check"],
    });
  });

  it("Standard adapts to projects with fewer detected capabilities", () => {
    const typescriptOnly = resolveVerificationForProfile({
      profile: "standard",
      approvedRecommendations: approved("typecheck"),
    });
    expect(typescriptOnly).toEqual({ required: ["typecheck"], optional: [] });

    const none = resolveVerificationForProfile({
      profile: "standard",
      approvedRecommendations: [],
    });
    expect(none).toEqual({ required: [], optional: [] });
  });

  it("Strict requires every approved check", () => {
    const resolved = resolveVerificationForProfile({
      profile: "strict",
      approvedRecommendations: approved(...ALL_CHECKS),
    });
    expect(resolved).toEqual({ required: ALL_CHECKS, optional: [] });
  });

  it("Custom uses the developer-defined lists in catalog order", () => {
    const resolved = resolveVerificationForProfile({
      profile: "custom",
      customVerification: { required: ["build", "lint"], optional: ["format-check"] },
    });
    expect(resolved).toEqual({ required: ["lint", "build"], optional: ["format-check"] });
  });

  it("Custom without explicit lists is rejected", () => {
    expect(() => resolveVerificationForProfile({ profile: "custom" })).toThrowError(
      ProfileResolutionError,
    );
  });

  it("rejects duplicate, overlapping, and unsupported selections", () => {
    expect(() =>
      resolveVerificationForProfile({
        profile: "standard",
        approvedRecommendations: approved("lint", "lint"),
      }),
    ).toThrowError(/duplicate/u);
    expect(() =>
      resolveVerificationForProfile({
        profile: "custom",
        customVerification: { required: ["lint"], optional: ["lint"] },
      }),
    ).toThrowError(/both required and optional/u);
    expect(() =>
      resolveVerificationForProfile({
        profile: "standard",
        approvedRecommendations: approved("security-scan" as VerificationCheckId),
      }),
    ).toThrowError(/unsupported/u);
  });

  it("rejects approved entries that are not in the recommended state", () => {
    const forged = [
      {
        checkId: "lint",
        state: "configured",
        rationale: "forged",
        basedOnCapabilityIds: [],
      },
    ] as unknown as VerificationRecommendation[];
    expect(() =>
      resolveVerificationForProfile({ profile: "standard", approvedRecommendations: forged }),
    ).toThrowError(/state "recommended"/u);
  });

  it("partitions only the checks carried by approved recommendations", () => {
    const resolved = resolveVerificationForProfile({
      profile: "standard",
      approvedRecommendations: approved("lint", "format-check"),
    });
    expect(resolved).toEqual({ required: ["lint"], optional: ["format-check"] });
  });
});
