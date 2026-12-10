# Proofrail M3 — Plugin Documentation Summary (Context Handoff)

**Purpose:** Self-contained handoff summary of

- `docs/adr/ADR-012-plugin-sdk-manifest-and-registry.md` (**Accepted**, 2026-12-10)
- `docs/specifications/Proofrail_Plugin_Contract_Specification_v1.0.md` (**Approved for M3 implementation**, document version 1.0.0)

for use as primary context in future architecture/implementation discussions. This summary does not modify or supersede either source; section references (§) point back to them. **M3 implementation has not begun** — everything below is accepted design/documentation, not existing code.

---

## 1. Project Context

Proofrail is an extensible software verification platform: established testing/analysis tools are orchestrated through a common plugin interface, their results standardized, and final quality decisions made by Proofrail Core from independently collected evidence — never by the plugin tool or an AI agent claiming its own work is verified (ADR-012 §§1, 2.12).

**M3 (Plugin SDK and Registry)** is the plugin-foundation milestone. Its job is to define and enforce, _before any plugin code can run_:

- a public, versioned plugin contract (manifest + execution data) in a reusable SDK;
- deterministic, safe discovery/validation/registration of plugin **metadata** in a Registry;
- explicit compatibility, trust, and integrity rules deciding which exact plugin versions may ever be selected for execution.

M3 deliberately sits before execution: process execution/supervision/isolation belongs to later milestones under ADR-002/ADR-003 (ADR-012 §2.11; Spec §2), actual verification plugins come later (Spec §16), evidence aggregation/quality gating stays with Core (ADR-012 §2.12), and production CLI/composition wiring arrives with future application integration (Spec §4.1 cites CLI/M7). The SDK and Registry are the foundation those later milestones build on without Core ever depending on specific verification tools.

## 2. Architecture Overview

```mermaid
flowchart LR
    subgraph Host["Future trusted host / composition root (outside M3)"]
        H["Injects: Core version, contract version,<br/>host OS, approval snapshot, discovery roots"]
    end
    subgraph SDK["@proofrail/plugin-sdk (leaf)"]
        S["Manifest + execution schemas (Zod)<br/>Identity/version/range validation<br/>Pure helpers"]
    end
    subgraph REG["@proofrail/plugin-registry (in-memory)"]
        R["Discovery → validation → digest →<br/>origin/approval/classification → lifecycle<br/>Exact resolution + revalidation"]
    end
    subgraph CORE["@proofrail/core (unchanged in M3)"]
        C["Inspection/config (M2)<br/>Future: response validation, aggregation,<br/>run status, quality gate"]
    end
    PLUG["Future plugins (depend on SDK only)"]
    H -->|injected context| R
    R -->|depends on| S
    PLUG -.->|authored against, future| S
    R -.->|validated descriptors to future host/Core| C
    H -.->|future execution use| C
```

- **Plugin SDK** (`@proofrail/plugin-sdk`, Spec §3.1): versioned manifest schemas, plugin identity/version validation, compatibility range parsing/evaluation, execution request/response contracts, finding/diagnostic/artifact schemas, Zod runtime validation, shared TypeScript types, pure helpers. Leaf package: Zod only; no Core, Registry, filesystem, or process APIs (ADR-012 §2.1).
- **Plugin Registry** (`@proofrail/plugin-registry`, Spec §3.2): filesystem discovery from explicitly configured roots; manifest loading/validation; SHA-256 digesting; duplicate detection; origin/approval classification; contract/Core/OS compatibility checks; in-memory registration/lifecycle; exact-version and by-check resolution; structured diagnostics. Must not execute/import/load plugin code, must not import Core, must not persist approvals (ADR-012 §2.2). It performs manifest validation **on behalf of** host/Core before any future execution use (ADR-008 delegation, ADR-012 §2.2; Spec §3.2).
- **Core** (`@proofrail/core`): unchanged in M3, gains no dependency on either new package. Core retains execution-response validation, evidence aggregation, run status, and the quality gate (ADR-012 §2.12). A future composition root connects components by dependency injection (ADR-012 §2.3).
- **Dependencies:** `plugin-registry → plugin-sdk` only (plus YAML parser, Zod, Node fs/path/crypto); SDK has zero Proofrail dependencies; future plugins depend on the SDK only (ADR-012 §2.3; Spec §3).
- **Explicitly outside M3:** plugin execution/process supervision, Docker isolation, timeouts/cancellation implementation, transport framing, installation/update workflows, persistent registry/approval storage, databases, hosted APIs/marketplace, signatures/publisher verification, whole-package integrity, CLI plugin management, actual verification plugins (e.g. Vitest/ESLint), plugin configuration UX (ADR-012 §5; Spec §16).

