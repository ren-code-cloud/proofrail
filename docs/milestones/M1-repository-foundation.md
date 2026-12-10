# M1 — Repository Foundation: Milestone Report

**Date:** 2026-12-10
**Status:** Ready for human review. M2 is NOT started.

## Baseline (before M1)

- Repository contained only `docs/` (PRD v0.2, SRS v0.1, Implementation
  Plan v0.1, ADR-001–010). No Git repository, no code, no manifests.
- Local tools: Node v26.13.1, npm 11.20.0, pnpm 12.23.0.
- Existing documents preserved; no accepted ADR content changed (the ADR
  index gained an ADR-011 row).

## Decisions (user-approved, recorded in ADR-011)

- Package manager: pnpm workspaces (`packageManager: pnpm@12.23.0`).
- Node.js: `>=26` (`.nvmrc` = 26; CI tests Node 26).
- License: deferred, repository private.
- CI OS matrix: `ubuntu-latest` + `windows-latest`.
- Layout: one real package, `packages/core`; no empty future packages.

## Changes

Created: root `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`,
`tsconfig.base.json` / `tsconfig.json` / `tsconfig.node.json`,
`eslint.config.mjs`, `vitest.config.ts`, `.prettierrc.json`,
`.prettierignore`, `.gitignore`, `.editorconfig`, `.nvmrc`,
`.github/workflows/ci.yml`, `README.md`, `CONTRIBUTING.md`,
`packages/core/` (`@proofrail/core`: `src/version.ts`, `src/index.ts`,
build/typecheck/test scripts), `docs/adr/ADR-011-tooling-baseline.md`,
this report. Git repository initialized (`main`, nothing committed).

Root devDependencies (all tooling, no runtime deps):
TypeScript 5.9.3 (pinned below 6.1 because typescript-eslint 8.75 peer-
requires `<6.1.0`; TypeScript 7.0.2 initially installed and downgraded —
`pnpm peers check` clean), Vitest 5.1.2, ESLint 10.16.0, @eslint/js 10.0.1,
typescript-eslint 8.75.0, Prettier 3.10.2, @types/node 26.6.11.

## Validation evidence (actually run, Windows / Node 26.13.1)

| Command                                                                        | Result                                                                                                                                       |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile` (clean, after deleting `node_modules`/`dist`) | exit 0                                                                                                                                       |
| `pnpm format:check`                                                            | exit 0                                                                                                                                       |
| `pnpm lint`                                                                    | exit 0                                                                                                                                       |
| `pnpm typecheck`                                                               | exit 0                                                                                                                                       |
| `pnpm test`                                                                    | exit 0 — 2 files, 3 tests passed                                                                                                             |
| `pnpm build`                                                                   | exit 0 (`packages/core/dist` emitted)                                                                                                        |
| `pnpm check` (all five, after clean install)                                   | exit 0                                                                                                                                       |
| Deliberate failing test (temporary `temp-fail.test.ts`, since removed)         | exit 1, assertion failure reported                                                                                                           |
| Deliberate type error (temporary, since restored)                              | `error TS2322`, exit 1                                                                                                                       |
| GitHub Actions CI run                                                          | NOT RUN — no GitHub remote exists; workflow YAML inspected (3 SHA-pinned actions, `contents: read`, no `continue-on-error`, frozen lockfile) |

Tests protect: `version.test.ts` asserts the exported version format;
`architecture.test.ts` asserts core sources import only relative/`node:`
specifiers and declare no runtime dependencies (SRS §2.4 boundary).

## Exit criteria

- Layout/boundaries documented (README): PASS
- Clean install, lint, typecheck, tests, build locally: PASS
- Same checks pass in CI: NOT RUN (no remote; workflow present and inspected)
- Pipeline fails when a required check fails: PASS locally (failing test
  exit 1; type error exit 1); CI steps have no `continue-on-error`
- No feature claimed complete from compilation: PASS (M2+ not implemented)

## Known issues / disclosures

1. **Prettier reformatted pre-existing docs.** The first
   `pnpm format --write .` run reformatted `docs/PRD.md`, `docs/SRS.md`,
   `docs/blueprints/Proofrail_Implementation_Plan_v0.1.md`, and
   `docs/adr/README.md` (formatting only; no requirement text edited by
   hand). `.prettierignore` now excludes those files. If byte-identical
   originals are required, restore them from the source copies.
2. CI has not executed on GitHub (no remote configured).
3. Nothing is committed; the working tree is awaiting human review.
