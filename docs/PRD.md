# Proofrail --- Product Requirements Document (PRD)

**Document version:** 0.2\
**Status:** Draft --- expanded with Trust Pyramid and test-integrity requirements\
**Product name:** Proofrail\
**Product category:** AI Software Verification Infrastructure\
**Brand personality:** Enterprise\
**Product scope:** Extensible software verification platform\
**Proposed tagline:** Trust what you verify.

---

## 1. Executive Summary

Proofrail is an extensible software verification platform that
independently evaluates code changes, orchestrates automated quality
checks, and provides evidence-based results for human developers and AI
coding agents.

AI coding agents can generate and modify software quickly, but generated
code may contain defects, security vulnerabilities, regressions,
incomplete tests, or violations of project conventions. Proofrail
addresses this problem by providing a consistent verification layer
between code generation and code acceptance.

Proofrail does not replace established testing and analysis tools. It
orchestrates them through a common plugin interface, standardizes their
results, applies configurable quality policies, and produces traceable
verification reports.

**Core principle:** No code change should be considered verified without
independently collected evidence.

## 2. Product Vision

Build a trusted verification infrastructure that works across AI coding
agents, programming languages, repositories, and testing frameworks.

### 2.1 Product objectives

1.  Automate software verification across the development lifecycle.
2.  Integrate with multiple AI coding agents and CI/CD systems.
3.  Provide reusable, independently versioned verification plugins.
4.  Detect defects before deployment wherever practical.
5.  Enforce configurable quality gates.
6.  Produce traceable reports and supporting evidence.
7.  Extend toward deployment validation and production observability.

### 2.2 Product principles

- **Independent verification:** Agents cannot declare their own work
  verified.
- **Evidence-based outcomes:** Results must be grounded in actual tool
  execution and recorded evidence.
- **Extensibility:** New verification capabilities should be added
  through plugins.
- **Security by design:** Code and plugins execute with explicit,
  restricted permissions.
- **Transparent status:** Passed, failed, errored, skipped, timed out,
  and incomplete checks must remain distinguishable.
- **Tool interoperability:** Reuse established testing and analysis
  tools rather than reimplementing them unnecessarily.
- **Human accountability:** Proofrail informs engineering decisions;
  it does not guarantee defect-free software.
- **Executable documentation:** Critical requirements and invariants
  should be represented by tests, types, schemas, policies, and
  machine-enforced rules rather than relying on source-code comments.
- **Test integrity:** Verification must check not only application
  behavior but also whether the tests themselves remain meaningful
  and have not been weakened or removed to obtain a passing result.

## 3. Problem Statement

AI-generated code can introduce:

- Incorrect business logic.
- Broken application functionality.
- Security vulnerabilities.
- Unhandled edge cases.
- Performance regressions.
- Architectural and style violations.
- Incomplete or ineffective tests.
- Changes that break previously working features.

Traditional testing and code-quality tools address many of these
concerns, but engineering teams often need to configure, execute,
interpret, and combine multiple tools independently.

Proofrail aims to unify verification execution, result normalization,
policy evaluation, and agent feedback into one platform.

## 4. Target Users and Stakeholders

---

User / stakeholder Primary need

---

Software engineers Verify code changes before
accepting them

QA engineers Coordinate repeatable verification
suites

Engineering leads Define and enforce quality policies

AI coding agent developers Integrate independent verification
into agent workflows

Engineering managers Understand quality trends and
verification outcomes

Platform / DevOps engineers Integrate verification into CI/CD
and controlled environments
-----------------------------------------------------------------------

## 5. Product Scope

### 5.1 In scope

- Standalone CLI for initiating verification.
- Core orchestration engine.
- Plugin registry and plugin contract.
- Execution engine with timeouts and structured results.
- Pre-production verification suites.
- Configurable quality gates.
- JSON and Markdown reporting.
- AI agent integration adapters.
- CI/CD integration.
- Evidence and audit metadata.
- Future enterprise dashboard and organization management.
- Future deployment and production verification capabilities.

### 5.2 Out of scope for the initial MVP

