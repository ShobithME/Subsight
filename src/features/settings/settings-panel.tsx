"use client";

import { useDocumentStore } from "@/store/document-store";
import { QC_PROFILES } from "@/constants/profiles";
import { VALIDATOR_REGISTRY } from "@/validators/registry";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

export function SettingsPanel() {
  const activeProfileId = useDocumentStore((state) => state.activeProfileId);
  const setActiveProfile = useDocumentStore((state) => state.setActiveProfile);
  const enabledValidators = useDocumentStore((state) => state.enabledValidators);
  const setValidatorEnabled = useDocumentStore((state) => state.setValidatorEnabled);

  return (
    <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-6">
      <Card>
        <CardHeader>
          <CardTitle>Delivery profile</CardTitle>
          <CardDescription>
            Choose the delivery profile whose duration, line-length, reading-speed,
            and safe-area rules should be applied on the next validation run.
          </CardDescription>
        </CardHeader>
        <div className="grid grid-cols-2 gap-2 px-5 pb-5 sm:grid-cols-3">
          {QC_PROFILES.map((profile) => (
            <button
              key={profile.id}
              type="button"
              aria-pressed={profile.id === activeProfileId}
              aria-label={`Use ${profile.name} delivery profile`}
              onClick={() => setActiveProfile(profile.id)}
              className={cn(
                "rounded-md border px-3 py-2.5 text-left text-sm transition-colors",
                profile.id === activeProfileId
                  ? "border-signal/50 bg-signal/10 text-ink"
                  : "border-base-border text-ink-muted hover:text-ink",
              )}
            >
              <div className="font-medium">{profile.name}</div>
              <div className="mt-0.5 text-xs text-ink-faint">{profile.description}</div>
            </button>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Active validators</CardTitle>
          <CardDescription>
            Toggling a validator off skips it during the next validation run.
          </CardDescription>
        </CardHeader>
        <div className="flex flex-col divide-y divide-base-border px-5 pb-5">
          {VALIDATOR_REGISTRY.map((validator) => (
            <div key={validator.name} className="flex items-center justify-between py-3">
              <div>
                <p className="text-sm font-medium text-ink">{validator.name}</p>
                <p className="text-xs text-ink-muted">{validator.description}</p>
              </div>
              <Switch
                checked={enabledValidators[validator.name] ?? true}
                aria-label={`${validator.name} validator`}
                onCheckedChange={(checked) =>
                  setValidatorEnabled(validator.name, checked)
                }
              />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
