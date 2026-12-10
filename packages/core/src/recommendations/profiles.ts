import {
  VERIFICATION_CHECK_IDS,
  type ProofrailVerificationConfig,
  type VerificationCheckId,
  type VerificationProfile,
} from "../config/schema.js";
import type { VerificationRecommendation } from "./recommender.js";

export interface CustomVerificationSelection {
  required: readonly VerificationCheckId[];
  optional: readonly VerificationCheckId[];
}

export class ProfileResolutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProfileResolutionError";
  }
}

const PROFILE_REQUIRED_CHECKS: Record<
  Exclude<VerificationProfile, "custom">,
  readonly VerificationCheckId[]
> = {
  basic: ["unit-tests"],
  standard: ["lint", "typecheck", "unit-tests", "build"],
  strict: [...VERIFICATION_CHECK_IDS],
};

function inCatalogOrder(checks: readonly string[]): VerificationCheckId[] {
  const requested = new Set(checks);
  return VERIFICATION_CHECK_IDS.filter((checkId) => requested.has(checkId));
}

function assertKnownChecks(checks: readonly string[], label: string): void {
  const known = new Set<string>(VERIFICATION_CHECK_IDS);
  const unknown = checks.filter((check) => !known.has(check));
  if (unknown.length > 0) {
    throw new ProfileResolutionError(
      `${label} contains unsupported check(s): ${[...new Set(unknown)].join(", ")}; supported checks are ${VERIFICATION_CHECK_IDS.join(", ")}`,
    );
  }
}

function assertNoDuplicates(checks: readonly string[], label: string): void {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const check of checks) {
    if (seen.has(check)) {
      duplicates.add(check);
    }
    seen.add(check);
  }
  if (duplicates.size > 0) {
    throw new ProfileResolutionError(
      `${label} contains duplicate check(s): ${[...duplicates].join(", ")}`,
    );
  }
}

export function resolveVerificationForProfile(options: {
  profile: VerificationProfile;
  approvedRecommendations?: readonly VerificationRecommendation[];
  customVerification?: CustomVerificationSelection;
}): ProofrailVerificationConfig {
  const { profile } = options;

  if (profile === "custom") {
    if (options.customVerification === undefined) {
      throw new ProfileResolutionError(
        'Profile "custom" requires an explicit customVerification selection with required and optional checks',
      );
    }
    assertKnownChecks(options.customVerification.required, "customVerification.required");
    assertKnownChecks(options.customVerification.optional, "customVerification.optional");
    assertNoDuplicates(options.customVerification.required, "customVerification.required");
    assertNoDuplicates(options.customVerification.optional, "customVerification.optional");
    const overlap = options.customVerification.required.filter((check) =>
      options.customVerification?.optional.includes(check),
    );
    if (overlap.length > 0) {
      throw new ProfileResolutionError(
        `Check(s) cannot be both required and optional: ${[...new Set(overlap)].join(", ")}`,
      );
    }
    return {
      required: inCatalogOrder(options.customVerification.required),
      optional: inCatalogOrder(options.customVerification.optional),
    };
  }

  const approvedRecommendations = options.approvedRecommendations ?? [];
  if (approvedRecommendations.some((recommendation) => recommendation?.state !== "recommended")) {
    throw new ProfileResolutionError(
      'approvedRecommendations must contain only recommendations with state "recommended"',
    );
  }
  const approvedChecks = approvedRecommendations.map((recommendation) => recommendation.checkId);
  assertKnownChecks(approvedChecks, "approvedRecommendations");
  assertNoDuplicates(approvedChecks, "approvedRecommendations");

  const approved = inCatalogOrder(approvedChecks);
  const requiredSet = new Set<VerificationCheckId>(PROFILE_REQUIRED_CHECKS[profile]);
  return {
    required: approved.filter((check) => requiredSet.has(check)),
    optional: approved.filter((check) => !requiredSet.has(check)),
  };
}