- Building a new general-purpose test framework.
- Replacing Vitest, Playwright, Semgrep, k6, or similar tools.
- Automatically modifying application source code as part of
  verification.
- Guaranteeing that software is free of defects.
- Full production observability and chaos engineering.
- Multi-tenant enterprise administration before the core engine is
  validated.

## 6. Product Structure

Proofrail is organized into four product areas.

### 6.1 Proofrail Core

Responsible for: - Verification orchestration. - Plugin discovery and
registration. - Execution coordination. - Result aggregation. - Quality
gate evaluation. - Common configuration and interfaces.

### 6.2 Proofrail Agents

Responsible for integrations with: - OpenAI Codex. - Claude Code. -
Other compatible coding agents. - Custom agent clients through the CLI
or API.

### 6.3 Proofrail Suites

Provides verification capabilities through plugins: - Code quality and
linting. - Unit and integration testing. - Browser and acceptance
testing. - Security analysis. - Dependency analysis. - Performance and
mutation testing. - Organization-specific checks.

### 6.4 Proofrail Insights

Responsible for: - Verification reports. - Execution history. - Quality
trends. - Findings and evidence. - Future dashboards and analytics.

## 7. Verification Lifecycle

Proofrail's long-term scope covers four lifecycle stages.

### 7.1 Stage 1 --- Pre-production

The initial product priority.

Candidate verification capabilities:

---

Capability Purpose

---

Unit testing Verify individual functions and
modules

Integration testing Verify interactions between
components

Functional testing Verify feature behavior

Component testing Verify individual UI or software
components

Regression testing Detect previously working behavior
that has broken

Acceptance testing Verify agreed acceptance criteria

Static analysis Identify issues without executing
the application

Linting Enforce code conventions and detect
common problems

Type checking Detect type-related errors

Security scanning Identify potential security
weaknesses

Dependency analysis Identify vulnerable or problematic
dependencies

Mutation testing Evaluate whether tests detect
deliberately introduced defects

Fuzz testing Explore behavior with unexpected
inputs

Property-based testing Verify general properties across
generated inputs

Performance testing Evaluate response time and resource
behavior

Contract testing Verify service and API agreements

Smoke testing Verify essential functionality

UI/UX testing Verify interface behavior and
usability criteria
-----------------------------------------------------------------------

Formal verification, threat modeling, penetration testing, and usability
testing may be supported through specialized integrations or later
modules. They should not be represented as fully automated capabilities
without defining the relevant method and evidence.

### 7.2 Stage 2 --- Deployment

Candidate capabilities: - Deployment verification. - Configuration
testing. - Environment validation. - Load testing. - Shadow testing. -
Soak testing.

### 7.3 Stage 3 --- Release

Candidate capabilities: - Canary verification. - Feature-flag
validation. - Traffic-shaping checks. - Release monitoring. - Rollback
validation.

### 7.4 Stage 4 --- Post-release

Candidate capabilities: - Application monitoring. - Error tracking. -
Distributed tracing. - Log analysis. - Real-user monitoring. - A/B
testing. - Chaos engineering. - Performance profiling. - Security
auditing.

The lifecycle list is a product capability map, not a claim that every
capability will be delivered in the MVP.

## 7.5 Trust Pyramid

Proofrail shall use the Trust Pyramid as a guiding model for building
confidence in AI-assisted software changes. The pyramid is ordered from
broad foundational practices to increasingly focused and human-dependent
review. Lower layers should provide repeatable, scalable checks; higher
layers should handle cases that cannot be established reliably through
automation alone.

The diagram's downward cost arrow indicates that the narrower upper
layers generally require more focused effort and human attention. It is
a conceptual model, not a strict cost formula.

| Layer           | Meaning                                                         | Proofrail responsibilities                                                                             |
| --------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Codebase        | Good API design, architecture, refactoring, and maintainability | Architecture rules, dependency boundaries, project conventions, maintainability checks                 |
| Static analysis | Linting, types, compilers, and static checks                    | Lint, formatting, type checking, compilation, static analysis, dependency and secret scanning          |
| Verification    | Formal and runtime verification                                 | Unit, integration, contract, regression, acceptance, property-based, fuzz, mutation, and runtime tests |
| Prose           | Rules, skills, and agent instructions                           | Versioned agent policies, repository instructions, task constraints, and policy validation             |
| Human review    | Human judgment                                                  | Risk-based review queues, evidence summaries, approvals, and explicit review requirements              |

