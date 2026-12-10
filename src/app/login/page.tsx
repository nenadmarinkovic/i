import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Logo } from "@/components/logo";
import { getAuthedFromCookie } from "@/lib/auth-server";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getAuthedFromCookie()) redirect("/");

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-10 px-6 py-16">
      <Logo className="h-6 w-auto text-foreground" />
      <LoginForm />
    </main>
  );
}
