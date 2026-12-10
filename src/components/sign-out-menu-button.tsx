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
      className="h-9 rounded-full px-3 text-sm font-normal text-muted-foreground hover:bg-transparent hover:text-foreground"
    >
      {pending ? "Signing out…" : "Sign out"}
    </Button>
  );
}
