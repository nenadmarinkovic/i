import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  cents,
  fillTone,
  claudeTone,
  forecastMonth,
  mailTone,
  monthlyAmount,
  speechTone,
  summariseBalance,
  usageFindings,
  voiceTone,
} from "@/lib/usage-parse";

describe("cents", () => {
  it("turns cent strings into dollars", () => {
    assert.equal(cents("1234.5"), 12.345);
    assert.equal(cents(null), 0);
    assert.equal(cents("nope"), 0);
  });
});

describe("forecastMonth", () => {
  it("projects the month from the days so far", () => {
    assert.equal(forecastMonth(10, new Date("2026-12-11T00:00:00Z")), 31);
  });

  it("keeps the first day as spent", () => {
    assert.equal(forecastMonth(3, new Date("2026-12-01T06:00:00Z")), 3);
  });
});

describe("claudeTone", () => {
  it("is ok without a budget", () => {
    assert.equal(claudeTone({ month: 500, forecast: 900, budget: null }), "ok");
  });

  it("warns when heading over or past 80%", () => {
    assert.equal(claudeTone({ month: 20, forecast: 60, budget: 50 }), "warn");
    assert.equal(claudeTone({ month: 41, forecast: 45, budget: 50 }), "warn");
    assert.equal(claudeTone({ month: 10, forecast: 30, budget: 50 }), "ok");
  });

  it("is bad once over", () => {
    assert.equal(claudeTone({ month: 50, forecast: 80, budget: 50 }), "bad");
  });
});

describe("tones", () => {
  it("reads ElevenLabs characters", () => {
    assert.equal(voiceTone({ used: 70, limit: 100, resetsAt: null, tier: null, voices: null, cloning: null, overage: 0, currency: "USD", invoice: null }), "ok");
    assert.equal(voiceTone({ used: 85, limit: 100, resetsAt: null, tier: null, voices: null, cloning: null, overage: 0, currency: "USD", invoice: null }), "warn");
    assert.equal(voiceTone({ used: 99, limit: 100, resetsAt: null, tier: null, voices: null, cloning: null, overage: 0, currency: "USD", invoice: null }), "bad");
  });

  it("reads Deepgram balance", () => {
    const balance = (amount: number) => ({ balances: [{ project: "p", amount, units: "USD" }], low: 5 });
    assert.equal(speechTone(balance(20)), "ok");
    assert.equal(speechTone(balance(3)), "warn");
    assert.equal(speechTone(balance(0.5)), "bad");
  });

  it("ignores SMS credits for Brevo", () => {
    assert.equal(mailTone({ plans: [{ type: "sms", credits: 0, kind: null, endsAt: null }], low: 100 }), "ok");
    assert.equal(mailTone({ plans: [{ type: "free", credits: 40, kind: null, endsAt: null }], low: 100 }), "warn");
    assert.equal(mailTone({ plans: [{ type: "free", credits: 0, kind: null, endsAt: null }], low: 100 }), "bad");
  });
});

describe("fillTone", () => {
  it("warns at 80% and flags at 95%", () => {
    assert.equal(fillTone(50, 100), "ok");
    assert.equal(fillTone(80, 100), "warn");
    assert.equal(fillTone(96, 100), "bad");
    assert.equal(fillTone(5, 0), "ok");
  });
});

describe("summariseBalance", () => {
  it("splits this month from last and skips payouts", () => {
    const rows = [
      { type: "charge", amount: 1000, fee: 50, net: 950, currency: "eur", created: 200 },
      { type: "refund", amount: -300, fee: 0, net: -300, currency: "eur", created: 210 },
      { type: "payout", amount: -5000, fee: 0, net: -5000, currency: "eur", created: 220 },
      { type: "charge", amount: 2000, fee: 80, net: 1920, currency: "eur", created: 50 },
    ];
    const { month, lastMonth } = summariseBalance(rows, 100);
    assert.deepEqual(month.gross, [{ amount: 10, currency: "EUR" }]);
    assert.deepEqual(month.fees, [{ amount: 0.5, currency: "EUR" }]);
    assert.deepEqual(month.refunds, [{ amount: 3, currency: "EUR" }]);
    assert.deepEqual(month.net, [{ amount: 6.5, currency: "EUR" }]);
    assert.equal(month.payments, 1);
    assert.deepEqual(lastMonth, [{ amount: 19.2, currency: "EUR" }]);
  });
});

describe("monthlyAmount", () => {
  it("normalises intervals to a month", () => {
    assert.equal(monthlyAmount(120, 1, "year", 1), 10);
    assert.equal(monthlyAmount(10, 2, "month", 1), 20);
    assert.equal(monthlyAmount(30, 1, "month", 3), 10);
    assert.equal(monthlyAmount(10, 1, "fortnight", 1), 0);
  });
});

describe("usageFindings", () => {
  it("lists problems, worst first", () => {
    const found = usageFindings({
      claude: { ok: true, data: { month: 60, forecast: 90, budget: 50, days: [], keys: [], models: [], refreshedAt: null } },
      voice: { ok: true, data: { used: 85, limit: 100, resetsAt: null, tier: null, voices: null, cloning: null, overage: 0, currency: "USD", invoice: null } },
      speech: { ok: false, error: "Deepgram refused the key" },
      mail: null,
      revenue: null,
      storage: { ok: true, data: [{ name: "box", type: "BX21", used: 90, snapshots: 0, size: 100, monthly: 10.9, location: null }] },
      bucket: { ok: true, data: { bucket: "b", bytes: 10, objects: 1, partial: false, included: 100, location: null } },
    });
    assert.deepEqual(
      found.map((f) => [f.service, f.tone]),
      [
        ["anthropic", "bad"],
        ["elevenlabs", "warn"],
        ["deepgram", "warn"],
        ["storage-box", "warn"],
      ],
    );
  });

  it("is empty when nothing is set", () => {
    assert.deepEqual(usageFindings({ claude: null, voice: null, speech: null, mail: null, revenue: null, storage: null, bucket: null }), []);
  });
});
