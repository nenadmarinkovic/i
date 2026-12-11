"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

function split(message: string) {
  const lines = message
    .split(/\r?\n|\s+-\s+(?=[A-Z])/)
    .map((line) => line.replace(/^[-*]\s*/, "").trim())
    .filter(Boolean);
  return { headline: lines[0] ?? message, rest: lines.slice(1) };
}

export function CommitMessage({ message, className }: { message: string; className?: string }) {
  const { headline, rest } = split(message);
  const text = <span className={cn("block truncate", className)}>{headline}</span>;
  if (rest.length === 0 && headline.length < 80)
    return text;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className={cn("block min-w-0 cursor-default truncate", className)} />}>
        {headline}
        {rest.length > 0 && <span className="text-faint"> +{rest.length}</span>}
      </TooltipTrigger>
      <TooltipContent side="bottom" align="start" className="max-w-md flex-col items-start gap-1.5 py-2.5 text-left">
        <p className="font-medium">{headline}</p>
        {rest.length > 0 && (
          <ul className="flex flex-col gap-1 opacity-80">
            {rest.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        )}
      </TooltipContent>
    </Tooltip>
  );
}
