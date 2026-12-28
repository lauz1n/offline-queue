import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import type { createCourier } from "../courier.ts";
import { list, mark, startOver, type Status } from "../queue.ts";
import { db, openCourier, signal } from "./phone.ts";

export function useRoute() {
  const [deliveries, setDeliveries] = useState(() => list(db));
  const [hasSignal, setHasSignal] = useState(signal.isOn);
  const courier = useRef<ReturnType<typeof createCourier>>(null);

  const refresh = () => setDeliveries(list(db));

  useEffect(() => {
    const opened = openCourier(refresh);
    courier.current = opened;
    opened.go();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") opened.go();
    });
    return () => {
      listener.remove();
      opened.stop();
    };
  }, []);

  return {
    deliveries,
    hasSignal,
    mark(deliveryId: string, status: Status) {
      mark(db, deliveryId, status);
      refresh();
      courier.current?.go();
    },
    switchSignal(isOn: boolean) {
      signal.turn(isOn);
      setHasSignal(isOn);
      if (isOn) courier.current?.go();
    },
    startOver() {
      startOver(db);
      refresh();
    },
  };
}
