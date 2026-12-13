"use client";

import { ArrowRight02Icon, ViewIcon, ViewOffSlashIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function safeRedirectTarget(raw: string | null): string {
  if (!raw || raw.length > 512) return "/";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return "/";
  return raw;
}

export function LoginForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pending, startTransition] = useTransition();
  const busy = submitting || pending;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    }).catch(() => null);
    setSubmitting(false);
    if (!res?.ok) {
      const data = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
      setError(data?.error ?? "Sign in failed");
      setAttempt((n) => n + 1);
      return;
    }
    startTransition(() => {
      router.replace(safeRedirectTarget(new URLSearchParams(window.location.search).get("from")));
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="login-rise flex w-full flex-col gap-3 [animation-delay:140ms]">
      <Label htmlFor="password" className="sr-only">
        Password
      </Label>
      <div key={attempt} className={attempt > 0 ? "login-shake relative" : "relative"}>
        <Input
          id="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          autoFocus
          required
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => setCapsLock(e.getModifierState("CapsLock"))}
          onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
          onBlur={() => setCapsLock(false)}
          aria-invalid={error ? true : undefined}
          className="login-input h-12 rounded-full border-input bg-white px-4 pr-12 pl-5 text-base shadow-[0_1px_2px_rgb(0_0_0/0.04)] dark:bg-card/50 dark:backdrop-blur-md transition-[border-color,box-shadow] duration-200 placeholder:text-faint focus-visible:border-[oklch(0.62_0.14_250)] focus-visible:ring-4 focus-visible:ring-[oklch(0.62_0.14_250/0.2)] md:text-base"
        />
        <button
          type="button"
          onClick={() => setShowPassword((v) => !v)}
          aria-label={showPassword ? "Hide password" : "Show password"}
          aria-pressed={showPassword}
          className="absolute inset-y-0 right-0 flex w-12 cursor-pointer items-center justify-center rounded-r-xl text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <HugeiconsIcon icon={showPassword ? ViewOffSlashIcon : ViewIcon} strokeWidth={1.75} className="size-4.5" />
        </button>
      </div>
      <Button type="submit" size="lg" disabled={busy} className="group/submit h-12 w-full justify-between rounded-full pr-4 pl-5 text-[0.9375rem] font-medium transition-[background-color,scale] duration-200 active:scale-[0.98]">
        {busy ? "Signing in" : "Sign in"}
        {busy ? (
          <Spinner />
        ) : (
          <HugeiconsIcon
            icon={ArrowRight02Icon}
            strokeWidth={1.75}
            aria-hidden
            className="size-4.5 opacity-70 transition-[translate,opacity] duration-200 group-hover/submit:translate-x-0.5 group-hover/submit:opacity-100"
          />
        )}
      </Button>
      <p role={error ? "alert" : undefined} className="min-h-5 text-sm">
        {error ? (
          <span className="text-destructive">{error}</span>
        ) : capsLock ? (
          <span className="text-faint">Caps Lock is on</span>
        ) : null}
      </p>
    </form>
  );
}
