# BBC ttml-validator attribution

SubSight includes a client-side TypeScript port of checks from the
open-source BBC `ttml-validator` project:

- Source: https://github.com/bbc/ttml-validator
- License: BSD 3-Clause (see `LICENSE.md` and `BSD-3-Clause.txt`)
- Copyright (c) 2026, British Broadcasting Corporation

The port covers pre-parse checks (BOM, encoding, null bytes, XML
structure), XML/namespace/id checks, EBU-TT-D and IMSC Text constraints,
BBC Subtitle Guidelines checks, and DAPT profile checks, with Pass / Info
/ Warn / Fail reporting.

This software is a derivative work. It is not an official BBC product.
The BBC name is used only to identify the origin of the ported checks
and is not used to endorse or promote SubSight.

Redistributions of this port retain the BBC copyright notice, the list
of BSD 3-Clause conditions, and the disclaimer, as required by the
license.
