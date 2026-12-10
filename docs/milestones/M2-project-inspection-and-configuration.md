# M2 — Project Inspection and Configuration: Milestone Report

**Date:** 2026-12-10
**Status:** Implemented locally. Not committed; M3 not started.

## Pre-implementation verification

- M1 acceptance report (`docs/milestones/M1_Git_Review_Report.md`) records
  **ACCEPTED — M1 COMPLETE** and is committed (`ece6cce docs: finalize M1
review and acceptance report`, HEAD on `main`, synchronized with
  `origin/main`).
- Working tree was clean before M2 changes (`git status` empty, no diff, no
  untracked files).
- Read before implementing: PRD v0.2, SRS v0.1, Implementation Plan v0.1
  (`docs/blueprints/Proofrail_Implementation_Plan_v0.1.md`), ADR index and
  ADR-001 through ADR-011, M1 foundation report, M1 review report.

## What M2 implements

Safe, read-only project inspection, evidence-based check recommendations,
built-in verification profiles, a versioned Zod-validated YAML configuration,
and a non-interactive initialization workflow — all in the existing
`@proofrail/core` package (no new packages, no database, no API, no plugin
execution).

Flow implemented in core APIs:

```text
inspectProject(root)            -> InspectionReport (detected capabilities + evidence + diagnostics)
recommendVerifications(report)  -> VerificationRecommendation[] (state: "recommended")
resolveVerificationForProfile() -> { required, optional } partitions for Basic/Standard/Strict/Custom
initializeProject(options)      -> inspect -> recommend -> explicit selection -> generate YAML
                                   -> re-validate -> write (never silently overwrites)
```

Module layout (existing modular-monolith package `packages/core`):

| Module                                | Responsibility                                                                                              |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `src/inspection/project-inspector.ts` | Filesystem inspection; throws `ProjectInspectionError` for missing/non-directory roots                      |
| `src/inspection/detectors.ts`         | Pure detection rules over a root listing + parsed manifest summary                                          |
| `src/inspection/manifest.ts`          | Safe `package.json` parsing (JSON only; script **names** only, values never executed or read for decisions) |
| `src/inspection/types.ts`             | Capability, evidence, diagnostic, and report types                                                          |
| `src/recommendations/recommender.ts`  | Pure, evidence-gated recommendations                                                                        |
| `src/recommendations/profiles.ts`     | Basic/Standard/Strict/Custom partition semantics                                                            |
| `src/config/schema.ts`                | Zod schema v1, check/profile catalogs, validation-issue formatting                                          |
| `src/config/parse.ts`                 | YAML parsing (no code execution), file loading, serialization guard                                         |
| `src/initialization/initializer.ts`   | Non-interactive initialization orchestration with explicit-selection approval                               |

## Inspection behavior and safety boundaries

- **Read-only.** Inspection uses `stat`/`readdir`/`readFile` only. It never
  executes package scripts or binaries, never runs shell commands, never
  evaluates project configuration code, never installs dependencies, and never
  modifies project files. A sentinel test proves a `build` script that would
  create a marker file is not executed and the tree is byte-identical after
  inspection.
