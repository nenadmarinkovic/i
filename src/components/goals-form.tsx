"use client";

import { useOptimistic, useTransition } from "react";

import { setGoals } from "@/app/actions";
import { runAction } from "@/lib/run-action";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatMinutes } from "@/lib/dates";
import { FOCUS_GOALS, SCROLL_BUDGETS } from "@/lib/goal-options";

type Goals = { focus: number | null; scroll: number | null };

function Choice({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint: string;
  value: number | null;
  options: number[];
  onChange: (value: number | null) => void;
}) {
  const items = [{ value: "off", label: "Off" }, ...options.map((m) => ({ value: String(m), label: formatMinutes(m) }))];
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[0.9375rem]">{label}</span>
        <span className="text-sm text-faint">{hint}</span>
      </div>
      <Select
        items={items}
        value={value === null ? "off" : String(value)}
        onValueChange={(next) => onChange(next === "off" || next === null ? null : Number(next))}
      >
        <SelectTrigger aria-label={label} className="h-9 min-w-28 border-0 bg-muted pl-3 hover:bg-muted/70 dark:bg-muted">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function GoalsForm({ goals }: { goals: Goals }) {
  const [current, set] = useOptimistic(goals);
  const [, startTransition] = useTransition();

  function save(next: Goals) {
    startTransition(async () => {
      set(next);
      await runAction(() => setGoals(next.focus, next.scroll));
    });
  }

  return (
    <div className="grid gap-5 md:grid-cols-2 md:gap-12">
      <Choice
        label="Focus goal"
        hint="A day counts toward the streak when you reach it"
        value={current.focus}
        options={FOCUS_GOALS}
        onChange={(focus) => save({ ...current, focus })}
      />
      <Choice
        label="Scroll budget"
        hint="Turns orange on Today when you go over"
        value={current.scroll}
        options={SCROLL_BUDGETS}
        onChange={(scroll) => save({ ...current, scroll })}
      />
    </div>
  );
}
