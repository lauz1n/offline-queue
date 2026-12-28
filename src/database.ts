export type Value = string | number | null;

/** The same SQL runs on expo-sqlite in the phone and on node:sqlite in the tests and in the server. */
export type Database = {
  exec(sql: string): void;
  run(sql: string, ...values: Value[]): void;
  all<Row>(sql: string, ...values: Value[]): Row[];
};

export function transaction<Result>(db: Database, work: () => Result): Result {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
