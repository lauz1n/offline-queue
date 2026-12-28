import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Delivery, Status } from "../queue.ts";
import { colors } from "./colors.ts";

const choices: { status: Status; label: string }[] = [
  { status: "delivered", label: "Delivered" },
  { status: "nobody-home", label: "Nobody home" },
];

function describe({ status, waiting, refused }: Delivery) {
  if (refused) return { text: `Not accepted. ${refused}`, color: colors.refused };
  if (waiting) return { text: "Saved on this phone, waiting to be sent", color: colors.waiting };
  if (status) return { text: "Sent", color: colors.sent };
  return { text: "To do", color: colors.quiet };
}

type Props = { delivery: Delivery; onMark: (deliveryId: string, status: Status) => void };

export function DeliveryCard({ delivery, onMark }: Props) {
  const { text, color } = describe(delivery);
  return (
    <View style={styles.card}>
      <Text style={styles.address}>{delivery.address}</Text>
      <Text style={[styles.situation, { color }]}>{text}</Text>
      {!delivery.refused && (
        <View style={styles.choices}>
          {choices.map(({ status, label }) => {
            const isChosen = delivery.status === status;
            return (
              <Pressable
                key={status}
                accessibilityRole="button"
                accessibilityLabel={`${label}, ${delivery.address}`}
                accessibilityState={{ selected: isChosen }}
                disabled={isChosen}
                onPress={() => onMark(delivery.id, status)}
                style={({ pressed }) => [styles.choice, isChosen && styles.chosen, pressed && styles.pressed]}
              >
                <Text style={[styles.label, isChosen && styles.chosenLabel]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.line,
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  address: { color: colors.text, fontSize: 17, fontWeight: "600" },
  situation: { fontSize: 14, lineHeight: 20, marginTop: 4 },
  choices: { flexDirection: "row", gap: 8, marginTop: 12 },
  choice: {
    alignItems: "center",
    borderColor: colors.line,
    borderRadius: 10,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    minHeight: 48,
  },
  chosen: { backgroundColor: colors.accent, borderColor: colors.accent },
  pressed: { opacity: 0.6 },
  label: { color: colors.text, fontSize: 15, fontWeight: "500" },
  chosenLabel: { color: colors.card },
});
