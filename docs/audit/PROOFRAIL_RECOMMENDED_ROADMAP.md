# Proofrail — Recommended Roadmap (post-audit)

Ordered by dependency. No item here is implemented by this audit.

## Immediate remediation (documentation/process, pre-2B-commit)

1. **Update `README.md`** — Status, workspace layout, and ADR range reflecting committed SDK + Registry foundation (AUD-01). _Acceptance:_ README matches tree; `pnpm check` green.
2. **Confirm GitHub protections** — branch protection/required checks observed on the remote; optionally add `CODEOWNERS` for tests/CI (AUD-05). _Evidence:_ settings screenshot/export or API record filed with milestone report.

## Batch 2B prerequisites (fold into 2B plan)

3. **Preserve clone/freeze boundaries (C1)** — every new public Registry method clones in/out, returns frozen copies where snapshot-like, and routes insertions through the store's first-wins guard. _Tests:_ mutation-attempt suites extended to `list`/`get`/`resolve*` results.
4. **Encode discovery edge semantics (C2)** — in-root symlink/junction following, non-directory entries ignored, deterministic duplicate handling, exact-match `resolveByCheck` (D5 from Batch 2A assessment).
5. **Implement Spec §§8–10 exactly (C3)** — stat-then-read manifest loading (65,536 B), YAML duplicate-key/alias limits, SDK validation, digesting, canonical containment, resolution-time filesystem revalidation with terminal `rejected` on any failure; sentinel no-execution tests through discovery **and** resolution; Windows+Linux containment fixtures.
6. **Keep clean-build property (C5)** — no new root-script reordering; SDK source mapping stays dev/test-only.

## Batch 2B implementation sequence

1. Manifest loader + YAML hardening (size/aliases/duplicate keys) with adversarial fixtures.
2. Discovery enumeration (roots order, codepoint sort, fan-out 256 default/override, inaccessible-root diagnostics).
3. Containment helpers (realpath, case-safe comparison, symlink/junction policy) + regular-file checks.
4. `registerCandidate` in Spec §7.3 order (operate modes per §11; duplicate diagnostics via store).
5. `resolveExact` full §10.2 revalidation + `resolveByCheck` exact-match; lifecycle integration tests incl. precedence under real records.
6. Architecture tests extended (allowed `node:fs/path/crypto`, still no child_process/loading/network/Core).
7. Milestone report with local evidence; observe one green Linux+Windows CI run (AUD-08) before claiming CI verification.

_Acceptance per step:_ Spec §15 Registry tests green locally; root suite green; no execution surface introduced (architecture tests + sentinel proof).

## Later MVP requirements (existing roadmap, unchanged)

Execution engine with separate-process supervision, timeouts/cancellation, output capture and local/isolated modes (M4, ADR-002/003) → first verification plugins (M5) → aggregation, quality gate, evidence/hashing, test-integrity rule (M6, ADR-009) → CLI, reports, exit codes (M7) → hardening/release (M8). SDK execution contracts already anticipate these without change.

## P1/P2 future work

Trust Pyramid mapping and risk-aware selection (FR-020/021), test-inventory comparison and mutation scope (FR-024/025), remote API and RBAC/audit service (FR-029–031), agent adapters (M10 in Implementation Plan), hosted platform/persistence (M11), advanced verification suites (M12).

## Open ADR decisions to schedule (non-blocking for 2B)

Evidence retention defaults (decision register #9); quantitative NFR targets (#11); plugin signing/provenance/update policy (#12, before any untrusted-execution claims); macOS CI inclusion (#8); license selection before public release (#10); transport framing/cancellation design at M4 start. Each needs its own ADR per `docs/adr/README.md` process when its milestone arrives.
