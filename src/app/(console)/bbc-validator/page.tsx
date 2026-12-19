import { Topbar } from "@/components/layout/topbar";
import { BbcValidatorPanel } from "@/features/bbc-validator/bbc-validator-panel";

export default function BbcValidatorPage() {
  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <Topbar
        title="BBC TTML Validator"
        description="EBU-TT-D / IMSC Text and DAPT checks, run locally in the browser."
      />
      <BbcValidatorPanel />
    </div>
  );
}