### 7.5.1 Trust Pyramid operating rules

1. Proofrail should run inexpensive, deterministic checks early and
   reserve expensive checks for the appropriate risk level or pipeline
   stage.
2. A higher layer must not be treated as a substitute for a failed lower
   layer. Human approval cannot silently convert failed mandatory tests
   into passed tests.
3. Each layer must produce traceable results or explicitly state that it
   is advisory and has no gate effect.
4. The required layers and checks must be configurable by project,
   branch, change risk, and lifecycle stage.
5. Passing all configured checks means the change satisfied the defined
   policy for that run. It does not prove the software is defect-free.

### 7.5.2 Codebase-level controls

Proofrail should support checks for:

- Architecture and dependency boundaries.
- Public API and module contracts.
- Circular dependencies and forbidden imports.
- Complexity and maintainability thresholds.
- Duplicate or dead code where supported by reliable tooling.
- Repository conventions and required project structure.

These checks should be expressed through executable rules, configuration,
static analysis, or tests wherever practical.

### 7.5.3 Prose and agent-policy controls

Agent instructions remain useful context, but they are not proof. Proofrail
should support versioned project policies and agent instruction files,
then validate critical requirements independently through executable
checks. If an instruction says that an API must remain backward
compatible, for example, the pipeline should run contract or compatibility
tests rather than trusting the instruction alone.

## 7.6 Comment-Light, Executable-Requirement Engineering Standard

Proofrail's own codebase and recommended project templates should favor
self-documenting code and executable specifications.

**Default coding standard:**

- Do not add explanatory comments that merely restate what the code does.
- Prefer clear names, small functions, explicit types, schemas, and
  readable module boundaries.
- Represent business rules and invariants as tests or validation rules.
- Represent API contracts as schemas and contract tests.
- Represent architectural constraints as automated architecture tests
  or static-analysis rules.
- Represent security requirements as executable policy checks and
  security tests.
- Keep required operational documentation in maintained Markdown,
  configuration, or generated reference material rather than relying on
  comments embedded in implementation files.

This is a default, not an absolute prohibition on every comment. A
short comment may be justified for a non-obvious external constraint,
workaround, or safety-critical reason that cannot be expressed clearly
in code or tests. Such exceptions should be rare and reviewed.

**Important:** Comments are not an enforcement mechanism. Proofrail must
not assume that comments will survive AI edits, nor treat their presence
as evidence that a requirement is satisfied.

## 7.7 Test Integrity and Anti-Test-Removal Controls

AI agents may unintentionally or deliberately weaken the verification
suite while changing application code. Proofrail must therefore evaluate
the integrity of the tests as part of verification.

Required capabilities:

1. Detect deleted, skipped, disabled, or materially modified tests in a
   change set.
2. Identify changes to test configuration, coverage exclusions,
   snapshots, mocks, fixtures, and quality thresholds.
3. Flag broad assertions, empty tests, unconditional passes, excessive
   mocking, and tests that do not exercise the intended behavior where
   reliable detection is possible.
4. Compare test inventory and relevant coverage signals against the
   base revision.
5. Support mutation testing to measure whether tests detect injected
   behavioral changes.
6. Require new or changed behavior to have relevant tests according to
   project policy.
7. Preserve test-run evidence, including the exact command, tool version,
   revision, configuration, exit code, duration, and artifact references.
8. Prevent an AI agent from marking a test as trusted or overriding its
   result.

A deleted or weakened test is not automatically malicious. Proofrail
should report the change, its rationale if supplied, and the policy
decision. Protected test paths and mandatory human approval should be
configurable.

### 7.7.1 Test-integrity signals

Candidate signals include:

