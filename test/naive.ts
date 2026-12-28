import { randomUUID } from "node:crypto";
import type { Database } from "../src/database.ts";
import { list, prepare, type Send, type Status } from "../src/queue.ts";
import type { App } from "./bad-day.ts";

type Row = { position: number; deliveryId: string; status: Status; madeAt: string };

const nextRow = (db: Database) =>
  db.all<Row>("SELECT position, delivery_id AS deliveryId, status, made_at AS madeAt FROM queue ORDER BY position LIMIT 1")[0];

const remove = (db: Database, { position }: Row) => db.run("DELETE FROM queue WHERE position = ?", position);

/**
 * The queue most people write first: two separate writes to mark a delivery, and a new id every time it sends.
 * `removeFirst` chooses which mistake it makes, to forget a change or to send it again.
 */
export const naive = ({ removeFirst }: { removeFirst: boolean }): App => ({
  prepare,
  list,
  mark(db, deliveryId, status) {
    db.run("UPDATE deliveries SET status = ? WHERE id = ?", status, deliveryId);
    db.run("INSERT INTO queue (delivery_id, status, made_at) VALUES (?, ?, ?)", deliveryId, status, new Date().toISOString());
  },
  async sendWaiting(db: Database, send: Send) {
    for (let row = nextRow(db); row; row = nextRow(db)) {
      if (removeFirst) remove(db, row);
      const answer = await send({ id: randomUUID(), ...row }).catch(() => null);
      if (!answer) return false;
      if (!removeFirst) remove(db, row);
    }
    return true;
  },
});
