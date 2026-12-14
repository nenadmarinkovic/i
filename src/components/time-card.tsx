"use client";

import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { getISOWeek } from "date-fns";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";

import { Clock } from "@/components/clock";
import { Calendar } from "@/components/ui/calendar";

function asDate(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, 1000);
  return () => clearInterval(timer);
}

function minuteNow() {
  return new Date().toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

const NAV =
  "flex size-7 items-center justify-center justify-self-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-tint hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/35";

function Month({
  now,
  due,
  month,
  setMonth,
}: {
  now: Date;
  due: string[];
  month: Date;
  setMonth: (month: Date) => void;
}) {
  const router = useRouter();
  return (
    <Calendar
      mode="single"
      weekStartsOn={1}
      selected={now}
      month={month}
      onMonthChange={setMonth}
      hideNavigation
      onSelect={() => router.push("/tasks")}
      modifiers={{ due: due.map(asDate), past: { before: now } }}
      formatters={{
        formatWeekdayName: (date) =>
          date.toLocaleDateString("en-GB", { weekday: "narrow" }),
      }}
      modifiersClassNames={{
        past: "[&_button]:text-faint",
        due: "after:pointer-events-none after:absolute after:-bottom-0.5 after:left-1/2 after:z-20 after:size-1 after:-translate-x-1/2 after:rounded-full after:bg-live data-[selected=true]:after:bg-primary-foreground",
      }}
      classNames={{
        month_caption: "hidden",
        today: "text-foreground",
        week: "mt-0.5 flex w-full",
        weekday:
          "flex-1 pb-1 text-[0.6875rem] font-medium text-faint select-none",
      }}
      className="w-full bg-transparent p-0 [--cell-radius:1.3rem] [--cell-size:--spacing(8)] [&_button]:rounded-full! [&_button]:text-[0.8125rem] [&_button]:font-medium [&_button]:tabular-nums [&_button:hover]:bg-tint-strong [&_td]:aspect-auto [&_td_button]:mx-auto [&_td_button]:aspect-auto [&_td_button]:size-8 [&_td_button]:min-w-8"
    />
  );
}

export function TimeCard({ today, due }: { today: string; due: string[] }) {
  const now = asDate(today);
  const time = useSyncExternalStore(subscribe, minuteNow, () => null);
  const [month, setMonth] = useState(
    new Date(now.getFullYear(), now.getMonth(), 1),
  );
  const current =
    month.getFullYear() === now.getFullYear() &&
    month.getMonth() === now.getMonth();
  const shift = (by: number) =>
    setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-center gap-5">
        <Clock className="size-36 shrink-0" />
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xl leading-tight font-semibold tracking-[-0.02em]">
            {now.toLocaleDateString("en-GB", { weekday: "long" })}
          </span>
          <span className="text-sm leading-snug text-muted-foreground">
            {now.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}
          </span>
          <span className="mt-1 flex items-center gap-2 text-sm leading-tight tabular-nums">
            <span className="font-medium">{time ?? "\u00a0"}</span>
            <span className="size-1 rounded-full bg-faint/60" />
            <span className="text-faint">Week {getISOWeek(now)}</span>
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-7 items-center">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => shift(-1)}
            className={NAV}
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} size={15} strokeWidth={2} />
          </button>
          <button
            type="button"
            disabled={current}
            title={current ? undefined : "Back to today"}
            onClick={() =>
              setMonth(new Date(now.getFullYear(), now.getMonth(), 1))
            }
            className="col-span-5 justify-self-center rounded-full px-1 text-sm font-medium outline-none enabled:hover:opacity-70 focus-visible:ring-3 focus-visible:ring-ring/35"
          >
            {month.toLocaleDateString("en-GB", { month: "long" })}{" "}
            <span className="font-normal text-faint">
              {month.getFullYear()}
            </span>
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => shift(1)}
            className={NAV}
          >
            <HugeiconsIcon icon={ArrowRight01Icon} size={15} strokeWidth={2} />
          </button>
        </div>
        <Month now={now} due={due} month={month} setMonth={setMonth} />
      </div>
    </div>
  );
}