## 3. Accepted Architecture Decisions (ADR-012)

- **Two packages, need-only creation.** SDK and Registry are separate packages (ADR-001 monorepo logic); combined-package and Registry-inside-Core alternatives were rejected (§§3.1–3.2).
- **Core version source of truth:** the `version` field of `packages/core/package.json` (currently `0.0.0`) is the _sole_ canonical source. The existing `PROOFRAIL_VERSION` in `packages/core/src/version.ts` is legacy/non-canonical, must not be used for compatibility, and is not modified in M3. The Registry receives the version by injection — never by importing Core or reading its `package.json`. The named test `packages/plugin-registry/src/core-version-source.test.ts` (test harness only) owns the agreement check. Production wiring is M7 (§2.6; Spec §4.1).
- **Four distinct version dimensions:** manifest version (`manifestVersion`, currently literal `1`), SDK contract version (current **and only supported in M3: `1.0.0`**; envelopes must match exactly — `1.1.0`/`2.0.0` rejected, no major-resemblance acceptance), plugin release version (strict `MAJOR.MINOR.PATCH`), Core version. The Specification document's own header version is distinct from the contract version (§2.6; Spec §4.4).
- **Approval persistence/authority:** approval policy is owned by an independent **user/organization authority**; the Registry never persists approvals. Only the trusted host-controlled authority may construct/inject authoritative snapshots and only the trusted host integration may invoke updates. Project config/files, AI agents, plugin metadata, and all untrusted inputs are never approval authorities. Registry structural validation ≠ authentication; no signature implementation is required in M3 (§2.7; Spec §6.2).
- **Trust model:** origin, approval, compatibility, integrity, lifecycle are distinct and never manifest-self-declared. _Official_ origin comes only from a trusted-host-designated bundled root and carries ADR-004's first-party default (`approval.state: "not-required"`, provenance `"official-bundled-root"`, no individual record). _Third-party_ plugins require explicit authenticated user/org approval bound to exact ID + version + canonical manifest digest + authority provenance (`approved`/`pending`). Approval/default never overrides incompatibility, invalidity, integrity failure, rejection, or disablement. Only trusted host integration may supply authoritative discovery roots/candidate sources; an ordinary input object claiming `kind: "official-bundled"` establishes no trusted provenance by itself, and caller-provided origin claims are not proof of authority (ADR-012 §2.7; Spec §§6.2, 8.1, 11).
- **Discovery/registration:** explicitly configured, origin-bearing roots only; depth-1 (immediate child dirs), roots in caller order, candidate names in codepoint order, bounded fan-out; first `(id, version)` wins deterministically, duplicates rejected; Registry is in-memory keyed by `pluginId@pluginVersion`; multiple versions coexist; latest-version selection is forbidden (§§2.9–2.10; Spec §§7–8, 11).
- **Compatibility/lifecycle rules:** non-matching contract/Core/OS → `incompatible`; precedence after validation is `incompatible` > `disabled` > `awaiting-approval` > `available`; integrity failure at resolution → terminal `rejected` for that instance with fresh-instance-only recovery (§2.9; Spec §7.2).
- **Manifest integrity/resolution:** digest over exact filesystem bytes, canonical form (64 lowercase hex, no prefix), revalidated at every exact resolution together with filesystem revalidation (plugin-directory/entrypoint/configuration-schema re-resolution, containment, and `stat` existence — entrypoint contents never read); any failure ⇒ descriptor `rejected`, no silent replacement, fresh instance + renewed (third-party) approval required. Digest protects manifest bytes only — not publisher identity, entrypoint, or dependencies (§2.8; Spec §10).

