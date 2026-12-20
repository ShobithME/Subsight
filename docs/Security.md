# Security and privacy

SubSight is a local-only QC tool. Customer TTML and local video stay in
the browser.

## Local-only processing

- Subtitle files are read with `File.arrayBuffer()` and `TextDecoder`.
  UTF-16 LE/BE files with a BOM are decoded to a Unicode string before
  XML parsing.
- Local video is attached with `URL.createObjectURL` and streamed by
  the browser. Video bytes are not copied through `arrayBuffer` or
  `FileReader`.
- The Zustand document store is in-memory only. Reloading the page
  clears the document.
- There is no backend, database, analytics beacon, or upload endpoint
  for customer media.
- Donations are optional. The Support SubSight control is a normal
  link to a hosted Razorpay page. SubSight does not embed checkout,
  collect card or bank details, or load Razorpay scripts.
- The Portfolio control is a normal link to Shobith's public portfolio.
  SubSight does not embed or load scripts from that site.
- Report downloads are created as browser `Blob` URLs.

## Input handling

- Only `.ttml` and `.xml` files are accepted.
- Files larger than 10 MB are rejected before parse.
- The parser rejects empty files, malformed XML, missing `<tt>` roots,
  `ENTITY` declarations, and documents nested deeper than 64 elements.
  A `DOCTYPE` is removed only for parsing so the BBC DTD rule can still
  flag the original file. Parser failures use a short operator-facing
  message instead of the raw XML parser string.
- XML parsing uses `fast-xml-parser` 5.12.1, which includes the
  XMLValidator ReDoS fix.
- BBC pre-parse checks still inspect BOM, encoding, and null bytes on
  the original bytes.

## Export sanitization

- HTML reports escape `& < > " '` in document-derived text and ship
  with a restrictive CSP meta tag.
- CSV exports prefix cells that start with `=`, `+`, `-`, `@`, tab, or
  CR so spreadsheet apps do not treat them as formulas.
- Download filenames strip path segments and unsafe characters.

## Headers

`src/middleware.ts` sets a per-request `Content-Security-Policy` with a
script nonce. `next.config.ts` sets:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy`
- `Cross-Origin-Opener-Policy: same-origin`

The CSP allows Next.js scripts through a request nonce and `blob:` media
for local video preview. `style-src` still allows inline styles because
the preview frame and timeline set layout through React style attributes.
It does not allow third-party script or media hosts.

## BBC attribution

The BBC TTML Validator checks are a client-side port of
[bbc/ttml-validator](https://github.com/bbc/ttml-validator),
Copyright (c) 2026 British Broadcasting Corporation, BSD 3-Clause.
See `third_party/bbc-ttml-validator/`. SubSight is not an official BBC
product.
