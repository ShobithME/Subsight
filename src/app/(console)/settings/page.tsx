import { Topbar } from "@/components/layout/topbar";
import { SettingsPanel } from "@/features/settings/settings-panel";

export default function SettingsPage() {
  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Topbar
        title="Settings"
        description="Delivery profiles and validator configuration."
      />
      <SettingsPanel />
    </div>
  );
}
