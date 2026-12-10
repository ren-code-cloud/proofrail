# ADR-009 — Evidence and Report Integrity

**Status:** Accepted  
**Decision date:** 2026-12-10

## Context

Proofrail's central value is independent verification backed by evidence. Logs and reports must be associated with the exact run, policy, configuration, and plugin versions that produced them. Later modification of an artifact should be detectable.

## Decision

Use **tamper-evident evidence with cryptographic hashing**.

For each verification run, Proofrail should:

1. Capture relevant output, exit codes, timestamps, durations, execution status, and environment metadata.
2. Generate SHA-256 hashes for evidence artifacts.
3. Create a manifest that associates evidence with its verification run.
4. Record plugin identity and version, configuration, profile, and policy version.
5. Verify hashes when evidence is subsequently read or audited.
6. Preserve prior run records rather than silently overwriting them.

Future enterprise extensions may add digital signatures and externally protected audit records.

## Alternatives considered

1. **Basic logs only.** Simple, but provides no reliable detection of later artifact modification.
2. **Hash-based integrity.** Detects changes to individual artifacts when compared with a trusted recorded hash.
3. **Tamper-evident evidence — selected.** Combines hashes, run manifests, and traceable metadata; can be strengthened with signatures and protected audit storage.

## Consequences

### Positive

- Evidence can be checked for accidental or deliberate modification.
- Reports can be traced to the run and policy that produced them.
- Historical verification records are easier to audit.

### Trade-offs

- Hashes and manifests require lifecycle, retention, and verification logic.
- Hashes alone do not prove the identity of the creator.
- If an attacker can replace both an artifact and its trusted hash record, hash checking alone may not detect the replacement.

## Security and quality implications

- Use SHA-256 for artifact hashing.
- Protect the trusted manifest and run metadata separately from the artifacts they describe.
- Do not claim that a hash alone makes evidence immutable or authentic.
- For stronger hosted guarantees, plan for digital signatures, access controls, and externally protected audit records.
- Record incomplete or failed evidence capture explicitly; missing evidence must not be represented as successful verification.
