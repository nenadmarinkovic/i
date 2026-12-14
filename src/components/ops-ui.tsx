import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import type { CSSProperties, ReactNode } from "react";

import { SECTION_TITLE } from "@/components/section";
import type { Level } from "@/lib/machine-parse";
import { cn } from "@/lib/utils";

export function toneText(tone: Level) {
  return tone === "bad" ? "font-medium text-alert-ink" : tone === "warn" ? "font-medium text-caution-ink" : "text-muted-foreground";
}

export function Dot({ tone }: { tone: Level }) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-2 shrink-0 rounded-full",
        tone === "ok" && "bg-foreground/20",
        tone === "warn" && "bg-caution",
        tone === "bad" && "bg-alert",
      )}
    />
  );
}

export function toneColor(tone: Level) {
  return tone === "bad" ? "var(--alert)" : tone === "warn" ? "var(--caution)" : "var(--live)";
}

export function Meter({ value, color }: { value: number; color: string }) {
  const width = Math.min(100, Math.max(0, value * 100));
  return (
    <div
      className="h-2 overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--meter)_14%,transparent)]"
      style={{ "--meter": color } as CSSProperties}
    >
      <div
        className="h-full rounded-full bg-linear-to-r from-[color-mix(in_oklab,var(--meter)_55%,transparent)] to-(--meter) transition-[width] duration-500 ease-out"
        style={{ width: `${width > 0 ? Math.max(width, 2) : 0}%` }}
      />
    </div>
  );
}

export function Section({
  id,
  title,
  note,
  aside,
  children,
}: {
  id: string;
  title: string;
  note?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-4">
      <h2 className="flex items-baseline gap-2.5 px-4">
        <span className={SECTION_TITLE}>{title}</span>
        {note && <span className="text-sm text-faint">{note}</span>}
        {aside && <span className="ml-auto text-[0.8125rem] text-faint">{aside}</span>}
      </h2>
      {children}
    </section>
  );
}

export function Gauge({
  label,
  value,
  fraction,
  tone,
  detail,
  icon,
  stats,
}: {
  label: string;
  value: string;
  fraction: number;
  tone: Level;
  detail: ReactNode;
  icon: IconSvgElement;
  stats?: Array<{ label: string; hint?: string; value: ReactNode; tone?: Level }>;
}) {
  const color = toneColor(tone);
  return (
    <div className="surface-soft flex flex-col gap-4 p-5" style={{ "--meter": color } as CSSProperties}>
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-tint text-muted-foreground">
          <HugeiconsIcon icon={icon} size={18} strokeWidth={1.8} aria-hidden />
        </span>
        <span className="min-w-0 truncate text-[0.9375rem] font-medium">{label}</span>
        <span
          className={cn(
            "figure ml-auto text-2xl",
            tone === "bad" && "text-alert-ink",
            tone === "warn" && "text-caution-ink",
          )}
        >
          {value}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        <Meter value={fraction} color={color} />
        <div className="truncate text-[0.8125rem] text-faint">{detail}</div>
      </div>
      {stats && stats.length > 0 && (
        <dl className="flex flex-col gap-1.5 text-[0.8125rem]">
          {stats.map((stat) => (
            <div key={stat.label} className="flex items-baseline justify-between gap-4">
              <dt className="min-w-0 truncate text-faint">
                {stat.label}
                {stat.hint && <span className="text-faint/70"> ({stat.hint})</span>}
              </dt>
              <dd
                className={cn(
                  "shrink-0 tabular-nums",
                  stat.tone === "warn" && "text-caution-ink",
                  stat.tone === "bad" && "text-alert-ink",
                )}
              >
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export function Line({
  tone = "ok",
  label,
  detail,
  value,
  href,
}: {
  tone?: Level;
  label: ReactNode;
  detail?: ReactNode;
  value: ReactNode;
  href?: string;
}) {
  const grid =
    "grid grid-cols-[0.5rem_minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-0.5 rounded-xl px-4 py-2.5 sm:grid-cols-[0.5rem_minmax(0,auto)_minmax(0,1fr)_auto]";
  const cells = (
    <>
      <span className="flex -translate-y-px self-center">
        <Dot tone={tone} />
      </span>
      <span className="flex min-w-0 items-center gap-1.5 text-[0.9375rem]">
        <span className="truncate">{label}</span>
        {href && (
          <HugeiconsIcon
            icon={ArrowUpRight01Icon}
            size={14}
            strokeWidth={2}
            aria-hidden
            className="shrink-0 text-faint opacity-0 transition-opacity duration-150 group-hover/line:opacity-100 group-focus-visible/line:opacity-100"
          />
        )}
      </span>
      <span className="col-start-2 row-start-2 min-w-0 truncate text-[0.8125rem] text-faint sm:col-start-3 sm:row-start-1">
        {detail}
      </span>
      <span className={cn("col-start-3 row-start-1 shrink-0 text-sm tabular-nums sm:col-start-4", toneText(tone))}>
        {value}
      </span>
    </>
  );
  if (!href) return <li className={cn(grid, "relative")}>{cells}</li>;
  return (
    <li className="relative">
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          grid,
          "group/line outline-none transition-colors duration-150 hover:bg-tint focus-visible:bg-tint focus-visible:ring-2 focus-visible:ring-ring/35",
        )}
      >
        {cells}
      </a>
    </li>
  );
}

export function Code({ children }: { children: ReactNode }) {
  return <code className="rounded-md bg-tint-strong px-1.5 py-0.5 font-mono text-[0.75rem]">{children}</code>;
}

export function Facts({ items }: { items: Array<[string, ReactNode]> }) {
  return (
    <dl className="flex flex-col gap-3 text-sm">
      {items.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-8">
          <dt className="shrink-0 text-muted-foreground">{label}</dt>
          <dd className="min-w-0 text-right leading-snug text-pretty wrap-break-word tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
