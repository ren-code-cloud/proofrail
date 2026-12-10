# ADR-003 — Plugin Execution Model

**Status:** Accepted  
**Decision date:** 2026-12-10

## Context

Verification plugins may contain defects, hang, produce malformed output, or execute untrusted code. Running all plugin logic inside the Core process would increase the risk that one plugin disrupts the entire application.

## Decision

Run plugins as **separate processes by default**. Use **containerized execution for higher-risk workloads**, according to policy and plugin trust level.

Proofrail Core remains responsible for:

- Scheduling and supervising plugin execution.
- Enforcing timeouts and cancellation.
- Validating plugin output.
- Recording execution status and evidence.
- Aggregating results and making the final quality-gate decision.

Plugins return findings and evidence. They do not decide whether the overall project is trusted.

## Alternatives considered

1. **In-process plugins.** Simple communication, but plugin faults and resource use share the Core process.
2. **Separate processes — selected default.** Provides a process boundary and supports supervision.
3. **Containerized plugins — selected for higher-risk workloads.** Adds stronger environment controls, with additional operational cost.

## Consequences

### Positive

- A plugin crash is less likely to crash Core.
- Timeouts, cancellation, and output capture can be managed centrally.
- Plugin execution can be isolated further when needed.

### Trade-offs

- Inter-process communication and lifecycle management are required.
- Process boundaries alone do not provide complete security isolation.
- Containerized execution adds resource and image-management complexity.

## Security and quality implications

- Validate every plugin request and response.
- Apply execution timeouts, output limits, and resource limits.
- Restrict filesystem and network access according to policy.
- Treat plugin output as untrusted input.
- Record plugin identity, version, execution status, and relevant environment information.
- Core—not the plugin—owns the final run status and quality-gate outcome.
