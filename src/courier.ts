import type { Database } from "./database.ts";
import { sendWaiting, type Send } from "./queue.ts";

const longestDelay = 60_000;

export const retryDelay = (failures: number) => Math.min(1000 * 2 ** failures, longestDelay);

/**
 * Tries to send and, while something waits, tries again later. It never asks the phone if there is signal: a phone can
 * show full bars and still not reach the server, so the only real test is to send.
 */
export function createCourier({ db, send, onChange }: { db: Database; send: Send; onChange: () => void }) {
  let trip: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let stopped = false;

  /** The server answered, so the next failure starts from the shortest wait again. */
  function arrived() {
    failures = 0;
    onChange();
  }

  async function travel() {
    clearTimeout(timer);
    const isEmpty = await sendWaiting(db, send, arrived);
    if (isEmpty || stopped) return;
    timer = setTimeout(go, retryDelay(++failures));
  }

  /** Two trips at once would send the same change twice, so a second call joins the one on the road. */
  function go(): Promise<void> {
    trip ??= travel().finally(() => (trip = null));
    return trip;
  }

  function stop() {
    stopped = true;
    clearTimeout(timer);
  }

  return { go, stop };
}
