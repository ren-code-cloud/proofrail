# Proofrail — Batch 2B Readiness Assessment

Batch 2B scope assumed throughout: plugin discovery, manifest loading/validation, registration, containment, and resolution-time revalidation inside `@proofrail/plugin-registry` (per ADR-012 §5 / Spec §§7–11). Execution remains out of scope.

## Area-by-area readiness

| Area                                          | Ready?                  | Evidence / prerequisite                                                                                                                                                                                                                                      |
| --------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Discovery (explicit roots, trusted authority) | ✅ Ready                | Root/candidate types + trusted-boundary rules specified (Spec §§8.1, 11; ADR-012 §2.7); fan-out default/option exists (`host-context.ts:14`); deterministic ordering rules fully specified (Spec §8.3)                                                       |
| Manifest validation                           | ✅ Ready                | SDK `validatePluginManifestValue` verified; Registry must add only the loader layer: stat-size cap (65,536 B), YAML parse with duplicate-key rejection + `maxAliasCount: 100` (pattern already proven in Core `config/parse.ts:33`), digest over exact bytes |
| Integrity & provenance                        | ⚠ Ready with safeguards | Manifest-digest binding + resolution revalidation specified (Spec §10); publisher authenticity/whole-package integrity explicitly future — 2B must not overclaim hash-as-authenticity                                                                        |
| Approval & compatibility                      | ✅ Ready                | Snapshot validator + lifecycle derivation implemented and tested; compatibility via SDK `evaluateCompatibility` + Registry OS check (Spec §5.7)                                                                                                              |
| Registration                                  | ✅ Ready                | Store first-wins/clone boundaries in place; 2B must validate-then-insert in Spec §7.3 order and convert store `add()` boolean into duplicate diagnostics                                                                                                     |
| Containment (realpath/symlink)                | ⚠ Ready with care       | Rules fully specified (Spec §9); no containment code exists yet — this is 2B's main new security surface (see conditions)                                                                                                                                    |

## Conditions (must be incorporated into the Batch 2B plan)

- **C1 — Preserve immutability boundaries in new public methods.** `list`/`get`/`resolveExact`/`resolveByCheck` must return clones (frozen where snapshot-like), registration must clone-in, and no public method may expose store records or internal paths beyond the descriptor contract. This protects the verified F-01/F-02 properties from regressing.
- **C2 — Encode adopted discovery edge semantics in tests/code:** non-directory root entries ignored; symlink/junction candidates followed only when canonical location stays inside the root; duplicate candidates deterministic (root order → codepoint-sorted names); `resolveByCheck` exact-match with `[]` for syntactically invalid IDs (adopted in Batch 2A assessment D5; not yet in normative text — record in 2B milestone notes, no spec change needed unless reviewers prefer one).
- **C3 — Resolution must implement Spec §10.2 in full** (plugin-dir/entrypoint/config re-resolution + containment + `stat`, manifest re-read/revalidate, registered+approval digest comparison), with any failure ⇒ `ResolutionFailure` + terminal `rejected`; entrypoint contents never read.
- **C4 — Documentation hygiene at commit time:** update `README.md` Status/Layout/ADR range (AUD-01) in the Batch 2B commit so committed docs match the tree; keep `pnpm format:check` green.
- **C5 — Keep the clean-build property:** new Registry code must continue to typecheck/test without sibling `dist/` (paths + Vitest alias) and emit only bare `@proofrail/plugin-sdk` imports.

## Non-blocking observations

Fan-out value is already fixed (default 256); constructor host-context validation behavior is implemented and tested; SDK nits AUD-02/AUD-03 are inherited harmlessly. No ADR/specification amendment is required to start Batch 2B.

## Decision

**READY WITH CONDITIONS** — conditions C1–C5 above, all addressable inside Batch 2B scope. No material architectural, security, integrity, or contract issue blocks starting. This decision concerns Batch 2B readiness only and implies nothing about overall MVP completion.
