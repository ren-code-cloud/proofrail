# ADR-008 — Plugin SDK and Contract Versioning

**Status:** Accepted  
**Decision date:** 2026-12-10

## Context

Proofrail needs a stable way for Core to communicate with verification plugins and interpret their results. Plugin contracts will evolve as the product adds capabilities. Incompatible changes must not silently break plugins or corrupt verification records.

## Decision

Start with a **versioned TypeScript Plugin SDK and contract**, validated at runtime with Zod.

The SDK should define the supported plugin manifest, inputs, outputs, execution lifecycle, and structured verification result contract. Core must validate plugin manifests and every plugin response before accepting results.

For a future extension, introduce a language-independent execution protocol so plugins written in languages such as Python or Go can participate without requiring the entire plugin to run inside the TypeScript runtime.

Core retains ownership of run status, evidence aggregation, and quality-gate decisions.

## Alternatives considered

1. **Shared TypeScript interfaces only.** Easy to begin with, but compile-time types alone do not validate data received from an external process.
2. **Versioned TypeScript SDK with runtime validation — selected.** Provides a supported developer experience and validates actual runtime payloads.
3. **Language-independent protocol from day one.** Offers broad language support, but increases initial protocol and tooling complexity.

## Consequences

### Positive

- First-party plugins share consistent types and conventions.
- Runtime validation catches malformed or incompatible payloads.
- Explicit versions make compatibility requirements visible.
- A later protocol can broaden plugin language support.

### Trade-offs

- SDK and contract releases need compatibility policies.
- Core must handle unsupported versions and invalid responses safely.
- Supporting additional languages later requires protocol tooling and conformance tests.

## Security and quality implications

- Treat all plugin input and output as untrusted.
- Validate manifests and result payloads at runtime.
- Reject unsupported contract versions rather than guessing how to interpret them.
- Bound output sizes and validate paths and identifiers.
- Plugins may report their own check results, but cannot set the overall project trust decision.
