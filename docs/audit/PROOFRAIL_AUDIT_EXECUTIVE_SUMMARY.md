# Proofrail — Audit Executive Summary

**Engagement:** Independent read-only engineering audit (M3 Batch 2A verification + Batch 2B readiness).  
**Date:** 2026-12-11  
**Auditor role:** Principal architect / security reviewer / verification auditor. No code was changed.

## Bottom line

Proofrail's committed state (HEAD `a5de2ff`) contains three real, tested packages — `@proofrail/core` (M1/M2), `@proofrail/plugin-sdk` (Batch 1), and `@proofrail/plugin-registry` foundation (Batch 2A) — on a clean, origin-synced tree. All local verification gates pass today: **181/181 tests, typecheck, lint, build, format check, and peer-dependency check** (executed in this audit, Windows/Node 26). Batch 2A's hard guarantees — runtime immutability of host context/snapshot, protected internal records, and terminal integrity rejection — are **verified in source**, not merely claimed by tests.

**Batch 2B readiness: READY WITH CONDITIONS.** No material architectural, security, integrity, or contract blocker prevents Batch 2B (discovery/registration) from beginning. Conditions are commit-hygiene and safeguard-preservation items detailed in `PROOFRAIL_BATCH_2B_READINESS.md` and the roadmap: preserve the clone/freeze and first-wins store boundaries in every new public method, encode the already-adopted discovery edge semantics in tests, and update the stale README status/layout before the next commit is presented as current documentation.

## Most important findings

- **Documentation drift (Medium):** `README.md:11-20` still states the Plugin SDK "does not exist yet" and the layout/ADR range omit the SDK, Registry, and ADR-012-era docs — false against the committed tree (AUD-01).
- **Contract nits (Low):** SDK text-field control check excludes C1 controls (AUD-02); empty `description` is rejected although the spec states only a maximum (AUD-03). Neither affects Registry path safety.
- **Boundary observation (Low):** Internal `RegistryStore` ships in `dist/`; the package `exports` map (`.` only) is the barrier preventing supported deep imports, supplemented by clone/first-wins store semantics (AUD-04).
- **Unverified externally (Informational):** GitHub branch protection / required-check rules and actual remote CI runs cannot be established from repository files alone (AUD-05); local Windows verification is complete, Linux CI execution remains **UNVERIFIED** in this audit.

## Batch 2A verdict

**PASS** on the audited invariants: private `#hostContext`/`#store` state, frozen-clone getters and update results, copy-in/copy-out store records, first-wins insertion (including refusal to replace a rejected record), derivation-level terminal rejection that policy updates cannot revive, clean emitted declarations (no seam methods), and SDK-only dependency direction. See `PROOFRAIL_BATCH_2A_VERIFICATION.md`.

## What is not done (by design)

Plugin discovery, manifest loading, registration, resolution, execution, quality gates, evidence, reporting, and CLI do not exist yet. Requirements traceability (`PROOFRAIL_REQUIREMENTS_TRACEABILITY.md`) marks FR-005 (discovery), FR-009–FR-013 (runs/execution), FR-015–FR-019 (aggregation/evidence/gate), FR-022–FR-023 (test integrity), and FR-026–FR-031 (CLI/API/audit/RBAC) as NOT IMPLEMENTED for their respective future milestones — absence of future-milestone features is tracked as scope, not defect.
