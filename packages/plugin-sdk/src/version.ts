const MAX_SAFE_COMPONENT = "9007199254740991";

export const CURRENT_PLUGIN_CONTRACT_VERSION = "1.0.0" as const;
export const SUPPORTED_PLUGIN_CONTRACT_VERSIONS = [CURRENT_PLUGIN_CONTRACT_VERSION] as const;
export type SupportedPluginContractVersion = (typeof SUPPORTED_PLUGIN_CONTRACT_VERSIONS)[number];

export interface ParsedVersion {
  readonly major: string;
  readonly minor: string;
  readonly patch: string;
  readonly version: string;
}

export type VersionRange =
  | { readonly kind: "exact"; readonly version: ParsedVersion }
  | { readonly kind: "caret"; readonly base: ParsedVersion };

const COMPONENT_PATTERN = /^(0|[1-9][0-9]*)$/u;
const VERSION_PATTERN = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/u;

function componentIsSafe(component: string): boolean {
  if (!COMPONENT_PATTERN.test(component)) {
    return false;
  }
  if (component.length !== MAX_SAFE_COMPONENT.length) {
    return component.length < MAX_SAFE_COMPONENT.length;
  }
  return component <= MAX_SAFE_COMPONENT;
}

function compareComponent(a: string, b: string): -1 | 0 | 1 {
  if (a.length !== b.length) {
    return a.length < b.length ? -1 : 1;
  }
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

function compareParsed(a: ParsedVersion, b: ParsedVersion): -1 | 0 | 1 {
  const major = compareComponent(a.major, b.major);
  if (major !== 0) {
    return major;
  }
  const minor = compareComponent(a.minor, b.minor);
  if (minor !== 0) {
    return minor;
  }
  return compareComponent(a.patch, b.patch);
}

export function parseStrictVersion(value: string): ParsedVersion | undefined {
  const match = VERSION_PATTERN.exec(value);
  if (match === null) {
    return undefined;
  }
  const [, major, minor, patch] = match as unknown as [string, string, string, string];
  if (!componentIsSafe(major) || !componentIsSafe(minor) || !componentIsSafe(patch)) {
    return undefined;
  }
  return { major, minor, patch, version: value };
}

export function isStrictVersion(value: string): boolean {
  return parseStrictVersion(value) !== undefined;
}

export function compareVersions(a: string, b: string): -1 | 0 | 1 | undefined {
  const parsedA = parseStrictVersion(a);
  const parsedB = parseStrictVersion(b);
  if (parsedA === undefined || parsedB === undefined) {
    return undefined;
  }
  return compareParsed(parsedA, parsedB);
}

export function versionsEqual(a: string, b: string): boolean {
  return parseStrictVersion(a) !== undefined && a === b;
}

export function parseVersionRange(value: string): VersionRange | undefined {
  if (value.startsWith("^")) {
    const base = parseStrictVersion(value.slice(1));
    return base === undefined ? undefined : { kind: "caret", base };
  }
  const version = parseStrictVersion(value);
  return version === undefined ? undefined : { kind: "exact", version };
}

export function isVersionInRange(version: string, range: VersionRange): boolean {
  const parsed = parseStrictVersion(version);
  if (parsed === undefined) {
    return false;
  }
  if (range.kind === "exact") {
    return parsed.version === range.version.version;
  }
  if (compareParsed(parsed, range.base) < 0) {
    return false;
  }
  const { base } = range;
  if (base.major !== "0") {
    return parsed.major === base.major;
  }
  if (base.minor !== "0") {
    return parsed.major === "0" && parsed.minor === base.minor;
  }
  return parsed.major === "0" && parsed.minor === "0" && parsed.patch === base.patch;
}

export function satisfiesRange(version: string, rangeValue: string): boolean {
  const range = parseVersionRange(rangeValue);
  return range !== undefined && isVersionInRange(version, range);
}

export function isSupportedContractVersion(value: string): boolean {
  return (SUPPORTED_PLUGIN_CONTRACT_VERSIONS as readonly string[]).includes(value);
}

export type CompatibilityFailure =
  "invalid-contract-range" | "contract-version" | "invalid-core-range" | "core-version";

export interface CompatibilityRequirement {
  readonly contractVersionRange: string;
  readonly coreVersionRange: string;
}

export interface HostVersions {
  readonly contractVersion: string;
  readonly coreVersion: string;
}

export type CompatibilityEvaluation =
  | { readonly compatible: true }
  | { readonly compatible: false; readonly failures: readonly CompatibilityFailure[] };

export function evaluateCompatibility(
  requirement: CompatibilityRequirement,
  host: HostVersions,
): CompatibilityEvaluation {
  const failures: CompatibilityFailure[] = [];

  const contractRange = parseVersionRange(requirement.contractVersionRange);
  if (contractRange === undefined) {
    failures.push("invalid-contract-range");
  } else if (
    !isSupportedContractVersion(host.contractVersion) ||
    !isVersionInRange(host.contractVersion, contractRange)
  ) {
    failures.push("contract-version");
  }

  const coreRange = parseVersionRange(requirement.coreVersionRange);
  if (coreRange === undefined) {
    failures.push("invalid-core-range");
  } else if (!isVersionInRange(host.coreVersion, coreRange)) {
    failures.push("core-version");
  }

  return failures.length === 0 ? { compatible: true } : { compatible: false, failures };
}
