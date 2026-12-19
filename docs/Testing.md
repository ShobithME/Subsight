# Testing

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

`npm test` runs the Node test suite in `tests/`:

- TTML parser, mixed content, time resolution, and malformed input
- All six core validators
- BBC `ttml-validator` port: sample fail, compliant fixture, BOM, null
  bytes, encoding, EBU-TT-D / BBC layers, and DAPT flavour
- Netflix, Disney+, and Amazon MGM / Prime Video SOP thresholds
- HTML / JSON / CSV export sanitization
- File ingest rejection for empty, corrupt, unsupported, and oversized
  files, plus UTF-16 LE/BE decoding
- Manual QC playback lookup, SMPTE timecode, and review summaries
- Manual review fields in HTML, JSON, and CSV exports
- Parse and QC of a 2,000-cue document
- Rejection of deeply nested XML and a pathological XMLValidator input

`scripts/verify-qc.ts` remains a focused smoke script for the sample
scan and BBC fixtures:

```bash
npx tsx scripts/verify-qc.ts
```
