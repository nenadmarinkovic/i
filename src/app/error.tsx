"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { signedOut, toLogin } from "@/lib/run-action";

export default function Error({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
    let current = true;
    void signedOut(error).then((out) => {
      if (current && out) toLogin();
    });
    return () => {
      current = false;
    };
  }, [error]);

  return (
    <section className="flex flex-col items-start gap-5 py-16">
      <h1 className="font-display text-[2.25rem] leading-none tracking-tight sm:text-[2.75rem]">
        Something went wrong
      </h1>
      <p className="text-[0.9375rem] text-muted-foreground">
        This page couldn’t load. Your data is safe.
      </p>
      <Button size="lg" className="h-11 rounded-full px-5" onClick={() => retry()}>
        Try again
      </Button>
    </section>
  );
}
