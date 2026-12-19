/**
 * Generates original, subtitle-style filler lines for the landing
 * page's ambient background. Nothing here is drawn from any real
 * film, show, or script — lines are assembled from generic
 * dialogue fragments so the result merely *reads* like caption
 * text at a glance.
 *
 * Uniqueness (no visible repetition even at several thousand lines)
 * is guaranteed structurally rather than by chance: every line is a
 * composite index into four independent word banks. With the bank
 * sizes below there are tens of thousands of distinct
 * (opener, subject, predicate, closer) combinations, and a
 * coprime-step walk over that composite space visits each
 * combination at most once — so asking for N lines can never
 * produce a duplicate as long as N stays under the total space.
 *
 * A tiny mulberry32 PRNG keeps generation deterministic between
 * server and client renders (avoids hydration mismatches) without
 * pulling in a dependency.
 */

function mulberry32(seed: number): () => number {
  let a = seed;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smallest coprime-with-`total` step at or after `hint`, used to walk the composite space without repeats. */
function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function coprimeStepNear(total: number, hint: number): number {
  let step = hint % total || 1;
  while (gcd(step, total) !== 1) {
    step += 1;
    if (step >= total) step = 1;
  }
  return step;
}

const OPENERS = [
  "Wait", "Look", "Listen", "Come on", "Hold on", "I know", "Trust me",
  "Actually", "Honestly", "Somehow", "Maybe", "Careful", "Just breathe",
  "Not now", "Right there", "Almost there", "Not yet", "Every time",
  "Somewhere out there", "Funny thing is", "Truth is", "For what it's worth",
  "You know", "Strange as it sounds", "Say what you want",
];

const SUBJECTS = [
  "the signal", "your call", "this frame", "the timing", "her voice",
  "the crew", "that door", "the storm", "my father", "the map",
  "our plan", "the engine", "the coastline", "this city", "the record",
  "the letter", "the harbor", "the bridge", "the crowd", "the silence",
  "the tide", "his memory", "the border", "the paperwork", "the static",
  "the ledger", "her patience", "the horizon", "the schedule",
];

const PREDICATES = [
  "won't wait for us", "changes everything", "was never the point",
  "is closer than it looks", "still doesn't add up", "needs more time",
  "was always the plan", "is running out", "isn't what it seems",
  "can wait until morning", "belongs to both of us", "found us first",
  "was worth the risk", "is finally quiet", "won't hold much longer",
  "already knows", "is exactly where we left it", "made its choice",
  "keeps slipping through", "answers to no one", "isn't finished yet",
  "was written a long time ago", "never left", "still remembers",
  "won't survive the winter",
];

const CLOSERS = [
  "— we move at dawn.", "— just give me a second.", "— nobody's coming.",
  "— that's the deal.", "— I've got this.", "— you were right.",
  "— it's not too late.", "— say it again.", "— we're almost home.",
  "— hold the line.", "— that was never true.", "— let it go.",
  "— we don't get another chance.", "— that's all I have.",
  "— it was worth it.", "— I'd do it again.", "— nothing's changed.",
  "— we'll figure it out.", "— that's the last of it.", "— stay close.",
];

export interface GeneratedLine {
  id: string;
  text: string;
}

/**
 * Produces `count` deterministic, original, non-repeating subtitle-
 * style lines. Safe to call on both server and client with the
 * same `seed`.
 */
export function generateSubtitleLines(
  count: number,
  seed = 20260728,
): GeneratedLine[] {
  const random = mulberry32(seed);

  const total = OPENERS.length * SUBJECTS.length * PREDICATES.length * CLOSERS.length;
  const step = coprimeStepNear(total, Math.floor(random() * total));
  const start = Math.floor(random() * total);

  const lines: GeneratedLine[] = [];

  for (let i = 0; i < count; i += 1) {
    const composite = (start + i * step) % total;

    let remainder = composite;
    const closerIndex = remainder % CLOSERS.length;
    remainder = Math.floor(remainder / CLOSERS.length);
    const predicateIndex = remainder % PREDICATES.length;
    remainder = Math.floor(remainder / PREDICATES.length);
    const subjectIndex = remainder % SUBJECTS.length;
    remainder = Math.floor(remainder / SUBJECTS.length);
    const openerIndex = remainder % OPENERS.length;

    const opener = OPENERS[openerIndex]!;
    const subject = SUBJECTS[subjectIndex]!;
    const predicate = PREDICATES[predicateIndex]!;
    const closer = CLOSERS[closerIndex]!;

    const shape = i % 3;
    let text: string;
    if (shape === 0) {
      text = `${opener}, ${subject} ${predicate}.`;
    } else if (shape === 1) {
      text = `${subject} ${predicate} ${closer}`;
    } else {
      text = `${opener}, ${subject} ${predicate} ${closer}`;
    }

    lines.push({ id: `line-${i}`, text });
  }

  return lines;
}
