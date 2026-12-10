"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { navTitle } from "@/lib/nav";

export function AppHeader({ aside }: { aside: ReactNode }) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 rounded-t-xl bg-background/85 px-4 backdrop-blur-md sm:px-6">
      <SidebarTrigger className="-ml-1.5 text-muted-foreground hover:text-foreground" />
      <Separator orientation="vertical" className="h-4 self-center!" />
      <h1 className="text-[0.9375rem] font-medium">{navTitle(pathname)}</h1>
      {pathname !== "/" && <div className="ml-auto">{aside}</div>}
    </header>
  );
}
