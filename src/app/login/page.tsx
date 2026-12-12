import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { Colophon } from "@/components/colophon";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Today } from "@/components/today";
import { getDaysInYear, getDayOfYear, getISOWeek } from "date-fns";
import { rainNote, weather } from "@/lib/weather";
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
    <p className="login-rise text-[0.9375rem] text-muted-foreground [animation-delay:100ms]">
      {nudge(new Date().getHours())}
    </p>
  );
}

function daylight(sunset: string, now: Date) {
  const [h, m] = sunset.split(":").map(Number);
  const left = h * 60 + m - (now.getHours() * 60 + now.getMinutes());
  if (left <= 0) return "The sun has set.";
  const hours = Math.floor(left / 60);
  const minutes = left % 60;
  const span = [hours > 0 && `${hours} h`, minutes > 0 && `${minutes} min`].filter(Boolean).join(" ");
  return `${span} of daylight left.`;
}

async function DayNote() {
  await connection();
  const now = new Date();
  const forecast = await weather();
  const left = getDaysInYear(now) - getDayOfYear(now);
  const year = left === 0 ? `the last day of ${now.getFullYear()}` : `${left} ${left === 1 ? "day" : "days"} left in ${now.getFullYear()}`;
  const rain = forecast ? rainNote(forecast, now) : null;
  const parts = [
    rain && `${rain}.`,
    forecast && daylight(forecast.sunset, now),
    `Week ${getISOWeek(now)}, ${year}.`,
  ].filter(Boolean);
  return (
    <p className="max-w-xl text-[0.9375rem] leading-relaxed text-balance text-muted-foreground">
      {parts.join(" ")}
    </p>
  );
}

export default function LoginPage() {
  return (
    <div className="relative isolate flex min-h-svh flex-col overflow-hidden bg-background">
      <div aria-hidden className="login-sky" />
      <header className="login-rise flex h-16 items-center gap-6 px-4 sm:px-6">
        <Logo className="h-5 w-auto text-foreground" />
        <div className="ml-auto flex items-center gap-1">
          <ThemeToggle />
        </div>
      </header>

      <main className="flex flex-1 flex-col px-4 sm:px-6">
        <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-1 flex-col items-center justify-center gap-12 pt-10 pb-[18vh] text-center sm:gap-14">
          <div className="login-rise min-h-40 min-w-0 [animation-delay:60ms]">
            <Suspense fallback={null}>
              <Today name="Nenad" clock={false} centered summary={<DayNote />} />
            </Suspense>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-4">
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
