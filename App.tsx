import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { RouteScreen } from "./src/screen/route-screen.tsx";

export default function App() {
  return (
    <SafeAreaProvider>
      <RouteScreen />
      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}
