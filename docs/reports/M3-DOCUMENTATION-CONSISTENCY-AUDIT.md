# Proofrail M3 — Documentation Consistency Audit

**Audit type:** Read-only documentation consistency audit  
**Date:** 2026-12-10  
**Audited drafts:**

- `docs/adr/ADR-012-plugin-sdk-manifest-and-registry.md`
- `docs/specifications/Proofrail_Plugin_Contract_Specification_v1.0.md`

**Overall readiness:** **READY AFTER DOCUMENTATION CORRECTIONS**

No M3 functionality was implemented as part of this audit. No ADR, specification, source file, test, or package file was edited. This report is the only file created by the audit. CI was not run or claimed.

---

## 1. Audit Scope

The audit compares the actual ADR-012 and Plugin Contract Specification files in the repository against:

- Accepted architecture decisions ADR-001 through ADR-011.
- PRD v0.2 product and security intent.
- SRS v0.1 plugin, contract, trust, and testing requirements.
- Implementation Plan v0.1 milestone M3 scope and exit criteria.
- Existing M1/M2 repository conventions and code facts that the new documents reference, in particular the Core version source and the current check catalog.

Audit areas A–G from the commission were checked: package architecture, trust and approval, versioning and compatibility, manifest and registry contracts, filesystem/integrity security, execution-contract ownership, and M3 milestone boundaries.

Repository state at audit start:

- Branch: `main`, tracking `origin/main`, HEAD `a4235e8 feat(core): implement project inspection and configuration`.
- Tracked working tree clean.
- Untracked files present before the audit: `docs/adr/ADR-012-plugin-sdk-manifest-and-registry.md` and `docs/specifications/`.

Both audited documents exist. The Plugin Contract Specification is a single file: `docs/specifications/Proofrail_Plugin_Contract_Specification_v1.0.md`.

---

## 2. Documents Inspected

