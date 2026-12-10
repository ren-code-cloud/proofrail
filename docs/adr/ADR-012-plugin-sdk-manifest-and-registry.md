# ADR-012: Plugin SDK and Registry Boundaries

- **Status:** Accepted
- **Decision Date:** 2026-12-10
- **Decision Owners:** Proofrail Architecture
- **Related ADRs:** ADR-001, ADR-002, ADR-003, ADR-004, ADR-005, ADR-008, ADR-009, ADR-010

## 1. Context

Proofrail requires a standardized plugin architecture that allows verification capabilities to be developed independently while maintaining strict control over plugin identity, compatibility, trust, and execution.

The plugin architecture must support:

- A shared SDK defining plugin manifests, types, and communication contracts.
- A registry responsible for plugin discovery, validation, registration, and resolution.
- Independent third-party plugin approval controlled by authenticated users or organizations, with an explicit first-party trust default for official bundled plugins (ADR-004).
- Explicit compatibility checks against Proofrail Core and the plugin contract.
- Deterministic discovery and safe filesystem handling.
- A clear separation between plugin metadata inspection and plugin execution.

The architecture must also prevent plugins from declaring their own trustworthiness or determining the overall verification outcome.

This ADR establishes the architectural boundaries for the Plugin SDK and Plugin Registry.

## 2. Decision

Proofrail adopts a two-package plugin foundation:

1. `@proofrail/plugin-sdk`
2. `@proofrail/plugin-registry`

The SDK defines the public plugin contract. The Registry consumes the SDK and manages plugin discovery and registration.

### 2.1 Plugin SDK

The Plugin SDK will be a leaf package responsible for:

- Versioned plugin manifest schemas.
- Plugin identity and version validation.
- Compatibility range parsing and evaluation.
- Execution request and response contracts.
- Finding, diagnostic, and artifact reference schemas.
- Runtime validation using Zod.
- Shared TypeScript types.
- Pure compatibility and validation helpers.

The SDK must not depend on Proofrail Core, the Registry, filesystem APIs, process execution APIs, or application-specific infrastructure.

### 2.2 Plugin Registry

The Plugin Registry will be responsible for:

- Discovering plugins from explicitly configured roots.
- Reading and validating plugin manifests.
- Calculating manifest SHA-256 digests.
- Detecting duplicate plugin identities and versions.
- Classifying plugin origin and approval state.
- Checking SDK contract and Core compatibility.
- Managing in-memory plugin registration and lifecycle.
- Resolving exact plugin versions and verification capabilities.

The Registry must not execute, import, or dynamically load plugin entrypoints.

The Registry performs manifest validation on behalf of the host/Core before any future execution use. This allocates ADR-008's "Core must validate plugin manifests" responsibility to the Registry for registration-time metadata; Core remains responsible for validating execution responses and owning run status and quality-gate decisions. A descriptor produced by the Registry is the validated metadata input the future host/Core may rely on; unvalidated candidates must never reach execution.

The Registry must not own persistent approval storage. Approval policy is supplied by an independent, trusted host-controlled user or organization policy authority (§2.7).

### 2.3 Package dependency boundaries

The dependency direction is:

`@proofrail/plugin-registry` → `@proofrail/plugin-sdk`

The SDK has no dependency on the Registry or Core.

Proofrail Core must not depend on either new package during M3. A future application composition root may connect these components through explicit dependency injection.

Future verification plugins will depend on the SDK, not on Core or the Registry.

### 2.4 Plugin manifest format

Plugins will provide a standalone YAML manifest named:

`proofrail.plugin.yaml`

The initial manifest format uses `manifestVersion: 1`.

The manifest must define the following **required** fields:

- `manifestVersion` (must equal `1`).
- Plugin ID (`id`).
- Plugin name (`name`).
- Plugin release version (`version`).
- Publisher name (`publisher.name`).
- Supported Core and contract version ranges (`compatibility.coreVersion`, `compatibility.contractVersion`).
- Entrypoint kind and relative path (`entryPoint.kind`, `entryPoint.path`).
- Verification capabilities (`providesChecks`).

The following fields are **optional**:

