# offline-queue

A phone app that works with no signal. A driver marks a delivery in a basement, the phone saves it, and the server gets
it when the signal comes back. Nothing is lost, and nothing is saved twice.

Built with React Native, Expo, SQLite and TypeScript. The streets and the deliveries are invented.

<p align="center">
  <img src="docs/demo.webp" width="300" alt="With the signal off, three deliveries are marked. The app is closed and opened again, and the three are still there. With the signal back, two are sent and one is refused because the customer cancelled it." />
</p>

## How it works

```mermaid
flowchart TD
  tap["Driver marks<br/>a delivery"] --> save["Save it and queue it<br/>in one write"]
  save --> send["Send the oldest<br/>change"]
  send --> answer(["Server answered?"])
  answer -- "no, try later<br/>with the same id" --> send
  answer -- yes --> accepted(["Accepted?"])
  accepted -- yes --> remove["Leaves the queue"]
  accepted -- no --> show["Driver sees why"]

  style save fill:#2f5fd0,color:#fff,stroke:#2f5fd0
```

| What goes wrong                                       | What the app does                                                                                            | Where                                        |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| The app closes while it saves                         | The delivery and its place in the queue are one transaction. Both are saved, or the screen shows neither.    | [src/queue.ts](src/queue.ts)                 |
| The server saves the change, but the answer gets lost | The phone sends it again with the same id. The server knows that id and only repeats its answer.             | [server/receive.ts](server/receive.ts)       |
| The driver corrects a delivery before it was sent     | Changes go one at a time, oldest first. When one gets no answer, the ones behind it wait.                    | [src/queue.ts](src/queue.ts)                 |
| The customer cancelled, and the driver didn't know    | The server refuses that change. The driver sees the reason, and the rest of the queue goes on.               | [src/queue.ts](src/queue.ts)                 |
| The phone shows full bars, but there is no internet   | The app never trusts the signal icon. It tries to send, and waits longer after each failure, up to a minute. | [src/courier.ts](src/courier.ts)             |
| A hotel wifi answers everything with its login page   | Only an answer that repeats the id of the change counts.                                                     | [src/http.ts](src/http.ts)                   |

## The test

The test lives the same work day again and again. In each one the app closes at a different point, and a different
request fails: no signal, a lost answer, or the app closing before or after the server saved. Then the driver opens the
app, looks at the screen and carries on.

Two simpler queues go through the same days, to show that the failures are real.

| Queue                                   | Days | Lost a change | Repeated a change |
| --------------------------------------- | ---: | ------------: | ----------------: |
| This one                                |  882 |         **0** |             **0** |
| Simple, removes a change before sending |  672 |           374 |                 0 |
| Simple, removes a change after sending  |  672 |           105 |               353 |

The simple ones have fewer days because they have fewer steps where the app can close.

The phone uses `expo-sqlite` and the test uses the SQLite inside Node, with the same SQL. See
[test/bad-day.ts](test/bad-day.ts).

## Run the test

You need Node 24. There is nothing to install, and no phone or account.

```sh
npm test
```

## Try it on a phone

You need [Expo Go](https://expo.dev/go) on an Android phone, on the same wifi as the computer.

```sh
npm install
npm run server
npm start
```

Run the last two in separate terminals, and scan the code that `npm start` shows. Then:

1. Switch **Signal** off and mark some deliveries, 41 Birch Avenue too.
2. Close the app and open it again. The deliveries are still there, waiting.
3. Switch **Signal** on and look at the server's terminal. Birch was cancelled, so the server refuses it.

To see the lost answer, start the server with `npm run server -- --lose-answers`. It saves each change, cuts the
connection before it answers, and ignores the copy that comes next.

If the phone can't find the server, set `EXPO_PUBLIC_SERVER` to its address, such as `http://192.168.0.10:4000`, before
`npm start`.

The same test was done on an Android emulator in airplane mode, with the server losing its first answers: four changes
marked, the app killed and opened again with no signal, and then the signal back. The server saved the four, once each
and in order.

## Limits

- It sends only while the app is open. After the signal comes back, it can take up to a minute to try again.
- If the server keeps failing on one change, the ones behind it wait. A real app needs a way to set it aside.
- If two people change the same delivery, the last change to arrive wins.
- The server keeps everything in memory and has no login. It's there to show what arrives.
- It was tested on an Android emulator, not on an iPhone.
