# Proofrail — Test and Verification Evidence Report

All commands executed in this audit on 2026-12-11 (Windows, Node 26, repo root) unless noted. No command was modified to skip checks; no test was edited.

| Command             | Exit | Result                                                                                   |
| ------------------- | ---- | ---------------------------------------------------------------------------------------- |
| `pnpm test`         | 0    | **181/181 passed**, 19 files (Core 76, SDK 56, Registry 49)                              |
| `pnpm typecheck`    | 0    | Pass — core, plugin-sdk, plugin-registry, root node configs                              |
| `pnpm lint`         | 0    | Pass (ESLint flat config; SDK/Registry architecture tests additionally guard boundaries) |
| `pnpm build`        | 0    | Pass — topological order (SDK before Registry); rebuilds gitignored `dist/` only         |
| `pnpm format:check` | 0    | Pass — "All matched files use Prettier code style!"                                      |
| `pnpm peers check`  | 0    | "No peer dependency issues found"                                                        |

## Test architecture assessment

- **Unit:** extensive and behavior-focused — Core inspection/config/init (incl. read-only sentinel), SDK version/range/manifest/execution grammars and bounds, Registry host-context/snapshot/lifecycle/store/immutability suites. Assertions check outcomes (states, diagnostics paths, mutation resistance), not implementation snapshots.
- **Integration:** filesystem-fixture tests in Core (init races via `wx`, inspector sentinel byte-identical tree) and Registry core-version-source harness agree with `packages/core/package.json` without runtime coupling. No cross-package end-to-end workflow exists yet (no CLI/execution to exercise) — correctly absent rather than faked.
- **Contract:** SDK schema fixtures double as the executable contract (Spec §17 criterion: docs/examples match tests); manifest example in tests mirrors the specification example values.
- **Security tests:** architecture suites in all three packages (import allowlists, forbidden tools/APIs), sentinel no-execution proof (Core), runtime-mutation/anti-aliasing suites (Registry), traversal/Windows-invalid/control-char tables (SDK paths, Registry snapshot/host validation).
- **Skipped/disabled tests:** none observed (no `.skip`/`.todo` in test runs; suites report full counts).
- **Typecheck/lint coverage:** strict TS across all packages incl. tests; ESLint recommended sets. `tsconfig.json` solution references all three packages.

## Integrity of the project's own verification (SRS §9.3)

- CI (`.github/workflows/ci.yml`) runs format → lint → typecheck → test → build on Ubuntu+Windows with frozen lockfile, least-privilege permissions, SHA-pinned actions, and no `continue-on-error` — required checks cannot silently pass **in the workflow definition**.
- Gaps (AUD-05): no `CODEOWNERS`, branch-protection, or test-weakening detection mechanism is tracked in the repository, and GitHub-side settings/run history are **UNVERIFIED** from repo files alone. Test-integrity enforcement beyond CI definition is therefore a process control to confirm with the repo owner, not something this audit can certify.

## Limitations of this evidence

Local Windows execution only in this audit; Linux CI leg and any GitHub Actions run for `c709554`/`a5de2ff` are **UNVERIFIED** here. Build reproducibility was corroborated by clean-dist rebuilds during Batch 1/2A work and this audit's successful rebuild, not by a fresh-clone CI run.
