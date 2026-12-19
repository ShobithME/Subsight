# Contributing

## Code style

- **Strict TypeScript.** No `any`. If a type is genuinely unknown, model it
  as `unknown` and narrow it — don't reach for `any` to move faster.
- **One responsibility per component/function.** If a component both
  fetches state and renders a table, split it — see `ValidationPanel` vs.
  `ValidationResults` for the pattern this project follows.
- **No business logic inside a React component body.** If you're writing a
  `for` loop over subtitle data or comparing timecodes inside a `.tsx`
  file, that logic belongs in `services/`, `validators/`, or `utils/`,
  called from a hook.
- **Centralize constants.** No magic numbers or inline string unions
  repeated in more than one place — add them to `constants/`.
- **Document every exported function** with a `/** ... */` comment
  explaining *why*, not just restating the signature. Skip comments that
  only restate what the code already says.

## Reading and writing the global store

If a page needs to know about "the current document" or "the current
validation report," it reads from `useDocumentStore` — it does not fetch
or parse anything itself, and it does not keep its own copy in `useState`.

```ts
const document = useDocumentStore((state) => state.document);
const runValidation = useDocumentStore((state) => state.runValidation);
```

Always select the narrowest slice you need (`(state) => state.document`,
not `(state) => state`) — this is what keeps an update to one field from
re-rendering every component that touches the store.

**When something belongs in the store vs. local state:** if more than one
page/feature needs to read it, it goes in the store. Validator enable
toggles live in the store because validation itself reads them. Safe
Space's selected preview ratio stays local `useState`. Don't promote
something to the store speculatively; add it when a second consumer
actually needs it.

**Adding a new store field:** extend `DocumentStoreState` in
`src/store/document-store.ts`, initialize it in `create()`'s returned
object, and update it from whichever action changes it. Don't create a
second store — there is exactly one global store in this app, matching
the one shared entity (the active document) it manages.

## Adding a new validator

This is the most common extension point in the codebase, so it's worth
spelling out exactly:

1. Create `src/validators/my-thing-validator.ts`:

   ```ts
   import type { SubtitleDocument } from "@/types/subtitle";
   import type { Validator, ValidationResult } from "@/types/validation";
   import { BaseValidator } from "@/validators/base-validator";

   export class MyThingValidator extends BaseValidator implements Validator {
     readonly name = "MyThingValidator";
     readonly description = "Checks ...";

     validate(document: SubtitleDocument, context: ValidationContext): ValidationResult {
       const startedAt = performance.now();
       const issues: ValidationIssue[] = [];

       // ... push ValidationIssue objects into `issues` ...
       // Profile thresholds are on `context.rules`.

       return this.buildResult(issues, startedAt);
     }
   }
   ```

2. Pick a namespaced error code prefix that isn't already reserved (check
   the doc comment at the top of each existing validator file) and use it
   for every `errorCode` you emit, e.g. `MYTHING_SOME_PROBLEM`.

3. Register it in `src/validators/registry.ts`:

   ```ts
   import { MyThingValidator } from "@/validators/my-thing-validator";
   // ...
   export const VALIDATOR_REGISTRY: readonly Validator[] = [
     // ...existing validators,
     new MyThingValidator(),
   ];
   ```

That's it. `ValidationService`, the Validation page, and Settings' toggle
list all iterate the registry generically — none of them need to change.

## Adding a new subtitle source format

1. Add raw parse-tree types to `src/types/<format>.ts` if the format needs
   an intermediate shape (see `types/ttml.ts`); skip this if the format is
   simple enough to normalize directly.
2. Implement `src/features/parser/<format>-parser.ts`, exporting a
   `parse<Format>(input, fileName?) => SubtitleDocument` function that
   normalizes into the existing `SubtitleDocument` type — don't add
   format-specific fields to that type; if the format has a concept the
   type doesn't support yet, extend `SubtitleDocument` itself so every
   format benefits.
3. Add the new extension to `services/document-service.ts`'s dispatch.
4. Export the new parse function from `features/parser/index.ts`.

## Adding a new page

1. Add the route folder under `src/app/(console)/<route>/page.tsx`. It
   should be a thin composition of `<Topbar>` + a feature panel.
2. Put the actual screen logic in `src/features/<name>/<name>-panel.tsx`
   as a client component. Read document/validation state from
   `useDocumentStore`; use a local hook (or plain `useState`) only for
   state that's genuinely scoped to that one page.
3. Add the route to `NAV_ITEMS` in `src/constants/navigation.ts` so it
   appears in the sidebar.

## Reusing the cue inspector

`components/subtitle/cue-inspector.tsx` is the one place cue detail
(ID, timing, character/word counts, region, style, issues) is rendered.
If a new feature needs to show "here's everything about this cue," reuse
`<CueInspector paragraph={...} issues={...} />` rather than writing a
second version of the same fields — see how Explorer and Safe Space both
call it in Architecture.md's "Safe Space's timeline and shared inspector."

## What stays out of scope

Authentication, a database, cloud storage, batch processing, and a
backend API are still out of scope. Report export is a local HTML/JSON/CSV
download; do not add a PDF pipeline unless the product brief changes.
Do not add network calls that send subtitle text or media off the
operator's computer. Add or update tests in `tests/` when changing the
parser, validators, studio rules, or report export.

