"use client";

import {
  LeftToRightListBulletIcon,
  LeftToRightListNumberIcon,
  Link01Icon,
  QuoteDownIcon,
  TextBoldIcon,
  TextClearIcon,
  TextItalicIcon,
  TextStrikethroughIcon,
  TextUnderlineIcon,
  Unlink01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { Hint } from "@/components/hint";
import { cn } from "@/lib/utils";

const KEEP = new Set(["B", "STRONG", "I", "EM", "U", "S", "STRIKE", "DEL", "A", "UL", "OL", "LI", "BLOCKQUOTE", "BR", "P", "DIV", "SPAN"]);
const DROP = new Set(["SCRIPT", "STYLE", "HEAD", "TITLE", "META", "LINK", "IFRAME", "OBJECT", "EMBED", "TEMPLATE", "SVG", "MATH", "FORM", "INPUT", "BUTTON", "SELECT", "TEXTAREA", "IMG", "VIDEO", "AUDIO", "CANVAS"]);
const BLOCKS = new Set(["DIV", "P", "LI", "BLOCKQUOTE", "UL", "OL"]);

export function cleanHtml(html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const walk = (node: Node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) continue;
      if (child.nodeType !== Node.ELEMENT_NODE) {
        child.remove();
        continue;
      }
      const el = child as HTMLElement;
      const tag = el.tagName.toUpperCase();
      if (DROP.has(tag)) {
        el.remove();
        continue;
      }
      walk(el);
      if (!KEEP.has(tag)) {
        el.replaceWith(...el.childNodes);
        continue;
      }
      const href = tag === "A" ? el.getAttribute("href")?.trim() : null;
      for (const attribute of [...el.attributes]) el.removeAttribute(attribute.name);
      if (href && /^(https?:|mailto:)/i.test(href)) {
        el.setAttribute("href", href);
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "noopener noreferrer");
      }
    }
  };
  walk(doc.body);
  return doc.body.innerHTML;
}

function escape(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function linesToHtml(text: string) {
  return text
    .split("\n")
    .map((line) => `<div>${escape(line) || "<br>"}</div>`)
    .join("");
}

export function quoteHtml(intro: string, text: string) {
  return `<div><br></div><div><br></div><div>${escape(intro)}</div><blockquote>${linesToHtml(text.trimEnd())}</blockquote>`;
}

function plain(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? "").replace(/ /g, " ");
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const el = node as HTMLElement;
  if (el.tagName === "BR") return "\n";
  let inner = "";
  let count = 0;
  for (const child of el.childNodes) {
    let part = plain(child);
    const tag = child.nodeType === Node.ELEMENT_NODE ? (child as HTMLElement).tagName : "";
    if (tag === "LI") {
      count += 1;
      part = `${el.tagName === "OL" ? `${count}.` : "-"} ${part.replace(/\n+$/, "")}\n`;
    }
    if (BLOCKS.has(tag) && inner && !inner.endsWith("\n")) inner += "\n";
    inner += part;
  }
  if (el.tagName === "A") {
    const href = el.getAttribute("href")?.replace(/^mailto:/i, "");
    if (href && href !== inner.trim()) inner = `${inner} (${href})`;
  }
  if (el.tagName === "BLOCKQUOTE") {
    inner = `${inner
      .replace(/\n+$/, "")
      .split("\n")
      .map((line) => (line ? `> ${line}` : ">"))
      .join("\n")}\n`;
  }
  if (BLOCKS.has(el.tagName) && !inner.endsWith("\n")) inner += "\n";
  return inner;
}

export function htmlToText(root: HTMLElement) {
  return plain(root).replace(/\n+$/, "");
}

type Command = "bold" | "italic" | "underline" | "strikeThrough" | "insertUnorderedList" | "insertOrderedList" | "quote";

