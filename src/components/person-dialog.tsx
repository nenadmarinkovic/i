"use client";

import { useState, useTransition, type FormEvent } from "react";

import { deletePersonAction, savePersonAction } from "@/app/actions";
import { pill } from "@/components/pill";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type Person = {
  id: string;
  name: string;
  followUp: string | null;
  everyDays: number | null;
  lastContact: string | null;
  birthday: string | null;
};

const EVERY = [
  { value: "0", label: "Not tracked" },
  { value: "14", label: "Every 2 weeks" },
  { value: "30", label: "Every month" },
  { value: "91", label: "Every 3 months" },
  { value: "182", label: "Every 6 months" },
  { value: "365", label: "Every year" },
];

const MONTHS = [
  { value: "00", label: "No birthday" },
  ...Array.from({ length: 12 }, (_, i) => ({
    value: String(i + 1).padStart(2, "0"),
    label: new Date(2000, i, 1).toLocaleDateString("en-GB", { month: "long" }),
  })),
];

const field = "flex flex-col gap-1.5";
const input = "h-9 rounded-lg bg-card px-3 md:text-base";

export function PersonDialog({
  open,
  person,
  today,
  onClose,
}: {
  open: boolean;
  person: Person | null;
  today: string;
  onClose: () => void;
}) {
  const [name, setName] = useState(person?.name ?? "");
  const [followUp, setFollowUp] = useState(person?.followUp ?? "");
  const [every, setEvery] = useState(String(person?.everyDays ?? 0));
  const [lastContact, setLastContact] = useState(person?.lastContact ?? "");
  const [month, setMonth] = useState(person?.birthday?.slice(0, 2) ?? "00");
  const [day, setDay] = useState(person?.birthday ? String(Number(person.birthday.slice(3))) : "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const dayNumber = Number(day);
  const birthday =
    month !== "00" && Number.isInteger(dayNumber) && dayNumber >= 1 && dayNumber <= 31
      ? `${month}-${String(dayNumber).padStart(2, "0")}`
      : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    if (month !== "00" && !birthday) {
      setError("Add the day of the birthday, or choose No birthday.");
      return;
    }
    startTransition(async () => {
      try {
        await savePersonAction(person?.id ?? crypto.randomUUID(), {
          name,
          followUp,
          everyDays: Number(every) || null,
          lastContact: lastContact || null,
          birthday,
        });
        onClose();
      } catch {
        setError("Could not save. Try again.");
      }
    });
  }

  function remove() {
    if (!person || !window.confirm(`Remove ${person.name}?`)) return;
    startTransition(async () => {
      await deletePersonAction(person.id);
      onClose();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="gap-5 p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl font-medium tracking-[-0.02em]">
            {person ? person.name : "Add person"}
          </DialogTitle>
          <DialogDescription>Only what helps you keep in touch.</DialogDescription>
        </DialogHeader>

        <form id="person" onSubmit={submit} className="flex flex-col gap-4">
          <div className={field}>
            <Label htmlFor="person-name">Name</Label>
            <Input
              id="person-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={100}
              autoFocus={!person}
              autoComplete="off"
              className={input}
            />
          </div>

          <div className={field}>
            <Label htmlFor="person-follow-up">Get back to them about</Label>
            <Input
              id="person-follow-up"
              value={followUp}
              onChange={(e) => setFollowUp(e.target.value)}
              maxLength={300}
              placeholder="Send the photos from Sunday"
              autoComplete="off"
              className={input}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className={field}>
              <Label>Keep in touch</Label>
              <Select items={EVERY} value={every} onValueChange={(value) => setEvery(String(value))}>
                <SelectTrigger className="h-9! w-full bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EVERY.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className={field}>
              <Label htmlFor="person-last">Last talked</Label>
              <Input
                id="person-last"
                type="date"
                value={lastContact}
                max={today}
                onChange={(e) => setLastContact(e.target.value)}
                className={input}
              />
            </div>
          </div>

          <div className={field}>
            <Label>Birthday</Label>
            <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-3">
              <Select
                items={MONTHS}
                value={month}
                onValueChange={(value) => {
                  setMonth(String(value));
                  setError(null);
                }}
              >
                <SelectTrigger className="h-9! w-full bg-card" aria-label="Birthday month">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MONTHS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                aria-label="Birthday day"
                inputMode="numeric"
                placeholder="Day"
                value={day}
                disabled={month === "00"}
                onChange={(e) => {
                  setDay(e.target.value.replace(/\D/g, "").slice(0, 2));
                  setError(null);
                }}
                className={input}
              />
            </div>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
        </form>

        <DialogFooter className="-mx-5 -mb-5 items-center p-4 sm:justify-between">
          {person ? (
            <button type="button" onClick={remove} disabled={pending} className={cn(pill.ghost, "hover:text-destructive")}>
              Remove
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2 max-sm:flex-col-reverse max-sm:self-stretch">
            <button type="button" onClick={onClose} className={pill.ghost}>
              Cancel
            </button>
            <button type="submit" form="person" disabled={pending || !name.trim()} className={pill.primary}>
              {person ? "Save" : "Add"}
            </button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
