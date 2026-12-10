# Proofrail M3 — Documentation Correction Report

**Scope:** Documentation-only corrections resolving findings F-01 through F-12 from `docs/reports/M3-DOCUMENTATION-CONSISTENCY-AUDIT.md`.  
**Date:** 2026-12-10  
**Result:** All twelve findings resolved in documentation. No M3 functionality was implemented.

## Files changed by this correction pass

1. `docs/adr/ADR-012-plugin-sdk-manifest-and-registry.md`
2. `docs/specifications/Proofrail_Plugin_Contract_Specification_v1.0.md`
3. `docs/adr/README.md`
4. `docs/reports/M3-DOCUMENTATION-CORRECTION-REPORT.md` (this report; newly created)

The original audit report `docs/reports/M3-DOCUMENTATION-CONSISTENCY-AUDIT.md` was deliberately **not** modified, so the original findings remain on record as found.

## Finding dispositions

### F-01 — Official origin → approval → lifecycle mapping — **Resolved**

- **Decision applied (per commission):** Official origin is established only by discovery from a host-designated official/bundled root and carries ADR-004's first-party trust default with **no individual user/org approval record** (`approval.state: "not-required"`, provenance `official-bundled-root`). Third-party plugins require explicit authenticated user/org approval bound to exact ID + version + canonical manifest digest + authority provenance. Origin, approval, compatibility, integrity, and lifecycle are distinct; approval (including the official default) never overrides incompatibility, integrity failure, rejection, or disablement. This adopts ADR-004's official-plugin baseline and the Implementation Plan's "first-party trust defaults" rather than superseding them.
- **ADR-012 changes:** §1 context bullet; §2.7 rewritten (official default, third-party records, authority rules); §2.8 official integrity-gate sentence; §2.9 lifecycle derivation table; §3.3 agent sentence; §4 consequences bullet; §6 criteria 8–11 rewritten.
- **Specification changes:** §6.1 rewritten (approval states incl. `not-required`); §6.3 third-party-only record shape with provenance; §6.4 trust rules rewritten (removed "Official origin does not automatically mean every version is approved"); §7.1 descriptor `approval` field; §7.2 derivation table; §7.3 steps 5–8; §10.2 step 5 now deterministically third-party-only; §11 snapshot/host-context definitions; §14 items 9/14; §15.2 official-classification tests; §17 criterion 5.

### F-02 — Core version single source — **Resolved (documentation); legacy constant retirement intentionally deferred**

- **Decision applied:** `packages/core/package.json` `version` (currently `0.0.0`) is the sole canonical Core version. The existing `PROOFRAIL_VERSION` in `packages/core/src/version.ts` is explicitly identified as **legacy/non-canonical**, must not be used for compatibility decisions, and is **not** modified in M3 (no Core refactoring). The Registry receives the version by injection, must not import Core or read its `package.json` at runtime, and production composition-root wiring remains outside M3 (M7). The repository-level test `packages/plugin-registry/src/core-version-source.test.ts` (test harness reads canonical metadata, injects it, verifies use) owns the agreement check. Specification examples using `0.2.0` are now labeled hypothetical.
- **ADR-012 changes:** §2.6 rewritten (canonical source, legacy-constant disposition, injection rule, named test, hypothetical-example note).
- **Specification changes:** §4 table Core example corrected to current `0.0.0` with hypothetical note; §4.1 rewritten; §5.2 example note; §15.4 named-test bullet; §17 criterion 6.
- **Deferred element (by design, not an open finding):** removing/deriving the legacy `PROOFRAIL_VERSION` constant is a future Core change outside this documentation task, per commission instruction not to modify Core sources.

### F-03 — ADR index and related lists — **Resolved**

- **ADR README changes:** Index gained the ADR-012 row (Accepted, one-line decision); closing sentence updated ("ADR-001 through ADR-010 were made on 2026-12-10. ADR-011 was added during M1. ADR-012 was added for M3…").
- **Harmonization:** Identical related-ADR list (ADR-001, 002, 003, 004, 005, 008, 009, 010) now appears in ADR-012 header, ADR-012 §7 Related Documents, and the Specification header.

### F-04 — Agent approval authority / provenance — **Resolved**

- **Rule added (both documents):** Only an authenticated user/organization authority action can approve a third-party plugin. AI agents, project configuration, project files, repository content, and plugin metadata are never approval authorities and cannot create/mint/substitute approval records. Approval records and the injected snapshot must carry authority provenance (`authority: { kind: "user" | "organization", id }`); records without it are invalid inputs. Persistent storage and user-facing approval workflows remain outside M3.
- **ADR-012 changes:** §2.7 authority rules; §3.3; §6 criterion 8.
- **Specification changes:** §6.2 rewritten; §6.3 record shape; §11 snapshot definitions and `updatePolicySnapshot` invalid-snapshot rejection; §14 item 13; §15.2 provenance tests; §17 criterion 5.

### F-05 — Lifecycle behavior — **Resolved**

