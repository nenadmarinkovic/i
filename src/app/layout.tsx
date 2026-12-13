import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { ActionNotice } from "@/components/action-notice";
import { AutoRefresh } from "@/components/auto-refresh";
import { Chat } from "@/components/chat";
import { CommandPalette } from "@/components/command-palette";
import { Colophon } from "@/components/colophon";
import { Logo } from "@/components/logo";
import { NavMenu } from "@/components/nav-menu";
import { Overview } from "@/components/overview";
import { PageTransition } from "@/components/page-transition";
import { PaletteButton } from "@/components/palette-button";
import { SignOutMenuButton } from "@/components/sign-out-menu-button";
import { ThemeColorSync } from "@/components/theme-color-sync";
import { ThemeToggle } from "@/components/theme-toggle";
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

      <header className="pointer-events-none sticky top-0 z-30 flex justify-center px-3 pt-3 sm:px-6 sm:pt-4">
        <div className="pointer-events-auto flex w-full max-w-fit min-w-0 flex-wrap items-center gap-x-1 gap-y-1.5 rounded-[1.375rem] sm:h-13 sm:flex-nowrap sm:rounded-full surface-float py-1.5 pr-1.5 pl-4">
          <Link
            href="/"
            aria-label="i, home"
            className="mr-2 shrink-0 text-foreground transition-opacity duration-200 hover:opacity-70"
          >
            <Logo className="h-4.5 w-auto" />
          </Link>
          <div className="order-last -ml-2.5 flex w-[calc(100%+0.625rem)] min-w-0 sm:order-0 sm:ml-0 sm:w-auto">
            <Suspense fallback={<NavMenu />}>
              <Overview />
            </Suspense>
          </div>
          <span aria-hidden className="mx-1.5 h-5 w-px shrink-0 bg-border max-sm:hidden" />
          <div className="ml-auto flex shrink-0 items-center sm:ml-0">
            <PaletteButton />
            <ThemeToggle className="rounded-full" />
            <SignOutMenuButton />
          </div>
        </div>
      </header>

      <main className="flex flex-1 flex-col px-4 sm:px-6 lg:px-10">
        <PageTransition className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-14 pt-8 pb-28 sm:gap-16 sm:pt-12 lg:pb-16 xl:max-w-7xl 2xl:max-w-352">
          {children}
        </PageTransition>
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
