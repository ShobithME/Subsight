import { Topbar } from "@/components/layout/topbar";
import { ExplorerPanel } from "@/features/explorer/explorer-panel";

export default function ExplorerPage() {
  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <Topbar
        title="Subtitle Explorer"
        description="Browse every cue in a parsed document."
      />
      <ExplorerPanel />
    </div>
  );
}