- **Normative derivation table** now defines `available`, `awaiting-approval`, `incompatible`, `disabled`, and `rejected` from validity × compatibility × approval state × integrity × disablement, in both documents. Retention is specified: incompatible/awaiting-approval/disabled/integrity-rejected descriptors are retained and listable but never resolvable; pre-key invalid candidates and duplicate attempts produce `rejected` outcomes with diagnostics and insert nothing (no partial registration). Disablement is an exact `{pluginId, pluginVersion}` list in the injected snapshot, separate from approvals. Snapshot updates replace wholesale and re-derive state for all retained descriptors except terminally `rejected` ones.
- **Integrity failure (chosen behavior, per commission):** the existing descriptor is marked `rejected` for the remainder of the Registry instance, resolution fails, same-instance re-registration is a duplicate, and a fresh Registry instance + fresh discovery (plus renewed approval for third-party) is required. No silent replacement.
- **ADR-012 changes:** §2.8 integrity-failure bullets rewritten; §2.9 derivation table, state meanings, disablement/snapshot-update paragraphs; §6 criteria 10–11.
- **Specification changes:** §7.2 rewritten with derivation/retention tables; §7.3 registration order rewritten; §10.3 rewritten; §11 `updatePolicySnapshot`; §15.2 retention/update/integrity tests; §17 criterion 7.

### F-06 — Current contract version — **Resolved**

- **Rule added (both documents):** The current M3 SDK contract version is **`1.0.0`**, the only supported envelope version in M3. Envelope `contractVersion` must match exactly; `1.1.0`/`1.0.1`/`2.0.0` are rejected (no major-version resemblance acceptance). Manifest `compatibility.contractVersion` remains a range evaluated against current `1.0.0`. The Specification document's own header version is explicitly distinct from the execution contract version.
- **ADR-012 changes:** §2.6 contract-version paragraph; §2.12 paragraph; §6 criterion 18 (renumbered).
- **Specification changes:** new §4.4; §12.1 contract rule; §12.7 exact-match verification; §15.1 envelope-rejection tests.

### F-07 — Digest encoding — **Resolved**

- **Rule added (both documents):** Canonical SHA-256 representation is **exactly 64 lowercase hex characters, no `sha256:` prefix**, exact string comparison, no normalization acceptance — for registered digests, third-party approval digests, and artifact digests. Artifact `sha256` is explicitly **optional** (plugin-asserted hint; the authoritative ADR-009 evidence hash is computed by Proofrail at capture/storage in future milestones), and must be canonical when present.
- **ADR-012 changes:** §2.8 first paragraph; §2.7 approval-record digest bullet; §6 criterion 9.
- **Specification changes:** §6.3 record + example (64 lowercase hex, no prefix); §10.1 canonical-encoding paragraph; §12.6 optional-artifact-digest decision; §12.7 verification bullet; §14 item 9; §15.1/§15.2 encoding tests; §17 criterion 8.

### F-08 — Normative Registry contracts — **Resolved**

- **Promotions:** descriptor fields (`should` → `must`, §7.1), diagnostic categories (`should` → `must`, §13), sentinel fixture (`should` → `must`, §15.3), entrypoint existence (`may` → `must` stat-check, §5.8), configuration-schema metadata validation (`may` → `must`, §5.9). Remaining "may" uses are genuine permissions/limits, not softened requirements.
- **Operation contracts:** Specification §11 rewritten with abstract input types (`DiscoveryRoot` with origin kind, `CandidateSource`, `CandidateInput`, `ThirdPartyApprovalRecord`, `ApprovalPolicySnapshot` incl. disabled list, injected host context), result types (`RegistrationOutcome`, `ResolutionFailure`, `RegistryDiagnostic`), and per-operation semantics for `registerCandidate`, `discoverFromRoots`, `list`, `get`, `resolveExact`, `resolveByCheck`, plus `updatePolicySnapshot` re-evaluation/failure behavior. These are abstract data contracts only — no execution, loading, or installation API.
- **Delegation clarified (both documents):** the Registry performs manifest validation on behalf of the host/Core before any future execution use (resolving the apparent ADR-008 tension without superseding it); Core remains responsible for execution-response validation, run status, evidence aggregation, and the quality gate.
- **ADR-012 changes:** §2.2 delegation paragraph; §2.12 closing paragraph.

### F-09 — Validation bounds and grammar — **Resolved**

- **Added tables/rules:** Specification §5.3 (per-field lengths/grammars: name/publisher 1–128 no control chars, description ≤1024, URL HTTPS ≤512 no credentials, ranges ≤64, `providesChecks` 1–32, permissions ≤4 unique, OSes ≤3 unique, paths ≤512) and new §5.10 relative-POSIX path grammar (rejects backslash, absolute, drive-qualified, UNC, `.`/`..`/empty segments, control chars). Plugin-ID regex added to §5.4; check-ID regex `^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$` (≤64) in §5.5. Manifest size restated as 65,536 **bytes** (§5.3, §8.6); YAML alias bound 100 retained.
- **Omitted OS clarified (§5.7):** omission means no manifest-level OS restriction; the Registry still requires the injected host OS to be a supported value (`windows|linux|macos`), and a present list must contain the host OS.
- **Finding paths (§12.4):** SDK performs syntactic validation only; host/Core performs semantic containment against the request's `projectPath` (future execution milestones). Finding/artifact ID grammars, uniqueness within a response, array caps (findings ≤1000, diagnostics ≤100, artifacts ≤100, summary ≤1024), and mandatory `evidenceRef` → artifact-ID resolution are specified in §12.4–§12.7.
- **Entrypoint (§5.8, §7.3):** existence/regular-file `stat` check is mandatory metadata validation; contents are never read or executed; missing entrypoints prevent availability (rejected outcome, no partial registration).
- **ADR-012 changes:** §2.4 byte-measured limit; §2.10 backslash rejection; §2.11 mandatory entrypoint stat-check.

