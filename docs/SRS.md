# VERITHEON — Software Requirements Specification (SRS)

**Document ID:** PR-SRS-001  
**Version:** 0.1  
**Status:** Draft  
**Date:** 2026-12-10  
**Product:** VERITHEON  
**Source document:** VERITHEON PRD v0.2  
**Product category:** AI Software Verification Infrastructure  
**Tagline:** Trust what you verify.

---

## Document purpose

This document translates the product direction in VERITHEON PRD v0.2 into system-level and software-level requirements that can be designed, implemented, tested, and reviewed.

The SRS defines expected system behavior and constraints. It does not claim that the system has been implemented, and it does not finalize every technology or deployment decision.

## 1. Introduction

### 1.1 Purpose

VERITHEON independently executes and evaluates verification checks against software projects and code changes. It coordinates established tools through a consistent plugin contract, collects execution evidence, evaluates quality policies, and returns results to developers, CI systems, and AI coding agents.

This SRS provides:

- Functional requirements with unique identifiers.
- External interface requirements.
- Data and state requirements.
- Security, reliability, and performance constraints.
- Verification and acceptance criteria.
- Traceability to the product requirements.

### 1.2 Product scope

The initial release is a local, standalone verification engine with a CLI. It will inspect a target project, load VERITHEON configuration, discover approved verification plugins, execute configured checks in a controlled environment, aggregate results, evaluate a quality gate, and generate reports.

The platform is intended to grow into an API-backed enterprise service with a dashboard, job queue, organization management, CI/CD integrations, and agent adapters.

### 1.3 Product objectives

1. Execute verification independently of the coding agent.
2. Normalize results from different verification tools.
3. Preserve evidence for every executed check.
4. Distinguish failure, execution error, skip, timeout, and incomplete execution.
5. Enforce configurable quality gates.
6. Detect suspicious changes to tests and verification configuration.
7. Support different target project stacks without coupling the core engine to one framework.
8. Keep critical requirements executable through tests, schemas, policies, and automated rules.

### 1.4 Definitions

| Term             | Definition                                                                     |
| ---------------- | ------------------------------------------------------------------------------ |
| Target project   | The repository or software project VERITHEON is asked to verify                |
| Verification run | One complete request to execute a configured set of checks                     |
| Plugin           | An approved extension that invokes a verification capability or tool           |
| Plugin execution | One execution of one plugin within a verification run                          |
| Suite            | A named verification capability or group of checks                             |
| Finding          | A normalized issue or observation reported by a plugin or VERITHEON rule       |
| Evidence         | Output, metadata, artifact, or reference supporting a result                   |
| Quality gate     | A policy decision based on required checks, findings, and evidence             |
| Test integrity   | Confidence that tests and test configuration have not been improperly weakened |
| Source revision  | The immutable revision identifier associated with a verification run           |
| Agent            | An AI coding assistant or automated client requesting verification             |

## 2. Overall system description

### 2.1 Product perspective

VERITHEON is a verification orchestration layer. It does not replace test frameworks, compilers, static analyzers, security scanners, or performance tools. It invokes approved tools, captures their outputs, maps their results to a common model, and evaluates them against policy.

The initial architecture should be a modular monolith with explicit module boundaries. The CLI and core engine are the first delivery focus. API, dashboard, distributed workers, and enterprise multi-tenancy are later capabilities.

### 2.2 User classes

| User class             | Primary capabilities                                                |
| ---------------------- | ------------------------------------------------------------------- |
| Developer              | Initialize configuration, run verification, inspect reports         |
| QA engineer            | Select suites, inspect failures, review test-integrity findings     |
| Engineering lead       | Define quality policies and required checks                         |
| CI/CD client           | Start runs and consume machine-readable outcomes                    |
| AI coding agent        | Request verification and consume structured findings                |
| Platform administrator | Manage approved plugins, policies, and access in the future service |

### 2.3 Operating environment

Initial target environment:

- Node.js runtime on supported Windows, macOS, and Linux versions.
- TypeScript source code.
- Local filesystem access limited to the selected project and VERITHEON artifact directory.
- Git repositories for revision and change inspection.
- Docker available when container-isolated execution is enabled.
- External verification tools installed locally or provisioned in an approved execution image.

Exact supported operating-system versions and minimum runtime versions must be fixed before the first public release.

### 2.4 Constraints and design principles

