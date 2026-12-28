import { DatabaseSync } from "node:sqlite";
import type { Database } from "../src/database.ts";

export function openNodeDatabase(path = ":memory:"): Database & { close(): void } {
  const db = new DatabaseSync(path);
  return {
    exec: (sql) => db.exec(sql),
    run: (sql, ...values) => void db.prepare(sql).run(...values),
    all: <Row>(sql: string, ...values: (string | number | null)[]) => db.prepare(sql).all(...values) as Row[],
    close: () => db.close(),
  };
}