- Test files deleted or reduced substantially.
- Test cases changed from assertions to setup-only execution.
- Assertions removed or weakened.
- Tests changed to unconditional skips or pending states.
- Coverage thresholds lowered or exclusions expanded.
- Snapshot updates that remove expected behavior.
- Mock behavior changed to bypass the system under test.
- Mutation score or mutation kill rate regresses.
- Required suites are missing, skipped, or not executed.

Automated heuristics can produce false positives. Findings should include
the exact changed file and line ranges, the detection rule, and supporting
evidence. High-impact policy decisions may require human review.

## 7.8 Recommended Verification Pipeline

Proofrail should provide a staged pipeline that maps to the Trust Pyramid.
The exact tools and thresholds remain configurable.

```mermaid
flowchart TD
    A[Code change / AI agent output] --> B[Change and risk inspection]
    B --> C[Codebase checks]
    C --> D[Static analysis]
    D --> E[Test integrity checks]
    E --> F[Automated verification]
    F --> G[Security and dependency checks]
    G --> H[Quality gate]
    H -->|Pass| I[Human review when policy requires]
    H -->|Fail / incomplete| J[Evidence report and agent feedback]
    I -->|Approved| K[Eligible for merge or next stage]
    I -->|Changes requested| J
    J --> L[Agent or developer fixes]
    L --> B
```

### 7.8.1 Pipeline stages

| Order | Stage                | Example checks                                                                   | Default gate behavior                         |
| ----- | -------------------- | -------------------------------------------------------------------------------- | --------------------------------------------- |
| 1     | Change inspection    | Changed files, project detection, risk classification, protected paths           | Fail on invalid or untrusted project context  |
| 2     | Codebase checks      | Architecture rules, dependency boundaries, complexity, forbidden imports         | Enforce configured rules                      |
| 3     | Static analysis      | Formatting, lint, typecheck, compile/build, static analysis                      | Mandatory checks must pass                    |
| 4     | Test integrity       | Test deletion/modification analysis, skip detection, coverage configuration diff | Block or require review for policy violations |
| 5     | Fast verification    | Unit tests, component tests, focused regression tests                            | Mandatory checks must pass                    |
| 6     | Broader verification | Integration, contract, API, browser, acceptance, full regression                 | Run according to stage and risk policy        |
| 7     | Security checks      | Secrets, dependency vulnerabilities, SAST, license policy                        | Block according to severity policy            |
| 8     | Advanced confidence  | Mutation, property-based, fuzz, performance, load tests                          | Required for selected projects or risk levels |
| 9     | Quality gate         | Aggregate results, missing checks, evidence completeness, policy evaluation      | Pass, fail, or needs-review                   |
| 10    | Human review         | Review diff, risk summary, findings, and evidence                                | Required for configured changes               |

### 7.8.2 Pipeline execution requirements

- Run fast and deterministic checks early to provide quick feedback.
- Run independent checks in parallel when resource limits and
  dependencies permit.
- Run dependent checks only after their prerequisites succeed.
- Support changed-file or impacted-area test selection, but retain
  scheduled or pre-merge full-suite runs to detect selection gaps.
- Re-run affected checks after an agent modifies code or tests.
- Do not reuse cached results unless the source revision, tool version,
  configuration, inputs, and cache key prove the result is applicable.
- Treat missing, skipped, timed-out, or incomplete mandatory checks as
  non-passing.
- Preserve logs, reports, exit codes, test counts, durations, tool
  versions, source revision, and artifact checksums where applicable.
- Make the final decision from Proofrail's policy engine, not from the
  agent's summary of its own work.

### 7.8.3 Example pipeline commands

The following is an illustrative project pipeline, not a fixed toolchain:

```bash
npm run format:check
npm run lint
npm run typecheck
npm run build
npm run test:unit
npm run test:integration
npm run test:e2e
npm run test:mutation
```

Proofrail plugins should invoke configured project commands using
argument arrays and controlled execution, not unsafe shell-string
interpolation. Projects may use different package managers, languages,
and test frameworks.

## 8. Functional Requirements

### FR-001 --- Project Registration

The system shall allow a user or authorized client to identify a project
for verification.

**Acceptance criteria** - A project path or registered project
identifier can be supplied. - The project location is validated. - The
system reports unsupported or invalid project configurations clearly.

