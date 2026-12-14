"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function useSignOut() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    await fetch("/api/logout", { method: "POST" }).catch(() => null);
    router.replace("/login");
    router.refresh();
  }

  return { signOut, pending };
}

export function SignOutMenuButton({ className }: { className?: string }) {
  const { signOut, pending } = useSignOut();

  return (
    <Button
      variant="ghost"
      onClick={signOut}
      disabled={pending}
      className={cn(
        "h-9 rounded-full px-3.5 text-[0.875rem] font-normal text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      {pending ? "Logging out…" : "Log out"}
    </Button>
  );
}
