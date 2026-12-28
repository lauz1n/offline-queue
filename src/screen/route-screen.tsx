import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "./colors.ts";
import { DeliveryCard } from "./delivery-card.tsx";
import { useRoute } from "./use-route.ts";

function summarize(waiting: number) {
  if (waiting === 0) return "Nothing is waiting to be sent";
  return waiting === 1 ? "1 change waiting to be sent" : `${waiting} changes waiting to be sent`;
}

export function RouteScreen() {
  const insets = useSafeAreaInsets();
  const { deliveries, hasSignal, mark, switchSignal, startOver } = useRoute();
  const waiting = deliveries.reduce((total, delivery) => total + delivery.waiting, 0);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          Today's route
        </Text>
        <Text accessibilityLiveRegion="polite" style={[styles.summary, waiting > 0 && styles.waiting]}>
          {summarize(waiting)}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.list}>
        {deliveries.map((delivery) => (
          <DeliveryCard key={delivery.id} delivery={delivery} onMark={mark} />
        ))}
        <Pressable accessibilityRole="button" onPress={startOver} style={styles.startOver}>
          <Text style={styles.startOverLabel}>Start over</Text>
        </Pressable>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.signal}>
          <Text style={styles.signalLabel}>Signal</Text>
          <Text style={styles.signalHint}>Switch it off to pretend there is none</Text>
        </View>
        <Switch
          accessibilityLabel="Signal"
          value={hasSignal}
          onValueChange={switchSignal}
          trackColor={{ true: colors.accent, false: colors.line }}
          thumbColor={colors.card}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: colors.background, flex: 1 },
  header: { padding: 20, paddingBottom: 12 },
  title: { color: colors.text, fontSize: 28, fontWeight: "700" },
  summary: { color: colors.quiet, fontSize: 16, marginTop: 4 },
  waiting: { color: colors.waiting, fontWeight: "600" },
  list: { gap: 12, padding: 20, paddingTop: 4 },
  startOver: { alignItems: "center", justifyContent: "center", minHeight: 48 },
  startOverLabel: { color: colors.quiet, fontSize: 15, textDecorationLine: "underline" },
  footer: {
    alignItems: "center",
    backgroundColor: colors.card,
    borderTopColor: colors.line,
    borderTopWidth: 1,
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  signal: { flex: 1 },
  signalLabel: { color: colors.text, fontSize: 16, fontWeight: "600" },
  signalHint: { color: colors.quiet, fontSize: 13, marginTop: 2 },
});
