# Proofrail M1 Git and Architecture Review Report

## 1. Executive Summary

- **Review date:** 2026-12-10
- **Commit reviewed:** `5c972d07fa65e0c3162b9969d489bfcfcbfcbd6e`
  (`5c972d0 chore: establish Proofrail repository foundation`), branch `main`
- **Overall assessment:** The M1 foundation is present, internally consistent,
  and scoped correctly. Local read-only checks pass. Two items cannot be
  verified from repository evidence alone: (1) whether the earlier Prettier
  reformat of pre-existing documents was formatting-only, because the single
  root commit was created after the reformat and no pre-reformat original is
  in the repository; and (2) whether GitHub Actions actually ran and passed
  for this commit, because no authenticated GitHub access was available in
  this review environment. Several minor warnings are recorded below.
- **Final recommendation:** **ACCEPT WITH CONDITIONS** (Section 10).

This was a read-only review. No source, configuration, documentation, tests,
or Git history were modified; no dependencies were installed or updated; no
commits were created. The only file created is this report. Running local
checks did not change the tracked working tree (`git status` clean afterward).

## 2. Git Integrity

| Check                       | Result  | Evidence                                                                                                                                                                             | Notes                                                                                                                                                                                     |
| --------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Current branch              | PASS    | `git branch -vv` → `* main 5c972d0 [origin/main] chore: establish Proofrail repository foundation`                                                                                   |                                                                                                                                                                                           |
| Current commit              | PASS    | `git rev-parse HEAD` → `5c972d07fa65e0c3162b9969d489bfcfcbfcbd6e`                                                                                                                    | Matches the known commit supplied for verification                                                                                                                                        |
| Commit message              | PASS    | `git log -1 --format=fuller` → `chore: establish Proofrail repository foundation`                                                                                                    | Author/committer `ren-code-cloud`, 2026-12-10 11:38:09 +0800                                                                                                                              |
| Remote synchronization      | PASS    | `git status` → “up to date with 'origin/main'”; `git rev-list --left-right --count origin/main...HEAD` → `0  0`; remote `origin` = `https://github.com/ren-code-cloud/proofrail.git` | Based on the local remote-tracking ref; no fetch was performed in this read-only review, so later remote movement cannot be excluded                                                      |
| Working tree clean          | PASS    | `git status` → “nothing to commit, working tree clean” (exit 0), before and after local checks                                                                                       | This report itself becomes an untracked file once created                                                                                                                                 |
| Latest commit contents      | PASS    | `git show --stat HEAD` → 38 files, 5,513 insertions, 0 deletions (root commit)                                                                                                       | Contains the M1 foundation plus the pre-existing documents, first committed together                                                                                                      |
| Tracked vs untracked files  | PASS    | `git ls-files` lists exactly the 38 intended files; `packages/core/dist` exists locally but is gitignored (`git check-ignore` confirms) and untracked                                | No `node_modules`, `dist`, or lockfile-external artifacts tracked                                                                                                                         |
| Unexpected generated files  | PASS    | Tracked set contains no generated output; local `dist/` and `node_modules/` are ignored                                                                                              | `dist/` currently also contains compiled test files (Section 4)                                                                                                                           |
| Whitespace errors           | WARNING | `git show --check HEAD` exits 2, reporting trailing whitespace in `docs/SRS.md`, ADR headers, and the Implementation Plan                                                            | These are Markdown hard line-breaks (two trailing spaces) present in the pre-existing documents' style; `.editorconfig` sets `trim_trailing_whitespace = false` for `*.md`. Cosmetic only |
| Secrets committed           | PASS    | `git grep` over tracked files for token/key/credential patterns → no matches (exit 1 = no matches); no `.env`/`.pem`/`.key` files tracked (`git ls-files`)                           | Pattern-based scan only; not a full secret-scanning tool (Section 7)                                                                                                                      |
| Unrelated changes in commit | WARNING | `git show --stat` shows only M1 foundation files and absorbed pre-existing docs                                                                                                      | Because this is a root commit, Git history cannot separate “pre-existing documents” from “M1 changes” — see Section 3                                                                     |

