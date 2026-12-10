import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import { Suspense, type ReactNode } from "react";

import { AppHeader } from "@/components/app-header";
import { AppSidebar } from "@/components/app-sidebar";
import { AutoRefresh } from "@/components/auto-refresh";
import { Overview } from "@/components/overview";
import { ThemeColorSync } from "@/components/theme-color-sync";
import { HeaderWeather } from "@/components/today";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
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

  const open = (await cookies()).get("sidebar_state")?.value !== "false";

  return (
    <SidebarProvider defaultOpen={open}>
      <AutoRefresh />
      <AppSidebar nav={<Overview />} />
      <SidebarInset className="min-w-0">
        <AppHeader
          aside={
            <Suspense>
              <HeaderWeather />
            </Suspense>
          }
        />
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
