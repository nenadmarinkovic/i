import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { Colophon } from "@/components/colophon";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Today } from "@/components/today";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

function nudge(hour: number) {
  if (hour < 5) return "Still going? Sign in and finish strong.";
  if (hour < 12) return "Ready to start working?";
  if (hour < 18) return "Ready to pick it back up?";
  return "One more focused hour?";
}

async function Nudge() {
  await connection();
  return (
    <p className="login-rise text-[1.0625rem] font-medium tracking-[-0.01em] text-foreground/80 [animation-delay:100ms]">
      {nudge(new Date().getHours())}
    </p>
  );
}

export default function LoginPage() {
  return (
    <div className="relative isolate flex min-h-svh flex-col overflow-hidden bg-background">
      <header className="login-rise flex h-16 items-center gap-6 px-4 sm:px-6">
        <Logo className="h-5 w-auto text-foreground" />
        <div className="ml-auto flex items-center gap-1">
          <ThemeToggle />
        </div>
      </header>

      <main className="flex flex-1 flex-col px-4 sm:px-6">
        <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-1 flex-col justify-center gap-14 py-16 sm:gap-16 2xl:max-w-7xl">
          <div className="login-rise min-h-40 min-w-0 [animation-delay:60ms]">
            <Suspense fallback={null}>
              <Today name="Nenad" clock={false} />
            </Suspense>
          </div>
          <div className="flex w-full max-w-sm flex-col gap-4">
            <Suspense fallback={<p className="h-7" />}>
              <Nudge />
            </Suspense>
            <LoginForm />
          </div>
        </div>
      </main>

      <footer className="flex justify-center px-4 pb-4 text-center sm:px-6">
        <Colophon />
      </footer>
    </div>
  );
}
