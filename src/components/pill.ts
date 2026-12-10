const base =
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full text-sm outline-none select-none " +
  "touch-manipulation [-webkit-tap-highlight-color:transparent] " +
  "transition-[background-color,border-color,color,opacity,scale] duration-200 ease-out " +
  "active:scale-[0.97] active:duration-75 motion-reduce:active:scale-100 " +
  "focus-visible:ring-3 focus-visible:ring-ring/35 " +
  "disabled:pointer-events-none disabled:opacity-35";

const text = "h-9 px-4 font-medium";
const icon = "size-9";

const fills = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/85",
  outline:
    "border border-border bg-card text-foreground hover:border-foreground/15 hover:bg-muted/70",
  tag: "border border-border bg-card/70 text-muted-foreground hover:border-foreground/15 hover:bg-card hover:text-foreground",
  ghost: "text-muted-foreground hover:bg-muted hover:text-foreground",
} as const;

export const pill = {
  primary: `${base} ${text} ${fills.primary}`,
  outline: `${base} ${text} ${fills.outline}`,
  tag: `${base} h-8 px-3.5 ${fills.tag}`,
  ghost: `${base} h-9 px-3 ${fills.ghost}`,
  primaryIcon: `${base} ${icon} ${fills.primary}`,
  ghostIcon: `${base} ${icon} ${fills.ghost}`,
} as const;
