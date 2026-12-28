import { transaction, type Database } from "./database.ts";
import { route } from "./route.ts";

export type Status = "delivered" | "nobody-home";
export type Change = { id: string; deliveryId: string; status: Status; madeAt: string };
export type Answer = { accepted: true } | { accepted: false; reason: string };
export type Send = (change: Change) => Promise<Answer>;

export type Delivery = {
  id: string;
  address: string;
  status: Status | null;
  waiting: number;
  refused: string | null;
};

export function prepare(db: Database) {
  transaction(db, () => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS deliveries (
        id TEXT PRIMARY KEY,
        address TEXT NOT NULL,
        status TEXT
      );
      CREATE TABLE IF NOT EXISTS queue (
        position INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE DEFAULT (lower(hex(randomblob(16)))),
        delivery_id TEXT NOT NULL,
        status TEXT NOT NULL,
        made_at TEXT NOT NULL,
        refused TEXT
      );
    `);
    for (const { id, address } of route) {
      db.run("INSERT OR IGNORE INTO deliveries (id, address) VALUES (?, ?)", id, address);
    }
  });
}

/** The screen and the queue change together. If the app dies halfway, neither did, and the person sees it isn't done. */
export function mark(db: Database, deliveryId: string, status: Status) {
  transaction(db, () => {
    db.run("UPDATE deliveries SET status = ? WHERE id = ?", status, deliveryId);
    db.run(
      "INSERT INTO queue (delivery_id, status, made_at) VALUES (?, ?, ?)",
      deliveryId,
      status,
      new Date().toISOString(),
    );
  });
}

export function list(db: Database): Delivery[] {
  return db.all<Delivery>(`
    SELECT id, address, status,
      (SELECT count(*) FROM queue WHERE delivery_id = deliveries.id AND refused IS NULL) AS waiting,
      (SELECT refused FROM queue WHERE delivery_id = deliveries.id AND refused IS NOT NULL LIMIT 1) AS refused
    FROM deliveries ORDER BY rowid
  `);
}

function nextWaiting(db: Database): Change | undefined {
  const [change] = db.all<Change>(`
    SELECT id, delivery_id AS deliveryId, status, made_at AS madeAt
    FROM queue WHERE refused IS NULL ORDER BY position LIMIT 1
  `);
  return change;
}

/** A change leaves the queue only after the server answers. Until then it's sent again, with the same id. */
function settle(db: Database, { id }: Change, answer: Answer) {
  if (answer.accepted) db.run("DELETE FROM queue WHERE id = ?", id);
  else db.run("UPDATE queue SET refused = ? WHERE id = ?", answer.reason, id);
}

/**
 * Sends one change at a time, oldest first, and stops at the first one without an answer, so changes never arrive out
 * of order. Returns true when nothing is waiting anymore.
 */
export async function sendWaiting(db: Database, send: Send, onSettled: () => void = () => {}): Promise<boolean> {
  for (let change = nextWaiting(db); change; change = nextWaiting(db)) {
    const answer = await send(change).catch(() => null);
    if (!answer) return false;
    settle(db, change, answer);
    onSettled();
  }
  return true;
}

export function startOver(db: Database) {
  transaction(db, () => {
    db.run("DELETE FROM queue");
    db.run("UPDATE deliveries SET status = NULL");
  });
}