## 4. Plugin Contract Summary (Specification)

**Manifest** — standalone YAML `proofrail.plugin.yaml`, `manifestVersion: 1`, ≤65,536 **bytes**, ≤100 YAML aliases, duplicate keys and unknown fields rejected (Spec §§5, 8.6). Required: `id`, `name`, `publisher.name`, `version`, `compatibility.{contractVersion,coreVersion}`, `entryPoint.{kind,path}`, `providesChecks`. Optional: `description`, `publisher.url` (HTTPS only), `permissions`, `supportedOperatingSystems`, `configuration.schemaPath` (Spec §5.3; ADR-012 §2.4).

- **Plugin ID:** ≤128 chars, ≥2 dot-separated lowercase labels, each starting/ending alphanumeric with internal hyphens; exact regex in Spec §5.4. ID/publisher prove nothing about ownership or origin.
- **Plugin version:** strict `MAJOR.MINOR.PATCH`, no leading zeros/`v`/prerelease/build; each component ≤ `Number.MAX_SAFE_INTEGER` (9,007,199,254,740,991), parsed exactly (no lossy `Number` conversion) or rejected (Spec §4.2).
- **Compatibility ranges:** exact or caret only (standard caret incl. `^0.2.3 → <0.3.0`, `^0.0.3 → <0.0.4`); `~`, `>=`, `1.x`, unions etc. rejected; range bases share the numeric limits; evaluated against injected Core version and contract `1.0.0` (Spec §§4.3–4.4).
- **Check IDs:** `providesChecks` (1–32, unique) must match `^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$` ≤64 chars. Registry validates syntax only — **not** membership in Core's catalog (`lint`, `typecheck`, `unit-tests`, `build`, `format-check`); catalog mapping is outside M3 (Spec §5.5).
- **Permissions:** closed enum (`filesystem.read-project`, `filesystem.write-artifacts`, `process.spawn`, `network.access`), unique, ≤4; declaration grants nothing — enforcement is the future supervisor (Spec §5.6).
- **OS:** enum `windows|linux|macos`, unique, ≤3. Omitted = no manifest-level restriction, but injected host OS must still be a supported value; present list must contain the host OS (Spec §5.7).
- **Entrypoint:** `kind: "node-process"` only; relative POSIX path ≤512 chars; extensions `.js/.mjs/.cjs`; Registry must `stat`-verify existence/regular-file (metadata only, never read/execute); missing ⇒ rejected, never `available` (Spec §5.8).
- **Configuration schema:** optional `configuration.schemaPath` — must end in exactly `.json` (it references a JSON Schema data file); path/containment validated, file `stat`-checked if present; contents never executed, `$ref`s never resolved; evaluation workflow deferred until execution exists (Spec §5.9).
- **Path grammar (deterministic, platform-independent):** relative POSIX only — no leading `/`, drive qualifier, UNC, backslashes, empty/`.`/`..` segments, control chars (C0 U+0000–U+001F, C1 U+0080–U+009F, DEL U+007F), Windows-invalid chars (`< > : " | ? *` and `\`), trailing dot/space segments, or reserved device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1–9`, `LPT1–9`). Unicode supported, **no normalization**; ≤512 code points (Spec §§5.10, 9.1). Canonical realpath containment (plugin dir inside root; entrypoint/config inside plugin dir) and symlink-escape rejection apply (§§9.2–9.3).
- **Digest:** SHA-256 over exact manifest bytes (filesystem bytes are the single source in both candidate modes); canonical form is exactly 64 lowercase hex chars, no `sha256:` prefix, exact-equality comparison (Spec §10.1).
- **Candidates:** filesystem mode (Registry reads `manifestPath`; production discovery) vs in-memory mode (supplied bytes must byte-match the filesystem file at registration or be rejected non-resolvable; tests/restricted; resolution always rereads the file) (Spec §§7.3, 10.2, 11).
- **Registry operations:** `registerCandidate`, `discoverFromRoots`, `list`, `get` (exact, any state), `resolveExact` (revalidates manifest bytes/digest **and** filesystem state — plugin/entrypoint/config-schema containment + existence by `stat`; only `available` succeeds, any revalidation failure terminally marks the descriptor `rejected`), `resolveByCheck` (all `available` providers, deterministic order, caller selects), `updatePolicySnapshot` (trusted-host only; wholesale replace + re-derivation). Abstract input/result contracts (`DiscoveryRoot`, `CandidateSource/Input`, `ThirdPartyApprovalRecord`, `ApprovalPolicySnapshot`, `RegistrationOutcome`, `ResolutionFailure`, `RegistryDiagnostic`) are normative in Spec §11; exact TypeScript signatures are implementation choices. Snapshot validation is one all-or-nothing helper for construction and updates — invalid initial snapshot prevents construction.
- **Lifecycle:** retained/listable-but-unresolvable `incompatible`/`disabled`/`awaiting-approval`; only `available` resolves; pre-key failures/duplicates are `rejected` _outcomes_ (nothing inserted); integrity failure ⇒ retained terminal `rejected` (Spec §7.2).
- **Descriptor** must expose id/name/version/manifestVersion/digest/publisher/entryPoint/providesChecks/permissions/OSes/origin/approval/compatibility/lifecycleState/diagnostics/pluginRoot/discovery source — never a loaded module (Spec §7.1).

