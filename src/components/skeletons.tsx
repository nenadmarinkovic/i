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

function Rows({
  count,
  widths = ["w-2/3", "w-1/2", "w-3/5", "w-2/5", "w-1/2"],
}: {
  count: number;
  widths?: string[];
}) {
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
          <div key={width} className="flex h-14 items-center gap-3">
            <Skeleton className="h-8 w-9 rounded-lg" />
            <Skeleton className={cn("h-4", width)} />
            <Skeleton className="ml-auto h-5 w-12" />
          </div>
        ))}
      </div>
    </div>
  );
}

function Loading({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="status"
      aria-label={label}
      aria-busy
      className="animate-in fade-in duration-500 motion-reduce:animate-none"
    >
      {children}
    </div>
  );
}

export function StatementSkeleton() {
  return (
    <Loading label="Loading today">
      <div className="flex flex-col gap-5">
        <Skeleton className="h-4 w-28" />
        <div className="flex flex-col gap-3">
          <Skeleton className="h-11 w-md max-w-full" />
          <Skeleton className="h-11 w-88 max-w-full" />
        </div>
        <Skeleton className="h-6 w-136 max-w-full" />
        <div className="flex gap-4">
          {["w-10", "w-10", "w-14", "w-14", "w-40"].map((width, i) => (
            <Skeleton key={i} className={cn("h-4", width)} />
          ))}
        </div>
      </div>
    </Loading>
  );
}

export function TodaySkeleton() {
  return (
    <Loading label="Loading today">
      <div className="flex flex-col gap-16">
        <div className="grid gap-x-20 gap-y-16 lg:grid-cols-[minmax(0,1fr)_19rem] 2xl:grid-cols-[minmax(0,1fr)_23rem]">
          <div className="flex flex-col gap-16 2xl:gap-12">
            <div className="flex flex-col gap-5">
              <Heading />
              <ListCard rows={6} />
            </div>
            <div className="flex flex-col gap-5">
              <Heading />
              <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                {Array.from({ length: 4 }, (_, i) => (
                  <Skeleton key={i} className="h-32 rounded-md" />
                ))}
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-12">
            <div className="grid grid-cols-2 items-start gap-x-6">
              <Figure />
              <Figure />
            </div>
            <DepartureSkeleton />
            <div className="flex flex-col gap-5">
              <Heading />
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton key={i} className="h-6 w-40" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </Loading>
  );
}

function PageTitle({ action = "w-36" }: { action?: string | null }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-9 w-40 sm:h-11" />
        <Skeleton className="h-4 w-52" />
      </div>
      {action && <Skeleton className={cn("h-11 rounded-full", action)} />}
    </div>
  );
}

const BARS = [62, 85, 40, 74, 55, 30, 48];

function WeekBars() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex gap-5">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-4 w-16" />
      </div>
      <div className="flex h-60 gap-3 pl-10">
        {BARS.map((height, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-3">
            <div className="flex w-full flex-1 items-end justify-center">
              <Skeleton
                className="w-3/5 rounded-md"
                style={{ height: `${height}%` }}
              />
            </div>
            <Skeleton className="h-3 w-6" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function NotesSkeleton() {
  return (
    <Loading label="Loading notes">
      <div className="flex flex-col gap-12 sm:gap-14">
        <PageTitle />
        <div className="grid grid-cols-2 gap-5 sm:gap-7 md:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="aspect-square rounded-md" />
          ))}
        </div>
      </div>
    </Loading>
  );
}

