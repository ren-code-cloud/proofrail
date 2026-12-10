import type { InspectionDiagnostic } from "./types.js";

export interface PackageJsonSummary {
  dependencies: ReadonlySet<string>;
  scriptNames: ReadonlySet<string>;
  packageManager?: string;
  hasJestConfigKey: boolean;
  hasPrettierConfigKey: boolean;
  hasNodeEngine: boolean;
}

export interface PackageJsonParseOutcome {
  summary: PackageJsonSummary | null;
  diagnostics: InspectionDiagnostic[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringRecord(
  value: unknown,
  field: string,
  diagnostics: InspectionDiagnostic[],
): Record<string, string> {
  if (value === undefined) {
    return {};
  }
  if (!isPlainObject(value)) {
    diagnostics.push({
      severity: "warning",
      code: "invalid-manifest-field",
      source: "package.json",
      message: `package.json field "${field}" must be an object; it was ignored`,
    });
    return {};
  }
  const result: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "string") {
      result[key] = entry;
    }
  }
  return result;
}

export function parsePackageJsonText(text: string): PackageJsonParseOutcome {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {
      summary: null,
      diagnostics: [
        {
          severity: "warning",
          code: "invalid-manifest",
          source: "package.json",
          message: "package.json is not valid JSON; package metadata was ignored",
        },
      ],
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      summary: null,
      diagnostics: [
        {
          severity: "warning",
          code: "invalid-manifest",
          source: "package.json",
          message: "package.json must contain a JSON object; package metadata was ignored",
        },
      ],
    };
  }

  const diagnostics: InspectionDiagnostic[] = [];
  const dependencies = new Set<string>([
    ...Object.keys(stringRecord(parsed["dependencies"], "dependencies", diagnostics)),
    ...Object.keys(stringRecord(parsed["devDependencies"], "devDependencies", diagnostics)),
  ]);
  const scripts = stringRecord(parsed["scripts"], "scripts", diagnostics);

  const engines = parsed["engines"];
  const hasNodeEngine = isPlainObject(engines) && typeof engines["node"] === "string";
  const packageManager =
    typeof parsed["packageManager"] === "string" && parsed["packageManager"].trim() !== ""
      ? parsed["packageManager"]
      : undefined;

  return {
    summary: {
      dependencies,
      scriptNames: new Set(Object.keys(scripts)),
      ...(packageManager !== undefined ? { packageManager } : {}),
      hasJestConfigKey: isPlainObject(parsed["jest"]),
      hasPrettierConfigKey: isPlainObject(parsed["prettier"]),
      hasNodeEngine,
    },
    diagnostics,
  };
}
