import { Topbar } from "@/components/layout/topbar";
import { ReportsPanel } from "@/features/reports/reports-panel";

export default function ReportsPage() {
  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <Topbar
        title="Reports"
        description="Simple summary or detailed technical QC for the active document."
      />
      <ReportsPanel />
    </div>
  );
}
