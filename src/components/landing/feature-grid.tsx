import {
  FileCode2,
  Clock3,
  Paintbrush,
  FileStack,
  ScanEye,
  ShieldAlert,
} from "lucide-react";

const FEATURES = [
  {
    icon: FileCode2,
    title: "XML structure",
    description: "Element ordering, required attributes, id uniqueness.",
  },
  {
    icon: Clock3,
    title: "Timing",
    description: "Overlaps, durations, and gaps between adjacent cues.",
  },
  {
    icon: Paintbrush,
    title: "Style",
    description: "Unresolved references and conflicting inherited styles.",
  },
  {
    icon: FileStack,
    title: "Metadata",
    description: "Required fields and frame-rate/time-base consistency.",
  },
  {
    icon: ScanEye,
    title: "Regions",
    description: "Placement, extents, and unresolved region references.",
  },
  {
    icon: ShieldAlert,
    title: "Safe space",
    description: "Title-safe and action-safe margins per aspect ratio.",
  },
] as const;

export function FeatureGrid() {
  return (
    <section className="relative z-10 mx-auto mt-28 max-w-5xl px-6 pb-28">
      <div className="mb-10 text-center">
        <p className="font-mono text-[11px] uppercase tracking-widest text-ink-faint">
          Six validators, one pipeline
        </p>
      </div>

      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-base-border bg-base-border sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, description }) => (
          <div key={title} className="bg-base-surface p-6">
            <Icon className="mb-4 h-5 w-5 text-signal" strokeWidth={1.75} />
            <h3 className="font-display text-sm font-medium text-ink">{title}</h3>
            <p className="mt-1.5 text-sm text-ink-muted">{description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