export function SitesSkeleton() {
  return (
    <Loading label="Loading sites">
      <div className="flex flex-col gap-12 sm:gap-14">
        <PageTitle action="w-28" />
        <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-16">
          <div className="-mx-4 flex flex-col gap-1">
            {["w-32", "w-44", "w-28", "w-40", "w-36"].map((width, i) => (
              <div
                key={i}
                className="grid grid-cols-[0.5rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5 px-4 py-4"
              >
                <Skeleton className="size-2 rounded-full" />
                <Skeleton className={cn("h-4", width)} />
                <Skeleton className="h-3.5 w-14" />
                <span />
                <Skeleton className="h-3.5 w-3/5" />
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-10">
            <div className="flex flex-col gap-5">
              <Skeleton className="h-4 w-24" />
              <div className="grid grid-cols-3 gap-4">
                {[0, 1, 2].map((j) => (
                  <div key={j} className="flex flex-col gap-2">
                    <Skeleton className="h-3.5 w-12" />
                    <Skeleton className="h-7 w-8" />
                  </div>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-5">
              <Skeleton className="h-4 w-28" />
              <div className="flex flex-col gap-3.5">
                {["w-4/5", "w-3/5", "w-2/3", "w-1/2"].map((width, i) => (
                  <div key={i} className="flex flex-col gap-1.5">
                    <div className="flex justify-between gap-3">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-3.5 w-12" />
                    </div>
                    <Skeleton className={cn("h-3.5", width)} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Loading>
  );
}

export function DbSkeleton() {
  return (
    <Loading label="Loading database">
      <div className="grid min-w-0 gap-10 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-12">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-5.5 w-28" />
            <Skeleton className="h-3 w-40" />
          </div>
          <div className="-mx-2 flex gap-1 overflow-hidden lg:flex-col">
            {["w-16", "w-12", "w-20", "w-14", "w-16"].map((width, i) => (
              <div
                key={i}
                className="flex shrink-0 items-center gap-3 px-3 py-2.5"
              >
                <Skeleton className="size-4 rounded-md max-lg:hidden" />
                <div className="flex flex-1 flex-col gap-1.5">
                  <Skeleton className={cn("h-3.5", width)} />
                  <Skeleton className="h-3 w-24 max-lg:hidden" />
                </div>
                <Skeleton className="h-3 w-5" />
              </div>
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-2">
              <Skeleton className="h-5.5 w-24" />
              <Skeleton className="h-3.5 w-44" />
            </div>
            <Skeleton className="h-9 w-56 rounded-full" />
          </div>
          <div className="flex flex-col gap-8">
            {[4, 3].map((count, g) => (
              <div key={g} className="flex flex-col gap-1">
                <Skeleton className="mb-2 h-4 w-20" />
                {Array.from({ length: count }, (_, i) => (
                  <div key={i} className="flex items-start gap-4 py-3">
                    <Skeleton className="mt-0.5 h-3.5 w-10" />
                    <div className="flex flex-1 flex-col gap-2">
                      <Skeleton
                        className={cn(
                          "h-4",
                          ["w-48", "w-32", "w-56", "w-40"][(i + g) % 4],
                        )}
                      />
                      <Skeleton className="h-3.5 w-36" />
                    </div>
                  </div>
                ))}
              </div>
            ))}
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
        <PageTitle />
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
            <Skeleton className="h-9 w-36 sm:h-11" />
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
            <WeekBars />
          </div>
        </div>
      </div>
    </Loading>
  );
}

export function ServerSkeleton() {
  return (
    <Loading label="Loading server">
      <div className="flex flex-col gap-12 sm:gap-14">
        <PageTitle action="w-28" />
        <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-16">
          <div className="flex flex-col gap-12">
            <div className="flex flex-col gap-4">
              <Skeleton className="h-4 w-28" />
              <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
                {["w-10", "w-16", "w-10", "w-12"].map((width, i) => (
                  <div key={i} className="flex flex-col gap-2.5 py-3">
                    <div className="flex items-end justify-between gap-4">
                      <Skeleton className={cn("h-4", width)} />
                      <Skeleton className="h-5 w-10" />
                    </div>
                    <Skeleton className="h-1.5 w-full rounded-full" />
                    <Skeleton className="h-3.5 w-32" />
                  </div>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-4">
              <Skeleton className="h-4 w-28" />
              {["w-40", "w-32", "w-44", "w-36", "w-40"].map((width, i) => (
                <div key={i} className="flex items-center gap-4 py-1">
                  <Skeleton className="size-2 rounded-full" />
                  <Skeleton className={cn("h-4", width)} />
                  <Skeleton className="h-3.5 w-28 max-sm:hidden" />
                  <Skeleton className="ml-auto h-3.5 w-12" />
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-10">
            {[4, 4].map((rows, j) => (
              <div key={j} className="flex flex-col gap-3">
                <Skeleton className="mb-2 h-4 w-32" />
                {Array.from({ length: rows }, (_, i) => (
                  <div key={i} className="flex justify-between gap-4">
                    <Skeleton className="h-3.5 w-16" />
                    <Skeleton className="h-3.5 w-24" />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </Loading>
  );
}
