"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { NAV, type NavBadge, type NavHref } from "@/lib/nav";

export function NavMenu({ badges = {} }: { badges?: Partial<Record<NavHref, NavBadge>> }) {
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();

  return (
    <SidebarMenu className="gap-0.5">
      {NAV.map((item) => {
        const badge = badges[item.href];
        return (
          <SidebarMenuItem key={item.href}>
            <SidebarMenuButton
              isActive={pathname === item.href}
              tooltip={badge ? `${item.label} · ${badge.value}` : item.label}
              className="h-9 gap-3 px-2.5 text-[0.9375rem] text-sidebar-foreground/75 data-active:text-sidebar-foreground [&_svg]:size-[1.125rem]"
              render={<Link href={item.href} onClick={() => isMobile && setOpenMobile(false)} />}
            >
              <HugeiconsIcon icon={item.icon} strokeWidth={1.75} />
              <span>{item.label}</span>
            </SidebarMenuButton>
            {badge && (
              <SidebarMenuBadge className="top-2 gap-1.5 font-normal text-muted-foreground tabular-nums">
                {badge.live && <span className="size-1.5 rounded-full bg-signal" />}
                {badge.value}
              </SidebarMenuBadge>
            )}
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}