- **Root-bounded.** Only entries at the project root are examined (plus
  `.git/HEAD`, or the `gitdir:` target's `HEAD` for worktrees). Directories
  named like manifests are reported (`unreadable-file`) and ignored.
- **Git without the `git` binary.** `.git/HEAD` is read directly: a
  `ref: refs/...` value becomes `git.headRef`; a bare hex revision becomes
  `detachedHead: true`; anything else is `invalid-git-head` with an unknown
  revision. Full SHA resolution is deferred (see Limitations).
- **Inconclusive is explicit.** Missing roots throw; malformed/unreadable
  manifests produce diagnostics while other file evidence is still used; an
  empty project yields `no-supported-manifest`, not invented capabilities.
- **Paths with spaces** are handled (resolution via `node:path`, tested).

### Detection capabilities supported (M2 scope: Node.js/TypeScript ecosystem)

Every capability carries traceable evidence (`source`, `detail`, `kind`) and a
confidence (`high` when independent sources agree — e.g. config file +
dependency — `medium` for a single source).

| Capability                                             | Kind            | Evidence                                                                                                      |
| ------------------------------------------------------ | --------------- | ------------------------------------------------------------------------------------------------------------- |
| Node.js                                                | runtime         | parsed `package.json` manifest; `engines.node` field                                                          |
| TypeScript                                             | language        | `tsconfig.json`/`tsconfig.*.json`; `typescript` dependency                                                    |
| pnpm / npm / yarn / bun                                | package-manager | root lockfile; `packageManager` field. Multiple → `ambiguous-package-manager` warning                         |
| ESLint                                                 | tool            | `eslint.config.*` / `.eslintrc*` files; `eslint` dependency                                                   |
| Vitest                                                 | tool            | `vitest.config.*` / workspace files; `vitest` dependency. A Vite config alone is **not** evidence             |
| Jest                                                   | tool            | `jest.config.*` files; `jest`/`@jest/core` dependency; `jest` config key                                      |
| Prettier                                               | tool            | `.prettierrc*` / `prettier.config.*` files; `prettier` dependency or config key                               |
| Build                                                  | tool            | `tsconfig` + TypeScript (high); `scripts.build` name presence (medium alone; script content never executed)   |
| React, Next.js, Vue, Angular, Express, Fastify, NestJS | framework       | dependency declarations in `package.json`                                                                     |
| PostgreSQL, MySQL, MongoDB, Redis, SQLite              | database        | dependency declarations (`pg`, `mysql2`, `mongodb`/`mongoose`, `redis`/`ioredis`, `better-sqlite3`/`sqlite3`) |
| Prisma                                                 | tool            | `prisma` / `@prisma/client` dependency                                                                        |

Deliberate anti-false-positive rules: script names such as `lint`/`test` are
never treated as tool evidence; `peerDependencies` alone are ignored; a
`package.json` that cannot be parsed contributes no derived capabilities
(its presence is still listed as a detected manifest with a diagnostic).

Non-Node manifests (`pyproject.toml`, `requirements.txt`, `setup.py`,
`go.mod`, `Cargo.toml`, `pom.xml`, `build.gradle*`, `*.csproj`, `*.sln`) are
recorded in `manifests` with an `unsupported-ecosystem-manifest` diagnostic.
M2 recommends no checks for them instead of guessing.

### State distinctions (ADR-006)

| State         | Meaning in M2                                                                                        |
| ------------- | ---------------------------------------------------------------------------------------------------- |
| `detected`    | Capability in an `InspectionReport` with evidence — nothing more                                     |
| `recommended` | `VerificationRecommendation.state === "recommended"` — never auto-configured                         |
| `configured`  | A check id present in a validated `ProofrailConfig`                                                  |
| `required`    | The check is in `verification.required` — the only blocking-capable state, and only in a future gate |
| `executed`    | Never produced in M2; no code path claims a check ran                                                |

## Recommendation behavior

Pure function over detected capabilities — no filesystem access, no
recommendation without supporting capability evidence:

| Check          | Recommended when                                                             |
| -------------- | ---------------------------------------------------------------------------- |
| `lint`         | ESLint detected                                                              |
| `typecheck`    | TypeScript detected                                                          |
| `unit-tests`   | Vitest and/or Jest detected (one recommendation citing both when both exist) |
| `build`        | Build capability detected                                                    |
| `format-check` | Prettier detected                                                            |

Each recommendation carries `rationale` (capability name, confidence, evidence
sources) and `basedOnCapabilityIds`. Framework/database detections produce no
recommendations in M2. Recommendations describe future checks; no plugin
execution exists in M2.

## Profile semantics (ADR-007)

Standard is the default (`profile` omitted in YAML and in initialization
options). Profiles partition **approved** checks (user-selected via
initialization, always a subset of recommendations for built-in profiles):

| Profile  | `required`                                 | `optional`                 |
| -------- | ------------------------------------------ | -------------------------- |
| Basic    | `unit-tests`                               | every other approved check |
| Standard | `lint`, `typecheck`, `unit-tests`, `build` | `format-check`             |
| Strict   | all approved checks                        | —                          |
| Custom   | developer-supplied list                    | developer-supplied list    |

Standard adapts to detected capabilities: approvals can only contain
recommended checks, so a project without ESLint never gets a fabricated
`lint` requirement. With the current catalog, Strict differs from Standard
exactly when `format-check` is approved (Strict requires it; Standard keeps
it optional). Custom requires explicit `required`/`optional` lists and
rejects duplicates, overlap, and unknown ids; custom checks without
detection evidence are allowed only as explicit developer configuration and
produce a warning stating they are not executed or passed. Only checks in
`verification.required` can block a future quality gate; M2 implements no
gate engine.

## YAML configuration

Canonical file: **`proofrail.yaml`** (`proofrail.yml` is also recognized and
blocks initialization). Schema v1 (`src/config/schema.ts`), validated with Zod
(`z.strictObject` — unknown keys rejected at every level):

```yaml
version: 1 # required; literal 1. Missing or other values are rejected.
profile: standard # optional; basic | standard | strict | custom; default standard
verification: # required object
  required: # optional list; check ids in supported-check order is generated
    - lint
    - typecheck
    - unit-tests
    - build
  optional: # optional list; default []
    - format-check
```

Rules enforced at runtime: supported check ids only
(`lint`, `typecheck`, `unit-tests`, `build`, `format-check`); no duplicates
within a list; a check cannot be both required and optional; YAML syntax
errors (including duplicate keys) are reported, never executed; anchors are
alias-count bounded. Errors are returned as `ConfigValidationIssue[]`
(`code`, `path` such as `verification.required[2]`, `message` naming the
offending value) and formatted as `path: message` lines. Future schema
changes require a new `version`.

A realistic example is committed at `examples/proofrail.yaml` (outside any
project root, so it is never mistaken for a project configuration) and is
parsed by a test.

## Initialization workflow

`initializeProject()` is the non-interactive core of `proofrail init`
(interactive CLI prompting is M7). Approval honesty is structural:

- Without an explicit `selectedChecks` (or explicit custom lists), the result
  is `awaiting-approval` with a clearly-labelled `proposedConfig` preview and
  **nothing is written**; `approval.state` is `"not-provided"`. The API never
  claims a user reviewed or approved anything that did not happen.
- With an explicit selection, the selected checks must be among the
  recommendations (built-in profiles); otherwise `invalid-selection` and no
  write. The generated YAML is serialized through the schema guard and
  re-parsed before writing (`invalid-generated-config` otherwise).
- Existing `proofrail.yaml`/`proofrail.yml` returns `existing-config` and is
  never overwritten unless `overwriteExisting: true` is explicitly passed;
  writes use the `wx` flag so a racing creation cannot be clobbered.
- Inspection failure (missing/non-directory root) returns
  `inspection-failed` without throwing to the caller and without writing.

Result statuses: `created`, `awaiting-approval`, `existing-config`,
`invalid-selection`, `invalid-generated-config`, `inspection-failed`,
`write-failed`.

## Dependencies added

Runtime (in `@proofrail/core`, lockfile updated): `zod` `^4.6.7` (ADR-006
requires Zod validation) and `yaml` `^2.9.1` (safe YAML parsing/serialization;
parses data only, no code execution, rejects duplicate keys). These are
generic parsing/validation libraries, not verification tools.

## Tests

65 tests pass (7 files): 62 new M2 tests plus the 3 pre-existing M1 tests.

| Area             | Coverage                                                                                                                                                                                                                                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Configuration    | valid YAML, defaults (Standard, empty optional), example file, invalid YAML, empty/non-object documents, missing/unsupported version, missing `verification`, invalid profile, unknown keys top-level/nested, unknown checks, duplicates, required/optional overlap, duplicate YAML keys, file loading, serialization round-trip and refusal    |
| Detectors (pure) | confidence merging (TS config+dep = high, single source = medium), Vite ≠ Vitest, script names are not tool evidence, peer-only deps ignored, multi-lockfile ambiguity, `packageManager` field, framework/database deps, unsupported ecosystems, empty project                                                                                  |
| Inspection       | rich multi-technology fixture with evidence, missing/file roots rejected, paths with spaces, invalid `package.json` (file evidence still used), directory-named manifest, ambiguous lockfiles, unsupported manifests, malformed Git HEAD, existing Proofrail config reporting, read-only sentinel proof (script never executed, tree unchanged) |
| Recommendations  | evidence-gated (none without capabilities), Vitest+Jest single `unit-tests`, recommendations carry no required/configured/executed state                                                                                                                                                                                                        |
| Profiles         | Basic, Standard (incl. adaptation to fewer capabilities and to none), Strict, Custom; duplicate/overlap/unknown rejection                                                                                                                                                                                                                       |
| Initialization   | awaiting-approval writes nothing and claims no approval, created-after-selection writes valid YAML, Standard default, existing-config protection for `.yaml` and `.yml`, explicit overwrite, unsupported/undetected selections rejected, invalid custom rejected pre-write, custom-without-evidence warning, inspection-failure handling        |

Existing-test change (intent preserved, see Deviations): the M1 architecture
test now allowlists `zod`/`yaml` (ADR-006 mandates them) while still
forbidding every verification-tool dependency/import, and its specifier scan
was strengthened to also cover `require(...)` and dynamic `import(...)`
(M1 review follow-up). No test was deleted, skipped, or weakened; no
thresholds or commands changed.

## Validation performed (actually run, Windows / Node v26.13.1)

| Command                                                     | Exit | Result                                                                                                                                                          |
| ----------------------------------------------------------- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format` then `pnpm format:check`                      | 0    | All matched files use Prettier style                                                                                                                            |
| `pnpm lint`                                                 | 0    | No findings (one `no-useless-assignment` found during development and fixed)                                                                                    |
| `pnpm typecheck`                                            | 0    | Core package + root configs                                                                                                                                     |
| `pnpm test`                                                 | 0    | 7 files, 65 tests passed                                                                                                                                        |
| `pnpm build`                                                | 0    | After deleting `dist`, rebuild emits 0 `*.test.js` files (M1 follow-up fixed via `tsconfig.build.json`)                                                         |
| `pnpm peers check`                                          | 0    | No peer dependency issues                                                                                                                                       |
| `pnpm check`                                                | 0    | format:check + lint + typecheck + test + build all passed                                                                                                       |
| Self-inspection smoke test (built `dist` against this repo) | 0    | Detected build/eslint/node/pnpm/prettier/typescript/vitest, `headRef: refs/heads/main`, 5 recommendations; invalid sample config produced path-qualified errors |

CI on GitHub: NOT RUN in this session (no push performed). Local evidence
above is Windows-only; the Linux CI leg is not verified here.

## Known limitations and deferred work

- Detection scope is the Node.js/TypeScript ecosystem at the project root
  only; no recursive/monorepo-child inspection, no Python/Go/Rust/Java/.NET
  detectors beyond manifest presence, no editor/workspace config parsing.
- Git inspection reads `.git/HEAD` only: branch ref or detached state, no
  resolved SHA and no change-set inspection (later milestones).
- `package.json` parsing covers dependencies/devDependencies (not peer or
  optional), script **names**, `packageManager`, `engines.node`, and
  `jest`/`prettier` config keys; scripts' contents are never used.
- The check catalog is intentionally limited to the five detectable checks;
  ADR-006's illustrative `integration-tests`, `security-scan`, and
  `dependency-audit` are deferred to a future schema version when plugins
  exist to execute them (M5+). Strict vs Standard currently differs only via
  `format-check`.
- No interactive `proofrail init` prompting, CLI, or exit codes (M7). The
  core API requires the caller to supply the user's explicit selection.
- No plugin SDK/registry, execution, sandboxing, quality gate, evidence
  storage/hashing, reports, databases, API, or dashboard — all later
  milestones, per scope.

## Deviations and decisions recorded

1. **Architecture test allowlist** — ADR-006 mandates Zod; a YAML parser is
   required for safe parsing. The M1 test's "no runtime dependencies" rule
   was narrowed to its actual intent (SRS §2.4: no specific verification
   tools) via an explicit allowlist (`zod`, `yaml`) plus a forbidden-tool
   assertion; dynamic-import coverage was added. Test intent improved, not
   weakened.
2. **Check catalog smaller than ADR-006's illustrative example** — the ADR
   example lists checks no M2 detector/plugin can back; M2's schema admits
   only the five evidence-backed checks. Extending the catalog is a schema
   v2 change in a later milestone, not a silent widening.
3. **Canonical filename `proofrail.yaml`** — Implementation Plan M2 requires
   defining the filename; ADR-006 does not name one. `.yml` is recognized as
   an existing alternate.
4. **M1 follow-ups addressed opportunistically**: tests excluded from the
   build (`tsconfig.build.json`, verified 0 test files in a clean `dist`)
   and architecture-test dynamic-import coverage. Remaining M1 follow-ups
   (stale M1-report lines, `vitest/globals` type entry, version-test
   strength, workspace build-script policy, typescript pin note, Markdown
   trailing whitespace) are untouched.

No PRD, SRS, or ADR content was changed.

## Audit follow-up corrections (independent M2 review)

The independent M2 audit (`ACCEPTED WITH FOLLOW-UPS — M2 COMPLETE`) recorded
five Medium findings, corrected in a follow-up pass with no scope or
architecture change:

- **F-01 Git worktree HEAD resolution** — `gitdir:` targets are now resolved
  with `node:path` `resolve()` semantics instead of `join()`, so absolute
  gitdir paths (the normal linked-worktree form) and relative paths both
  resolve correctly. Tests cover absolute and relative worktree fixtures and
  detached HEAD.
- **F-02 Build confidence** — a tsconfig-only project no longer rates `build`
  above its own premise: build is `high` only when tsconfig and the
  `typescript` dependency corroborate each other; tsconfig-only and
  build-script-only evidence stay `medium`.
- **F-03 Sentinel test** — the sentinel script embeds the marker's absolute
  path, so execution would be detected regardless of process working
  directory.
- **F-04 Profile resolver contract** — `resolveVerificationForProfile` now
  takes `approvedRecommendations: VerificationRecommendation[]` instead of
  bare check ids for built-in profiles, making the detection/approval
  precondition type-enforced (with a runtime `state === "recommended"`
  guard). Profile semantics are unchanged. Duplicate user selections are
  rejected by the initializer before any write.
- **F-05 Branch coverage** — added tests for worktree `.git` files (above),
  detached HEAD, `write-failed` (config path is a directory), concurrent
  initialization creating the config exactly once (`wx` race outcome),
  duplicate selections, and YAML alias-limit rejection.

Validation after corrections (Windows / Node v26.13.1, actually run):
`pnpm format:check` 0, `pnpm lint` 0, `pnpm typecheck` 0, `pnpm test` 0
(7 files, 76 tests), `pnpm build` 0, `pnpm peers check` 0, `pnpm check` 0.
GitHub CI remains NOT VERIFIED (no commit/push performed).
