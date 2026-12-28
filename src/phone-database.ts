import { openDatabaseSync } from "expo-sqlite";
import type { Database } from "./database.ts";

export function openPhoneDatabase(name: string): Database {
  const db = openDatabaseSync(name);
  return {
    exec: (sql) => db.execSync(sql),
    run: (sql, ...values) => void db.runSync(sql, values),
    all: (sql, ...values) => db.getAllSync(sql, values),
  };
}
