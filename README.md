# Proofrail

Proofrail is an extensible software verification platform that independently
evaluates code changes, orchestrates automated quality checks, and provides
evidence-based results for human developers and AI coding agents.

> Trust what you verify.

## Status

M1 (Repository Foundation) and M2 (Project Inspection and Configuration) are
implemented: a pnpm-workspace monorepo with TypeScript, ESLint, Prettier,
Vitest, and GitHub Actions CI, plus read-only project inspection, evidence-based
check recommendations, Basic/Standard/Strict/Custom profiles, a versioned
Zod-validated YAML configuration (`proofrail.yaml`), and a non-interactive
initialization API in `@proofrail/core` that writes configuration only after an
explicit check selection. Plugin SDK, execution engine, quality gates, and
reporting do not exist yet — those are later milestones. See
`docs/blueprints/Proofrail_Implementation_Plan_v0.1.md` and
`docs/milestones/M2-project-inspection-and-configuration.md`.

## Prerequisites

- Node.js >= 26 (see `.nvmrc`; `nvm use` or equivalent)
- pnpm >= 12 — pinned via the `packageManager` field in `package.json`;
  with Corepack enabled, `corepack enable` selects the pinned version.

Operating systems supported in CI: Linux and Windows.

## Development setup

```bash
pnpm install --frozen-lockfile
```

## Required local validation commands

Run all of these before submitting a change; CI runs the same checks:

```bash
pnpm format:check   # Prettier formatting check
pnpm lint           # ESLint
pnpm typecheck      # TypeScript (strict) for every package + root configs
pnpm test           # Vitest unit tests
pnpm build          # Build every workspace package
```

`pnpm check` runs all five in order. `pnpm format` rewrites formatting.

## Workspace layout

```text
package.json            Root manifest: scripts, pinned tooling, engines
pnpm-workspace.yaml     Workspace membership (packages/*)
tsconfig.base.json      Shared strict TypeScript settings
packages/
  core/                 @proofrail/core — inspection, recommendations, profiles,
                          YAML configuration, initialization (M2)
docs/
  PRD.md, SRS.md        Product and system requirements (read-only here)
  adr/                  ADR-001..ADR-011
  blueprints/           Implementation Plan
.github/workflows/ci.yml  CI: install, format, lint, typecheck, test, build
```

Package boundaries: packages must not depend on specific verification tools
at runtime; the core package's architecture test enforces that its sources
import only relative or `node:` specifiers plus the allowlisted generic
libraries mandated by ADR-006 (`zod` for schema validation, `yaml` for safe
YAML parsing — neither executes project code). Dependency direction:
apps/plugins (future) may depend on `@proofrail/core`; core must not depend
upward.

## CI

`.github/workflows/ci.yml` runs on pull requests and pushes to `main` on
`ubuntu-latest` and `windows-latest`: frozen-lockfile install, format check,
lint, typecheck, tests, build. Permissions are `contents: read`; third-party
actions are pinned to immutable commit SHAs. No required check is allowed to
fail silently.

## Tooling decisions

Package manager (pnpm), Node.js floor (>=26), deferred license
(private for now), and the M1 OS matrix are recorded in
`docs/adr/ADR-011-tooling-baseline.md`.

## Documentation

- `docs/PRD.md` — Proofrail PRD v0.2 (product intent and scope)
- `docs/SRS.md` — Proofrail SRS v0.1 (system requirements)
- `docs/adr/` — accepted architecture decision records
- `docs/blueprints/Proofrail_Implementation_Plan_v0.1.md` — milestones M1–M8
