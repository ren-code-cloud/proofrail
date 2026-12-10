# ADR-006 — Project Configuration and Verification Discovery

**Status:** Accepted  
**Decision date:** 2026-12-10

## Context

Requiring developers to manually configure every verification check would make Proofrail difficult to adopt. However, automatically assuming that a tool exists, a command is safe, or a check has passed would undermine trust.

Proofrail needs a setup experience that is easy to start while keeping verification requirements explicit.

## Decision

Use **YAML as the default project configuration format**, with automatic project inspection, built-in verification profiles, developer customization, and Zod schema validation.

The initialization workflow should:

1. Inspect the project and detect relevant languages, frameworks, package managers, and existing test or analysis tools.
2. Distinguish detected capabilities from recommendations.
3. Recommend an appropriate verification profile and applicable checks.
4. Show the proposed configuration for developer review and approval.
5. Generate a YAML configuration file.
6. Validate the configuration before execution.

### Required state distinctions

Proofrail must distinguish these states:

- **Detected:** A tool or test framework appears to exist in the project.
- **Recommended:** Proofrail suggests a verification based on available evidence.
- **Configured:** A verification has been defined in the project configuration or policy.
- **Required:** A verification must satisfy the quality gate.
- **Executed:** The verification actually ran.

These states are not interchangeable. Detection or recommendation must not silently make a check pass or imply that it was executed.

### Configuration example

```yaml
version: 1

profile: standard

verification:
  required:
    - lint
    - typecheck
    - unit-tests
    - build

  optional:
    - integration-tests
    - security-scan
    - dependency-audit
```

This is an illustrative configuration. The actual checks and commands must be based on detected tools, validated configuration, and explicit developer approval.

## Alternatives considered

1. **YAML — selected.** Readable, language-independent, and does not require executing arbitrary configuration code.
2. **JSON.** Strict and machine-friendly, but less convenient for hand-authored configuration.
3. **TypeScript configuration.** Flexible, but requires executing project configuration code and creates additional security and reproducibility concerns.

## Consequences

### Positive

- Developers can get started without manually defining every check.
- Configuration remains readable and portable.
- Automatic discovery can recommend relevant checks.
- Explicit approval preserves developer control.

### Trade-offs

- Detection logic must avoid false assumptions.
- YAML schema and version compatibility must be maintained.
- Advanced dynamic configuration may require a future extension.

## Security and quality implications

- Validate YAML against a versioned schema using Zod.
- Do not execute arbitrary configuration code during project inspection.
- Treat detected scripts and project metadata as untrusted until validated.
- Do not infer that a command is safe merely because it is present in a package manifest.
- Missing, invalid, skipped, or unexecuted required checks must never silently pass.
