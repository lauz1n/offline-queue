import { openNodeDatabase } from "../server/node-database.ts";
import { prepareServer, receive, received, type Received } from "../server/receive.ts";
import type { Database } from "../src/database.ts";
import type { Delivery, Send, Status } from "../src/queue.ts";

export type App = {
  prepare(db: Database): void;
  list(db: Database): Delivery[];
  mark(db: Database, deliveryId: string, status: Status): void;
  sendWaiting(db: Database, send: Send): Promise<boolean>;
};

type NetworkFailure = "no-signal" | "answer-lost" | "app-dies-before-sending" | "app-dies-before-the-answer";
const networkFailures: NetworkFailure[] = [
  "no-signal",
  "answer-lost",
  "app-dies-before-sending",
  "app-dies-before-the-answer",
];

export type Trouble = { dieAtStep: number; network?: { request: number; failure: NetworkFailure } };
export type Day = { server: Received[]; phone: Delivery[]; steps: number; requests: number };

class AppDied extends Error {}

let daysLived = 0;

/** Goes to "oak" twice, so the order matters, and to "birch", which only the server knows is cancelled. */
export const work: { deliveryId: string; status: Status; sendAfter?: true }[] = [
  { deliveryId: "oak", status: "nobody-home" },
  { deliveryId: "elm", status: "delivered" },
  { deliveryId: "oak", status: "delivered", sendAfter: true },
  { deliveryId: "birch", status: "delivered" },
  { deliveryId: "pine", status: "nobody-home", sendAfter: true },
];

/**
 * Lives one work day with one app death and one network failure at the exact points given. When the app dies, the
 * person opens it again, looks at the screen and redoes only what the screen doesn't show.
 *
 * The phone's storage is a SQLite database in memory. It lives while `storage` is open, so what the app saved survives
 * its death, and what it left halfway is undone, as in a file.
 */
export async function liveDay(app: App, { dieAtStep, network }: Trouble): Promise<Day> {
  const phonePath = `file:phone-${daysLived++}?mode=memory&cache=shared`;
  const storage = openNodeDatabase(phonePath);
  const serverDb = openNodeDatabase();
  prepareServer(serverDb);

  let steps = 0;
  let requests = 0;
  let isDead = false;
  let phone: ReturnType<typeof openNodeDatabase>;

  const die = (): never => {
    isDead = true;
    throw new AppDied();
  };
  const step = <Result>(work: () => Result): Result => {
    if (isDead || steps === dieAtStep) {
      steps++;
      die();
    }
    steps++;
    return work();
  };

  const db: Database = {
    exec: (sql) => step(() => phone.exec(sql)),
    run: (sql, ...values) => step(() => phone.run(sql, ...values)),
    all: (sql, ...values) => step(() => phone.all(sql, ...values)),
  };

  const send: Send = async (change) => {
    const failure = ++requests === network?.request ? network.failure : null;
    if (failure === "app-dies-before-sending") die();
    if (failure === "no-signal") throw new Error("no signal");
    const answer = receive(serverDb, change);
    if (failure === "app-dies-before-the-answer") die();
    if (failure === "answer-lost") throw new Error("answer lost");
    return answer;
  };

  const open = async () => {
    isDead = false;
    phone = openNodeDatabase(phonePath);
    await survives(() => app.prepare(db));
  };

  /** Runs one thing on the phone. Returns false when the app died during it, after opening the app again. */
  const survives = async (action: () => unknown): Promise<boolean> => {
    try {
      await action();
    } catch (error) {
      if (!(error instanceof AppDied)) throw error;
    }
    if (!isDead) return true;
    phone.close();
    await open();
    return false;
  };

  const shown = (deliveryId: string) => app.list(phone).find(({ id }) => id === deliveryId)?.status;

  await open();
  for (const { deliveryId, status, sendAfter } of work) {
    const isDone = await survives(() => app.mark(db, deliveryId, status));
    if (!isDone && shown(deliveryId) !== status) await survives(() => app.mark(db, deliveryId, status));
    if (sendAfter) await survives(() => app.sendWaiting(db, send));
  }

  let isEmpty = false;
  while (!isEmpty) await survives(async () => (isEmpty = await app.sendWaiting(db, send)));

  const day = { server: received(serverDb), phone: app.list(phone!), steps, requests };
  for (const database of [phone!, storage, serverDb]) database.close();
  return day;
}

/** Every point where the app can die, combined with every way each request can fail. */
export async function everyTrouble(app: App): Promise<Trouble[]> {
  const { steps, requests } = await liveDay(app, { dieAtStep: Infinity });
  const deaths = [Infinity, ...Array(steps).keys()];
  const networks = [
    undefined,
    ...[...Array(requests).keys()].flatMap((index) =>
      networkFailures.map((failure) => ({ request: index + 1, failure })),
    ),
  ];
  return deaths.flatMap((dieAtStep) => networks.map((network) => ({ dieAtStep, network })));
}

export async function liveEveryDay(app: App) {
  const days: { trouble: Trouble; day: Day }[] = [];
  for (const trouble of await everyTrouble(app)) days.push({ trouble, day: await liveDay(app, trouble) });
  return days;
}

export function compare({ server }: Day) {
  const expected = work.map(({ deliveryId, status }) => `${deliveryId} ${status}`);
  const arrived = server.map(({ deliveryId, status }) => `${deliveryId} ${status}`);
  return {
    lost: expected.some((change) => !arrived.includes(change)),
    repeated: new Set(arrived).size < arrived.length,
    inOrder: arrived.join() === expected.join(),
  };
}
