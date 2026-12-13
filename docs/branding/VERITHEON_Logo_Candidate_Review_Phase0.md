# VERITHEON Logo Candidate Review — Phase 0

**Status:** Candidate direction under review. This is **not** the final
approved production logo. Final approval is a separate explicit decision
before any visual-asset migration (Phase 5).  
**Reviewed:** 2026-12-12  
**Candidate file:** `assets/Veritheon Guardian Crest Logo.png` (preserved
byte-identical; SHA-256
`FE6556465E69ADA33CAF7A7DF0859914AE6DC7614C3ECB961938FE26C8179293`)

## What the candidate shows (observed)

- A geometric shield/crest mark in blue and cyan gradients with a central
  vertical crest element and two glowing eye forms — shield read as
  integrity/protection/trust, eyes as investigation/discovery/independent
  observation, crest as the independent verification core.
- A metallic "VERITHEON" wordmark below the mark, a horizontal rule with a
  four-point star, and the tagline "EXPLORE THE TRUTH. PROVE THE OUTCOME."
- Overall direction matches the brand doc: futuristic, intelligent,
  investigative, trustworthy; palette family aligns with Deep Trust Blue
  (`#102B50`), Electric Blue (`#2563EB`), and Signal Cyan (`#38BDF8`).
  Verified Green (`#10B981`) is absent, which is correct per ADR-013 (D4):
  green is a semantic status color, not a logo color.

## Measured file properties

| Property   | Value                                    |
| ---------- | ---------------------------------------- |
| Format     | PNG, 8-bit RGBA (color type 6)           |
| Dimensions | 1536 × 1024 px                           |
| File size  | 1,381,944 bytes                          |
| Background | Transparent — corner pixels measured A=0 |

## Production considerations (gaps to close before adoption)

1. **Transparency — present, with a caveat.** The background is genuinely
   transparent (not baked black). However, the cyan glow falloff is a soft
   halo; on Evidence White (`#F1F5F9`) light surfaces the pale glow edges
   will have low contrast and may look washed out. Intended primary use is
   on Obsidian/dark surfaces unless a light-surface variant is produced.
2. **Scalability — raster only.** No vector source accompanies the
   candidate. At 1536 px wide it is adequate for README/docs rendering
   (~520 px display width) but marginal for large banners, print, or retina
   hero placements, and fine detail (eye glints, inner crest lines, tagline
   letter-spacing) will degrade when scaled down. Production adoption needs
   a vector master (SVG) redrawn from this direction.
3. **Favicon suitability — not suitable as-is.** The full lockup (mark +
   wordmark + tagline) is illegible at 16×16 / 32×32. A favicon requires a
   simplified crest-only variant at small sizes, redrawn with bolder
   geometry and no glow.
4. **Monochrome variants — missing.** Single-color versions (solid black,
   solid white, single brand blue) are needed for print, documents, badges,
   and contexts where gradients/glow are inappropriate. Gradient metallic
   rendering does not reduce cleanly to one color without a redraw.
5. **Lockup separability.** Wordmark and tagline are baked into the raster.
   Reuse contexts (headers, social cards, docs chrome) need separated
   assets: crest-only, horizontal lockup, and stacked lockup. This candidate
   supplies only the stacked full lockup.
6. **Effects.** Glow and metallic gradients are presentation effects; they
   increase file size (1.38 MB for a logo) and reproduce poorly in print and
   at small sizes. A flat production variant should accompany any
   presentation variant.
7. **Filename.** The candidate filename contains spaces. On adoption
   (Phase 5, only after final approval), introduce a space-free production
   filename (e.g. `veritheon-guardian-crest-logo.png` plus SVG master). The
   original candidate file is preserved unmodified regardless.
8. **Color space.** Assumed sRGB (standard for PNG); confirm no embedded
   ICC profile requirements for print use during production asset creation.

## Recommendation

Treat the Guardian Crest as the **current candidate direction**, not an
approved production asset. Before Phase 5 visual migration, produce and
approve: vector master (SVG), crest-only mark, horizontal and stacked
lockups, monochrome variants, favicon set, and a light-surface variant —
then request the separate final logo approval decision. Existing Proofrail
assets remain in place until that approval.
