# Proofrail Implementation Plan

**Document ID:** PR-IMP-001  
**Version:** 0.1  
**Status:** Proposed implementation baseline  
**Date:** 2026-12-10  
**Product:** Proofrail — AI Software Verification Infrastructure  
**Principle:** Trust what you verify.

---

## 1. Purpose

This document translates the Proofrail PRD v0.2, SRS v0.1, and accepted ADRs 001–010 into an incremental engineering roadmap.

It defines:

- The intended delivery sequence.
- Milestone goals and scope.
- Dependencies and implementation work.
- Testing and security expectations.
- Acceptance criteria and milestone exit gates.
- MVP boundaries and post-MVP work.

This is a plan, not evidence that any feature has been implemented. Milestones are complete only when their acceptance criteria have been demonstrated in the repository and recorded in the milestone report.

## 2. Source documents and authority

Implementation must follow these documents in order:

1. **PRD v0.2** — product purpose, scope, principles, and product requirements.
2. **SRS v0.1** — functional requirements, non-functional requirements, interfaces, and MVP acceptance criteria.
3. **ADR-001 through ADR-010** — accepted architectural decisions.
4. **This implementation plan** — sequencing and delivery breakdown.

If documents conflict:

- Do not silently choose one interpretation.
- Identify the conflicting statements and their document sections.
- Prefer the accepted ADR for an architectural choice, while preserving the product intent in the PRD and system requirements in the SRS.
- Propose a clarification or new ADR when a material decision is missing.
- Ask for approval before changing an accepted decision or expanding MVP scope.

## 3. Product delivery strategy

### 3.1 MVP objective

Deliver a local, standalone Proofrail CLI and verification engine that can:

1. Inspect a target project without executing its scripts.
2. Load or initialize a valid Proofrail YAML configuration.
3. Discover and validate approved local plugins.
4. Execute requested plugins in separate processes with timeouts and controlled output capture.
5. Run at least two independent verification plugins.
6. Normalize and aggregate execution results.
7. Evaluate an explicit quality policy.
8. Preserve local run artifacts and evidence.
9. Generate versioned JSON and Markdown reports.
10. Detect at least one meaningful test-integrity weakening signal.
11. Return documented CLI exit codes.
12. Pass Proofrail's own unit, integration, contract, end-to-end, and security tests.

### 3.2 MVP exclusions

Do not build these as part of the initial CLI MVP unless a later approved change explicitly brings them into scope:

- Multi-tenant hosted service.
- Production dashboard.
- Remote execution workers.
- PostgreSQL internal persistence.
- Redis/BullMQ job processing.
- Remote plugin marketplace.
- Full Codex and Claude Code adapters.
- Automatic source-code repair.
- Universal support for all languages and frameworks.
- Full mutation-testing, fuzzing, performance, or browser-testing coverage across arbitrary target projects.
- Enterprise identity, organization administration, and full RBAC.

These remain future platform capabilities. A local CLI may be designed so these can be added later, but future-proofing must not create unnecessary MVP complexity.

### 3.3 Delivery approach

Use a modular monolith inside the monorepo. Keep clear package boundaries, but do not split the MVP into microservices.

Build one vertical capability at a time. Each milestone must leave the repository in a working, testable state. Do not start the next milestone while the current milestone has unresolved release-blocking failures.

## 4. Accepted architectural constraints

The implementation must preserve these accepted decisions:

| ADR     | Constraint                                                                                                                                    |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| ADR-001 | Use a monorepo with modular package boundaries. Create only components needed for the current milestone.                                      |
| ADR-002 | Support local execution and isolated execution. Do not silently downgrade a policy-required isolated run to local execution.                  |
| ADR-003 | Run plugins in separate processes by default; use containerized execution for higher-risk workloads. Core owns run status and gate decisions. |
| ADR-004 | First-party plugins are supported by default; third-party plugins require explicit approval. Pin versions and validate manifests.             |
| ADR-005 | Use local configuration and artifacts for the CLI MVP. PostgreSQL, object storage, and queues are future hosted-platform concerns.            |
| ADR-006 | Use YAML, automatic project inspection, built-in profiles, developer approval/customization, and Zod validation.                              |
| ADR-007 | Standard is the default profile. Basic, Strict, and Custom are also supported as defined by the product requirements.                         |
| ADR-008 | Use a versioned TypeScript Plugin SDK and runtime validation. A language-independent protocol is future work.                                 |
| ADR-009 | Use SHA-256 evidence hashes and run manifests. Do not claim hashes alone prove authorship or prevent all tampering.                           |
| ADR-010 | Build a shared CLI/API direction. CLI is first; CI/CD and agent integrations follow without giving agents authority over recorded results.    |

