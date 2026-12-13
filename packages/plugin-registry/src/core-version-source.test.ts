import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { evaluateCompatibility } from "@veritheon/plugin-sdk";
import { describe, expect, it } from "vitest";

import { PluginRegistry } from "./registry.js";

const srcDir = dirname(fileURLToPath(import.meta.url));

describe("core version source agreement", () => {
  it("uses the canonical packages/core/package.json version injected by the test harness", () => {
    const manifest = JSON.parse(
      readFileSync(join(srcDir, "..", "..", "core", "package.json"), "utf8"),
    ) as { version: string };

    const registry = new PluginRegistry({
      coreVersion: manifest.version,
      contractVersion: "1.0.0",
      hostOperatingSystem: "linux",
      policy: { approvals: [], disabledPlugins: [] },
    });

    expect(registry.hostContext.coreVersion).toBe(manifest.version);
    const evaluation = evaluateCompatibility(
      { contractVersionRange: "^1.0.0", coreVersionRange: manifest.version },
      {
        contractVersion: registry.hostContext.contractVersion,
        coreVersion: registry.hostContext.coreVersion,
      },
    );
    expect(evaluation).toEqual({ compatible: true });
  });
});
