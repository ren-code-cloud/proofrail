# VERITHEON Architecture Decision Records

Architecture Decision Records (ADRs) document significant architectural choices: the context that prompted the decision, the option selected, the alternatives considered, and the consequences — including security and quality implications. Maintaining ADRs gives VERITHEON a durable, reviewable record of why the architecture is shaped the way it is, prevents settled decisions from being relitigated without new evidence, and provides traceability from requirements and implementation back to the decisions they must honor.

These ADRs were split from `Proofrail_ADR_v1.0.md` (the authoritative ADR collection, retained at the repository root). Each ADR below preserves the status, decision date, rationale, alternatives, consequences, and security implications recorded there.

Accepted ADRs document architectural direction and should only be superseded through a new ADR. Do not edit an accepted ADR to reverse its decision; record a superseding ADR instead.

Future extensions described in these ADRs are not automatically MVP commitments. Items explicitly described as future extensions remain outside the initial implementation scope unless separately approved.

## Index

| ADR                                               | Title                                            | Status   | Decision                                                               |
| ------------------------------------------------- | ------------------------------------------------ | -------- | ---------------------------------------------------------------------- |
| [ADR-001](ADR-001-monorepo.md)                    | Repository Structure                             | Accepted | Monorepo                                                               |
| [ADR-002](ADR-002-execution-strategy.md)          | Verification Execution Strategy                  | Accepted | Hybrid: local and isolated execution                                   |
| [ADR-003](ADR-003-plugin-execution.md)            | Plugin Execution Model                           | Accepted | Separate processes by default; containers for higher-risk workloads    |
| [ADR-004](ADR-004-plugin-trust.md)                | Plugin Trust and Installation Policy             | Accepted | Official plugins by default; explicit approval for third-party plugins |
| [ADR-005](ADR-005-data-storage.md)                | Data Storage Strategy                            | Accepted | Hybrid local-file and hosted-platform storage                          |
| [ADR-006](ADR-006-configuration-and-discovery.md) | Project Configuration and Verification Discovery | Accepted | YAML, automatic inspection, built-in profiles, and customization       |
| [ADR-007](ADR-007-verification-profiles.md)       | Default Verification Profile                     | Accepted | Standard                                                               |
| [ADR-008](ADR-008-plugin-contracts.md)            | Plugin SDK and Contract Versioning               | Accepted | Versioned TypeScript SDK with runtime validation                       |
| [ADR-009](ADR-009-evidence-integrity.md)          | Evidence and Report Integrity                    | Accepted | Tamper-evident evidence using cryptographic hashes                     |
| [ADR-010](ADR-010-integrations.md)                | CI/CD and AI Agent Integration Strategy          | Accepted | Shared CLI/API foundation for CI/CD and AI agents                      |

| [ADR-011](ADR-011-tooling-baseline.md)               | Tooling Baseline                                 | Accepted | pnpm, Node.js >=26, license deferred (private), Linux + Windows CI   |
| [ADR-012](ADR-012-plugin-sdk-manifest-and-registry.md) | Plugin SDK and Registry Boundaries             | Accepted | Separate leaf Plugin SDK and in-memory Registry; first-party trust default for bundled plugins, explicit user/org approval for third-party plugins |
| [ADR-013](ADR-013-veritheon-rebrand.md)             | Product Rebrand to VERITHEON                   | Accepted | Phased rename to VERITHEON with backward-compatible transition; historical records preserved |

ADR-001 through ADR-010 were made on 2026-12-10. ADR-011 was added during M1. ADR-012 was added for M3 (Plugin SDK and Registry). ADR-013 was added for the Proofrail → VERITHEON rebrand.

## Cross-decision principles

The following principles apply across these decisions:

1. **Independent verification:** An AI agent cannot declare its own code verified. VERITHEON independently executes configured checks and evaluates their results.
2. **Evidence-backed outcomes:** A quality-gate result must be supported by recorded execution results and evidence.
3. **Explicit policy:** Required checks and execution restrictions must be explicit and auditable.
4. **No silent success:** Missing, skipped, errored, timed-out, cancelled, or incomplete required checks must not silently pass.
5. **Core owns the gate:** Plugins and agents provide findings and evidence; VERITHEON Core evaluates the overall quality gate.
6. **Security by boundaries:** Plugin approval, process separation, container restrictions, least privilege, and input validation work together. No single mechanism is treated as sufficient by itself.
7. **Reproducibility:** Record the plugin versions, policy/configuration versions, execution mode, and relevant environment metadata for each run.
8. **Honest assurance:** A passed run means the configured policy was satisfied for that run. It does not prove that software is completely free of defects.

## Implementation note

These ADRs record the accepted initial direction. Before implementation, translate each decision into:

- Traceable requirements in the SRS.
- Specific implementation tasks and acceptance criteria.
- Tests that verify the decision is enforced.
- Additional ADRs only when a new material architectural decision is needed.

Do not treat future extensions in these ADRs as MVP commitments.
