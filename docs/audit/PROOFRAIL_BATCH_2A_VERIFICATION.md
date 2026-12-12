# Proofrail — Batch 2A Independent Verification Matrix

Source-inspected 2026-12-11 (tests corroborate; conclusions from code, not pass counts).

## Runtime immutability — VERIFIED

| Guarantee                                          | Evidence                                                                                                                                                                            | Result |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Caller input mutation cannot reach stored snapshot | Snapshot validator builds fresh arrays/records/authorities (`snapshot.ts:166, 186-191, 222`); host-context validator builds a fresh context object (`host-context.ts:141-150`)      | ✅     |
| `hostContext` access cannot mutate internals       | Private `#hostContext` (`registry.ts:13`); getter returns `frozenClone` (`registry.ts:20-22`; deep freeze at `clone.ts:1-13`)                                                       | ✅     |
| `getPolicySnapshot()` cannot mutate internals      | Returns frozen clone of private policy (`registry.ts:24-26`)                                                                                                                        | ✅     |
| Successful update result cannot mutate internals   | Returns a _distinct_ frozen clone; stored object is the validator's fresh copy, never handed out (`registry.ts:33-35`)                                                              | ✅     |
| Update input mutation after success                | Validator copies records/authorities/arrays (same lines as above)                                                                                                                   | ✅     |
| Nested arrays/objects protected                    | `structuredClone` + recursive `Object.freeze` over the whole graph (`clone.ts:1-13`); immutability tests mutate nested authority/digest/arrays and re-read state                    | ✅     |
| Unsupported/malformed input fails safely           | Validators reject non-objects, unknown keys, bad provenance/digests, duplicates before any storage; construction throws `RegistryHostContextError`; updates preserve prior snapshot | ✅     |

## RegistryStore — VERIFIED

- Clone-before-storage and clone-before-retrieval: `deepClone(record)` on `add` (`registry-store.ts:45`) and per-record `deepClone` on `list` (`registry-store.ts:52`). Caller mutation of the original record or of listed copies cannot reach stored state (tested in `registry-store.test.ts`).
- Authority anti-aliasing: derivation copies `match.authority` (`registry-store.ts:34`); mutating the source policy afterwards does not change stored descriptors (tested).
- No silent overwrite: `add` returns `false` and changes nothing when the exact `id@version` key exists (`registry-store.ts:40-47`) — including when the existing record is terminally rejected.
- Public-API exposure: store and `StoredPluginRecord` are absent from `dist/registry.d.ts` (verified: only `#private`, constructor, `hostContext` getter, `getPolicySnapshot`, `updatePolicySnapshot`) and from the barrel. Residual observation AUD-04: `dist/registry-store.*` files ship in the package tarball file set, reachable only by relative-path imports inside the repo (package `exports` blocks specifier deep-imports) — not a supported API surface.

## Terminal rejection — VERIFIED

- Derivation: `integrityValid=false → "rejected"` precedes compatibility/disabled/approval (`lifecycle.ts:14-16`).
- Policy updates: loop skips `lifecycleState === "rejected"` records entirely (`registry-store.ts:57-59`); approval addition, disabled removal, and repeated updates cannot revive them (tested at store and registry level).
- Replacement: `add` refuses existing keys including rejected ones (tested).
- No confusion with ordinary states: incompatible/disabled/awaiting-approval derive from separate inputs (`compatible`, `disabled`, approval state) with `integrityValid=true`; tests cover every precedence tie-break (Spec §7.2).
- Design note: terminality is carried by **two** signals — the stored `lifecycleState` string (update gate) and the stored `integrityValid` boolean (derivation input). Either alone preserves the property under the intended API; tampering with both would require already-breaching the clone boundaries above.

## Host-context & snapshot validation — VERIFIED (requirement-by-requirement)

Core version via SDK strict parse (`host-context.ts:83`); contract exactly `1.0.0` (`:93`); host OS ∈ SDK enum (`:101-111`); fan-out default 256 with positive-safe-integer overrides (`:14, 113-125`); unknown/missing fields rejected in both validators; snapshot all-or-nothing (`snapshot.ts:225-228`); digest `^[0-9a-f]{64}$` (`snapshot.ts:10, 125`); duplicate tuple/disabled rejection (`snapshot.ts:176-184, 212-220`); provenance structure validated without any authentication claim; invalid updates preserve prior snapshot (`registry.ts:29-35`).

## Regression-test quality

Tests exercise real runtime mutation attempts (frozen-write attempts in strict-mode modules, nested tampering, aliasing probes) and assert post-attack internal state through fresh getter calls — not merely `isFrozen` checks. Coverage gaps are future-surface gaps (no discovery/resolution yet), not Batch 2A gaps. One residual: store `list()` returns unfrozen clones by design (harmless copies); external Registry getters return frozen clones — inconsistent freezing is intentional layering, noted in AUD-04's family.
