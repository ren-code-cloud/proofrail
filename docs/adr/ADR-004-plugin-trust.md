# ADR-004 — Plugin Trust and Installation Policy

**Status:** Accepted  
**Decision date:** 2026-12-10

## Context

Plugins can execute code and access project files or other resources. Unrestricted plugin installation would expose developers and organizations to supply-chain and execution risks.

## Decision

Use an **official-plugin baseline with explicit approval for third-party plugins**.

For the MVP:

- Provide first-party plugins maintained by Proofrail.
- Require explicit user or administrator approval before third-party plugins execute.
- Pin plugin versions.
- Validate plugin manifests and SDK compatibility.
- Record plugin identity and version in every verification run and report.

For the future enterprise edition, plan for:

- Publisher identity verification.
- Plugin signatures and provenance.
- Organization-level plugin allowlists and policies.

A plugin being present or discoverable does not mean it is approved to execute.

## Alternatives considered

1. **Open installation.** Flexible, but permits unreviewed code to execute.
2. **Allowlisted plugins — selected MVP policy.** Requires explicit approval and provides a clear trust decision.
3. **Verified registry — future extension.** Adds publisher verification and provenance, but requires registry and identity infrastructure.

## Consequences

### Positive

- Plugin execution is an explicit trust decision.
- Pinned versions improve reproducibility.
- Run records can identify exactly which plugin version produced evidence.

### Trade-offs

- Third-party plugin onboarding requires an approval step.
- Maintaining an official plugin set creates an ongoing compatibility and security responsibility.
- Publisher verification and signatures require additional infrastructure.

## Security and quality implications

- Do not execute a plugin solely because it appears in a project configuration or registry.
- Validate manifests, compatibility, and declared capabilities before execution.
- Pin versions and avoid silently updating executable plugins.
- Record the approved plugin identity and version used for each run.
- Treat registry metadata and plugin-provided descriptions as untrusted data.
