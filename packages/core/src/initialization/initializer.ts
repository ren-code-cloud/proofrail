import { stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import {
  PROOFRAIL_CONFIG_ALT_FILE_NAME,
  PROOFRAIL_CONFIG_FILE_NAME,
  VERITHEON_CONFIG_VERSION,
  VERIFICATION_CHECK_IDS,
  formatConfigValidationIssues,
  type VeritheonConfig,
  type VerificationCheckId,
  type VerificationProfile,
} from "../config/schema.js";
import { parseVeritheonConfigYaml, serializeVeritheonConfig } from "../config/parse.js";
import { ProjectInspectionError, inspectProject } from "../inspection/project-inspector.js";
import type { InspectionReport } from "../inspection/types.js";
import {
  ProfileResolutionError,
  resolveVerificationForProfile,
  type CustomVerificationSelection,
} from "../recommendations/profiles.js";
import {
  recommendVerifications,
  type VerificationRecommendation,
} from "../recommendations/recommender.js";

export interface InitializeProjectOptions {
  projectRoot: string;
  profile?: VerificationProfile;
  selectedChecks?: readonly VerificationCheckId[];
  customVerification?: CustomVerificationSelection;
  overwriteExisting?: boolean;
}

export type ApprovalState = "explicit-selection-provided" | "not-provided";

export interface InitializationBase {
  inspection?: InspectionReport;
  recommendations: VerificationRecommendation[];
  warnings: string[];
  approval: { state: ApprovalState };
}

export type InitializationResult =
  | (InitializationBase & {
      status: "created";
      config: VeritheonConfig;
      configPath: string;
      yaml: string;
    })
  | (InitializationBase & {
      status: "awaiting-approval";
      proposedConfig?: VeritheonConfig;
      proposedYaml?: string;
    })
  | (InitializationBase & {
      status: "existing-config";
      existingConfigFiles: string[];
      configPath: string;
      proposedConfig?: VeritheonConfig;
      proposedYaml?: string;
    })
  | (InitializationBase & { status: "invalid-selection"; errors: string[] })
  | (InitializationBase & { status: "invalid-generated-config"; errors: string[] })
  | (InitializationBase & { status: "inspection-failed"; errors: string[] })
  | (InitializationBase & { status: "write-failed"; errors: string[] });

export async function findVeritheonConfigFiles(projectRoot: string): Promise<string[]> {
  const root = resolve(projectRoot);
  const found: string[] = [];
  for (const name of [PROOFRAIL_CONFIG_FILE_NAME, PROOFRAIL_CONFIG_ALT_FILE_NAME]) {
    try {
      await stat(join(root, name));
      found.push(join(root, name));
    } catch {
      continue;
    }
  }
  return found;
}

/** @deprecated Use findVeritheonConfigFiles. */
export const findProofrailConfigFiles = findVeritheonConfigFiles;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function errorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : "";
  }
  return "";
}

function buildProposal(
  profile: VerificationProfile,
  recommendations: readonly VerificationRecommendation[],
): { config?: VeritheonConfig; yaml?: string } {
  if (profile === "custom") {
    return {};
  }
  const config: VeritheonConfig = {
    version: VERITHEON_CONFIG_VERSION,
    profile,
    verification: resolveVerificationForProfile({
      profile,
      approvedRecommendations: recommendations,
    }),
  };
  return { config, yaml: serializeVeritheonConfig(config) };
}

