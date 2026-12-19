import { Badge } from "@/components/ui/badge";
import type { ValidationSeverity } from "@/types/validation";

const SEVERITY_LABEL: Record<ValidationSeverity, string> = {
  error: "Error",
  warning: "Warning",
  info: "Info",
};

const SEVERITY_VARIANT: Record<ValidationSeverity, "error" | "warning" | "info"> = {
  error: "error",
  warning: "warning",
  info: "info",
};

export function SeverityBadge({ severity }: { severity: ValidationSeverity }) {
  return (
    <Badge variant={SEVERITY_VARIANT[severity]}>{SEVERITY_LABEL[severity]}</Badge>
  );
}
