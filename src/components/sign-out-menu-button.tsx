"use client";

import { Logout03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { SidebarMenuButton } from "@/components/ui/sidebar";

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
    <SidebarMenuButton
      tooltip="Sign out"
      onClick={signOut}
      disabled={pending}
      className="h-9 gap-3 px-2.5 text-[0.9375rem] text-sidebar-foreground/75 [&_svg]:size-[1.125rem]"
    >
      <HugeiconsIcon icon={Logout03Icon} strokeWidth={1.75} />
      <span>{pending ? "Signing out…" : "Sign out"}</span>
    </SidebarMenuButton>
  );
}
