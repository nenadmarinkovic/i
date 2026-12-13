"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

export function SignOutMenuButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    await fetch("/api/logout", { method: "POST" }).catch(() => null);
    router.replace("/login");
    router.refresh();
  }

  return (
    <Button
      variant="ghost"
      onClick={signOut}
      disabled={pending}
      className="h-9 rounded-full px-3.5 text-[0.875rem] font-normal text-muted-foreground hover:text-foreground"
    >
      {pending ? "Logging out…" : "Log out"}
    </Button>
  );
}
