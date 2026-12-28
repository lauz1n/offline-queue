import Constants from "expo-constants";
import Storage from "expo-sqlite/kv-store";
import { createCourier } from "../courier.ts";
import { sendTo } from "../http.ts";
import { openPhoneDatabase } from "../phone-database.ts";
import { prepare, type Send } from "../queue.ts";
import { serverPort } from "../server-port.ts";

/** In development, the server runs on the computer that sends the app to the phone. */
function findServer(): string {
  const computer = Constants.expoConfig?.hostUri?.split(":")[0] ?? "localhost";
  return process.env.EXPO_PUBLIC_SERVER ?? `http://${computer}:${serverPort}`;
}

export const db = openPhoneDatabase("route.db");
prepare(db);

/** The switch on the screen, for trying the app without airplane mode. Closing the app doesn't switch it back on. */
export const signal = {
  isOn: () => Storage.getItemSync("signal") !== "off",
  turn: (isOn: boolean) => Storage.setItemSync("signal", isOn ? "on" : "off"),
};

const sendToServer = sendTo(findServer());
const send: Send = async (change) => {
  if (!signal.isOn()) throw new Error("The signal is switched off.");
  return sendToServer(change);
};

export const openCourier = (onChange: () => void) => createCourier({ db, send, onChange });
