"use client";

import {
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  BookmarkAdd01Icon,
  ChromeIcon,
  Folder01Icon,
  Globe02Icon,
  Bookmark02Icon,
  PencilEdit02Icon,
  ArrowLeft01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";

import { addBookmark, deleteBookmark, updateBookmark } from "@/app/actions";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Empty, ListPage, Panel } from "@/components/item-row";
import { AddButton } from "@/components/page-header";
import { SearchField } from "@/components/task-filters";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { faviconSrc, useFaviconTone } from "@/components/site-favicon";
import { hostOf } from "@/lib/bookmark-parse";
import { cn } from "@/lib/utils";

export type BookmarkItem = {
  id: string;
  title: string;
  url: string;
  category: string | null;
  source: "manual" | "chrome";
};

type Draft = {
  id: string | null;
  title: string;
  url: string;
  category: string;
};

const UNSORTED = "Unsorted";
const PINNED = "everyday";

type Folder = {
  path: string;
  name: string;
  depth: number;
  own: BookmarkItem[];
  total: number;
  children: Folder[];
};

function buildTree(list: BookmarkItem[]) {
  const roots: Folder[] = [];
  const byPath = new Map<string, Folder>();
  function ensure(path: string): Folder {
    const found = byPath.get(path);
    if (found) return found;
    const parts = path.split(" / ");
    const folder: Folder = {
      path,
      name: parts[parts.length - 1],
      depth: parts.length - 1,
      own: [],
      total: 0,
      children: [],
    };
    byPath.set(path, folder);
    if (parts.length > 1)
      ensure(parts.slice(0, -1).join(" / ")).children.push(folder);
    else roots.push(folder);
    return folder;
  }
  for (const bookmark of list) {
    const folder = ensure(bookmark.category ?? UNSORTED);
    folder.own.push(bookmark);
    let path = folder.path;
    for (;;) {
      byPath.get(path)!.total += 1;
      const cut = path.lastIndexOf(" / ");
      if (cut < 0) break;
      path = path.slice(0, cut);
    }
  }
  return { roots, byPath };
}

function flatten(folder: Folder): Folder[] {
  return [folder, ...folder.children.flatMap(flatten)];
}

function ancestors(path: string) {
  const parts = path.split(" / ");
  return parts.map((_, index) => parts.slice(0, index + 1).join(" / "));
}

function syncedLabel(value: string | null) {
  if (!value) return null;
  return new Date(value).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function SiteIcon({ url, large = false }: { url: string; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  const { backed, onLoad } = useFaviconTone();
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {}
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center",
        large ? "size-8" : "size-5",
      )}
    >
      {failed || !host ? (
        <HugeiconsIcon
          icon={Globe02Icon}
          size={large ? 24 : 16}
          strokeWidth={1.75}
          className="text-faint"
        />
      ) : (
        <Image
          src={faviconSrc(host)}
          alt=""
          width={large ? 28 : 16}
          height={large ? 28 : 16}
          unoptimized
          loading="lazy"
          onLoad={onLoad}
          onError={() => setFailed(true)}
          className={cn(
            "rounded-[3px] object-contain",
            large ? "size-7 rounded-md" : "size-4",
            backed &&
              "dark:box-content dark:rounded-sm dark:bg-white/90 dark:p-0.5",
          )}
        />
      )}
    </span>
  );
}

function Tile({
  bookmark,
  onEdit,
}: {
  bookmark: BookmarkItem;
  onEdit: (bookmark: BookmarkItem) => void;
}) {
  return (
    <li className="group/tile relative min-w-0">
      <a
        href={bookmark.url}
        target="_blank"
        rel="noopener noreferrer"
        title={`${bookmark.title} · ${hostOf(bookmark.url)}`}
        className="flex h-24 min-w-0 flex-col items-center justify-center gap-2.5 rounded-2xl px-2 outline-none transition-colors duration-150 hover:bg-tint focus-visible:bg-tint"
      >
        <SiteIcon url={bookmark.url} large />
        <span className="w-full truncate text-center text-sm text-foreground">
          {bookmark.title}
        </span>
      </a>
      {bookmark.source === "manual" && (
        <button
          type="button"
          aria-label={`Edit ${bookmark.title}`}
          onClick={() => onEdit(bookmark)}
          className="absolute top-1 right-1 flex size-7 items-center justify-center rounded-full text-muted-foreground opacity-0 outline-none transition-[opacity,background-color] group-hover/tile:opacity-100 hover:bg-tint-strong hover:text-foreground focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/35"
        >
          <HugeiconsIcon icon={PencilEdit02Icon} size={13} strokeWidth={1.75} />
        </button>
      )}
    </li>
  );
}

