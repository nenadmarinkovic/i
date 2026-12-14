"use client";

import {
  FolderLibraryIcon,
  KeyboardIcon,
  ArrowLeft01Icon,
  ArrowUpRight01Icon,
  PencilEdit02Icon,
  CheckListIcon,
  Archive02Icon,
  ArrowDown01Icon,
  ArrowTurnBackwardIcon,
  ArrowTurnForwardIcon,
  ArrowUp01Icon,
  Attachment01Icon,
  Cancel01Icon,
  Delete02Icon,
  Download01Icon,
  FilterHorizontalIcon,
  Folder01Icon,
  Image01Icon,
  InboxIcon,
  Mail01Icon,
  MailOpen01Icon,
  MoreHorizontalIcon,
  SentIcon,
  SpamIcon,
} from "@hugeicons/core-free-icons";
import { Menu } from "@base-ui/react/menu";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { differenceInCalendarDays, format, isThisYear, isToday, isYesterday } from "date-fns";
import { useTheme } from "next-themes";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState, useTransition, type MouseEvent, type ReactNode } from "react";

import { deleteDraft, emptyFolder, markSeen, moveMessage, openDraft, openMessage, saveDraft, sendMail, undoMove } from "@/app/mail/actions";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Hint } from "@/components/hint";
import { linesToHtml, quoteHtml, RichText } from "@/components/rich-text";
import { Empty, Keys, ListPage, Panel } from "@/components/item-row";
import { AddButton } from "@/components/page-header";
import { ALL, FilterSelect, SearchField } from "@/components/task-filters";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { ViewTabs } from "@/components/view-tabs";
import type { Address, Draft, Folder, Listing, Message, Role, Summary } from "@/lib/mail";
import { notify, runAction } from "@/lib/run-action";
import { cn } from "@/lib/utils";

const ICONS: Record<Role, IconSvgElement> = {
  inbox: InboxIcon,
  drafts: PencilEdit02Icon,
  sent: SentIcon,
  archive: Archive02Icon,
  junk: SpamIcon,
  trash: Delete02Icon,
};

const EMPTY_DRAFT: Draft = { to: "", cc: "", subject: "", text: "", html: "", inReplyTo: null, references: [], answered: null, saved: null };

type Show = "all" | "unread";

const FILTERS = [
  { value: ALL, label: "All mail" },
  { value: "attachments", label: "With attachments" },
  { value: "unanswered", label: "Not replied" },
  { value: "today", label: "Today" },
  { value: "week", label: "Last 7 days" },
];

function matchesFilter(message: Summary, filter: string, outgoing: boolean) {
  if (filter === "attachments") return message.hasAttachments;
  if (filter === "unanswered") return outgoing || !message.answered;
  if (filter === "today") return isToday(new Date(message.date));
  if (filter === "week") return differenceInCalendarDays(new Date(), new Date(message.date)) < 7;
  return true;
}

function who(address: Address) {
  return address.name || address.address || "Unknown";
}

function initials(address: Address | undefined) {
  const source = (address?.name || address?.address || "?").replace(/["']/g, "").trim();
  const words = source.includes("@") ? [source] : source.split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? "?").slice(0, 1);
  return letters.toUpperCase();
}

function Avatar({ address, size = "sm", strong = false }: { address: Address | undefined; size?: "sm" | "lg"; strong?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-medium tracking-tight transition-colors",
        size === "lg" ? "size-11 text-[0.9375rem]" : "size-8 text-xs",
        strong ? "bg-live text-white" : "bg-live-soft text-live-ink",
      )}
    >
      {initials(address)}
    </span>
  );
}

function full(address: Address) {
  return address.name ? `${address.name} <${address.address}>` : address.address;
}

function shortDate(iso: string) {
  const date = new Date(iso);
  if (isToday(date)) return format(date, "HH:mm");
  return format(date, isThisYear(date) ? "d MMM" : "d MMM yyyy");
}

function longDate(iso: string) {
  return format(new Date(iso), "EEE d MMM yyyy, HH:mm");
}

function folderHref(path: string, query = "", limit = 0) {
  const params = new URLSearchParams();
  if (path.toUpperCase() !== "INBOX") params.set("folder", path);
  if (query) params.set("q", query);
  if (limit > PAGE) params.set("n", String(limit));
  const search = params.toString();
  return search ? `/mail?${search}` : "/mail";
}

function replyDraft(message: Message, folder: string): Draft {
  const target = message.replyTo[0] ?? message.from;
  const lines = message.text.split("\n").map((line) => `> ${line}`);
  return {
    to: full(target),
    cc: "",
    subject: /^re:/i.test(message.subject) ? message.subject : `Re: ${message.subject}`,
    text: `\n\nOn ${longDate(message.date)}, ${who(message.from)} wrote:\n${lines.join("\n")}`,
    html: quoteHtml(`On ${longDate(message.date)}, ${who(message.from)} wrote:`, message.text),
    inReplyTo: message.messageId,
    references: [...message.references, ...(message.messageId ? [message.messageId] : [])],
    answered: { folder, uid: message.uid },
    saved: null,
  };
}

function forwardDraft(message: Message): Draft {
  const header = [
    "---------- Forwarded message ----------",
    `From: ${full(message.from)}`,
    `Date: ${longDate(message.date)}`,
    `Subject: ${message.subject}`,
    `To: ${message.to.map(full).join(", ")}`,
  ].join("\n");
  return {
    ...EMPTY_DRAFT,
    subject: /^fwd?:/i.test(message.subject) ? message.subject : `Fwd: ${message.subject}`,
    text: `\n\n${header}\n\n${message.text}`,
    html: `<div><br></div><div><br></div>${linesToHtml(header)}<div><br></div>${linesToHtml(message.text.trimEnd())}`,
  };
}

const PAGE = 60;

function dayGroup(iso: string) {
  const date = new Date(iso);
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  if (differenceInCalendarDays(new Date(), date) < 7) return "This week";
  return format(date, isThisYear(date) ? "MMMM" : "MMMM yyyy");
}

