# Proofrail M3 — Documentation Refinement Report

**Scope:** Final documentation-only refinement closing findings F-01–F-07 from review of ADR-012 and Plugin Contract Specification v1.0.0.  
**Date:** 2026-12-10  
**Result:** All seven findings resolved in documentation. No implementation was started.

## 1. Findings addressed

### F-01 — Trusted approval-provenance boundary (P0) — Resolved

Only the trusted host-controlled policy authority may construct/inject an authoritative `ApprovalPolicySnapshot`, and only the trusted host integration may invoke `updatePolicySnapshot`. Project configuration, repository files, AI agents, plugin metadata, and other untrusted inputs must never supply, replace, or elevate the authoritative snapshot. The Registry validates snapshot structure, authority-provenance fields, and canonical digests, then consumes the injected snapshot as trusted input; structural validation is explicitly not proof of authentication. Authentication/authorization belong to the trusted host/policy authority; the mechanism, persistent storage, and management UI remain outside M3, and no cryptographic signature implementation is required. Only trusted host configuration may designate an `official-bundled` root; project-controlled configuration can never designate its own directory as official. The four concepts — structural validity, provenance representation, authentication/authorization, trusted host injection — are distinguished in both documents, and `{kind, id}` is stated to prove nothing cryptographically by itself.

- ADR-012: §2.2 final sentence; §2.7 trusted-boundary block; §3.3 unchanged in substance; §6 criterion 8.
- Specification: §3.3; §6.2 trusted-injection-boundary paragraphs; §6.3 representation-not-proof paragraph; §6.4 official-designation rule; §8.1; §11 snapshot definition, snapshot-validation paragraph, `updatePolicySnapshot`; §14 items 14–15; §17 criterion 5.

### F-02 — Candidate manifest-byte ambiguity (P1) — Resolved

Two explicit modes with one source of truth (the filesystem manifest bytes at `manifestPath`): **filesystem candidate** (Registry reads the file; digest from exact bytes read; resolution rereads the file — the normal production discovery mode) and **in-memory candidate** (supplied bytes restricted to tests unless a documented production use case requires otherwise; supplied bytes must be byte-for-byte identical to the filesystem bytes at registration or the candidate is rejected and never resolvable; resolution uses the identical filesystem revalidation rule, never retained supplied bytes; implementations that cannot guarantee equality must reject in-memory candidates from resolvable registration outright).

- ADR-012: §2.8 candidate-mode paragraph.
- Specification: §7.3 step 1; §10.2 mode-independent reread preamble; §11 `CandidateSource`/`CandidateInput` mode definitions and `registerCandidate`; §14 item 16.

### F-03 — Lifecycle precedence (P1) — Resolved

Normative precedence after candidate validation: (1) compatibility failure → `incompatible`; (2) compatible but disabled → `disabled`; (3) compatible, enabled, third-party unapproved → `awaiting-approval`; (4) compatible, enabled, appropriately trusted → `available`. Incompatible+disabled ⇒ `incompatible`; disabled+awaiting ⇒ `disabled`. Approval never overrides incompatibility/disablement; policy updates cannot revive terminal integrity-`rejected` descriptors; pre-key failures and duplicates remain outcomes, distinct from retained descriptor states.

- ADR-012: §2.9 precedence paragraph; §6 criterion 11.
- Specification: §7.2 precedence list; §17 criterion 7.

### F-04 — Safe semantic-version numeric limits (P2) — Resolved

Every numeric component must not exceed `Number.MAX_SAFE_INTEGER` (9,007,199,254,740,991); parsing must not use lossy `Number` conversion on arbitrary-length digit strings (exact digit-string/`BigInt` methods required); over-bound components are rejected with diagnostics, never rounded/clamped/misclassified. Applies to plugin versions, range bases, injected Core versions, and envelope versions. No prerelease/build metadata added. Boundary tests specified (`9007199254740991` accepted; `9007199254740992`+ rejected).

- ADR-012: §2.6 numeric-limit paragraph; §6 criterion 6.
- Specification: §4.2 numeric-limits paragraph; §4.3 range-base sentence; §15.1 boundary tests.

