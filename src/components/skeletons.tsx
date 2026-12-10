import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function Heading({ wide = false }: { wide?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-6">
      <Skeleton className={cn("h-4", wide ? "w-28" : "w-20")} />
      <Skeleton className="h-3.5 w-16" />
    </div>
  );
}

function Rows({ count, widths = ["w-2/3", "w-1/2", "w-3/5", "w-2/5", "w-1/2"] }: { count: number; widths?: string[] }) {
  return (
    <div className="flex flex-col">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex h-13 items-center gap-3.5 px-4">
          <Skeleton className="size-5 shrink-0 rounded-full" />
          <Skeleton className={cn("h-4", widths[i % widths.length])} />
          <Skeleton className="ml-auto h-3.5 w-14 shrink-0 max-sm:hidden" />
        </div>
      ))}
    </div>
  );
}

function ListCard({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex h-8 items-center justify-between gap-4">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-7 w-16 rounded-full" />
      </div>
      <div className="-mx-4">
        <Rows count={rows} />
      </div>
    </div>
  );
}

function Figure() {
  return (
    <div className="flex flex-col gap-5">
      <Heading />
      <div className="flex flex-col gap-2.5">
        <Skeleton className="h-9 w-32" />
        <Skeleton className="h-3.5 w-28" />
      </div>
      <Skeleton className="h-1 w-full rounded-full" />
    </div>
  );
}

export function DepartureSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-hidden>
      <Heading wide />
      <div className="flex flex-col">
        {["w-2/5", "w-1/3", "w-1/2"].map((width) => (
          <div key={width} className="flex h-16 items-center gap-3">
            <Skeleton className="h-8 w-9 rounded-lg" />
            <Skeleton className={cn("h-4", width)} />
            <Skeleton className="ml-auto h-5 w-12" />
          </div>
        ))}
      </div>
    </div>
  );
}

function Loading({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-label={label} aria-busy className="animate-in fade-in duration-500 motion-reduce:animate-none">
      {children}
    </div>
  );
}

export function TodaySkeleton() {
  return (
    <Loading label="Loading today">
      <div className="flex flex-col gap-16">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-5">
            <Skeleton className="h-4 w-28" />
            <div className="flex flex-col gap-3">
              <Skeleton className="h-11 w-[28rem] max-w-full" />
              <Skeleton className="h-11 w-[22rem] max-w-full" />
            </div>
          </div>
          <div className="flex gap-4">
            {["w-10", "w-10", "w-14", "w-14", "w-40"].map((width, i) => (
              <Skeleton key={i} className={cn("h-4", width)} />
            ))}
          </div>
        </div>
        <div className="grid gap-x-16 gap-y-16 lg:grid-cols-2">
          <div className="flex flex-col gap-5">
            <Heading />
            <Skeleton className="h-5 w-full" />
            <Skeleton className="h-5 w-11/12" />
            <Skeleton className="h-5 w-2/3" />
          </div>
          <div className="grid grid-cols-2 items-start gap-x-8 sm:gap-x-16">
            <Figure />
            <Figure />
          </div>
        </div>
        <div className="grid gap-x-16 gap-y-16 lg:grid-cols-2">
          <div className="flex flex-col gap-5">
            <Heading />
            <ListCard rows={4} />
          </div>
          <div className="flex flex-col gap-5">
            <Heading />
            <div className="grid grid-cols-2 gap-4">
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton key={i} className="aspect-[2/1] rounded-md" />
              ))}
            </div>
          </div>
        </div>
        <div className="grid gap-x-16 gap-y-16 lg:grid-cols-2">
          <DepartureSkeleton />
          <div className="flex flex-col gap-5">
            <Heading />
            <div className="grid grid-cols-2 gap-x-8 gap-y-3">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="h-6 w-28" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </Loading>
  );
}

export function ListSkeleton({ label }: { label: string }) {
  return (
    <Loading label={label}>
      <div className="flex flex-col gap-12 sm:gap-14">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
          <div className="flex flex-col gap-3.5">
            <Skeleton className="h-10 w-48" />
            <Skeleton className="h-4 w-40" />
          </div>
          <Skeleton className="h-11 w-40 rounded-full" />
        </div>
        <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-16">
          <div className="-mx-4 flex flex-col gap-2">
            {[2, 3].map((rows, i) => (
              <div key={i} className="flex flex-col gap-1 py-2">
                <div className="flex h-10 items-center gap-2.5 px-4">
                  <Skeleton className="size-4 rounded-md" />
                  <Skeleton className="h-3.5 w-20" />
                </div>
                <Rows count={rows} />
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-10 lg:pt-4">
            {[0, 1].map((i) => (
              <div key={i} className="flex flex-col gap-5">
                <Skeleton className="h-4 w-28" />
                <div className="grid grid-cols-3 gap-4">
                  {[0, 1, 2].map((j) => (
                    <div key={j} className="flex flex-col gap-2">
                      <Skeleton className="h-3.5 w-12" />
                      <Skeleton className="h-7 w-8" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Loading>
  );
}

export function FocusSkeleton() {
  return (
    <Loading label="Loading focus">
      <div className="flex flex-col gap-10 sm:gap-12">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="flex flex-col gap-3.5">
            <Skeleton className="h-10 w-36" />
            <Skeleton className="h-4 w-52" />
          </div>
          <div className="flex gap-2">
            {["w-32", "w-32", "w-24"].map((width, i) => (
              <Skeleton key={i} className={cn("h-11 rounded-full", width)} />
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-14 sm:gap-16">
          <div className="grid gap-x-16 gap-y-12 md:grid-cols-2">
            <Figure />
            <Figure />
          </div>
          <div className="flex flex-col gap-6">
            <Heading wide />
            <Skeleton className="h-56 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    </Loading>
  );
}
