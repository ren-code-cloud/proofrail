# ADR-013 — Product Rebrand from Proofrail to VERITHEON

**Status:** Accepted (decisions D1–D6 approved 2026-12-12; implementation executed in separately reviewed phases)  
**Decision date:** 2026-12-12

## Context

The product was developed under the name Proofrail. The VERITHEON brand
identity (see `docs/branding/VERITHEON_Brand_Identity_v1.0.md`) defines the
product as Independent Engineering Verification Infrastructure with the
tagline "Explore the truth. Prove the outcome."

The existing mission, principles, and architecture already align with this
identity: independent verification, evidence first, and human accountability.
The rebrand therefore changes names, identifiers, assets, and active
documentation — not architecture, plugin contracts, security boundaries, or
verification behavior.

At decision time the packages are private (`private: true`, version `0.0.0`)
and unpublished, no CLI exists yet, and no npm ownership has been claimed.
Historical records (ADR-001 through ADR-012, `docs/audit/`, `docs/reports/`,
`docs/milestones/`) document past states and are evidence; rewriting them
would falsify that record.

## Decision

Rename the product from Proofrail to VERITHEON in a phased migration. Each
phase is independently reviewable, separately committed only after approval,
and gated by the full `pnpm check` (format, lint, typecheck, tests, build).

### D1 — Backward compatibility

- `veritheon.yaml` and `veritheon.yml` become canonical configuration
  filenames. `proofrail.yaml` and `proofrail.yml` continue to be accepted
  with deprecation diagnostics during the transition.
- `veritheon.plugin.yaml` becomes the canonical plugin manifest filename.
  Legacy manifest discovery is retained during the transition.
- `Veritheon*` API names are introduced as canonical; deprecated `Proofrail*`
  aliases are retained for one transition period and removed only in a later
  major change.
- User-defined plugin IDs are never silently rewritten. `org.veritheon.*` is
  the go-forward convention for first-party examples only.

### D2 — Historical records

ADR-001 through ADR-012, `docs/audit/`, `docs/reports/`, and
`docs/milestones/` are preserved without rewriting or renaming. This ADR
supersedes only the product-name references in those records; the
architectural decisions themselves stand. Active documents (README, PRD,
SRS, blueprint, plugin contract specification, ADR index) are updated.

### D3 — npm identity (deferred)

All packages remain private and nothing is published as part of the rebrand.
npm scope ownership is not a blocker for the internal rename. Before any
publication, ownership of the `@veritheon` scope must be verified and the
available alternatives presented for decision.

### D4 — Visual identity

Develop a new VERITHEON logo; a recolored Proofrail logo is not sufficient.
Approved palette:

| Token           | Hex       | Use                          |
| --------------- | --------- | ---------------------------- |
| Deep Trust Blue | `#102B50` | Primary brand surface        |
| Electric Blue   | `#2563EB` | Primary brand accent         |
| Signal Cyan     | `#38BDF8` | Highlight / discovery accent |
| Obsidian        | `#0B1220` | Dark background              |
| Evidence White  | `#F1F5F9` | Light background             |
| Verified Green  | `#10B981` | Semantic status color only   |

Verified Green is reserved for semantic "verified/passed" status; it is not
part of the primary logo palette. A candidate logo
(`assets/Veritheon Guardian Crest Logo.png`) exists and is under review in
`docs/branding/VERITHEON_Logo_Candidate_Review_Phase0.md`; it is **not** the
final approved production logo. Existing Proofrail assets are not deleted
until a new logo receives separate explicit approval.

### D5 — PRD and SRS

The draft PRD and SRS are updated in place to the VERITHEON name, preserving
requirements, technical meaning, architecture, and traceability. The
rebrand does not change product scope.

### D6 — GitHub repository rename (last)

The GitHub repository keeps its current name throughout implementation. It
is renamed only after all migration phases pass their acceptance criteria
and the rename receives explicit approval.

### Name mapping (summary)

| Current                      | Target                                      |
| ---------------------------- | ------------------------------------------- |
| Proofrail                    | VERITHEON                                   |
| `proofrail`                  | `veritheon`                                 |
| `@proofrail/core`            | `@veritheon/core`                           |
| `@proofrail/plugin-sdk`      | `@veritheon/plugin-sdk`                     |
| `@proofrail/plugin-registry` | `@veritheon/plugin-registry`                |
| `proofrail.yaml` / `.yml`    | `veritheon.yaml` / `.yml` (legacy accepted) |
| `proofrail.plugin.yaml`      | `veritheon.plugin.yaml` (legacy discovered) |
| `PROOFRAIL_VERSION`          | `VERITHEON_VERSION` (legacy alias retained) |
| “Trust what you verify.”     | “Explore the truth. Prove the outcome.”     |

Unchanged: third-party and standard names (pnpm, Node.js, TypeScript, ESLint,
Prettier, Vitest, Zod, YAML), schema keys, directory names, and all plugin
contract semantics.

## Alternatives considered

1. **Public-facing update only — rejected.** Package names, configuration
   filenames, and API identifiers would keep the Proofrail identity,
   contradicting the decision that VERITHEON is the complete replacement
   identity.
2. **Hard cutover with no backward compatibility — rejected.** Existing
   `proofrail.yaml` configurations and `Proofrail*` imports would silently
   stop working. Deprecated aliases and legacy filename acceptance cost
   little while packages are unpublished and will be removed in a later
   major.
3. **Rewrite historical documents — rejected.** ADRs, audits, reports, and
   milestone records are evidence of past decisions. Rewriting them would
   break traceability; a superseding ADR preserves it.
4. **Recolor the existing Proofrail logo — rejected.** The visual identity
   must express the VERITHEON meaning (shield, investigation, discovery
   lens/prism) rather than inherit the previous mark.

## Consequences

### Positive

- One consistent identity across product, packages, configuration, and docs.
- Users keep working configurations during the transition, with clear
  deprecation signals.
- Historical evidence remains intact and traceable to ADR-001…ADR-012.
- The future CLI (`veritheon`) is born under the correct name; no CLI rename
  debt exists.

### Trade-offs

- Dual filename/API surface must be maintained and tested during transition.
- Documentation sweeps must distinguish active documents from historical
  records; a case-insensitive audit (`Proofrail`/`proofrail`/`PROOFRAIL`)
  is required, with remaining hits allowlisted to compatibility code,
  this ADR, and historical records.
- npm `@veritheon` scope availability is unverified and deferred to the
  pre-publication decision (D3).

## Security and quality implications

- Plugin contracts, manifest schema semantics, discovery trust behavior, and
  execution boundaries are unchanged; only names and filenames change.
- Legacy configuration/manifest acceptance must be explicit and diagnosed,
  never silent: a `proofrail.yaml` or `proofrail.plugin.yaml` that is loaded
  produces a deprecation diagnostic.
- User-defined plugin IDs (`org.proofrail.*` and others) are user data and
  must not be rewritten by tooling.
- Every phase must pass `pnpm check`; a phase that introduces unrelated
  features or refactoring violates this decision.
