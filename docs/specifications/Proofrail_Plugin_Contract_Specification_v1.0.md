# VERITHEON Plugin Contract Specification

**Document Type:** Technical Specification  
**Version:** 1.0.0  
**Status:** Approved for M3 implementation  
**Related ADR:** ADR-012  
**Related ADRs:** ADR-001, ADR-002, ADR-003, ADR-004, ADR-005, ADR-008, ADR-009, ADR-010

---

## 1. Purpose

This specification defines the technical contract between VERITHEON and its verification plugins.

It establishes the requirements for:

- Plugin manifests.
- Plugin identity and versioning.
- Compatibility validation.
- Plugin SDK types and schemas.
- Registry discovery and registration.
- Trust and approval classification.
- Plugin resolution.
- Execution request and response structures.
- Filesystem safety.
- Contract and architecture testing.

This specification is normative. Implementations must follow its requirements unless a later accepted ADR explicitly changes them.

## 2. M3 Scope

M3 implements the Plugin SDK and Plugin Registry.

The SDK defines the contract. The Registry discovers, validates, classifies, and resolves plugin metadata.

M3 does not execute plugin code.

Plugin execution and process supervision are future capabilities governed by ADR-002 and ADR-003.

## 3. Package Architecture

### 3.1 Package: `@veritheon/plugin-sdk`

Responsibilities:

- Manifest schemas and TypeScript types.
- Execution request and response schemas.
- Finding, diagnostic, and artifact schemas.
- Plugin identity validation.
- Plugin release version validation.
- Compatibility range parsing and evaluation.
- Pure helper functions.

Dependencies:

- Zod.
- No dependency on VERITHEON Core.
- No dependency on the Plugin Registry.
- No filesystem or process execution dependency.

### 3.2 Package: `@veritheon/plugin-registry`

Responsibilities:

- Filesystem-based plugin discovery.
- Manifest loading and validation.
- Manifest digest calculation.
- Duplicate detection.
- Compatibility evaluation.
- Trust classification.
- In-memory registration.
- Exact version resolution.
- Structured discovery and resolution diagnostics.

Dependencies:

- `@veritheon/plugin-sdk`.
- YAML parser.
- Zod where required.
- Node.js built-in filesystem, path, and crypto APIs.

The Registry must not import Core or plugin entrypoints. The Registry must not import `@veritheon/core` or read Core's `package.json` at runtime; the canonical Core version is injected by the host (§4.1).

The Registry performs manifest validation on behalf of the host/Core before any future execution use, satisfying ADR-008's requirement that plugin manifests be validated before results are accepted. Core remains responsible for validating execution responses and owning run status and quality-gate decisions (§12).

### 3.3 Dependency direction

`plugin-registry` depends on `plugin-sdk`.

`plugin-sdk` has no internal VERITHEON package dependencies.

Core and the application composition root remain outside these packages during M3. Future verification plugins will depend on the SDK only, not on Core or the Registry. Production composition-root wiring (reading the canonical Core version, constructing/injecting authoritative approval snapshots through the trusted host boundary of §6.2, designating bundled roots) is outside M3 and arrives with the future application integration; M3 tests inject these values through the contracts in §11.

## 4. Versioning Requirements

VERITHEON uses four separate version dimensions.

| Dimension        | Example                                                                         | Meaning                    |
| ---------------- | ------------------------------------------------------------------------------- | -------------------------- |
| Manifest version | `1`                                                                             | Manifest structure         |
| Contract version | `1.0.0`                                                                         | SDK communication contract |
| Plugin version   | `1.2.0`                                                                         | Plugin release             |
| Core version     | `0.0.0` (current canonical metadata; other values in examples are hypothetical) | Installed VERITHEON Core   |

### 4.1 Core version source

The sole canonical Core version is the `version` field in:

`packages/core/package.json`

Its current value is `0.0.0`. Values such as `0.2.0` appearing in examples in this Specification are hypothetical illustrations only and must not be read as the current package metadata.

The existing `PROOFRAIL_VERSION` constant in `packages/core/src/version.ts` is a legacy, non-canonical, manually maintained duplicate. It must not be used for plugin compatibility decisions. M3 does not modify Core source files; retiring or deriving that constant is a separate future Core change. No new manually duplicated Core version constant may be introduced by the SDK or Registry.

The Registry receives the canonical Core version as an injected string. The Registry must not import `@veritheon/core`, must not read `packages/core/package.json` at runtime, and must not independently discover Core package metadata. Production composition-root wiring that obtains and injects this value is outside M3 (future application integration, M7).

The repository-level M3 architecture/integration test `packages/plugin-registry/src/core-version-source.test.ts` owns the agreement check: that test — test harness code only, never Registry runtime code — reads `packages/core/package.json` from the repository root, injects the value into the Registry, and verifies that compatibility decisions use the injected canonical value rather than any other source.

### 4.2 Plugin version format

Manifest version 1 accepts strict semantic release versions:

`MAJOR.MINOR.PATCH`

Examples:

- `1.0.0`
- `1.2.3`
- `10.20.30`

Rejected examples:

- `v1.0.0`
- `1.0`
- `01.0.0`
- `1.0.0-beta.1`
- `1.0.0+build.5`

Prerelease and build metadata are excluded from manifest version 1.

**Numeric component limits (normative).** Each numeric component (MAJOR, MINOR, PATCH) must be a decimal integer with no leading zeros (except the single digit `0`) and a value **not exceeding `Number.MAX_SAFE_INTEGER` (9,007,199,254,740,991)**. Parsing must not silently lose precision: implementations must not convert arbitrary-length digit strings through lossy JavaScript `Number` conversion (which rounds beyond the safe range). Components must be compared/validated by digit-string length-then-lexicographic order, `BigInt`, or an equivalent exact method before any numeric conversion. A component above the safe bound — including digit strings too long to represent exactly — is **rejected** with a diagnostic (invalid/unsupported version), never rounded, clamped, wrapped, or misclassified as compatible or incompatible. `9007199254740991` itself is accepted; `9007199254740992` and above are rejected. This bound applies identically to plugin versions, compatibility-range bases (§4.3), injected Core versions, and contract-envelope versions (§4.4).

### 4.3 Compatibility range grammar

Compatibility ranges support:

- Exact versions: `1.0.0`
- Caret ranges: `^1.0.0`

Other range forms are rejected.

Rejected examples:

- `~1.0.0`
- `>=1.0.0`
- `1.x`
- `*`
- `1.0`
- `^1.0.0 || ^2.0.0`

Caret ranges follow standard semantic version compatibility behavior, including zero-major versions:

- `^1.2.3` means `>=1.2.3` and `<2.0.0`.
- `^0.2.3` means `>=0.2.3` and `<0.3.0`.
- `^0.0.3` means `>=0.0.3` and `<0.0.4`.

Range bases are subject to the same numeric component limits as plugin versions (§4.2): a base component above `Number.MAX_SAFE_INTEGER` makes the range invalid and the candidate rejected — it must never be evaluated through lossy numeric conversion.

Compatibility checks must be deterministic and covered by boundary tests.

### 4.4 Current contract version

The current (and, in M3, only supported) SDK execution contract version is **`1.0.0`**.

- Execution-envelope `contractVersion` (request and response, §12) must match a supported contract version **exactly**. In M3 the only supported value is `1.0.0`; versions sharing the `1.x` prefix (e.g., `1.1.0`, `1.0.1`) must be rejected, not accepted by major-version resemblance.
- Manifest `compatibility.contractVersion` is a _range_ (§4.3) and is evaluated against the current contract version `1.0.0`.
- This Specification document's own header version is distinct from the execution contract version, even where the numbers coincide; changing either requires its own versioning decision.

## 5. Plugin Manifest

### 5.1 Filename

Every plugin candidate must contain:

`veritheon.plugin.yaml`