- The core engine must not depend directly on Vitest, ESLint, Semgrep, Playwright, or another specific verification tool.
- Plugins must use a versioned contract and runtime validation.
- Tool output and target-project content must be treated as untrusted input.
- Mandatory checks that are missing, skipped, timed out, or incomplete must never be silently treated as passed.
- An agent's self-reported result is not evidence of execution.
- A human approval must not silently rewrite a failed mandatory check as passed.
- Source-code comments are not a requirements-enforcement mechanism.
- Prefer clear names, small functions, explicit types, schemas, tests, and automated rules. Avoid comments that merely restate code behavior. Rare comments for non-obvious constraints or safety-critical workarounds may be accepted.
- Docker is an isolation mechanism, not by itself a complete security boundary.

### 2.5 Assumptions and dependencies

- The target project provides enough information for VERITHEON to identify its repository and configured commands.
- Git is available when change-aware verification is requested.
- Individual verification tools may have their own installation, licensing, runtime, and configuration requirements.
- Docker-based execution requires a functioning Docker-compatible runtime.
- Network access may be needed to install dependencies or retrieve approved tool images; such access must be explicit and restricted.
- Results depend on the quality and scope of the configured tests and tools. A passing run does not prove that software is defect-free.

## 3. System context and high-level workflow

### 3.1 Primary workflow

1. A developer or authorized client selects a target project.
2. VERITHEON validates the project path and configuration.
3. VERITHEON identifies the source revision and relevant change set when available.
4. VERITHEON resolves the requested suites and approved plugins.
5. VERITHEON evaluates prerequisites and execution permissions.
6. VERITHEON executes checks with configured timeouts and resource limits.
7. VERITHEON captures output, exit codes, timings, tool versions, and artifact references.
8. VERITHEON normalizes plugin results and findings.
9. VERITHEON evaluates test integrity and the configured quality policy.
10. VERITHEON generates a report and returns the final run outcome.

### 3.2 Run outcomes

The verification run must use one of the following terminal outcomes:

| Outcome        | Meaning                                                           |
| -------------- | ----------------------------------------------------------------- |
| `passed`       | All mandatory checks completed and the policy was satisfied       |
| `blocked`      | One or more policy conditions failed                              |
| `needs_review` | Automated checks completed but policy requires human judgment     |
| `incomplete`   | One or more mandatory checks did not produce a valid final result |

A run may have a non-terminal state while executing, such as `queued`, `running`, or `cancelling`.

### 3.3 Plugin execution statuses

Each plugin execution must use one of these statuses:

- `passed`
- `failed`
- `error`
- `skipped`
- `timeout`
- `cancelled`

The run-level outcome and plugin-level status are separate concepts. For example, a plugin can fail while the run remains active so other independent checks can finish.

## 4. Functional requirements

Priority meanings: **P0** = required for the first usable MVP; **P1** = required for the next major capability; **P2** = later or optional capability.

### 4.1 Project inspection and configuration

**FR-001 — Accept a target project (P0)**  
The system shall accept a local project path for verification.

Acceptance criteria:

- The path is normalized and validated.
- A missing, unreadable, or unsupported path produces a clear diagnostic.
- The system does not silently substitute another directory.
- The resolved project root is recorded in the run metadata.

**FR-002 — Inspect project metadata (P0)**  
The system shall inspect available project metadata needed to prepare verification.

Acceptance criteria:

- Git repository state and source revision are recorded when available.
- Common project manifests and configured scripts may be detected.
- Detection results identify their source and confidence.
- Detection does not execute arbitrary project scripts.

**FR-003 — Load and validate VERITHEON configuration (P0)**  
The system shall load a project-level configuration file and validate it against a versioned schema.

Acceptance criteria:

- Invalid configuration is rejected before plugin execution.
- Unknown required configuration keys produce diagnostics.
- Defaults are explicit and documented.
- Configuration schema version is recorded in the run.

**FR-004 — Initialize project configuration (P0)**  
The CLI shall provide an initialization command that creates a starter configuration.

Acceptance criteria:

- Existing files are not overwritten without explicit user approval.
- The generated configuration is schema-valid.
- The starter configuration includes a small, understandable set of checks.
- Initialization does not execute target-project code.

### 4.2 Plugin management and contracts

**FR-005 — Discover plugins (P0)**  
The system shall discover plugins from explicitly configured and approved locations.

Acceptance criteria:

- Every plugin has a stable identifier, version, and declared capabilities.
- Duplicate identifiers and incompatible versions are reported.
- Unapproved plugins are not executed.
- Discovery does not imply execution approval.

**FR-006 — Validate plugin metadata (P0)**  
The system shall validate plugin metadata and compatibility before execution.

Acceptance criteria:

- Required metadata is present.
- Plugin contract and schema versions are supported.
- Invalid metadata prevents execution and produces a diagnostic.

**FR-007 — Define a versioned plugin contract (P0)**  
The system shall expose a stable contract for plugin execution.

Minimum conceptual contract:

```typescript
type PluginExecutionStatus = "passed" | "failed" | "error" | "skipped" | "timeout" | "cancelled";

interface VerificationContext {
  runId: string;
  executionId: string;
  projectPath: string;
  sourceRevision?: string;
  configuration: unknown;
  signal: AbortSignal;
}

interface VerificationPlugin {
  id: string;
  version: string;
  contractVersion: string;
  execute(context: VerificationContext): Promise<VerificationResult>;
}
```

The production contract must additionally define input and output schemas, artifact references, diagnostics, cancellation behavior, compatibility rules, and exit-code mapping. The conceptual example above is not the final API.

Acceptance criteria:

- Plugin inputs and outputs are validated at runtime.
- A plugin cannot directly set the overall run outcome.
- Plugin output is treated as untrusted data.
- Contract changes are versioned and tested for compatibility.

**FR-008 — Approve and pin executable plugins (P0)**  
The system shall execute only plugins that satisfy the configured approval policy.

Acceptance criteria:

- Plugin identity and version are recorded.
- The configured source or package integrity metadata is recorded where available.
- Unapproved or incompatible plugins are rejected.
- Plugin registration and approval are auditable in the service edition.

### 4.3 Execution orchestration

**FR-009 — Create verification runs (P0)**  
The system shall create a unique run for each accepted verification request.

Acceptance criteria:

- Each run receives a unique identifier.
- The run records project, source revision when available, requested stage, suites, configuration version, and creation time.
- Invalid requests are rejected before execution.

**FR-010 — Execute requested plugins (P0)**  
The system shall execute each requested plugin and retain an individual execution record.

Acceptance criteria:

- Each execution has a unique identifier.
- Start time, completion time, duration, status, and exit information are captured.
- One plugin failure does not erase results from other independent plugins.
- Execution order and concurrency respect configured dependencies and resource limits.

**FR-011 — Enforce timeouts and cancellation (P0)**  
The system shall enforce per-plugin and overall-run timeouts and support cancellation.

Acceptance criteria:

- A timed-out execution receives `timeout`.
- A cancelled execution receives `cancelled`.
- Child processes are terminated according to the execution strategy.
- Cleanup is attempted after timeout, cancellation, and error.
- Timeout and cancellation events are included in evidence.

**FR-012 — Capture process output (P0)**  
The system shall capture standard output, standard error, exit code, command identity, duration, and tool version where available.

Acceptance criteria:

- Output is associated with the correct plugin execution.
- Output size limits are enforced.
- Sensitive values are redacted according to policy before report exposure.
- Truncated output is explicitly marked.

**FR-013 — Control execution concurrency (P0)**  
The system shall support bounded execution concurrency.

Acceptance criteria:

- A configurable maximum concurrency is enforced.
- Resource-intensive checks can declare resource requirements.
- Dependent checks do not start before prerequisites finish.
- Independent checks may run in parallel when safe.

### 4.4 Results, findings, and evidence

**FR-014 — Normalize plugin results (P0)**  
The system shall map plugin outputs into a common, versioned result model.

Acceptance criteria:

- Status values are validated.
- Findings preserve their originating plugin and execution identifiers.
- Invalid plugin output becomes an execution error, not a pass.
- Unknown fields are handled according to the contract version policy.

**FR-015 — Aggregate run results (P0)**  
The system shall produce a run summary containing every requested check.

Acceptance criteria:

- Passed, failed, errored, skipped, timed-out, and cancelled checks remain distinguishable.
- Missing results are represented explicitly.
- Partial results are retained if another execution fails.
- The aggregate result can be reproduced from stored execution records and policy version.

**FR-016 — Record evidence (P0)**  
The system shall record evidence supporting each execution and gate decision.

Minimum evidence metadata:

- Run and execution identifiers.
- Project identity and source revision when available.
- Plugin identifier, plugin version, and contract version.
- Tool name and version when available.
- Exact executable identity and argument vector, subject to secret redaction.
- Configuration fingerprint.
- Start and completion timestamps.
- Exit code and normalized status.
- Output and artifact references.
- Evidence integrity metadata where supported.

Acceptance criteria:

- Evidence is associated with its originating execution.
- Missing evidence is explicit.
- Evidence files are stored within an approved artifact directory.
- Sensitive data is not intentionally included in reports.

**FR-017 — Generate reports (P0)**  
The system shall generate JSON reports and a human-readable Markdown report.

Acceptance criteria:

- Reports include run identity, project, revision, requested suites, results, findings, evidence references, and quality gate outcome.
- JSON output follows a versioned schema.
- Report generation works for passed, blocked, needs-review, and incomplete runs.
- Report output does not misrepresent missing evidence as successful verification.