- `description`.
- `publisher.url` (HTTPS only when present).
- `permissions`.
- `supportedOperatingSystems`.
- `configuration.schemaPath`.

This summary is normative for required-vs-optional status; the Plugin Contract Specification §5.3 field table controls types, grammars, and bounds for each field.

Manifest validation must reject unknown fields, malformed identifiers, unsupported version syntax, invalid paths, and duplicate YAML keys.

The initial manifest size limit is 64 KiB (65,536 bytes, measured in bytes not characters). YAML alias expansion must be bounded, with a maximum of 100 aliases.

### 2.5 Plugin identity

Plugin IDs use reverse-domain-style lowercase identifiers.

Example:

`org.proofrail.vitest`

IDs must contain at least two dot-separated labels. Each label must begin and end with an alphanumeric character. Hyphens may appear internally.

The complete identifier must not exceed 128 characters.

A plugin cannot establish official status by choosing a reserved-looking ID or publisher name.

### 2.6 Versioning model

Proofrail maintains separate version dimensions:

| Version                 | Authority                         |
| ----------------------- | --------------------------------- |
| Manifest version        | `manifestVersion` in the manifest |
| Plugin contract version | SDK-defined contract version      |
| Plugin release version  | Plugin manifest `version`         |
| Core version            | `packages/core/package.json`      |

The `version` field of `packages/core/package.json` is the **sole canonical source** of the Core version for compatibility decisions. The current canonical value in that file is `0.0.0`; examples elsewhere showing other Core versions (such as `0.2.0`) are hypothetical illustrations only and do not describe the current package metadata.

The existing `PROOFRAIL_VERSION` constant in `packages/core/src/version.ts` is a **legacy, non-canonical** manually maintained duplicate. It must not be used for plugin compatibility decisions, and M3 does not modify Core source files to retire it; removing or deriving it is a separate future Core change, explicitly outside the M3 documentation correction. No new manually duplicated Core version constant may be introduced by the SDK or Registry.

The Registry receives the canonical Core version as an injected string from its host. The Registry must not import `@proofrail/core`, must not read Core's `package.json`, and must not independently discover Core package metadata at runtime. Production composition-root wiring that performs this injection is outside M3 and arrives with the future application integration (CLI, M7). For M3, a repository-level architecture/integration test named `packages/plugin-registry/src/core-version-source.test.ts` owns the agreement check: that test (test harness code only, not Registry runtime code) reads `packages/core/package.json` from the repository root, injects the value into the Registry under test, and verifies that compatibility decisions use the injected canonical value.

The current M3 SDK contract version is **`1.0.0`**. Execution-envelope `contractVersion` values must match a supported contract version exactly (in M3, exactly `1.0.0`); sharing a major version is not sufficient. Manifest `compatibility.contractVersion` is a _range_ and is evaluated against the current contract version `1.0.0`. The Plugin Contract Specification document's own version (its header) is distinct from the execution contract version, even where the numbers coincide.

Plugin release versions use strict `MAJOR.MINOR.PATCH` syntax without prerelease or build metadata in manifest version 1.

Compatibility ranges support only exact versions and caret ranges.

Version numeric components are bounded deterministically: each component of every plugin version, range base, Core version, and contract version must be a decimal integer without leading zeros (except the single digit `0`) whose value does not exceed `Number.MAX_SAFE_INTEGER` (9,007,199,254,740,991). Parsers must not silently lose precision by converting arbitrary-length digit strings through lossy JavaScript `Number` conversion; components above the safe bound are rejected with diagnostics rather than rounded, clamped, or misclassified. Prerelease and build metadata remain unsupported.

### 2.7 Plugin approval and trust authority

Origin, approval, compatibility, integrity, and lifecycle are distinct concepts and must be modelled separately. Neither origin nor approval may be self-declared by a plugin manifest, and neither may be inferred from a plugin ID, publisher name, or any other manifest field.

**Official (first-party/bundled) plugins.** Official origin is established _only_ by discovery from a host-designated official/bundled root. Official bundled plugins receive the first-party trust default described by ADR-004 ("official-plugin baseline"): they do **not** require individual user or organization approval records. Their descriptor approval is represented explicitly as:

- `approval.state: "not-required"`
- `approval.provenance: "official-bundled-root"`

The bundled-root designation is the host's trust decision; the Registry still validates the manifest, records its digest, checks compatibility/integrity, and honors administrative disablement for official plugins exactly as for third-party plugins.

**Third-party plugins.** A third-party plugin requires explicit approval from an authenticated user-level or organization-level authority before it can become available. Third-party approval records must identify:

- Plugin ID.
- Exact plugin version.
- Approved manifest SHA-256 digest (canonical encoding per §2.8).
- Approving authority provenance: the kind (`user` or `organization`) and identifier of the authority that granted approval.

Their descriptor approval is represented as `approval.state: "approved"` with the record's authority provenance, or `approval.state: "pending"` when no matching record exists.

**Authority rules (normative).**

- Only an authenticated user or organization authority action can approve a third-party plugin. AI agents, project configuration, project files, repository content, and plugin metadata are **never** approval authorities and cannot create, mint, or substitute approval records.
- Project configuration may declare a plugin requirement or request a plugin, but it cannot independently authorize that plugin.
- The injected policy snapshot must carry approval-record provenance (above) so the Registry can distinguish an authority-granted record from caller-asserted data of the same shape; how the future host authenticates that provenance is outside M3, but the snapshot contract must not erase it.
- The Registry receives the resolved approval policy through dependency injection and must not persist approvals itself. Persistent storage and user-facing approval workflows are outside M3.
- Snapshot validation is identical at construction and on update: the same validation (structure, authority provenance, canonical digests, uniqueness) is applied to the initial snapshot passed to Registry construction and to every `updatePolicySnapshot` call, reusing one validation path where practical. An invalid initial snapshot prevents successful Registry construction — no Registry instance with a partially valid or silently filtered snapshot may become usable. Validation is all-or-nothing in both cases (§2.9).

**Trusted approval-provenance boundary (normative).** Four distinct concepts must not be conflated:

- _Structural validity_ — the Registry's check that a snapshot and its entries are well-formed: required fields present, authority provenance fields present and shaped as specified, digests in canonical encoding (§2.8). This is data validation only.
- _Authority provenance representation_ — the `{ kind, id }` fields carried by approval records. They _represent_ the claimed approving authority; by themselves they cryptographically prove nothing.
- _Authentication and authorization_ — establishing that a real user/organization authority approved a plugin, and that it was entitled to do so. This belongs to the trusted host/policy authority, outside the Registry.
- _Trusted host injection_ — delivery of the authoritative snapshot into the Registry by the trusted host. Only a snapshot delivered through this boundary is authoritative.

Accordingly:

- Only the trusted host-controlled policy authority may construct and inject an authoritative `ApprovalPolicySnapshot`, and only the trusted host integration may invoke `updatePolicySnapshot`. These are host-boundary obligations: the Registry cannot authenticate its callers in M3 and must not claim to.
- Project configuration, repository files, AI agents, plugin metadata, and any other untrusted input must never supply, replace, or elevate the authoritative snapshot. Untrusted inputs may at most _request_ approval through the future host workflow.
- The Registry validates snapshot structure and provenance fields, then consumes the injected snapshot as trusted input. Structural validation alone must not be described as proof of authentication.
- The actual authentication mechanism, persistent approval storage, and management UI remain outside M3. No cryptographic signature implementation is required for M3; if signatures are added later they are an additional host-boundary mechanism, not a retroactive reinterpretation of `{ kind, id }`.
- Only trusted host configuration may designate a discovery root as `official-bundled` (§2.10). Project-controlled configuration must never be able to designate its own plugin directory as official. The same trusted boundary governs candidate authority: only trusted host integration may supply authoritative discovery roots and candidate sources to `discoverFromRoots`/`registerCandidate`. An ordinary input object whose `kind` merely reads `"official-bundled"` does not by itself establish trusted provenance — declared structure/type, the trusted host's authority to supply the input, and the Registry's structural/containment validation of it are three distinct things, and the Registry must not treat caller-provided origin claims as proof of authority.

