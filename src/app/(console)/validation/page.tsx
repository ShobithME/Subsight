import { Topbar } from "@/components/layout/topbar";
import { ValidationPanel } from "@/features/validation/validation-panel";

export default function ValidationPage() {
  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <Topbar
        title="Validation"
        description="Upload a document and run it through the validator suite."
      />
      <ValidationPanel />
    </div>
  );
}