## 5. Execution Contract (data only — M3 does not execute plugins)

All structures are future-execution data contracts defined and schema-validated in M3; transport, worker lifecycle, cancellation signaling, and loading are explicitly **not** defined (Spec §§12.2, 16).

- **`ExecutionRequest`** (Spec §12.1): `{ contractVersion (exactly "1.0.0"), executionId, runId, pluginId, pluginVersion, projectPath (absolute, host-supplied), sourceRevision?, configuration: unknown }`. Configuration contents are validated by no M3 component; in future execution the plugin validates its own config and reports `error` + diagnostics instead of throwing across the contract.
- **`VerificationPlugin` (author interface):** `execute(request): Promise<ExecutionResponse>` — definition only in M3 (Spec §12.2).
- **`ExecutionResponse`** (Spec §12.7): `{ contractVersion, pluginId, pluginVersion, executionId, status, findings[], diagnostics[], artifacts[], summary?: string ≤1024 }`, strict-object validated; host verifies exact contract version and ID/version/execution identity match; bounds: findings ≤1000, diagnostics ≤100, artifacts ≤100; overflow invalidates the whole response (no silent truncation).
- **`Finding`** (Spec §12.4): unique `id` (1–128, `^[A-Za-z0-9][A-Za-z0-9._-]*$`), `severity` (`critical|high|medium|low|info`), `message` (1–4096), optional `ruleId`, optional `location { path (≤512, relative-POSIX syntax), line?, column? }` — **`column` requires `line`**; `evidenceRef?` must resolve to an artifact `id` in the same response. SDK checks path _syntax_ only; host/Core checks semantic containment inside `projectPath` in future execution milestones. Finding paths do not inherit entrypoint extension restrictions (any/no extension syntactically permitted).
- **`PluginDiagnostic`** (Spec §12.5): `{ code (1–128, same ID grammar), message (1–4096) }`; describes conditions, never replaces status.
- **`ArtifactReference`** (Spec §12.6): `{ id (unique, same grammar), kind (1–64), path (≤512, §5.10 syntax), mediaType? ≤128, sha256? }`. `sha256` is **optional**, canonical when present — a plugin hint; Proofrail computes the authoritative evidence hash at capture/storage (ADR-009, future). Artifact paths likewise do not inherit entrypoint extension restrictions.
- **Status ownership:** plugins may report only `passed|failed|error|skipped`; the supervisor (future) owns `timeout|cancelled`; full model = all six (ADR-012 §2.12; Spec §12.3). Responses must not contain gate/trust claims (`qualityGate`, `gate`, `overallStatus`, `projectTrusted`, `runOutcome`) — strict schemas reject them (Spec §12.8).
- **Core retains:** response validation, evidence aggregation, run-status determination, and the quality-gate decision (ADR-012 §2.12; Spec §§12.7–12.8).

