"use client";

import {
  ArrowDown01Icon,
  Globe02Icon,
  Home01Icon,
  Bookmark02Icon,
  Logout03Icon,
  Mail01Icon,
  Note01Icon,
  PieChart01Icon,
  ServerStack01Icon,
  Target02Icon,
  Task01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { TabPill } from "@/components/motion";
import { useSignOut } from "@/components/sign-out-menu-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NAV, type NavBadge, type NavHref } from "@/lib/nav";
import { cn } from "@/lib/utils";

type Badges = Partial<Record<NavHref, NavBadge>>;

const ICONS: Record<NavHref, IconSvgElement> = {
  "/": Home01Icon,
  "/focus": Target02Icon,
  "/tasks": Task01Icon,
  "/notes": Note01Icon,
  "/bookmarks": Bookmark02Icon,
  "/mail": Mail01Icon,
  "/sites": Globe02Icon,
  "/server": ServerStack01Icon,
  "/usage": PieChart01Icon,
};

const OPS: NavHref[] = ["/sites", "/server", "/usage"];

export function navDirection(from: string, to: string) {
  const index = (path: string) => NAV.findIndex((item) => isCurrent(item.href, path));
  return index(to) < index(from) ? "nav-back" : "nav-forward";
}

function isCurrent(href: NavHref, pathname: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function BadgeLabel({ badge, current }: { badge: NavBadge; current: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-normal tabular-nums",
        badge.tone === "alert"
          ? "font-medium text-alert-ink"
          : current
            ? "text-muted-foreground"
            : "text-faint",
      )}
    >
      {badge.live && (
        <span className="relative flex size-1.5">
          <span className="absolute inset-0 animate-ping rounded-full bg-live/60 motion-reduce:animate-none" />
          <span className="relative size-1.5 rounded-full bg-live" />
        </span>
      )}
      {badge.value}
    </span>
  );
}

function MenuItem({ item, badge, current, from }: { item: (typeof NAV)[number]; badge?: NavBadge; current: boolean; from: string }) {
  return (
    <DropdownMenuItem
      render={<Link href={item.href} transitionTypes={[navDirection(from, item.href)]} aria-current={current ? "page" : undefined} />}
      className={cn(
        "h-10 cursor-pointer gap-3 rounded-xl px-2.5 text-[0.9375rem] focus:bg-tint",
        current && "bg-tint font-medium",
      )}
    >
      <HugeiconsIcon
        icon={ICONS[item.href]}
        size={18}
        strokeWidth={1.75}
        className={current ? "text-foreground" : "text-muted-foreground"}
      />
      <span className="flex-1">{item.label}</span>
      {badge && <BadgeLabel badge={badge} current={current} />}
    </DropdownMenuItem>
  );
}

function CompactNav({ badges, pathname }: { badges: Badges; pathname: string }) {
  const { signOut, pending } = useSignOut();
  const current = NAV.find((item) => isCurrent(item.href, pathname));
  const alert = NAV.some((item) => item.href !== current?.href && badges[item.href]?.tone === "alert");
  const personal = NAV.filter((item) => !OPS.includes(item.href));
  const ops = NAV.filter((item) => OPS.includes(item.href));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Open menu"
        className="group/nav flex h-9 min-w-0 cursor-pointer items-center gap-2 rounded-full bg-tint px-3.5 text-sm font-medium outline-none transition-[background-color,scale] duration-200 hover:bg-tint-strong focus-visible:ring-3 focus-visible:ring-ring/35 active:scale-[0.97] data-popup-open:bg-tint-strong"
      >
        {current && (
          <HugeiconsIcon icon={ICONS[current.href]} size={16} strokeWidth={1.75} className="shrink-0 text-muted-foreground" />
        )}
        <span className="truncate">{current?.label ?? "Menu"}</span>
        {alert && <span aria-label="Something needs attention" className="size-1.5 shrink-0 rounded-full bg-alert" />}
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          size={14}
          strokeWidth={2}
          className="-mr-0.5 shrink-0 text-faint transition-transform duration-300 ease-mac group-data-popup-open/nav:rotate-180"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={14}
        alignOffset={-12}
        className="w-[min(17rem,calc(100vw-1.5rem))] rounded-[1.375rem] bg-[color-mix(in_oklab,var(--popover)_92%,transparent)] p-2 shadow-(--float-shadow) ring-0 backdrop-blur-2xl backdrop-saturate-150 duration-200 ease-mac"
      >
        <DropdownMenuGroup>
          {personal.map((item) => (
            <MenuItem key={item.href} item={item} badge={badges[item.href]} current={item.href === current?.href} from={pathname} />
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="mx-2.5 my-2 bg-border/70" />
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2.5 pt-1 pb-1.5 text-xs font-normal text-faint">Ops</DropdownMenuLabel>
          {ops.map((item) => (
            <MenuItem key={item.href} item={item} badge={badges[item.href]} current={item.href === current?.href} from={pathname} />
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="mx-2.5 my-2 bg-border/70" />
        <DropdownMenuItem
          onClick={signOut}
          disabled={pending}
          className="h-10 cursor-pointer gap-3 rounded-xl px-2.5 text-[0.9375rem] text-muted-foreground focus:bg-tint"
        >
          <HugeiconsIcon icon={Logout03Icon} size={18} strokeWidth={1.75} />
          {pending ? "Logging out…" : "Log out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function NavMenu({ badges = {} }: { badges?: Badges }) {
  const pathname = usePathname();

  return (
    <>
      <div className="flex min-w-0 lg:hidden">
        <CompactNav badges={badges} pathname={pathname} />
      </div>
      <nav
        aria-label="Sections"
        className="min-w-0 overflow-x-auto scrollbar-none max-lg:hidden"
      >
        <ul className="flex items-center gap-0.5">
          {NAV.map((item) => {
            const badge = badges[item.href];
            const current = pathname === item.href;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  transitionTypes={[navDirection(pathname, item.href)]}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "group/link relative isolate flex h-8 items-center gap-2 rounded-full px-3 text-sm whitespace-nowrap outline-none transition-[background-color,color,opacity] duration-200 focus-visible:ring-3 focus-visible:ring-ring/35 active:opacity-70",
                    current
                      ? "font-medium text-foreground"
                      : "text-muted-foreground hover:bg-tint hover:text-foreground",
                  )}
                >
                  {current && <TabPill id="nav-pill" />}
                  <span>{item.label}</span>
                  {badge && <BadgeLabel badge={badge} current={current} />}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