### F-10 — Deterministic discovery — **Resolved**

- **Rule added (both documents):** Roots processed in caller-supplied array order; candidate directory names within a root sorted in locale-independent codepoint order (never locale collation), separators normalized to `/` for comparison; duplicate first-wins follows deterministically from this order across roots. Fan-out limit is a documented Registry option or documented implementation constant (no unbounded default), with a `discovery-limit-exceeded` diagnostic that stops scanning the affected root only. Depth-1 only; no recursion.
- **ADR-012 changes:** §2.10 discovery bullets rewritten.
- **Specification changes:** §8.1 origin-bearing roots; §8.3 rewritten; §8.4 limit behavior; §11 `list` ordering and host-context limit; §15.2 cross-root/fan-out tests.

### F-11 — Check-ID examples — **Resolved**

- **Rule added:** The Registry treats `providesChecks` as generic validated identifiers (syntax + uniqueness only) and does not validate membership in Core's current catalog or any catalog; catalog mapping remains outside M3. Examples now use the current catalog spelling `typecheck` (with `type-check` explicitly flagged as _not_ the current ID) and label `integration-tests`/`security-scan` as syntax-only illustrations, not currently supported Core checks.
- **Specification changes:** §5.5 rewritten with grammar + generic-membership rule + labeled examples; §5.2 example note covers `component-tests`.

### F-12 — Manifest field list reconciliation — **Resolved**

- **ADR-012 §2.4** rewritten with explicit required vs optional field lists, including `description` (optional), `publisher.name` (required), and `publisher.url` (optional, HTTPS-only), and a statement that the Specification §5.3 table controls types/grammars/bounds.
- **Specification §5.3** table updated to match (bounds added; `publisher`/`compatibility`/`entryPoint` object requirements stated).

## Intentionally deferred items (not open findings)

No F-01–F-12 finding is left unresolved. The following existing future-work boundaries are unchanged and were not treated as defects: retiring/deriving the legacy `PROOFRAIL_VERSION` constant (future Core change, F-02); persistent approval storage format and approval UX (external authority/future CLI, F-04 boundary); production composition-root wiring and discovery-root UX defaults (M7); process transport/cancellation/host adapter, configuration-evaluation workflow, whole-package integrity/signatures, and filesystem-race elimination (M4+/enterprise tracks). These remain documented deferrals in ADR-012 §5 and Specification §16.

## Confirmations

- **Accepted M3 package boundaries unchanged:** `@proofrail/plugin-sdk` remains a leaf (Zod only, no Core/Registry/filesystem/process dependencies); `@proofrail/plugin-registry` depends on the SDK (plus YAML/Zod/Node built-ins) and must not import Core; Core acquires no new dependency in M3; future plugins depend on the SDK only. No package was added, removed, merged, or moved by these corrections.
- **No implementation touched:** No source code, tests, package manifests (`package.json`, lockfile, tsconfigs), or other implementation files were modified. Core sources (including `packages/core/src/version.ts`) were read for verification only and were not edited. Only the three documentation files listed above were edited, plus this new report; the original audit report was left unmodified.
- **No scope movement:** Corrections add no plugin execution, loading, subprocess, Docker, installation, database, or CLI-management content to M3. Execution-contract text remains data-schema-only, with transport/cancellation explicitly deferred.
- **No verification claimed:** No tests were run and no CI status is claimed for this documentation pass. Acceptance criteria referencing future local/CI passage remain future implementation gates, unchanged in meaning.

## Final documentation readiness assessment

**READY FOR IMPLEMENTATION** (documentation-corrected), subject to human review of this correction pass.

F-01 and F-02 (High) are resolved: the official first-party trust default vs third-party approval mapping is now a normative truth table consistent with ADR-004, and the Core-version source is unambiguous with the legacy constant explicitly dispositioned and the agreement test named. F-03–F-12 (Medium/Low) are resolved with normative lifecycle/operation contracts, canonical digest and contract-version rules, explicit validation bounds/grammars, deterministic discovery rules, corrected check-ID examples, and a reconciled manifest field list. ADR-012, the Plugin Contract Specification, the ADR index, ADR-004, ADR-008, ADR-010, and the Implementation Plan's M3 section were re-read after editing and are mutually consistent on all corrected points, with no wording found that moves M4+ functionality into M3.

Implementation has not begun. This report stops here for human review and approval.
