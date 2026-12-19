import { Topbar } from "@/components/layout/topbar";
import { OverviewPanel } from "@/features/overview/overview-panel";

export default function OverviewPage() {
  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <Topbar
        title="Overview"
        description="A snapshot of the current document's QC activity."
      />
      <OverviewPanel />
    </div>
  );
}