### FR-002 --- Verification Request

The system shall accept a verification request containing a project,
lifecycle stage, and requested suites.

**Acceptance criteria** - The request is validated before execution. -
Unknown suites are rejected or reported as unsupported. - The request
receives a unique run identifier.

### FR-003 --- Plugin Registry

The system shall maintain a registry of available verification plugins.

**Acceptance criteria** - Each plugin has a stable identifier, name, and
version. - Plugin metadata and capabilities can be inspected. - Only
approved plugins can be executed. - Duplicate or incompatible
registrations are handled explicitly.

### FR-004 --- Plugin Execution Contract

The system shall provide a common interface for verification plugins.

Proposed TypeScript contract:

```typescript
export type TestStatus = "passed" | "failed" | "error" | "skipped" | "timeout";

export interface VerificationContext {
  projectPath: string;
  runId: string;
  config: Record<string, unknown>;
}

export interface Finding {
  id: string;
  severity: "critical" | "high" | "medium" | "low" | "info";
  message: string;
  file?: string;
  line?: number;
  evidence?: string;
}

export interface VerificationResult {
  pluginId: string;
  status: TestStatus;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  summary: {
    total: number;
    passed: number;
    failed: number;
    skipped: number;
  };
  findings: Finding[];
}

export interface VerificationPlugin {
  id: string;
  name: string;
  version: string;
  execute(context: VerificationContext): Promise<VerificationResult>;
}
```

The contract is a starting point. Production implementation must also
define schema versioning, cancellation, artifact references, exit-code
mapping, structured diagnostics, and plugin compatibility.

### FR-005 --- Execution Orchestration

The system shall coordinate multiple independent verification plugins.

**Acceptance criteria** - Each requested suite receives an execution
record. - A failure in one suite does not erase results from other
suites. - Execution order and concurrency are configurable. - Timeouts
and cancellation are supported. - Execution errors are distinguishable
from failed assertions.

### FR-006 --- Result Aggregation

The system shall combine plugin results into a verification run summary.

**Acceptance criteria** - The report identifies every requested suite. -
Passed, failed, errored, skipped, and timed-out outcomes remain
distinguishable. - Missing or incomplete results are not treated as
passes. - Findings retain their source plugin and execution identifiers.

### FR-007 --- Quality Gate

The system shall evaluate verification results against a configured
policy.

**Acceptance criteria** - Policies can require specific suites. -
Policies can define severity thresholds. - Skipped or missing required
checks cannot silently pass. - The gate returns an explicit outcome and
reasons. - Policy version and evaluation time are recorded.

Proposed gate outcomes: - `passed` - `blocked` - `needs_review` -
`incomplete`

### FR-008 --- Reporting

The system shall generate machine-readable and human-readable reports.

**Acceptance criteria** - JSON reports are available for agent and CI
consumption. - Markdown reports summarize results for developers. -
Reports include run ID, project, stage, timestamps, suite results,
findings, and quality gate outcome. - Reports distinguish evidence from
interpretation.

### FR-009 --- Agent Integration

The system shall expose a stable CLI and later API interface for coding
agents.

**Acceptance criteria** - An agent can request verification. - An agent
can retrieve run status and results. - Results are structured and
suitable for machine consumption. - The agent cannot directly override
the quality gate outcome.

### FR-010 --- Auditability

The system shall retain relevant verification metadata.

**Acceptance criteria** - Runs have unique identifiers. - Plugin
versions and policy versions are recorded. - Execution timestamps and
outcomes are recorded. - Changes to policies and approved plugins can be
audited in the enterprise edition.

## 9. Non-functional Requirements

---

ID Requirement Description

---

NFR-001 Security Execute untrusted code
and plugins in
restricted environments

NFR-002 Reliability Preserve partial
results when individual
suites fail

NFR-003 Extensibility Support independently
developed plugins

NFR-004 Interoperability Support CLI, API, and
CI integrations

NFR-005 Observability Record execution logs,
timing, and status

NFR-006 Maintainability Keep core orchestration
independent of specific
test tools

