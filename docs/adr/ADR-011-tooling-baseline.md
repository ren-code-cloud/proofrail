# ADR-011 — Tooling Baseline (Package Manager, Node.js, License, OS Matrix)

**Status:** Accepted
**Decision date:** 2026-12-10

## Context

ADR-001 accepted a monorepo but did not finalize the package manager,
minimum Node.js version, license, or operating-system support matrix.
The Implementation Plan (M1, §10) requires these to be resolved before
locking the foundation, not silently invented.

## Decision

- **Package manager:** pnpm (workspaces). Version pinned via the
  `packageManager` field in the root `package.json`; installs use the
  committed `pnpm-lock.yaml` with `--frozen-lockfile` in CI.
- **Node.js:** `>=26` (`engines` in root `package.json`, `.nvmrc` = 26).
  CI tests Node 26.
- **License:** deferred. Repository is private (`"private": true`, no
  LICENSE file) until a license is chosen before any public release.
- **Operating systems (M1 CI):** Linux (`ubuntu-latest`) and Windows
  (`windows-latest`). macOS is not in the M1 matrix.

## Alternatives considered

1. **pnpm — selected.** Strict dependency isolation, fast workspace
   installs, single reproducible lockfile.
2. **npm workspaces.** Built in, but weaker dependency isolation.
3. **Yarn Berry.** Capable, but not installed in the baseline environment.

For Node.js: `>=22` LTS and `>=24` were considered; the user selected 26. For license: MIT and Apache-2.0 remain candidates for a later
decision; publishing code before choosing would be difficult to reverse.

## Consequences

### Positive

- One reproducible install path locally and in CI.
- Workspace metadata is declared once at the root.

### Trade-offs

- Contributors must use pnpm (Corepack or the pinned `packageManager`).
- Node `<26` is unsupported for this repository.

## Security and quality implications

- Lockfile-pinned installs; CI uses `--frozen-lockfile`.
- GitHub Actions use least-privilege `contents: read` permissions and
  actions pinned to immutable commit SHAs (see `.github/workflows/ci.yml`).
- No license file is published until the license decision is made.
