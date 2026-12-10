"use client";

import { Notification03Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";

import { setReminderDone } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type Due = { id: string; text: string; day: string; time: string | null };

const STORE = "i:notified";
const POLL_MS = 30_000;

const key = (r: Due) => `${r.id}|${r.day}|${r.time ?? ""}`;

function seen(): string[] {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? "[]");
  } catch {
    return [];
  }
}

function permissionNow(): NotificationPermission | "unsupported" {
  return typeof Notification === "undefined" ? "unsupported" : Notification.permission;
}

function subscribePermission(onChange: () => void) {
  window.addEventListener("focus", onChange);
  window.addEventListener("i:permission", onChange);
  return () => {
    window.removeEventListener("focus", onChange);
    window.removeEventListener("i:permission", onChange);
  };
}

export function NotificationBell() {
  const [due, setDue] = useState<Due[]>([]);
  const [toast, setToast] = useState<Due | null>(null);
  const [, startTransition] = useTransition();
  const router = useRouter();
  const permission = useSyncExternalStore(subscribePermission, permissionNow, () => "unsupported" as const);

  const check = useCallback(async () => {
    try {
      const response = await fetch("/api/reminders/due", { cache: "no-store" });
      if (!response.ok) return;
      const { reminders } = (await response.json()) as { reminders: Due[] };
      setDue(reminders);
      const shown = seen();
      const fresh = reminders.filter((r) => !shown.includes(key(r)));
      if (fresh.length === 0) return;
      localStorage.setItem(STORE, JSON.stringify([...shown, ...fresh.map(key)].slice(-500)));
      setToast(fresh[fresh.length - 1]);
      if (permissionNow() === "granted") {
        for (const reminder of fresh) {
          const note = new Notification(reminder.text, {
            body: reminder.time ? `Due at ${reminder.time}` : "Due today",
            tag: key(reminder),
            icon: "/web-app-manifest-192x192.png",
          });
          note.onclick = () => {
            window.focus();
            router.push("/reminders");
            note.close();
          };
        }
      }
    } catch {}
  }, [router]);

  useEffect(() => {
    const first = setTimeout(check, 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" || permissionNow() === "granted") check();
    }, POLL_MS);
    window.addEventListener("focus", check);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [check]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 10_000);
    return () => clearTimeout(timer);
  }, [toast]);

  function done(reminder: Due) {
    setDue((items) => items.filter((r) => r.id !== reminder.id));
    if (toast?.id === reminder.id) setToast(null);
    startTransition(() => setReminderDone(reminder.id, true));
  }

  async function enable() {
    await Notification.requestPermission();
    window.dispatchEvent(new Event("i:permission"));
  }

  return (
    <>
      <Popover>
        <PopoverTrigger
          render={
            <Button variant="ghost" size="icon" aria-label={due.length ? `${due.length} reminders due` : "Notifications"} className="relative text-muted-foreground">
              <HugeiconsIcon icon={Notification03Icon} size={18} strokeWidth={1.75} />
              {due.length > 0 && (
                <span className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-signal px-1 text-[0.625rem] font-semibold text-white tabular-nums">
                  {due.length}
                </span>
              )}
            </Button>
          }
        />
        <PopoverContent align="end" className="w-80 gap-0 p-0">
          <div className="flex items-baseline justify-between px-4 pt-3.5 pb-2">
            <p className="text-sm font-medium">Due now</p>
            <Link href="/reminders" className="text-xs text-muted-foreground hover:text-foreground">
              All reminders
            </Link>
          </div>
          {due.length === 0 ? (
            <p className="px-4 pb-4 text-sm text-faint">Nothing due. Reminders show up here at their time.</p>
          ) : (
            <ul className="flex flex-col px-2 pb-2">
              {due.map((reminder) => (
                <li key={key(reminder)} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-hover">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.9375rem]">{reminder.text}</span>
                    <span className="block text-xs text-signal tabular-nums">{reminder.time ?? "Today"}</span>
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => done(reminder)} className="gap-1">
                    <HugeiconsIcon icon={Tick02Icon} size={14} strokeWidth={2} />
                    Done
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
            {permission === "granted" ? (
              "Browser notifications are on while i is open in a tab."
            ) : permission === "denied" ? (
              "Browser notifications are blocked. Allow them in the site settings of your browser."
            ) : permission === "default" ? (
              <button type="button" onClick={enable} className="font-medium text-foreground underline-offset-4 hover:underline">
                Turn on browser notifications
              </button>
            ) : (
              "This browser cannot show notifications."
            )}
          </div>
        </PopoverContent>
      </Popover>

      {toast &&
        createPortal(
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-50 flex w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 items-center gap-3 rounded-2xl bg-foreground px-4 py-3 text-background animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          <HugeiconsIcon icon={Notification03Icon} size={18} strokeWidth={1.75} className="shrink-0 text-signal" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[0.9375rem] font-medium">{toast.text}</span>
            <span className="block text-xs text-background/60">{toast.time ? `Due at ${toast.time}` : "Due today"}</span>
          </span>
          <button type="button" onClick={() => done(toast)} className="rounded-full bg-background/15 px-3 py-1 text-sm font-medium hover:bg-background/25">
            Done
          </button>
          <button type="button" onClick={() => setToast(null)} className="text-sm text-background/60 hover:text-background">
            Close
          </button>
        </div>,
          document.body,
        )}
    </>
  );
}