## 3. Documentation Integrity

### Documents inspected

`docs/PRD.md` (v0.2), `docs/SRS.md` (v0.1), Implementation Plan v0.1,
ADR-001–ADR-011, `docs/adr/README.md`, `docs/milestones/M1-repository-foundation.md`,
`README.md`, `CONTRIBUTING.md`.

**Path discrepancy (informational, not a defect):** the review request
expected the Implementation Plan at
`docs/implementation/Proofrail_Implementation_Plan_v0.1.md`. The actual
repository path is `docs/blueprints/Proofrail_Implementation_Plan_v0.1.md`,
and `README.md` references the actual path correctly. No other expected
document was missing.

### Formatting-only changes

- The M1 milestone report (`docs/milestones/M1-repository-foundation.md:69`)
  discloses that the first `pnpm format --write .` reformatted `docs/PRD.md`,
  `docs/SRS.md`, the Implementation Plan, and `docs/adr/README.md`.
- `.prettierignore` now excludes `docs/PRD.md`, `docs/SRS.md`,
  `docs/blueprints/`, `docs/adr/ADR-00*.md`, `docs/adr/ADR-010-*.md`, and
  `docs/adr/README.md`, so CI/local formatting will not reformat them again.
  ADR-011 and milestone docs are not excluded and are Prettier-formatted.

### Content changes — what could and could not be determined

- **Observed in the committed content:** document titles/versions are intact
  (PRD v0.2, SRS v0.1 `PR-SRS-001`, Plan v0.1 `PR-IMP-001`); ADR-001–ADR-010
  each retain their title and `**Status:** Accepted` header; the ADR index
  lists ADR-001–ADR-011 with accurate one-line decisions; table/structured
  content in PRD/SRS remains present and readable; requirements, acceptance
  criteria, security requirements, and milestone boundaries are present in the
  expected sections.
- **All ten original accepted decisions remain represented** per the ADR
  files and index: monorepo (001), hybrid execution (002), separate-process
  plugins (003), plugin trust/approval (004), hybrid storage (005), YAML
  configuration/discovery (006), Standard default profile (007), versioned
  TypeScript SDK (008), SHA-256 evidence integrity (009), shared CLI/API
  integrations (010).
- **ADR-011 vs configuration:** consistent — pnpm pinned via
  `packageManager: pnpm@12.23.0`, Node `>=26` in `engines` and `.nvmrc` = 26,
  `private: true` with no LICENSE file, CI matrix `ubuntu-latest` +
  `windows-latest`, lockfile + `--frozen-lockfile` in CI.

### Missing comparison evidence

- **Byte- or semantic-identity with the pre-M1 originals is NOT VERIFIED.**
  The documents were reformatted before the repository's first (root) commit,
  so Git history contains no pre-reformat version to diff against, and no
  original source copies are present in the repository. The claim
  “formatting-only” therefore rests on the M1 report's disclosure and on the
  internal consistency observed above — it cannot be independently proven
  from repository evidence.

### Findings

1. **WARNING — Unverifiable document preservation.** A human with access to
   the original sources should confirm the four reformatted files against
   them, or explicitly accept the disclosure. This is the principal
   documentation condition for acceptance.
2. **WARNING — Stale statements in the M1 milestone report.** It states the
   repository had “nothing committed” and “no GitHub remote exists”
   (`M1-repository-foundation.md:31,52,75`). Both are superseded: commit
   `5c972d0` exists and `origin` is configured and synchronized. The report
   is a historical record of its execution session, but should be annotated
   or superseded so future readers do not treat those lines as current fact.
