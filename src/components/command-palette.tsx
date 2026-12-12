"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const PaletteDialog = dynamic(() => import("@/components/palette-dialog"), {
  ssr: false,
});

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const show = (value: boolean | ((current: boolean) => boolean)) => {
      setLoaded(true);
      setOpen(value);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key?.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        show((value) => !value);
      }
    };
    const onOpen = () => show(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("i:palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("i:palette", onOpen);
    };
  }, []);

  if (!loaded) return null;
  return <PaletteDialog open={open} onOpenChange={setOpen} />;
}
