import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function Section({
  title,
  hideTitle,
  href,
  fallback,
  className,
  children,
}: {
  title: string;
  hideTitle?: boolean;
  href?: string;
  fallback: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const id = `${title.toLowerCase()}-heading`;
  return (
    <section
      aria-labelledby={id}
      className={cn("flex min-w-0 flex-col gap-5 rounded-2xl border bg-card p-5 sm:p-6", className)}
    >
      <h2 id={id} className={cn("text-sm leading-none font-medium text-muted-foreground", hideTitle && "sr-only")}>
        {href ? (
          <Link
            href={href}
            className="group/title -m-1 inline-flex items-center gap-1 rounded-md p-1 outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/35"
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
      <Suspense fallback={fallback}>{children}</Suspense>
    </section>
  );
}

export function Page({ wide, children }: { wide?: boolean; children: ReactNode }) {
  return (
    <div className={cn("mx-auto flex w-full flex-col gap-4 px-4 pt-6 pb-16 sm:px-6 sm:pt-8", wide ? "max-w-6xl" : "max-w-3xl")}>
      {children}
    </div>
  );
}

export function Lines({ widths }: { widths: string[] }) {
  return (
    <div aria-hidden className="flex flex-col gap-3">
      {widths.map((width, index) => (
        <Skeleton key={`${width}-${index}`} className={`h-5 ${width}`} />
      ))}
    </div>
  );
}

export function ChartSkeleton() {
  return <Skeleton className="h-36 w-full" />;
}
