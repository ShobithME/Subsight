# Architecture

## Layering

SubSight is organized into strict layers. Each layer only knows about the
one below it — nothing reaches "up":

```
app/            route definitions + page composition only
  ↓
features/       feature-scoped UI that orchestrates the store + services
  ↓
store/          the single global document store (Zustand)
hooks/          derived-data glue around the store (e.g. QC summaries)
  ↓
services/       orchestration: "run every validator", "ingest a file"
  ↓
validators/     the plugin registry + individual validator implementations
parser/         TTML → SubtitleDocument
  ↓
types/ · lib/ · utils/ · constants/   pure, dependency-free foundations
```

**No business logic lives inside a React component.** Components render
state and call the store/hooks/services; the actual parsing and validation
logic is plain TypeScript that has no React import in sight. This is why
`src/features/parser` and `src/validators` are fully unit-testable without
mounting anything.

## Global store

`src/store/document-store.ts` is the single source of truth for "the
document currently being QC'd" — `document`, `validationReport`,
`activeProfileId`, `enabledValidators`, `uploadedAt`, and the
loading/error flags around them. Every console page reads from it
directly via `useDocumentStore`.

**Why Zustand and not React Context:** Context re-renders every consumer
on any change to the value passed down. Zustand's selector API lets each
component subscribe to only the slice it actually reads.

**Why validator toggles live in the store:** Settings used to keep them
as local state, but validation itself now has to know which plugins to
skip. That makes the toggles a second consumer of the same state, so
they belong in the store. Safe Space's selected preview ratio and cue
remain local, because nothing else reads them.

**No persistence.** The store is in-memory only and resets on reload.
There is no backend or database. Subtitle text is not written to
browser storage.

## Data flow, end to end

1. A user picks or drops a file in `UploadDropzone`, **or** clicks
   "See sample scan" on the landing page.
2. Either path calls a `useDocumentStore` action (`loadFile` or
   `loadSample`), which calls `ingestSubtitleFile` or `parseTTML`.
3. `parseTTML` runs the raw XML through `fast-xml-parser` in
   preserve-order mode, then `normalizeTTMLDocument` converts the
   ordered tree into the format-agnostic `SubtitleDocument` type.
4. The resulting `SubtitleDocument` is written into the store and
   `runValidation` runs immediately, so upload is also the QC pass.
5. `runValidation` (`services/validation-service.ts`) iterates the
   enabled entries in `VALIDATOR_REGISTRY`, passing the active
   profile's rule set, and writes the `ValidationReport` back into
   the store. Safe Space reads those findings to highlight flagged
   regions, cues, and issue codes on the preview and timeline.
6. `useQCSummary` derives score/severity counts/per-validator
   pass-fail from that report for Overview, Validation, and Reports.

## Why the `SubtitleDocument` type is format-agnostic

The type in `types/subtitle.ts` has no TTML vocabulary in it (no `tt`,
`div`, `xml:id`) — that vocabulary is confined to the parser. When
SRT/VTT/SCC parsers are added later, they normalize into the same
`SubtitleDocument` shape.

## Validators

Every validator implements the `Validator` interface
(`types/validation.ts`):

```ts
interface Validator {
  readonly name: string;
  readonly description: string;
  validate(document: SubtitleDocument, context: ValidationContext): ValidationResult;
}
```

`ValidationContext` carries the active profile id and its `QCRuleSet`
(minimum duration, line length, reading speed, safe-area insets, and
studio-specific format checks). Netflix, Disney+, and Amazon MGM use
the published timed-text limits for those deliveries. Validators stay
pure with respect to the document they are given.

The six registered validators:

- **XMLValidator** — well-formedness of retained source text, missing
  body, duplicate ids, missing cue ids, empty document/cues.
- **TimingValidator** — missing/unresolved times, negative or zero
  duration, min/max duration, overlaps, out-of-order cues, short gaps,
  reading speed.
- **StyleValidator** — unresolved/circular style refs, invalid colour
  and font size, line count, characters per line.
- **MetadataValidator** — language, title, frame rate, extent, and
  frame-based times without a declared rate.
- **RegionValidator** — missing/duplicate ids, unresolved references,
  out-of-bounds or empty geometry, unused/overlapping regions.
- **SafeSpaceValidator** — region boxes measured against title-safe
  and action-safe insets from the active profile.

## Safe Space

The preview frame draws title-safe and action-safe guides using the
active profile's insets, and positions each subtitle at its authored
region origin/extent. Pixel coordinates are converted through the
document's `tts:extent` when present. `SafeSpaceValidator` is the
place that judges those boxes; the canvas only renders them.

Safe Space also hosts the Manual QC Verification Player. Local video
is attached with `URL.createObjectURL` and `preload="metadata"`. The
player never reads video through `arrayBuffer` or `FileReader`. With
no video, playback is simulated from the subtitle timeline. Cue sync
uses `requestVideoFrameCallback` with a `requestAnimationFrame`
fallback and a binary search over sorted cues. React re-renders only
when the active cue set changes. The right-hand QC report lists the
flagged cues for the selected SOP, with each cue's errors, warnings,
and manual verification buttons. Clicking a flagged cue or report item,
or a cue in the timeline, jumps to that cue's start and starts playback
on local video or the simulated timer. Operators can confirm, dismiss,
or leave issues unreviewed and add a local note. Those reviews stay in
the in-memory store.

`PAR` (pixel aspect ratio) is shown as an assumed `1:1` because TTML
carries no PAR attribute.

## Safe Space's timeline and shared inspector

The subtitle timeline emits `onSelect(id)` and owns no other state.
`SafeSpaceCanvas` decides what "selected" means for the preview and
inspector. The inspector (`components/subtitle/cue-inspector.tsx`) is
shared by Safe Space and Subtitle Explorer.

## Reports

Reports read the latest in-memory validation run and follow the
top-right studio selection. A studio SOP report contains only that
SOP's QC results. BBC TTML Validator results appear on Reports only
when BBC TTML Validator is selected. The Reports tab defaults to a
Simple Summary and can switch to a Detailed Technical view. Export
writes HTML, JSON, and CSV through `services/report-export.ts` in the
selected mode and scope; nothing is uploaded. HTML values are escaped,
CSV fields neutralize formula prefixes, and download names are sanitized.
When any issue has been confirmed, dismissed, or annotated, Reports and
the HTML, JSON, and CSV exports include the manual review status and note.

## BBC TTML Validator

`src/validators/bbc/` is a browser-only port of bbc/ttml-validator.
It inspects the original file bytes for BOM, encoding, and null-byte
problems, then applies the BBC and DAPT constraint sets. Full libxml2
XSD processing is represented by a structural schema gate plus the
semantic checks that follow XSD in the original tool. The BBC name
identifies the origin of the ported checks and is not an endorsement.

Studio SOP views (`/sop/[studio]`) and the BBC validator view
(`/bbc-validator`) are selected from the top-right studio dropdown so
the primary sidebar stays limited to the original console tabs.

## Security and failure handling

Parsing rejects empty files, files over 10 MB, malformed XML, and
entity declarations. A DTD is stripped only for parsing so the BBC
DTD rule can still flag the original source. UTF-16 files with a BOM
are decoded before XML parsing. A validator or BBC check that
throws is recorded as a finding instead of crashing the console. React
error boundaries keep a render failure from blanking the whole app.

## Styling

Tailwind tokens (`tailwind.config.ts`) encode the palette and type
scale as named values (`base`, `ink`, `signal`, `scope`, `severity`).
UI primitives in `components/ui` are hand-built in the shadcn/ui
pattern.