## 6. Security and Trust Boundaries

- **Registry allowed:** read/stat manifest and path metadata within explicitly configured roots; parse YAML safely (size/alias/duplicate-key limits); validate schemas/grammars; compute/compare manifest digests; classify origin/approval/compatibility/lifecycle; retain in-memory descriptors; exact-resolve after revalidation.
- **Registry must never (M3):** import, dynamically load, spawn, or execute plugin entrypoints; read entrypoint source; execute shell commands or configuration schemas; resolve external `$ref`s; install/update plugins; persist approvals or registry state; scan beyond configured roots/depth-1; infer roots from untrusted project configuration (ADR-012 §2.11; Spec §§11, 14, 16).
- **Who can approve:** only an authenticated user/organization authority action, delivered via the trusted host-controlled boundary. AI agents, project configuration/files/repository content, and plugin metadata can **never** approve, supply, replace, or elevate snapshots — at most they may request approval via a future host workflow (ADR-012 §2.7; Spec §6.2).
- **Official origin:** determined solely by trusted-host designation of a bundled root (+ containment). Project-controlled configuration can never self-designate its directory official; plugin ID/publisher claims are ignored for origin, and an ordinary input object claiming `kind: "official-bundled"` without trusted-host supply establishes no provenance (Spec §§6.1, 6.4, 8.1, 11).
- **Manifest hashing protects:** detection of manifest-byte changes after registration/approval; revalidation at resolution binds approval (third-party) or the registered record to the exact bytes reviewed. **It does not prove:** publisher identity, entrypoint/dependency integrity, runtime behavior, or that the package wasn't replaced preserving the manifest (Spec §10.4; ADR-012 §2.8). Whole-package hashing/signatures/provenance are future work; no signature implementation is required in M3.
- **Filesystem protections:** canonical realpath containment (plugin dir ⊆ root; entrypoint/config ⊆ plugin dir), symlink-escape rejection, platform-independent character validation with Windows/Linux-identical acceptance, bounded deterministic discovery. Residual filesystem races between discovery and resolution are acknowledged and only mitigated by revalidation — full elimination is deferred to the future supervisor (Spec §9.4).

## 7. Testing and Acceptance Requirements

Spec §15 (mirrored by ADR-012 §6 criteria 1–21 and Spec §17 completion criteria 1–15) requires, before M3 can be called complete:

- **Manifest/SDK:** valid/invalid IDs, versions, check IDs, permissions, OSes; unknown fields; duplicate YAML keys; length/array bounds and duplicate-entry rejection; envelope `contractVersion` exactness (`1.1.0` etc. rejected); numeric boundaries (`9007199254740991` ok, `9007199254740992`+ rejected); column-without-line rejection; response bounds, ID uniqueness, `evidenceRef` resolution, non-canonical digest rejection (§15.1).
- **Compatibility:** exact/caret boundaries incl. zero-major; contract/Core/OS evaluation against injected versions (§15.1, §4).
- **Approval/lifecycle:** third-party provenance requirement; official `not-required` classification and ID/publisher spoof resistance; project/agent approval rejection; precedence tie-breaks; disabled retention; snapshot-update re-derivation and terminal-`rejected` non-revival; invalid initial snapshot prevents construction (§15.2).
- **Discovery/ordering:** configured roots only, deterministic root/codepoint order, cross-root duplicate outcomes, fan-out limit + diagnostic, missing-root diagnostics, invalid-sibling isolation (§15.2).
- **Paths/integrity:** traversal/backslash/absolute/drive/UNC/C0+C1+DEL-control/Windows-invalid/device-name rejection; Unicode accepted unnormalized; config-schema `.json` requirement vs finding/artifact extension freedom; symlink escapes; Windows + Linux containment; digest calculation, modification detection, approval-digest mismatch, resolution-time filesystem revalidation (entrypoint/config deletion or escape), in-memory byte-mismatch rejection, trusted-boundary spoof resistance (§15.2).
- **Architecture/dependency:** SDK↮Core/Registry, Registry→SDK, Registry↮Core/entrypoints/process APIs, Core gains no M3 dependency; `core-version-source.test.ts` proves canonical-version injection (§15.4).
- **No-execution proof:** sentinel entrypoint with observable side effect must remain unexecuted after discovery **and** resolution; package-boundary tests must prevent loading/process imports in the Registry (§15.3).
- **Completion gates (future, not yet run):** local package tests pass; Linux **and** Windows CI pass; M3 completion report with scope/evidence/limitations (Spec §17; ADR-012 §6).