NFR-007 Performance Avoid unnecessary
overhead in
orchestration

NFR-008 Traceability Associate findings with
runs, plugins, and
evidence

NFR-009 Portability Support common
developer and CI
environments

NFR-010 Access control Restrict who can
register plugins and
change policies
-----------------------------------------------------------------------

Quantitative service-level objectives, throughput targets, retention
periods, and availability requirements remain to be defined through
performance testing and deployment requirements.

## 10. Quality Gate Policy

Example enterprise policy:

```json
{
  "policy": {
    "name": "enterprise-default",
    "minimumUnitTestPassRate": 95,
    "requireLintPass": true,
    "requireTypecheckPass": true,
    "blockOnCriticalSecurityFinding": true,
    "blockOnHighSecurityFinding": true,
    "requireRegressionPass": true,
    "requireAcceptancePass": true
  }
}
```

These values are illustrative defaults, not universal quality standards.
Each organization must be able to configure its own thresholds.

### Proposed evaluation flow

1.  Confirm all required suites were executed.
2.  Check for critical findings.
3.  Check required suite outcomes.
4.  Evaluate configured thresholds.
5.  Return a gate outcome with explicit reasons.

A test execution error must not be interpreted as a passing test. A
skipped required suite must result in an incomplete or blocked outcome
according to policy.

## 11. Technical Architecture

### 11.1 Architectural approach

Use a **modular monolith** for the initial platform.

This keeps development and deployment manageable while maintaining clear
boundaries between the core engine, plugins, API, reporting, and
integrations. Services can be extracted later if scale and operational
requirements justify it.

### 11.2 Logical components

Component Responsibility

---

API / CLI entry point Receives verification requests
Project Inspector Identifies project configuration
Verification Orchestrator Coordinates jobs and suites
Test Registry Manages plugin metadata
Policy Engine Evaluates requirements
Execution Engine Runs verification jobs
Result Aggregator Normalizes and combines results
Evidence Store Stores reports and execution artifacts
Quality Gate Produces final policy outcome
Integration Layer Connects agents and CI/CD
Insights Provides reporting and analytics

### 11.3 Proposed technology stack

Area Proposed technology

---

Language TypeScript
Runtime Node.js
API Fastify
CLI Commander.js
Dashboard React + TypeScript
Database PostgreSQL
Queue Redis + BullMQ
Validation Zod
ORM Prisma
Unit testing Vitest
Browser testing Playwright
Static security analysis Semgrep
Performance testing k6
Mutation testing Stryker
CI/CD GitHub Actions
Execution isolation Docker

These are proposed technologies, not finalized implementation decisions.
Repository strategy, execution mode, database timing, and license are
pending confirmation.

### 11.4 Logical architecture diagram

```mermaid
flowchart TD
    A["Developer / AI Coding Agent"] --> B["Proofrail CLI / API"]
    B --> C["Verification Orchestrator"]
    C --> D["Project Inspector"]
    C --> E["Plugin Registry"]
    C --> F["Policy Engine"]
    E --> G["Verification Plugins"]
    G --> H["Unit / Integration"]
    G --> I["Security / Static Analysis"]
    G --> J["Performance / Regression"]
    G --> K["Browser / Acceptance"]
    D --> L["Controlled Execution Environment"]
    F --> L
    G --> L
    L --> M["Result Aggregator"]
    M --> N["Evidence Store"]
    M --> O["Quality Gate"]
    O --> P["Passed"]
    O --> Q["Blocked / Needs Review / Incomplete"]
    N --> R["Reports and Insights"]
    R --> S["Dashboard / CI / Agent Feedback"]
```

## 12. Data Requirements

Proposed core entities:

Entity Purpose

---

Organizations Enterprise tenant boundary
Projects Registered software projects
Users Platform users
Plugins Approved plugin metadata
Verification Runs Top-level execution records
Plugin Executions Individual plugin execution records
Findings Issues produced by plugins
Quality Gate Results Policy evaluation results
Policies Configurable verification requirements
Evidence Reports and supporting artifacts
Audit Logs Security and administrative events

