import assert from "node:assert/strict";
import { test } from "node:test";
import * as queue from "../src/queue.ts";
import { compare, liveDay, liveEveryDay, work } from "./bad-day.ts";

test("nothing is lost, repeated or out of order, wherever the app dies", async (t) => {
  const days = await liveEveryDay(queue);
  for (const { trouble, day } of days) {
    const where = JSON.stringify(trouble);
    assert.deepEqual(compare(day), { lost: false, repeated: false, inOrder: true }, where);
    assert.equal(day.server.length, work.length, where);
    assert.ok(
      day.phone.every(({ waiting }) => waiting === 0),
      where,
    );
  }
  t.diagnostic(`${days.length} days, 0 with a lost change, 0 with a repeated one`);
});

test("a refused change is shown and doesn't stop the others", async () => {
  const { phone, server } = await liveDay(queue, { dieAtStep: Infinity });
  assert.deepEqual(
    phone.filter(({ refused }) => refused).map(({ id, refused }) => [id, refused]),
    [["birch", "The customer cancelled this delivery."]],
  );
  assert.equal(server.at(-1)?.deliveryId, "pine");
});