## 5. Proposed milestone roadmap

<text>This roadmap is ordered by dependency. Estimates are intentionally omitted until the repository baseline, package manager, supported Node.js versions, and available developer capacity are confirmed.</text>

| Milestone | Name                                 | Main outcome                                                                                | Exit gate                                                                        |
| --------- | ------------------------------------ | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| M1        | Repository Foundation                | Working monorepo, engineering standards, and CI for Proofrail itself                        | Clean install, lint, typecheck, tests, and build pass in CI                      |
| M2        | Project Inspection and Configuration | Safe inspection, YAML config, Zod validation, profiles, and initialization                  | Config and inspection acceptance tests pass without executing target scripts     |
| M3        | Plugin SDK and Registry              | Versioned contracts, manifest validation, approval, and plugin discovery                    | Valid approved plugins are discoverable; invalid/unapproved plugins are rejected |
| M4        | Execution Engine                     | Separate-process runner, local/isolated modes, timeout, cancellation, and output capture    | Runner lifecycle and security tests pass                                         |
| M5        | Initial Verification Plugins         | At least two independently executable first-party plugins                                   | Plugins run against fixtures and return valid normalized evidence                |
| M6        | Results, Quality Gate, and Evidence  | Aggregation, policies, explicit outcomes, evidence manifest/hashes, and test-integrity rule | Gate and evidence integrity acceptance tests pass                                |
| M7        | CLI, Reports, and MVP Integration    | Complete CLI workflows, JSON/Markdown reports, exit codes, and end-to-end behavior          | SRS MVP acceptance checklist passes                                              |
| M8        | MVP Hardening and Release Readiness  | Threat-focused tests, compatibility matrix, packaging, docs, and release checks             | Release candidate passes all blocking checks and review                          |

Post-MVP roadmap:

- **M9 — GitHub Actions Integration:** A maintained integration that invokes the same CLI behavior and exposes gate outcomes in CI.
- **M10 — Agent Integrations:** Codex and Claude Code adapters that request independent verification and consume structured findings.
- **M11 — Hosted Platform Foundation:** API, authentication/authorization, PostgreSQL persistence, object storage, and asynchronous workers, each introduced only after separate design and capacity review.
- **M12 — Advanced Verification:** Mutation, property-based, fuzz, performance, browser, and additional ecosystem plugins according to product demand.

## 6. Milestone details

# M1 — Repository Foundation

### Goal

Create a maintainable monorepo foundation and an automated pipeline that verifies Proofrail's own code.

### Scope

- Inspect the current repository before making changes.
- Confirm the existing Git state, files, package manifests, and any existing implementation.
- Establish the workspace and package layout consistent with ADR-001.
- Establish TypeScript compiler settings and shared strictness rules.
- Configure linting and formatting.
- Configure Vitest for unit and package-level tests.
- Add basic build and typecheck scripts.
- Add GitHub Actions CI for install, lint, typecheck, test, and build.
- Add contribution and development instructions.
- Add a basic architecture/dependency-boundary test where practical.

### Decisions that must not be silently invented

The accepted ADRs do not finalize the package manager, Node.js minimum version, exact operating-system support matrix, or license. Before locking these:

- Inspect the existing repository and environment.
- Recommend a compatible choice.
- Record material choices in an ADR or an approved project decision.
- Do not change an existing working toolchain without a reason and approval.

### Tests and validation

- Workspace installation works from a clean checkout.
- Every package can be typechecked and built.
- Unit test discovery works.
- Lint and formatting checks run in CI.
- CI uses least-privilege permissions.
- Dependency installation is lockfile-reproducible.
- A deliberate failing test makes CI fail.
- A deliberate type error makes typecheck fail.
- Test commands and required checks are not silently skipped.

### Exit criteria

- Repository layout and package boundaries are documented.
- Clean install, lint, typecheck, tests, and build pass locally and in CI.
- The pipeline fails when a required check fails.
- No application feature is claimed complete merely because the workspace compiles.

