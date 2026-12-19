import type { KeyboardEvent } from "react";
import type { SubtitleParagraph } from "@/types/subtitle";
import { formatMilliseconds } from "@/utils/timecode";
import { computeCueStats } from "@/utils/cue-stats";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface CueRowProps {
  paragraph: SubtitleParagraph;
  hasIssues: boolean;
  isSelected?: boolean;
  onSelect?: (id: string) => void;
}

function moveCueFocus(event: KeyboardEvent<HTMLTableRowElement>, direction: -1 | 1) {
  const rows = Array.from(
    event.currentTarget.parentElement?.querySelectorAll<HTMLElement>("[data-cue-row]") ?? [],
  );
  const index = rows.indexOf(event.currentTarget);
  const next = rows[index + direction];
  next?.focus();
  const nextId = next?.getAttribute("data-cue-id");
  return nextId;
}

export function CueRow({ paragraph, hasIssues, isSelected, onSelect }: CueRowProps) {
  const stats = computeCueStats(paragraph);

  function onKeyDown(event: KeyboardEvent<HTMLTableRowElement>) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect?.(paragraph.id);
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const nextId = moveCueFocus(event, event.key === "ArrowDown" ? 1 : -1);
      if (nextId) onSelect?.(nextId);
    }
  }

  return (
    <tr
      data-cue-row=""
      data-cue-id={paragraph.id}
      tabIndex={0}
      aria-selected={isSelected}
      aria-label={`Cue ${paragraph.id}, ${stats.text || "empty cue"}`}
      onClick={() => onSelect?.(paragraph.id)}
      onKeyDown={onKeyDown}
      className={cn(
        "cursor-pointer border-b border-base-border last:border-0 transition-colors",
        isSelected ? "bg-base-raised" : "hover:bg-base-raised/60",
      )}
    >
      <td className="hidden whitespace-nowrap px-3 py-3 font-mono text-xs text-ink-faint sm:table-cell sm:px-4">
        {paragraph.id}
      </td>
      <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-scope-soft sm:px-4">
        {formatMilliseconds(paragraph.begin.milliseconds)}
      </td>
      <td className="hidden whitespace-nowrap px-3 py-3 font-mono text-xs text-scope-soft md:table-cell md:px-4">
        {formatMilliseconds(paragraph.end.milliseconds)}
      </td>
      <td className="hidden whitespace-nowrap px-3 py-3 font-mono text-xs text-ink-muted lg:table-cell lg:px-4">
        {(stats.durationMs / 1000).toFixed(2)}s
      </td>
      <td className="min-w-0 break-words px-3 py-3 text-sm text-ink sm:px-4">{stats.text || "—"}</td>
      <td className="whitespace-nowrap px-3 py-3 sm:px-4">
        <Badge variant={hasIssues ? "error" : "info"}>{hasIssues ? "Flagged" : "Clean"}</Badge>
      </td>
    </tr>
  );
}
