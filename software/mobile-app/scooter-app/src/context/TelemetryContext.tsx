import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
} from "react";
import { useRideSession } from "./RideSessionContext";
import { BLE_RECEIVE_TIMEOUT_MS, liveMotorPacket, motorLinkFresh } from "../lib/motorProtocol";
import type { TelemetryV1 } from "../lib/telemetryValidation";

export type ConnectionState = "disconnected" | "connecting" | "connected";

export type LastMotorFault = { motorCode: number | null; throttleCode: number | null; espMs: number | null; receivedAt: number; vm: number | null; phase: number | null };

export type SharedTelemetryState = {
  lastMotorFault: LastMotorFault | null;
  motorAvailable: boolean;
  latest: TelemetryV1 | null;
  lastPacketReceivedAtMs: number | null;
  connectionState: ConnectionState;
  isStale: boolean;
  isTelemetryLost: boolean;
  linkHealthMessage: string;
  linkHealthTone: "ok" | "warn" | "bad";
  activeAlerts: string[];
  setConnectionState: (next: ConnectionState) => void;
  applyTelemetryPacket: (pkt: TelemetryV1) => void;
  markDisconnected: () => void;
  recomputeFreshness: (nowMs: number) => void;
};

type TelemetryContextType = {
  telemetryState: SharedTelemetryState;
};

const TelemetryContext = createContext<TelemetryContextType | null>(null);

function buildActiveAlerts(args: {
  latest: TelemetryV1 | null;
  isStale: boolean;
  isTelemetryLost: boolean;
  connectionState: ConnectionState;
}): string[] {
  const alerts: string[] = [];

  if (args.isStale && !args.isTelemetryLost) alerts.push("Motor data unavailable");
  if (args.isTelemetryLost) alerts.push("Telemetry lost");
  if (args.connectionState === "disconnected") alerts.push("Device disconnected");
  if (args.latest && motorLinkFresh(args.latest) && ((args.latest.motor_fault_code ?? args.latest.motor_fault ?? 0) !== 0 || (args.latest.throttle_fault_code ?? 0) !== 0)) alerts.push(`Motor/throttle fault: ${args.latest.motor_error_reason ?? "See motor status"}`);
  if (args.latest?.brake_active) alerts.push("Brake active");
  if (args.latest?.gnss_fix === false) alerts.push("No GNSS fix");

  return Array.from(new Set(alerts));
}

function buildLinkHealth(args: {
  connectionState: ConnectionState;
  isStale: boolean;
  isTelemetryLost: boolean;
}): { message: string; tone: "ok" | "warn" | "bad" } {
  if (args.connectionState === "disconnected") {
    return { message: "Device disconnected", tone: "bad" };
  }
  if (args.isTelemetryLost) {
    return { message: "Telemetry lost", tone: "bad" };
  }
  if (args.isStale) {
    return { message: "Motor data unavailable", tone: "warn" };
  }
  return { message: "Telemetry fresh", tone: "ok" };
}

