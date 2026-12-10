"use client";

import { Logout03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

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
    <button
      type="button"
      onClick={signOut}
      disabled={pending}
      aria-label="Sign out"
      title="Sign out"
      className="inline-flex size-9 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-full text-muted-foreground outline-none transition-[background-color,color,scale] duration-200 ease-out select-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/35 active:scale-[0.97] active:duration-75 disabled:opacity-50"
    >
      <HugeiconsIcon icon={Logout03Icon} size={18} strokeWidth={1.75} />
    </button>
  );
}
