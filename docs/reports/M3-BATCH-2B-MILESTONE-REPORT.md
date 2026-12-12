# Proofrail M3 Batch 2B — Milestone Report

**Plan:** PR-IMP-2B-001 · **Baseline:** `a5de2ff` (re-confirmed at Phase 0) → working tree on `main`, nothing committed by this batch · **Date:** 2026-12-11

## 1. Starting/ending commits

Start `a5de2ff4b6c265f02474165f1c326baf881a5641`. End: uncommitted working-tree changes on `main` (no commit created by Batch 2B). Pre-existing untracked `docs/audit/` from the preceding audit was left untouched, unstaged, and uncommitted per authorization.

## 2. Exact files changed

New:

- `packages/plugin-registry/src/manifest-loader.ts` — bounded YAML manifest read/parse + SHA-256 digest
- `packages/plugin-registry/src/discovery.ts` — configured-root enumeration (depth-1, deterministic, fan-out, hidden/non-dir/escape semantics)
- `packages/plugin-registry/src/containment.ts` — canonical realpath containment + regular-file checks
- `packages/plugin-registry/src/manifest-loader.test.ts`
- `packages/plugin-registry/src/discovery.test.ts`
- `packages/plugin-registry/src/resolution.test.ts`
- `docs/reports/M3-BATCH-2B-MILESTONE-REPORT.md` (this report)

Modified:

- `packages/plugin-registry/src/registry.ts` — `registerCandidate`, `discoverFromRoots`, `list`, `get`, `resolveExact`, `resolveByCheck` + §10.2 revalidation
- `packages/plugin-registry/src/registry-store.ts` — `has`/`get`/`markRejected`, internal `configurationSchemaPath` on stored records
- `packages/plugin-registry/src/types.ts` — `PluginLookupResult`, `RegistryDiscoveryResult`
- `packages/plugin-registry/src/index.ts` — export the two new types
- `packages/plugin-registry/src/architecture.test.ts` — allowlist extended for Batch 2B (`yaml`, `node:fs/promises|path|crypto`); process/network/dynamic-loading bans retained
- `packages/plugin-registry/package.json` — added `yaml ^2.9.1`
- `pnpm-lock.yaml` — Registry `yaml` importer entry
- `README.md` — C4: SDK/Registry status, layout, ADR-001..ADR-012 range, dependency direction

Untouched: SDK, Core, ADR-012, Specification, root scripts/CI, `docs/audit/`.

## 3. New and modified public APIs

- `PluginRegistry.registerCandidate(input): Promise<RegistrationOutcome>`
- `PluginRegistry.discoverFromRoots(roots): Promise<RegistryDiscoveryResult>`
- `PluginRegistry.list(filter?)`, `get(id, version): PluginLookupResult`, `resolveExact(id, version)`, `resolveByCheck(checkId)` — all return frozen clones / disconnected copies
- Internal (not exported): `loadPluginManifest`/`readManifestFile`/`parseManifestBytes`, `discoverCandidates`, containment helpers, `RegistryStore`

## 4. Specification-to-test traceability (summary)

Spec §8.6/§5 → `manifest-loader.test.ts` (valid, malformed/duplicate-key/alias-flood/oversized/empty, unsupported version/range, sentinel). Spec §§8.1–8.5 → `discovery.test.ts` (official/third-party, ordering, duplicates across roots, hidden/non-dir/missing-manifest, fan-out, missing root, repeated discovery, symlink escape, in-memory byte equality/mismatch, missing entrypoint/config). Spec §§9–10 → `resolution.test.ts` (exact success, unknown identity/version, manifest change, entrypoint/config deletion, escaping symlink replacement, non-terminal disabled↔re-enabled, frozen results, sentinel untouched). Spec §7 lifecycle/trust → `discovery.test.ts` + Batch 2A suites (precedence, approval digest-exactness, official default). C1 immutability extended to all new methods (frozen list/resolve results, clone-in registration).

## 5. Discovery decision table (as implemented)

