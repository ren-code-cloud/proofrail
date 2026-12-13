import { describe, expect, it } from "vitest";

import {
  validateExecutionRequestValue,
  validateExecutionResponseForIdentity,
  validateExecutionResponseValue,
  type ExecutionRequest,
  type ExecutionResponse,
} from "./execution.js";

function validRequest(): ExecutionRequest {
  return {
    contractVersion: "1.0.0",
    executionId: "exec-1",
    runId: "run-1",
    pluginId: "org.example.vitest",
    pluginVersion: "1.2.3",
    projectPath: "C:\\projects\\demo",
    sourceRevision: "abc123",
    configuration: { bail: true },
  };
}

function validResponse(): ExecutionResponse {
  return {
    contractVersion: "1.0.0",
    pluginId: "org.example.vitest",
    pluginVersion: "1.2.3",
    executionId: "exec-1",
    status: "failed",
    findings: [
      {
        id: "finding-1",
        severity: "high",
        message: "Assertion failed",
        ruleId: "vitest/assert",
        location: { path: "src/example.test.ts", line: 12, column: 3 },
        evidenceRef: "artifact-1",
      },
    ],
    diagnostics: [{ code: "TOOL_EXIT", message: "Tool exited with code 1" }],
    artifacts: [
      {
        id: "artifact-1",
        kind: "junit-report",
        path: "reports/junit.xml",
        mediaType: "application/xml",
      },
    ],
    summary: "1 failed",
  };
}

describe("execution request schema", () => {
  it("accepts a valid request and does not evaluate configuration contents", () => {
    const request = validRequest();
    (request as Record<string, unknown>)["configuration"] = { anything: [1, "x", null] };
    expect(validateExecutionRequestValue(request).success).toBe(true);
  });

  it("requires a defined configuration value but accepts arbitrary values including null", () => {
    for (const configuration of [null, {}, [], "text", 42, true]) {
      expect(
        validateExecutionRequestValue({ ...validRequest(), configuration }).success,
        JSON.stringify(configuration),
      ).toBe(true);
    }
    const undefinedConfig = validRequest();
    (undefinedConfig as Record<string, unknown>)["configuration"] = undefined;
    expect(validateExecutionRequestValue(undefinedConfig).success).toBe(false);
    const missingConfig = { ...validRequest() } as Record<string, unknown>;
    delete missingConfig["configuration"];
    expect(validateExecutionRequestValue(missingConfig).success).toBe(false);
  });

  it("requires the exact supported contract version", () => {
    for (const contractVersion of ["1.1.0", "1.0.1", "2.0.0", "0.9.0", ""]) {
      expect(
        validateExecutionRequestValue({ ...validRequest(), contractVersion }).success,
        contractVersion,
      ).toBe(false);
    }
  });

  it("requires an absolute projectPath (POSIX, Windows drive, or UNC)", () => {
    for (const projectPath of [
      "/projects/demo",
      "/",
      "C:\\projects\\demo",
      "C:/projects/demo",
      "C:\\",
      "\\\\server\\share\\project",
      "//server/share/project",
    ]) {
      expect(
        validateExecutionRequestValue({ ...validRequest(), projectPath }).success,
        projectPath,
      ).toBe(true);
    }
    for (const projectPath of [
      "projects/demo",
      ".",
      "..",
      "./demo",
      "../demo",
      "C:demo",
      "C:",
      "C:projects\\demo",
      "\\projects\\demo",
      "",
    ]) {
      expect(
        validateExecutionRequestValue({ ...validRequest(), projectPath }).success,
        JSON.stringify(projectPath),
      ).toBe(false);
    }
  });

  it("still enforces projectPath length and control-character limits", () => {
    expect(
      validateExecutionRequestValue({
        ...validRequest(),
        projectPath: `/${"a".repeat(4096)}`,
      }).success,
    ).toBe(false);
    expect(
      validateExecutionRequestValue({
        ...validRequest(),
        projectPath: "/projects/de\u0000mo",
      }).success,
    ).toBe(false);
    expect(
      validateExecutionRequestValue({
        ...validRequest(),
        projectPath: `/${"a".repeat(4095)}`,
      }).success,
    ).toBe(true);
  });

  it("rejects invalid identity fields and unknown fields", () => {
    expect(validateExecutionRequestValue({ ...validRequest(), pluginId: "Vitest" }).success).toBe(
      false,
    );
    expect(validateExecutionRequestValue({ ...validRequest(), pluginVersion: "1.0" }).success).toBe(
      false,
    );
    expect(
      validateExecutionRequestValue({ ...validRequest(), executionId: "x".repeat(129) }).success,
    ).toBe(false);
    expect(validateExecutionRequestValue({ ...validRequest(), signal: {} }).success).toBe(false);
  });

  it("rejects C1 controls in executionId and runId", () => {
    for (const control of ["\u0085", "\u009b"]) {
      expect(
        validateExecutionRequestValue({
          ...validRequest(),
          executionId: `bad${control}id`,
        }).success,
        JSON.stringify(control),
      ).toBe(false);
      expect(
        validateExecutionRequestValue({ ...validRequest(), runId: `bad${control}id` }).success,
        JSON.stringify(control),
      ).toBe(false);
    }
  });
});