function Row({
  bookmark,
  folder,
  onEdit,
}: {
  bookmark: BookmarkItem;
  folder?: string;
  onEdit: (bookmark: BookmarkItem) => void;
}) {
  const host = hostOf(bookmark.url);
  return (
    <li className="group/row relative min-w-0">
      <a
        href={bookmark.url}
        target="_blank"
        rel="noopener noreferrer"
        title={bookmark.url}
        className="flex h-11 min-w-0 items-center gap-3 rounded-xl px-3 outline-none transition-colors duration-150 hover:bg-tint focus-visible:bg-tint"
      >
        <SiteIcon url={bookmark.url} />
        <span className="flex min-w-0 flex-1 items-baseline gap-2.5 pr-8">
          <span className="truncate text-[0.9375rem] text-foreground">
            {bookmark.title}
          </span>
          <span className="hidden shrink truncate text-[0.8125rem] text-faint sm:inline">
            {host}
          </span>
        </span>
        {folder && (
          <span className="hidden max-w-48 shrink-0 truncate rounded-full bg-tint px-2.5 py-0.5 text-xs text-muted-foreground md:inline">
            {folder}
          </span>
        )}
        {bookmark.source === "chrome" && (
          <HugeiconsIcon
            icon={ArrowUpRight01Icon}
            size={15}
            strokeWidth={1.75}
            className="absolute right-3 text-faint opacity-0 transition-opacity group-hover/row:opacity-100"
          />
        )}
      </a>
      {bookmark.source === "manual" && (
        <button
          type="button"
          aria-label={`Edit ${bookmark.title}`}
          onClick={() => onEdit(bookmark)}
          className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground opacity-0 outline-none transition-[opacity,background-color] group-hover/row:opacity-100 hover:bg-tint-strong hover:text-foreground focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/35"
        >
          <HugeiconsIcon icon={PencilEdit02Icon} size={15} strokeWidth={1.75} />
        </button>
      )}
    </li>
  );
}

const TREE_ROW =
  "h-9 min-w-0 justify-start gap-2 rounded-lg px-2 text-sm font-normal text-muted-foreground hover:bg-tint hover:text-foreground active:not-aria-[haspopup]:scale-100";
const TREE_ACTIVE = "bg-tint-strong text-foreground hover:bg-tint-strong";

function TreeItem({
  folder,
  selected,
  open,
  onSelect,
  onToggle,
}: {
  folder: Folder;
  selected: string | null;
  open: Set<string>;
  onSelect: (path: string) => void;
  onToggle: (path: string) => void;
}) {
  const expanded = open.has(folder.path);
  const active = selected === folder.path;
  const branch = folder.children.length > 0;
  return (
    <Collapsible
      render={<li />}
      open={branch && expanded}
      onOpenChange={() => onToggle(folder.path)}
    >
      <div
        className={cn(
          "flex items-center rounded-lg transition-colors",
          active
            ? "bg-tint-strong text-foreground"
            : "text-muted-foreground hover:bg-tint hover:text-foreground",
        )}
        style={{ paddingLeft: `${folder.depth}rem` }}
      >
        {branch ? (
          <CollapsibleTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`${expanded ? "Collapse" : "Expand"} ${folder.name}`}
                className="shrink-0 rounded-md text-inherit hover:bg-transparent hover:text-foreground aria-expanded:bg-transparent aria-expanded:text-inherit dark:hover:bg-transparent"
              />
            }
          >
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              size={13}
              strokeWidth={2}
              className={cn(
                "transition-transform duration-150",
                expanded && "rotate-90",
              )}
            />
          </CollapsibleTrigger>
        ) : (
          <span className="size-6 shrink-0" />
        )}
        <Button
          variant="ghost"
          title={folder.path}
          aria-current={active ? "true" : undefined}
          onClick={() => onSelect(folder.path)}
          className={cn(
            TREE_ROW,
            "flex-1 pl-1.5 text-inherit hover:bg-transparent hover:text-inherit",
          )}
        >
          <span className="flex-1 truncate text-left">{folder.name}</span>
          <span className="text-xs text-faint tabular-nums">
            {folder.total}
          </span>
        </Button>
      </div>
      {branch && (
        <CollapsibleContent
          render={<ul />}
          className="flex flex-col gap-1 pt-1"
        >
          {folder.children.map((child) => (
            <TreeItem
              key={child.path}
              folder={child}
              selected={selected}
              open={open}
              onSelect={onSelect}
              onToggle={onToggle}
            />
          ))}
        </CollapsibleContent>
      )}
    </Collapsible>
  );
}