## M2 — Project Inspection and Configuration

### Goal

Allow a developer to initialize Proofrail safely and understand what a target project supports.

### Scope

- Define a versioned YAML configuration schema with Zod.
- Define the configuration file name and schema-version policy.
- Implement project path normalization and validation.
- Inspect Git state and source revision when available.
- Detect supported manifests, languages, frameworks, package managers, scripts, and installed verification tools.
- Record detection source and confidence.
- Ensure inspection does not execute target-project scripts or lifecycle hooks.
- Define Basic, Standard, Strict, and Custom profile semantics.
- Select Standard by default for new projects.
- Generate a starter configuration and show recommendations for developer approval.
- Never overwrite an existing config without explicit approval.
- Distinguish `detected`, `recommended`, `configured`, `required`, and `executed` states.
- Provide actionable diagnostics for invalid or unsupported projects.

### Tests and validation

- Valid and invalid YAML fixtures.
- Unknown or unsupported schema versions.
- Missing, unreadable, and malformed project paths.
- Paths containing spaces and platform-specific path cases.
- Existing config is preserved unless overwrite is explicitly approved.
- Project inspection does not execute a sentinel script placed in a fixture project.
- Detection confidence and source are recorded.
- Unsupported tools are recommendations or diagnostics, not fabricated successful checks.
- Required checks unavailable at runtime are represented as incomplete/blocked according to the gate rules.

### Exit criteria

- `proofrail init` creates a valid starter configuration.
- Inspection is safe and non-executing.
- Standard is selected by default.
- Profile recommendations are reviewable and customizable.
- Configuration validation happens before plugin execution.

## M3 — Plugin SDK and Registry

### Goal

Define a safe, versioned contract and discover only approved, compatible plugins.

### Scope

- Define plugin manifest schema and stable plugin identity.
- Define SDK and contract versioning.
- Define plugin capability declarations and required permissions.
- Define validated input, output, finding, diagnostic, and evidence-reference schemas.
- Define plugin execution statuses: `passed`, `failed`, `error`, `skipped`, `timeout`, `cancelled`.
- Define compatibility rules and unsupported-version behavior.
- Implement local plugin discovery from explicitly configured locations.
- Implement first-party plugin trust defaults and explicit approval for third-party plugins.
- Pin plugin versions and record source/integrity metadata where available.
- Validate all plugin metadata at runtime.
- Define a process communication contract consistent with separate-process execution.
- Keep plugin output untrusted; a plugin cannot set the overall run outcome.

### Tests and validation

- Valid, malformed, duplicate, unapproved, and incompatible plugin manifests.
- Unsupported contract versions are rejected.
- Plugin output with invalid status or schema becomes an execution error.
- Plugins cannot set run-level quality-gate outcomes.
- Approval is required for third-party plugins.
- Plugin identity and version are captured in records.
- Contract fixtures verify backward compatibility rules.

### Exit criteria

- Approved compatible plugins can be discovered.
- Unapproved or invalid plugins cannot execute.
- Contract and schema validation are enforced at runtime.
- SDK documentation and examples match executable contract tests.

## M4 — Execution Engine

### Goal

Execute plugins reliably outside the Core process and preserve results from partial failures.

### Scope

- Create a verification run and unique plugin execution identifiers.
- Implement a process supervisor and bounded process lifecycle.
- Pass executable and arguments as separate values; do not interpolate untrusted values into shell command strings.
- Implement working-directory and environment controls.
- Implement local execution mode.
- Implement isolated execution mode using a hardened container configuration where required.
- Enforce per-plugin and overall-run timeouts.
- Support cancellation and child-process cleanup.
- Capture stdout, stderr, exit code, command identity, timestamps, duration, and tool version where available.
- Enforce output-size and resource limits.
- Redact configured secrets before exposing output in reports.
- Support bounded concurrency and dependency ordering.
- Preserve completed results if another plugin fails.
- Record execution mode and relevant environment metadata.

### Tests and validation

