# ADR-010 — CI/CD and AI Agent Integration Strategy

**Status:** Accepted  
**Decision date:** 2026-12-10

## Context

Proofrail must fit into both human developer workflows and AI-assisted development workflows. It should also run automatically in CI/CD so verification does not depend only on an individual developer remembering to invoke it.

AI agents may help fix findings, but they must not control or override the independent verification record.

## Decision

Support **both CI/CD and AI agent integration through a shared CLI/API foundation**.

Implementation direction:

1. **CLI first:** Provide the primary developer interface and the foundation for automation.
2. **CI/CD:** Start with GitHub Actions integration for pull requests and pushes.
3. **AI agents:** Provide integrations for Codex and Claude Code.
4. **Structured feedback:** Return machine-readable findings and verification outcomes so agents can propose fixes.
5. **Independent authority:** Agents may request runs and respond to findings, but cannot override, forge, or rewrite Proofrail's recorded verification results.

The API can support future integrations and hosted workflows. It does not need to be fully implemented before the CLI MVP.

## Alternatives considered

1. **CI/CD first.** Establishes automated gates early, but delays direct agent workflow integration.
2. **AI agent first.** Optimizes for agent workflows, but risks making verification dependent on a particular agent environment.
3. **Both through a shared CLI/API foundation — selected.** Establishes a common verification interface that can be used by developers, CI systems, and agents.

## Consequences

### Positive

- The same verification behavior can be invoked locally and in automation.
- CI/CD can enforce policies consistently.
- AI agents can use independent findings as feedback.
- The architecture is not tied to one coding agent.

### Trade-offs

- Integrations need consistent command and result contracts.
- CI and agent adapters require separate testing.
- Authentication and authorization become important when remote API capabilities are introduced.

## Security and quality implications

- CI jobs must use least-privilege permissions and avoid exposing secrets to untrusted pull-request code.
- Agent integrations must not receive authority to edit verification records or bypass quality gates.
- Treat agent-generated fixes and requests as untrusted changes that require a new verification run.
- Preserve the original run record when an agent changes code; each re-run creates a new traceable result.
- Use structured outputs rather than parsing informal agent prose as authoritative verification data.