### 4.5 Quality policy and Trust Pyramid

**FR-018 — Evaluate quality policies (P0)**  
The system shall evaluate normalized results against a versioned quality policy.

Acceptance criteria:

- Policies can require specific checks.
- Policies can define severity thresholds and review requirements.
- Missing, skipped, timed-out, or errored mandatory checks cannot silently pass.
- The decision includes explicit reasons.
- The policy identity and version are recorded.

**FR-019 — Support explicit gate outcomes (P0)**  
The quality gate shall return `passed`, `blocked`, `needs_review`, or `incomplete`.

Acceptance criteria:

- A failed mandatory check results in `blocked`, unless a more specific incomplete condition applies.
- Missing or invalid mandatory evidence results in `incomplete`.
- A configured human approval requirement results in `needs_review` until resolved.
- Human approval does not erase the original check result.

**FR-020 — Map checks to Trust Pyramid layers (P1)**  
The system shall classify checks under the Trust Pyramid layers:

- Codebase.
- Static analysis.
- Verification.
- Prose and agent policy.
- Human review.

Acceptance criteria:

- Each check declares its layer or is assigned an explicit unknown/advisory classification.
- Reports show which layers were covered.
- Advisory checks are distinguishable from gate-enforced checks.

**FR-021 — Support risk-aware pipeline selection (P1)**  
The system shall support policies that select checks based on lifecycle stage, changed paths, and configured risk signals.

Acceptance criteria:

- The selection rationale is recorded.
- Required full-suite or scheduled checks can be configured to compensate for change-selection gaps.
- A skipped check caused by selection is not confused with a passed check.

### 4.6 Test integrity

**FR-022 — Inspect test-related changes (P0)**  
The system shall compare test files and verification configuration between the base and candidate revisions when change history is available.

Acceptance criteria:

- Added, modified, renamed, and deleted test files are identified.
- Changes to test scripts, coverage thresholds, exclusions, snapshots, mocks, fixtures, and test configuration are reported when detectable.
- The comparison records both revisions.
- If a base revision is unavailable, the limitation is reported.

**FR-023 — Detect test weakening signals (P0)**  
The system shall provide at least one initial automated rule for detecting suspicious test changes.

Initial signals may include:

- Test deletion.
- New unconditional skip or pending markers.
- Removal or reduction of assertions where detectable.
- Lowered coverage thresholds or expanded exclusions.
- Changes to test commands that omit required suites.

Acceptance criteria:

- Each finding identifies the changed file and line range when available.
- Each finding includes the rule identifier and evidence.
- Heuristic findings are labeled as signals, not definitive proof of intent.
- False-positive handling and human review are supported.

**FR-024 — Compare test inventory (P1)**  
The system shall compare test inventory and relevant coverage signals across revisions when compatible data is available.

Acceptance criteria:

- Baseline and candidate values are shown together.
- Missing baseline data is explicit.
- The system does not claim coverage proves test quality.

**FR-025 — Support mutation-testing integrations (P1)**  
The system shall support mutation testing through an approved plugin.

Acceptance criteria:

- Mutation tool, version, configuration, and score are recorded.
- Mutant counts and outcomes are reported where the tool exposes them.
- Mutation thresholds are configurable.
- Mutation results are not represented as a guarantee of correctness.

### 4.7 CLI and agent interfaces

**FR-026 — Provide CLI verification commands (P0)**  
The CLI shall provide commands to initialize configuration, list plugins, start verification, inspect runs, and generate reports.

Initial command concepts:

```bash
proofrail init
proofrail plugins list
proofrail verify --project ./my-project --stage pre-production
proofrail verify --suite unit
proofrail runs show <run-id>
proofrail report <run-id> --format markdown
```

Acceptance criteria:

- CLI help describes required arguments and options.
- Invalid arguments return actionable errors.
- Commands return documented process exit codes.
- CLI output supports human-readable and machine-readable modes.

**FR-027 — Return deterministic process exit codes (P0)**  
The CLI shall return a nonzero exit code when the run is blocked or incomplete.

Acceptance criteria:

- Exit-code mapping is documented and tested.
- A successful process launch is not confused with a passed verification run.
- Internal execution errors are distinguishable from policy failures.

**FR-028 — Provide machine-readable agent output (P0)**  
The CLI shall provide structured output suitable for automated clients.

Acceptance criteria:

- JSON output uses a versioned schema.
- Output contains the run identifier and gate outcome.
- Findings include stable identifiers and evidence references.
- The client cannot submit a value that overrides VERITHEON's recorded result.

**FR-029 — Provide an API for remote execution (P1)**  
The service edition shall expose a versioned API for projects, plugins, policies, and verification runs.

Acceptance criteria:

