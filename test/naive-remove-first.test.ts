import assert from "node:assert/strict";
import { test } from "node:test";
import { compare, liveEveryDay } from "./bad-day.ts";
import { naive } from "./naive.ts";

test("the naive queue that removes before sending loses changes", async (t) => {
  const days = await liveEveryDay(naive({ removeFirst: true }));
  const lost = days.filter(({ day }) => compare(day).lost).length;
  const repeated = days.filter(({ day }) => compare(day).repeated).length;
  assert.ok(lost > 0);
  t.diagnostic(`${days.length} days, ${lost} with a lost change, ${repeated} with a repeated one`);
});