For the first CLI-only MVP, persistent multi-tenant storage is not
required. Local run artifacts can be used initially, with PostgreSQL
introduced when the service and enterprise requirements are implemented.

## 13. API Requirements

Proposed REST API under `/api/v1`:

Method Endpoint Purpose

---

POST `/projects` Register a project
GET `/projects` List projects
POST `/verification-runs` Start verification
GET `/verification-runs/:id` Get run status
GET `/verification-runs/:id/results` Retrieve results
GET `/plugins` List available plugins
POST `/plugins` Register an approved plugin
GET `/policies` List policies
POST `/policies` Create a policy

Long-running verification should use asynchronous execution. A request
creates a run and returns its identifier; clients retrieve status and
results separately.

## 14. CLI Requirements

Initial command concept:

```bash
proofrail verify \
  --project ./my-project \
  --stage pre-production
```

Additional proposed commands:

```bash
proofrail init
proofrail plugins list
proofrail verify --suite unit
proofrail runs show <run-id>
proofrail report <run-id> --format markdown
```

Exact command syntax and configuration discovery behavior will be
finalized during implementation.

## 15. Security Requirements

Proofrail executes code and external tools, so its execution boundary is
security-critical.

Required design controls:

- Run untrusted verification workloads in isolated containers or
  equivalent restricted environments.
- Use explicit executable allowlists and argument arrays; avoid shell
  interpolation.
- Restrict filesystem access to approved project and artifact paths.
- Deny network access by default for untrusted jobs; use explicit
  allowlists where required.
- Apply CPU, memory, disk, and time limits.
- Do not expose platform credentials or unrelated secrets to plugins.
- Pin plugin versions and verify plugin provenance.
- Require authorization for plugin registration and policy changes.
- Record security-relevant actions in audit logs.
- Treat plugin output and agent-provided content as untrusted data.

Docker is a useful isolation mechanism, but containerization alone is
not a complete security boundary. Deployment environments must be
hardened according to their threat model.

## 16. Agent Feedback Workflow

Proposed workflow:

1.  An AI coding agent modifies project code.
2.  The agent invokes Proofrail through the CLI or API.
3.  Proofrail validates the request and executes configured suites.
4.  Proofrail collects results and evidence independently.
5.  The policy engine evaluates the quality gate.
6.  Proofrail returns structured findings and a gate outcome.
7.  The agent may use the findings to prepare fixes.
8.  The agent requests a new verification run.
9.  Proofrail independently verifies the new code state.

The platform must not accept an agent's self-reported test result as
proof of successful execution.

## 17. MVP Definition

The first MVP focuses on a local, standalone verification engine.

### MVP capabilities

- Project initialization.
- Configuration loading and validation.
- Plugin interface and registry.
- Safe execution runner.
- Execution timeout handling.
- At least two independent verification suites.
- Result aggregation.
- Basic quality gate.
- JSON report generation.
- Nonzero process exit code when verification is blocked or incomplete
  according to CLI policy.

### Suggested first built-in integrations

1.  Vitest --- unit test execution.
2.  ESLint --- lint and code-quality checks.
3.  TypeScript compiler --- type checking.

The first implementation should keep integrations small and reliable.
More advanced suites can be added after the execution and reporting
contracts are stable.

## 18. MVP Acceptance Criteria

The MVP is considered ready for initial evaluation when:

- [ ] A developer can initialize a Proofrail project configuration.
- [ ] The CLI can inspect a target project.
- [ ] Configured plugins can be discovered.
- [ ] At least two independent suites can execute.
- [ ] Standard output and standard error are captured.
- [ ] Failed checks are detected.
- [ ] Execution timeouts are enforced.
- [ ] Execution errors are distinguishable from test failures.
- [ ] Results are aggregated into a single run.
- [ ] JSON reports are generated.
- [ ] Quality gate decisions include explicit reasons.
- [ ] Skipped and missing required checks cannot silently pass.
- [ ] Blocked or incomplete verification produces an appropriate
      nonzero CLI exit code.
- [ ] Tests exist for the Proofrail core itself.

### 18.1 Additional MVP acceptance criteria

