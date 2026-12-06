import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import { useRideSession } from '../context/RideSessionContext';
import { formatRideDuration } from '../lib/rideSummary';
import { dashboardTheme as c } from '../styles/theme';

export default function RideRecorder({ connected }: { connected: boolean }) {
  const { isRideActive, currentRide, startRide, stopRide, storageError } = useRideSession();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!isRideActive) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isRideActive]);
  function toggleRide() {
    try { if (isRideActive) stopRide(); else startRide(); }
    catch { Alert.alert('Recording failed', 'Unable to save the ride on this phone. Please try again.'); }
  }
  return <View style={{ padding: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 22, gap: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Icon name="record-circle-outline" size={22} color={c.accent} />
      <Text style={{ color: c.text, fontWeight: '700', fontSize: 16 }}>Ride recording</Text>
    </View>
    {!!storageError && <Text accessibilityRole="alert" style={{ color: '#B42338' }}>{storageError}</Text>}
    <Pressable accessibilityRole="button" disabled={!isRideActive && !connected} onPress={toggleRide}
      style={{ padding: 14, alignItems: 'center', backgroundColor: c.accent, borderRadius: 14, opacity: !isRideActive && !connected ? 0.45 : 1 }}>
      <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{isRideActive ? 'End Ride' : 'Start Ride'}</Text>
    </Pressable>
    {currentRide && <Text style={{ color: c.muted }}>Recording · {formatRideDuration(currentRide.sessionStartTime, null, now)} · {currentRide.packetCount} samples saved</Text>}
    {!isRideActive && <Text style={{ color: c.muted, lineHeight: 19 }}>Recording starts automatically with sustained movement or motor activity and ends after 3 minutes idle. Keep the app running.</Text>}
    {!connected && !isRideActive && <Text style={{ color: c.muted }}>Connect your scooter to start recording.</Text>}
    <Text style={{ color: c.muted, fontSize: 12 }}>Find your saved rides in Diagnostics.</Text>
  </View>;
}
