# ADR-002 — Verification Execution Strategy

**Status:** Accepted  
**Decision date:** 2026-12-10

## Context

Proofrail must execute verification tools against software projects. Developers need fast local feedback, while CI and untrusted code require more controlled execution environments.

A single execution mode may not satisfy both needs.

## Decision

Use a **hybrid execution strategy**:

- **Local execution:** Available for fast developer feedback and trusted local workflows.
- **Isolated execution:** Use Docker-based execution where stronger environment control is needed, including CI and higher-risk workloads.
- **Future extension:** Support hardened remote execution workers for the hosted platform.

Proofrail should select or require an execution mode according to the configured policy and workload risk. It must not silently downgrade from a required isolated mode to local execution.

## Alternatives considered

1. **Local-first only.** Simple and fast, but provides weaker isolation and more host-environment variability.
2. **Docker-first only.** Improves environment consistency and isolation, but adds setup and operational overhead to every workflow.
3. **Hybrid — selected.** Supports fast local workflows and controlled execution when needed.

## Consequences

### Positive

- Developers can get quick feedback without requiring containers for every task.
- CI and higher-risk workloads can use more controlled environments.
- The architecture can evolve toward remote workers.

### Trade-offs

- Proofrail must maintain and test more than one execution path.
- Results may differ between local and containerized environments unless execution metadata is recorded.
- Container setup, image management, and resource controls add complexity.

## Security and quality implications

- Docker is an isolation layer, **not a complete security boundary**.
- Apply resource, time, output, filesystem, and network restrictions.
- Use allowlisted executables and argument arrays; do not build shell commands through unsafe string interpolation.
- Do not expose host secrets or unrestricted host mounts to untrusted jobs.
- Record execution mode and relevant environment metadata with each run.
- A policy-required isolated run that cannot obtain isolation must be blocked or marked incomplete, not silently run locally.