`proofrail.plugin.yaml` is accepted as a deprecated legacy filename for compatibility. Discovery probes `veritheon.plugin.yaml` first; only when it is absent does discovery probe `proofrail.plugin.yaml`. When both files exist, `veritheon.plugin.yaml` wins and the legacy file is ignored with a diagnostic. When only the legacy file exists and is used, discovery reports a deprecation diagnostic naming the legacy file and its canonical replacement. A candidate whose canonical file exists but is invalid or unreadable is rejected on that basis; discovery must not fall back to the legacy file.

### 5.2 Example manifest

```yaml
manifestVersion: 1

id: org.proofrail.vitest
name: Vitest Verification Plugin
description: Runs Vitest verification checks.

publisher:
  name: Proofrail
  url: https://proofrail.example

version: 1.0.0

compatibility:
  contractVersion: ^1.0.0
  coreVersion: ^0.2.0

entryPoint:
  kind: node-process
  path: dist/index.js

providesChecks:
  - unit-tests
  - component-tests

permissions:
  - filesystem.read-project
  - process.spawn

supportedOperatingSystems:
  - windows
  - linux

configuration:
  schemaPath: schemas/config.schema.json
```

The example illustrates the contract and does not establish that this plugin is implemented or officially trusted. Its `coreVersion: ^0.2.0` range and its `component-tests` check ID are hypothetical/syntax-only illustrations (§5.5, §4.1), not statements about the current canonical Core version (`0.0.0`) or the current Core check catalog.

### 5.3 Manifest field definitions

| Field                           | Type         | Required | Rule                                                                              |
| ------------------------------- | ------------ | -------- | --------------------------------------------------------------------------------- |
| `manifestVersion`               | Integer      | Yes      | Must equal `1`                                                                    |
| `id`                            | String       | Yes      | Plugin ID grammar (§5.4), ≤ 128 chars                                             |
| `name`                          | String       | Yes      | 1–128 chars, no control characters, non-empty after trimming                      |
| `description`                   | String       | No       | Optional descriptive text, ≤ 1024 chars, no control characters except tab/newline |
| `publisher.name`                | String       | Yes      | 1–128 chars, no control characters, non-empty after trimming                      |
| `publisher.url`                 | URL          | No       | Valid HTTPS URL only, ≤ 512 chars, no embedded credentials                        |
| `version`                       | String       | Yes      | Strict `MAJOR.MINOR.PATCH` (§4.2)                                                 |
| `compatibility.contractVersion` | String       | Yes      | Supported range grammar (§4.3), ≤ 64 chars                                        |
| `compatibility.coreVersion`     | String       | Yes      | Supported range grammar (§4.3), ≤ 64 chars                                        |
| `entryPoint.kind`               | String       | Yes      | `node-process` only                                                               |
| `entryPoint.path`               | String       | Yes      | Safe relative POSIX path (§5.10, §9.1), ≤ 512 chars                               |
| `providesChecks`                | String array | Yes      | 1–32 entries, unique, check-ID grammar (§5.5)                                     |
| `permissions`                   | String array | No       | Closed permission enum (§5.6), entries unique, ≤ 4 entries                        |
| `supportedOperatingSystems`     | String array | No       | Closed OS enum (§5.7), entries unique, ≤ 3 entries                                |
| `configuration.schemaPath`      | String       | No       | Safe relative POSIX path (§5.10, §9.1), ≤ 512 chars                               |

`publisher` itself is required (an object with mandatory `name` and optional `url`); `compatibility` and `entryPoint` are required objects with both subfields mandatory. Unknown fields must be rejected at every object level.

Duplicate YAML keys must be rejected before schema validation. The `permissions` and `supportedOperatingSystems` arrays, when present, must not contain duplicate entries. The whole manifest file must not exceed 65,536 bytes (§8.6).

### 5.4 Plugin ID rules

A plugin ID:

- Must be lowercase.
- Must contain at least two dot-separated labels.
- Must use alphanumeric characters and internal hyphens.
- Must begin and end each label with an alphanumeric character.
- Must not exceed 128 characters.
- Must match exactly: `^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$` (at least one dot; labels may be a single character).

Valid example:

`org.example.vitest`

Invalid examples:

- `Vitest`
- `org..vitest`
- `org.-example.vitest`
- `org.example-.vitest`
- `org.example.vitest!`

The ID is an identifier, not proof of publisher ownership or official origin.

### 5.5 Verification check identifiers

Each `providesChecks` entry must match exactly: `^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$` (lowercase kebab-case: starts with a letter, then letters/digits, then single-hyphen-separated alphanumeric segments; no leading/trailing/double hyphens, no underscores), be at most 64 characters, and be unique within the manifest (§5.3).

The Registry treats `providesChecks` entries as **generic validated identifiers**. It performs syntax/uniqueness validation only and must not validate membership in Core's current check catalog (`lint`, `typecheck`, `unit-tests`, `build`, `format-check` in `packages/core/src/config/schema.ts`) or in any other catalog. Mapping check IDs to configuration/catalog entries is outside M3 (future composition layer / config schema work).

Syntax examples — `unit-tests` and `typecheck` also exist in the current Core catalog; `integration-tests` and `security-scan` below are syntax-only illustrations, not currently configured or supported Core checks:

- `unit-tests` (current catalog)
- `typecheck` (current catalog spelling; `type-check` is not the current catalog ID)
- `integration-tests` (syntax-only example)
- `security-scan` (syntax-only example)

### 5.6 Permissions

Manifest version 1 supports only:

- `filesystem.read-project`
- `filesystem.write-artifacts`
- `process.spawn`
- `network.access`

Unknown permissions must be rejected. Duplicate permission entries must be rejected (§5.3).

Declaring a permission does not automatically grant it.

Actual permission enforcement belongs to the future execution supervisor.

### 5.7 Supported operating systems

Manifest version 1 supports:

- `windows`
- `linux`
- `macos`

Duplicate OS entries must be rejected (§5.3).

If the field is omitted, it means **no manifest-level operating-system restriction**: the plugin is not OS-incompatible on the basis of its manifest. The Registry must still validate that the injected host OS is one the SDK/Registry supports (`windows`, `linux`, or `macos`); an unsupported host OS value makes the candidate `incompatible` regardless of the manifest. When the field is present, the injected host OS must additionally be listed in it. Note that `macos` is a valid authored/host value in this contract even though ADR-011's M1 CI matrix covers Linux and Windows only.

### 5.8 Entrypoint

Manifest version 1 supports:

`kind: node-process`

The entrypoint path must be relative to the plugin root and must use POSIX separators in the manifest.

Allowed extensions:

- `.js`
- `.mjs`
- `.cjs`

The Registry **must** verify, by metadata inspection only (`stat`), that the resolved entrypoint exists and is a regular file. A missing or non-regular entrypoint is a validation failure: the candidate is rejected with diagnostics, is not partially registered, and can never become `available` (see §7.3).

It must not read or execute the entrypoint contents.

### 5.9 Configuration schema

`configuration.schemaPath` points to a JSON Schema data file. Because the referenced file is a JSON Schema document, the path must end in **`.json`** (exactly that lowercase extension); any other extension (or none) is a validation failure. This restriction applies only to `configuration.schemaPath` — not to finding-location or artifact-reference paths (§12.4, §12.6).

When present, M3 must validate the path syntactically (§9.1), confirm canonical containment within the plugin directory (§9.2), and `stat` it as an existing regular file (metadata only, contents not read). A missing/out-of-tree/non-regular configuration schema file is a validation failure handled like a missing entrypoint (§5.8).

M3 must not execute configuration code or resolve external `$ref` references.

Configuration schema evaluation and plugin-specific configuration validation workflows must be defined before execution is introduced.

### 5.10 Relative POSIX path grammar

Every manifest path field (`entryPoint.path`, `configuration.schemaPath`, §5.3) must satisfy all of:

- Non-empty, ≤ 512 characters.
- Relative: must not begin with `/`, must not match a drive qualifier (`^[A-Za-z]:`), and must not be a UNC path.
- Forward slashes only: any backslash character (`\`) is rejected, including as a would-be separator (so `dist\index.js` is invalid).
- No empty segments (`//`, leading, or trailing `/`), and no `.` or `..` segments anywhere.
- Characters are printable ASCII/UTF-8 path characters excluding control characters; segments must not be empty after the rules above.
- **Unicode is supported; normalization is intentionally not performed.** Segments may contain any Unicode characters except those rejected below. Validation judges the supplied codepoints as-is: no NFC/NFD (or other) normalization is applied for acceptance, comparison, or storage by the validator, so canonically-equivalent-but-differently-encoded names remain distinct inputs to validation. (Filesystem canonical containment in §9.2 still applies to the resolved real path.) The ≤512 length limit counts Unicode code points.
- **Control characters are rejected:** C0 controls (U+0000–U+001F), C1 controls (U+0080–U+009F), and DEL (U+007F) anywhere in the path. C1 controls are rejected explicitly (rather than left to platform filename handling) to keep the cross-platform path policy predictable.
- **Windows-invalid filename characters are rejected on every platform:** `<`, `>`, `:`, `"`, `/` (outside its separator role — a literal `/` is only the separator), `|`, `?`, `*`, and `\` (already rejected above). Applying the Windows set on Linux too keeps validation behavior identical across Windows and Linux; no other character restrictions are imposed in M3.
- **No segment may end with a dot or a space** (Windows silently strips these, which would make one manifest string denote different files per platform), and no segment may be a Windows reserved device name — `CON`, `PRN`, `AUX`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9` — case-insensitively, with or without a following extension (e.g., `con` and `CON.txt` are both rejected).

Syntactic conformance to this grammar is necessary but not sufficient: canonical containment (§9.2) and symlink-escape rejection (§9.3) also apply at registration. The same grammar shape (with the project-relative semantics of §12.4) applies to finding-location paths, where the SDK performs the syntactic check and the host/Core performs semantic containment (§12.4).

## 6. Trust and Approval Model

### 6.1 Trust dimensions

Trust is represented using independent dimensions. Origin, approval, compatibility, integrity, and lifecycle are distinct concepts (§7.2) and must not be collapsed into one another.

**Origin:**

- `official` — established **only** by discovery from a host-designated official/bundled root.
- `third-party` — discovered from any other explicitly configured root.

**Approval (descriptor-level):**

- `not-required` — official bundled plugins only. Provenance: `official-bundled-root`. Official plugins receive the first-party trust default of ADR-004 and do **not** require individual user/organization approval records.
- `approved` — third-party plugins with a matching approval record (§6.3).
- `pending` — third-party plugins without a matching approval record.

Origin is derived from the discovery root supplied by the host. Approval for third-party plugins is derived from the injected user/organization policy snapshot (§11). Neither value may be self-declared by a plugin manifest, and official origin must never be inferred from a plugin ID (including an `org.proofrail.*` prefix) or publisher name.

### 6.2 Approval authority

Only an authenticated user-level or organization-level authority action can approve a third-party plugin. The user or organization owns third-party plugin approval.

AI agents, project configuration, project files, repository content, and plugin metadata are **never** approval authorities. They cannot create, mint, or substitute approval records, and the Registry must not accept a policy snapshot that erases authority provenance (§11).

Project configuration cannot independently approve plugins; it may at most declare that a plugin is required/requested.

The Registry receives a resolved approval policy through dependency injection. Persistent storage and management of that policy belong to the external policy authority, not the Registry, and remain outside M3.

**Trusted injection boundary (normative).** Four concepts are distinct and must not be conflated in prose, types, or tests:

- _Structural validity_ — Registry-side data validation: snapshot/record shape, presence and shape of authority-provenance fields, canonical digest representation (§10.1), uniqueness. This proves only that the data is well-formed.
- _Authority provenance representation_ — the `{ kind, id }` fields on approval records. They represent the claimed approving authority. A `{ kind, id }` pair alone cryptographically proves nothing and must never be described as doing so.
- _Authentication and authorization_ — establishing that an actual user/organization authority approved the plugin and was entitled to. This belongs solely to the trusted host/policy authority; the Registry neither performs it nor verifies it in M3.
- _Trusted host injection_ — delivery of the snapshot into the Registry by the trusted host. Only a snapshot delivered this way is authoritative.

Only the trusted host-controlled policy authority may construct and inject an authoritative `ApprovalPolicySnapshot` (constructor, §11), and only the trusted host integration may invoke `updatePolicySnapshot`. These caller restrictions are host-boundary obligations of the composition layer; the Registry does not authenticate callers in M3 and structural validation must not be presented as authentication. Project configuration, repository files, AI agents, plugin metadata, and any other untrusted input must never supply, replace, or elevate the authoritative snapshot — untrusted inputs may at most _request_ approval through the future host workflow. The Registry validates structure/provenance/canonical digests, then consumes the injected snapshot as trusted input within that boundary. The actual authentication mechanism, persistent approval storage, and management UI remain outside M3, and no cryptographic signature implementation is required for M3.

### 6.3 Approval record (third-party only)

A third-party approval record must bind:

- Plugin ID (`pluginId`).
- Exact plugin version (`pluginVersion`).
- Manifest SHA-256 digest (`manifestDigest`), in the canonical encoding of §10.1: exactly 64 lowercase hexadecimal characters, no `sha256:` prefix.
- Approving authority provenance (`authority`): `{ "kind": "user" | "organization", "id": "<authority identifier>" }`, identifying the authenticated authority that granted approval.

Representation:

```json
{
  "pluginId": "org.example.vitest",
  "pluginVersion": "1.0.0",
  "manifestDigest": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  "authority": { "kind": "organization", "id": "acme-platform-team" }
}
```

Official bundled plugins have no individual approval record of this shape; their descriptor approval is `{ "state": "not-required", "provenance": "official-bundled-root" }` (§6.1). The persistent storage format for third-party records is outside M3, but their in-memory snapshot shape (§11) is normative for M3.

A version match without a digest match is insufficient for approval. An approval record without authority provenance is not a valid approval input.

The `authority` fields are a provenance _representation_ validated structurally by the Registry (§6.2); they are not cryptographic proof of approval, and M3 requires no signature implementation. Authentication/authorisation behind those fields is the trusted host/policy authority's responsibility, outside the Registry.

### 6.4 Trust rules

- Official origin is established only by a host-designated bundled root; it is never inferred from plugin ID or publisher name. Only trusted host configuration may designate a root `official-bundled`; project-controlled configuration must never designate its own plugin directory as official (§8.1).
- Official bundled plugins carry the ADR-004 first-party trust default: `approval.state: "not-required"` with provenance `official-bundled-root`, and require no individual approval record. This default does not waive compatibility, integrity, validity, or disablement checks.
- Third-party origin does not automatically mean a plugin is malicious; it means explicit approval is required.
- A plugin cannot declare itself official or approved.
- A project, an AI agent, project configuration, and plugin metadata cannot approve plugins (§6.2).
- Approval (or the official default) cannot override incompatibility, invalid manifests, integrity failures, `rejected` state, or administrative `disabled` state.
- Modified manifests require fresh validation in a fresh Registry instance and, for third-party plugins, a renewed approval decision bound to the new digest (§10.3).

## 7. Registry Data Model

The Registry maintains an in-memory collection keyed by:

`pluginId@pluginVersion`

Different versions of one plugin may coexist.

Duplicate registration of the same plugin ID and version must be rejected.

The Registry must not silently select a latest version.

### 7.1 Registered plugin descriptor

A registered descriptor must expose:

- `id`
- `name`
- `version`
- `manifestVersion`
- `manifestDigest` (canonical encoding, §10.1)
- `publisher`
- `entryPoint`
- `providesChecks`
- `permissions`
- `supportedOperatingSystems`
- `origin` (`official` | `third-party`, §6.1)
- `approval` (`{ state: "not-required", provenance: "official-bundled-root" }` for official plugins; `{ state: "approved" | "pending", authority? }` for third-party plugins, §6.1/§6.3)
- `compatibility` (declared ranges and evaluation outcome against injected Core/contract versions)
- `lifecycleState` (§7.2)
- `diagnostics` (structured reasons the descriptor is not `available`, when applicable)
- `pluginRoot`
- discovery source/root kind sufficient to audit origin derivation

The descriptor must not expose a loaded plugin module or executable object.

### 7.2 Lifecycle states and derivation

The Registry supports these lifecycle states: `available`, `awaiting-approval`, `incompatible`, `disabled`, `rejected`. Lifecycle state must be derived from validation, compatibility, approval state, integrity, and administrative disablement — never declared by the plugin. The derivation is normative:

| Condition                                                                                                                        | State                                                                                     | Retained/listed?          | Resolvable?                           |
| -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------- |
| Fails parsing, YAML safety, schema, semantic, path, or entrypoint-existence validation before it can be keyed by `(id, version)` | Registration outcome `rejected` (no descriptor inserted; no partial registration)         | No                        | No                                    |
| Duplicate `(id, version)` registration attempt                                                                                   | Registration outcome `rejected` with duplicate diagnostics; existing descriptor untouched | Existing descriptor only  | Only if existing descriptor qualifies |
| Schema-valid, but contract/Core/host-OS compatibility fails                                                                      | `incompatible`                                                                            | Yes, returned by `list()` | No                                    |
| Compatible, but exact `(id, version)` is in the snapshot's disabled list                                                         | `disabled`                                                                                | Yes, returned by `list()` | No                                    |
| Compatible, not disabled, third-party with `approval.state: "pending"`                                                           | `awaiting-approval`                                                                       | Yes, returned by `list()` | No                                    |
| Compatible, not disabled, integrity currently valid, and (official `not-required` **or** third-party digest-matching `approved`) | `available`                                                                               | Yes                       | Yes, after §10.2 revalidation         |
| Integrity or filesystem revalidation (§10.2) fails at resolution                                                                 | `rejected` (terminal for this Registry instance)                                          | Yes, returned by `list()` | No                                    |

Meanings: `available` is the only resolvable state and is re-earned at every `resolveExact` by revalidation (§10.2). `awaiting-approval`, `incompatible`, and `disabled` are retained, listable, non-resolvable states. `rejected` as a _descriptor_ state is terminal within the instance (integrity failure); `rejected` as a _registration outcome_ means the candidate was never inserted.

**Precedence (normative).** After candidate validation, derivation applies this order strictly:

1. Compatibility failure → `incompatible`.
2. Compatible but administratively disabled → `disabled`.
3. Compatible, enabled, third-party, lacking matching approval → `awaiting-approval`.
4. Compatible, enabled, and appropriately trusted (official `not-required` default or digest-matching approval) → `available`.

Explicitly: a plugin that is both incompatible and disabled is `incompatible` (precedence 1 beats 2); a plugin that is both disabled and awaiting approval is `disabled` (precedence 2 beats 3). Approval never overrides incompatibility or disablement. Integrity failure during resolution remains terminal `rejected` (§10.3), and policy updates cannot revive terminally `rejected` descriptors. Pre-key validation failures and duplicate attempts remain registration _outcomes_ (`rejected` with diagnostics, nothing inserted), distinct from retained descriptor lifecycle states above.

An incompatible, disabled, or rejected plugin cannot become available merely because it is approved (or carries the official default). Approval cannot override incompatibility, integrity failure, rejection, or disablement. Every non-`available` descriptor must retain structured diagnostics explaining its state.

**Retention summary:** incompatible/awaiting-approval/disabled/integrity-rejected descriptors are retained in the in-memory map and appear in `list()` results. Pre-key validation failures and duplicate attempts produce outcome diagnostics only and are not inserted.

**Policy updates:** supplying an updated policy snapshot (§11) replaces the snapshot wholesale and re-derives approval/disabled/lifecycle state for every retained descriptor except terminally `rejected` ones. A policy update never cures an integrity failure and never replaces a stale record; changed manifest bytes require a fresh Registry instance (§10.3).

### 7.3 Registration behavior

Registration of one candidate must proceed in this order:

1. Obtain manifest bytes in exactly one of the two candidate modes (§11), always under §8.6 limits (size in bytes, duplicate YAML keys, alias bound): **filesystem mode** — the Registry reads the bytes from `manifestPath` itself (the normal production discovery path); **in-memory mode** — caller-supplied bytes are accepted only if byte-for-byte identical to the bytes read from `manifestPath` at registration, otherwise the candidate is rejected outcomes-only and never resolvable. There is one source of truth for the digest: the filesystem manifest bytes (§10.1).
2. Validate the manifest schema and semantics (§5), including identity/version grammar, compatibility-range syntax, path grammar (§9.1), and — by `stat` only — entrypoint existence/regular-file (§5.8) and configuration-schema existence when declared (§5.9).
3. Detect duplicate `(id, version)` against already-retained descriptors. A duplicate is rejected deterministically (first registered record wins); no field of the existing descriptor is modified.
4. Calculate the canonical manifest digest (§10.1).
5. Determine origin from the candidate source's root kind (§11): official only from an official-bundled root.
6. Evaluate compatibility against the injected Core version, current contract version `1.0.0`, and injected host OS (§4, §5.7).
7. Evaluate the injected policy snapshot: third-party approval record (exact ID, version, digest, authority provenance) and administrative disabled list (§6, §11). Official candidates take the `not-required` default (§6.1).
8. Derive lifecycle state (§7.2) and insert the descriptor at its `pluginId@pluginVersion` key — except pre-key validation failures and duplicates, which insert nothing.

Invalid candidates must produce structured diagnostics rather than partially registered entries. Registration must not read entrypoint contents, load plugin code, or execute anything (§14).

## 8. Plugin Discovery

### 8.1 Discovery roots

Discovery operates only on explicitly configured roots.

The Registry must not scan arbitrary directories or infer plugin roots from untrusted project configuration.

Official and third-party roots must be supplied as separate, origin-bearing entries (§11 `DiscoveryRoot`): each root declares whether it is an `official-bundled` root (the host's ADR-004 first-party trust designation) or a `third-party` root. Origin is determined solely by this declaration plus containment (§9.2), never by plugin ID or publisher data. Only trusted host configuration may designate a root `official-bundled` (§6.2); roots derived from project-controlled configuration are third-party at most, and project configuration must never be able to designate its own plugin directory as official.

**Candidate/root authority boundary (normative).** Only trusted host integration may supply authoritative discovery roots and candidate sources to `discoverFromRoots` and `registerCandidate` (§11). Three distinct concepts must not be conflated: (1) an input's declared structure or type — e.g., an ordinary object whose `kind` field reads `"official-bundled"`; (2) the trusted host's authority to supply that input; (3) the Registry's validation of the supplied input (structure, canonical containment, symlink safety, §9). Concept (1) alone establishes nothing: an input object merely claiming `kind: "official-bundled"` (or a candidate source claiming an official root) does not establish trusted provenance by itself, and the Registry must not treat caller-provided origin claims as proof of authority. The Registry validates the supplied roots/candidates structurally and by containment (§§8–9) and consumes them as authoritative only when delivered through the trusted host boundary — the same boundary, and the same structural-validation-is-not-authentication rule, as approval snapshots (§6.2). Project configuration, repository files, plugin metadata, and AI agents cannot independently designate official roots or elevate a candidate source.

### 8.2 Discovery depth

M3 discovery examines immediate child directories only.

Recursive discovery is excluded.

### 8.3 Deterministic behavior

Discovery processing order is normative:

1. Roots are processed in the caller-supplied array order.
2. Within each root, immediate candidate **directory names** are sorted in locale-independent codepoint order (byte/codepoint comparison; locale collation such as `localeCompare` must not be used), with path separators normalized to `/` for comparison purposes.

The same filesystem state and configuration must produce the same discovery ordering and duplicate-handling behavior on Windows and Linux. Because roots are ordered, duplicate `(id, version)` outcomes are deterministic across roots: the first candidate in this order wins (§7.3 step 3).

### 8.4 Bounded discovery

Discovery must enforce bounded fan-out.

The implementation must define a finite maximum number of immediate candidate directories inspected per root.

The limit must be configurable through trusted Registry options or be a documented implementation constant; either way its value must be documented in the implementation and asserted by tests. There is no implicit/unbounded default.

Exceeding the limit for a root must produce a structured `discovery-limit-exceeded` diagnostic for that root, stop scanning that root at the limit (candidates already processed in §8.3 order remain registered), and must not cause unbounded traversal. Other roots are still processed.

### 8.5 Invalid candidates

An invalid candidate must not prevent valid sibling candidates from being discovered.

The Registry must return diagnostics associated with the affected candidate.

### 8.6 Manifest size and YAML safety

- Maximum manifest size: 65,536 bytes (64 KiB, measured in bytes).
- Maximum YAML aliases: 100.
- Duplicate YAML keys: rejected.
- Unknown manifest properties: rejected.
- Malformed YAML: rejected.
- Non-regular manifest files: rejected.

Parsing must not execute YAML tags or arbitrary constructors.

## 9. Filesystem Safety

### 9.1 Path validation

Manifest paths must be relative POSIX paths.

Reject:

- Absolute paths (leading `/`).
- Backslash separators (`\` anywhere in the path).
- `.` and `..` traversal segments.
- Windows drive-qualified paths (`^[A-Za-z]:`).
- UNC paths.
- Empty segments, including leading/trailing `/` and `//`.
- Control characters: C0 (U+0000–U+001F), C1 (U+0080–U+009F), and DEL (U+007F).
- Windows-invalid filename characters (`< > : " | ? *`, plus backslash) on every platform, segments ending in a dot or space, and Windows reserved device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9`, case-insensitive, with or without extension) — see §5.10. Unicode segments are otherwise accepted and are **not** normalized.
- Unsupported extensions **where a field-specific extension rule exists**: entrypoint paths must end in `.js`, `.mjs`, or `.cjs` (§5.8); `configuration.schemaPath` must end in `.json` (§5.9). No extension restriction applies to finding-location or artifact-reference paths beyond the grammar/containment rules of §12.4/§12.6.
- Paths resolving outside the plugin root (canonical containment, §9.2).

### 9.2 Canonical path containment

The Registry must resolve canonical real filesystem paths before trusting path containment.

The resolved plugin directory must remain within its configured discovery root.

The resolved entrypoint and configuration schema paths must remain within the canonical plugin directory.

### 9.3 Symbolic links

Symbolic-link escapes must be rejected.

The implementation must account for platform-specific path behavior, including Windows path comparison and case-insensitive filesystems.

Character validation (§5.10, §9.1) is platform-independent by design: the same path string is accepted or rejected identically on Windows and Linux, because the Windows-invalid set, trailing dot/space rule, and device-name rule are enforced everywhere and Unicode is accepted without normalization. Platform differences are confined to canonical realpath resolution and containment comparison (§9.2), never to which strings are well-formed.

### 9.4 Filesystem race considerations

Filesystem metadata may change between discovery and resolution.

The Registry must revalidate the manifest and its digest during exact resolution.

The M3 design does not claim to eliminate all filesystem race conditions. Execution-time file integrity and secure process launch must be addressed by the future execution supervisor.

## 10. Manifest Integrity

### 10.1 Digest calculation

The Registry calculates SHA-256 over the exact manifest bytes.

The canonical digest representation — for registered manifest digests, third-party approval-record digests (§6.3), and artifact digest fields (§12.6) alike — is **exactly 64 lowercase hexadecimal characters, with no `sha256:` prefix**. Comparison is exact string equality; prefixed or uppercase forms are invalid inputs, not aliases to be normalized into acceptance.

The digest is associated with the registered plugin descriptor.

### 10.2 Resolution revalidation

Resolution revalidation is identical for both candidate modes (§11): the Registry always re-reads the **filesystem** manifest at the descriptor's `manifestPath` — never any caller-supplied in-memory bytes retained from registration — and performs these steps. In-memory supplied bytes therefore cannot weaken the integrity requirement: they were required to equal the filesystem bytes at registration, and only the filesystem bytes are consulted again here.

Before exact resolution returns a plugin as available, the Registry must revalidate the registered candidate's filesystem state — not merely its manifest bytes:

1. Re-resolve the registered plugin directory from its recorded source and check canonical containment within the configured discovery root it was registered from (§9.2); symlink escapes are rejected (§9.3).
2. Re-resolve the entrypoint path within the (re-resolved) plugin directory, check containment (§9.2), and confirm by `stat` only that it still exists and is a regular file. Entrypoint contents must never be read or executed (§2, §14).
3. If the descriptor declares `configuration.schemaPath`, re-resolve that path within the plugin directory, check containment (§9.2), and confirm by `stat` only that it still exists and is a regular file.
4. Re-read the manifest bytes from the filesystem `manifestPath`.
5. Revalidate the manifest (schema and semantics, §5).
6. Recalculate the SHA-256 digest and compare it with the registered digest.
7. For third-party plugins, compare the result with the matching approval record's digest. (Official bundled plugins have no individual approval record — §6.1 — so step 6 is their integrity gate; third-party plugins always take this step.)
8. Re-evaluate compatibility and lifecycle eligibility.

A mismatch or failure at **any** step must prevent successful resolution and return a `ResolutionFailure` with structured diagnostics (§11). Any such revalidation failure — manifest integrity failure or filesystem failure (containment escape, missing/non-regular entrypoint or configuration schema) — marks the existing descriptor `rejected` per §10.3: terminal for the remainder of the Registry instance, with no new lifecycle state introduced and no weakening of the existing terminal-`rejected` rule for manifest integrity failures.

### 10.3 Integrity failure

A resolution revalidation failure — integrity mismatch (changed bytes, manifest no longer validates, or third-party digest differs from the approval record) or filesystem failure (plugin-directory/entrypoint/configuration-schema containment escape, or missing/non-regular entrypoint/configuration-schema file, §10.2) — must produce a structured diagnostic and must have exactly this effect:

- The existing descriptor is marked `rejected` (§7.2) and remains retained/listable in that state for the remainder of the Registry instance.
- It must not resolve as available under its previous registration, approval, or official default, and no policy-snapshot update can revive it within the instance.
- The same `(id, version)` cannot be silently replaced in that instance: a re-registration attempt is a duplicate and is rejected (§7.3 step 3).
- Registering the changed candidate requires a **fresh Registry instance** with fresh discovery/registration and, for third-party plugins, a renewed approval decision bound to the new digest.

### 10.4 Integrity limitations

A manifest digest protects the manifest bytes.

It does not prove:

- Publisher identity.
- Entrypoint integrity.
- Dependency integrity.
- Runtime behavior.
- That the plugin package has not been replaced while preserving the manifest.

Whole-package hashing, signatures, and provenance verification are future security capabilities.

## 11. Registry Operations

The Registry must provide the following operations with these minimal abstract contracts. Exact TypeScript signatures are implementation choices within these semantics; the inputs, outputs, and failure behavior below are normative. No operation may load, import, execute, install, or spawn plugin code (§14, §16).

**Shared input types (abstract):**

- `DiscoveryRoot { kind: "official-bundled" | "third-party", path: string }` — an explicitly configured root; `kind` is the trusted host's origin designation (§8.1). Only trusted host integration may supply authoritative roots to `discoverFromRoots`; a caller-provided object with `kind: "official-bundled"` does not by itself establish trusted provenance (see §8.1 boundary). Roots are processed in array order (§8.3).
- `CandidateSource { rootKind: "official-bundled" | "third-party", discoveryRoot: string, pluginRoot: string, manifestPath: string }` — the located candidate on disk, likewise suppliable authoritatively only by trusted host integration via `registerCandidate`/`discoverFromRoots` (§8.1). `pluginRoot` must resolve inside `discoveryRoot` (§9.2) in both modes. The Registry validates structure/containment and must not treat caller-provided `rootKind` claims as proof of authority absent the trusted boundary.
- `CandidateInput { source: CandidateSource, manifestBytes?: Uint8Array }` — exactly two modes:
  - **Filesystem candidate** (`manifestBytes` absent): the Registry reads the manifest bytes from `manifestPath` itself (§8.6 limits, §9 containment) and calculates the digest from those exact bytes. Normal production discovery (`discoverFromRoots`) always uses this mode.
  - **In-memory candidate** (`manifestBytes` present): restricted to tests unless a documented production use case requires otherwise. The supplied bytes must be **byte-for-byte identical** to the bytes the Registry reads from `manifestPath` at registration (which the Registry always reads for containment/digest/metadata checks in this mode too). Any disagreement — including a missing/unreadable filesystem manifest — rejects the candidate (`RegistrationOutcome` `rejected`, nothing inserted); the bytes confer no resolvability by themselves. Resolution then uses the identical filesystem revalidation rule as filesystem mode (§10.2): supplied bytes are never retained as an integrity source. An implementation that cannot guarantee the byte-equality check must reject in-memory candidates from resolvable registration outright rather than register them on supplied bytes alone.
  - In both modes the filesystem manifest at `manifestPath` is the single source of truth for the registered digest (§10.1). Origin is never inferred from manifest content.
- `ThirdPartyApprovalRecord { pluginId, pluginVersion, manifestDigest, authority: { kind: "user" | "organization", id: string } }` (§6.3, canonical digest §10.1).
- `ApprovalPolicySnapshot { approvals: ThirdPartyApprovalRecord[], disabledPlugins: { pluginId, pluginVersion }[] }` — the injected snapshot. Approval records without authority provenance are invalid inputs (§6.2). The snapshot carries no official-plugin records; the official default is structural (§6.1). Only the trusted host-controlled policy authority may construct/inject an authoritative snapshot (§6.2).
- Registry construction/host context (injected, never read from Core): `{ coreVersion: string, contractVersion: "1.0.0", hostOperatingSystem: "windows" | "linux" | "macos", policy: ApprovalPolicySnapshot, discoveryFanOutLimit?: number }` (§4.1, §4.4, §5.7, §8.4).

**Snapshot validation (initial and updates, normative).** One validation path validates every `ApprovalPolicySnapshot` — structure, authority-provenance fields, canonical digest representation (§10.1), and entry uniqueness — and the same helper must be reused for the initial snapshot at Registry construction and for every `updatePolicySnapshot` call. Validation is all-or-nothing with no silent filtering: an invalid initial snapshot prevents successful Registry construction (no usable instance exists and no invalid snapshot becomes active); an invalid update is rejected whole with diagnostics, leaving the previous snapshot in force (`updatePolicySnapshot` below). Invalid entries must never be silently ignored in either case. As with updates, this structural validation is not authentication (§6.2) — it only gates malformed input from the trusted boundary.

**Shared result types (abstract):**

- `RegistryDiagnostic { code: string, path: string, message: string, pluginId?, pluginVersion? }` (§13); codes are stable identifiers, messages are human-readable.
- `RegistrationOutcome`: either `{ status: "registered", descriptor }` (descriptor inserted, possibly in a non-`available` state per §7.2) or `{ status: "rejected", diagnostics }` (nothing inserted; §7.2). Per-candidate failures never throw across the operation boundary and never abort sibling processing.
- `ResolutionFailure { diagnostics }` for lookup/resolution misses and eligibility failures.

### `registerCandidate(input: CandidateInput)`

Validates (§7.3) and registers one candidate in filesystem or in-memory mode (§11 input types; filesystem manifest bytes are the sole digest source in both). Duplicate `(id, version)` is rejected deterministically with the first record untouched. Returns a `RegistrationOutcome`.

### `discoverFromRoots(roots: DiscoveryRoot[])`

Processes roots in array order and candidates in §8.3 order, depth-1 only (§8.2), applying the fan-out limit per root (§8.4). Returns `{ outcomes: RegistrationOutcome[], diagnostics: RegistryDiagnostic[] }` covering every candidate encountered, including missing/unreadable roots as diagnostics. One candidate's failure never prevents siblings in the same or later roots.

### `list(filter?: { lifecycleState?, origin? })`

Returns retained descriptors (§7.2 retention rules) matching the optional filter, in deterministic order sorted by `(id, version, pluginRoot)` using codepoint comparison with `/`-normalized separators. Includes `incompatible`, `awaiting-approval`, `disabled`, and integrity-`rejected` descriptors; excludes pre-key rejected outcomes, which exist only as diagnostics.

### `get(pluginId, pluginVersion)`

Exact lookup of a retained descriptor by ID and version. Returns the descriptor regardless of lifecycle state (so callers can inspect why a plugin is unavailable), or a `ResolutionFailure` with a not-found diagnostic. Never resolves by prefix, range, or latest version.

### `resolveExact(pluginId, pluginVersion)`

Revalidates first (§10.2: plugin-directory/entrypoint/configuration-schema re-resolution, containment, and `stat` checks; manifest re-read and revalidation; digest comparison against registered and — third-party — approval digests; compatibility and lifecycle eligibility). Returns the descriptor **only** if it is then `available`; otherwise returns a `ResolutionFailure` with diagnostics for the precise reason (not found, incompatible, awaiting approval, disabled, unsupported OS, filesystem revalidation failure, or integrity mismatch). Any §10.2 revalidation failure additionally marks the descriptor `rejected` per §10.3. Never selects a different version.

### `resolveByCheck(checkId)`

Returns every `available` descriptor whose `providesChecks` contains the exact `checkId` string, sorted as in `list`. Eligibility means `available` (§7.2) only.

This operation must not silently select an arbitrary or latest version. If multiple eligible candidates provide the same check, the Registry returns all of them deterministically and leaves explicit selection to the caller.

### `updatePolicySnapshot(snapshot: ApprovalPolicySnapshot)`

May be invoked only by the trusted host integration (§6.2) — project configuration, repository files, AI agents, and plugin metadata must never reach this operation as snapshot sources. Validates the snapshot with the same helper and all-or-nothing rules as construction (above), then replaces the injected snapshot wholesale and re-derives approval/disabled/lifecycle state for all retained descriptors except terminally `rejected` ones (§7.2). It must not persist anything, must not create approval records, and cannot cure integrity failures or replace stale records. Invalid snapshot entries (including approval records without authority provenance or non-canonical digests) are rejected as a whole with diagnostics, leaving the previous snapshot in force.

## 12. Execution Contract

This section defines the data contract for future plugin execution. M3 defines and validates the contract but does not execute plugins.

### 12.1 Execution request

Conceptual TypeScript structure:

```ts
interface ExecutionRequest {
  contractVersion: string;
  executionId: string;
  runId: string;
  pluginId: string;
  pluginVersion: string;
  projectPath: string;
  sourceRevision?: string;
  configuration: unknown;
}
```

Rules:

- `contractVersion` identifies the SDK communication contract and must exactly equal a supported version (`1.0.0` in M3, §4.4); sharing a major version is not acceptance.
- `executionId` uniquely identifies one plugin execution (1–128 chars).
- `runId` associates the execution with a VERITHEON verification run (1–128 chars).
- `pluginId` and `pluginVersion` identify the expected plugin and must match the resolved descriptor.
- `projectPath` is an absolute path supplied by the host (≤ 4096 chars, no control characters).
- `sourceRevision` is optional (≤ 256 chars when present).
- `configuration` is plugin-specific `unknown` data. In M3 no component validates its contents; when execution exists (future milestones), the plugin must validate it against its own declared schema (§5.9) and report invalid configuration as a plugin `error` result with diagnostics — never as a thrown value crossing the contract.

### 12.2 Plugin authoring interface

Conceptual interface:

```ts
interface VerificationPlugin {
  execute(request: ExecutionRequest): Promise<ExecutionResponse>;
}
```

M3 defines the interface only.

It does not define process transport, worker lifecycle, cancellation signaling, or executable loading.

### 12.3 Execution status ownership

Plugin-reported statuses:

- `passed`
- `failed`
- `error`
- `skipped`

Supervisor-owned statuses:

- `timeout`
- `cancelled`

The SDK must expose schemas that distinguish plugin-reported statuses from the full VERITHEON execution status model.

Plugins must not claim `timeout` or `cancelled` as their own result.

### 12.4 Finding

A finding contains:

- `id`: stable finding identifier, 1–128 chars matching `^[A-Za-z0-9][A-Za-z0-9._-]*$`. Finding IDs must be unique within one response.
- `severity`: `critical`, `high`, `medium`, `low`, or `info`.
- `message`: human-readable explanation, 1–4096 chars.
- `ruleId`: optional plugin-specific rule identifier, ≤ 128 chars when present.
- `location`: optional source location.
- `evidenceRef`: optional reference to supporting evidence. When present, it **must resolve** to the `id` of an artifact in the same response's `artifacts` (§12.6); an unresolvable `evidenceRef` makes the response invalid.

A source location contains:

- `path`: project-relative path, ≤ 512 chars, conforming to the relative-POSIX grammar of §5.10. Finding-location paths use that grammar (and, at the host/Core layer, project containment) but do **not** inherit entrypoint extension restrictions: any extension — or none (e.g., `Makefile`) — is syntactically permitted; `.js/.mjs/.cjs` limits apply only to `entryPoint.path` (§5.8), and `.json` only to `configuration.schemaPath` (§5.9).
- `line`: optional positive integer line number (≥ 1).
- `column`: optional positive integer column number (≥ 1). `column` **must not** be supplied without `line`; `line` may be supplied without `column`. A location carrying `column` but no `line` is schema-invalid.

Validation ownership for finding locations is split deliberately:

- The **SDK** performs syntactic validation only: relative-POSIX grammar (§5.10), rejection of absolute/drive/UNC/backslash/`..` forms. The SDK has no project root and must not claim semantic containment.
- The **host/Core** (future execution milestones) performs semantic containment: the resolved location must remain inside the execution request's `projectPath`. Absolute paths and paths escaping the project root must not be accepted as project-relative finding locations at that layer.

A response may contain at most 1000 findings (§12.7).

### 12.5 Plugin diagnostic

A diagnostic contains:

- `code`: machine-readable diagnostic identifier, 1–128 chars matching `^[A-Za-z0-9][A-Za-z0-9._-]*$`.
- `message`: human-readable explanation, 1–4096 chars.

Diagnostics describe plugin execution or verification conditions.

They do not replace the execution status. A response may contain at most 100 diagnostics (§12.7); duplicate diagnostic codes are permitted (codes are categories, not identifiers).

### 12.6 Artifact reference

An artifact reference contains:

- `id`: artifact identifier, 1–128 chars matching `^[A-Za-z0-9][A-Za-z0-9._-]*$`. Artifact IDs must be unique within one response.
- `kind`: artifact category, 1–64 chars.
- `path`: relative artifact path, ≤ 512 chars, conforming to §5.10 syntactically. Like finding-location paths (§12.4), artifact paths do **not** inherit entrypoint extension restrictions — any extension, or none, is syntactically permitted; where the referenced file must live is an evidence-storage decision for the future host/Core (ADR-009/M6), not a plugin assertion M3 trusts.
- `mediaType`: optional media type, ≤ 128 chars when present.
- `sha256`: **optional** plugin-asserted content digest. When present it must use the canonical encoding of §10.1 (64 lowercase hex, no prefix). It is optional because the authoritative evidence hash is computed by VERITHEON when it captures/stores the artifact (ADR-009, future evidence milestones); a plugin-asserted digest is a consistency hint the host may verify, never trusted evidence by itself.

Artifact integrity and evidence handling must remain consistent with ADR-009. A response may contain at most 100 artifacts (§12.7).

### 12.7 Execution response

Conceptual TypeScript structure:

```ts
interface ExecutionResponse {
  contractVersion: string;
  pluginId: string;
  pluginVersion: string;
  executionId: string;
  status: PluginReportedStatus;
  findings: Finding[];
  diagnostics: PluginDiagnostic[];
  artifacts: ArtifactReference[];
  summary?: string;
}
```

The response must be validated against the SDK runtime schema, including these bounds: at most 1000 findings, 100 diagnostics, and 100 artifacts (§12.4–§12.6); `summary`, when present, is a string of at most 1024 chars. Responses exceeding any bound are invalid as a whole — truncation must never be silent (future supervisor output limits are separate, M4).

The host must verify that:

- The contract version **exactly equals** a supported version (`1.0.0` in M3, §4.4) — major-version resemblance is not acceptance.
- Plugin ID matches the expected plugin.
- Plugin version matches the expected plugin.
- Execution ID matches the requested execution.
- Status is permitted for plugin reporting (§12.3).
- Findings, diagnostics, and artifacts satisfy their schemas, ID-uniqueness rules, and `evidenceRef` resolution (§12.4–§12.6), and any present `sha256` uses the canonical encoding (§10.1).
- No unexpected fields are present.

### 12.8 Prohibited response fields

Plugin responses must not contain claims such as:

- `qualityGate`
- `gate`
- `overallStatus`
- `projectTrusted`
- `runOutcome`

Unknown fields must be rejected by the strict response schema.

The Core remains the only authority responsible for the overall verification outcome and quality gate.

## 13. Error and Diagnostic Requirements

The SDK and Registry must expose structured errors and diagnostics.

At minimum, diagnostic categories must distinguish:

- Invalid manifest.
- Invalid plugin identity.
- Unsupported manifest version.
- Invalid plugin version.
- Invalid compatibility range.
- Core incompatibility.
- Contract incompatibility.
- Invalid filesystem path.
- Symlink escape.
- Missing manifest.
- Invalid manifest file type.
- Manifest size exceeded.
- Discovery limit exceeded.
- Duplicate plugin identity and version.
- Pending approval.
- Disabled plugin.
- Manifest integrity mismatch.
- Exact plugin version not found.
- Unsupported operating system.

Diagnostic identifiers must be stable enough for tests and future CLI reporting.

Human-readable messages must not be the only mechanism for programmatic error handling.

## 14. Security Requirements

1. Plugin manifests are untrusted input.
2. Plugin metadata cannot grant its own approval.
3. Plugin metadata cannot establish official origin.
4. Discovery must not execute plugin code.
5. Registry resolution must not dynamically load plugin code.
6. Filesystem paths must be validated and contained.
7. Discovery must be bounded and deterministic.
8. Manifest digests must be recalculated during resolution.
9. Third-party approval must be bound to an exact version, canonical manifest digest (64 lowercase hex, no prefix, §10.1), and approving-authority provenance. Official bundled plugins instead carry the structural first-party default (`approval.state: "not-required"`, provenance `official-bundled-root`, §6.1) and no individual approval record.
10. Plugin responses must be runtime validated.
11. Plugins cannot determine VERITHEON's overall verification result.
12. Missing or invalid metadata must never silently produce an available plugin.
13. AI agents, project configuration/files, and plugin metadata are never approval authorities (§6.2).
14. Official origin must never be inferred from plugin ID or publisher name; it follows only from a host-designated bundled root (§6.1). Only trusted host configuration may make that designation; project-controlled configuration must never designate its own directory as official (§8.1).
15. Authoritative approval snapshots enter the Registry only through the trusted host boundary; Registry structural validation of provenance/digests is not authentication, and no signature implementation is required in M3 (§6.2).
16. The filesystem manifest bytes are the sole source of truth for registered digests in both candidate modes; supplied in-memory bytes that disagree with the file are rejected, never trusted (§11).
17. Only trusted host integration may supply authoritative discovery roots/candidate sources; an input object merely claiming `kind: "official-bundled"` establishes no trusted provenance by itself, and caller-provided origin claims must not be treated as proof of authority (§8.1).
18. Exact resolution revalidates filesystem state (plugin-directory/entrypoint/configuration-schema containment and existence) as well as manifest bytes/digest; any failure rejects resolution and terminally marks the descriptor `rejected` per §10.3, without ever reading entrypoint contents (§10.2).

## 15. Testing Requirements

The SDK and Registry must include tests for the following areas.

### 15.1 SDK tests

- Valid and invalid plugin IDs.
- Strict plugin version parsing.
- Exact compatibility matching.
- Caret compatibility boundaries.
- Zero-major compatibility behavior.
- Manifest schema validation.
- Unknown field rejection.
- Duplicate check identifiers.
- Invalid permission values.
- Invalid operating system values.
- Execution request validation.
- Execution response validation.
- Rejection of supervisor-owned statuses.
- Rejection of prohibited project-level claims.
- Envelope `contractVersion` must equal `1.0.0` exactly; `1.1.0`/`1.0.1`/`2.0.0` envelopes are rejected (§4.4).
- Manifest/response length bounds, array caps, and duplicate-entry rejection (permissions, OSes, finding/artifact IDs) per §5.3/§5.10/§12.
- Unresolvable finding `evidenceRef` rejection; non-canonical (prefixed/uppercase) digest rejection (§10.1, §12.4).
- Finding-location syntactic rejection in the SDK (absolute/backslash/traversal forms) (§12.4).
- Numeric-component boundaries: `9007199254740991` accepted; `9007199254740992`, larger values, and over-long digit strings rejected without rounding/misclassification, for plugin versions and range bases alike (§4.2/§4.3).
- Finding location with `column` but no `line` rejected; `line` without `column` accepted (§12.4).
- C1 control characters (U+0080–U+009F) rejected in paths on both platforms; configuration schema path without `.json` rejected; finding/artifact paths with arbitrary or no extensions accepted syntactically (§§5.9–5.10, 9.1, 12.4, 12.6).

### 15.2 Registry tests

- Discovery from configured roots.
- Deterministic discovery order.
- Bounded discovery fan-out.
- Missing root diagnostics.
- Invalid candidate isolation.
- Duplicate identity/version rejection.
- Different plugin versions coexisting.
- Exact version resolution.
- No implicit latest-version resolution.
- Official origin classification.
- Third-party origin classification.
- User/org approval injection for third-party plugins, including authority-provenance requirement (§6.2/§6.3).
- Official bundled classification with `approval.state: "not-required"` and no approval record; official-looking ID/publisher from a third-party root remains third-party (§6.1).
- Project-level and agent-style approval rejection (policy inputs without authority provenance are invalid) (§6.2).
- Incompatible plugin retention as `incompatible` and absence from resolution (§7.2).
- Disabled plugin retention as `disabled` via snapshot disabled list; policy-snapshot update re-derivation and terminal-`rejected` non-revival (§7.2, §11).
- Missing/non-regular entrypoint rejection via stat-only metadata check (§5.8).
- Manifest digest calculation in canonical encoding (64 lowercase hex, no prefix) (§10.1).
- Manifest modification detection: descriptor becomes `rejected`, resolution fails, same-instance re-registration is a duplicate, fresh instance required (§10.3).
- Approval digest mismatch (third-party).
- Revalidation during exact resolution.
- Path traversal, backslash-separator, and absolute-path rejection.
- Symlink escape rejection.
- Cross-root deterministic duplicate outcomes (root order + codepoint candidate order) (§8.3).
- Fan-out limit exceeded diagnostic (§8.4).
- Lifecycle precedence: incompatible+disabled ⇒ `incompatible`; disabled+awaiting-approval ⇒ `disabled`; approval does not override either; policy update does not revive integrity-`rejected` (§7.2).
- Invalid initial snapshot prevents Registry construction; same all-or-nothing validation helper as `updatePolicySnapshot` (§11).
- In-memory candidate bytes differing from the filesystem manifest are rejected and never resolvable; matching in-memory bytes resolve only via filesystem revalidation (§11, §10.2).
- Windows-invalid characters, trailing dot/space segments, and reserved device names rejected identically on Windows and Linux; Unicode segments accepted without normalization (§5.10, §9.1).
- Windows path containment.
- Linux path containment.
- Resolution-time filesystem revalidation: entrypoint deleted/replaced by a directory, configuration schema deleted, or plugin/entrypoint path escaping containment after registration each fail `resolveExact`, mark the descriptor `rejected`, and never read entrypoint contents (§10.2).
- Trusted-boundary spoof resistance: a candidate/root claiming `official-bundled` without trusted-host supply does not establish official origin (§8.1).

### 15.3 No-execution tests

The Registry must prove that discovery and resolution do not execute plugin entrypoints.

A test fixture must contain an entrypoint with an observable side effect, such as creating a sentinel file.

After discovery and resolution, the sentinel must not exist.

Tests must also enforce package dependency boundaries and prevent plugin loading or process execution imports from entering the Registry implementation.

### 15.4 Architecture tests

Architecture tests must verify:

- SDK does not depend on Core.
- SDK does not depend on Registry.
- Registry depends on SDK.
- Registry does not depend on Core.
- Registry does not import plugin entrypoints.
- Registry does not introduce process execution.
- Core does not acquire a dependency on either new package during M3.
- `packages/plugin-registry/src/core-version-source.test.ts` reads the canonical `version` from `packages/core/package.json` (repository root), injects it into the Registry, and proves compatibility decisions use that injected value; Registry runtime code must contain no Core import and no `package.json` metadata discovery (§4.1).

Tests must validate actual package boundaries rather than only checking expected directory names.

## 16. Out of Scope

The following are intentionally excluded from this specification's M3 implementation:

- Plugin installation and removal workflows.
- Plugin execution and subprocess supervision.
- Docker-based plugin isolation.
- Execution transport framing.
- Worker lifecycle management.
- Timeout and cancellation implementation.
- Persistent registry database.
- Hosted plugin registry.
- Publisher signatures.
- Whole-package integrity verification.
- Plugin marketplace.
- CLI plugin management.
- Plugin-specific configuration UX.
- Actual Vitest, ESLint, or other verification plugin implementations.

These capabilities require later milestone specifications and, where necessary, additional ADRs.

## 17. M3 Completion Criteria

M3 is complete only when:

1. The SDK package is implemented and tested.
2. The Registry package is implemented and tested.
3. Manifest version 1 follows this specification.
4. Compatibility rules are implemented and tested.
5. Third-party user/org approval policy (with authority provenance) enters only through the trusted host-controlled boundary (§6.2) — never from project, agent, or plugin-controlled inputs — and is structurally validated identically at construction and on update, with invalid initial snapshots preventing construction. Official bundled plugins carry the `not-required` first-party default from their trusted-host-designated root. Approval never overrides incompatibility, integrity failure, rejection, or disablement.
6. Core version for compatibility is the injected canonical value from `packages/core/package.json`, verified by `packages/plugin-registry/src/core-version-source.test.ts`; the legacy `PROOFRAIL_VERSION` constant is not used for compatibility.
7. Lifecycle states follow the §7.2 derivation table and precedence (`incompatible` > `disabled` > `awaiting-approval` > `available`), including retained-but-unresolvable `incompatible`/`awaiting-approval`/`disabled` descriptors and terminal `rejected` on integrity failure with fresh-instance-only recovery.
8. Manifest integrity is revalidated during resolution, using canonical digests (64 lowercase hex, no prefix).
9. Discovery is deterministic (root order + codepoint candidate order), bounded, and symlink-safe.
10. The no-execution guarantee is verified through tests.
11. Package architecture boundaries are enforced.
12. Required local tests pass.
13. Linux CI passes.
14. Windows CI passes.
15. An M3 completion report records implementation scope, verification evidence, and known limitations.

**End of Specification**