- Plugin passes, fails, throws, returns malformed output, times out, and is cancelled.
- One plugin failure does not erase another plugin's completed result.
- Child processes are terminated and cleanup is attempted.
- Concurrency limit is enforced.
- Dependent checks wait for prerequisites.
- Arguments containing spaces and shell metacharacters remain correctly separated.
- Path traversal and unauthorized filesystem access are rejected.
- Secret-like values are redacted.
- Output truncation is explicitly marked.
- Policy-required isolation cannot silently fall back to local execution.
- Docker absence or failure produces an explicit diagnostic and safe outcome.

### Exit criteria

- Separate-process execution works on the agreed development platform.
- Timeouts, cancellation, cleanup, output capture, and bounded concurrency are tested.
- Local and isolated execution modes are distinguishable in run records.
- Security tests cover command and path boundaries.

## M5 — Initial Verification Plugins

### Goal

Prove the plugin architecture by integrating a small, useful set of independent verification tools.

### Initial plugin direction

Start with a focused set such as:

- **Vitest plugin:** Executes configured unit-test commands and normalizes test results.
- **ESLint plugin:** Executes lint checks and normalizes findings.
- **TypeScript typecheck plugin:** Executes a configured typecheck command when supported by the target project.

At least two independent plugins are required for the MVP. The exact first-party plugin list and command-discovery rules must be confirmed against the repository and supported fixture projects before implementation. Do not assume every project uses Vitest or ESLint.

### Scope

- Implement plugin packages against the versioned SDK.
- Define each plugin's manifest, configuration schema, capabilities, and required permissions.
- Resolve commands from explicit configuration or safe, documented detection rules.
- Validate executable identity and arguments.
- Capture tool versions and exit information.
- Normalize findings and evidence references.
- Provide fixture projects that demonstrate supported and unsupported configurations.
- Document prerequisites and limitations for each plugin.

### Tests and validation

- Each plugin has unit tests for parsing and result normalization.
- Integration tests run against controlled fixture projects.
- Missing tools are reported as unavailable, not passed.
- Tool output variants and malformed output are tested.
- Plugin execution is supervised by the same runner as all other plugins.
- At least two plugins can execute independently in one verification run.

### Exit criteria

- At least two first-party plugins execute through the public plugin contract.
- Results are normalized and attributable to the plugin execution.
- Unsupported project/tool combinations are explicit.
- No plugin bypasses approval, execution controls, or Core's result authority.

## M6 — Results, Quality Gate, Evidence, and Test Integrity

### Goal

Turn individual executions into a trustworthy run outcome supported by traceable evidence.

### Scope

- Define a versioned normalized result and finding model.
- Aggregate every requested check, including missing results.
- Preserve `passed`, `failed`, `error`, `skipped`, `timeout`, and `cancelled` distinctions.
- Implement policy evaluation and explicit gate outcomes:
  - `passed`
  - `blocked`
  - `needs_review`
  - `incomplete`
- Record gate reasons and the policy identity/version.
- Implement local evidence artifact storage.
- Generate a run manifest linking evidence to run and execution identifiers.
- Generate SHA-256 hashes for evidence artifacts.
- Verify hashes when evidence is read or audited.
- Preserve historical run artifacts; do not silently overwrite earlier evidence.
- Implement test-change inspection when a valid base and candidate revision are available.
- Detect at least one initial test-integrity signal, such as deleted tests, unconditional skips, lowered coverage thresholds, expanded exclusions, or weakened test commands.
- Label heuristic findings as signals, not proof of malicious intent.
- Support human review of ambiguous test-integrity findings.

### Tests and validation

- Missing, skipped, timed-out, errored, or cancelled required checks cannot pass silently.
- Failed mandatory checks block the run unless a more specific incomplete condition applies.
- Missing or invalid mandatory evidence produces `incomplete`.
- Human review does not erase original check results.
- Reports and aggregation preserve partial results.
- Reconstructing a gate result from stored execution records and policy produces the same decision.
- Modified evidence fails hash verification.
- Missing evidence is explicitly represented.
- Test-file deletion and at least one other test-weakening signal are covered by fixtures.
- Heuristic findings include rule identity and evidence.
- A missing base revision is reported as a limitation, not treated as no test changes.

### Exit criteria

- All four gate outcomes are supported.
- Every gate decision has explicit reasons and a policy reference.
- Evidence manifests and SHA-256 verification work.
- At least one test-integrity rule is operational and tested.
- No evidence or report can be silently presented as successful when required information is missing.

## M7 — CLI, Reports, and MVP Integration

### Goal

