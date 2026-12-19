import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Merges class names, resolving Tailwind conflicts (e.g. two
 * conflicting `p-*` utilities) in favor of the last one supplied.
 * Standard shadcn/ui-style helper — used by every component in
 * `components/ui`.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
