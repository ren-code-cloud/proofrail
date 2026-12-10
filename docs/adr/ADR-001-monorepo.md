# ADR-001 — Repository Structure

**Status:** Accepted  
**Decision date:** 2026-12-10

## Context

Proofrail is planned as a platform made up of several related components, including a CLI, core orchestration engine, plugin SDK, verification plugins, a future API, and a future dashboard.

These components need shared contracts and coordinated changes. The repository structure should support modular development without creating unnecessary integration overhead.

## Decision

Use a **monorepo**: maintain Proofrail's applications, packages, and first-party plugins in one Git repository.

A proposed starting structure is:

```text
proofrail/
├── apps/
│   ├── cli/
│   ├── api/
│   └── dashboard/
├── packages/
│   ├── core/
│   ├── plugin-sdk/
│   ├── plugin-registry/
│   ├── execution-engine/
│   ├── quality-gate/
│   └── shared/
├── plugins/
│   ├── vitest/
│   ├── eslint/
│   └── typescript/
├── tests/
├── docs/
└── package.json
```

This is a proposed logical layout, not a requirement to implement every directory in the first milestone. The MVP should only create components that are needed.

## Alternatives considered

1. **Monorepo — selected.** Keeps shared contracts, tooling, tests, and coordinated changes together.
2. **Multiple repositories.** Provides stronger repository-level separation, but increases versioning and integration work for tightly related components.

## Consequences

### Positive

- Shared TypeScript contracts can be maintained in one place.
- Changes across Core, SDK, CLI, and plugins can be reviewed together.
- A unified CI pipeline can run affected and cross-package tests.
- Internal package versions and compatibility can be coordinated.

### Trade-offs

- Repository tooling and dependency boundaries need deliberate configuration.
- CI may need affected-package detection as the repository grows.
- A monorepo does not automatically guarantee modularity.

## Security and quality implications

- Enforce package boundaries and dependency direction.
- Require tests for packages and cross-package integration points.
- Apply least-privilege CI permissions.
- Keep secrets out of repository files and test fixtures.