### F-05 — Deterministic filesystem path characters (P2) — Resolved

Small platform-independent rule: Unicode segments are supported; **no Unicode normalization is performed** (supplied codepoints judged as-is; the ≤512 limit counts code points). Rejected everywhere: control characters (U+0000–U+001F, U+007F), Windows-invalid characters (`< > : " | ? *` and backslash), segments ending in a dot or space, and Windows reserved device names (case-insensitive, with/without extension). All prior protections preserved (relative POSIX, no backslashes/absolute/drive/UNC, no empty/`.`/`..` segments, canonical realpath containment, symlink-escape rejection); character validation is identical on Windows and Linux, with platform differences confined to realpath resolution.

- ADR-012: §2.10 path-character paragraph; §6 criterion 13.
- Specification: §5.10 Unicode/no-normalization and rejection bullets; §9.1 reject-list additions; §9.3 platform-independence paragraph; §15.2 tests.

### F-06 — Initial policy snapshot validation (P2) — Resolved

The `updatePolicySnapshot` validation rules apply identically to the initial snapshot at Registry construction, reusing one validation helper/path: structure, authority provenance, canonical digests, uniqueness; all-or-nothing with no silent filtering. An invalid initial snapshot prevents successful Registry construction (no usable instance, nothing active); an invalid update is rejected whole, leaving the previous snapshot in force.

- ADR-012: §2.7 snapshot-validation bullet; §6 criterion 8.
- Specification: §11 snapshot-validation paragraph, snapshot definition, `updatePolicySnapshot`; §15.2 construction-failure test; §17 criterion 5.

### F-07 — Finding location relationships (P2) — Resolved

`column` must not be supplied without `line`; `line` may be supplied without `column`; both, when supplied, are positive integers (≥1). Semantic project-root containment remains a future host/Core responsibility (SDK syntactic check only, unchanged).

- Specification: §12.4 line/column rules; §15.1 schema tests. (ADR-012 does not specify finding-location internals; no ADR change needed.)

## 2. Exact files changed

| File                                                                  | Change                                                                                                                        |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `docs/adr/ADR-012-plugin-sdk-manifest-and-registry.md`                | F-01–F-06 refinements (§§2.2, 2.6–2.10, 6); Prettier formatting                                                               |
| `docs/specifications/Proofrail_Plugin_Contract_Specification_v1.0.md` | F-01–F-07 refinements (§§3.3, 4.2–4.3, 5.10, 6.2–6.4, 7.2–7.3, 8.1, 9.1, 9.3, 10.2, 11, 12.4, 14–15, 17); Prettier formatting |
| `docs/reports/M3-DOCUMENTATION-REFINEMENT-REPORT.md`                  | Created (this report)                                                                                                         |

Not changed: `docs/adr/README.md` (index already lists ADR-012; no change required), `docs/reports/M3-DOCUMENTATION-CONSISTENCY-AUDIT.md`, `docs/reports/M3-DOCUMENTATION-CORRECTION-REPORT.md`, and all source/test/package files.

## 3. ADR/Specification consistency results

Verified by re-reading both documents and targeted cross-checks after editing:

- **Approval trust boundary:** identical in ADR-012 §2.7 and Specification §§6.2/6.3/11/14 — trusted host authority constructs/injects and invokes updates; Registry structural validation ≠ authentication; `{kind, id}` proves nothing cryptographically; no M3 signature requirement.
- **Official-root designation:** both documents restrict `official-bundled` designation to trusted host configuration; project configuration can never self-designate (ADR-012 §2.7; Specification §§6.4, 8.1, 14).
- **Lifecycle precedence:** identical ordering and two explicit tie-breaks in ADR-012 §2.9 and Specification §7.2; integrity-`rejected` terminality and non-revival by policy updates agree (§§2.8–2.9 / §§7.2, 10.3, 11).
- **Candidate byte source:** ADR-012 §2.8 and Specification §§7.3/10.2/11 agree — filesystem bytes are the sole digest source in both modes; in-memory bytes must equal file bytes at registration and are never the resolution source.
- **Snapshot validation parity:** ADR-012 §2.7 and Specification §11 agree — one helper, all-or-nothing, invalid initial snapshot prevents construction.
- **Version numeric limits / path characters:** ADR-012 §§2.6/2.10 summaries match Specification §§4.2–4.3/5.10/9 exactly in substance (bound value, rejection-not-rounding, Unicode-supported/no-normalization, Windows set rejected everywhere).
- **Approved decisions preserved:** user/org approval-persistence authority; Core version from `packages/core/package.json`; SDK leaf independence; Registry→SDK-only dependency; Registry never imports Core; official origin only from host-designated bundled roots; third-party approval binds ID+version+SHA-256; plugins/agents/project cannot approve; M3 executes/installs/imports/spawns nothing; Core owns final status/gate; no database/persistent Registry; lifecycle states/retention and completion criteria intact apart from the clarifications above.
- **No new architectural decision introduced:** every refinement implements the commissioned rules within ADR-012's existing decision frame; nothing required a new ADR. No M4+ functionality was moved into M3 (execution/transport/cancellation wording remains exclusionary).

## 4. Remaining limitations and deferred decisions (unchanged)

- Authentication mechanism, persistent approval storage/format, and approval management UX: trusted host/policy authority, future work (F-01 boundary only).
- Production composition-root wiring (canonical Core-version injection, snapshot injection, bundled-root designation): future application integration (M7).
- Cryptographic signatures/publisher verification and whole-package integrity: future enterprise/supervisor work.
- Legacy `PROOFRAIL_VERSION` constant retirement: future Core change (noted in both documents; Core sources untouched).
- Process transport/cancellation/host adapter, configuration-evaluation workflow, filesystem-race elimination: future milestones.
- Numeric-limit and path-character behaviors are documentation requirements now; their executable boundary tests are specified in Specification §15 but necessarily arrive with M3 implementation.

## 5. Validation evidence (actually executed)

Documentation-focused checks only; no implementation tests exist yet and none are claimed.

| Check                                                                                                                                                                                  | Result                                                                                                              |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Re-read ADR-012 and Specification in full (current versions) before editing                                                                                                            | Done                                                                                                                |
| Pre-existing audit + correction reports inspected                                                                                                                                      | Done                                                                                                                |
| Cross-document greps: trusted-boundary phrases, `MAX_SAFE_INTEGER` bound, column/line rule, precedence + candidate-mode wording present and aligned in both documents where applicable | Passed (see §3)                                                                                                     |
| Scope grep of Specification for execution/spawn/Docker/install content                                                                                                                 | Only exclusionary statements and the pre-existing `process.spawn` permission label found; no M4 behavior introduced |
| `pnpm format:check` (before formatting edited docs)                                                                                                                                    | Failed (exit 1) on ADR-012, Specification, and the two pre-existing report files                                    |
| `pnpm exec prettier --write` on ADR-012 and Specification only                                                                                                                         | Applied successfully                                                                                                |
| `pnpm format:check` (after formatting; see final status in §6)                                                                                                                         | Remaining failures limited to pre-existing report files not edited in this pass (see below)                         |

No test suite, build, or CI was executed or claimed. The format check is a documentation style gate only.

## 6. Confirmations

- **No implementation files changed:** no TypeScript/JavaScript sources, package manifests, lockfiles, tests, or Core files were modified; the SDK/Registry packages were not created; no dependencies added.
- **No tests/CI claimed:** the specified boundary/precedence/snapshot tests in Specification §15 are requirements for future implementation, not executed evidence. `pnpm format:check` was actually run (results above); after formatting the two edited documents, it still reports the two pre-existing report files (`M3-DOCUMENTATION-CONSISTENCY-AUDIT.md`, `M3-DOCUMENTATION-CORRECTION-REPORT.md`) from earlier passes, which were deliberately not reformatted here to preserve prior records. Formatting those report files is harmless but outside this pass's edit set.
- **Nothing committed or pushed** (see final chat report for Git status).