3. **WARNING — Internal tension in the M1 report.** Line 11 states “Existing
   documents preserved”, while lines 69–74 disclose the Prettier reformat.
   The disclosure is the accurate statement.

## 4. Architecture and Repository Boundaries

### Workspace structure

- Valid pnpm monorepo: root `package.json` (`private: true`, `type: module`),
  `pnpm-workspace.yaml` (`packages/*`), committed `pnpm-lock.yaml` (1,692 lines).
- `@proofrail/core` (`packages/core`) is the **only** workspace package.
  Root scripts delegate with `pnpm -r build` / `pnpm -r typecheck`.
  `tsconfig.json` is a solution file referencing only `packages/core`.

### Package boundaries

- Core source is minimal and real: `src/version.ts` exports
  `PROOFRAIL_VERSION = "0.0.0"`; `src/index.ts` re-exports it. No imports of
  any application, plugin, or future package exist.
- Boundary enforcement is executable, not comment-only:
  `architecture.test.ts` reads every non-test source file under
  `packages/core/src`, extracts import specifiers, and fails if any specifier
  is neither relative nor `node:`; a second test fails if core declares any
  runtime `dependencies`. Limitations: the regex-based scan would miss
  `require(...)` and dynamic `import(...)`; acceptable at M1 scale, worth
  knowing for M2+.

### TypeScript and tooling configuration

