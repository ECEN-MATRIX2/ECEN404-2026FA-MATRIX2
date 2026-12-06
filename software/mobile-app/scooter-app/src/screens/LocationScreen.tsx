import Screen from "../components/Screen";
import NavigationCard from "../components/NavigationCard";
import { useRideLocation } from "../hooks/useRideLocation";

export default function LocationScreen() {
  const location = useRideLocation();
  return (
    <Screen fullScreen showStatusBar={false}>
      <NavigationCard location={location} />
    </Screen>
  );
}
