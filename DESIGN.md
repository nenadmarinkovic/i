# Design system

## Color roles

Neutrals carry the interface. Color is reserved for meaning, and each color has exactly one job.

| Role | Color | Means | Examples |
| --- | --- | --- | --- |
| `alert` | Orange | Something is wrong and needs you | Overdue tasks, failed deploys, expired certificates, over budget |
| `caution` | Amber | Worth a look, or a habit to watch | Server warnings, certificates ending soon, scrolling, leave soon |
| `live` | Blue | Happening now, focus, actions | Focus running, live dots, clock second hand, Add buttons, today's date |
| `positive` | Green | Done or healthy | Checked tasks, "Added", all clear, celebrations |

Each role has three tokens:

- `bg-{role}`: solid fill for dots, meters, bars and chart series
- `text-{role}-ink`: text and icons, readable on the page background
- `bg-{role}-soft`: tinted background for badges and pills, paired with `text-{role}-ink`

Use `text-on-tone` for text on a solid fill. `Badge` has `live`, `positive`, `caution` and `alert` variants. `TONE_INK` in `src/lib/tone.ts` maps a role to its ink class.

## Neutral hierarchy

- `text-foreground`: primary content
- `text-muted-foreground`: secondary content and labels
- `text-faint`: metadata, counts and hints
- `bg-muted`: tracks, inputs and hover surfaces

## Rules

- Healthy states stay neutral in lists. Green is for confirmation, not for every OK row.
- Don't use raw palette classes such as `emerald-500` or `sky-600`. Use a role.
- `destructive` is only for delete actions and errors, never for status.