- Detect deleted test files in a pull request or change set.
- Report changes to test configuration and coverage thresholds.
- Distinguish test failures from missing, skipped, or weakened test
  coverage.
- Support at least one automated test-integrity rule in the initial
  pipeline.
- Record the source revision, command, tool version, exit code, and
  execution evidence for each check.
- Ensure a passing agent response cannot override a failed or incomplete
  Proofrail result.
- Provide a configurable policy for requiring human review when tests or
  security controls are changed.

## 19. Development Roadmap

---

Milestone Scope Deliverable

---

M1 Core engine Registry, plugin
contract, runner,
orchestrator, result
model

M2 Initial suites Vitest, ESLint,
TypeScript, basic
reports

M3 Advanced testing Playwright,
integration,
regression, acceptance

M4 Security Semgrep, dependency and
secret scanning

M5 Quality gate Policy engine, severity
handling, evidence

M6 Agent integration Codex, Claude Code,
agent feedback workflow

M7 Enterprise platform API, PostgreSQL,
authentication,
dashboard, audit

M8 Production verification Deployment
integrations,
monitoring, performance
-----------------------------------------------------------------------

The milestones are a proposed sequence, not delivery-date commitments.

## 20. Risks and Mitigations

---

Risk Mitigation

---

Unsafe plugin execution Isolated execution, restricted
permissions, approved plugin
registry

False confidence from passing tests Clear evidence and scope; never
claim bug-free software

Inconsistent tool output Versioned result schema and plugin
adapters

Slow verification runs Configurable concurrency, caching
where safe, timeouts

Agent manipulation of results Independent execution and trusted
result aggregation

Plugin supply-chain compromise Version pinning, provenance checks,
approval process

Excessive MVP scope Deliver core engine and a few
integrations first

Unclear quality thresholds Configurable policies and explicit
organizational ownership
-----------------------------------------------------------------------

## 21. Success Metrics

Initial product metrics to instrument:

- Percentage of verification runs completed successfully.
- Percentage of runs blocked by findings.
- Verification duration by suite and project.
- Plugin execution error and timeout rates.
- Number of findings by severity and category.
- Regression defects detected before release.
- Rate of repeated findings across runs.
- Agent verification adoption.
- Percentage of runs with complete evidence.

Targets should be set after baseline measurements. A high pass rate
alone is not a measure of product quality.

## 22. Open Decisions

The following choices remain pending and should not be treated as
finalized:

1.  **Repository architecture:** Monorepo or multiple repositories.
2.  **Execution strategy:** Docker-first, local-first, or hybrid.
3.  **Database timing:** PostgreSQL from the start or local storage for
    the MVP.
4.  **License:** Apache 2.0, MIT, or private initially.
5.  **Plugin distribution:** Local plugins first or a remote plugin
    catalog.
6.  **Agent integration contract:** CLI-first, API-first, or both.
7.  **Evidence retention:** Local retention defaults and enterprise
    retention policies.
8.  **Supported operating systems:** Initial Windows, macOS, and Linux
    support requirements.

## 23. Glossary

---

Term Meaning

---

Verification Independent execution and
evaluation of checks against
software

Verification suite A named group or category of checks

Plugin An extension that integrates a
verification tool or capability

Orchestrator Component coordinating verification
jobs

Finding An issue or observation produced by
a verification tool

Evidence Output or artifact supporting a
verification result

Quality gate Policy-based decision about whether
requirements are satisfied

Pre-production Verification before a change is
released to production

Agent adapter Integration between Proofrail and
an AI coding agent

Regression A defect or behavior change that
breaks previously working
functionality
-----------------------------------------------------------------------

## 24. Document Status and Next Steps

This PRD establishes the product direction and proposed requirements for
Proofrail v0.1. It is a working product specification, not a claim that
every proposed module or architectural choice has been implemented or
finalized.

**Recommended next artifact:** Proofrail Software Requirements
Specification (SRS) and M1 implementation plan.

The next engineering step is to finalize the open architecture
decisions, then implement the core plugin contract, registry, execution
runner, orchestrator, result aggregation, and initial CLI.

---

**End of Proofrail PRD v0.2**
