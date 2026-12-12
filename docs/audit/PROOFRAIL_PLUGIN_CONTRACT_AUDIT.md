# Proofrail — Plugin Contract Audit (SDK vs. Specification)

Scope: `packages/plugin-sdk/src/{manifest,version,paths,execution,validation}.ts` against Plugin Contract Specification §§4–5, 12 and ADR-012 §§2.4–2.6, 2.12. All line references are to current committed source.

## Verified conforming

- **Identity/version:** reverse-domain ID grammar + 128 limit (`manifest.ts:28-29, 32-39`); strict `MAJOR.MINOR.PATCH`, no leading zeros/`v`/prerelease/build, safe-integer bound via exact string comparison (`version.ts` `parseStrictVersion`, `manifest.ts:41-46`); check-ID grammar (`manifest.ts:30, 58-62`).
- **Compatibility:** exact/caret only, standard zero-major caret semantics, over-bound bases rejected (`version.ts` `parseVersionRange`/`isVersionInRange`); contract version exactly `1.0.0` (`CURRENT_PLUGIN_CONTRACT_VERSION`, `execution.ts:53-56`); `evaluateCompatibility` distinguishes invalid-range from version-mismatch failures.
- **Manifest (v1):** strict objects at every level (unknown fields rejected), required/optional split per Spec §5.3, array bounds/uniqueness (checks 1–32, permissions ≤4, OSes ≤3), entrypoint `node-process` + `.js/.mjs/.cjs`, config schema lowercase `.json`, HTTPS-only publisher URL without credentials (`manifest.ts`).
- **Execution data:** `ExecutionRequest` (exact contract, absolute `projectPath` enforced `execution.ts:76-78`, required non-`undefined` `configuration` `:80-82`, configuration contents never interpreted), `Finding` (severity enum, unique IDs ≤1000/response, `column` requires `line`, location path = relative-POSIX syntax only), `PluginDiagnostic`, `ArtifactReference` (canonical optional `sha256`), `ExecutionResponse` (plugin-reported statuses only, ≤1000/100/100 caps, duplicate-ID and dangling-`evidenceRef` rejection, identity cross-check helper). Supervisor statuses (`timeout`, `cancelled`) are representable only in the separately exported full-status schema, never as plugin-reported values. No gate/trust/run-outcome fields exist in any schema; strict objects reject forged ones.
- **Paths:** one pure validator (`paths.ts` `isSafeRelativePosixPath`) implementing §5.10 exactly (C0/C1/DEL, Windows-invalid set, trailing dot/space, device names, no normalization, 512 code points); extension helpers keep entrypoint/config rules field-specific; SDK performs syntax only — no containment/existence/filesystem claims.
- **Untrusted-data posture:** every contract object is strict, bounded, and runtime-validated; malformed plugin results fail as whole-response validation errors (no truncation, no partial acceptance), keeping error distinguishable from policy failure at the schema layer.

## Contract gaps / nits (non-blocking for Batch 2B)

- **AUD-02 (Low):** `hasControlCharacters` (`validation.ts:38-49`) rejects C0+DEL only, so C1 controls pass in manifest text fields (`name`, `description`, publisher) and bounded execution fields, where Spec §5.3/§12.1 say generically "no control characters." Path fields are unaffected (paths.ts rejects C1). Registry inherits SDK manifest behavior as-is.
- **AUD-03 (Low):** Empty `description: ""` is rejected by the SDK (min length 1 via `boundedText`) although Spec §5.3 states only the ≤1024 maximum for this optional field. Harmless stricter behavior; encode in Batch 2B expectations.
- **Deferred by design (not gaps):** `AbortSignal`/cancellation, transport framing, timeout enforcement, configuration-schema evaluation, semantic finding-path containment vs `projectPath`, and artifact storage/hash authority — all explicitly future-milestone (Spec §§5.9, 12.1–12.4, 12.6). The SDK correctly contains no execution host, loader, or signal plumbing.
- **`projectPath` absoluteness** is SDK-enforced post-audit-correction (portable POSIX/drive/UNC check in `paths.ts` `isAbsolutePath`), matching Spec §12.1; `configuration` presence/non-`undefined` likewise enforced. Both were verified in source and tests.

Verdict for the SDK as Batch 2B's contract foundation: **sufficient and strict**; no contract change is required before discovery/registration work.
