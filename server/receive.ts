import { transaction, type Database } from "../src/database.ts";
import type { Answer, Change } from "../src/queue.ts";
import { cancelledLater, route } from "../src/route.ts";

export type Received = Change & { refused: string | null };

export function prepareServer(db: Database) {
  transaction(db, () => {
    db.exec(`
      CREATE TABLE deliveries (id TEXT PRIMARY KEY, address TEXT NOT NULL, status TEXT);
      CREATE TABLE changes (
        position INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        delivery_id TEXT NOT NULL,
        status TEXT NOT NULL,
        made_at TEXT NOT NULL,
        refused TEXT
      );
    `);
    for (const { id, address } of route) {
      const status = id === cancelledLater ? "cancelled" : null;
      db.run("INSERT INTO deliveries (id, address, status) VALUES (?, ?, ?)", id, address, status);
    }
  });
}

function findProblem(db: Database, { deliveryId }: Change): string | null {
  const [delivery] = db.all<{ status: string | null }>("SELECT status FROM deliveries WHERE id = ?", deliveryId);
  if (!delivery) return "This delivery isn't on the list.";
  return delivery.status === "cancelled" ? "The customer cancelled this delivery." : null;
}

const toAnswer = (refused: string | null): Answer =>
  refused === null ? { accepted: true } : { accepted: false, reason: refused };

/** The id is saved with the change. When it comes again, the first answer is repeated and nothing else happens. */
export function receive(db: Database, change: Change): Answer & { repeated: boolean } {
  return transaction(db, () => {
    const [known] = db.all<{ refused: string | null }>("SELECT refused FROM changes WHERE id = ?", change.id);
    if (known) return { ...toAnswer(known.refused), repeated: true };

    const { id, deliveryId, status, madeAt } = change;
    const refused = findProblem(db, change);
    db.run(
      "INSERT INTO changes (id, delivery_id, status, made_at, refused) VALUES (?, ?, ?, ?, ?)",
      id,
      deliveryId,
      status,
      madeAt,
      refused,
    );
    if (refused === null) db.run("UPDATE deliveries SET status = ? WHERE id = ?", status, deliveryId);
    return { ...toAnswer(refused), repeated: false };
  });
}

export const received = (db: Database): Received[] =>
  db.all("SELECT id, delivery_id AS deliveryId, status, made_at AS madeAt, refused FROM changes ORDER BY position");
