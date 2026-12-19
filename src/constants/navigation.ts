import type { LucideIcon } from "lucide-react";
import {
  Home,
  LayoutDashboard,
  ShieldCheck,
  ScanEye,
  ListVideo,
  FileBarChart,
  Settings,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const BBC_VALIDATOR_HREF = "/bbc-validator";

export function sopHref(profileId: string): string {
  return `/sop/${profileId}`;
}

/** Primary app navigation, in display order. Studio validators live in the top-bar switcher. */
export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/overview", label: "Overview", icon: LayoutDashboard },
  { href: "/validation", label: "Validation", icon: ShieldCheck },
  { href: "/safe-space", label: "Safe Space", icon: ScanEye },
  { href: "/explorer", label: "Subtitle Explorer", icon: ListVideo },
  { href: "/reports", label: "Reports", icon: FileBarChart },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;