A third-party plugin cannot become official by declaring an `org.proofrail.*` ID or an official-sounding publisher name.

Approval (including the official first-party trust default) does not override incompatibility, invalid metadata, integrity failure, rejection, or administrative disablement.

### 2.8 Manifest integrity

The Registry calculates a SHA-256 digest of the exact manifest bytes during registration. The canonical digest representation everywhere in M3 — registered digests, third-party approval digests, and artifact digest fields — is **exactly 64 lowercase hexadecimal characters with no `sha256:` prefix**, compared by exact string equality. Producers must not emit other encodings; consumers must not normalize prefixed or uppercase forms into acceptance.

There is exactly one source of truth for the manifest digest: the bytes of the filesystem manifest at `manifestPath`. Two candidate modes are defined (Specification §11): in the normal _filesystem mode_ the Registry reads those bytes itself and the digest is calculated from the exact bytes read; in the _in-memory mode_ (directly supplied bytes, restricted to tests unless a documented production use case requires otherwise) the supplied bytes must be byte-for-byte identical to the filesystem manifest bytes at registration, failing which the candidate is rejected and never becomes resolvable. In-memory bytes never become an independent integrity source: registration, digest calculation, and resolution revalidation all use the filesystem manifest in both modes. An implementation that cannot guarantee that equality must reject in-memory candidates from resolvable registration outright.

Before an exact plugin resolution is considered available, the Registry must re-read and revalidate the manifest and recalculate its digest, comparing it with the registered digest and, for third-party plugins, with the approval-record digest. Official bundled plugins have no individual approval record; for them the registered-digest comparison is the integrity gate (their `approval.state` remains `not-required`). Revalidation is filesystem-wide, not manifest-only: it also re-resolves the registered plugin directory and checks containment within its configured discovery root, re-resolves the entrypoint path within the plugin directory and confirms it still exists as a regular file (`stat` only — contents are never read or executed), and, when a configuration schema is declared, re-resolves that path within the plugin directory and confirms it still exists as a regular file. Failure of any of these filesystem checks is a resolution failure handled exactly like a manifest integrity failure below (terminal `rejected` for the instance; no new lifecycle state).

If revalidation fails — manifest bytes changed, manifest no longer validates, or (third-party) the recomputed digest differs from the approved digest — the behavior is deterministic:

- The existing descriptor is marked `rejected` for the remainder of that Registry instance and must not resolve as available.
- Existing approval (or the official trust default applied to the stale record) must not be applied to the changed manifest.
- The Registry returns a structured integrity diagnostic.
- No silent replacement of the stale record under the same `(id, version)` is permitted in that instance; registering the changed candidate again is a duplicate and is rejected. A fresh Registry instance with fresh discovery and (for third-party plugins) a renewed approval decision is required.

This protects against changes to plugin metadata after registration.

The manifest digest does not establish publisher identity or prove that the plugin entrypoint itself is trustworthy. Whole-package integrity and publisher signatures remain future considerations.

### 2.9 Registry storage and lifecycle

The M3 Registry is in-memory only.

It uses an in-memory map keyed by the exact plugin identity and version:

`pluginId@pluginVersion`

Different versions of the same plugin may coexist.

Duplicate registration of the same identity and version must be rejected deterministically.

The Registry must not silently select the latest version.

Persistent registry storage is outside M3 scope.

Approval lifecycle changes must be delegated to the external user or organization policy authority. The Registry may consume updated policy snapshots but must not independently persist approval decisions.

**Lifecycle derivation (normative).** A descriptor's lifecycle state is derived, never declared by the plugin:

| Condition                                                                                                                                                           | Lifecycle state                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Candidate fails parsing/schema/semantic/filesystem validation before it can be keyed by `(id, version)`, or is a duplicate registration attempt                     | No descriptor is inserted (no partial registration); the registration outcome is `rejected` with structured diagnostics              |
| Schema-valid, but contract/Core/OS compatibility fails                                                                                                              | `incompatible` — descriptor retained and returned by `list()` (filterable), never resolvable                                         |
| Compatible, but administratively disabled in the injected policy snapshot                                                                                           | `disabled` — descriptor retained and listed, never resolvable                                                                        |
| Compatible, not disabled, third-party with `approval.state: "pending"`                                                                                              | `awaiting-approval` — descriptor retained and listed, never resolvable                                                               |
| Compatible, not disabled, integrity currently valid, and (official with `approval.state: "not-required"` **or** third-party with digest-matching `approved` record) | `available` — the only resolvable state                                                                                              |
| Integrity or filesystem revalidation (§2.8) fails at resolution                                                                                                     | Existing descriptor becomes `rejected` (terminal for that Registry instance), retained and listed, never resolvable in that instance |

State meanings: `available` = selectable by exact resolution after revalidation; `awaiting-approval` = valid and compatible but lacking required third-party approval; `incompatible` = valid manifest that this host cannot use; `disabled` = administratively switched off by the injected snapshot regardless of approval; `rejected` = terminal invalidity — either a non-inserted candidate outcome or an integrity-failed retained descriptor.

**Precedence (normative).** After candidate validation, lifecycle derivation applies this order strictly: (1) compatibility failure → `incompatible`; (2) compatible but administratively disabled → `disabled`; (3) compatible, enabled, third-party, lacking matching approval → `awaiting-approval`; (4) compatible, enabled, and appropriately trusted (official default or digest-matching approval) → `available`. Therefore a plugin that is both incompatible and disabled is `incompatible`, and one that is both disabled and awaiting approval is `disabled`. Approval never overrides incompatibility or disablement, and policy updates cannot revive terminal integrity-`rejected` descriptors. Pre-key validation failures and duplicate attempts remain registration _outcomes_, distinct from retained descriptor lifecycle states.

Administrative disablement is represented in the injected policy snapshot as a list of exact `{ pluginId, pluginVersion }` entries, separate from approval records. When the host supplies an updated policy snapshot, the Registry replaces the snapshot wholesale and re-derives approval/disabled/lifecycle state for every retained descriptor except terminally `rejected` ones, which remain `rejected` for the life of the instance. A policy update alone never cures an integrity failure: changed manifest bytes still require a fresh Registry instance (§2.8).

### 2.10 Plugin discovery and filesystem safety

Discovery is restricted to explicitly configured roots.

M3 discovery examines immediate child plugin directories only. Recursive discovery is not supported.

Discovery must:

- Process roots in the caller-supplied array order.
- Within each root, process candidate directory names in locale-independent codepoint order (byte/codepoint comparison, never locale collation), with path separators normalized to `/` for comparison purposes.
- Enforce bounded discovery fan-out: a finite maximum number of immediate candidate directories inspected per root, taken from a documented Registry option or a documented implementation constant; exceeding it produces a structured diagnostic for that root and stops scanning that root without unbounded traversal.
- Enforce manifest size limits in bytes.
- Reject non-regular manifest files.
- Resolve canonical filesystem paths.
- Reject symbolic-link escapes outside configured roots or plugin directories.
- Apply equivalent containment checks on Windows and Linux.
- Produce structured diagnostics for invalid candidates.
- Continue discovering valid siblings when one candidate fails.

Duplicate handling follows from the fixed processing order: the first candidate registered for an `(id, version)` wins deterministically across roots, and later duplicates are rejected with diagnostics — regardless of whether the duplicate comes from a later directory in the same root or a later root.

Plugin entrypoint and configuration schema paths must be safe relative POSIX paths.

Paths must reject backslash separators, traversal segments (`.` and `..`), absolute paths, drive-qualified paths, and UNC paths.

Path character handling is one small deterministic rule set applied identically on Windows and Linux (Specification §5.10/§9): Unicode segments are supported; no Unicode normalization is performed (validation judges the supplied codepoints as-is, while canonical containment still applies); C0/C1 control characters (U+0000–U+001F, U+0080–U+009F, and U+007F) and Windows-invalid filename characters (`< > : " / | ? *` and backslash) are rejected everywhere, as are segments ending in a dot or space and Windows reserved device names. No broader cross-platform filename policy is introduced in M3.

Resolved paths must remain inside the canonical plugin directory.