Expose the completed local verification workflow through a usable CLI and machine-readable reports.

### Scope

Implement and document the initial command groups:

- `proofrail init`
- `proofrail plugins list`
- `proofrail verify`
- `proofrail runs show`
- `proofrail report`

Support:

- Target project selection.
- Stage and suite selection.
- Profile and configuration use.
- Human-readable output.
- Machine-readable JSON output.
- Versioned JSON report schema.
- Markdown report generation.
- Stable run identifiers.
- Documented process exit codes.
- Help text and actionable diagnostics.

### Tests and validation

- CLI end-to-end tests use isolated fixture projects.
- All required commands have help and argument-validation tests.
- Invalid arguments return actionable diagnostics.
- Paths containing spaces work.
- JSON output is valid and does not include decorative terminal output on stdout.
- Reports work for `passed`, `blocked`, `needs_review`, and `incomplete`.
- Exit codes match the documented mapping.
- A successful CLI process launch is not confused with a passed verification run.
- Machine-readable output cannot override stored results.
- Run and report references point to the correct artifacts.

### Exit criteria

- A developer can initialize a fixture project, inspect plugins, run verification, inspect a run, and generate JSON and Markdown reports.
- The SRS MVP acceptance checklist is satisfied.
- A clean checkout can reproduce the documented local workflow.

## M8 — MVP Hardening and Release Readiness

### Goal

Demonstrate that the MVP is safe, reproducible, maintainable, and ready for a controlled release.

### Scope

- Review all trust boundaries and threat assumptions.
- Run security tests for command execution, paths, permissions, secret redaction, plugin validation, and container restrictions.
- Add Semgrep or another approved static security check where configured.
- Verify dependency and secret scanning in Proofrail's own CI.
- Review lockfile and build reproducibility.
- Define and test the supported Node.js and operating-system matrix.
- Test Windows, macOS, and Linux behavior according to the approved support scope.
- Validate cleanup behavior for processes, containers, temporary directories, and artifacts.
- Add performance baselines for inspection, aggregation, and bounded concurrency; do not invent targets without measurement.
- Review error messages and documentation.
- Prepare release notes and a known-limitations list.
- Run the full MVP acceptance suite from a clean checkout.

### Tests and validation

- Full unit, module, integration, contract, end-to-end, and security test suites.
- Clean install and reproducible build.
- CI quality gates cannot be bypassed by ordinary test changes.
- Required checks missing or skipped cause CI failure or an explicit incomplete result.
- Test-integrity rules are themselves tested and protected.
- Dependency and secret scans run with recorded results.
- No unresolved critical or high-severity security issue is accepted without explicit documented risk approval.
- Release artifact can be installed and invoked using documented steps.

### Exit criteria

- All MVP acceptance criteria pass.
- All known limitations are documented.
- Supported platform matrix is explicit.
- CI evidence is available for the release candidate.
- Release readiness is approved by a human reviewer.

## 7. Cross-cutting engineering standards

### 7.1 Test-first and executable requirements

Requirements should be enforced through:

- Unit and integration tests.
- Contract and schema validation.
- Static analysis and type checking.
- CI quality gates.
- Explicit policy configuration.
- Test-integrity controls.

Do not use source comments as the primary mechanism for preserving requirements.

### 7.2 Comment-light code

Prefer clear names, explicit types, small functions, and self-documenting structures. Do not add comments that merely restate the implementation. Keep comments rare and reserve them for non-obvious constraints, external protocol details, or safety-critical workarounds that cannot be expressed clearly in code or tests.

### 7.3 Test integrity

Treat tests and verification configuration as protected assets. CI must detect suspicious changes where feasible, including:

- Deleted or renamed tests.
- New unconditional skips or pending tests.
- Removed or weakened assertions where detectable.
- Lowered coverage thresholds.
- Expanded exclusions.
- Changes that omit required test commands.
- Changes to CI workflows or test scripts that weaken required checks.

Heuristic detections are review signals, not proof of intent. The system must preserve the evidence and require appropriate review rather than making unsupported accusations.

### 7.4 Failure semantics

Never silently convert any of these into success:

- Missing required check.
- Unapproved or incompatible plugin.
- Invalid plugin response.
- Skipped required check.
- Execution error.
- Timeout.
- Cancellation before required completion.
- Missing required evidence.
- Incomplete report or aggregation.