- Long-running runs are asynchronous.
- Run creation returns a run identifier.
- Clients can retrieve status and results separately.
- Authentication and authorization are required for protected operations.
- API errors use a documented error schema.

### 4.8 Audit and administration

**FR-030 — Record audit events (P1)**  
The service edition shall record security-relevant administrative and verification events.

Acceptance criteria:

- Plugin approval, policy changes, access changes, and run lifecycle events are recorded.
- Each event includes actor or system identity, timestamp, action, and target.
- Audit records are protected from ordinary project-level modification.

**FR-031 — Enforce role-based permissions (P1)**  
The service edition shall restrict sensitive operations by role.

Acceptance criteria:

- Plugin approval and policy modification require explicit permissions.
- Users cannot access projects or runs outside their authorized scope.
- Authorization failures are logged without exposing sensitive data.

## 5. External interface requirements

### 5.1 Command-line interface

The CLI is the primary interface for the initial MVP.

Required command groups:

| Command        | Purpose                              | Priority |
| -------------- | ------------------------------------ | -------- |
| `init`         | Create starter configuration         | P0       |
| `plugins list` | List discovered and approved plugins | P0       |
| `verify`       | Start a verification run             | P0       |
| `runs show`    | Display run status and summary       | P0       |
| `report`       | Generate JSON or Markdown report     | P0       |

CLI requirements:

- Commands must support `--help`.
- Paths containing spaces must be handled correctly.
- Arguments must be passed to child processes as argument arrays, not shell-interpolated strings.
- Machine-readable output must not be mixed with decorative terminal output on standard output.
- Diagnostics may be written to standard error.

### 5.2 Plugin interface

The plugin interface must be versioned and validated at runtime. The plugin contract must define:

- Stable plugin identity and version.
- Supported contract version.
- Declared capabilities and required permissions.
- Validated configuration schema.
- Execution context.
- Cancellation signal.
- Normalized result schema.
- Findings and evidence references.
- Timeout and error behavior.

The core engine owns run status and quality-gate evaluation. Plugins provide execution results; they do not decide whether the entire project is trusted.

### 5.3 Report interface

JSON reports are intended for agents and CI systems. Markdown reports are intended for human review.

Both formats must include:

- Report schema version.
- Run identifier.
- Project and revision information.
- Requested and completed checks.
- Execution statuses and timings.
- Findings and severity.
- Evidence references.
- Policy identity and quality-gate outcome.
- Warnings, limitations, and incomplete work.

### 5.4 Future HTTP API

Proposed API prefix: `/api/v1`.

| Method | Endpoint                          | Purpose                   | Priority |
| ------ | --------------------------------- | ------------------------- | -------- |
| POST   | `/projects`                       | Register project          | P1       |
| GET    | `/projects`                       | List authorized projects  | P1       |
| POST   | `/verification-runs`              | Create asynchronous run   | P1       |
| GET    | `/verification-runs/{id}`         | Get run status            | P1       |
| GET    | `/verification-runs/{id}/results` | Get results and findings  | P1       |
| GET    | `/plugins`                        | List approved plugins     | P1       |
| POST   | `/plugins`                        | Submit or register plugin | P1       |
| GET    | `/policies`                       | List policies             | P1       |
| POST   | `/policies`                       | Create policy             | P1       |

Exact request and response schemas are to be specified in the API design artifact.

## 6. Data requirements

### 6.1 Core logical entities

| Entity              | Purpose                                             | Initial persistence                                 |
| ------------------- | --------------------------------------------------- | --------------------------------------------------- |
| Project             | Target project identity and configuration reference | Local configuration and run metadata                |
| VerificationRun     | One complete verification request                   | Local run artifact                                  |
| Plugin              | Approved plugin metadata                            | Local registry/configuration                        |
| PluginExecution     | One plugin invocation                               | Local run artifact                                  |
| Finding             | Normalized issue or signal                          | Local run artifact                                  |
| QualityPolicy       | Rules for evaluating outcomes                       | Local configuration                                 |
| QualityGateResult   | Decision and reasons                                | Local run artifact                                  |
| Evidence            | Output and artifact metadata                        | Local artifact directory                            |
| AuditEvent          | Security-relevant action                            | Local log initially; persistent service store later |
| User / Organization | Service identities and tenant boundary              | Future service                                      |

### 6.2 Persistence strategy

The initial CLI MVP does not require a remote database. Local configuration and structured run artifacts are sufficient to validate the core engine.

For the future service edition, PostgreSQL is the proposed primary database for VERITHEON's own relational platform data. MongoDB and PostgreSQL may also be supported as target-project databases through verification adapters. These are separate concerns:

- **VERITHEON internal persistence:** proposed PostgreSQL.
- **Target application database verification:** MongoDB and PostgreSQL adapters.
- VERITHEON must not connect to a target project's production database by default.
- Database integration tests must use disposable, isolated test databases.
- The database technology used by a target project must not force VERITHEON's internal persistence technology to change.

The internal database decision and adapter scope must be recorded in an Architecture Decision Record before service implementation.

### 6.3 Data integrity

- Every run and plugin execution must have a unique identifier.
- Every finding must reference its source execution or VERITHEON rule.
- Every gate result must reference the policy version used.
- Evidence must not be silently overwritten by a later run.
- Configuration and report schemas must be versioned.
- Timestamps must use a consistent UTC representation.
- Secrets must not be stored in ordinary report fields or logs.

### 6.4 Evidence retention

Retention periods are not yet defined. The implementation must support configurable retention and safe cleanup without deleting active-run artifacts or breaking report references. Enterprise retention, legal hold, and archival requirements are deferred to service design.

## 7. Non-functional requirements

**NFR-001 — Security**  
Untrusted project code and plugins must execute with least privilege in an isolated environment appropriate to the deployment threat model.

**NFR-002 — Secret protection**  
Credentials and environment secrets must not be passed to plugins unless explicitly required and authorized. Logs and reports must redact configured secret patterns.

**NFR-003 — Reliability**  
A plugin failure must not erase completed results from other plugins. The system must preserve partial run evidence.

**NFR-004 — Determinism and traceability**  
A run must record the source revision, plugin and tool versions, configuration fingerprint, commands, timestamps, and results needed to understand what was executed.

**NFR-005 — Extensibility**  
New plugins must be addable without changing the core orchestration contract.

**NFR-006 — Maintainability**  
Core modules must have explicit responsibilities and stable interfaces. Tool-specific behavior must remain in adapters or plugins.

**NFR-007 — Portability**  
The CLI and core engine should support the agreed Windows, macOS, and Linux environments. Platform-specific behavior must be isolated and tested.

**NFR-008 — Observability**  
The system must expose structured logs and execution timing for runs and plugin executions.

**NFR-009 — Performance**  
The orchestrator must avoid unnecessary serial execution when checks are independent and resource limits allow parallel execution. Quantitative targets require baseline measurement.

**NFR-010 — Resource control**  
Executions must support time, CPU, memory, disk, output-size, and concurrency limits appropriate to the execution mode.

**NFR-011 — Usability**  
CLI errors must identify the failed operation and provide a practical next step without exposing secrets or internal stack traces by default.

**NFR-012 — Compatibility**  
Plugin, configuration, and report schemas must use explicit versions and compatibility rules.

**NFR-013 — Auditability**  
Service-level policy, plugin approval, and permission changes must be attributable to an actor or system identity.

**NFR-014 — Honest verification claims**  
A passing gate must be described as satisfying the configured policy for that run, not as proof that the software is defect-free.

Quantitative targets for execution throughput, maximum project size, report latency, service availability, and retention remain open pending measurement and deployment requirements.

## 8. Security requirements and threat controls

### 8.1 Trust boundaries

VERITHEON must treat the following as untrusted:

- Target project source code and scripts.
- Dependency lifecycle scripts.
- Plugin packages not explicitly approved.
- Tool standard output and standard error.
- Agent-provided text and claimed results.
- Repository configuration and test files.

### 8.2 Required controls

- Use executable allowlists and argument arrays.
- Avoid shell interpolation for untrusted values.
- Restrict filesystem access to approved project, temporary, and artifact paths.
- Deny network access by default for untrusted execution; add narrowly scoped allowlists when required.
- Apply CPU, memory, disk, process-count, output-size, and time limits.
- Do not mount host credentials, Docker sockets, or unrelated directories into untrusted jobs.
- Pin execution images and plugin versions where practical.
- Verify image and package provenance according to policy.
- Separate the control plane from the workload execution boundary.
- Redact secrets from logs and reports.
- Record security-relevant actions.
- Clean up temporary containers, processes, and files after execution.
- Do not treat Docker alone as a complete sandbox; use hardened runtime settings and consider stronger isolation for hostile workloads.

### 8.3 Database safety

- Never use a production database for automated integration tests by default.
- Use disposable test databases or containers.
- Use least-privilege test credentials.
- Avoid destructive commands against configured external database endpoints.
- Require explicit configuration and approval for any non-disposable database target.
- Ensure cleanup is scoped to resources created by the current test run.

## 9. Verification and test requirements for VERITHEON itself

VERITHEON must be tested as a product, not only used to test other projects.

### 9.1 Required test layers

