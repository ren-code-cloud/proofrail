# ADR-007 — Default Verification Profile

**Status:** Accepted  
**Decision date:** 2026-12-10

## Context

Proofrail needs a default verification profile that provides useful protection without imposing the strictest possible checks on every project. Developers should be able to choose a lighter or stricter profile and customize their policies.

## Decision

Set **Standard** as the default profile for newly initialized projects.

Provide four built-in profile choices:

- **Basic:** Essential checks for quick feedback.
- **Standard:** Balanced verification for everyday development; the default.
- **Strict:** More comprehensive verification and stronger quality gates.
- **Custom:** Developer-defined verification requirements and policies.

The Standard profile should be adapted to the project's detected and approved capabilities. It does not mean every possible verification type is mandatory.

Only checks explicitly configured as required by the generated configuration or applicable policy may block the quality gate. A required check that is unsupported, unavailable, skipped, errored, or not executed must not be treated as passed.

## Alternatives considered

1. **Basic by default.** Easier to adopt, but may provide too little protection as the initial experience.
2. **Standard by default — selected.** Balances useful checks with manageable setup.
3. **Strict by default.** Stronger initial gates, but may create excessive friction or impossible requirements for some projects.
4. **Always ask the developer to choose.** Explicit, but adds setup friction when a sensible default can be proposed.

## Consequences

### Positive

- New projects receive a useful starting policy.
- Developers can choose a stricter or lighter profile.
- The default can adapt to project capabilities without pretending unsupported checks ran.

### Trade-offs

- The meaning and contents of each profile must be documented and versioned.
- Profile changes can affect quality-gate outcomes and should be visible in run records.
- Project detection and profile recommendation need clear evidence and predictable behavior.

## Security and quality implications

- Profile selection must not bypass plugin approval or execution restrictions.
- Required checks must have explicit, auditable definitions.
- Record the profile and effective policy version used for every run.
- Do not silently weaken requirements when a check is unavailable.
