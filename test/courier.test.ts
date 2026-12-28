import assert from "node:assert/strict";
import { test } from "node:test";
import { openNodeDatabase } from "../server/node-database.ts";
import { createCourier, retryDelay } from "../src/courier.ts";
import { list, mark, prepare, startOver, type Change, type Send } from "../src/queue.ts";

function phone() {
  const db = openNodeDatabase();
  prepare(db);
  return db;
}

test("tries again by itself, waiting longer after each failure", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const db = phone();
  let tries = 0;
  const send: Send = async () => {
    if (++tries < 4) throw new Error("no signal");
    return { accepted: true };
  };
  const courier = createCourier({ db, send, onChange: () => {} });

  mark(db, "oak", "delivered");
  await courier.go();
  for (const [seconds, expected] of [[1.9, 1], [0.1, 2], [3.9, 2], [0.1, 3], [8, 4], [600, 4]] as const) {
    t.mock.timers.tick(seconds * 1000);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(tries, expected);
  }
  assert.equal(list(db)[0]?.waiting, 0);
  assert.equal(retryDelay(50), 60_000);
});

test("waits little again after something gets through", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const db = phone();
  const answers = [false, false, false, true, false, true];
  let tries = 0;
  const send: Send = async () => {
    if (!answers[tries++]) throw new Error("no signal");
    return { accepted: true };
  };
  const courier = createCourier({ db, send, onChange: () => {} });

  mark(db, "oak", "delivered");
  mark(db, "elm", "delivered");
  await courier.go();
  for (const [seconds, expected] of [[2, 2], [4, 3], [8, 5], [1.9, 5], [0.1, 6]] as const) {
    t.mock.timers.tick(seconds * 1000);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(tries, expected);
  }
  assert.ok(list(db).every(({ waiting }) => waiting === 0));
});

test("two calls at the same time share one trip", async () => {
  const db = phone();
  const sent: Change[] = [];
  const send: Send = async (change) => {
    sent.push(change);
    await new Promise((resolve) => setImmediate(resolve));
    return { accepted: true };
  };
  const courier = createCourier({ db, send, onChange: () => {} });

  mark(db, "oak", "delivered");
  const first = courier.go();
  mark(db, "elm", "nobody-home");
  await Promise.all([first, courier.go(), courier.go()]);
  assert.deepEqual(
    sent.map(({ deliveryId }) => deliveryId),
    ["oak", "elm"],
  );
});

test("a stopped courier doesn't wake up again", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const db = phone();
  let tries = 0;
  const send: Send = async () => {
    tries++;
    throw new Error("no signal");
  };
  const courier = createCourier({ db, send, onChange: () => {} });

  mark(db, "oak", "delivered");
  const trip = courier.go();
  courier.stop();
  await trip;
  t.mock.timers.tick(600_000);
  assert.equal(tries, 1);
});

test("starting over cleans the screen and the queue", () => {
  const db = phone();
  mark(db, "oak", "delivered");
  startOver(db);
  assert.ok(list(db).every(({ status, waiting }) => status === null && waiting === 0));
});
