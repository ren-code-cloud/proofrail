import { describe, expect, it } from "vitest";

import {
  compareVersions,
  evaluateCompatibility,
  isStrictVersion,
  isSupportedContractVersion,
  parseStrictVersion,
  parseVersionRange,
  satisfiesRange,
  versionsEqual,
} from "./version.js";

describe("strict plugin version parsing", () => {
  it("accepts strict MAJOR.MINOR.PATCH versions", () => {
    expect(parseStrictVersion("0.0.0")).toEqual({
      major: "0",
      minor: "0",
      patch: "0",
      version: "0.0.0",
    });
    expect(isStrictVersion("1.2.3")).toBe(true);
    expect(isStrictVersion("10.20.30")).toBe(true);
    expect(isStrictVersion("9007199254740991.0.0")).toBe(true);
  });

  it("rejects non-strict forms", () => {
    for (const value of [
      "v1.2.3",
      "1.2",
      "1",
      "1.2.3.4",
      "01.2.3",
      "1.02.3",
      "1.2.03",
      "1.2.3-beta.1",
      "1.2.3+build",
      "1.2.x",
      "",
      " 1.2.3",
      "1.2.3 ",
      "-1.2.3",
    ]) {
      expect(parseStrictVersion(value), value).toBeUndefined();
    }
  });

  it("rejects components above Number.MAX_SAFE_INTEGER without rounding", () => {
    expect(isStrictVersion("9007199254740992.0.0")).toBe(false);
    expect(isStrictVersion("0.9007199254740992.0")).toBe(false);
    expect(isStrictVersion("0.0.9007199254740992")).toBe(false);
    expect(isStrictVersion("99999999999999999999.0.0")).toBe(false);
    expect(isStrictVersion("90071992547409910.0.0")).toBe(false);
  });

  it("compares versions exactly", () => {
    expect(compareVersions("1.2.3", "1.2.3")).toBe(0);
    expect(compareVersions("1.2.3", "1.2.4")).toBe(-1);
    expect(compareVersions("1.10.0", "1.2.0")).toBe(1);
    expect(compareVersions("2.0.0", "1.999.999")).toBe(1);
    expect(compareVersions("9007199254740991.0.0", "9007199254740990.0.0")).toBe(1);
    expect(compareVersions("bogus", "1.0.0")).toBeUndefined();
    expect(versionsEqual("1.0.0", "1.0.0")).toBe(true);
    expect(versionsEqual("1.0.0", "1.0.1")).toBe(false);
    expect(versionsEqual("bogus", "bogus")).toBe(false);
  });
});

describe("compatibility ranges", () => {
  it("parses exact and caret ranges only", () => {
    expect(parseVersionRange("1.2.3")?.kind).toBe("exact");
    expect(parseVersionRange("^1.2.3")?.kind).toBe("caret");
    for (const value of [
      "~1.2.3",
      ">=1.2.3",
      "<=1.2.3",
      ">1.2.3",
      "<1.2.3",
      "1.x",
      "1.2.x",
      "*",
      "1.2",
      "^1.2",
      "^1.2.3 || ^2.0.0",
      "1.2.3 - 2.0.0",
      "^1.2.3-beta.1",
      "v1.2.3",
      "^9007199254740992.0.0",
      "",
    ]) {
      expect(parseVersionRange(value), value).toBeUndefined();
    }
  });

  it("evaluates exact ranges by equality", () => {
    expect(satisfiesRange("1.2.3", "1.2.3")).toBe(true);
    expect(satisfiesRange("1.2.4", "1.2.3")).toBe(false);
    expect(satisfiesRange("1.2.2", "1.2.3")).toBe(false);
  });

  it("applies standard caret semantics for major >= 1", () => {
    expect(satisfiesRange("1.2.3", "^1.2.3")).toBe(true);
    expect(satisfiesRange("1.9.9", "^1.2.3")).toBe(true);
    expect(satisfiesRange("2.0.0", "^1.2.3")).toBe(false);
    expect(satisfiesRange("1.2.2", "^1.2.3")).toBe(false);
    expect(satisfiesRange("0.9.9", "^1.2.3")).toBe(false);
  });

  it("applies zero-major caret boundaries", () => {
    expect(satisfiesRange("0.2.3", "^0.2.3")).toBe(true);
    expect(satisfiesRange("0.2.99", "^0.2.3")).toBe(true);
    expect(satisfiesRange("0.3.0", "^0.2.3")).toBe(false);
    expect(satisfiesRange("0.2.2", "^0.2.3")).toBe(false);
    expect(satisfiesRange("1.0.0", "^0.2.3")).toBe(false);
    expect(satisfiesRange("0.0.3", "^0.0.3")).toBe(true);
    expect(satisfiesRange("0.0.4", "^0.0.3")).toBe(false);
    expect(satisfiesRange("0.1.0", "^0.0.3")).toBe(false);
  });

  it("handles caret at the maximum safe major without overflow", () => {
    expect(satisfiesRange("9007199254740991.5.0", "^9007199254740991.0.0")).toBe(true);
    expect(satisfiesRange("9007199254740991.0.0", "^9007199254740991.0.0")).toBe(true);
  });

  it("rejects invalid candidate versions inside ranges", () => {
    expect(satisfiesRange("bogus", "^1.0.0")).toBe(false);
    expect(satisfiesRange("9007199254740992.0.0", "^9007199254740991.0.0")).toBe(false);
  });
});

describe("contract version enforcement", () => {
  it("supports exactly 1.0.0 in M3", () => {
    expect(isSupportedContractVersion("1.0.0")).toBe(true);
    for (const value of ["1.1.0", "1.0.1", "2.0.0", "0.9.0", "bogus", ""]) {
      expect(isSupportedContractVersion(value), value).toBe(false);
    }
  });
});

describe("compatibility evaluation", () => {
  const requirement = { contractVersionRange: "^1.0.0", coreVersionRange: "^0.2.0" };

  it("accepts when both host versions satisfy their ranges", () => {
    expect(
      evaluateCompatibility(requirement, { contractVersion: "1.0.0", coreVersion: "0.2.5" }),
    ).toEqual({ compatible: true });
  });

  it("rejects unsupported contract versions even inside the range", () => {
    expect(
      evaluateCompatibility(requirement, { contractVersion: "1.1.0", coreVersion: "0.2.5" }),
    ).toEqual({ compatible: false, failures: ["contract-version"] });
  });

  it("rejects core versions outside the range", () => {
    expect(
      evaluateCompatibility(requirement, { contractVersion: "1.0.0", coreVersion: "0.3.0" }),
    ).toEqual({ compatible: false, failures: ["core-version"] });
  });

  it("reports invalid ranges distinctly from version mismatches", () => {
    expect(
      evaluateCompatibility(
        { contractVersionRange: ">=1.0.0", coreVersionRange: "1.x" },
        { contractVersion: "1.0.0", coreVersion: "0.2.0" },
      ),
    ).toEqual({ compatible: false, failures: ["invalid-contract-range", "invalid-core-range"] });
  });

  it("reports both version failures together", () => {
    expect(
      evaluateCompatibility(requirement, { contractVersion: "2.0.0", coreVersion: "9.9.9" }),
    ).toEqual({ compatible: false, failures: ["contract-version", "core-version"] });
  });
});