## 8. Deferred Work and Out-of-Scope Items

Per ADR-012 §5 and Spec §16 (milestone attribution only where the documents state it):

| Deferred item                                                                                                                                                                                          | Assigned to (per documents)                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Plugin execution, process supervision, worker lifecycle, timeout/cancellation implementation, transport framing/serialization, executable loading, host adapter                                        | Future execution milestones under ADR-002/ADR-003 (M4 execution engine in the Implementation Plan) |
| Local vs isolated (Docker) execution modes, resource/network enforcement of declared permissions                                                                                                       | Future execution/supervisor work (ADR-002/ADR-003)                                                 |
| Actual verification plugins (Vitest/ESLint/TypeScript/etc.)                                                                                                                                            | Later plugin milestones (Spec §16 exclusions)                                                      |
| Result aggregation, evidence storage/hashing (ADR-009), quality-gate evaluation, reports                                                                                                               | Future milestones (Core-owned; Spec §12.6 cites M6 for evidence hashing)                           |
| Plugin installation/removal/update workflows; plugin management CLI; discovery-root UX/defaults; production composition-root wiring (canonical-version + snapshot injection, bundled-root designation) | Future application integration (CLI cited as M7, Spec §4.1)                                        |
| Persistent approval storage format, authentication mechanism, approval management UI                                                                                                                   | External user/org policy authority; future host workflow (outside M3, Spec §6.2)                   |
| Publisher signatures, publisher-identity verification, whole-package integrity/provenance, hosted registry/marketplace, databases/persistent Registry                                                  | Future enterprise/hosted platform (ADR-004 future track; ADR-012 §3.4)                             |
| Plugin configuration evaluation workflow (schema semantics beyond path/stat checks)                                                                                                                    | Must be defined before execution is introduced (Spec §5.9)                                         |
| Check-catalog mapping (`providesChecks` → Core catalog/config), catalog extension                                                                                                                      | Future composition layer/config work (Spec §5.5)                                                   |
| Retiring/deriving legacy `PROOFRAIL_VERSION` duplicate in Core code                                                                                                                                    | Separate future Core change (Spec §4.1)                                                            |
| macOS execution/CI assurance (contract allows `macos` values; ADR-011 CI matrix is Linux+Windows)                                                                                                      | Future compatibility work (Spec §5.7)                                                              |

## 9. Open Questions and Remaining Risks

These are **explicitly unresolved or acknowledged limitations in the documents** — not silently resolved by this summary:

- **Authentication mechanism & approval persistence:** how user/org authority is authenticated, how snapshots are stored/managed, and how the host attests provenance are trusted-host responsibilities outside M3; the Registry cannot authenticate callers (Spec §6.2). Risk if mishandled downstream: structural validation could be mistaken for authentication — both documents explicitly forbid that reading.
- **Production wiring gaps (by design):** no M3 component reads the canonical Core version, designates bundled roots, or injects snapshots in production; tests inject values. A future composition root must honor the trusted boundary or the trust model collapses.
- **Fan-out limit value:** must be a documented option/constant asserted by tests, but no numeric value is fixed by either document (Spec §8.4) — an implementation choice still to be made and recorded.
- **Execution-adjacent unknowns deferred:** transport framing, cancellation signaling, host adapter/AbortSignal bridging, configuration-validation workflow, semantic finding-path containment execution, artifact storage location/hash authority — all future-milestone design (Spec §§5.9, 12.2, 12.4, 12.6).
- **Integrity scope limits:** manifest-only digest (entrypoint/package replacement preserving the manifest is undetectable in M3); residual filesystem races between discovery and resolution are mitigated by revalidation, not eliminated (Spec §§9.4, 10.4).
- **Legacy duplicate remains in code:** `packages/core/src/version.ts` still exports `PROOFRAIL_VERSION = "0.0.0"`; documents disposition it as non-canonical, but code retirement is future work — implementers must not use it for compatibility.
- **Platform coverage:** contract admits `macos` host/manifest values while CI matrix is Linux+Windows (ADR-011 via Spec §5.7); macOS behavior is specified but not CI-proven by M3 gates.
- **In-memory candidate mode:** production use beyond tests requires a documented use case; the byte-equality guarantee is mandatory, and implementations unable to guarantee it must reject in-memory candidates from resolvable registration (Spec §11).