| Layer              | Purpose                                                                      | Initial approach                        |
| ------------------ | ---------------------------------------------------------------------------- | --------------------------------------- |
| Unit               | Validate individual functions and policies                                   | Vitest                                  |
| Component / module | Validate module boundaries and contracts                                     | Vitest                                  |
| Integration        | Validate orchestrator, registry, runner, and storage interactions            | Vitest with controlled fixtures         |
| Contract           | Validate plugin and report schemas                                           | Zod schema tests and contract fixtures  |
| End-to-end         | Validate CLI workflows                                                       | Spawn CLI against fixture projects      |
| Security           | Validate command construction, path restrictions, redaction, and permissions | Automated security tests and Semgrep    |
| Mutation           | Evaluate whether tests detect logic changes                                  | Stryker, later milestone                |
| Performance        | Measure concurrent execution and aggregation overhead                        | k6 for API; dedicated runner benchmarks |
| Compatibility      | Validate supported operating systems and Node versions                       | CI matrix                               |

### 9.2 Required test scenarios

The MVP test suite must include, at minimum:

1. A plugin passes and produces a valid result.
2. A plugin reports a test failure.
3. A plugin throws an exception.
4. A plugin returns malformed output.
5. A plugin exceeds its timeout.
6. A plugin is cancelled.
7. One plugin fails while another completes successfully.
8. A required plugin is missing.
9. A required check is skipped.
10. A required check returns an execution error.
11. A quality policy blocks a critical finding.
12. A quality policy requires human review.
13. A report is generated for an incomplete run.
14. A deleted test file is detected when a valid base revision exists.
15. A changed coverage threshold is detected.
16. Secret-like values are redacted from captured output.
17. Paths containing spaces are handled correctly.
18. Untrusted arguments cannot escape the configured execution boundary.
19. The CLI returns the expected exit code for each gate outcome.
20. A plugin cannot override the run-level quality-gate decision.

### 9.3 Test integrity for VERITHEON's own repository

- Tests for the quality gate, execution runner, plugin validation, and security boundary are protected by repository policy.
- Changes that delete or materially weaken protected tests must be reported in CI.
- Coverage thresholds and required test commands must be centrally configured.
- CI must run the required checks on pull requests and protected branches.
- Test modifications must be reviewed as carefully as production-code modifications.
- No test suite may be made optional merely to obtain a green pipeline without an approved policy change.

## 10. Initial verification pipeline

The initial VERITHEON development pipeline should run these stages:

1. **Repository and change inspection:** validate the checkout, source revision, and changed paths.
2. **Formatting and lint:** enforce formatting and code-quality rules.
3. **Type checking:** run the TypeScript compiler in check mode.
4. **Unit and module tests:** execute the fast deterministic test suites.
5. **Test-integrity inspection:** identify removed tests and weakened verification configuration.
6. **Integration tests:** verify core modules and plugin contracts.
7. **Build:** produce the distributable CLI or package.
8. **Security checks:** scan dependencies, secrets, and source patterns.
9. **Quality gate:** evaluate mandatory checks and evidence completeness.
10. **Human review:** require approval for protected policy or test changes.

The exact tool commands and thresholds belong in the repository's CI configuration and implementation plan. The pipeline must not rely on comments in source code as a substitute for executable checks.

## 11. Proposed technology mapping

These technologies are proposals from the PRD and must be confirmed through architecture decisions and implementation spikes.

| Area                     | Proposed technology            | Intended responsibility                    |
| ------------------------ | ------------------------------ | ------------------------------------------ |
| Language                 | TypeScript                     | Application and plugin implementation      |
| Runtime                  | Node.js                        | Execute VERITHEON                          |
| API                      | Fastify                        | Future HTTP service                        |
| CLI                      | Commander.js                   | Local developer and agent interface        |
| Dashboard                | React + TypeScript             | Future user interface                      |
| Internal database        | PostgreSQL                     | Future VERITHEON service data              |
| Target database adapters | MongoDB and PostgreSQL         | Verify projects using these databases      |
| Queue                    | Redis + BullMQ                 | Future asynchronous distributed jobs       |
| Validation               | Zod                            | Runtime validation of config and contracts |
| ORM                      | Prisma, where suitable         | Database access in service edition         |
| Unit testing             | Vitest                         | VERITHEON unit and module tests            |
| Browser testing          | Playwright                     | Browser-based verification                 |
| Static security analysis | Semgrep                        | Source security rules                      |
| Performance testing      | k6                             | API and service load tests                 |
| Mutation testing         | Stryker                        | Test-suite effectiveness                   |
| CI/CD                    | GitHub Actions                 | Automated build and verification           |
| Execution isolation      | Docker, hardened configuration | Controlled workload execution              |