function flip(set: Set<string>, path: string) {
  const next = new Set(set);
  if (next.has(path)) next.delete(path);
  else next.add(path);
  return next;
}

function FolderSection({
  folder,
  open,
  onToggle,
  onEdit,
}: {
  folder: Folder;
  open: Set<string>;
  onToggle: (path: string) => void;
  onEdit: (bookmark: BookmarkItem) => void;
}) {
  const expanded = open.has(folder.path);
  return (
    <Collapsible
      render={<li />}
      open={expanded}
      onOpenChange={() => onToggle(folder.path)}
    >
      <CollapsibleTrigger
        render={
          <button
            type="button"
            className="group/section flex h-11 w-full min-w-0 items-center gap-2.5 rounded-xl px-3 text-left outline-none transition-colors duration-150 hover:bg-tint focus-visible:bg-tint focus-visible:ring-3 focus-visible:ring-ring/35"
          />
        }
      >
        <HugeiconsIcon
          icon={ArrowRight01Icon}
          size={14}
          strokeWidth={2}
          className={cn(
            "shrink-0 text-faint transition-transform duration-150",
            expanded && "rotate-90",
          )}
        />
        <HugeiconsIcon
          icon={Folder01Icon}
          size={17}
          strokeWidth={1.75}
          className="shrink-0 text-muted-foreground transition-colors group-hover/section:text-foreground"
        />
        <span className="truncate text-[0.9375rem] font-medium">
          {folder.name}
        </span>
        <span className="text-[0.8125rem] text-faint tabular-nums">
          {folder.total}
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-1 pt-1 pb-3 pl-6">
        {folder.own.length > 0 && (
          <ul className="grid gap-x-3 gap-y-px md:grid-cols-2">
            {folder.own.map((bookmark) => (
              <Row key={bookmark.id} bookmark={bookmark} onEdit={onEdit} />
            ))}
          </ul>
        )}
        {folder.children.length > 0 && (
          <ul className="flex flex-col gap-1">
            {folder.children.map((child) => (
              <FolderSection
                key={child.path}
                folder={child}
                open={open}
                onToggle={onToggle}
                onEdit={onEdit}
              />
            ))}
          </ul>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}

function FolderCard({
  folder,
  onSelect,
}: {
  folder: Folder;
  onSelect: (path: string) => void;
}) {
  const all = flatten(folder);
  const subfolders = all.length - 1;
  const hosts = new Map<string, string>();
  for (const f of all) {
    for (const bookmark of f.own) {
      const host = hostOf(bookmark.url);
      if (host && !hosts.has(host)) hosts.set(host, bookmark.url);
      if (hosts.size === 3) break;
    }
    if (hosts.size === 3) break;
  }
  return (
    <button
      type="button"
      onClick={() => onSelect(folder.path)}
      className="group/folder flex h-15 items-center gap-3.5 rounded-xl px-3 text-left outline-none transition-colors duration-150 hover:bg-tint focus-visible:bg-tint focus-visible:ring-3 focus-visible:ring-ring/35"
    >
      <HugeiconsIcon
        icon={Folder01Icon}
        size={18}
        strokeWidth={1.75}
        className="shrink-0 text-faint transition-colors group-hover/folder:text-foreground"
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[0.9375rem] font-medium">
          {folder.name}
        </span>
        <span className="truncate text-[0.8125rem] text-faint tabular-nums">
          {folder.total} {folder.total === 1 ? "bookmark" : "bookmarks"}
          {subfolders > 0 &&
            ` · ${subfolders} ${subfolders === 1 ? "folder" : "folders"}`}
        </span>
      </span>
      <span
        aria-hidden
        className="flex shrink-0 items-center gap-1.5 opacity-80 transition-opacity group-hover/folder:opacity-100"
      >
        {[...hosts.values()].map((url) => (
          <SiteIcon key={url} url={url} />
        ))}
      </span>
    </button>
  );
}

function Bookmarklet() {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const target = `${window.location.origin}/bookmarks?url=`;
    ref.current?.setAttribute(
      "href",
      `javascript:void(window.open('${target}'+encodeURIComponent(location.href)+'&title='+encodeURIComponent(document.title)))`,
    );
  }, []);
  return (
    <a
      ref={ref}
      onClick={(event) => event.preventDefault()}
      className="inline-flex h-9 w-fit cursor-grab items-center gap-2 rounded-full bg-tint px-4 text-sm font-medium transition-colors hover:bg-tint-strong active:cursor-grabbing"
    >
      <HugeiconsIcon icon={BookmarkAdd01Icon} size={16} strokeWidth={1.75} />
      Save to i
    </a>
  );
}

function BookmarkDialog({
  draft,
  categories,
  onClose,
}: {
  draft: Draft;
  categories: string[];
  onClose: () => void;
}) {
  const [values, setValues] = useState<Draft>(draft);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);

  const field = "h-10 rounded-xl px-3.5 hover:border-foreground/15";

  function save() {
    setError(null);
    startTransition(async () => {
      try {
        if (values.id) {
          await updateBookmark(
            values.id,
            values.title,
            values.url,
            values.category || null,
          );
        } else {
          await addBookmark(values.title, values.url, values.category || null);
        }
        onClose();
      } catch {
        setError("That address doesn't look right.");
      }
    });
  }

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="gap-6 p-6 sm:max-w-md">
          <DialogTitle className="text-base font-medium">
            {values.id ? "Edit bookmark" : "New bookmark"}
          </DialogTitle>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
              Address
              <Input
                autoFocus={!values.url}
                required
                inputMode="url"
                placeholder="example.com"
                value={values.url}
                aria-invalid={Boolean(error)}
                onChange={(event) =>
                  setValues({ ...values, url: event.target.value })
                }
                className={field}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
              Title
              <Input
                autoFocus={Boolean(values.url)}
                placeholder="Taken from the address if empty"
                value={values.title}
                onChange={(event) =>
                  setValues({ ...values, title: event.target.value })
                }
                className={field}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
              Category
              <Input
                list="bookmark-categories"
                placeholder={UNSORTED}
                value={values.category}
                onChange={(event) =>
                  setValues({ ...values, category: event.target.value })
                }
                className={field}
              />
              <datalist id="bookmark-categories">
                {categories.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </label>
            {error && <p className="text-sm text-alert-ink">{error}</p>}
            <div className="flex items-center gap-2 pt-2">
              {values.id && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => setConfirming(true)}
                  className="h-9 px-4 text-alert-ink hover:bg-tint"
                >
                  Delete
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                onClick={onClose}
                className="ml-auto h-9 px-4"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={pending} className="h-9 px-4">
                {values.id ? "Save" : "Add bookmark"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDelete
        open={confirming}
        onOpenChange={setConfirming}
        title={`Delete ${values.title || "bookmark"}?`}
        description="It will be removed from your bookmarks."
        onConfirm={() => {
          const target = values.id;
          setConfirming(false);
          onClose();
          if (target) startTransition(() => deleteBookmark(target));
        }}
      />
    </>
  );
}

const LIMIT = 300;

export function BookmarksBoard({
  bookmarks,
  syncedAt,
  prefill,
}: {
  bookmarks: BookmarkItem[];
  syncedAt: string | null;
  prefill: { url: string; title: string } | null;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [shown, setShown] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<Draft | null>(
    prefill
      ? { id: null, url: prefill.url, title: prefill.title, category: "" }
      : null,
  );

  const { roots, byPath } = useMemo(() => buildTree(bookmarks), [bookmarks]);
  const categories = useMemo(
    () =>
      [...byPath.values()]
        .filter((folder) => folder.own.length > 0 && folder.path !== UNSORTED)
        .map((folder) => folder.path),
    [byPath],
  );
  const pinned =
    roots.find((folder) => folder.name.toLowerCase() === PINNED) ?? null;
  const cards = roots.filter(
    (folder) => folder !== pinned || folder.children.length > 0,
  );
  const current = selected ? (byPath.get(selected) ?? null) : null;
  const nested = current
    ? flatten(current)
        .slice(1)
        .map((folder) => folder.path)
    : [];
  const allOpen = nested.length > 0 && nested.every((path) => shown.has(path));

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const results = words.length
    ? bookmarks.filter((bookmark) => {
        const haystack =
          `${bookmark.title} ${bookmark.url} ${bookmark.category ?? ""}`.toLowerCase();
        return words.every((word) => haystack.includes(word));
      })
    : [];

  function select(path: string | null) {
    setSelected(path);
    setQuery("");
    if (path) setOpen((before) => new Set([...before, ...ancestors(path)]));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function toggle(path: string) {
    setOpen((before) => flip(before, path));
  }

  function close() {
    setDraft(null);
    if (prefill) router.replace("/bookmarks");
  }

  const edit = (item: BookmarkItem) =>
    setDraft({
      id: item.id,
      title: item.title,
      url: item.url,
      category: item.category ?? "",
    });

  const synced = syncedLabel(syncedAt);
  const ROWS = "grid gap-x-3 gap-y-px md:grid-cols-2";

  return (
    <>
      <ListPage
        title="Bookmarks"
        side="left"
        bare
        summary={
          bookmarks.length === 0
            ? "Nothing saved yet"
            : `${bookmarks.length} bookmarks in ${byPath.size} folders${synced ? ` · Chrome synced ${synced}` : ""}`
        }
        action={
          <>
            <Bookmarklet />
            <AddButton
              onClick={() =>
                setDraft({
                  id: null,
                  title: "",
                  url: "",
                  category: selected ?? "",
                })
              }
            >
              New bookmark
            </AddButton>
          </>
        }
        aside={
          <Panel title="Folders" icon={Folder01Icon}>
            <div className="-mx-2">
              <ul className="flex flex-col gap-1 pr-2">
                <li>
                  <Button
                    variant="ghost"
                    onClick={() => select(null)}
                    className={cn(
                      TREE_ROW,
                      "w-full",
                      selected === null && !words.length && TREE_ACTIVE,
                    )}
                  >
                    <span className="flex-1 text-left">All bookmarks</span>
                    <span className="text-xs text-faint tabular-nums">
                      {bookmarks.length}
                    </span>
                  </Button>
                </li>
                {roots.map((folder) => (
                  <TreeItem
                    key={folder.path}
                    folder={folder}
                    selected={words.length ? null : selected}
                    open={open}
                    onSelect={select}
                    onToggle={toggle}
                  />
                ))}
              </ul>
            </div>
            {!syncedAt && (
              <p className="flex items-start gap-2 text-[0.8125rem] text-muted-foreground">
                <HugeiconsIcon
                  icon={ChromeIcon}
                  size={15}
                  strokeWidth={1.75}
                  className="mt-0.5 shrink-0"
                />
                Install the i Bookmarks extension to bring in your Chrome
                bookmarks.
              </p>
            )}
          </Panel>
        }
      >
        <SearchField
          value={query}
          onChange={setQuery}
          shortcut="/"
          placeholder={`Search ${bookmarks.length} bookmarks`}
          className="mx-4 -mb-4"
        />
        {words.length ? (
          results.length === 0 ? (
            <Empty icon={Bookmark02Icon} title="No bookmarks match">
              Try another word.
            </Empty>
          ) : (
            <section className="flex flex-col gap-3">
              <h2 className="px-4 text-sm text-muted-foreground">
                {results.length} {results.length === 1 ? "result" : "results"}
              </h2>
              <ul className="flex flex-col">
                {results.slice(0, LIMIT).map((bookmark) => (
                  <Row
                    key={bookmark.id}
                    bookmark={bookmark}
                    folder={bookmark.category ?? UNSORTED}
                    onEdit={edit}
                  />
                ))}
              </ul>
              {results.length > LIMIT && (
                <p className="px-4 text-sm text-faint">
                  Showing the first {LIMIT}. Add a word to narrow it down.
                </p>
              )}
            </section>
          )
        ) : current ? (
          <div className="flex flex-col gap-10">
            <div className="flex min-w-0 items-center gap-1 px-2">
              <button
                type="button"
                onClick={() => {
                  const trail = ancestors(current.path);
                  select(trail.length > 1 ? trail[trail.length - 2] : null);
                }}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full pr-3.5 pl-2.5 text-[0.875rem] text-muted-foreground outline-none transition-colors hover:bg-tint hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35"
              >
                <HugeiconsIcon
                  icon={ArrowLeft01Icon}
                  size={17}
                  strokeWidth={1.75}
                />
                {(() => {
                  const trail = ancestors(current.path);
                  return trail.length > 1
                    ? byPath.get(trail[trail.length - 2])?.name
                    : "All bookmarks";
                })()}
              </button>
              <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-border" />
              <span className="truncate px-2 text-[0.9375rem] font-medium">
                {current.name}
              </span>
              {nested.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setShown((before) => {
                      const next = new Set(before);
                      for (const path of nested) {
                        if (allOpen) next.delete(path);
                        else next.add(path);
                      }
                      return next;
                    })
                  }
                  className="ml-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[0.875rem] text-muted-foreground outline-none transition-colors hover:bg-tint hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35"
                >
                  <HugeiconsIcon
                    icon={ArrowRight01Icon}
                    size={14}
                    strokeWidth={2}
                    className={cn(
                      "transition-transform duration-150",
                      allOpen ? "-rotate-90" : "rotate-90",
                    )}
                  />
                  {allOpen ? "Collapse all" : "Open all"}
                </button>
              )}
            </div>
            {current.own.length > 0 && (
              <ul className={ROWS}>
                {current.own.map((bookmark) => (
                  <Row key={bookmark.id} bookmark={bookmark} onEdit={edit} />
                ))}
              </ul>
            )}
            {current.children.length > 0 && (
              <ul className="flex flex-col gap-1">
                {current.children.map((child) => (
                  <FolderSection
                    key={child.path}
                    folder={child}
                    open={shown}
                    onToggle={(path) =>
                      setShown((before) => flip(before, path))
                    }
                    onEdit={edit}
                  />
                ))}
              </ul>
            )}
          </div>
        ) : bookmarks.length === 0 ? (
          <Empty icon={Bookmark02Icon} title="No bookmarks yet">
            Add one, or connect Chrome to bring in your bookmarks.
          </Empty>
        ) : (
          <div className="flex flex-col gap-10">
            {pinned && pinned.own.length > 0 && (
              <section className="flex flex-col gap-2">
                <h2 className="px-4 text-sm text-muted-foreground">
                  {pinned.name}
                </h2>
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] gap-1 px-1">
                  {pinned.own.map((bookmark) => (
                    <Tile key={bookmark.id} bookmark={bookmark} onEdit={edit} />
                  ))}
                </ul>
              </section>
            )}
            {cards.length > 0 && (
              <section className="flex flex-col gap-2">
                {pinned && pinned.own.length > 0 && (
                  <h2 className="px-4 text-sm text-muted-foreground">
                    Folders
                  </h2>
                )}
                <div className="grid gap-x-4 gap-y-1 px-1 sm:grid-cols-2 xl:grid-cols-3">
                  {cards.map((folder) => (
                    <FolderCard
                      key={folder.path}
                      folder={folder}
                      onSelect={select}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </ListPage>
      {draft && (
        <BookmarkDialog
          key={draft.id ?? "new"}
          draft={draft}
          categories={categories}
          onClose={close}
        />
      )}
    </>
  );
}
