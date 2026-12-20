# Folder Structure

```
src/
  app/                          Routes only — composition, no business logic
    page.tsx                    Landing page
    (console)/                  Route group for the authenticated app shell
      layout.tsx                 Wraps every console page in <AppShell>
      overview/page.tsx
      validation/page.tsx
      safe-space/page.tsx
      explorer/page.tsx
      reports/page.tsx
      settings/page.tsx
      bbc-validator/page.tsx
      sop/[studio]/page.tsx

  components/
    ui/                         Generic, app-agnostic primitives
                                (Button, Card, Badge, Progress, Switch, Tabs,
                                Select)
    layout/                     Structural chrome (Sidebar, Topbar, AppShell)
    common/                     Small reusable pieces with no feature ownership
                                (EmptyState, LiveClock, DonateLink, PortfolioLink)
    subtitle/                   Presentational components specific to subtitle
                                data (SeverityBadge, CueRow, CueInspector —
                                shared by Explorer and Safe Space)
    landing/                    Landing-page-only sections (Hero, FeatureGrid,
                                SubtitleDriftBackground, SiteHeader)

  features/                     One folder per product feature. Each owns its
                                own client components and reads the global
                                store — this is where "screen logic" lives.
    upload/                     File picker
    sample/                     Bundled demo TTML for "See sample scan"
    parser/                     TTML parsing (see below — deliberately also
                                usable outside `features/`, hence its own
                                barrel export)
    validation/                 Validation run + per-validator checklist
    reports/                    Reports dashboard panel
    safe-space/                 Preview frame, manual QC player, QC report, timeline
    settings/                   Profile + validator toggle panel
    explorer/                   Cue table + inspector panel
    overview/                   Dashboard summary panel
    bbc-validator/              BBC TTML validator results panel
    studio-sop/                 Per-studio SOP checklist panel

  store/
    document-store.ts           The global Zustand store — current
                                document, validation report, active
                                profile, upload timestamp. See
                                Architecture.md#global-store.

  hooks/                        Derived-data glue around the store
    use-qc-summary.ts           Score, severity counts, per-validator
                                pass/fail — computed once, read by
                                Overview, Validation, and Reports
    use-issues-by-cue.ts        Validation issues grouped by cue id

  services/                     Orchestration with no React dependency
    document-service.ts         Dispatches a file to the right parser
    validation-service.ts       Runs the validator registry, flattens
                                reports, computes QC score
    report-export.ts            Builds sanitized HTML/JSON/CSV downloads

  validators/                   The plugin system
    base-validator.ts           Shared result-building helper (not the contract)
    registry.ts                 The one file you edit to add a validator
    xml-validator.ts
    timing-validator.ts
    style-validator.ts
    metadata-validator.ts
    region-validator.ts
    safe-space-validator.ts
    bbc/                        Client-side port of bbc/ttml-validator

  lib/
    utils.ts                    `cn()` class-merging helper

  types/
    subtitle.ts                 Format-agnostic domain types
    ttml.ts                     TTML-specific raw parse-tree types
    validation.ts                Validator contract + issue/report types
    manual-review.ts            Manual QC verification status and notes
    index.ts                    Barrel export

  constants/
    profiles.ts                 QC_PROFILES
    qc-rules.ts                 Per-profile duration, line-length, reading-speed, and safe-area thresholds
    aspect-ratios.ts             ASPECT_RATIOS
    navigation.ts                NAV_ITEMS
    donation.ts                  DONATION_URL
    portfolio.ts                 PORTFOLIO_URL

  utils/
    timecode.ts                 Clock-time / offset-time ↔ milliseconds
    geometry.ts                 TTML lengths and safe-area rectangles
    cue-stats.ts                Cue text, duration, and reading-speed counts
    generate-subtitle-lines.ts  Procedural generator for landing-page background
    sanitize.ts                 HTML/CSV/filename sanitization helpers
    playback.ts                 Cue lookup, SMPTE timecode, timeline duration
    subtitle-encoding.ts        UTF-16 BOM decode before XML parse
    xml-errors.ts               Operator-facing XML parser messages

  styles/
    globals.css                 Tailwind entrypoint + base layer tokens
```

tests/                          Node test suite run by `npm test`
scripts/verify-qc.ts            Sample/BBC smoke checks

## Why `features/parser` lives under `features/` but is imported like a service

Every other folder under `features/` is a *screen* (a panel with client
components). The parser is different — it's pure logic with a barrel
export (`features/parser/index.ts`) and is consumed by
`services/document-service.ts`, never directly by a component. It's kept
under `features/` rather than promoted to a top-level `parser/` folder
because it is still scoped to "the subtitle parsing feature" conceptually,
and colocating it next to `validation/` keeps the two halves of "ingest →
check" easy to find together.

## Where a new file should go

- A new file format parser → `features/parser/` (e.g. `srt-parser.ts`),
  normalizing into the same `SubtitleDocument` type.
- A new validator → `validators/` + one line in `validators/registry.ts`.
- A new page → `app/(console)/<route>/page.tsx`, with its screen logic in
  a matching `features/<name>/` panel component.
- A new generic, reusable UI primitive with no subtitle-domain meaning →
  `components/ui/`.
- A new piece of subtitle-domain presentation (renders a `SubtitleDocument`
  or its parts) → `components/subtitle/`.
