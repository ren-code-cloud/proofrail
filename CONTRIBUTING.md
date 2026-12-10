# Contributing

## Setup

```bash
pnpm install --frozen-lockfile
```

Requires Node.js >= 26 and pnpm >= 12 (see `README.md`).

## Before opening a pull request

Run every required check and confirm each passes:

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Do not weaken, skip, or delete tests to make a check pass. Changes to tests,
test configuration, and CI workflows are reviewed as carefully as production
code changes.

## Conventions

- TypeScript everywhere; strict mode is on (`tsconfig.base.json`).
- Comment-light code: prefer clear names, small functions, explicit types,
  tests, and schemas over explanatory comments.
- Architectural changes that are material must be recorded in an ADR under
  `docs/adr/`; accepted ADRs are superseded, never silently rewritten.
- Do not commit secrets, credentials, or private keys.