- `tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, `noImplicitOverride`,
  `noFallthroughCasesInSwitch`, `forceConsistentCasingInFileNames`,
  `isolatedModules`, `verbatimModuleSyntax`, `skipLibCheck: false`,
  NodeNext module/resolution, ES2023 target/lib — appropriately strict.
- Root tool configs (`tsconfig.node.json` for `eslint.config.mjs` /
  `vitest.config.ts`) are typechecked by the root `typecheck` script in
  addition to per-package `pnpm -r typecheck`.
- ESLint flat config uses `@eslint/js` + `typescript-eslint` recommended,
  ignores `dist`/`node_modules`/`coverage`. Prettier: width 100, trailing
  commas. Vitest: `packages/*/src/**/*.test.ts`, node environment.
- `packages/core/tsconfig.json` declares `types: ["node", "vitest/globals"]`
  although tests import from `vitest` explicitly — harmless inconsistency.

### Dependency review

- Root `devDependencies` only: `@eslint/js`, `@types/node`, `eslint`,
  `prettier`, `typescript` (pinned exact `5.9.3`), `typescript-eslint`,
  `vitest`. **No runtime dependencies anywhere** (core declares none), so no
  unnecessary runtime/tool coupling was introduced.
- `typescript` is pinned exactly while other devDependencies use `^`, because
  `typescript-eslint@8.75.0` peer-requires `<6.1.0`; `pnpm peers check`
  passes in this review. The reason is documented in the M1 milestone report
  but not in ADR-011 — a minor documentation gap.
- `packageManager: pnpm@12.23.0` and `engines` (`node >=26`, `pnpm >=12`) are
  consistent across `package.json`, `.nvmrc`, ADR-011, README, and CI
  (`node-version-file: ".nvmrc"`).

### Findings

1. **WARNING — Tests are compiled into `dist`.** `packages/core/tsconfig.json`
   includes all of `src`, so `dist/` contains `version.test.js` and
   `architecture.test.js` (+maps/declarations). With `"files": ["dist"]` in
   the core manifest, a future publish would ship test artifacts. Not tracked
   in Git and harmless for a private M1 package, but should be fixed (exclude
   `**/*.test.ts` from the build project) before any publishable package.
2. **WARNING — Architecture test regex limits** (noted above).
3. No empty placeholder packages, apps, or plugins exist. No unnecessary
   complexity was found for M1's scope.

## 5. Testing and CI Pipeline

### Commands executed in this review (read-only; no install, no build)

| Command             | Exit                   | Result                                                                                                              |
| ------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `pnpm format:check` | 0                      | “All matched files use Prettier code style!”                                                                        |
| `pnpm lint`         | 0                      | no findings                                                                                                         |
| `pnpm typecheck`    | 0                      | core + root configs                                                                                                 |
| `pnpm test`         | 0                      | 2 files, 3 tests passed (178 ms)                                                                                    |
| `pnpm peers check`  | 0                      | “No peer dependency issues found”                                                                                   |
| `pnpm build`        | NOT RUN in this review | `dist/` artifacts from M1 exist locally (gitignored); M1 report records exit 0 — not independently re-verified here |

### Tests inspected

- `version.test.ts`: asserts `PROOFRAIL_VERSION` matches `/^\d+\.\d+\.\d+$/`.
  Meaningful but weak — it essentially re-states the literal `"0.0.0"` in
  `version.ts` and would only catch gross breakage (empty/non-semver values).
  Acceptable for a foundation stub; it proves test discovery and assertion
  mechanics, which is M1's purpose.
- `architecture.test.ts`: two substantive assertions over real files
  (import-specifier audit; no-runtime-dependencies audit) — these genuinely
  fail if the SRS §2.4 boundary (core must not depend on specific verification
  tools) is violated by an ordinary import or dependency addition.
- Test discovery is via root `vitest.config.ts`; per-package `test` scripts
  exist but CI/root use the root Vitest run.

### Pipeline findings (`.github/workflows/ci.yml`)

- Frozen lockfile: `pnpm install --frozen-lockfile`. ✔
- Required steps fail the job: format check, lint, typecheck, test, build run
  as ordinary steps; **no `continue-on-error` anywhere**. ✔
- Triggers: `pull_request` and `push` to `main`. ✔
- Permissions: top-level `permissions: contents: read` (least privilege). ✔
- Actions pinned to full 40-character commit SHAs with version comments:
  `actions/checkout@34e11487… # v4.3.1`,
  `pnpm/action-setup@a7487c7e… # v4.1.0`,
  `actions/setup-node@49933ea5… # v4.4.0`. ✔
- Matrix: `ubuntu-latest` + `windows-latest`, `fail-fast: false` — matches
  ADR-011. ✔ Node taken from `.nvmrc` (26). ✔
- No secrets are referenced, no `pull_request_target`, no `${{ }}` expression
  is interpolated into a `run:` shell command (expressions appear only in the
  concurrency group and job name). ✔

### GitHub Actions execution status

**NOT VERIFIED.** This review environment has no authenticated GitHub access:
`gh` is not installed, and an unauthenticated GitHub API request for this
repository's Actions runs returned HTTP 404 (consistent with a private
repository). No claim is made here that CI ran or passed for `5c972d0`.
Local Windows results above are **not** evidence that the Linux CI leg passed,
nor that any GitHub run occurred.

## 6. M1 Scope Compliance

**Accepted M1 requirements evidenced:** pnpm workspace monorepo consistent
with ADR-001; strict shared TypeScript config; ESLint + Prettier; Vitest
discovery; build/typecheck scripts; GitHub Actions CI (install, format, lint,
typecheck, test, build); developer instructions (`README.md`,
`CONTRIBUTING.md`); executable package-boundary test; ADR-011 recording the
tooling decisions; M1 milestone report with actual command evidence.

**Out-of-scope features checked:** project inspection, YAML configuration,
verification profiles, plugin SDK, plugin registry, execution engine,
quality gate, evidence aggregation, reporting engine, AI agent integration.
`git grep` over `packages/core/src` and both manifests for
`yaml|zod|commander|fastify|BullMQ|plugin|quality-gate|verif` matched only
the architecture test's description string (“…specific verification tools”).
Core source totals two lines of product code (one export, one re-export).

**Scope violations: none found.** No M2+ functionality was prematurely
implemented, and no empty future packages were created.

## 7. Security Findings

Severity scale: Critical / High / Medium / Low / Informational. This is a
practical repository-level review, **not** a penetration test, dependency
vulnerability audit, or SAST run. Dependency CVE status, lockfile supply-chain
analysis beyond peer checks, and runtime behavior of future execution
features were out of scope and remain **NOT VERIFIED**.

| #   | Severity      | Finding                                                                                                                                                                                                                                                        |
| --- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S-1 | Informational | No hardcoded secrets, tokens, private keys, or credential files found in tracked files (pattern grep + tracked-file inventory). `.gitignore` excludes `.env*` (with `!.env.example` allowance)                                                                 |
| S-2 | Informational | CI permissions are least-privilege (`contents: read`); all third-party actions SHA-pinned; no secrets referenced; no `pull_request_target`; no shell interpolation of event/untrusted data in `run:` steps                                                     |
| S-3 | Informational | Root/package scripts invoke fixed binaries (`eslint`, `tsc`, `vitest`, `prettier`, `pnpm -r …`) with no shell interpolation of untrusted values and no execution of target-project code anywhere in the repo (there is no target-project execution path in M1) |
| S-4 | Low           | Tests compiled into `dist` (Section 4) — if a future publish shipped `dist`, test code reading the filesystem would be included in the artifact. Private package today; fix before publishing                                                                  |
| S-5 | Low           | `pnpm-workspace.yaml` sets no `onlyBuiltDependencies`/build-script policy; dependency lifecycle scripts were not audited in this review. Review before adding dependencies with install scripts                                                                |
| S-6 | Informational | Commit author email is visible in Git metadata — normal for Git history, not treated as a secret finding                                                                                                                                                       |

No Critical, High, or Medium security findings were identified.

## 8. Issues and Required Actions

### Critical issues

None confirmed.

### Required corrections (conditions of acceptance)

1. **Human verification of reformatted documents.** Compare `docs/PRD.md`,
   `docs/SRS.md`, `docs/blueprints/Proofrail_Implementation_Plan_v0.1.md`, and
   `docs/adr/README.md` against the pre-M1 originals held outside this
   repository, and explicitly accept that the changes were formatting-only —
   or restore/repair any content differences. Repository evidence alone
   cannot prove this (single root commit post-reformat).
2. **Human inspection of the GitHub Actions run for `5c972d0`** with
   authenticated GitHub access: confirm the `check (ubuntu-latest)` and
   `check (windows-latest)` jobs ran and passed, or trigger/observe a run.
   Until then, “passes in CI” remains NOT VERIFIED, and the M1 exit criterion
   requiring CI passage is not independently satisfied.

### Warnings

3. Annotate or supersede the stale statements in
   `docs/milestones/M1-repository-foundation.md` (“nothing committed”, “no
   GitHub remote exists”, “Existing documents preserved”).
4. Exclude `**/*.test.ts` from the core build so tests are not emitted to
   `dist` (before any package publishing; see S-4).
5. Trailing-whitespace warnings from `git show --check` in pre-existing docs
   (Markdown hard breaks) — cosmetic; leave or normalize deliberately, not
   accidentally.
6. Architecture-boundary test regex misses `require()`/dynamic `import()`;
   strengthen when M2+ adds real import graphs.

### Optional improvements

7. Record the reason for the exact `typescript@5.9.3` pin in ADR-011 or a
   root-level note (currently only in the M1 milestone report).
8. Remove the unused `vitest/globals` type entry from
   `packages/core/tsconfig.json`, or adopt globals-style tests consistently.
9. Strengthen `version.test.ts` beyond the literal-format assertion once
   versioning becomes real behavior (e.g., manifest/version consistency).

## 9. Acceptance Matrix

| #   | Criterion                                                                                                                                      | Status       | Evidence                                                                                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Valid pnpm monorepo, committed lockfile                                                                                                        | PASS         | `pnpm-workspace.yaml`, `pnpm-lock.yaml` tracked; ADR-001                                                                                   |
| 2   | Exactly one real workspace package (`@proofrail/core`)                                                                                         | PASS         | `git ls-files`; `packages/core` only                                                                                                       |
| 3   | Strict TypeScript configuration                                                                                                                | PASS         | `tsconfig.base.json` (`strict` + extras listed in §4)                                                                                      |
| 4   | No unnecessary runtime dependencies                                                                                                            | PASS         | No `dependencies` in either manifest; `pnpm peers check` exit 0                                                                            |
| 5   | Core imports no app/future-package code                                                                                                        | PASS         | Two-line core source; architecture test                                                                                                    |
| 6   | No M2+ functionality implemented                                                                                                               | PASS         | Scope grep (§6); 2-line core source                                                                                                        |
| 7   | No empty placeholder packages                                                                                                                  | PASS         | Tracked file inventory                                                                                                                     |
| 8   | Config consistent with ADR-011 (pnpm, Node ≥26, private, Linux+Windows)                                                                        | PASS         | `package.json`, `.nvmrc`, `ci.yml` inspected                                                                                               |
| 9   | Formatting check, lint, typecheck, tests pass locally                                                                                          | PASS         | Review-executed commands, all exit 0 (§5)                                                                                                  |
| 10  | Tests assert meaningful behavior                                                                                                               | PASS         | Architecture test substantive; version test weak but real (§5)                                                                             |
| 11  | CI workflow: frozen lockfile, fail-fast on required checks, no `continue-on-error`, pinned SHAs, read-only permissions, PR+push, Linux+Windows | PASS         | `ci.yml` inspected (§5)                                                                                                                    |
| 12  | GitHub Actions actually ran and passed for `5c972d0`                                                                                           | NOT VERIFIED | No authenticated access; API 404 unauthenticated; `gh` absent                                                                              |
| 13  | Working tree clean; HEAD synchronized with `origin/main`                                                                                       | PASS         | `git status`; rev-list `0 0` (local remote-tracking ref)                                                                                   |
| 14  | Commit contains only intended M1 changes; no secrets                                                                                           | PASS         | `git show --stat`; secret grep (§2, §7)                                                                                                    |
| 15  | ADR-001–010 decisions intact in committed content                                                                                              | PASS         | Headers/index/spot inspection (§3)                                                                                                         |
| 16  | Pre-existing docs changed formatting-only (byte/semantic preservation)                                                                         | NOT VERIFIED | Root commit post-reformat; no originals in repo (§3)                                                                                       |
| 17  | Build passes                                                                                                                                   | WARNING      | Not re-run in this review; M1 report records exit 0 and gitignored `dist` artifacts exist. Local re-run would have written generated files |
| 18  | Whitespace cleanliness of committed docs                                                                                                       | WARNING      | `git show --check` exit 2 (Markdown hard breaks, cosmetic)                                                                                 |
| 19  | M1 milestone report accuracy as a current-state record                                                                                         | WARNING      | Superseded statements on commits/remote (§3)                                                                                               |
| 20  | Security: no secrets, least-privilege CI, pinned actions, no unsafe shell use                                                                  | PASS         | §7 (pattern-level; not a full audit)                                                                                                       |

## 10. Final Recommendation

**ACCEPT WITH CONDITIONS**

M1's implementation is sound, minimal, correctly scoped, and consistent with
ADR-001 and ADR-011; nothing in the repository contradicts the accepted M1
decisions, and no confirmed defect blocks acceptance. Acceptance is
conditional on the two human-owned verifications that this review cannot
perform from repository evidence alone:

1. Confirm (against originals held outside the repo) that the Prettier
   reformat of PRD, SRS, Implementation Plan, and ADR index was
   formatting-only, or repair any differences found.
2. Inspect the GitHub Actions run for commit `5c972d0` with authenticated
   access and confirm both OS jobs passed; if no run exists, trigger one and
   record the result.

The warnings in Section 8 (stale M1-report statements, tests emitted to
`dist`, whitespace, boundary-test limits) should be scheduled as follow-ups
and do not block acceptance. This report makes no authorization decision
regarding M2; that decision remains with the human reviewer.

## Final M1 Acceptance and Closure

Added after the original review (above, unchanged). This section records the
subsequent resolution of the two original conditions. It does not alter the
original findings, the original review date/scope, or the original
recommendation of ACCEPT WITH CONDITIONS.

### Commits referenced

| Commit                                     | Date (+0800)        | Subject                                                             |
| ------------------------------------------ | ------------------- | ------------------------------------------------------------------- |
| `5c972d07fa65e0c3162b9969d489bfcfcbfcbd6e` | 2026-12-10 11:38:09 | `chore: establish Proofrail repository foundation`                  |
| `98b8acd74c550c2e3d6f39545d9486511e539232` | 2026-12-10 12:12:08 | `fix(ci): enforce LF line endings for consistent formatting checks` |
| `3d870483d951d52d9f63486d76044c8ac0d38f2e` | 2026-12-10 12:42:23 | `ci: update actions to Node.js 24 compatible releases`              |

Verified with `git log` and `git show --stat`: the LF fix commit touches only
`.gitattributes` and `.prettierrc.json`; the Node.js 24 commit touches only
`.github/workflows/ci.yml` (3 lines). `docs/PRD.md`, `docs/SRS.md`, the
Implementation Plan, and `docs/adr/README.md` appear only in the foundation
commit and were not modified afterward. HEAD (`3d87048`) is synchronized with
`origin/main` per the local remote-tracking ref.

### Condition 1 — Accepted by human comparison

The user recorded the following explicit acceptance:

> "I manually compared the original documents with the repository versions. I
> confirm that the changes are formatting-only and accept Condition 1."

Documents compared:

- `docs/PRD.md`
- `docs/SRS.md`
- `docs/blueprints/Proofrail_Implementation_Plan_v0.1.md`
- `docs/adr/README.md`

Classification: **human-reviewed and explicitly accepted** by the document
owner comparing against originals held outside this repository. This is human
acceptance, not automated verification; repository evidence alone still
cannot prove byte-identity (Section 3). Condition 1 is closed on that basis.

### Condition 2 — Resolved: Windows formatting failure and CI repair

**Failure (user-reported GitHub Actions evidence):** on the foundation
commit, `check (ubuntu-latest)` passed and `check (windows-latest)` failed at
`pnpm format:check` (`prettier --check .`), exit 1, “Code style issues found
in 19 files”.

**Root cause (investigated locally with evidence):** Windows Git checkout
converted the repository's LF files to CRLF because `core.autocrlf=true`
(no `.gitattributes` existed), while Prettier expected LF. Ubuntu passed
because its checkout retained LF. Reproduced exactly in a temporary fresh
clone on Windows (`w/crlf` worktree → same 19 files, exit 1); the effect was
absent in the original development worktree, which had never been
re-checked-out. This was a line-ending/checkout issue, not content formatting
differences.

**Fix (commit `98b8acd`):**

- Added `.gitattributes` containing `* text=auto eol=lf`.
- Added explicit `"endOfLine": "lf"` to `.prettierrc.json`.

**Local validation recorded in the investigation (all passed, exit 0):**
`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (2 files,
3 tests), `pnpm build`, `pnpm peers check`. A successful fresh-clone Windows
simulation (temporary clone with the fix present at checkout → all files LF →
Prettier exit 0) was also recorded; that simulation is local evidence and is
distinct from actual GitHub CI.