## 10. Cross-Document Consistency Assessment

Compared ADR-012 (decision record) against the Specification (normative detail) section by section:

- **Consistently represented in both:** two-package split and dependency direction; SDK leaf constraints; Registry no-execution/no-Core-import/no-persistence bounds; manifest filename, `manifestVersion: 1`, required/optional field split, size/alias limits; reverse-domain IDs; four version dimensions, contract `1.0.0` exactness, caret semantics, numeric limits; Core-version canonical source + injection + named test; official-default vs third-party-approval model incl. trusted injection boundary and official-designation authority; canonical digest form and filesystem-bytes source of truth (both candidate modes); deterministic bounded depth-1 discovery; path grammar/containment/symlink rules; lifecycle states, precedence, retention, integrity-`rejected` terminality; exact-only resolution (never latest); plugin-vs-supervisor status split and Core gate ownership; M3 exclusions.
- **Specification-only detail (by design, ADR defers):** field bounds/grammars (Spec §5.3 table controls per ADR-012 §2.4), descriptor field list (§7.1), registration step order (§7.3), abstract operation contracts and result types (§11), diagnostic category list (§13), execution payload bounds and cross-reference rules (§12), detailed test enumeration (§15). ADR-012 §2.4 explicitly makes the Specification table controlling, so these are refinements, not divergences.
- **ADR-only content:** alternatives considered and rejected (§3), positive/trade-off consequences (§4), decision rationale/context (§1). The Specification does not repeat rationale; no contradiction arises.
- **Contradictions found:** none material. Minor asymmetries worth knowing (not requiring revision): (a) ADR-012 §2.6's version table calls the contract version generically "SDK-defined," with the concrete `1.0.0` value supplied in its following text and Spec §4.4; (b) Spec §11's host-context type pins `contractVersion: "1.0.0"` literally while §4.4 frames support as a set with one member in M3 — equivalent today, extensible tomorrow; (c) ADR-012 §6 and Spec §17 phrase completion gates differently (21 vs 15 numbered items) with substantively overlapping coverage.
- **Missing references:** none identified; cross-references between the documents (e.g. ADR-012 §§2.4/2.8/2.10 ↔ Spec §§5.3/10.1/5.10) were checked and resolve.

## 11. Current M3 Readiness

**READY FOR IMPLEMENTATION** (documentation readiness only).

Reasoning: ADR-012 is **Accepted** and the Specification is **Approved for M3 implementation**; the prior audit's High/Medium/Low findings (F-01–F-12) and the final refinement findings (F-01–F-07: trusted provenance boundary, candidate byte modes, lifecycle precedence, numeric limits, path characters, initial-snapshot validation, column/line rule) have all been corrected in both documents and cross-verified (§10). Package boundaries, trust model, versioning, lifecycle, integrity, discovery, execution-contract ownership, testing, and scope exclusions are mutually consistent with no remaining contradictions. The items in §9 are documented deferrals and implementation choices (authentication mechanism, production wiring, fan-out value, transport, signatures), not documentation defects blocking an M3 implementation start.

Remaining before human sign-off, if desired: (1) reviewers may confirm the two minor asymmetries noted in §10 need no wording change; (2) the fan-out limit value must be chosen and documented during implementation (Spec §8.4). No documentation corrections are outstanding. Implementation itself has not begun and no test/CI evidence exists yet — Spec §17/ADR-012 §6 gates (local tests, Linux+Windows CI, completion report) remain future proof obligations.
