<p align="center">
  <img src="assets/Veritheon%20Guardian%20Crest%20Logo.png" alt="VERITHEON — Explore the truth. Prove the outcome." width="520" />
</p>

<p align="center">
  <strong>Independent Engineering Verification Infrastructure.</strong>
</p>

VERITHEON is an extensible software verification platform that independently
evaluates code changes, orchestrates automated quality checks, and provides
evidence-based results for human developers and AI coding agents.

**AI agents cannot declare their own work verified. VERITHEON independently
collects and evaluates the evidence.**

> Explore the truth. Prove the outcome.

## Status

M1 (Repository Foundation), M2 (Project Inspection and Configuration), and
the M3 plugin foundation are implemented: a pnpm-workspace monorepo with
TypeScript, ESLint, Prettier, Vitest, and GitHub Actions CI, plus read-only
project inspection, evidence-based check recommendations,
Basic/Standard/Strict/Custom profiles, a versioned Zod-validated YAML
configuration (`veritheon.yaml`, with legacy `proofrail.yaml`/`proofrail.yml`
still accepted), and a non-interactive initialization API in `@veritheon/core`
that writes configuration only after an explicit check
selection. `@veritheon/plugin-sdk` defines the versioned plugin contract
(manifest, execution data, compatibility helpers), and
`@veritheon/plugin-registry` discovers, validates, registers, and exactly
resolves plugin metadata from explicitly configured roots without executing
plugin code. The execution engine, quality gates, and reporting do not exist
yet — those are later milestones. See
`docs/blueprints/Proofrail_Implementation_Plan_v0.1.md` and
`docs/milestones/M2-project-inspection-and-configuration.md`.

## Core Principles

- **Independent verification:** Verification results come from independently
  executed checks, not agent self-reporting.
- **Evidence first:** Every verification result should be supported by
  recorded evidence.
- **Security by design:** Plugin execution and untrusted project inputs must
  be handled within explicit security boundaries.
- **Transparent outcomes:** Passed, failed, errored, skipped, timed out, and
  incomplete checks remain distinguishable.
- **Human accountability:** Automated verification supports human decisions;
  it does not replace them.

## Brand Assets

Official VERITHEON visual assets are maintained in the [`assets/`](assets/)
directory.

| Asset                                | Intended use                                                        |
| ------------------------------------ | ------------------------------------------------------------------- |
| `Veritheon Guardian Crest Logo.png`  | Primary VERITHEON logo and README branding (transparent background) |
| `Proofrail Shield Logo.png`          | Historical Proofrail asset, retained for preservation               |
| `Proofrail Shield and Rail Logo.png` | Historical Proofrail asset, retained for preservation               |

The Guardian Crest has a transparent background and is designed for dark
surfaces. Historical Proofrail assets are retained unchanged for the record
and are no longer the primary branding.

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
assets/                 Official VERITHEON brand assets (logos)
packages/
  core/                 @veritheon/core — inspection, recommendations, profiles,
                          YAML configuration, initialization (M2)
  plugin-sdk/           @veritheon/plugin-sdk — versioned plugin contract (M3)
  plugin-registry/      @veritheon/plugin-registry — plugin discovery,
                          registration, and exact resolution (M3)
docs/
  PRD.md, SRS.md        Product and system requirements (read-only here)
  adr/                  ADR-001..ADR-012
  blueprints/           Implementation Plan
.github/workflows/ci.yml  CI: install, format, lint, typecheck, test, build
```

Package boundaries: packages must not depend on specific verification tools
at runtime; the core package's architecture test enforces that its sources
import only relative or `node:` specifiers plus the allowlisted generic
libraries mandated by ADR-006 (`zod` for schema validation, `yaml` for safe
YAML parsing — neither executes project code). Dependency direction:
`@veritheon/plugin-registry` depends on `@veritheon/plugin-sdk` (a leaf
package); neither depends on `@veritheon/core`, and core must not depend
upward. Future apps/plugins will depend on the SDK (and, for composition,
core/registry) without core depending on specific verification tools.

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

- `docs/PRD.md` — VERITHEON PRD v0.2 (product intent and scope)
- `docs/SRS.md` — VERITHEON SRS v0.1 (system requirements)
- `docs/adr/` — accepted architecture decision records
- `docs/blueprints/Proofrail_Implementation_Plan_v0.1.md` — milestones M1–M8
