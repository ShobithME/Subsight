# SubSight

An enterprise subtitle and caption quality-control platform for media
post-production teams. Upload a TTML document (or load the bundled
sample scan) and SubSight parses it, runs a six-validator QC suite,
and shows the same document across Overview, Validation, Safe Space,
Subtitle Explorer, and Reports.

## Stack

- **Next.js 15** (App Router) · **React 19** · **TypeScript** (strict)
- **Zustand** for the global document store
- **Tailwind CSS** for styling, hand-built primitives in the shadcn/ui style
- **fast-xml-parser** for TTML parsing
- **Lucide React** for icons

## Getting started

```bash
npm install
npm run dev
npm test
npm run typecheck
npm run lint
npm run build
```

Open [http://localhost:3000](http://localhost:3000). The landing page is
public; the console lives under `/overview`, `/validation`, `/safe-space`,
`/explorer`, `/reports`, and `/settings`. Studio SOPs and the BBC TTML
Validator are opened from the compact studio dropdown in the top-right
of the console. **Portfolio** opens Shobith's portfolio in a new tab.
**Support SubSight** opens a hosted Razorpay donation page in a new tab;
the app does not collect payment details.

**Two ways to load a document:** upload a `.ttml`/`.xml` file from the
Validation or Explorer page (click or drag-and-drop), or click
**"See sample scan"** on the landing page. The document is parsed and
QC'd immediately; the result is shared across Overview, Validation,
Safe Space, Explorer, and Reports. Safe Space highlights flagged cues
on the preview frame and timeline.

## What the app does

- **One global document store** (`src/store/document-store.ts`). Uploading
  a document on any page populates Overview, Validation, Safe Space,
  Subtitle Explorer, and Reports at once.
- **TTML parser** (`src/features/parser`) that preserves mixed span
  content and `<br/>` line breaks, resolves clock/offset/frame/tick
  times, honours `dur`, and reads region origin/extent plus
  `tts:extent`.
- **Six validators** with real rule logic: XML structure, timing,
  style/line length, metadata, regions, and title/action-safe placement.
- **Delivery profiles** (Default, Netflix, Disney+, BBC, Amazon MGM, MGM)
  swap QC thresholds. Netflix, Disney+, and Amazon MGM apply the
  published timed-text limits named on each SOP: Netflix Timed Text
  Style Guide, Disney+ IMSC 1.1, and Prime Video DFXP/TTML & SMPTE-TT.
  Default and BBC keep SubSight house thresholds. Each studio SOP has
  its own console view, selected from the top-right studio dropdown
  alongside the BBC TTML Validator.
- **BBC TTML Validator** — a client-side TypeScript port of
  [bbc/ttml-validator](https://github.com/bbc/ttml-validator)
  (BSD 3-Clause). It runs pre-parse, XML, EBU-TT-D / IMSC Text, BBC
  Subtitle Guidelines, and DAPT checks locally, with Pass / Info / Warn
  / Fail reporting. See `third_party/bbc-ttml-validator/`. SubSight is
  not an official BBC product.
- **Settings** can disable individual validators and change the active
  profile; the next validation run uses those choices.
- **Safe Space** preview with title-safe/action-safe guides, authored
  region placement, a clickable timeline, the shared cue inspector, and
  a Manual QC Verification Player. Local video is streamed with
  `URL.createObjectURL`. Without video, playback is simulated. The
  right-hand QC report lists flagged cues for the selected SOP. Clicking
  a flagged cue jumps to its start and starts playback so the tester can
  confirm, dismiss, or annotate the issue. Those reviews appear on
  Reports and in exports.
- **Reports** open on a Simple Summary for clients, with a toggle to a
  Detailed Technical view for QC engineers. The report and its HTML,
  JSON, and CSV exports follow the studio selected in the top-right
  dropdown: one SOP, or the BBC TTML Validator. Nothing is uploaded.
- **Privacy.** Subtitle files are read with the browser File API. Local
  video is attached with `URL.createObjectURL`. Source media never leaves
  the operator's computer. The document store is in-memory only and is
  not written to `localStorage`, cookies, or a server.
- **Hardening.** Uploads are capped at 10 MB. Entity declarations are
  rejected. A DTD is kept on the original source so the BBC DTD rule can
  flag it, and the parser strips it only while reading the document.
  UTF-16 files with a BOM are decoded before parse. HTML reports escape
  cue text, CSV exports neutralize spreadsheet formulas, and the app
  sends CSP and related security headers.

## Documentation

- [`docs/Architecture.md`](docs/Architecture.md) — layering, data flow, the
  global store, and the reasoning behind each major decision.
- [`docs/Security.md`](docs/Security.md) — local-only privacy model,
  sanitization, and security headers.
- [`docs/Testing.md`](docs/Testing.md) — `npm test` coverage and the
  other verification scripts.
- [`docs/FolderStructure.md`](docs/FolderStructure.md) — what lives where.
- [`docs/Contributing.md`](docs/Contributing.md) — conventions for adding
  code, including walkthroughs for adding a validator and reading from the
  store.
