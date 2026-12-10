import { describe, expect, it } from "vitest";

import { validateApprovalPolicySnapshot } from "./snapshot.js";

const DIGEST = "a".repeat(64);

function validRecord(): Record<string, unknown> {
  return {
    pluginId: "org.example.vitest",
    pluginVersion: "1.2.3",
    manifestDigest: DIGEST,
    authority: { kind: "organization", id: "acme-platform-team" },
  };
}

function issuesOf(value: unknown): string[] {
  const result = validateApprovalPolicySnapshot(value);
  expect(result.success).toBe(false);
  if (result.success) {
    throw new Error("expected validation failure");
  }
  return result.issues.map((issue) => `${issue.path}: ${issue.message}`);
}

describe("approval policy snapshot validation", () => {
  it("accepts an empty snapshot", () => {
    expect(validateApprovalPolicySnapshot({ approvals: [], disabledPlugins: [] }).success).toBe(
      true,
    );
  });

  it("accepts a valid snapshot with approvals and disabled entries", () => {
    const result = validateApprovalPolicySnapshot({
      approvals: [validRecord()],
      disabledPlugins: [{ pluginId: "org.example.old", pluginVersion: "0.1.0" }],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.value.approvals).toHaveLength(1);
      expect(result.value.disabledPlugins).toHaveLength(1);
    }
  });

  it("rejects missing required snapshot and record fields", () => {
    expect(issuesOf({ disabledPlugins: [] }).join(" ")).toContain("approvals");
    expect(issuesOf({ approvals: [] }).join(" ")).toContain("disabledPlugins");
    expect(issuesOf(null).join(" ")).toContain("snapshot");
    expect(issuesOf([]).join(" ")).toContain("snapshot");
    for (const field of ["pluginId", "pluginVersion", "manifestDigest", "authority"]) {
      const record = validRecord();
      delete record[field];
      expect(issuesOf({ approvals: [record], disabledPlugins: [] }).join(" "), field).toContain(
        field,
      );
    }
  });

  it("rejects unknown fields at snapshot, record, and authority levels", () => {
    expect(
      issuesOf({ approvals: [], disabledPlugins: [], projectApprovals: [] }).join(" "),
    ).toContain("projectApprovals");
    const record = validRecord();
    record["selfApproved"] = true;
    expect(issuesOf({ approvals: [record], disabledPlugins: [] }).join(" ")).toContain(
      "selfApproved",
    );
    const authorityRecord = validRecord();
    (authorityRecord["authority"] as Record<string, unknown>)["signature"] = "forged";
    expect(issuesOf({ approvals: [authorityRecord], disabledPlugins: [] }).join(" ")).toContain(
      "signature",
    );
  });

  it("enforces authority provenance shape", () => {
    for (const authority of [
      undefined,
      null,
      "acme",
      { kind: "project", id: "repo" },
      { kind: "user", id: "" },
      { kind: "user", id: "   " },
      { kind: "user", id: 42 },
      { id: "acme" },
      { kind: "organization" },
    ]) {
      const record = validRecord();
      record["authority"] = authority;
      expect(
        validateApprovalPolicySnapshot({ approvals: [record], disabledPlugins: [] }).success,
        JSON.stringify(authority),
      ).toBe(false);
    }
    const userRecord = validRecord();
    userRecord["authority"] = { kind: "user", id: "alice" };
    expect(
      validateApprovalPolicySnapshot({ approvals: [userRecord], disabledPlugins: [] }).success,
    ).toBe(true);
  });

  it("requires canonical 64-lowercase-hex digests with no prefix", () => {
    for (const manifestDigest of [
      "A".repeat(64),
      `sha256:${DIGEST}`,
      "abc",
      "g".repeat(64),
      `${DIGEST}extra`,
      42,
    ]) {
      const record = validRecord();
      record["manifestDigest"] = manifestDigest;
      expect(
        validateApprovalPolicySnapshot({ approvals: [record], disabledPlugins: [] }).success,
        String(manifestDigest).slice(0, 16),
      ).toBe(false);
    }
  });

  it("validates plugin identity and version inside records", () => {
    const badId = validRecord();
    badId["pluginId"] = "Vitest";
    expect(
      validateApprovalPolicySnapshot({ approvals: [badId], disabledPlugins: [] }).success,
    ).toBe(false);
    const badVersion = validRecord();
    badVersion["pluginVersion"] = "9007199254740992.0.0";
    expect(
      validateApprovalPolicySnapshot({ approvals: [badVersion], disabledPlugins: [] }).success,
    ).toBe(false);
    const badDisabled = { approvals: [], disabledPlugins: [{ pluginId: "org.example.x" }] };
    expect(validateApprovalPolicySnapshot(badDisabled).success).toBe(false);
  });

  it("rejects duplicate approval tuples and duplicate disabled entries", () => {
    const dupApproval = {
      approvals: [validRecord(), { ...validRecord(), authority: { kind: "user", id: "bob" } }],
      disabledPlugins: [],
    };
    expect(issuesOf(dupApproval).join(" ")).toContain("Duplicate approval");
    const sameIdVersionDifferentDigest = {
      approvals: [validRecord(), { ...validRecord(), manifestDigest: "b".repeat(64) }],
      disabledPlugins: [],
    };
    expect(validateApprovalPolicySnapshot(sameIdVersionDifferentDigest).success).toBe(true);
    const dupDisabled = {
      approvals: [],
      disabledPlugins: [
        { pluginId: "org.example.x", pluginVersion: "1.0.0" },
        { pluginId: "org.example.x", pluginVersion: "1.0.0" },
      ],
    };
    expect(issuesOf(dupDisabled).join(" ")).toContain("Duplicate disabled");
  });
});
