import { motorLinkFresh } from './motorProtocol';
import { rideLocation } from './rideDetection';
import { isTelemetryV1, type TelemetryV1 } from './telemetryValidation';

export type RideStatistics = {
  packet_count: number;
  avg_speed_mph: number | null;
  min_speed_mph: number | null;
  max_speed_mph: number | null;
  avg_battery_percent: number | null;
  min_battery_percent: number | null;
  max_battery_percent: number | null;
  start_battery_percent: number | null;
  end_battery_percent: number | null;
  battery_is_estimated: boolean;
};

// Arithmetic mean of received samples, including zero speeds. Packet order is
// receipt order: device uptime can reset and is not a wall-clock timestamp.
export function summarizeRide(packets: TelemetryV1[]): RideStatistics {
  const valid = packets.filter(isTelemetryV1);
  let speedSum = 0, batterySum = 0, speedCount = 0, batteryCount = 0;
  let minSpeed = Infinity, maxSpeed = -Infinity;
  let minBattery = Infinity, maxBattery = -Infinity;
  for (const packet of valid) {
    if (!motorLinkFresh(packet)) continue;
    if (packet.wheel_speed_mph !== null) {
    speedCount++;
    speedSum += packet.wheel_speed_mph;

    minSpeed = Math.min(minSpeed, packet.wheel_speed_mph);
    maxSpeed = Math.max(maxSpeed, packet.wheel_speed_mph);
    }
    if (packet.battery_percent !== null) {
    batteryCount++;
    batterySum += packet.battery_percent;
    minBattery = Math.min(minBattery, packet.battery_percent);
    maxBattery = Math.max(maxBattery, packet.battery_percent);
    }
  }
  const count = valid.length;
  return {
    packet_count: count,
    avg_speed_mph: speedCount ? speedSum / speedCount : null,
    min_speed_mph: speedCount ? minSpeed : null,
    max_speed_mph: speedCount ? maxSpeed : null,
    avg_battery_percent: batteryCount ? batterySum / batteryCount : null,
    min_battery_percent: batteryCount ? minBattery : null,
    max_battery_percent: batteryCount ? maxBattery : null,
    start_battery_percent: valid[0] && motorLinkFresh(valid[0]) ? valid[0].battery_percent : null,
    end_battery_percent: valid[count - 1] && motorLinkFresh(valid[count - 1]) ? valid[count - 1].battery_percent : null,
    battery_is_estimated: valid.some(p => p.battery_estimate_demo === true),
  };
}

export function rideEndpoints(packets: TelemetryV1[]) {
  const locations = packets.map(rideLocation).filter(location => location !== null);
  return { start_location: locations[0] ?? null, end_location: locations[locations.length - 1] ?? null };
}
export function formatRideDuration(start: string, end: string | null, now = Date.now()) {
  const seconds = Math.max(0, Math.floor(((end ? Date.parse(end) : now) - Date.parse(start)) / 1000));
  return `${Math.floor(seconds / 3600).toString().padStart(2, '0')}:${Math.floor(seconds / 60 % 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
}