export function TelemetryProvider({ children }: { children: ReactNode }) {
  const { captureTelemetryForRide } = useRideSession();
  const connectedAt = useRef<number | null>(null);
  const [rawLatest, setLatest] = useState<TelemetryV1 | null>(null);
  const [lastMotorFault, setLastMotorFault] = useState<LastMotorFault | null>(null);
  const [lastPacketReceivedAtMs, setLastPacketReceivedAtMs] = useState<number | null>(null);
  const [connectionState, setConnectionStateRaw] = useState<ConnectionState>("disconnected");
  const [isStale, setIsStale] = useState(false);
  const [motorExpired, setMotorExpired] = useState(true);
  const [isTelemetryLost, setIsTelemetryLost] = useState(false);
  // Keep stable hook order across Fast Refresh edits.
  const [_linkHealthMessageState] = useState("Device disconnected");
  const [_linkHealthToneState] = useState<"ok" | "warn" | "bad">("bad");
  const [_activeAlertsState] = useState<string[]>([]);

  const setConnectionState = useCallback(
    (next: ConnectionState) => {
      setConnectionStateRaw(next);
      connectedAt.current = next === "connected" ? Date.now() : null;
      if (next === "disconnected") {
        setLatest(null);
        setLastPacketReceivedAtMs(null);
        setIsStale(false);
        setMotorExpired(true);
        setIsTelemetryLost(true);
      } else if (lastPacketReceivedAtMs === null) {
        setIsTelemetryLost(false);
      }
    },
    [lastPacketReceivedAtMs]
  );

  const applyTelemetryPacket = useCallback(
    (pkt: TelemetryV1) => {
      const nowMs = Date.now();
      setLatest(pkt);
      if ((pkt.last_motor_fault_code ?? 0) !== 0 || (pkt.last_throttle_fault_code ?? 0) !== 0) {
        setLastMotorFault(previous => previous && previous.espMs === pkt.last_fault_esp_ms && previous.motorCode === pkt.last_motor_fault_code && previous.throttleCode === pkt.last_throttle_fault_code
          ? previous : { motorCode: pkt.last_motor_fault_code ?? null, throttleCode: pkt.last_throttle_fault_code ?? null,
            espMs: pkt.last_fault_esp_ms ?? null, receivedAt: nowMs, vm: pkt.fault_vm_v ?? null, phase: pkt.fault_phase_a ?? null });
      }
      setLastPacketReceivedAtMs(nowMs);
      setIsStale(!motorLinkFresh(pkt));
      setMotorExpired(!motorLinkFresh(pkt));
      setIsTelemetryLost(false);
      captureTelemetryForRide(pkt);
    },
    [captureTelemetryForRide]
  );

  const markDisconnected = useCallback(() => {
    connectedAt.current = null;
    setLatest(null);
    setLastPacketReceivedAtMs(null);
    setIsStale(false);
    setMotorExpired(true);
    setConnectionStateRaw("disconnected");
    setIsTelemetryLost(true);
  }, []);

  const recomputeFreshness = useCallback(
    (nowMs: number) => {
      if (lastPacketReceivedAtMs === null) {
        if (isStale) setIsStale(false);
        const nextIsTelemetryLost = connectionState === "disconnected" || (connectedAt.current !== null && nowMs - connectedAt.current >= BLE_RECEIVE_TIMEOUT_MS);
        if (isTelemetryLost !== nextIsTelemetryLost) {
          setIsTelemetryLost(nextIsTelemetryLost);
        }
        return;
      }

      const ageMs = nowMs - lastPacketReceivedAtMs;
      const nextIsTelemetryLost = ageMs >= BLE_RECEIVE_TIMEOUT_MS || connectionState === "disconnected";
      // motor_rx_age_ms describes the UART link when the ESP sampled it.
      // Keep that valid sample on screen between the ~1 Hz BLE packets. Adding
      // BLE transit/wait time to UART age made readings blank on every cycle.
      const nextIsStale = !motorLinkFresh(rawLatest) || nextIsTelemetryLost;
      setMotorExpired(!motorLinkFresh(rawLatest, ageMs));

      if (isStale !== nextIsStale) setIsStale(nextIsStale);
      if (isTelemetryLost !== nextIsTelemetryLost) setIsTelemetryLost(nextIsTelemetryLost);
    },
    [connectionState, isStale, isTelemetryLost, lastPacketReceivedAtMs, rawLatest]
  );

  useEffect(() => {
    const timer = setInterval(() => {
      recomputeFreshness(Date.now());
    }, 250);
    return () => clearInterval(timer);
  }, [recomputeFreshness]);

  // Polling only publishes freshness transitions, not a new clock value to
  // every screen. Incoming packets still update readings immediately.
  const motorAvailable = connectionState === "connected" && rawLatest !== null
    && lastPacketReceivedAtMs !== null && !motorExpired && !isTelemetryLost;
  const displayAvailable = connectionState === "connected" && !isStale && !isTelemetryLost;
  const latest = useMemo(() => rawLatest ? liveMotorPacket(rawLatest, displayAvailable) : null, [rawLatest, displayAvailable]);

  const linkHealth = useMemo(
    () =>
      buildLinkHealth({
        connectionState,
        isStale,
        isTelemetryLost,
      }),
    [connectionState, isStale, isTelemetryLost]
  );

  const activeAlerts = useMemo(
    () =>
      buildActiveAlerts({
        latest,
        isStale,
        isTelemetryLost,
        connectionState,
      }),
    [connectionState, isStale, isTelemetryLost, latest]
  );

  const telemetryState = useMemo<SharedTelemetryState>(
    () => ({
      latest,
      motorAvailable,
      lastMotorFault,
      lastPacketReceivedAtMs,
      connectionState,
      isStale,
      isTelemetryLost,
      linkHealthMessage: linkHealth.message,
      linkHealthTone: linkHealth.tone,
      activeAlerts,
      setConnectionState,
      applyTelemetryPacket,
      markDisconnected,
      recomputeFreshness,
    }),
    [
      activeAlerts,
      motorAvailable,
      lastMotorFault,
      applyTelemetryPacket,
      connectionState,
      isStale,
      isTelemetryLost,
      linkHealth,
      lastPacketReceivedAtMs,
      latest,
      markDisconnected,
      recomputeFreshness,
      setConnectionState,
    ]
  );

  const contextValue = useMemo(() => ({ telemetryState }), [telemetryState]);
  return (
    <TelemetryContext.Provider value={contextValue}>
      {children}
    </TelemetryContext.Provider>
  );
}

export function useTelemetry() {
  const ctx = useContext(TelemetryContext);
  if (!ctx) throw new Error("useTelemetry must be used within TelemetryProvider");
  return ctx;
}
