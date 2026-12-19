"use client";

import { usePathname, useRouter } from "next/navigation";
import { QC_PROFILES, profileById } from "@/constants/profiles";
import { BBC_VALIDATOR_HREF, sopHref } from "@/constants/navigation";
import { useDocumentStore } from "@/store/document-store";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const BBC_VALIDATOR_VALUE = "bbc-validator";

function selectedStudioValue(
  pathname: string | null,
  activeProfileId: string,
  studioSelection: string,
): string {
  if (pathname?.startsWith(BBC_VALIDATOR_HREF)) return BBC_VALIDATOR_VALUE;
  const sopMatch = pathname?.match(/^\/sop\/([^/]+)/);
  if (sopMatch?.[1]) return sopMatch[1];
  if (studioSelection === BBC_VALIDATOR_VALUE) return BBC_VALIDATOR_VALUE;
  return activeProfileId;
}

/**
 * Compact top-right studio switcher. Acts like a tab control for the
 * BBC TTML Validator and each studio SOP without adding sidebar items.
 */
export function StudioSelector() {
  const router = useRouter();
  const pathname = usePathname();
  const activeProfileId = useDocumentStore((state) => state.activeProfileId);
  const studioSelection = useDocumentStore((state) => state.studioSelection);
  const setActiveProfile = useDocumentStore((state) => state.setActiveProfile);
  const setStudioSelection = useDocumentStore((state) => state.setStudioSelection);
  const value = selectedStudioValue(pathname, activeProfileId, studioSelection);
  const label =
    value === BBC_VALIDATOR_VALUE ? "BBC TTML Validator" : `${profileById(value).name} SOP`;

  return (
    <Select
      value={value}
      onValueChange={(next) => {
        if (next === BBC_VALIDATOR_VALUE) {
          setStudioSelection(BBC_VALIDATOR_VALUE);
          router.push(BBC_VALIDATOR_HREF);
          return;
        }
        setActiveProfile(next);
        router.push(sopHref(next));
      }}
    >
      <SelectTrigger
        aria-label="Studio validator"
        className="h-8 max-w-[13.5rem] shrink-0 px-2.5 text-xs sm:max-w-[16rem]"
      >
        <SelectValue placeholder={label}>{label}</SelectValue>
      </SelectTrigger>
      <SelectContent align="end">
        <SelectItem value={BBC_VALIDATOR_VALUE}>BBC TTML Validator</SelectItem>
        {QC_PROFILES.map((profile) => (
          <SelectItem key={profile.id} value={profile.id}>
            {profile.name} SOP
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
