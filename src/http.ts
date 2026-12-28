import type { Answer, Send } from "./queue.ts";

/**
 * Only an answer that repeats the id of the change counts. A hotel wifi also answers 200 to everything, with its login
 * page, and trusting that would delete a change that never arrived.
 */
export function sendTo(server: string, timeout = 10_000): Send {
  return async (change) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(`${server}/changes`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(change),
        signal: controller.signal,
      });
      const answer: Answer & { id: string } = await response.json();
      if (answer.id !== change.id) throw new Error("The answer didn't come from the server.");
      return answer;
    } finally {
      clearTimeout(timer);
    }
  };
}
