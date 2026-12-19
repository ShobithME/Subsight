import { generateSubtitleLines } from "@/utils/generate-subtitle-lines";

const TOTAL_LINES = 3200;
const ROW_COUNT = 26;
const LINES_PER_ROW = Math.floor(TOTAL_LINES / ROW_COUNT);

interface RowConfig {
  /** Full, static Tailwind class — never interpolated, so the JIT compiler can see it. */
  directionClass: "animate-drift-left" | "animate-drift-right";
  durationSeconds: number;
  topPercent: number;
  opacityClass: string;
  blurClass: string;
  sizeClass: string;
}

/** Small seeded jitter so rows don't line up in a mechanical grid. */
function jitter(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Deterministically varies each row's speed, direction, vertical
 * position, opacity, and blur. Kept behind the hero copy as a
 * quiet ambient drift that stays perceptible without competing
 * with the headline and call to action.
 */
function rowConfig(index: number): RowConfig {
  const directionClass = index % 2 === 0 ? "animate-drift-left" : "animate-drift-right";
  // 140s - 340s: slow enough to read as ambient texture, not motion.
  const durationSeconds = 140 + Math.floor(jitter(index) * 200);
  const basePercent = (index / ROW_COUNT) * 100;
  const topPercent = Math.min(97, Math.max(0, basePercent + (jitter(index + 0.5) - 0.5) * 6));
  const depth = index % 4;

  const opacityClass = [
    "opacity-[0.05]",
    "opacity-[0.06]",
    "opacity-[0.07]",
    "opacity-[0.08]",
  ][depth] as string;

  const blurClass = ["blur-[1.5px]", "blur-[1.25px]", "blur-[1px]", "blur-[1px]"][
    depth
  ] as string;

  const sizeClass = ["text-sm", "text-sm", "text-base", "text-lg"][
    depth
  ] as string;

  return { directionClass, durationSeconds, topPercent, opacityClass, blurClass, sizeClass };
}

/**
 * Renders ~3200 procedurally generated, original subtitle-style
 * lines as very slow, very faint drifting rows behind page content.
 * Each row loops seamlessly by rendering its line chunk twice
 * back-to-back and translating by exactly -50%.
 */
export function SubtitleDriftBackground() {
  const lines = generateSubtitleLines(TOTAL_LINES);

  return (
    <div
      className="absolute inset-0 overflow-hidden [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_80%)]"
      aria-hidden
    >
      {Array.from({ length: ROW_COUNT }).map((_, rowIndex) => {
        const config = rowConfig(rowIndex);
        const chunk = lines.slice(
          rowIndex * LINES_PER_ROW,
          (rowIndex + 1) * LINES_PER_ROW,
        );
        const text = chunk.map((line) => line.text).join("    •    ");

        return (
          <div
            key={rowIndex}
            className="absolute whitespace-nowrap"
            style={{ top: `${config.topPercent}%` }}
          >
            <div
              className={`inline-flex ${config.directionClass} font-mono ${config.sizeClass} ${config.opacityClass} ${config.blurClass} text-ink`}
              style={
                {
                  "--drift-duration": `${config.durationSeconds}s`,
                } as React.CSSProperties
              }
            >
              <span className="pr-16">{text}</span>
              <span className="pr-16" aria-hidden>
                {text}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