describe("execution response schema", () => {
  it("accepts a valid response", () => {
    expect(validateExecutionResponseValue(validResponse()).success).toBe(true);
  });

  it("accepts every plugin-reported status", () => {
    for (const status of ["passed", "failed", "error", "skipped"] as const) {
      expect(validateExecutionResponseValue({ ...validResponse(), status }).success, status).toBe(
        true,
      );
    }
  });

  it("rejects supervisor-owned statuses in plugin responses", () => {
    for (const status of ["timeout", "cancelled", "blocked", "needs_review", "incomplete"]) {
      expect(validateExecutionResponseValue({ ...validResponse(), status }).success, status).toBe(
        false,
      );
    }
  });

  it("rejects unsupported contract versions", () => {
    for (const contractVersion of ["1.1.0", "2.0.0"]) {
      expect(
        validateExecutionResponseValue({ ...validResponse(), contractVersion }).success,
        contractVersion,
      ).toBe(false);
    }
  });

  it("rejects quality-gate and overall-outcome fields", () => {
    for (const field of ["qualityGate", "gate", "overallStatus", "projectTrusted", "runOutcome"]) {
      const response = { ...validResponse(), [field]: "passed" };
      expect(validateExecutionResponseValue(response).success, field).toBe(false);
    }
  });

  it("validates finding severities and identifiers", () => {
    const badSeverity = validResponse();
    (badSeverity.findings[0] as Record<string, unknown>)["severity"] = "blocker";
    expect(validateExecutionResponseValue(badSeverity).success).toBe(false);
    const badId = validResponse();
    (badId.findings[0] as Record<string, unknown>)["id"] = "bad id!";
    expect(validateExecutionResponseValue(badId).success).toBe(false);
    const emptyMessage = validResponse();
    (emptyMessage.findings[0] as Record<string, unknown>)["message"] = "";
    expect(validateExecutionResponseValue(emptyMessage).success).toBe(false);
  });

  it("enforces column-requires-line in finding locations", () => {
    const columnOnly = validResponse();
    columnOnly.findings[0]!.location = { path: "src/a.ts", column: 2 };
    expect(validateExecutionResponseValue(columnOnly).success).toBe(false);
    const lineOnly = validResponse();
    lineOnly.findings[0]!.location = { path: "src/a.ts", line: 2 };
    expect(validateExecutionResponseValue(lineOnly).success).toBe(true);
    const zeroLine = validResponse();
    zeroLine.findings[0]!.location = { path: "src/a.ts", line: 0 };
    expect(validateExecutionResponseValue(zeroLine).success).toBe(false);
    const fractional = validResponse();
    fractional.findings[0]!.location = { path: "src/a.ts", line: 1.5 };
    expect(validateExecutionResponseValue(fractional).success).toBe(false);
  });

  it("rejects unsafe finding-location and artifact paths syntactically", () => {
    for (const path of ["/abs/a.ts", "../a.ts", "a\\b.ts", "C:/a.ts", "a//b.ts"]) {
      const response = validResponse();
      response.findings[0]!.location = { path };
      expect(validateExecutionResponseValue(response).success, path).toBe(false);
    }
    for (const path of ["../report.xml", "/report.xml", "reports\\junit.xml"]) {
      const response = validResponse();
      response.artifacts[0]!.path = path;
      expect(validateExecutionResponseValue(response).success, path).toBe(false);
    }
  });

  it("does not apply entrypoint extension rules to finding or artifact paths", () => {
    const response = validResponse();
    response.findings[0]!.location = { path: "Makefile" };
    response.artifacts[0]!.path = "reports/summary-final.txt";
    expect(validateExecutionResponseValue(response).success).toBe(true);
    const tsFinding = validResponse();
    tsFinding.findings[0]!.location = { path: "src/a.ts" };
    expect(validateExecutionResponseValue(tsFinding).success).toBe(true);
  });

  it("requires evidenceRef to resolve within the same response", () => {
    const dangling = validResponse();
    dangling.findings[0]!.evidenceRef = "missing-artifact";
    expect(validateExecutionResponseValue(dangling).success).toBe(false);
    const noRef = validResponse();
    delete noRef.findings[0]!.evidenceRef;
    expect(validateExecutionResponseValue(noRef).success).toBe(true);
  });

  it("rejects duplicate finding and artifact IDs", () => {
    const dupFindings = validResponse();
    dupFindings.findings.push({ ...dupFindings.findings[0]! });
    expect(validateExecutionResponseValue(dupFindings).success).toBe(false);
    const dupArtifacts = validResponse();
    dupArtifacts.artifacts.push({ ...dupArtifacts.artifacts[0]! });
    expect(validateExecutionResponseValue(dupArtifacts).success).toBe(false);
  });

  it("enforces array size bounds without truncation", () => {
    const atLimit = validResponse();
    atLimit.findings = Array.from({ length: 1000 }, (_, i) => ({
      id: `f-${i}`,
      severity: "low" as const,
      message: "m",
    }));
    expect(validateExecutionResponseValue(atLimit).success).toBe(true);
    const overFindings = validResponse();
    overFindings.findings = Array.from({ length: 1001 }, (_, i) => ({
      id: `f-${i}`,
      severity: "low" as const,
      message: "m",
    }));
    expect(validateExecutionResponseValue(overFindings).success).toBe(false);
    const overDiagnostics = validResponse();
    overDiagnostics.diagnostics = Array.from({ length: 101 }, (_, i) => ({
      code: `D${i}`,
      message: "m",
    }));
    expect(validateExecutionResponseValue(overDiagnostics).success).toBe(false);
    const overArtifacts = validResponse();
    overArtifacts.artifacts = Array.from({ length: 101 }, (_, i) => ({
      id: `a-${i}`,
      kind: "log",
      path: `logs/${i}.txt`,
    }));
    expect(validateExecutionResponseValue(overArtifacts).success).toBe(false);
  });

  it("validates artifact sha256 only when present, in canonical form", () => {
    const withHash = validResponse();
    withHash.artifacts[0]!.sha256 = "a".repeat(64);
    expect(validateExecutionResponseValue(withHash).success).toBe(true);
    for (const sha256 of ["A".repeat(64), `sha256:${"a".repeat(64)}`, "abc", "g".repeat(64)]) {
      const response = validResponse();
      response.artifacts[0]!.sha256 = sha256;
      expect(validateExecutionResponseValue(response).success, sha256.slice(0, 12)).toBe(false);
    }
  });

  it("validates diagnostic codes and summary bounds", () => {
    const badCode = validResponse();
    badCode.diagnostics[0]!.code = "bad code!";
    expect(validateExecutionResponseValue(badCode).success).toBe(false);
    const longSummary = validResponse();
    longSummary.summary = "x".repeat(1025);
    expect(validateExecutionResponseValue(longSummary).success).toBe(false);
  });
});

describe("execution response identity verification", () => {
  const expected = {
    pluginId: "org.example.vitest",
    pluginVersion: "1.2.3",
    executionId: "exec-1",
  };

  it("accepts a response matching the expected identity", () => {
    expect(validateExecutionResponseForIdentity(validResponse(), expected).success).toBe(true);
  });

  it("rejects mismatched plugin, version, or execution identity", () => {
    expect(
      validateExecutionResponseForIdentity(
        { ...validResponse(), pluginId: "org.example.other" },
        expected,
      ).success,
    ).toBe(false);
    expect(
      validateExecutionResponseForIdentity({ ...validResponse(), pluginVersion: "9.9.9" }, expected)
        .success,
    ).toBe(false);
    expect(
      validateExecutionResponseForIdentity({ ...validResponse(), executionId: "exec-2" }, expected)
        .success,
    ).toBe(false);
  });
});
