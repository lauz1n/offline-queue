import { createServer, type IncomingMessage } from "node:http";
import type { Database } from "../src/database.ts";
import type { Change } from "../src/queue.ts";
import { receive, received } from "./receive.ts";

async function readBody(request: IncomingMessage): Promise<Change> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString());
}

/** With `loseAnswers`, the server saves each new change and cuts the connection before it answers. */
export function createDeliveryServer(db: Database, { loseAnswers = false, log = (_line: string) => {} } = {}) {
  return createServer(async (request, response) => {
    const reply = (status: number, body: unknown) =>
      response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));

    if (request.method === "GET" && request.url === "/changes") return reply(200, received(db));
    if (request.method !== "POST" || request.url !== "/changes") return reply(404, { error: "Not found" });

    try {
      const change = await readBody(request);
      const { repeated, ...answer } = receive(db, change);
      const outcome = repeated ? "repeated, ignored" : answer.accepted ? "saved" : `refused: ${answer.reason}`;
      log(`${change.deliveryId.padEnd(6)} ${change.status.padEnd(12)} ${outcome}`);

      if (loseAnswers && !repeated) return request.socket.destroy();
      reply(200, { id: change.id, ...answer });
    } catch {
      reply(400, { error: "This isn't a change." });
    }
  });
}