Use the SRS run outcomes and plugin execution statuses consistently.

### 7.5 Security baseline

- Treat project code, scripts, plugins, manifests, tool output, and agent input as untrusted.
- Use executable allowlists and argument arrays.
- Avoid shell interpolation for untrusted values.
- Restrict filesystem and network access.
- Apply CPU, memory, disk, process, output, and time limits.
- Do not mount host credentials or Docker sockets into untrusted jobs.
- Pin plugins and execution images where practical.
- Redact secrets from logs and reports.
- Clean up temporary resources.
- Do not treat Docker alone as a complete sandbox.
- Never use a production database for automated integration tests by default.

## 8. Definition of Done

A task or milestone is not complete because code was generated or a command was attempted.

A milestone is complete only when:

1. Scope and acceptance criteria are satisfied.
2. Implementation matches PRD, SRS, and accepted ADRs.
3. Unit tests cover new logic.
4. Integration or contract tests cover relevant boundaries.
5. Security implications are addressed and tested where applicable.
6. Lint, typecheck, tests, and build pass.
7. CI results are checked, not assumed.
8. No required test was deleted, skipped, weakened, or excluded to obtain a pass.
9. Documentation is updated.
10. Actual commands, results, and limitations are recorded in the milestone report.
11. A human reviews and accepts the milestone before the next milestone begins.

## 9. Traceability overview

| SRS requirements                                         | Primary milestone                                           |
| -------------------------------------------------------- | ----------------------------------------------------------- |
| FR-001 to FR-004: project and configuration              | M2                                                          |
| FR-005 to FR-008: plugins and contracts                  | M3                                                          |
| FR-009 to FR-013: run orchestration and execution        | M4                                                          |
| FR-014 to FR-017: results, evidence, and reports         | M5–M7                                                       |
| FR-018 to FR-019: quality policies and gate              | M6                                                          |
| FR-020 to FR-021: Trust Pyramid and risk-aware selection | Later P1 work unless needed for MVP policy/report semantics |
| FR-022 to FR-023: test integrity                         | M6                                                          |
| FR-024 to FR-025: inventory and mutation testing         | Post-MVP/P1                                                 |
| FR-026 to FR-028: CLI and machine-readable output        | M7                                                          |
| FR-029 to FR-031: API, audit, and RBAC                   | Post-MVP hosted platform                                    |

## 10. Risks and unresolved decisions

The following must be resolved before the relevant milestone, not guessed:

1. Package manager and workspace tooling.
2. Minimum Node.js version and supported operating-system versions.
3. License and distribution model.
4. Exact configuration filename and configuration compatibility policy.
5. Plugin process communication protocol and its framing/serialization.
6. Exact plugin package loading and approval UX for the CLI.
7. Local evidence retention defaults, size limits, and cleanup behavior.
8. Initial supported project detectors and plugin commands.
9. Exact exit-code mapping.
10. Container runtime support and hardened isolation settings.
11. Quantitative performance and concurrency targets after baseline measurement.

Record material architectural decisions in a new ADR before implementation depends on them. Small implementation details can be recorded in design notes or the relevant milestone documentation.

## 11. Recommended documentation additions

Before or during M1–M3, create these focused engineering artifacts as needed:

- **Architecture Design Document:** module responsibilities, dependency direction, process boundaries, run lifecycle, and trust boundaries.
- **Plugin Contract Specification:** manifest, schemas, process protocol, compatibility rules, statuses, findings, and evidence references.
- **Repository and CI Blueprint:** workspace conventions, branch protection expectations, CI permissions, required checks, and test-integrity protections.
- **Milestone Reports:** actual work completed, commands run, results, deviations, risks, and approval.

Do not create documents merely for volume. Each artifact should resolve a concrete implementation need.

## 12. First execution instruction

Start with a repository audit, then implement **M1 only**. Do not implement M2 or later milestones in the same execution unless explicitly authorized after M1 review.

Before changing files:

- Inspect the current repository and Git status.
- Identify existing code and tooling that can be reused.
- Compare the repository against this plan.
- List proposed changes and any decisions that require approval.
- Preserve user work and existing documentation.

After M1, report the exact files changed, commands run, test/CI results, known issues, and whether each M1 exit criterion passed.

---

**End of Proofrail Implementation Plan v0.1**
