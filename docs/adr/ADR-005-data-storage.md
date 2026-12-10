# ADR-005 — Data Storage Strategy

**Status:** Accepted  
**Decision date:** 2026-12-10

## Context

The initial CLI needs a lightweight way to store configuration, reports, and evidence. The future hosted platform will need durable relational records for organizations, projects, policies, verification runs, findings, and audit history.

The databases used by applications being verified are a separate concern from Proofrail's own persistence.

## Decision

Use **hybrid storage**.

### CLI MVP

- YAML project configuration.
- JSON structured verification results.
- Markdown human-readable reports.
- Local artifact directories for logs and evidence.

### Future hosted platform

- PostgreSQL for relational platform data such as users, organizations, projects, policies, runs, findings, and audit records.
- Object storage for larger evidence artifacts.
- Redis and BullMQ for asynchronous job processing if and when the hosted workload requires them.

### Target application databases

Support MongoDB and PostgreSQL as target databases through verification adapters or test-service integrations. These are databases used by applications under test; they are not automatically Proofrail's internal databases.

Database integration tests should use disposable, isolated test databases and must not connect to production by default.

## Alternatives considered

1. **File-based only.** Appropriate for a local CLI, but insufficient as the only persistence model for a multi-user hosted platform.
2. **PostgreSQL from the beginning.** Provides relational persistence early, but adds service setup and operational requirements to the CLI MVP.
3. **Hybrid — selected.** Keeps the MVP lightweight while providing a path to hosted persistence.

## Consequences

### Positive

- The CLI can work locally without requiring a database server.
- The hosted platform has a clear relational persistence direction.
- Large evidence artifacts can be stored separately from relational metadata.
- Target database support remains independent of Proofrail's internal storage.

### Trade-offs

- Local and hosted persistence paths must maintain consistent data semantics.
- Migration and portability requirements need to be designed before hosted persistence is implemented.
- Object storage and queue infrastructure are future operational responsibilities.

## Security and quality implications

- Never connect to a production target database by default.
- Use disposable test databases and least-privilege credentials.
- Redact secrets from logs, reports, and evidence.
- Define retention and deletion policies before hosted evidence storage is released.
- Keep database credentials out of committed configuration files.