const FORMATS: { command: Command; icon: IconSvgElement; label: string; keys: string[] }[] = [
  { command: "bold", icon: TextBoldIcon, label: "Bold", keys: ["⌘", "B"] },
  { command: "italic", icon: TextItalicIcon, label: "Italic", keys: ["⌘", "I"] },
  { command: "underline", icon: TextUnderlineIcon, label: "Underline", keys: ["⌘", "U"] },
  { command: "strikeThrough", icon: TextStrikethroughIcon, label: "Strikethrough", keys: ["⌘", "⇧", "X"] },
  { command: "insertUnorderedList", icon: LeftToRightListBulletIcon, label: "Bulleted list", keys: ["⌘", "⇧", "8"] },
  { command: "insertOrderedList", icon: LeftToRightListNumberIcon, label: "Numbered list", keys: ["⌘", "⇧", "7"] },
  { command: "quote", icon: QuoteDownIcon, label: "Quote", keys: ["⌘", "⇧", "9"] },
];

const SHORTCUTS: Record<string, Command> = { b: "bold", i: "italic", u: "underline", x: "strikeThrough", "8": "insertUnorderedList", "7": "insertOrderedList", "9": "quote" };

function link(raw: string) {
  const value = raw.trim();
  if (!value) return null;
  if (/^(https?:|mailto:)/i.test(value)) return value;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return `mailto:${value}`;
  if (/^[^\s]+\.[^\s]+$/.test(value)) return `https://${value}`;
  return null;
}

function Tool({ icon, label, keys, active, onRun }: { icon: IconSvgElement; label: string; keys?: string[]; active?: boolean; onRun: () => void }) {
  return (
    <Hint label={label} keys={keys} side="bottom">
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onRun}
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-foreground/6 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35",
          active && "bg-foreground/8 text-foreground",
        )}
      >
        <HugeiconsIcon icon={icon} size={16} strokeWidth={1.75} />
      </button>
    </Hint>
  );
}

