import { Topbar } from "@/components/layout/topbar";
import { SafeSpaceCanvas } from "@/features/safe-space/safe-space-canvas";

export default function SafeSpacePage() {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <Topbar
        title="Safe Space"
        description="Preview subtitle placement, play the cue timeline, and record manual QC verification."
      />
      <SafeSpaceCanvas />
    </div>
  );
}