Entrypoint extensions are restricted to `.js`, `.mjs`, and `.cjs` in manifest version 1. Configuration schema paths must end in `.json`. These field-specific extension rules do not apply to finding-location or artifact-reference paths, which use the safe relative-path grammar without entrypoint extension restrictions (Specification §§12.4, 12.6).

### 2.11 No-execution guarantee

The Registry is a metadata inspection and resolution component.

During M3 it must not:

- Import plugin entrypoints.
- Dynamically load plugin modules.
- Spawn plugin processes.
- Execute shell commands.
- Read plugin entrypoint source code.
- Execute configuration schemas or arbitrary plugin-provided code.

It may inspect metadata and filesystem properties required for validation. Entrypoint existence is a mandatory M3 metadata check: the Registry must `stat` the resolved entrypoint and confirm it is a regular file, without reading its contents. A missing or non-regular entrypoint prevents the candidate from becoming available.

Actual plugin execution, process supervision, isolation, timeouts, and cancellation belong to later milestones and are governed by ADR-002 and ADR-003.

### 2.12 Execution contract ownership

The SDK defines the execution request and response data contracts.

Plugins may report only:

- `passed`
- `failed`
- `error`
- `skipped`

The supervisor owns:

- `timeout`
- `cancelled`

The full Proofrail execution status model is:

- `passed`
- `failed`
- `error`
- `skipped`
- `timeout`
- `cancelled`

Plugins must not return fields that claim an overall project result, quality gate decision, or project trust status.

The current M3 contract version is `1.0.0` (§2.6): execution-envelope `contractVersion` must match it exactly, while manifest ranges are evaluated against it. Arbitrary versions sharing the `1.x` prefix must not be accepted.

Core remains responsible for validating plugin responses, aggregating evidence, determining run outcomes, and evaluating the quality gate. The Registry performs manifest validation on behalf of the host/Core before any future execution use (§2.2); it does not validate execution responses because M3 does not execute plugins.

## 3. Alternatives Considered

### 3.1 Single combined SDK and Registry package

Rejected because public contracts and filesystem-aware registry infrastructure have different responsibilities and dependency requirements.

Separating them allows plugin authors to depend on a lightweight SDK without inheriting registry infrastructure.

### 3.2 Registry implemented inside Core

Rejected because it would couple plugin infrastructure to Core and make independent testing, reuse, and future package boundaries harder to maintain.

### 3.3 Project-controlled plugin approval

Rejected because a project repository must not be able to grant itself plugin trust.

Approval must come from an authenticated user or organization authority independent of the project being verified. AI agents, project configuration/files, and plugin metadata are never approval authorities (§2.7).

### 3.4 Persistent registry database in M3

Rejected because the initial Registry does not require database-backed lifecycle management.

In-memory registration is sufficient for the M3 foundation. Persistent enterprise registry capabilities can be introduced when the hosted platform requires them.

### 3.5 Plugin execution during discovery

Rejected because metadata inspection must not execute untrusted code.

Discovery and execution are separate security boundaries.

### 3.6 Automatic latest-version resolution

Rejected because implicit version selection makes verification behavior less reproducible.

Plugin resolution must use an exact plugin ID and version.

## 4. Consequences

### Positive consequences

- Plugin authors receive a stable, independently consumable SDK.
- Registry infrastructure remains isolated from Core.
- User and organization policy remain the source of third-party plugin approval; official bundled plugins carry the explicit first-party trust default (`approval.state: "not-required"`) from ADR-004.
- Exact version resolution improves reproducibility.
- Manifest digest validation detects metadata changes.
- Discovery behavior becomes deterministic and testable.
- The no-execution guarantee reduces risk during plugin inspection.
- Core retains authority over verification results and quality gates.

### Trade-offs

- User/org approval requires a separate policy authority and storage mechanism.
- Exact version and digest binding introduces approval-management complexity.
- Filesystem containment requires platform-aware implementation and testing.
- In-memory registration does not survive process restarts.
- Manifest compatibility does not prove the runtime behavior of a plugin.
- M3 does not yet provide executable plugins.

## 5. Implementation Scope

M3 includes:

- `@proofrail/plugin-sdk`.
- `@proofrail/plugin-registry`.
- Manifest schema and validation.
- Compatibility range parsing and evaluation.
- In-memory registry operations.
- Plugin origin and approval classification.
- Exact version resolution.
- Manifest digest validation.
- Safe deterministic discovery.
- Architecture and contract tests.
- Linux and Windows CI verification.

M3 explicitly excludes:

- Plugin process execution.
- Docker execution.
- Plugin installation and update workflows.
- Persistent registry storage.
- Database integration.
- Hosted registry APIs.
- Plugin signatures and publisher identity verification.
- Actual verification plugin implementations.
- CLI plugin management workflows.

## 6. Acceptance Criteria

1. SDK and Registry are separate packages with enforced dependency boundaries.
2. SDK has no dependency on Core or Registry.
3. Registry depends on SDK and does not import Core.
4. Manifest version 1 validates according to the published specification.
5. Duplicate YAML keys and unknown manifest fields are rejected.
6. Invalid plugin IDs, versions (including numeric components above the safe bound), compatibility ranges, and paths are rejected.
7. Core compatibility uses the injected version whose canonical source is `packages/core/package.json`, verified by `packages/plugin-registry/src/core-version-source.test.ts`; the legacy `PROOFRAIL_VERSION` constant is not used for compatibility decisions.
8. Third-party user/org approval is injected with authority provenance through the trusted host boundary (only the trusted host-controlled authority constructs/injects authoritative snapshots and only the trusted host integration invokes updates; Registry structural validation is not authentication, and no signature implementation is required in M3) and cannot be granted by project configuration, project files, plugin metadata, or AI agents. Official bundled plugins carry the first-party trust default (`approval.state: "not-required"`, provenance `official-bundled-root`) and require no individual approval record; only trusted host configuration may designate an `official-bundled` root. An invalid initial snapshot prevents Registry construction under the same all-or-nothing validation as updates.
9. Third-party approval is bound to an exact plugin ID, version, canonical manifest digest (64 lowercase hex, no prefix), and approving authority.
10. A modified manifest fails integrity revalidation: the descriptor becomes `rejected` for the remainder of the Registry instance, resolution fails, and a fresh Registry instance is required — no silent replacement under the same ID/version.
11. Lifecycle states are derived by the §2.9 table and precedence (`incompatible` > `disabled` > `awaiting-approval` > `available`) from validity, compatibility, approval state, integrity, and administrative disablement; `incompatible`, `awaiting-approval`, and `disabled` descriptors are retained and listable but never resolvable; invalid pre-key candidates produce diagnostics without partial registration.
12. Discovery is deterministic (caller root order, then codepoint-sorted candidate names with normalized separators) and bounded by a documented fan-out limit with a limit-exceeded diagnostic.
13. Symlink escapes and path traversal (including backslash separators and Windows-invalid characters) are rejected on Windows and Linux under one platform-independent character rule; Unicode path segments are accepted without normalization.
14. Invalid plugin candidates do not prevent valid siblings from being discovered.
15. Registry resolution never silently chooses a latest version.
16. Registry discovery and resolution never execute, dynamically load, or read plugin entrypoint code; entrypoint existence is stat-checked as metadata and a missing entrypoint prevents availability.
17. Tests prove the no-execution guarantee using a detectable execution sentinel.
18. Plugin response schemas reject supervisor-owned statuses, project-level gate claims, unsupported contract versions (envelope `contractVersion` must equal the supported `1.0.0` exactly), and out-of-bounds payloads per the Specification's validation tables.
19. All required package tests and architecture tests pass locally.
20. Linux and Windows CI pass.
21. No M4 execution functionality is introduced as part of M3.

## 7. Related Documents

- Plugin Contract Specification
- ADR-001: Repository Structure
- ADR-002: Verification Execution Strategy
- ADR-003: Plugin Execution Model
- ADR-004: Plugin Trust and Installation
- ADR-005: Data Storage Strategy
- ADR-008: Plugin SDK and Contract Versioning
- ADR-009: Evidence and Report Integrity
- ADR-010: CI/CD and AI Agent Integration Strategy
