import { parseArgs } from "node:util";
import { serverPort } from "../src/server-port.ts";
import { openNodeDatabase } from "./node-database.ts";
import { prepareServer } from "./receive.ts";
import { createDeliveryServer } from "./server.ts";

const { values } = parseArgs({ options: { "lose-answers": { type: "boolean", default: false } } });

const db = openNodeDatabase();
prepareServer(db);

const log = (line: string) => console.log(`${new Date().toLocaleTimeString("en-GB")}  ${line}`);

createDeliveryServer(db, { loseAnswers: values["lose-answers"], log }).listen(serverPort, () => {
  console.log(`Waiting for deliveries on port ${serverPort}.`);
  if (values["lose-answers"]) console.log("The first answer to every change will be lost on purpose.");
});