Prisma's supported database features and migration behavior differ between PostgreSQL and MongoDB. The internal platform database and target-project database adapters must therefore remain separate architectural concerns. Do not assume a single ORM abstraction will cover every target database workflow.

## 12. MVP boundary and release acceptance

### 12.1 MVP includes

- Local CLI.
- Project initialization and configuration validation.
- Project inspection sufficient for local verification.
- Versioned plugin contract and local approved-plugin registry.
- Controlled execution runner with timeouts and output capture.
- At least two independent verification plugins.
- Result normalization and aggregation.
- Basic policy-based quality gate.
- JSON report generation and basic Markdown report.
- At least one automated test-integrity rule.
- Tests for VERITHEON's core behavior.

### 12.2 MVP excludes

- Multi-tenant enterprise service.
- Production dashboard and organization administration.
- Distributed execution workers.
- Remote plugin marketplace.
- Full Codex and Claude Code adapters.
- Production observability and chaos engineering.
- Automatic source-code repair.
- Universal support for every language, framework, or database.

### 12.3 MVP acceptance checklist

- [ ] User can initialize a valid VERITHEON configuration.
- [ ] CLI can inspect a target project without executing arbitrary scripts during inspection.
- [ ] Approved plugins can be discovered and validated.
- [ ] At least two independent plugins can execute.
- [ ] Standard output, standard error, exit code, duration, and status are captured.
- [ ] Timeouts and cancellation are handled.
- [ ] Failed assertions and execution errors are distinguishable.
- [ ] Partial results are preserved.
- [ ] Missing or skipped required checks cannot pass silently.
- [ ] Quality gate returns an explicit outcome and reasons.
- [ ] JSON and Markdown reports are generated.
- [ ] At least one test-integrity rule detects a suspicious test change.
- [ ] CLI exit codes match the documented outcome mapping.
- [ ] Core modules have unit and integration tests.
- [ ] Security tests cover command execution and path restrictions.
- [ ] No agent-provided claim can override VERITHEON's independently recorded result.

## 13. Traceability to PRD v0.2

| PRD area                              | SRS coverage                         |
| ------------------------------------- | ------------------------------------ |
| Product vision and principles         | Sections 1–2                         |
| Product structure and lifecycle       | Sections 2–3 and 10                  |
| Trust Pyramid                         | FR-020, FR-021, Section 10           |
| Comment-light executable requirements | Sections 2.4, 9, 10                  |
| Test integrity and anti-test-removal  | FR-022 through FR-025, Sections 9–10 |
| Plugin contract and orchestration     | FR-005 through FR-013                |
| Results, evidence, and reports        | FR-014 through FR-017                |
| Quality gate                          | FR-018 and FR-019                    |
| CLI and agent integration             | FR-026 through FR-029                |
| Audit and enterprise access           | FR-030 and FR-031                    |
| Technical architecture and stack      | Sections 2, 6, and 11                |
| Security                              | Section 8                            |
| MVP and acceptance criteria           | Section 12                           |

## 14. Open decisions

The following decisions remain open and must not be treated as finalized by this SRS:

1. **Repository strategy:** monorepo or multiple repositories.
2. **Execution strategy:** local-first, Docker-first, or hybrid.
3. **MVP isolation boundary:** which checks can run locally and which require containers.
4. **Internal persistence timing:** local artifacts first or PostgreSQL during the first service milestone.
5. **Target database verification:** scope and implementation details for MongoDB and PostgreSQL adapters.
6. **Plugin distribution:** local plugins first or remote catalog.
7. **Agent integration:** CLI-first, API-first, or both.
8. **Operating-system support:** exact supported versions and CI matrix.
9. **Evidence retention:** defaults, size limits, and enterprise policies.
10. **License:** private, MIT, or Apache 2.0.
11. **Quantitative NFRs:** concurrency, performance, availability, and maximum artifact sizes.
12. **Plugin trust model:** signing, provenance, review, and update policy.

Each decision should be recorded in an Architecture Decision Record (ADR) with context, options, decision, consequences, and status.

## 15. Recommended next engineering artifacts

After reviewing this SRS, produce these artifacts in order:

1. **ADR set:** decide repository structure, execution isolation, persistence strategy, and plugin trust model.
2. **Architecture Design Document:** define modules, dependency directions, process boundaries, and execution lifecycle.
3. **Plugin Contract Specification:** finalize TypeScript types, Zod schemas, result model, and compatibility policy.
4. **M1 Implementation Plan:** break the core engine into small tasks with dependencies and test requirements.
5. **Repository and CI blueprint:** define folder structure, branch checks, test pipeline, security scans, and protected test rules.

---

**End of VERITHEON SRS v0.1**
