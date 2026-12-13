import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export function Section({
  title,
  href,
  action,
  fallback,
  className,
  children,
}: {
  title: string;
  href?: string;
  action?: ReactNode;
  fallback: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const id = `${title.toLowerCase()}-heading`;
  return (
    <section
      aria-labelledby={id}
      className={cn("flex min-w-0 flex-col gap-6", className)}
    >
      <div className="flex min-h-8 items-center justify-between gap-4">
        <h2 id={id} className="eyebrow">
          {href ? (
            <Link
              href={href}
              className="group/title -m-1 inline-flex items-center gap-1 rounded-md p-1 outline-none transition-colors duration-200 hover:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/35"
            >
              {title}
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                size={14}
                strokeWidth={2}
                className="opacity-0 transition-[opacity,translate] duration-200 group-hover/title:translate-x-0.5 group-hover/title:opacity-100"
              />
            </Link>
          ) : (
            title
          )}
        </h2>
        {action}
      </div>
      <Suspense fallback={fallback}>{children}</Suspense>
    </section>
  );
}

export function Stats({
  items,
}: {
  items: Array<{ label: string; value: string }>;
}) {
  return (
    <dl className="grid grid-cols-3 gap-4 pt-4">
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 flex-col gap-1.5">
          <dt className="text-xs text-faint">{item.label}</dt>
          <dd className="truncate text-[0.9375rem] font-medium tabular-nums">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export const HEADING = "text-[0.9375rem] font-medium text-foreground";
export const SUBTITLE = "text-sm text-muted-foreground";
export const SECTION_TITLE = "text-[1.1875rem] leading-tight font-medium tracking-[-0.015em] text-foreground";

export function BlockHeading({
  id,
  title,
  subtitle,
  as: Tag = "h2",
}: {
  id?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  as?: "h2" | "p";
}) {
  return (
    <div className="flex min-h-6 flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
      <Tag id={id} data-heading className={HEADING}>
        {title}
      </Tag>
      {subtitle && <div className={SUBTITLE}>{subtitle}</div>}
    </div>
  );
}

export function Card({
  id,
  title,
  icon,
  subtitle,
  href,
  plain,
  className,
  children,
}: {
  id?: string;
  title?: ReactNode;
  icon?: IconSvgElement;
  subtitle?: ReactNode;
  href?: string;
  plain?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const classes = cn(
    "flex min-w-0 flex-col gap-5",
    !plain && "surface-card p-5 sm:p-6",
    href && !plain && "group/card outline-none transition-[background-color,scale] duration-200 hover:bg-hover focus-visible:bg-hover active:scale-[0.99]",
    href && plain && "group/card outline-none",
    className,
  );
  const heading = icon ? (
    <span className="flex items-center gap-2.5">
      <HugeiconsIcon icon={icon} size={18} strokeWidth={1.75} className="shrink-0 text-muted-foreground" />
      {title}
    </span>
  ) : (
    title
  );
  const header = title ? <BlockHeading id={id} as={href ? "p" : "h2"} title={heading} subtitle={subtitle} /> : null;
  if (href)
    return (
      <Link href={href} className={classes}>
        {header}
        {children}
      </Link>
    );
  return (
    <section aria-labelledby={title ? id : undefined} className={classes}>
      {header}
      {children}
    </section>
  );
}