**GitHub Actions outcome (user-reported):** successful results for both
`check (ubuntu-latest)` and `check (windows-latest)` on commits containing
the formatting fix (`98b8acd`, also contained in HEAD `3d87048`), reported
2026-12-10. Evidence classification: the fix's containment in those commits
is verified in this repository; the CI pass/fail results themselves are
**user-reported** — in this environment `gh` is not installed and an
unauthenticated GitHub API request for Actions runs returns HTTP 404
(private repository), so the runs could not be independently retrieved here.
No exact run identifier/timestamp was independently retrieved. On that
evidence basis, Condition 2 is recorded as resolved; passing CI does not
prove the software is bug-free.

### Node.js 24 compatibility maintenance (commit `3d87048`)

| Action               | Previous release | Updated release | Verified full SHA (from `.github/workflows/ci.yml`) |
| -------------------- | ---------------- | --------------- | --------------------------------------------------- |
| `actions/checkout`   | v4.3.1           | v7.0.1          | `3d3c42e5aac5ba805825da76410c181273ba90b1`          |
| `pnpm/action-setup`  | v4.1.0           | v6.1.1          | `73e46992e05b19abd31f2f3c20e0e7370d762115`          |
| `actions/setup-node` | v4.4.0           | v7.2.0          | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce`          |

- The previous releases targeted Node.js 20 (`runs.using: node20` in their
  official `action.yml` files); the updated releases target Node.js 24
  (`node24`), verified against upstream during the update.
- Full commit-SHA pinning was preserved (no mutable tags). Workflow triggers,
  job structure, least-privilege `contents: read` permissions, the
  Ubuntu+Windows matrix, and frozen-lockfile install are unchanged.
- The project runtime remains Node.js 26 (`.nvmrc` / `engines`), independent
  of the actions' own Node.js 24 runtime.
- Based on the available evidence (user-reported latest successful run), the
  latest successful workflow run has no Node.js 20 deprecation annotations.
  This was not independently retrieved (see evidence classification above)
  and is not claimed as independently verified here.

### Final acceptance decision

**ACCEPTED — M1 COMPLETE**

| Item                                          | Resolution                                                                                                                             |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Condition 1 (document formatting)             | Accepted by human comparison (owner attestation above)                                                                                 |
| Condition 2 (CI passes on Ubuntu and Windows) | Resolved by successful Ubuntu and Windows CI on commits containing the LF fix (CI results user-reported; containment verified in-repo) |
| Node.js 20 deprecation warning                | Resolved through compatible Node.js 24 action updates (absence of annotations on the latest successful run is user-reported)           |

Passing CI means the configured checks passed on those runs; it does not
prove the software is defect-free.

### Remaining non-blocking follow-ups (carried over, not completed)

Carried forward from Sections 7–8; none of these were closed by the
conditions above:

1. Exclude `**/*.test.ts` from the core package build so tests are not
   emitted to `dist` before any publishing (also S-4).
2. Strengthen the architecture-boundary test to cover `require()` and dynamic
   `import()` specifiers.
3. Review Markdown trailing whitespace (`git show --check` warnings;
   deliberate normalization only).
4. Remove the unused `vitest/globals` type entry from
   `packages/core/tsconfig.json`, or use globals-style tests consistently.
5. Strengthen `version.test.ts` beyond the literal-format assertion once
   versioning is real behavior.
6. Annotate the stale statements in `docs/milestones/M1-repository-foundation.md`
   (“nothing committed”, “no GitHub remote exists”, “Existing documents
   preserved”).
7. Record the `typescript@5.9.3` exact-pin rationale in ADR-011 or a
   root-level note.
8. Review `pnpm-workspace.yaml` build-script policy (`onlyBuiltDependencies`)
   before adding dependencies with install scripts (S-5).

### Evidence limitations

- GitHub Actions run pages/logs were not independently retrievable in the
  environment used for this update (no `gh`, unauthenticated API 404 for this
  private repository). CI outcomes and annotation absence above are recorded
  as **user-reported**, with commit containment and workflow contents verified
  directly in the repository.
- Condition 1 rests on the owner's manual comparison, by design; no
  automated byte-level comparison against external originals was performed
  here.
