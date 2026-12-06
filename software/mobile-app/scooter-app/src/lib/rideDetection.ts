import { motorLinkFresh } from './motorProtocol';
import type { TelemetryV1 } from './telemetryValidation';

export const RIDE_IDLE_MS = 180_000;
export function rideLocation(packet: TelemetryV1) {
  return packet.gnss_fix === true && typeof packet.lat === 'number' && typeof packet.lng === 'number'
    && Number.isFinite(packet.lat) && Number.isFinite(packet.lng)
    && Math.abs(packet.lat) <= 90 && Math.abs(packet.lng) <= 180
    ? { lat: packet.lat, lng: packet.lng } : null;
}

// Receipt time is used because the scooter clock can reset on reconnect.
export class RideDetector {
  private since: number | null = null;
  private previous: { lat: number; lng: number; at: number } | null = null;
  lastActivity = 0;
  lastPacket = 0;
  suppressed = false;

  observe(packet: TelemetryV1, now: number) {
    if (now - this.lastPacket > 10_000) { this.since = null; this.previous = null; }
    this.lastPacket = now;
    const location = rideLocation(packet);
    let gpsMoving = false;
    if (location && this.previous) {
      const dt = (now - this.previous.at) / 1000;
      const dy = (location.lat - this.previous.lat) * 111_195;
      const dx = (location.lng - this.previous.lng) * 111_195 * Math.cos(location.lat * Math.PI / 180);
      const distance = Math.hypot(dx, dy);
      gpsMoving = dt >= 1 && dt <= 10 && distance >= 5 && distance / dt >= 1.5 && distance / dt <= 35;
    }
    if (location && (!this.previous || now - this.previous.at >= 2000)) this.previous = { ...location, at: now };
    const moving = (motorLinkFresh(packet) && packet.wheel_speed_mph !== null && packet.wheel_speed_mph >= 1.5) || (location !== null && (packet.gnss_speed_kph ?? 0) >= 5) || gpsMoving;
    const motorActive = motorLinkFresh(packet) && packet.motor_vm_v !== null && packet.motor_vm_v >= 10 && packet.motor_charging !== true
      && (packet.motor_running === true || Math.abs(packet.curr_out_a ?? 0) >= 1);
    const active = moving || motorActive;
    if (!active) { this.since = null; this.suppressed = false; return false; }
    this.lastActivity = now;
    if (this.since === null) this.since = now;
    return !this.suppressed && now - this.since >= (moving ? 2000 : 5000);
  }
}