| Document                                                              | Relevant parts inspected                                                                                                                 |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/PRD.md`                                                         | FR-003 plugin registry, FR-004 plugin contract, security requirements, agent-feedback rules                                              |
| `docs/SRS.md`                                                         | FR-005 to FR-008, §5.2 plugin interface, §8 security requirements, §9 test requirements, NFR-013                                         |
| `docs/blueprints/Proofrail_Implementation_Plan_v0.1.md`               | §4 accepted-constraint summary for ADR-004/ADR-008, §5 roadmap, M3 section, §9 traceability, §10 unresolved decisions, §11 artifact list |
| `docs/adr/README.md`                                                  | ADR index and cross-decision principles                                                                                                  |
| `docs/adr/ADR-001-monorepo.md`                                        | Repository/package boundaries                                                                                                            |
| `docs/adr/ADR-002-execution-strategy.md`                              | Local/isolated execution, reserved for M4                                                                                                |
| `docs/adr/ADR-003-plugin-execution.md`                                | Separate processes, Core ownership of gate and execution status                                                                          |
| `docs/adr/ADR-004-plugin-trust.md`                                    | Official baseline, explicit third-party approval, version pinning                                                                        |
| `docs/adr/ADR-005-data-storage.md`                                    | Local-file CLI MVP storage                                                                                                               |
| `docs/adr/ADR-006-configuration-and-discovery.md`                     | YAML configuration, detected/recommended/configured/required/executed distinctions                                                       |
| `docs/adr/ADR-007-verification-profiles.md`                           | Profiles and required-check semantics                                                                                                    |
| `docs/adr/ADR-008-plugin-contracts.md`                                | Versioned TypeScript SDK, Zod runtime validation, gate ownership                                                                         |
| `docs/adr/ADR-009-evidence-integrity.md`                              | SHA-256 evidence integrity and its limits                                                                                                |
| `docs/adr/ADR-010-integrations.md`                                    | CLI/API foundation, agents cannot override recorded results                                                                              |
| `docs/adr/ADR-011-tooling-baseline.md`                                | pnpm, Node >= 26, Linux/Windows CI matrix                                                                                                |
| `docs/adr/ADR-012-plugin-sdk-manifest-and-registry.md`                | Entire file, §1–§7                                                                                                                       |
| `docs/specifications/Proofrail_Plugin_Contract_Specification_v1.0.md` | Entire file, §1–§17                                                                                                                      |
| `docs/milestones/M2-project-inspection-and-configuration.md`          | Existing config/catalog conventions referenced by the new documents                                                                      |
| `packages/core/package.json`                                          | Canonical Core version source named by ADR-012/Specification                                                                             |
| `packages/core/src/version.ts`, `packages/core/src/version.test.ts`   | Existing manually maintained Core version constant                                                                                       |
| `packages/core/src/config/schema.ts`                                  | Current check catalog (`lint`, `typecheck`, `unit-tests`, `build`, `format-check`)                                                       |

The PRD roadmap in §19 uses an older milestone numbering (its "M3" is advanced testing). The Implementation Plan is the governing milestone sequence per its §2 source-authority order, and both audited documents follow the Implementation Plan's M3. The stale PRD roadmap is a pre-existing document issue, not a defect introduced by ADR-012 or the Specification.

---

## 3. Overall Assessment

The two new documents are substantially consistent with each other and with the accepted architecture. The load-bearing decisions are aligned and unambiguous in most places:

- Two packages, SDK leaf, Registry → SDK only, Core untouched in M3 (ADR-012 §2.3; Specification §3).
- No execution, loading, or spawning during discovery/resolution (ADR-012 §2.11; Specification §2, §14, §16).
- User/organization approval authority, project configuration cannot self-approve, approval bound to exact ID + version + manifest digest (ADR-012 §2.7; Specification §6).
- Four distinct version dimensions and correct standard caret semantics including zero-major behavior (ADR-012 §2.6; Specification §4).
- YAML `proofrail.plugin.yaml`, duplicate-key and unknown-field rejection, 64 KiB limit, bounded aliases (ADR-012 §2.4/§2.10; Specification §5/§8.6).
- Deterministic, depth-1, symlink-safe discovery from explicitly configured roots (ADR-012 §2.10; Specification §8/§9).
- Manifest digest revalidation at exact resolution (ADR-012 §2.8; Specification §10.2).
- Plugin-reported vs supervisor-owned statuses separated; gate claims unrepresentable and rejected (ADR-012 §2.12; Specification §12.3/§12.8).
- M3 exclusions match the Implementation Plan (ADR-012 §5; Specification §16).

However, the audit found **no Critical findings, two High findings, seven Medium findings, and three Low findings**, plus intentional future limitations recorded as Informational. The High findings concern (1) the undefined mapping from official origin to approval/lifecycle, which sits in tension with ADR-004 and the Implementation Plan's "first-party trust defaults," and (2) the Core-version single-source mandate versus the manually duplicated constant that already exists in `packages/core/src/version.ts`. Both are documentation corrections, not redesigns. Once they and the Medium items are corrected, the documents are ready to implement against.

---

## 4. Findings and Severity

Severity scale used: **Critical** = unsafe or impossible to implement as specified; **High** = contradicts an accepted decision or current repository fact, or permits opposite implementations of a security-relevant behavior; **Medium** = material ambiguity that implementers/tests must guess at; **Low** = editorial or narrow ambiguity; **Informational** = intentional future limitation, not a defect.

### F-01 — High — Official-origin → approval → lifecycle mapping is undefined and tensions ADR-004

- **Affected:** ADR-012 §2.7 ("Plugin approval and trust authority"), §2.9; Specification §6.1–§6.4, §7.2, §10.2 step 5, §17 criterion 5. Cross-reference: ADR-004 Decision; Implementation Plan M3 scope ("Implement first-party plugin trust defaults and explicit approval for third-party plugins").
- **Exact problem:** Both documents correctly separate _origin_ (derived from host-designated bundled roots) from _approval_ (derived from user/organization policy), and the Specification adds: "Official origin does not automatically mean every version is approved" (§6.4) and "Compare the result with the approval policy digest **when approval is required**" (§10.2). Neither document states when approval _is_ required for an official/bundled plugin, who generates its approval record, or what lifecycle state an official-but-unapproved plugin receives. ADR-004 and the Implementation Plan instead describe first-party plugins as a supported-by-default baseline with "trust defaults," language the new documents neither adopt nor explicitly supersede.
- **Why it matters:** Two faithful implementations can diverge on a security-relevant behavior: one auto-approves official roots (contradicting Specification §6.4's wording), the other requires a user/org approval record for every bundled plugin (contradicting ADR-004's baseline and creating an approval-persistence problem for plugins Proofrail itself ships). The `resolveExact` digest-comparison step cannot be implemented deterministically until "when approval is required" is defined.
- **Recommended correction:** Add an explicit truth table: origin × approval-policy membership → `approval.state` → lifecycle state, for both official and third-party candidates. State who mints approval records for bundled official plugins (e.g., the Proofrail release/composition authority generates exact-pin + digest records for bundled roots as the "first-party trust default"), or state plainly that ADR-012 intentionally narrows ADR-004's baseline and user/org approval records are required for official plugins too. Apply the same wording in ADR-012 §2.7 and Specification §6.4/§10.2.

### F-02 — High — Core-version single-source mandate contradicts existing repository code; acquisition mechanism unspecified

- **Affected:** ADR-012 §2.6 ("The Core package metadata is the canonical source… Proofrail must not maintain a manually duplicated Core version constant"), ADR-012 §6 criterion 7; Specification §4.1, §17 criterion 6. Repository facts: `packages/core/package.json:3` (`"version": "0.0.0"`) and `packages/core/src/version.ts:1` (`PROOFRAIL_VERSION = "0.0.0"`), with `version.test.ts` asserting only a format regex.
- **Exact problem:** The documents prohibit a manually duplicated Core version constant in the present tense, but one already exists and is exported from `@proofrail/core` (`src/index.ts`). The documents also assign version acquisition to "the application composition root," while Specification §3.3 places that root outside M3 and no M3 component is named as the reader of `packages/core/package.json`. Specification §4.1 further requires tests to ensure "the runtime compatibility version agrees with the canonical package metadata" without saying which test or component owns that agreement. Separately, the Specification's examples use Core `0.2.0` / `^0.2.0` (§4 table, §5.2), which is incompatible with the current canonical `0.0.0`.
- **Why it matters:** An implementer following the Specification literally must either silently keep using the prohibited constant, add a Core dependency or filesystem coupling the architecture forbids, or invent an unowned test. The example range also risks becoming a copied fixture that fails against the real canonical version.
- **Recommended correction:** (a) State the disposition of `PROOFRAIL_VERSION` explicitly — e.g., it is legacy/non-canonical, must not be used for compatibility decisions, and its removal or derivation from package metadata is a named M3 task (or a tracked follow-up that ADR-012 acknowledges as an exception being retired). (b) Name the M3 owner of canonical-version acquisition for tests (e.g., the registry's integration/architecture test reads `packages/core/package.json` from the repository root and injects it; shipped composition wiring arrives with the CLI in M7). (c) Mark the `0.2.0` examples as hypothetical or align them with the current canonical version.

### F-03 — Medium — ADR index omits ADR-012; related-ADR lists are inconsistent

- **Affected:** `docs/adr/README.md` Index (lines 13–28) and closing sentence ("All ten decisions were made on 2026-12-10. ADR-011 was added during M1."); ADR-012 header "Related ADRs" (ADR-003, ADR-004, ADR-008, ADR-009) vs ADR-012 §7 (also lists ADR-002); Specification header (ADR-002, ADR-003, ADR-004, ADR-008, ADR-009).
- **Exact problem:** ADR-012 declares itself **Accepted** but has no index row, so the index an implementer reads first does not show it. The three related-document lists also differ from each other, and none lists ADR-001 (package boundaries) or ADR-005 (in-memory storage rationale), both of which ADR-012 relies on.
- **Why it matters:** The ADR README states that maintaining the index provides traceability and prevents settled decisions from being relitigated. An unindexed "Accepted" ADR undermines that mechanism and invites reviewers to miss ADR-012 entirely.
- **Recommended correction:** Add the ADR-012 row (title, Accepted, one-line decision), update the closing sentence, and harmonize the related-ADR lists across ADR-012's header, ADR-012 §7, and the Specification header.

### F-04 — Medium — AI-agent approval exclusion is implicit; approval records carry no authority provenance

- **Affected:** ADR-012 §2.7, §2.9, §3.3; Specification §6.2–§6.3. Cross-references: ADR-010 (agents cannot override recorded results), ADR `README.md` cross-decision principle 1/5, SRS NFR-013 (policy/approval changes attributable to an actor or system identity), PRD §7.7 item 8 (agent must not mark a test/plugin trusted).
- **Exact problem:** The documents state that approval belongs to a user/organization policy authority and that project configuration cannot self-approve. Neither document mentions AI agents or automated clients as non-authorities. The conceptual approval record (Specification §6.3) contains only `pluginId`, `pluginVersion`, `manifestDigest`, `approvalState` — no authority identity, source, or actor field — and the injected policy snapshot's type/shape is never defined (see also F-08).
- **Why it matters:** In the future CLI/API composition, an agent-driven client will be able to _supply_ a policy snapshot through the same injection point a user uses. As written, the Registry cannot distinguish a user-approved snapshot from an agent-assembled one of identical shape, and approvals are not attributable per NFR-013's direction.
- **Recommended correction:** Add one normative sentence to both documents: AI agents, project content, and plugin metadata are never approval authorities; only an authenticated user/organization authority action creates approval records. Extend the approval-record/policy-snapshot shape with an authority/source field (or require the composition root to attest snapshot provenance outside the record), and note that persistent storage of that record remains outside M3.

### F-05 — Medium — Lifecycle derivation, transitions, and re-registration after integrity failure are underspecified

- **Affected:** Specification §7.1–§7.3, §10.3, §11; ADR-012 §2.9 (storage/lifecycle), §2.7 (approval cannot override "disabled state").
- **Exact problem:** The Specification lists five lifecycle states (§7.2) but defines no derivation table or transitions: nothing states which combinations of validity/compatibility/approval/integrity yield `available` vs `awaiting-approval` vs `incompatible`; no operation or policy field ever sets `disabled`; and §7.3 step 10 ("Register only a valid candidate") plus "Invalid candidates must produce structured diagnostics rather than partially registered entries" leave unclear whether `rejected`/`incompatible` records are retained in the map and returned by `list` (§11 says `list` returns "registered plugin descriptors, optionally filtered by lifecycle state"). ADR-012 §2.9 uses "lifecycle" in its heading but never enumerates states. Finally, §10.3 says a digest-mismatched plugin needs "a new registration," yet §7.3 step 9 rejects any re-registration of the same `(id, version)` as a duplicate within the same registry instance — so the changed manifest can never replace its stale record without a process restart, which no document acknowledges.
- **Why it matters:** Lifecycle behavior is the Registry's core observable behavior and the subject of half the acceptance criteria. Without a derivation table, tests for `disabled`, `rejected`, and post-integrity-mismatch states will encode implementer guesses, and two implementations can disagree on whether a changed manifest is permanently stuck or replaceable.
- **Recommended correction:** Add a state-derivation table (valid? compatible? approved? integrity-ok? administratively disabled? → state), define retention semantics for rejected/incompatible records (retained with diagnostics vs returned only as registration outcomes), define the `disabled` input (administrative policy snapshot field) and re-evaluation on policy-snapshot updates, and resolve the re-registration question explicitly (e.g., integrity mismatch moves the record to `rejected` and permits an explicit replacement registration, or M3 requires a fresh registry instance — pick one and say so).

### F-06 — Medium — No normative current/supported contract version

- **Affected:** ADR-012 §2.6; Specification §4 (table), §5.2, §12.1, §12.7 ("The contract version is supported").
- **Exact problem:** The documents define four version dimensions and give `1.0.0` as the contract-version _example_, but never state normatively which contract version(s) the M3 SDK _is_ or supports. Specification §12.7 requires the host to verify "the contract version is supported" without defining the supported set or predicate, and the two uses of contract version — exact identity on wire envelopes (§12.1/§12.7) vs the manifest's compatibility _range_ (§5.3) — are never explicitly distinguished.
- **Why it matters:** The SDK must export some current-version constant and the Registry must evaluate ranges against something. Today that value can only be inferred from examples, and an implementer could plausibly accept any `1.x` envelope, which ADR-008's "reject unsupported contract versions rather than guessing" forbids.
- **Recommended correction:** State the M3 contract version normatively (e.g., "The SDK's current contract version is `1.0.0`; envelope `contractVersion` must equal a supported version exactly; manifest ranges are evaluated against the current contract version"), and clarify that Specification document version `1.0.0` (header) is not itself the contract version unless intentionally identical.

### F-07 — Medium — Manifest digest encoding is not canonicalized

- **Affected:** Specification §6.3 (example `"manifestDigest": "sha256:..."`, labeled conceptual), §10.1, §12.6 (`sha256` artifact field); ADR-012 §2.7/§2.8.
- **Exact problem:** No document defines the digest string format: bare lowercase hex vs `sha256:`-prefixed, case sensitivity, or length. The only concrete example is purposely ellipsized. Artifact references likewise carry an unformatted `sha256` whose required/optional status is unstated (listed without "optional" in §12.6, unlike `mediaType`).
- **Why it matters:** Approval records are produced by an external authority and compared by the Registry (§10.2 step 5). If producer and Registry disagree on encoding (`abc…` vs `sha256:abc…`), every legitimate approval mismatches — fail-closed, but undebuggable and a guaranteed integration defect.
- **Recommended correction:** Define one canonical encoding (e.g., lowercase hex with or without prefix — pick one), state comparison rules (exact string match after normalization, if any), and mark artifact `sha256` required or optional explicitly.

### F-08 — Medium — Key behaviors are softened to "should/may/equivalent to," conflicting with the Specification's normative status

- **Affected:** Specification §1 ("This specification is normative"), §5.8 ("may verify that the resolved entrypoint exists"), §7.1 ("descriptor **should** expose"), §11 ("operations **equivalent to**"), §13 ("diagnostic categories **should** distinguish"), §15.3 (sentinel fixture "**should** contain…"); §7.3 registration steps; §11 operation inputs.
- **Exact problem:** Several acceptance-critical behaviors are permissive where ADR-012 §6 states them as pass/fail criteria (descriptor contents, diagnostic categories, the sentinel proof). Relatedly, operation _inputs_ are undefined: `registerCandidate` (§11) takes "one candidate plugin," but §7.3 requires filesystem path resolution, digest calculation, and origin determination — none of which are derivable from a bare parsed value without a defined source input (root kind, plugin root, manifest path/bytes). `discoverFromRoots` likewise has no typed-root input despite §8.1 requiring official/third-party roots to be "supplied separately," and no operation defines its result/diagnostic return shape or how policy-snapshot updates (§11) reclassify existing records.
- **Why it matters:** "Equivalent to" without input/output/state semantics lets implementations pass a textual review while differing on exactly the behaviors the acceptance criteria test (duplicate handling, origin classification, resolution outcomes).
- **Recommended correction:** Promote intended requirements to "must" (descriptor fields, diagnostic categories, sentinel test, entrypoint existence decision — see F-09), and define minimal abstract contracts for the six operations: candidate/source input (including origin-bearing root reference and manifest bytes/path), policy snapshot shape (approval records per F-04/F-07, disabled set per F-05), and result types distinguishing success, per-candidate rejection diagnostics, and resolution failure.

### F-09 — Medium — Validation bounds and several grammar rules are missing or ambiguous

- **Affected:** Specification §5.3–§5.9, §5.7, §9.1, §12.4–§12.7; cross-reference ADR-008 Security ("Bound output sizes and validate paths and identifiers").
- **Exact problems (grouped):**
  1. No length bounds for `name`, `description`, `publisher.name`, finding `id`/`message`/ruleId, diagnostic text, or summary; no caps on findings/diagnostics/artifacts array sizes in execution responses. (The manifest-wide 64 KiB cap bounds manifest strings only; §8.6 also never says whether 64 KiB counts bytes or characters.)
  2. Uniqueness is required only for `providesChecks`; duplicate `permissions` or `supportedOperatingSystems` entries are unaddressed.
  3. "Kebab-case" for check IDs (§5.5) is not a precise grammar (leading digit? trailing hyphen? doubled hyphens? underscores?).
  4. §5.7: if `supportedOperatingSystems` is omitted the manifest "does not explicitly restrict" the plugin, yet "the Registry must still evaluate the current host platform" — on an unlisted host OS (e.g., `macos`, which is in the enum but outside ADR-011's CI matrix) the outcome is undefined.
  5. §9.1 rejects "empty path segments **where disallowed by normalization**" (circular), and never explicitly rejects backslash separators, leaving `dist\index.js` to platform interpretation.
  6. Finding `location.path` (§12.4) must be project-relative and non-escaping, but the SDK validator has no project root; which layer performs containment, and against what, is unstated. Cross-reference integrity (finding `evidenceRef` → artifact `id`; uniqueness of finding/artifact IDs within a response) is likewise unstated.
  7. §5.8 makes entrypoint existence checks optional ("may verify"), and §15.2's test list contains no missing-entrypoint case, so a plugin whose entrypoint file does not exist can apparently reach `available`.
- **Why it matters:** These are precisely the negative-test surfaces ADR-012 §6 criteria 6/12/17 and Specification §15 promise. Bounds that are missing in the specification become implementation accidents, and response-size bounds are an ADR-008 security requirement deferred to no milestone explicitly.
- **Recommended correction:** Add a single bounds/grammar table (string lengths, array caps, ID/check-ID regexes, uniqueness per array, byte-counted size limits, explicit backslash rejection), define omitted-OS semantics in one sentence, assign finding-location containment to a named layer (SDK syntactic check vs host semantic check against the request's `projectPath`), require unique finding/artifact IDs with resolvable `evidenceRef`s if that is the intent, and decide entrypoint existence as a hard M3 validation (`stat` only, no read) or explicitly defer it with a note that `available` does not imply launchability.

### F-10 — Low — Determinism is required but the sort key, cross-root order, and fan-out limit value are left open

- **Affected:** ADR-012 §2.10; Specification §8.3, §8.4, §15.2.
- **Exact problem:** "Sorted deterministic order" never defines the sort key (directory name? full path?), comparator (locale-sensitive collation would differ across environments), or the order roots themselves are processed — yet duplicate first-wins outcomes (§7.3) depend on cross-root order when the same `(id, version)` exists under both an official and a third-party root. The fan-out requirement is genuinely bounded ("finite maximum… configurable… or a documented implementation constant," §8.4), so the _value_ is intentionally implementation-defined; but no default or minimum testable expectation is given.
- **Why it matters:** Same-filesystem determinism will hold for any fixed implementation, but cross-platform/CI reproducibility of duplicate outcomes (a stated goal, §8.3) is not guaranteed by the current wording.
- **Recommended correction:** Specify processing order as: roots in caller-supplied array order; within a root, candidate directory names sorted by codepoint/byte order (not locale collation), path separators normalized for comparison. Either fix a default fan-out limit in the Specification or state that the limit is a required Registry option with no default, so tests assert the configured bound plus the limit-exceeded diagnostic.

### F-11 — Low — Example check IDs drift from the current Core check catalog without a mapping note

- **Affected:** Specification §5.2 (`component-tests`), §5.5 (`integration-tests`, `type-check`, `security-scan`); repository fact: `packages/core/src/config/schema.ts:11-18` catalog is `lint`, `typecheck`, `unit-tests`, `build`, `format-check`.
- **Exact problem:** The Registry is intentionally generic over check-ID strings (correctly — the SDK must not depend on Core's catalog), but the Specification never says so, and its examples introduce IDs that are not in the current catalog — including `type-check`, which differs from the existing `typecheck` ID for the same concept. M2 deliberately deferred catalog extension to a future schema version.
- **Why it matters:** Implementers or fixture authors may either hardcode the example IDs as an allowed set or treat `type-check` as the canonical spelling, creating a silent mismatch when plugins are later mapped to `proofrail.yaml` checks.
- **Recommended correction:** Label §5.5 examples as syntax-only illustrations (not the current catalog), replace `type-check` with the existing `typecheck` spelling or add a note that catalog membership is validated by the future composition layer/config schema v2, not by the Registry in M3.

### F-12 — Low — Minor cross-document field/list mismatches

- **Affected:** ADR-012 §2.4 vs Specification §5.3; ADR-012 "Related ADRs" header vs §7.
- **Exact problem:** ADR-012 §2.4's "must define" list omits `description` (optional in Specification §5.3) without saying the list is non-exhaustive, and compresses `publisher` without noting `publisher.name` is mandatory while `publisher.url` is optional. The related-ADR lists differ (see F-03).
- **Why it matters:** Low — the Specification's field table is clear enough to implement from — but ADR-012 is the decision record reviewers will consult, and its list reads as exhaustive.
- **Recommended correction:** Add `description` (optional) to ADR-012 §2.4 or add "including" to make the list explicitly non-exhaustive with the Specification's §5.3 table controlling; harmonize related-ADR lists per F-03.

### F-13 — Informational — Intentional future limitations (not defects)

The following are explicitly deferred by the documents and are **not** findings: execution transport framing, worker lifecycle, cancellation signaling, and executable loading (Specification §12.2, §16); plugin-specific configuration evaluation workflows (§5.9 — with the minor wording tension that §12.1 says configuration "must be validated by the appropriate host/plugin configuration contract," which should be read as a future obligation, not an M3 deliverable); persistent approval-storage format (§6.3); whole-package integrity/signatures (§10.4, ADR-012 §2.8); elimination of filesystem races (§9.4); production composition-root wiring and discovery-root UX defaults (M7). These belong in §7 below as outstanding decisions.

One allocation worth a clarifying sentence (folded into F-08's correction): ADR-008 §Decision says "Core must validate plugin manifests…," while ADR-012 assigns manifest validation to the Registry and response validation to Core (§2.12). ADR-012 does not claim to supersede ADR-008, so a one-line note that Registry manifest validation is performed on Core's behalf before any execution use would remove the apparent conflict.

---

## 5. Cross-Document Consistency Matrix

| Area                                 | ADR-012                                                                                                                                                                           | Specification                                                                                                                                    | ADR-001–011 / SRS / Plan                                                                                                                         | Verdict                                                                                                                                                                                                                                                    |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Package architecture**          | §2.1–§2.3: two packages, SDK leaf (no Core/Registry/fs/process deps), Registry→SDK, Core gains no M3 dependency, future plugins depend on SDK only                                | §3.1–§3.3 identical; Registry deps SDK + YAML + Zod + Node fs/path/crypto                                                                        | ADR-001 (monorepo, need-only creation); ADR-008 (SDK contract)                                                                                   | **Consistent.** Minor: ADR-008 says Core validates manifests; Registry performs it in M3 — clarify delegation (F-08).                                                                                                                                      |
| **B. Trust & approval**              | §2.7/§3.3: user/org authority, project config cannot authorize, ID+version+digest binding, origin ≠ approval, approval never overrides incompatibility/invalid/disabled/integrity | §6.1–§6.4 same; digest required even when version matches                                                                                        | ADR-004 (official baseline, explicit third-party approval, pinning); Plan M3 ("first-party trust defaults"); ADR-010/SRS (agents can't override) | **Partial.** Core rules consistent; official-plugin approval default undefined vs ADR-004/Plan (F-01); agents unmentioned, no provenance (F-04).                                                                                                           |
| **C. Versioning**                    | §2.6: four dimensions, Core = `packages/core/package.json`, no duplicate constant, injected by composition root, strict plugin versions, exact+caret ranges                       | §4 same; caret semantics incl. `^0.2.3`, `^0.0.3` correct; strict version accept/reject tables                                                   | ADR-008 (explicit versions, reject unsupported); existing code contradicts single-source today                                                   | **Partial.** Semantics consistent and correct; existing `version.ts` duplicate + unspecified acquisition + example `0.2.0` vs actual `0.0.0` (F-02); current contract version value unstated (F-06).                                                       |
| **D. Manifest & Registry contracts** | §2.4: YAML filename, `manifestVersion: 1`, key fields, unknown/duplicate rejection, 64 KiB/100 aliases; §2.9: in-memory `id@version` map, duplicates rejected, no latest          | §5 field table, ID/permission/OS/entrypoint/config rules; §7 keyed map, descriptor, 5 lifecycle states, 10-step registration; §11 six operations | SRS FR-005–FR-008; Plan M3 exit ("valid approved discoverable; invalid/unapproved rejected")                                                     | **Partial.** Fields/format/duplicates/exact resolution consistent. Lifecycle derivation/transitions, rejected retention, operation inputs undefined (F-05, F-08); example check IDs drift from catalog (F-11); `description` omitted from ADR list (F-12). |
| **E. Filesystem & integrity**        | §2.10: explicit roots, depth-1, sorted, bounded, canonical containment, symlink-escape rejection, Win/Linux parity; §2.8 digest revalidation at resolution                        | §8–§10 same, plus per-root fan-out diagnostic, race acknowledgment (§9.4), integrity limitations (§10.4)                                         | ADR-009 (hashes detect modification, don't prove authorship); ADR-005 (no DB in MVP)                                                             | **Consistent in intent.** Digest revalidation present in both. Gaps: sort key/root order/fan-out value (F-10), entrypoint-existence optionality (F-09), encoding format (F-07).                                                                            |
| **F. Execution contract**            | §2.12: plugin reports 4 statuses, supervisor owns `timeout`/`cancelled`, no gate fields, Core owns validation/aggregation/gate                                                    | §12 schemas conceptually identical; §12.8 prohibited fields rejected; §12.2 transport/cancellation explicitly not defined                        | ADR-003 (Core owns gate/status); ADR-008 (runtime validation, bound outputs); SRS FR-007                                                         | **Consistent.** No M4 behavior accidentally specified. Gaps: response bounds/cross-references (F-09); supported-envelope predicate (F-06). Deferred transport is intentional (F-13).                                                                       |
| **G. Milestone scope**               | §5 inclusions/exclusions match Plan M3; §2.11 no-execution guarantee                                                                                                              | §2, §16 exclusions identical in substance (no execution, subprocess, Docker, DB, installation, plugin implementations, CLI management)           | Plan M3 scope/exit; ADR-002/003 reserved to M4                                                                                                   | **Consistent.** No scope creep found. CI criteria are completion gates, not functionality, and are not claimed as passed by this audit.                                                                                                                    |

---

## 6. M3 Scope Verification

Checked against ADR-012 §5 and Specification §16, both documents exclude every item the audit was asked to verify:

| Must NOT be introduced in M3                                        | Present? | Evidence                                                                    |
| ------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------- |
| Plugin execution                                                    | No       | ADR-012 §2.11, §5; Specification §2, §12.2, §16                             |
| Subprocess management                                               | No       | ADR-012 §2.11 (no spawn/load), §2.12 (supervisor future); Specification §16 |
| Docker execution                                                    | No       | ADR-012 §5; Specification §16                                               |
| Persistent registry database                                        | No       | ADR-012 §2.9 (in-memory only), §3.4; Specification §7, §16                  |
| Plugin installation workflows                                       | No       | ADR-012 §5; Specification §16                                               |
| Actual verification plugin implementations                          | No       | ADR-012 §5; Specification §5.2 disclaimer, §16                              |
| CLI plugin management                                               | No       | ADR-012 §5; Specification §16                                               |
| M4+ responsibilities (transport, timeouts, gate, evidence, reports) | No       | ADR-012 §2.11/§2.12; Specification §12.2, §16                               |

The execution-contract section (Specification §12) defines data schemas and explicitly declines transport, worker lifecycle, cancellation signaling, and loading — schema definition is M3 scope per the Implementation Plan; the excluded items are M4 scope. No M4 behavior is accidentally implemented _by the documents_.

---

## 7. Outstanding Decisions (intentional deferrals, not defects)

1. **Process transport and host adapter** (framing/serialization, cancellation bridge, executable loading): deferred to M4, likely via spike + ADR (Specification §12.2/§16; Implementation Plan §10 item 5).
2. **Persistent approval storage format and authority mechanics:** record shape is conceptual in M3 (Specification §6.3); storage/UX belongs to the external policy authority and later CLI/config work. Must be decided before any user-facing approval flow, and its type shape before F-04/F-07 corrections can be finalized.
3. **Discovery-root UX and defaults** (bundled/user/project locations, how roots are configured): M7 CLI composition concern; M3 API takes roots explicitly (Specification §8.1).
4. **Check-catalog mapping:** how `providesChecks` relates to `proofrail.yaml` check IDs and profiles, and catalog extension beyond M2's five IDs: config schema v2 / M5–M7 concern (see F-11 for the documentation fix needed meanwhile).
5. **Whole-package integrity, signatures, publisher verification:** ADR-004 future enterprise track; manifest digest only in M3 (Specification §10.4).
6. **Filesystem-race elimination and execution-time integrity:** future supervisor responsibility (Specification §9.4).
7. **Plugin configuration evaluation workflow:** to be defined before execution is introduced (Specification §5.9).
8. **Fan-out limit value and sort implementation details:** implementation-defined within the bounds the documents set — F-10 recommends tightening the _rules_ (order, comparator), after which the value may remain an implementation constant.

---

## 8. Recommended Corrections

**Before implementation begins (blockers):**

1. **F-01:** Define the origin × approval → lifecycle truth table, including who mints approval records for bundled official plugins; reconcile explicitly with ADR-004 / Plan "first-party trust defaults" (adopt or supersede, in words).
2. **F-02:** State the disposition of the existing `PROOFRAIL_VERSION` duplicate and name the M3 owner/test that ties the injected compatibility version to `packages/core/package.json`; fix or label the `0.2.0` examples.
3. **F-03:** Add ADR-012 to `docs/adr/README.md` index; harmonize all related-ADR lists.

**Before or during early implementation (should fix in the same documentation pass):**

4. **F-04:** Add the explicit "agents/project content are not approval authorities" rule and authority provenance to the approval record/policy snapshot shape.
5. **F-05:** Add the lifecycle derivation table, `disabled` input definition, rejected/incompatible retention semantics, and the re-registration-after-integrity-failure rule.
6. **F-06:** State the normative M3 contract version and supported-envelope predicate; distinguish envelope-exact vs manifest-range uses.
7. **F-07:** Define the canonical digest encoding and artifact `sha256` required/optional status.
8. **F-08:** Promote acceptance-critical "should/may" to "must" where intended; define minimal input/output/result contracts for the six Registry operations, including typed origin-bearing roots and policy snapshots; add the ADR-008 delegation sentence.
9. **F-09:** Add the bounds/grammar table (lengths, caps, uniqueness, check-ID regex, backslash rejection, byte-counted limits), omitted-OS semantics, finding-location containment ownership, ID cross-reference rules, and the entrypoint-existence decision.

**Editorial (batch with the above):**

10. **F-10:** Specify sort key/comparator and cross-root processing order; fix or parameterize the fan-out limit expectation.
11. **F-11:** Label example check IDs as syntax-only or align spellings with the current catalog; note catalog membership is not a Registry/M3 check.
12. **F-12:** Reconcile ADR-012 §2.4's field list with Specification §5.3 (add `description` or mark the list non-exhaustive).

No correction above requires changing the architecture's direction — package split, trust model, versioning model, manifest format, registry semantics, and execution-contract ownership all survive as written. The corrections make the already-chosen behaviors unambiguous enough to implement and test against.

---

## 9. Final Readiness Assessment

**READY AFTER DOCUMENTATION CORRECTIONS.**

ADR-012 and the Plugin Contract Specification are mutually consistent on the architectural decisions that matter most — separate leaf SDK and Registry→SDK dependency, no Core dependency in M3, user/organization approval authority with project-configuration self-approval excluded, exact-version-plus-digest approval binding, distinct manifest/contract/plugin/Core versions with correct caret semantics, deterministic bounded discovery with digest revalidation, strict plugin/supervisor status separation with no plugin gate authority, and a clean M3 boundary with no execution, subprocess, Docker, database, installation, plugin-implementation, or CLI scope. Those decisions faithfully implement ADR-001–ADR-011, SRS FR-005–FR-008, and the Implementation Plan's M3.

Implementation should not start until the two High corrections are made: the official-plugin approval mapping (F-01) and the Core-version single-source reconciliation with the existing `version.ts` duplicate and its unspecified acquisition mechanism (F-02), together with the ADR index update (F-03). The seven Medium corrections (F-04–F-09) should land in the same pass because each one otherwise forces implementers to guess at testable behavior; the three Low items (F-10–F-12) can be batched editorially. The deferrals catalogued in §7 are intentional and require no action now.

Once F-01–F-03 (and preferably F-04–F-09) are corrected in the documents, Proofrail M3 is ready for SDK implementation. This audit makes no claim about CI status and did not execute any code.