export function RichText({
  editor,
  html,
  startAtTop,
  className,
  areaClassName,
  onChange,
}: {
  editor: RefObject<HTMLDivElement | null>;
  html: string;
  startAtTop: boolean;
  className?: string;
  areaClassName?: string;
  onChange: (html: string, text: string) => void;
}) {
  const [initial] = useState(() => ({ __html: cleanHtml(html) }));
  const range = useRef<Range | null>(null);
  const placed = useRef(false);
  const [empty, setEmpty] = useState(() => !initial.__html.replace(/<[^>]*>|&nbsp;/g, "").trim());
  const [active, setActive] = useState<Set<string>>(new Set());
  const [linking, setLinking] = useState<string | null>(null);

  const inside = (node: Node | null) => Boolean(node && editor.current?.contains(node));
  const closest = (tag: string) => {
    let node = document.getSelection()?.anchorNode ?? null;
    while (node && node !== editor.current) {
      if (node.nodeType === Node.ELEMENT_NODE && (node as HTMLElement).tagName === tag) return node as HTMLElement;
      node = node.parentNode;
    }
    return null;
  };

  const emit = () => {
    const el = editor.current;
    if (!el) return;
    const text = htmlToText(el);
    setEmpty(!text.trim() && !el.querySelector("li, blockquote"));
    onChange(el.innerHTML, text);
  };

  const refresh = () => {
    if (!inside(document.getSelection()?.anchorNode ?? null)) return;
    const next = new Set<string>();
    for (const { command } of FORMATS) {
      if (command === "quote" ? closest("BLOCKQUOTE") : document.queryCommandState(command)) next.add(command);
    }
    if (closest("A")) next.add("link");
    setActive(next);
  };

  useEffect(() => {
    document.addEventListener("selectionchange", refresh);
    return () => document.removeEventListener("selectionchange", refresh);
  });

  const run = (command: Command) => {
    editor.current?.focus();
    if (command === "quote") document.execCommand("formatBlock", false, closest("BLOCKQUOTE") ? "div" : "blockquote");
    else document.execCommand(command);
    refresh();
  };

  const openLink = () => {
    const anchor = closest("A");
    if (anchor) {
      editor.current?.focus();
      const selection = document.getSelection();
      const whole = document.createRange();
      whole.selectNodeContents(anchor);
      selection?.removeAllRanges();
      selection?.addRange(whole);
      document.execCommand("unlink");
      refresh();
      return;
    }
    const selection = document.getSelection();
    range.current = selection && selection.rangeCount && inside(selection.anchorNode) ? selection.getRangeAt(0).cloneRange() : null;
    setLinking("");
  };

  const applyLink = (raw: string | null) => {
    const href = raw === null ? null : link(raw);
    setLinking(null);
    const el = editor.current;
    if (!el) return;
    el.focus();
    const selection = document.getSelection();
    if (range.current) {
      selection?.removeAllRanges();
      selection?.addRange(range.current);
    }
    range.current = null;
    if (!href) return;
    if (selection && !selection.isCollapsed) document.execCommand("createLink", false, href);
    else document.execCommand("insertHTML", false, `<a href="${href.replace(/"/g, "&quot;")}">${escape((raw ?? href).trim())}</a>&nbsp;`);
    el.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((a) => {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    });
    emit();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === "k" && !event.shiftKey) {
      event.preventDefault();
      event.stopPropagation();
      openLink();
      return;
    }
    const command = SHORTCUTS[event.code.startsWith("Digit") ? event.code.slice(5) : key];
    if (!command) return;
    const needsShift = !["bold", "italic", "underline"].includes(command);
    if (needsShift !== event.shiftKey) return;
    event.preventDefault();
    event.stopPropagation();
    run(command);
  };

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="shrink-0 border-b border-border/60 py-1.5">
      <div className="-mx-1.5 flex items-center gap-0.5">
        {linking === null ? (
          <>
            {FORMATS.map((format, i) => (
              <span key={format.command} className="contents">
                {(i === 4 || i === 6) && <span aria-hidden className="mx-1 h-4 w-px bg-border" />}
                <Tool icon={format.icon} label={format.label} keys={format.keys} active={active.has(format.command)} onRun={() => run(format.command)} />
              </span>
            ))}
            <span aria-hidden className="mx-1 h-4 w-px bg-border" />
            <Tool icon={active.has("link") ? Unlink01Icon : Link01Icon} label={active.has("link") ? "Remove link" : "Link"} keys={["⌘", "K"]} active={active.has("link")} onRun={openLink} />
            <Tool
              icon={TextClearIcon}
              label="Clear formatting"
              onRun={() => {
                editor.current?.focus();
                document.execCommand("removeFormat");
                document.execCommand("unlink");
                refresh();
              }}
            />
          </>
        ) : (
          <div className="flex h-8 min-w-0 flex-1 items-center gap-2 px-1.5">
            <HugeiconsIcon icon={Link01Icon} size={16} strokeWidth={1.75} className="shrink-0 text-faint" />
            <input
              autoFocus
              value={linking}
              onChange={(event) => setLinking(event.target.value)}
              onBlur={() => applyLink(null)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  event.stopPropagation();
                  applyLink(linking);
                }
                if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  applyLink(null);
                }
              }}
              placeholder="Paste or type a link, then press Enter"
              aria-label="Link address"
              className="min-w-0 flex-1 bg-transparent text-[0.875rem] outline-none placeholder:text-faint"
            />
          </div>
        )}
      </div>
      </div>
      <div className="relative min-h-0 flex-1">
        {empty && <span className="pointer-events-none absolute top-4 left-0 text-[0.9375rem] text-faint">Write your message</span>}
        <div
          ref={editor}
          contentEditable
          suppressContentEditableWarning
          dangerouslySetInnerHTML={initial}
          role="textbox"
          aria-multiline
          aria-label="Message"
          onInput={emit}
          onKeyDown={onKeyDown}
          onFocus={() => {
            if (placed.current || !startAtTop || !editor.current) return;
            placed.current = true;
            const start = document.createRange();
            start.setStart(editor.current, 0);
            start.collapse(true);
            const selection = document.getSelection();
            selection?.removeAllRanges();
            selection?.addRange(start);
          }}
          onPaste={(event) => {
            event.preventDefault();
            const html = event.clipboardData.getData("text/html");
            if (html) document.execCommand("insertHTML", false, cleanHtml(html));
            else document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
          }}
          className={cn("py-4 text-[0.9375rem] leading-relaxed whitespace-pre-wrap outline-none wrap-break-word [&_a]:text-[#0b5fd6] [&_a]:underline [&_a]:underline-offset-2 dark:[&_a]:text-[#7cb4ff] [&_blockquote]:my-1 [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6", areaClassName)}
        />
      </div>
    </div>
  );
}
