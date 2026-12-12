"use client";

import { useState, type ReactElement } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function ConfirmDelete({
  title,
  description,
  onConfirm,
  trigger,
  action = "Delete",
  open: controlled,
  onOpenChange,
}: {
  title: string;
  description: string;
  onConfirm: () => void;
  trigger?: ReactElement;
  action?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [uncontrolled, setUncontrolled] = useState(false);
  const open = controlled ?? uncontrolled;
  const setOpen = (next: boolean) => {
    setUncontrolled(next);
    onOpenChange?.(next);
  };
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      {trigger && <AlertDialogTrigger render={trigger} />}
      <AlertDialogContent className="gap-6 rounded-2xl p-6 ring-1 ring-foreground/10 sm:max-w-sm">
        <AlertDialogHeader className="place-items-start gap-2 text-left">
          <AlertDialogTitle className="text-base font-medium text-pretty">
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-sm text-muted-foreground">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="mx-0 mb-0 flex-row justify-end gap-1 rounded-none bg-transparent p-0">
          <AlertDialogCancel variant="ghost" className="h-9 rounded-full bg-muted px-4 hover:bg-foreground/10 dark:bg-muted dark:hover:bg-foreground/10">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            autoFocus
            className="h-9 rounded-full bg-destructive px-4 text-white hover:bg-destructive/90 focus-visible:ring-destructive/35 dark:bg-destructive dark:text-background dark:hover:bg-destructive/90"
            onClick={() => {
              setOpen(false);
              onConfirm();
            }}
          >
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
