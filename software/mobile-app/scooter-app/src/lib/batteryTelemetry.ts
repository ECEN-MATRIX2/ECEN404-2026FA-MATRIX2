import type { TelemetryV1 } from './telemetryValidation';

type BatteryMetadata = Pick<TelemetryV1, 'battery_estimate_demo' | 'motor_simulated'>;

// The ESP forwards NIU2 socCentiPercent / 100 as battery_percent. Its
// DEMO_SOC bit becomes battery_estimate_demo; absence is not proof of MCU SOC.
export function batteryPresentation(packet: BatteryMetadata | null | undefined) {
  if (packet?.battery_estimate_demo === true) return {
    kind: 'demo' as const,
    title: 'Battery %', description: 'Bench estimate: 30-42 V = 0-100%',
    accessibilityLabel: 'Bench battery percentage estimate',
    idleLabel: 'Voltage-based estimate', fullLabel: 'Bench estimate at 100%', unavailableLabel: 'Estimate unavailable',
  };
  if (packet?.motor_simulated === true) return {
    kind: 'simulated' as const,
    title: 'Battery %', description: 'Simulated battery telemetry',
    accessibilityLabel: 'Simulated battery percentage',
    idleLabel: 'Simulated reading', fullLabel: 'Simulated reading at 100%', unavailableLabel: 'Reading unavailable',
  };
  if (packet?.battery_estimate_demo === false) return {
    kind: 'mcu' as const,
    title: 'Battery %', description: 'Reported by MCU over UART',
    accessibilityLabel: 'MCU-reported battery percentage',
    idleLabel: 'MCU-reported percentage', fullLabel: 'Battery at 100%', unavailableLabel: 'Battery unavailable',
  };
  return {
    kind: 'unknown' as const,
    title: 'Battery %', description: 'Reported percentage · source unconfirmed',
    accessibilityLabel: 'Battery percentage, source unconfirmed',
    idleLabel: 'Source unconfirmed', fullLabel: 'Reported percentage at 100%', unavailableLabel: 'Battery unavailable',
  };
}