export async function initializeProject(
  options: InitializeProjectOptions,
): Promise<InitializationResult> {
  const profile: VerificationProfile = options.profile ?? "standard";
  const projectRoot = resolve(options.projectRoot);
  const configPath = join(projectRoot, PROOFRAIL_CONFIG_FILE_NAME);

  let inspection: InspectionReport;
  try {
    inspection = await inspectProject(projectRoot);
  } catch (error) {
    if (error instanceof ProjectInspectionError) {
      return {
        status: "inspection-failed",
        recommendations: [],
        warnings: [],
        approval: { state: "not-provided" },
        errors: [error.message],
      };
    }
    throw error;
  }

  const recommendations = recommendVerifications(inspection);
  const warnings: string[] = [];
  const hasExplicitSelection =
    profile === "custom"
      ? options.customVerification !== undefined
      : options.selectedChecks !== undefined;
  const approval: InitializationBase["approval"] = {
    state: hasExplicitSelection ? "explicit-selection-provided" : "not-provided",
  };

  const existingConfigFiles = await findVeritheonConfigFiles(projectRoot);
  const overwriteExisting = options.overwriteExisting === true;

  let proposal: { config?: VeritheonConfig; yaml?: string };
  try {
    proposal = buildProposal(profile, recommendations);
  } catch {
    proposal = {};
  }

  if (existingConfigFiles.length > 0 && !overwriteExisting) {
    return {
      status: "existing-config",
      inspection,
      recommendations,
      warnings,
      approval,
      existingConfigFiles,
      configPath,
      ...(proposal.config !== undefined ? { proposedConfig: proposal.config } : {}),
      ...(proposal.yaml !== undefined ? { proposedYaml: proposal.yaml } : {}),
    };
  }

  if (!hasExplicitSelection) {
    if (profile === "custom") {
      warnings.push(
        'Profile "custom" requires explicit customVerification lists; no proposal can be generated automatically',
      );
    }
    return {
      status: "awaiting-approval",
      inspection,
      recommendations,
      warnings,
      approval,
      ...(proposal.config !== undefined ? { proposedConfig: proposal.config } : {}),
      ...(proposal.yaml !== undefined ? { proposedYaml: proposal.yaml } : {}),
    };
  }

  const recommendedIds = new Set(recommendations.map((recommendation) => recommendation.checkId));
  if (profile !== "custom") {
    const selected = options.selectedChecks ?? [];
    const seenSelected = new Set<VerificationCheckId>();
    const duplicateSelected = new Set<VerificationCheckId>();
    for (const check of selected) {
      if (seenSelected.has(check)) {
        duplicateSelected.add(check);
      }
      seenSelected.add(check);
    }
    if (duplicateSelected.size > 0) {
      return {
        status: "invalid-selection",
        inspection,
        recommendations,
        warnings,
        approval,
        errors: [...duplicateSelected].map(
          (check) =>
            `Check "${check}" was selected more than once; each check can be approved only once`,
        ),
      };
    }
    const unsupported = selected.filter((check) => !recommendedIds.has(check));
    if (unsupported.length > 0) {
      return {
        status: "invalid-selection",
        inspection,
        recommendations,
        warnings,
        approval,
        errors: unsupported.map(
          (check) =>
            `Check "${check}" was selected but is not recommended for detected capabilities; only detected and recommended checks can be approved for profile "${profile}"`,
        ),
      };
    }
  } else {
    const customChecks = [
      ...(options.customVerification?.required ?? []),
      ...(options.customVerification?.optional ?? []),
    ];
    for (const check of customChecks) {
      if (VERIFICATION_CHECK_IDS.includes(check) && !recommendedIds.has(check)) {
        warnings.push(
          `Check "${check}" is configured by the custom profile without supporting detection evidence; it will not be treated as executed or passed`,
        );
      }
    }
  }

  const selectedRecommendations =
    profile === "custom"
      ? []
      : recommendations.filter((recommendation) =>
          (options.selectedChecks ?? []).includes(recommendation.checkId),
        );

  let config: VeritheonConfig;
  try {
    config = {
      version: VERITHEON_CONFIG_VERSION,
      profile,
      verification: resolveVerificationForProfile({
        profile,
        ...(profile !== "custom" ? { approvedRecommendations: selectedRecommendations } : {}),
        ...(options.customVerification !== undefined
          ? { customVerification: options.customVerification }
          : {}),
      }),
    };
  } catch (error) {
    if (error instanceof ProfileResolutionError) {
      return {
        status: "invalid-selection",
        inspection,
        recommendations,
        warnings,
        approval,
        errors: [error.message],
      };
    }
    throw error;
  }

  if (config.verification.required.length === 0 && config.verification.optional.length === 0) {
    warnings.push(
      "The generated configuration contains no checks; nothing will be verified until checks are configured",
    );
  }

  let yaml: string;
  try {
    yaml = serializeVeritheonConfig(config);
  } catch (error) {
    return {
      status: "invalid-generated-config",
      inspection,
      recommendations,
      warnings,
      approval,
      errors: [errorMessage(error)],
    };
  }

  const reparsed = parseVeritheonConfigYaml(yaml);
  if (!reparsed.success) {
    return {
      status: "invalid-generated-config",
      inspection,
      recommendations,
      warnings,
      approval,
      errors: formatConfigValidationIssues(reparsed.issues),
    };
  }
  config = reparsed.config;

  try {
    await writeFile(configPath, yaml, {
      encoding: "utf8",
      flag: overwriteExisting ? "w" : "wx",
    });
  } catch (error) {
    if (errorCode(error) === "EEXIST") {
      return {
        status: "existing-config",
        inspection,
        recommendations,
        warnings,
        approval,
        existingConfigFiles: [configPath],
        configPath,
      };
    }
    return {
      status: "write-failed",
      inspection,
      recommendations,
      warnings,
      approval,
      errors: [`Cannot write configuration file "${configPath}": ${errorMessage(error)}`],
    };
  }

  return {
    status: "created",
    inspection,
    recommendations,
    warnings,
    approval,
    config,
    configPath,
    yaml,
  };
}
