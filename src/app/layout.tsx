import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { AutoRefresh } from "@/components/auto-refresh";
import { Colophon } from "@/components/colophon";
import { Logo } from "@/components/logo";
import { NavMenu } from "@/components/nav-menu";
import { Overview } from "@/components/overview";
import { PageTransition } from "@/components/page-transition";
import { Lines } from "@/components/section";
import { SignOutMenuButton } from "@/components/sign-out-menu-button";
import { ThemeColorSync } from "@/components/theme-color-sync";
import { ThemeToggle } from "@/components/theme-toggle";
import { Today } from "@/components/today";
import { getAuthedFromCookie } from "@/lib/auth-server";
import { THEME_COLORS } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { Providers } from "./providers";
import "./globals.css";

const untitledSerif = localFont({
  src: [
    { path: "./fonts/untitled/UntitledSerifWeb-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/untitled/UntitledSerifWeb-RegularItalic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-untitled-serif",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

const untitledSans = localFont({
  src: [
    { path: "./fonts/untitled/UntitledSansWeb-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/untitled/UntitledSansWeb-Medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/untitled/UntitledSansWeb-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-untitled-sans",
  display: "swap",
  adjustFontFallback: "Arial",
});

export const metadata: Metadata = {
  title: { default: "i", template: "%s · i" },
  description: "Nenad's daily organizer",
  robots: { index: false, follow: false },
  applicationName: "i",
  appleWebApp: { capable: true, title: "i", statusBarStyle: "default" },
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml", media: "(prefers-color-scheme: light)" },
      { url: "/favicon-dark.svg", type: "image/svg+xml", media: "(prefers-color-scheme: dark)" },
      { url: "/favicon-96x96.png", type: "image/png", sizes: "96x96" },
    ],
    apple: { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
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
    <html lang="en" suppressHydrationWarning className={cn("font-sans antialiased", untitledSerif.variable, untitledSans.variable)}>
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
      <nav className="sticky top-0 z-20 flex h-14 items-center justify-between bg-background px-4 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-10 after:bg-linear-to-b after:from-background after:to-transparent sm:px-6">
        <Link href="/" aria-label="i, home" className="text-foreground transition-opacity duration-200 hover:opacity-70">
          <Logo className="h-5 w-auto" />
        </Link>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <SignOutMenuButton />
        </div>
      </nav>

      <main className="flex flex-1 flex-col px-4 sm:px-6">
        <div className="w-full pt-10 pb-32 lg:grid lg:gap-x-16 lg:pb-40 lg:max-[1399px]:grid-cols-[22rem_minmax(0,1fr)] min-[1400px]:grid-cols-[minmax(26rem,1fr)_46rem_minmax(0,1fr)] min-[1400px]:gap-x-24">
          <aside className="flex flex-col gap-10 lg:sticky lg:top-24 lg:self-start lg:gap-12">
            <Suspense fallback={<Lines widths={["w-4/5", "w-3/5", "w-2/5"]} />}>
              <Today />
            </Suspense>
            <Suspense fallback={<NavMenu />}>
              <Overview />
            </Suspense>
          </aside>
          <PageTransition className="mt-14 flex w-full max-w-184 min-w-0 flex-col gap-20 sm:mt-16 lg:mt-1.5">{children}</PageTransition>
        </div>
      </main>

      <footer className="relative z-20 flex justify-center px-4 pb-4 text-center sm:px-6">
        <Colophon />
      </footer>

      <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-24 bg-linear-to-t from-background to-transparent" />
    </div>
  );
}