function size(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const MENU_ITEM =
  "flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-sm outline-none select-none transition-colors data-highlighted:bg-tint data-disabled:pointer-events-none data-disabled:opacity-50";

type RowAction = "open" | "reply" | "forward" | "read" | "unread" | "archive" | "spam" | "inbox" | "trash";

function RowMenu({ message, folder, onAction }: { message: Summary; folder: Folder; onAction: (action: RowAction) => void }) {
  const items: Array<{ action: RowAction; label: string; icon: IconSvgElement; hidden?: boolean; tone?: "destructive" } | null> = [
    { action: "open", label: "Open", icon: ArrowUpRight01Icon },
    { action: "reply", label: "Reply", icon: ArrowTurnBackwardIcon },
    { action: "forward", label: "Forward", icon: ArrowTurnForwardIcon },
    null,
    message.seen ? { action: "unread", label: "Mark as unread", icon: Mail01Icon } : { action: "read", label: "Mark as read", icon: MailOpen01Icon },
    { action: "archive", label: "Archive", icon: Archive02Icon, hidden: folder.role === "archive" },
    folder.role === "junk"
      ? { action: "inbox", label: "Not spam", icon: InboxIcon }
      : { action: "spam", label: "Report spam", icon: SpamIcon, hidden: folder.role === "sent" || folder.role === "drafts" },
    null,
    { action: "trash", label: folder.role === "trash" ? "Delete forever" : "Delete", icon: Delete02Icon, tone: "destructive" },
  ];
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger
        aria-label={`More actions for “${message.subject || "(no subject)"}”`}
        className="flex size-8 items-center justify-center rounded-full text-faint outline-none transition-colors hover:bg-tint hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35 data-popup-open:bg-tint-strong data-popup-open:text-foreground"
      >
        <HugeiconsIcon icon={MoreHorizontalIcon} size={17} strokeWidth={2} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="isolate z-50">
          <Menu.Popup className="flex w-48 origin-(--transform-origin) flex-col rounded-2xl surface-float p-1.5 text-sm text-popover-foreground outline-hidden duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95">
            {items.map((item, i) =>
              item === null ? (
                <Menu.Separator key={i} className="-mx-1.5 my-1.5 h-px bg-border" />
              ) : item.hidden ? null : (
                <Menu.Item
                  key={item.action}
                  onClick={() => onAction(item.action)}
                  className={cn(MENU_ITEM, item.tone === "destructive" && "text-destructive data-highlighted:bg-destructive/10 dark:data-highlighted:bg-destructive/15")}
                >
                  <HugeiconsIcon icon={item.icon} size={14} strokeWidth={1.75} className={item.tone ? undefined : "text-faint"} />
                  {item.label}
                </Menu.Item>
              ),
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function QuickAction({ icon, label, onClick, tone }: { icon: IconSvgElement; label: string; onClick: () => void; tone?: "destructive" }) {
  return (
    <Hint label={label}>
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className={cn(
          "flex size-8 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-tint hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35",
          tone === "destructive" && "hover:bg-destructive/10 hover:text-destructive",
        )}
      >
        <HugeiconsIcon icon={icon} size={16} strokeWidth={1.75} />
      </button>
    </Hint>
  );
}

function Row({
  message,
  folder,
  outgoing,
  picking,
  picked,
  opening = false,
  onOpen,
  onPick,
  onAction,
}: {
  message: Summary;
  folder: Folder;
  outgoing: boolean;
  picking: boolean;
  picked: boolean;
  opening?: boolean;
  onOpen: () => void;
  onPick: (event: MouseEvent) => void;
  onAction: (action: RowAction) => void;
}) {
  const subject = message.subject || "(no subject)";
  const name = outgoing ? `To ${message.to.map(who).join(", ") || "—"}` : who(message.from);
  return (
    <li className="group/item relative">
      <button
        type="button"
        data-row
        data-uid={message.uid}
        onClick={(event) => (picking ? onPick(event) : onOpen())}
        aria-pressed={picking ? picked : undefined}
        aria-busy={opening || undefined}
        className={cn(
          "relative flex w-full items-start gap-4 rounded-xl py-3 text-left outline-none transition-colors hover:bg-tint focus-visible:bg-tint focus-visible:ring-2 focus-visible:ring-ring/35 active:bg-tint-strong sm:items-center",
          picking ? "pr-4 pl-13 select-none" : "pr-14 pl-4",
          "py-2.5",
          picked && "bg-tint-strong hover:bg-tint-strong focus-visible:bg-tint-strong",
          opening && "bg-tint",
        )}
      >
        {!message.seen && (
          <>
            <span aria-hidden className="absolute top-1/2 left-1 size-1.5 -translate-y-1/2 rounded-full bg-live" />
            <span className="sr-only">Unread, </span>
          </>
        )}
        {!picking && <Avatar address={outgoing ? message.to[0] : message.from} strong={!message.seen} />}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-5">
          <span className="flex min-w-0 items-baseline justify-between gap-3 sm:w-44 sm:shrink-0">
            <span className={cn("truncate text-[0.9375rem]", message.seen ? "text-muted-foreground" : "font-semibold text-foreground")}>{name}</span>
            <span className={cn("shrink-0 text-[0.8125rem] tabular-nums sm:hidden", message.seen ? "text-faint" : "font-medium text-live-ink")} suppressHydrationWarning>
              {shortDate(message.date)}
            </span>
          </span>
          <span className={cn("min-w-0 flex-1 truncate text-[0.9375rem]", opening && "shimmer-text **:text-transparent!")}>
            <span className={message.seen ? "text-foreground/80" : "font-medium text-foreground"}>{subject}</span>
            {message.preview && <span className="text-faint"> — {message.preview}</span>}
          </span>
        </span>
        <span
          className={cn(
            "hidden shrink-0 items-center justify-end gap-1.5 text-[0.8125rem] tabular-nums transition-opacity sm:flex sm:min-w-20",
            message.seen ? "text-faint" : "font-medium text-live-ink",
            !picking && !opening && "sm:group-focus-within/item:opacity-0 sm:group-hover/item:opacity-0",
          )}
          suppressHydrationWarning
        >
          {opening ? (
            <Spinner size={15} className="mr-1 text-muted-foreground" />
          ) : (
            <>
              {message.answered && <HugeiconsIcon icon={ArrowTurnBackwardIcon} size={13} strokeWidth={2} aria-label="Replied" />}
              {message.hasAttachments && <HugeiconsIcon icon={Attachment01Icon} size={13} strokeWidth={2} aria-label="Has attachments" />}
              {shortDate(message.date)}
            </>
          )}
        </span>
      </button>
      {picking && (
        <button
          type="button"
          tabIndex={-1}
          onClick={onPick}
          aria-label={picked ? "Deselect" : "Select"}
          className="absolute top-3 left-3 flex size-8 items-center justify-center rounded-full outline-none sm:top-1/2 sm:-translate-y-1/2"
        >
          <Checkbox
            checked={picked}
            tabIndex={-1}
            aria-hidden
            className="pointer-events-none size-4.5 rounded-[5px] border-[1.5px] border-foreground/30 [&_[data-slot=checkbox-indicator]>svg]:size-3"
          />
        </button>
      )}
      {!picking && !opening && (
        <div className="absolute top-2 right-3 flex items-center sm:top-1/2 sm:-translate-y-1/2">
          <div className="hidden items-center opacity-0 transition-opacity group-focus-within/item:opacity-100 group-hover/item:opacity-100 has-data-popup-open:opacity-100 sm:flex">
            {folder.role !== "archive" && <QuickAction icon={Archive02Icon} label="Archive" onClick={() => onAction("archive")} />}
            <QuickAction
              icon={message.seen ? Mail01Icon : MailOpen01Icon}
              label={message.seen ? "Mark as unread" : "Mark as read"}
              onClick={() => onAction(message.seen ? "unread" : "read")}
            />
            <QuickAction icon={Delete02Icon} label={folder.role === "trash" ? "Delete forever" : "Delete"} onClick={() => onAction("trash")} tone="destructive" />
          </div>
          <RowMenu message={message} folder={folder} onAction={onAction} />
        </div>
      )}
    </li>
  );
}

function Tool({ icon, label, hint, onClick, disabled, tone }: { icon: IconSvgElement; label: string; hint?: string; onClick?: () => void; disabled?: boolean; tone?: "destructive" }) {
  return (
    <Hint label={label} keys={hint ? [hint] : undefined} side="bottom">
      <Button
        variant="ghost"
        size="icon"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        className={cn("size-9 rounded-full text-muted-foreground hover:bg-tint hover:text-foreground active:bg-tint-strong", tone === "destructive" && "hover:bg-destructive/10 hover:text-destructive active:bg-destructive/15")}
      >
        <HugeiconsIcon icon={icon} size={17} strokeWidth={1.75} />
      </Button>
    </Hint>
  );
}

function Reader({
  folder,
  summary,
  outgoing,
  message,
  loading,
  position,
  total,
  onMove,
  onClose,
  onReply,
  onForward,
  onUnread,
  onArchive,
  onSpam,
  onDelete,
  me,
  children,
}: {
  folder: Folder;
  summary: Summary;
  outgoing: boolean;
  message: Message | null;
  loading: boolean;
  position: number;
  total: number;
  onMove: (step: number) => void;
  onClose: () => void;
  onReply: () => void;
  onForward: () => void;
  onUnread: () => void;
  onArchive: () => void;
  onSpam: () => void;
  onDelete: () => void;
  me: string;
  children?: ReactNode;
}) {
  const { resolvedTheme } = useTheme();
  const [imagesFor, setImagesFor] = useState<number | null>(null);
  const [fit, setFit] = useState<{ src: string; height: number } | null>(null);
  const watch = useRef<ResizeObserver | null>(null);
  const panel = useRef<HTMLElement>(null);
  const replying = Boolean(children);
  const wasReplying = useRef(replying);
  useEffect(() => () => watch.current?.disconnect(), []);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (wasReplying.current && !replying && !panel.current?.contains(document.activeElement)) panel.current?.focus({ preventScroll: true });
    wasReplying.current = replying;
  }, [replying]);
  const images = message !== null && imagesFor === message.uid;
  const dark = resolvedTheme === "dark";
  const body =
    message &&
    `/api/mail/body?${new URLSearchParams({ folder: folder.path, uid: String(message.uid), images: images ? "1" : "0", dark: dark && (!message.html || message.darkable) ? "1" : "0" })}`;
  const head = message ?? summary;
  const person = outgoing ? (head.to[0] ?? { name: "", address: "" }) : head.from;
  const mine = (a: Address) => a.address.toLowerCase() === me.toLowerCase();
  const recipients = message !== null && (message.cc.length > 0 || message.to.some((a) => !mine(a)));

  return (
    <article
      ref={panel}
      tabIndex={-1}
      data-reader
      aria-label={head.subject || "(no subject)"}
      className="flex min-w-0 flex-col outline-none animate-in fade-in-0 slide-in-from-bottom-1 duration-200 motion-reduce:animate-none"
    >
      <div className="sticky top-19 z-10 flex items-center justify-between gap-3 rounded-2xl bg-(--soft-solid) px-1 py-1 sm:top-21">
        <div className="flex min-w-0 items-center gap-0.5">
          <Hint label="Back to list" keys={["Esc"]} side="bottom">
            <button
              type="button"
              onClick={onClose}
              className="mr-1 inline-flex h-9 items-center gap-1.5 rounded-full pr-3.5 pl-2.5 text-[0.875rem] text-muted-foreground outline-none transition-colors hover:bg-tint hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35"
            >
              <HugeiconsIcon icon={ArrowLeft01Icon} size={17} strokeWidth={1.75} />
              <span className="max-sm:hidden">{folder.name}</span>
            </button>
          </Hint>
          <span aria-hidden className="mx-1 h-5 w-px bg-border" />
          <Tool icon={ArrowTurnBackwardIcon} label="Reply" hint="R" onClick={onReply} disabled={!message} />
          <Tool icon={ArrowTurnForwardIcon} label="Forward" hint="F" onClick={onForward} disabled={!message} />
          <span className="contents max-sm:hidden">
            <Tool icon={Mail01Icon} label="Mark as unread" hint="U" onClick={onUnread} disabled={!message} />
          </span>
          {folder.role !== "archive" && <Tool icon={Archive02Icon} label="Archive" hint="E" onClick={onArchive} disabled={!message} />}
          <span className="contents max-sm:hidden">
            {folder.role === "junk" ? (
              <Tool icon={InboxIcon} label="Not spam" hint="!" onClick={onSpam} disabled={!message} />
            ) : (
              folder.role !== "sent" && folder.role !== "drafts" && <Tool icon={SpamIcon} label="Report spam" hint="!" onClick={onSpam} disabled={!message} />
            )}
          </span>
          <Tool icon={Delete02Icon} label={folder.role === "trash" ? "Delete forever" : "Delete"} hint="#" onClick={onDelete} disabled={!message} tone="destructive" />
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <span className="mr-2 text-[0.8125rem] whitespace-nowrap text-faint tabular-nums max-sm:hidden">
            {position + 1} of {total}
          </span>
          <Tool icon={ArrowUp01Icon} label="Newer" hint="K" onClick={() => onMove(-1)} disabled={position <= 0} />
          <Tool icon={ArrowDown01Icon} label="Older" hint="J" onClick={() => onMove(1)} disabled={position >= total - 1} />
        </div>
      </div>
      <div className="flex min-w-0 shrink-0 flex-col gap-2.5 px-4 pt-6 pb-6 sm:px-6">
        <h2 className="text-[1.75rem] leading-tight font-medium tracking-[-0.02em] text-pretty wrap-break-word">{head.subject || "(no subject)"}</h2>
        <div className="flex min-w-0 items-center gap-3.5 pt-2">
          <Avatar address={outgoing ? head.to[0] : head.from} size="lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4">
              <p className="group/sender min-w-0 truncate text-[0.9375rem] text-foreground" title={person.address}>
                <span className="font-medium">
                  {outgoing ? `To ${head.to.map(who).join(", ") || "—"}` : who(head.from)}
                </span>
                {!outgoing && head.from.name && (
                  <span className="text-muted-foreground opacity-0 transition-opacity duration-150 group-hover/sender:opacity-100"> {head.from.address}</span>
                )}
              </p>
              <span className="shrink-0 text-[0.8125rem] text-faint tabular-nums" suppressHydrationWarning>
                {longDate(head.date)}
              </span>
            </div>
            {recipients && message && (
              <p className="truncate text-[0.8125rem] text-muted-foreground">
                To {message.to.map((a) => (mine(a) ? "you" : who(a))).join(", ") || "—"}
                {message.cc.length > 0 && <> · Cc {message.cc.map(who).join(", ")}</>}
              </p>
            )}
          </div>
        </div>
        {message && (message.attachments.length > 0 || (message.remoteImages && !images)) && (
          <div className="flex flex-wrap items-center gap-2 pt-2">
            {message.remoteImages && !images && (
              <button
                type="button"
                onClick={() => setImagesFor(message.uid)}
                className="inline-flex h-8 items-center gap-2 rounded-full bg-tint px-3 text-[0.8125rem] text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/35"
              >
                <HugeiconsIcon icon={Image01Icon} size={14} strokeWidth={1.75} />
                Images blocked · Load
              </button>
            )}
            {message.attachments.map((file) => (
              <a
                key={file.index}
                href={`/api/mail/attachment?${new URLSearchParams({ folder: folder.path, uid: String(message.uid), index: String(file.index) })}`}
                download={file.filename}
                className="inline-flex h-8 max-w-64 items-center gap-2 rounded-full bg-tint px-3 text-[0.8125rem] outline-none transition-colors hover:bg-tint-strong focus-visible:ring-3 focus-visible:ring-ring/35"
              >
                <HugeiconsIcon icon={Download01Icon} size={14} strokeWidth={1.75} className="shrink-0 text-faint" />
                <span className="truncate">{file.filename}</span>
                <span className="shrink-0 text-faint tabular-nums">{size(file.size)}</span>
              </a>
            ))}
          </div>
        )}
      </div>

      {(!message || fit?.src !== body) && (
        !message && !loading ? (
          <div className="flex h-24 items-center justify-center text-sm text-faint">Could not open this message.</div>
        ) : (
          <div role="status" className="flex flex-col gap-3 px-4 pt-3 pb-2 sm:px-6 animate-in fade-in-0 duration-300 delay-150 fill-mode-both motion-reduce:animate-none">
            <span className="shimmer-text w-fit text-[0.9375rem] leading-6">Opening email…</span>
            {["w-[84%]", "w-[52%]"].map((width, i) => (
              <Skeleton key={width} aria-hidden className={cn("skeleton-write h-3 dark:bg-foreground/9!", width)} style={{ animationDelay: `${i * 0.35}s` }} />
            ))}
          </div>
        )
      )}
      {message && (
        <iframe
          key={body}
          src={body!}
          title={message.subject || "Message"}
          sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          referrerPolicy="no-referrer"
          onLoad={(event) => {
            const doc = event.currentTarget.contentDocument;
            const src = body!;
            watch.current?.disconnect();
            if (!doc?.body) return;
            const measure = () => setFit({ src, height: Math.ceil(doc.body.getBoundingClientRect().height) });
            measure();
            watch.current = new ResizeObserver(measure);
            watch.current.observe(doc.body);
          }}
          style={{ height: fit?.src === body ? Math.max(fit.height, 48) : 0 }}
          className={cn(
            "block shrink-0 transition-opacity duration-200 motion-reduce:transition-none",
            fit?.src !== body && "opacity-0",
            message.html && !message.darkable ? "mx-2 mb-4 w-[calc(100%-1rem)] rounded-2xl bg-white ring-1 ring-foreground/6 sm:mx-4 sm:w-[calc(100%-2rem)]" : "mx-2 w-[calc(100%-1rem)] bg-transparent sm:mx-4 sm:w-[calc(100%-2rem)]",
          )}
        />
      )}
      {children && <div className="px-2 pt-4 sm:px-4">{children}</div>}
      {message && !children && (
        <div className="flex flex-wrap gap-2 px-4 pt-6 pb-6 sm:px-6 sm:pb-8">
          <Button variant="outline" onClick={onReply} className="h-10 gap-2 rounded-full px-4 text-[0.875rem]">
            <HugeiconsIcon icon={ArrowTurnBackwardIcon} size={16} strokeWidth={1.75} />
            Reply
          </Button>
          <Button variant="outline" onClick={onForward} className="h-10 gap-2 rounded-full px-4 text-[0.875rem]">
            <HugeiconsIcon icon={ArrowTurnForwardIcon} size={16} strokeWidth={1.75} />
            Forward
          </Button>
        </div>
      )}
    </article>
  );
}

const AUTOSAVE_MS = 2000;

function snapshot(draft: Draft) {
  return JSON.stringify([draft.to, draft.cc, draft.subject, draft.text, draft.html]);
}

function Composer({
  draft,
  from,
  contacts,
  inline = false,
  onClose,
  onChange,
}: {
  draft: Draft;
  from: string;
  contacts: string[];
  inline?: boolean;
  onClose: () => void;
  onChange: () => void;
}) {
  const [value, setValue] = useState<Draft>(draft);
  const [leaving, setLeaving] = useState(false);
  const [showCc, setShowCc] = useState(Boolean(draft.cc));
  const [error, setError] = useState<string | null>(null);
  const [pending, startSend] = useTransition();
  const [status, setStatus] = useState<"idle" | "saving" | "saved">(draft.saved ? "saved" : "idle");
  const [lastSaved, setLastSaved] = useState(() => snapshot(draft));
  const body = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  const latest = useRef(value);
  const saved = useRef(draft.saved);
  const savedText = useRef(lastSaved);
  const chain = useRef<Promise<boolean>>(Promise.resolve(true));
  const done = useRef(false);
  const dirty = snapshot(value) !== lastSaved;

  useEffect(() => {
    latest.current = value;
  }, [value]);


  const set = (patch: Partial<Draft>) => {
    setValue((v) => ({ ...v, ...patch }));
    setError(null);
  };

  const save = () => {
    chain.current = chain.current.then(async () => {
      const current = latest.current;
      const text = snapshot(current);
      if (text === savedText.current) return true;
      setStatus("saving");
      const result = await runAction(() => saveDraft({ ...current, saved: saved.current }));
      if (!result.ok || "error" in result.value) {
        setStatus(saved.current ? "saved" : "idle");
        if (result.ok && "error" in result.value) setError(result.value.error);
        return false;
      }
      saved.current = result.value.saved;
      savedText.current = text;
      setLastSaved(text);
      setStatus("saved");
      return true;
    });
    return chain.current;
  };

  useEffect(() => {
    if (!dirty || pending) return;
    const timer = setTimeout(save, AUTOSAVE_MS);
    return () => clearTimeout(timer);
  });

  const leave = () => {
    if (pending) return;
    done.current = true;
    const hadDraft = Boolean(saved.current);
    onClose();
    if (!dirty) return;
    save().then((ok) => {
      if (ok) notify("Draft saved");
      if (ok || hadDraft) onChange();
    });
  };

  const discard = async () => {
    done.current = true;
    setLeaving(false);
    onClose();
    await chain.current;
    if (saved.current) {
      const place = saved.current;
      saved.current = null;
      const result = await runAction(() => deleteDraft(place));
      if (result.ok) {
        notify("Draft discarded");
        onChange();
      }
    }
  };

  const send = () => {
    if (pending) return;
    startSend(async () => {
      await chain.current;
      const result = await runAction(() => sendMail({ ...latest.current, saved: saved.current }));
      if (!result.ok) return;
      if (result.value) {
        setError(result.value.error);
        return;
      }
      saved.current = null;
      done.current = true;
      notify("Sent");
      onClose();
    });
  };

  const away = useRef(() => {});
  useEffect(() => {
    away.current = () => {
      if (done.current || snapshot(latest.current) === savedText.current) return;
      const hadDraft = Boolean(saved.current);
      save().then((ok) => {
        if (ok) notify("Draft saved");
        if (ok || hadDraft) onChange();
      });
    };
  });
  useEffect(() => () => away.current(), []);
  useEffect(() => {
    if (!inline) return;
    spot.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    if (draft.to) body.current?.focus({ preventScroll: true });
  }, [inline, draft.to]);

  const field = "w-full min-w-0 bg-transparent py-3 text-[0.9375rem] outline-none placeholder:text-faint";

  const fields = (
    <>
        <form
          id="compose"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              send();
            }
            if (event.key === "s" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              save();
            }
          }}
          className={cn("flex flex-col pt-3", "px-6")}
        >
          <div className="flex shrink-0 items-center gap-3 border-b border-border/60">
            <label htmlFor="compose-to" className="w-14 shrink-0 text-sm text-faint">
              To
            </label>
            <input id="compose-to" list="mail-contacts" autoComplete="email" autoFocus={!value.to} value={value.to} onChange={(e) => set({ to: e.target.value })} placeholder="name@example.com" className={field} />
            {!showCc && (
              <button type="button" onClick={() => setShowCc(true)} className="shrink-0 text-sm text-faint outline-none hover:text-foreground focus-visible:text-foreground">
                Cc
              </button>
            )}
          </div>
          {showCc && (
            <div className="flex shrink-0 items-center gap-3 border-b border-border/60">
              <label htmlFor="compose-cc" className="w-14 shrink-0 text-sm text-faint">
                Cc
              </label>
              <input id="compose-cc" list="mail-contacts" autoComplete="email" autoFocus={!value.cc} value={value.cc} onChange={(e) => set({ cc: e.target.value })} className={field} />
              <Hint label="Remove Cc">
                <button
                  type="button"
                  onClick={() => {
                    set({ cc: "" });
                    setShowCc(false);
                  }}
                  aria-label="Remove Cc"
                  className="flex size-7 shrink-0 items-center justify-center rounded-full text-faint outline-none transition-colors hover:bg-tint hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/35"
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={14} strokeWidth={2} />
                </button>
              </Hint>
            </div>
          )}
          <div className="flex items-center gap-3 border-b border-border/60">
            <label htmlFor="compose-subject" className="w-14 shrink-0 text-sm text-faint">
              Subject
            </label>
            <input id="compose-subject" autoComplete="off" value={value.subject} onChange={(e) => set({ subject: e.target.value })} className={cn(field, "font-medium")} />
          </div>
          <datalist id="mail-contacts">
            {contacts.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <RichText
            editor={body}
            html={draft.html || linesToHtml(draft.text)}
            startAtTop={Boolean(draft.inReplyTo || draft.text.startsWith("\n\n"))}
            onChange={(html, text) => set({ html, text })}
            areaClassName={inline ? "min-h-56" : "max-h-[50svh] min-h-72 overflow-y-auto sm:min-h-80"}
          />
        </form>
        <div className="flex items-center justify-between gap-4 px-6 pt-2 pb-4">
          <p className="min-w-0 truncate text-sm" aria-live="polite">
            {error ? (
              <span className="text-alert-ink">{error}</span>
            ) : (
              <span className="text-muted-foreground">
                From {from}
                {status !== "idle" && <span className="text-faint"> · {status === "saving" ? "Saving…" : dirty ? "Edited" : "Draft saved"}</span>}
              </span>
            )}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="ghost" className="h-9 rounded-full hover:bg-tint aria-expanded:bg-tint" onClick={() => (dirty || saved.current ? setLeaving(true) : leave())} disabled={pending}>
              Discard
            </Button>
            <Hint label="Send" keys={["⌘", "Enter"]}>
              <Button type="submit" form="compose" className="h-9 gap-2 rounded-full pr-4 pl-4.5" disabled={pending || !value.to.trim()}>
                Send
                {pending ? <Spinner size={15} /> : <HugeiconsIcon icon={SentIcon} size={15} strokeWidth={2} />}
              </Button>
            </Hint>
          </div>
        </div>
        <ConfirmDelete
          open={leaving}
          onOpenChange={setLeaving}
          title="Discard this draft?"
          description="What you wrote will be deleted, including the saved draft."
          action="Discard"
          onConfirm={discard}
        />
    </>
  );

  if (inline)
    return (
      <div
        ref={spot}
        data-composer-inline
        onKeyDown={(event) => {
          if (event.key !== "Escape" || leaving) return;
          event.preventDefault();
          event.stopPropagation();
          leave();
        }}
        className="surface-field scroll-mb-4 overflow-hidden animate-in fade-in-0 slide-in-from-bottom-2 duration-200 motion-reduce:animate-none"
      >
        <p className="px-6 pt-5 text-[0.8125rem] font-medium text-muted-foreground">{value.inReplyTo ? "Reply" : "Forward"}</p>
        {fields}
      </div>
    );

  return (
    <>
    <div aria-hidden onClick={leave} className="fixed inset-0 z-40 bg-black/25 animate-in fade-in-0 duration-150 supports-backdrop-filter:backdrop-blur-xs dark:bg-black/60" />
    <Dialog
      open
      modal={false}
      disablePointerDismissal
      onOpenChange={(open, details) => {
        if (open) return;
        if (details.reason === "escape-key" && !panel.current?.contains(document.activeElement)) return;
        leave();
      }}
    >
      <DialogContent
        ref={panel}
        data-composer
        overlay={false}
        showCloseButton={false}
        initialFocus={() => (value.to ? body.current : null)}
        className="gap-0 overflow-hidden rounded-3xl surface-float p-0 sm:max-w-2xl"
      >
        <DialogTitle className="sr-only">{value.inReplyTo ? "Reply" : "New email"}</DialogTitle>
        <DialogDescription className="sr-only">Write an email from {from}.</DialogDescription>
        {fields}
      </DialogContent>
    </Dialog>
    </>
  );
}

