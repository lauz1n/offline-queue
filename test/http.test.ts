import assert from "node:assert/strict";
import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { openNodeDatabase } from "../server/node-database.ts";
import { prepareServer, received } from "../server/receive.ts";
import { createDeliveryServer } from "../server/server.ts";
import { sendTo } from "../src/http.ts";
import type { Change } from "../src/queue.ts";

const change: Change = { id: "a1", deliveryId: "oak", status: "delivered", madeAt: "2026-12-27T14:00:00.000Z" };

async function listen(server: Server) {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

function deliveryServer(options?: { loseAnswers: boolean }) {
  const db = openNodeDatabase();
  prepareServer(db);
  return { db, server: createDeliveryServer(db, options) };
}

test("the server accepts a change, and refuses one for a cancelled delivery", async (t) => {
  const { db, server } = deliveryServer();
  t.after(() => server.close());
  const send = sendTo(await listen(server));

  assert.equal((await send(change)).accepted, true);
  const refused = await send({ ...change, id: "a2", deliveryId: "birch" });
  assert.ok(!refused.accepted);
  assert.match(refused.reason, /cancelled/);
  assert.equal(received(db).length, 2);
});

test("when the answer is lost, sending again doesn't save it twice", async (t) => {
  const { db, server } = deliveryServer({ loseAnswers: true });
  t.after(() => server.close());
  const send = sendTo(await listen(server));

  await assert.rejects(send(change));
  assert.equal(received(db).length, 1);
  assert.equal((await send(change)).accepted, true);
  assert.equal(received(db).length, 1);
});

test("only an answer from the server counts", async (t) => {
  const impostors: Record<string, RequestListener> = {
    "a wifi login page": (_, response) => response.writeHead(200).end("<html>Welcome! Please log in.</html>"),
    "a cache with an old answer": (_, response) => response.end(JSON.stringify({ id: "other", accepted: true })),
    "a server with an error": (_, response) => response.writeHead(500).end(JSON.stringify({ error: "Oops" })),
    "a server that never answers": () => {},
  };
  for (const [name, listener] of Object.entries(impostors)) {
    const server = createServer(listener);
    t.after(() => server.closeAllConnections());
    t.after(() => server.close());
    await assert.rejects(sendTo(await listen(server), 200)(change), name);
  }
});
