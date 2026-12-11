import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { ActionNotice } from "@/components/action-notice";
import { AutoRefresh } from "@/components/auto-refresh";
import { Chat } from "@/components/chat";
import { CheerSlot } from "@/components/cheer";
import { CommandPalette } from "@/components/command-palette";
import { Colophon } from "@/components/colophon";
import { DaySummary, SummarySkeleton } from "@/components/day-summary";
import { Logo } from "@/components/logo";
import { NavMenu } from "@/components/nav-menu";
import { Overview } from "@/components/overview";
import { PageTransition } from "@/components/page-transition";
import { PaletteButton } from "@/components/palette-button";
import { SignOutMenuButton } from "@/components/sign-out-menu-button";
import { StatementSkeleton } from "@/components/skeletons";
import { ThemeColorSync } from "@/components/theme-color-sync";
import { ThemeToggle } from "@/components/theme-toggle";
import { Today } from "@/components/today";
import { getAuthedFromCookie } from "@/lib/auth-server";
import { THEME_COLORS } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { Providers } from "./providers";
import "./globals.css";

const untitledSans = localFont({
  src: [
    {
      path: "./fonts/untitled/UntitledSansWeb-Regular.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "./fonts/untitled/UntitledSansWeb-Medium.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "./fonts/untitled/UntitledSansWeb-Bold.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-untitled-sans",
  display: "swap",
  adjustFontFallback: "Arial",
});

export const metadata: Metadata = {
  title: { default: "Nenad's Dashboard", template: "%s - Nenad's Dashboard" },
  description: "Nenad's daily organizer",
  robots: { index: false, follow: false },
  applicationName: "i",
  appleWebApp: { capable: true, title: "i", statusBarStyle: "default" },
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      {
        url: "/favicon.svg",
        type: "image/svg+xml",
        media: "(prefers-color-scheme: light)",
      },
      {
        url: "/favicon-dark.svg",
        type: "image/svg+xml",
        media: "(prefers-color-scheme: dark)",
      },
      { url: "/favicon-96x96.png", type: "image/png", sizes: "96x96" },
    ],
    apple: {
      url: "/apple-touch-icon.png",
      sizes: "180x180",
      type: "image/png",
    },
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLORS.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.dark },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("font-sans antialiased", untitledSans.variable)}
    >
      <body>
        <Providers>
          <ThemeColorSync />
          <Suspense>
            <Shell>{children}</Shell>
          </Suspense>
        </Providers>
      </body>
    </html>
  );
}

async function Shell({ children }: { children: ReactNode }) {
  if (!(await getAuthedFromCookie())) return children;

  return (
    <div className="flex min-h-svh flex-col">
      <AutoRefresh />
      <Chat />
      <CommandPalette />
      <ActionNotice />
      <header className="sticky top-0 z-20 flex h-16 items-center gap-6 bg-background/85 px-4 backdrop-blur-md supports-backdrop-filter:bg-background/70 max-sm:h-auto max-sm:flex-wrap max-sm:gap-y-1 max-sm:py-3 sm:px-6">
        <Link
          href="/"
          aria-label="i, home"
          className="text-foreground transition-opacity duration-200 hover:opacity-70"
        >
          <Logo className="h-5 w-auto" />
        </Link>
        <div className="order-last w-full sm:order-0 sm:w-auto">
          <Suspense fallback={<NavMenu />}>
            <Overview />
          </Suspense>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <PaletteButton />
          <ThemeToggle />
          <SignOutMenuButton />
        </div>
      </header>

      <main className="flex flex-1 flex-col px-4 sm:px-6">
        <div className="mx-auto flex w-full max-w-6xl min-w-0 2xl:max-w-7xl flex-col gap-14 pt-8 pb-28 sm:gap-16 sm:pt-10 lg:pb-14 2xl:gap-14">
          <Suspense fallback={<StatementSkeleton />}>
            <Today
              name="Nenad"
              summary={
                <CheerSlot>
                  <Suspense fallback={<SummarySkeleton />}>
                    <DaySummary />
                  </Suspense>
                </CheerSlot>
              }
            />
          </Suspense>
          <PageTransition className="flex min-w-0 flex-col gap-14 sm:gap-16">
            {children}
          </PageTransition>
        </div>
      </main>

      <footer className="relative z-20 flex justify-center px-4 pb-4 text-center sm:px-6">
        <Colophon />
      </footer>

      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-24 bg-linear-to-t from-background to-transparent"
      />
    </div>
  );
}