function useLater(active: boolean, ms: number) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setLate(true), ms);
    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [active, ms]);
  return active && late;
}

export function MailBrowser({ folders, listing, address }: { folders: Folder[]; listing: Listing; address: string }) {
  const router = useRouter();
  const [selected, setSelected] = useState<number | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [loading, setLoading] = useState(false);
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [read, setRead] = useState<Map<number, boolean>>(new Map());
  const [draft, setDraft] = useState<{ key: number; value: Draft; inline: boolean } | null>(null);
  const [query, setQuery] = useState(listing.query);
  const [show, setShow] = useState<Show>("all");
  const [filter, setFilter] = useState(ALL);
  const [doomed, setDoomed] = useState<number[] | null>(null);
  const [emptying, setEmptying] = useState(false);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const opening = useRef(0);

  const { folder } = listing;
  const outgoing = folder.role === "sent" || folder.role === "drafts";
  const all = listing.messages
    .filter((m) => !hidden.has(m.uid))
    .map((m) => (read.has(m.uid) ? { ...m, seen: read.get(m.uid)! } : m));
  const unread = all.filter((m) => !m.seen).length;
  const messages = all.filter(
    (m) => m.uid === selected || ((show === "all" || !m.seen) && matchesFilter(m, filter, outgoing)),
  );
  const position = selected === null ? -1 : messages.findIndex((m) => m.uid === selected);
  const reading = selected !== null && position >= 0;
  const current = reading ? messages[position] : undefined;
  const groups: Array<{ label: string; items: Summary[] }> = [];
  for (const m of messages) {
    const label = dayGroup(m.date);
    const last = groups.at(-1);
    if (last?.label === label) last.items.push(m);
    else groups.push({ label, items: [m] });
  }
  const [loadingMore, startMore] = useTransition();
  const [navigating, startNav] = useTransition();
  const [target, setTarget] = useState<string | null>(null);
  const slow = useLater(navigating, 150);
  const go = (href: string, path: string | null = null, replace = false) => {
    setTarget(path);
    opening.current++;
    setDraft((d) => (d?.inline ? null : d));
    setSelected(null);
    setMessage(null);
    startNav(() => (replace ? router.replace(href, { scroll: false }) : router.push(href)));
  };
  const typing = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(typing.current ?? undefined), []);
  const search = (value: string, wait: number) => {
    clearTimeout(typing.current ?? undefined);
    typing.current = setTimeout(() => {
      const next = value.trim();
      if (next !== listing.query) go(folderHref(folder.path, next), null, true);
    }, wait);
  };
  const contacts = [
    ...new Set(
      listing.messages
        .flatMap((m) => [m.from, ...m.to])
        .filter((a) => a.address && a.address.toLowerCase() !== address.toLowerCase())
        .map(full),
    ),
  ];

  const listScroll = useRef(0);
  const write = (value: Draft, inline = false) => setDraft((d) => ({ key: (d?.key ?? 0) + 1, value, inline }));

  const open = async (uid: number) => {
    if (folder.role === "drafts") {
      const result = await runAction(() => openDraft(folder.path, uid));
      if (result.ok) write(result.value);
      return;
    }
    setDraft((d) => (d?.inline ? null : d));
    if (selected === null) listScroll.current = window.scrollY;
    window.scrollTo({ top: 0 });
    setSelected(uid);
    setMessage(null);
    setLoading(true);
    setRead((r) => new Map(r).set(uid, true));
    const ticket = ++opening.current;
    const result = await runAction(() => openMessage(folder.path, uid));
    if (ticket !== opening.current) return;
    setLoading(false);
    if (result.ok) setMessage(result.value);
  };

  const close = () => {
    const uid = selected;
    opening.current++;
    setDraft((d) => (d?.inline ? null : d));
    setSelected(null);
    setMessage(null);
    requestAnimationFrame(() => {
      window.scrollTo({ top: listScroll.current });
      const row = document.querySelector<HTMLElement>(`[data-row][data-uid="${uid}"]`);
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "nearest" });
    });
  };


  const step = (by: number) => {
    const next = messages[position + by];
    if (next) open(next.uid);
  };

  const move = async (uids: number[], role: "archive" | "junk" | "inbox" | "trash") => {
    if (uids.length === 0) return;
    if (selected !== null && uids.includes(selected)) {
      const rest = messages.filter((m) => !uids.includes(m.uid));
      const next = messages.slice(position + 1).find((m) => !uids.includes(m.uid)) ?? rest.at(-1);
      if (next) open(next.uid);
      else close();
    }
    setHidden((h) => new Set([...h, ...uids]));
    setPicked(new Set());
    const many = uids.length > 1 ? ` ${uids.length} emails` : "";
    const result = await runAction(() => moveMessage(folder.path, uids, role));
    const moved = result.ok ? result.value : null;
    const undo = moved
      ? {
          label: "Undo",
          run: async () => {
            const back = await runAction(() => undoMove(moved.to, moved.uids, moved.from));
            if (back.ok) {
              notify(uids.length > 1 ? `Moved ${uids.length} emails back` : "Moved back");
              router.refresh();
            }
          },
        }
      : undefined;
    if (result.ok)
      notify(
        role === "archive"
          ? `Archived${many}`
          : role === "junk"
            ? `Reported${many} as spam`
            : role === "inbox"
              ? `Moved${many} to Inbox`
              : folder.role === "trash"
                ? `Deleted${many} forever`
                : `Moved${many} to Trash`,
        undo,
      );
    else
      setHidden((h) => {
        const copy = new Set(h);
        for (const uid of uids) copy.delete(uid);
        return copy;
      });
  };

  const emptiable = folder.role === "trash" || folder.role === "junk";
  const empty = async () => {
    setEmptying(false);
    const uids = all.map((m) => m.uid);
    if (selected !== null) close();
    setHidden((h) => new Set([...h, ...uids]));
    const result = await runAction(() => emptyFolder(folder.path));
    if (result.ok) {
      notify(`${folder.role === "trash" ? "Trash" : "Spam"} emptied`);
      router.refresh();
    } else
      setHidden((h) => {
        const copy = new Set(h);
        for (const uid of uids) copy.delete(uid);
        return copy;
      });
  };

  const spamRole: "junk" | "inbox" | null = folder.role === "junk" ? "inbox" : outgoing ? null : "junk";

  const remove = (role: "archive" | "junk" | "inbox" | "trash") => {
    if (selected === null) return;
    if (role === "trash") setDoomed([selected]);
    else move([selected], role);
  };

  const mark = async (uids: number[], seen: boolean) => {
    if (uids.length === 0) return;
    setRead((r) => {
      const copy = new Map(r);
      for (const uid of uids) copy.set(uid, seen);
      return copy;
    });
    const result = await runAction(() => markSeen(folder.path, uids, seen));
    if (!result.ok)
      setRead((r) => {
        const copy = new Map(r);
        for (const uid of uids) copy.delete(uid);
        return copy;
      });
  };

  const unreadAgain = () => {
    if (selected === null) return;
    const uid = selected;
    close();
    mark([uid], false);
  };

  const draftFrom = async (uid: number, kind: "reply" | "forward") => {
    const result = await runAction(() => openMessage(folder.path, uid));
    if (!result.ok || !result.value) return;
    setRead((r) => new Map(r).set(uid, true));
    write(kind === "reply" ? replyDraft(result.value, folder.path) : forwardDraft(result.value));
  };

  const act = (uid: number, action: RowAction) => {
    if (action === "open") open(uid);
    else if (action === "reply" || action === "forward") draftFrom(uid, action);
    else if (action === "read" || action === "unread") mark([uid], action === "read");
    else if (action === "archive") move([uid], "archive");
    else if (action === "spam") move([uid], "junk");
    else if (action === "inbox") move([uid], "inbox");
    else setDoomed([uid]);
  };

  const stopPicking = () => {
    setPicking(false);
    setPicked(new Set());
  };

  const anchor = useRef<number | null>(null);

  const pick = (uid: number, range = false) => {
    setPicking(true);
    const from = anchor.current === null ? -1 : messages.findIndex((m) => m.uid === anchor.current);
    const to = messages.findIndex((m) => m.uid === uid);
    if (range && from >= 0 && to >= 0) {
      const span = messages.slice(Math.min(from, to), Math.max(from, to) + 1).map((m) => m.uid);
      setPicked((p) => new Set([...p, ...span]));
    } else {
      setPicked((p) => {
        const copy = new Set(p);
        if (copy.has(uid)) copy.delete(uid);
        else copy.add(uid);
        return copy;
      });
    }
    anchor.current = uid;
  };

  const chosen = messages.filter((m) => picked.has(m.uid)).map((m) => m.uid);
  const allChosen = messages.length > 0 && chosen.length === messages.length;
  const anyUnread = messages.some((m) => picked.has(m.uid) && !m.seen);

  const reply = () => message && write(replyDraft(message, folder.path), true);
  const forward = () => message && write(forwardDraft(message), true);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable=true], [data-composer], [role=alertdialog]")) return;
      if (event.metaKey || event.ctrlKey || event.altKey || draft || doomed) return;
      if (document.querySelector("[role=dialog]:not([data-chat]):not([data-reader]), [role=menu], [role=listbox]")) return;
      if (selected === null) {
        if (event.key === "Escape" && picking) {
          stopPicking();
          return;
        }
        const rows = [...document.querySelectorAll<HTMLButtonElement>("[data-row]")];
        const current = (document.activeElement as HTMLElement | null)?.closest<HTMLButtonElement>("[data-row]") ?? null;
        const at = current ? rows.indexOf(current) : -1;
        const uid = current ? Number(current.dataset.uid) : null;
        const focusRow = (index: number) => {
          const row = rows[Math.max(0, Math.min(rows.length - 1, index))];
          row?.focus();
          row?.scrollIntoView({ block: "nearest" });
        };
        if (event.key === "c") write({ ...EMPTY_DRAFT });
        else if (event.key === "j" || event.key === "ArrowDown") focusRow(at + 1);
        else if (event.key === "k" || event.key === "ArrowUp") focusRow(at < 0 ? 0 : at - 1);
        else if (uid === null) return;
        else if (event.key === "o") open(uid);
        else if (event.key === "x") pick(uid, event.shiftKey);
        else if (event.key === "r" || event.key === "f") draftFrom(uid, event.key === "r" ? "reply" : "forward");
        else if (event.key === "u") act(uid, all.find((m) => m.uid === uid)?.seen ? "unread" : "read");
        else if (event.key === "e" && folder.role !== "archive") {
          focusRow(at + 1);
          act(uid, "archive");
        } else if (event.key === "!" && spamRole) act(uid, spamRole === "junk" ? "spam" : "inbox");
        else if (event.key === "#" || event.key === "Delete" || event.key === "Backspace") act(uid, "trash");
        else return;
        event.preventDefault();
        return;
      }
      if (event.key === "Escape") close();
      else if (event.key === "ArrowDown" || event.key === "j") step(1);
      else if (event.key === "ArrowUp" || event.key === "k") step(-1);
      else if (event.key === "r") reply();
      else if (event.key === "f") forward();
      else if (event.key === "u") unreadAgain();
      else if (event.key === "e" && folder.role !== "archive") remove("archive");
      else if (event.key === "!" && spamRole) remove(spamRole);
      else if (event.key === "#" || event.key === "Delete" || event.key === "Backspace") remove("trash");
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const summary = listing.query
    ? `${all.length}${listing.truncated ? "+" : ""} matching “${listing.query}” in ${folder.name}`
    : [
        folder.role === "inbox" ? null : folder.name,
        outgoing ? `${folder.total} ${folder.total === 1 ? "message" : "messages"}` : unread > 0 ? `${unread} unread` : "All read",
        address,
      ]
        .filter(Boolean)
        .join(" · ");


  const openFolder = (event: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    if (path !== folder.path || listing.query || selected !== null) go(folderHref(path), path);
  };

  return (
    <>
      <ListPage
        title="Mail"
        side="left"
        card
        asideOnlyWide
        bar={
          <nav aria-label="Folders" className="-mx-4 -my-1 overflow-x-auto px-4 py-1 scrollbar-none sm:-mx-6 sm:px-6 lg:hidden">
            <ul className="flex w-max gap-1.5">
              {folders.map((f) => {
                const current = f.path === (navigating && target ? target : folder.path);
                const fresh = f.role !== "sent" && f.role !== "drafts" && f.role !== "trash" && f.unread > 0;
                return (
                  <li key={f.path}>
                    <Link
                      href={folderHref(f.path)}
                      onClick={(event) => openFolder(event, f.path)}
                      aria-current={current ? "page" : undefined}
                      className={cn(
                        "flex h-9 items-center gap-2 rounded-full px-3.5 text-sm whitespace-nowrap outline-none transition-[background-color,color,scale] duration-200 focus-visible:ring-3 focus-visible:ring-ring/35 active:scale-[0.97]",
                        current ? "bg-foreground font-medium text-background" : "bg-tint text-muted-foreground hover:bg-tint-strong hover:text-foreground",
                      )}
                    >
                      <HugeiconsIcon icon={f.role ? ICONS[f.role] : Folder01Icon} size={15} strokeWidth={1.75} className="shrink-0" />
                      {f.name}
                      {(fresh || f.total > 0) && (
                        <span className={cn("text-[0.8125rem] tabular-nums", current ? "text-background/70" : fresh ? "font-medium text-live-ink" : "text-faint")}>
                          {fresh ? f.unread : f.total}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        }
        summary={summary}
        action={
          <>
            <Hint label="New email" keys={["C"]} side="bottom">
              <AddButton onClick={() => write({ ...EMPTY_DRAFT })}>New email</AddButton>
            </Hint>
          </>
        }
        aside={
          <>
            <Panel title="Folders" icon={FolderLibraryIcon}>
              <ul className="-mx-2 flex flex-col gap-1">
                {folders.map((f) => {
                  const current = f.path === (navigating && target ? target : folder.path);
                  const loadingHere = slow && target === f.path;
                  const fresh = f.role !== "sent" && f.role !== "drafts" && f.role !== "trash" && f.unread > 0;
                  return (
                    <li key={f.path}>
                      <Link
                        href={folderHref(f.path)}
                        onClick={(event) => openFolder(event, f.path)}
                        aria-current={current ? "page" : undefined}
                        className={cn(
                          "group/folder flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm outline-none transition-[background-color,color,opacity] duration-200 focus-visible:ring-3 focus-visible:ring-ring/35 active:opacity-70",
                          current ? "bg-tint-strong font-medium text-foreground" : "text-muted-foreground hover:bg-tint hover:text-foreground focus-visible:bg-tint",
                        )}
                      >
                        <HugeiconsIcon icon={f.role ? ICONS[f.role] : Folder01Icon} size={16} strokeWidth={1.75} className={cn("shrink-0 transition-colors", current ? "text-foreground" : "text-faint group-hover/folder:text-foreground")} />
                        <span className="min-w-0 flex-1 truncate">{f.name}</span>
                        {loadingHere ? (
                          <Spinner size={14} className="text-faint" />
                        ) : (
                          <span
                            aria-label={fresh ? `${f.unread} unread of ${f.total}` : `${f.total} ${f.total === 1 ? "email" : "emails"}`}
                            className={cn("text-[0.8125rem] tabular-nums", fresh ? "font-medium text-live-ink" : "text-faint")}
                          >
                            {fresh ? f.unread : f.total}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          </>
        }
        extra={
          <Panel title="Shortcuts" icon={KeyboardIcon}>
              <Keys items={[
                ["C", "New email"],
                ["/", "Search"],
                ["J K", "Move through the list"],
                ["X", "Select"],
                ["R", "Reply"],
                ["E", "Archive"],
                ["#", "Delete"],
                ["⌘ Enter", "Send"],
              ]} />
            </Panel>
        }
      >
      {reading && current ? (
        <Reader
          key={current.uid}
          folder={folder}
          summary={current}
          outgoing={outgoing}
          me={address}
          message={message?.uid === selected ? message : null}
          loading={loading}
          position={position}
          total={messages.length}
          onMove={step}
          onClose={close}
          onReply={reply}
          onForward={forward}
          onUnread={unreadAgain}
          onArchive={() => remove("archive")}
          onSpam={() => spamRole && remove(spamRole)}
          onDelete={() => remove("trash")}
        >
          {draft?.inline && (
            <Composer key={draft.key} inline draft={draft.value} from={address} contacts={contacts} onClose={() => setDraft(null)} onChange={() => router.refresh()} />
          )}
        </Reader>
      ) : (
      <div data-mail-app className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-col gap-4 px-4 pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <form
              role="search"
              className="min-w-0 flex-1"
              onSubmit={(event) => {
                event.preventDefault();
                search(query, 0);
              }}
            >
              <SearchField
                value={query}
                onChange={(next) => {
                  setQuery(next);
                  search(next, next.trim() ? 300 : 0);
                }}
                shortcut="/"
                busy={slow && target === null}
                placeholder={`Search ${folder.name.toLowerCase()}`}
              />
            </form>
            {!picking && (
              <div className="flex shrink-0 items-center justify-between gap-2">
                <ViewTabs
                  id="mail-view"
                  disabled={outgoing}
                  label="Show messages"
                  value={show}
                  onChange={setShow}
                  tabs={[
                    { value: "all", label: "All", extra: <span className="text-faint tabular-nums">{all.length}</span> },
                    { value: "unread", label: "Unread", extra: <span className={cn("tabular-nums", unread > 0 ? "text-live-ink" : "text-faint")}>{unread}</span> },
                  ]}
                />
                <FilterSelect
                  value={filter}
                  onChange={setFilter}
                  label="Filter"
                  icon={FilterHorizontalIcon}
                  display={(current) => (current === ALL ? "Filter" : (FILTERS.find((f) => f.value === current)?.label ?? "Filter"))}
                  options={FILTERS.filter((f) => !(outgoing && f.value === "unanswered"))}
                />
                <Tool icon={CheckListIcon} label="Select emails" hint="X" onClick={() => setPicking(true)} disabled={messages.length === 0} />
                {emptiable && folder.total > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEmptying(true)}
                    className="h-9 gap-1.5 rounded-full px-3 text-[0.8125rem] font-normal text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <HugeiconsIcon icon={Delete02Icon} size={15} strokeWidth={1.75} />
                    Empty
                  </Button>
                )}
              </div>
            )}
          </div>
          {picking && (
            <div className="flex h-8 items-center justify-between gap-3 animate-in fade-in duration-200 motion-reduce:animate-none">
              <label className="flex min-w-0 cursor-pointer items-center gap-3.5 select-none">
                <Checkbox
                  checked={allChosen}
                  indeterminate={chosen.length > 0 && !allChosen}
                  onCheckedChange={() => setPicked(allChosen ? new Set() : new Set(messages.map((m) => m.uid)))}
                  aria-label={allChosen ? "Select none" : "Select all"}
                  className="size-4.5 rounded-[5px] border-[1.5px] border-foreground/30 hover:border-foreground/60 [&_[data-slot=checkbox-indicator]>svg]:size-3"
                />
                <span className="truncate text-[0.9375rem] tabular-nums">
                  {chosen.length > 0 ? (
                    <>
                      {chosen.length} <span className="text-muted-foreground">of {messages.length} selected</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">Select all {messages.length}</span>
                  )}
                </span>
              </label>
              <div className="-mr-3 flex shrink-0 items-center gap-0.5">
                <Tool icon={anyUnread ? MailOpen01Icon : Mail01Icon} label={anyUnread ? "Mark as read" : "Mark as unread"} onClick={() => mark(chosen, anyUnread)} disabled={chosen.length === 0} />
                {folder.role !== "archive" && <Tool icon={Archive02Icon} label="Archive" onClick={() => move(chosen, "archive")} disabled={chosen.length === 0} />}
                {spamRole && (
                  <Tool
                    icon={spamRole === "inbox" ? InboxIcon : SpamIcon}
                    label={spamRole === "inbox" ? "Not spam" : "Report spam"}
                    onClick={() => move(chosen, spamRole)}
                    disabled={chosen.length === 0}
                  />
                )}
                <Tool icon={Delete02Icon} label={folder.role === "trash" ? "Delete forever" : "Delete"} onClick={() => setDoomed(chosen)} disabled={chosen.length === 0} tone="destructive" />
                <button
                  type="button"
                  onClick={stopPicking}
                  className="ml-1 h-8 rounded-full px-3 text-[0.8125rem] text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        <div aria-busy={navigating || undefined} className={cn("transition-opacity duration-200 animate-in fade-in-0 slide-in-from-bottom-1 motion-reduce:animate-none", slow && "pointer-events-none opacity-45")}>
        {messages.length === 0 ? (
          <Empty icon={folder.role ? ICONS[folder.role] : Folder01Icon} title={listing.query || filter !== ALL ? "No matches" : show === "unread" ? "All read" : "Nothing here"}>
            {listing.query
              ? `Nothing in ${folder.name} matches “${listing.query}”.`
              : filter !== ALL
                ? `No ${show === "unread" ? "unread " : ""}mail in ${folder.name} matches “${FILTERS.find((f) => f.value === filter)?.label}”.`
                : show === "unread"
                ? "No unread mail in this folder."
                : folder.role === "inbox"
                  ? "Your inbox is empty."
                  : `${folder.name} is empty.`}
          </Empty>
        ) : (
          <div className="flex flex-col">
            {groups.map((group, i) => (
              <Fragment key={`${group.label}-${i}`}>
                <h3 className="flex items-baseline gap-2 px-4 pt-5 pb-1.5 text-[0.8125rem] font-medium text-muted-foreground first:pt-1">
                  {group.label}
                  <span className="font-normal text-faint tabular-nums">{group.items.length}</span>
                </h3>
                <ul className="flex flex-col">
                  {group.items.map((m) => (
                    <Row
                      key={m.uid}
                      message={m}
                      folder={folder}
                      outgoing={outgoing}
                      picking={picking}
                      picked={picked.has(m.uid)}
                      onOpen={() => open(m.uid)}
                      onPick={(event) => pick(m.uid, event.shiftKey)}
                      onAction={(action) => act(m.uid, action)}
                    />
                  ))}
                </ul>
              </Fragment>
            ))}
            {listing.truncated && (
              <div className="flex justify-center pt-6">
                <Button
                  variant="ghost"
                  disabled={loadingMore}
                  onClick={() => startMore(() => router.push(folderHref(folder.path, listing.query, listing.limit + PAGE), { scroll: false }))}
                  className="h-9 gap-2 rounded-full bg-tint px-4 text-[0.8125rem] text-muted-foreground hover:bg-tint-strong hover:text-foreground"
                >
                  {loadingMore && <Spinner size={14} />}
                  Show older emails
                </Button>
              </div>
            )}
          </div>
        )}
        </div>
      </div>
      )}
      </ListPage>

      <ConfirmDelete
        open={doomed !== null}
        onOpenChange={(next) => !next && setDoomed(null)}
        title={
          folder.role === "trash"
            ? `Delete ${doomed && doomed.length > 1 ? `${doomed.length} emails` : "this email"} forever?`
            : `Move ${doomed && doomed.length > 1 ? `${doomed.length} emails` : "this email"} to Trash?`
        }
        description={
          folder.role === "trash"
            ? `${doomed && doomed.length > 1 ? "They" : "It"} will be gone for good, here and in every other mail app.`
            : `You can still find ${doomed && doomed.length > 1 ? "them" : "it"} in Trash until it is emptied.`
        }
        action={folder.role === "trash" ? "Delete forever" : "Move to Trash"}
        onConfirm={() => {
          const uids = doomed ?? [];
          setDoomed(null);
          move(uids, "trash");
        }}
      />

      <ConfirmDelete
        open={emptying}
        onOpenChange={setEmptying}
        title={`Empty ${folder.role === "trash" ? "Trash" : "Spam"}?`}
        description={`All ${folder.total} ${folder.total === 1 ? "email" : "emails"} in ${folder.name} will be deleted for good, here and in every other mail app.`}
        action="Delete forever"
        onConfirm={empty}
      />

      {draft && !draft.inline && <Composer key={draft.key} draft={draft.value} from={address} contacts={contacts} onClose={() => setDraft(null)} onChange={() => router.refresh()} />}
    </>
  );
}
