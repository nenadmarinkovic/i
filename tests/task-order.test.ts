import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { rankTasks } from "@/lib/task-order";

const task = (id: string, day: string | null, time: string | null = null, priority = 0, position: number | null = null) => ({
  id,
  day,
  time,
  priority,
  position,
  done: false,
});

describe("rankTasks", () => {
  it("orders overdue, today, anytime, later", () => {
    const items = [task("later", "2026-12-20"), task("anytime", null), task("today", "2026-12-11", "18:00"), task("overdue", "2026-12-10")];
    assert.deepEqual(
      rankTasks(items, "2026-12-11", "12:00").map((t) => t.id),
      ["overdue", "today", "anytime", "later"],
    );
  });

  it("puts manual positions first, then time, then priority", () => {
    const items = [task("b", "2026-12-11", "15:00"), task("a", "2026-12-11", "14:00"), task("high", "2026-12-11", null, 3), task("moved", "2026-12-11", "16:00", 0, 0)];
    assert.deepEqual(
      rankTasks(items, "2026-12-11", "12:00").map((t) => t.id),
      ["moved", "a", "b", "high"],
    );
  });
});