Configured `DiscoveryRoot[]` in caller order; trusted host designates `official-bundled` only. Immediate child directories only, codepoint-sorted, separators normalized. Hidden directories skipped with informational diagnostic. Non-directory entries emit diagnostics and are skipped. Fan-out default 256/root (host override); exceeding stops that root with `discovery-limit-exceeded`. Symlink/junction candidates followed only when canonical path stays inside the root. Directories without `proofrail.plugin.yaml` yield `missing-manifest` diagnostics. Duplicates (incl. overlapping roots and repeated discovery) are deterministic first-wins `rejected` outcomes; state unchanged. Candidate/root errors never abort sibling discovery.

## 6. Security invariants verified

Discovery ≠ approval; approval ≠ execution; entrypoint contents never read (sentinel tests in loader, discovery, and resolution suites); no `child_process`/dynamic import/network/database code (architecture tests + grep); canonical containment for plugin dir, entrypoint, config schema, and manifest; stat-before-read size enforcement; digest revalidation with terminal `rejected` on any §10.2 failure (manifest change, entrypoint/config deletion or escape); frozen/cloned public returns; first-wins store with terminal-replacement refusal. Residual TOCTOU between discovery and resolution is acknowledged (Spec §9.4) and mitigated — not eliminated — by revalidation.

## 7. Test commands and results (actually executed, Windows/Node 26)

- `pnpm --filter @proofrail/plugin-registry test` — **76/76 passed** (49 Batch 2A + 27 new)
- `pnpm test` — **208/208 passed** (76 Core + 56 SDK + 76 Registry), 22 files
- `pnpm typecheck` — pass · `pnpm lint` — pass · `pnpm build` — pass
- `pnpm format:check` — pass repo-wide · `pnpm peers check` — pass (Batch 2A/2B sessions)

## 8. Clean-build evidence

Removed both `packages/plugin-sdk/dist` and `packages/plugin-registry/dist`, then: `pnpm typecheck` passed with no `dist` present (D1 source mapping), `pnpm test` passed (208), `pnpm build` emitted SDK before Registry (topological), emitted Registry declarations contain only the supported public methods (no store seam) and bare `@proofrail/plugin-sdk` imports.

## 9. Remote CI status

**UNVERIFIED.** No GitHub Actions run was executed or observed in this batch; local Windows verification only. Linux-leg and remote-run evidence remain outstanding per audit AUD-08.

## 10. Known limitations and residual TOCTOU risk

- Filesystem races between registration and resolution are mitigated by §10.2 revalidation, not eliminated (Spec §9.4); execution-time containment remains the future supervisor's responsibility.
- Manifest digest covers manifest bytes only — not entrypoint/package integrity or publisher authenticity (Spec §10.4).
- Symlink tests self-skip on platforms/accounts that cannot create symlinks (none skipped on this Windows host; junction creation succeeded).
- No CLI, persistence, installation, signatures, or execution — by design (§4 exclusions).

## 11. C1–C5 acceptance status

- **C1 Immutability:** ✅ satisfied — clone-in registration, frozen-clone returns on every new public method, store seam unexported, tests mutate inputs/results and re-read state.
- **C2 Discovery semantics:** ✅ encoded — decision table above implemented and tested, incl. hidden-skip and non-directory diagnostics per authorization decisions.
- **C3 Spec §§8–10:** ✅ implemented — bounded YAML ingestion, stat-before-read, realpath containment, §10.2 revalidation with terminal rejection, entrypoint contents never read.
- **C4 Documentation:** ✅ README corrected (status/layout/ADR range/dependencies); this milestone report added. ADR index already contained ADR-012.
- **C5 Clean build:** ✅ verified locally as in §8; no test/CI weakening (architecture allowlist widened only for the spec-mandated `yaml` + `node:fs/path/crypto`, with process/network/dynamic-loading bans retained).

## 12. Human review status

**Pending human review.** Batch 2B is not committed. Recommended next milestone per roadmap: Batch 2C planning/implementation only on explicit authorization; execution-engine work (M4) remains out of scope.
