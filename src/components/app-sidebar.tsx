"use client";

import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { Colophon } from "@/components/colophon";
import { Logo } from "@/components/logo";
import { NavMenu } from "@/components/nav-menu";
import { SignOutMenuButton } from "@/components/sign-out-menu-button";
import { ThemeMenuButton } from "@/components/theme-menu-button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";

export function AppSidebar({ nav }: { nav: ReactNode }) {
  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader className="h-14 justify-center px-3.5 group-data-[collapsible=icon]:px-2">
        <Link
          href="/"
          aria-label="i, home"
          className="flex h-8 items-center text-sidebar-foreground transition-opacity duration-200 hover:opacity-70 group-data-[collapsible=icon]:justify-center"
        >
          <Logo className="h-4.5 w-auto group-data-[collapsible=icon]:h-3" />
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <Suspense fallback={<NavMenu />}>{nav}</Suspense>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <ThemeMenuButton />
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SignOutMenuButton />
          </SidebarMenuItem>
        </SidebarMenu>
        <div className="px-2.5 pt-1 pb-1 group-data-[collapsible=icon]:hidden">
          <Colophon />
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
