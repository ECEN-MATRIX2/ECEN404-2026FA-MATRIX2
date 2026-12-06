import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
  useRef,
  useEffect,
} from "react";
import type { TelemetryV1 } from "../lib/telemetryValidation";
import {
  computeSessionSummaryFromSamples,
  createSession,
  insertSessionSample,
  finalizeSession,
} from "../db/sessions";

import { useAuth } from "../providers/AuthProvider";
import { GUEST_RIDE_OWNER } from "../lib/authMode";
import { initializeCloudRideQueue, recoverInterruptedRides, queueRide, queuePacket, endQueuedRide, localRidePackets } from "../db/cloudRideQueue";
import { syncCloudRides } from "../lib/cloudRides";
import { summarizeRide, type RideStatistics } from "../lib/rideSummary";

import { liveMotorPacket, motorLinkFresh } from "../lib/motorProtocol";
import { RideDetector, RIDE_IDLE_MS } from "../lib/rideDetection";
import { db } from "../db/database";

const MPH_TO_KPH = 1.60934;

function fahrenheitToCelsius(tempF: number): number {
  return ((tempF - 32) * 5) / 9;
}

type RideSession = {
  session_id: string;
  sessionStartTime: string;
  sessionEndTime: string | null;
  packetCount: number;
  statistics?: RideStatistics;
};

type RideSessionContextType = {
  storageError: string;
  syncStatus: string;
  retrySync: () => Promise<void>;
  isRideActive: boolean;
  currentRide: RideSession | null;
  lastCompletedRide: RideSession | null;
  startRide: () => void;
  stopRide: () => void;
  captureTelemetryForRide: (pkt: TelemetryV1) => void;
};

const RideSessionContext = createContext<RideSessionContextType | null>(null);

function buildSessionId(): string {
  const now = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 10);
  return `session_${now}_${random}`;
}

export function RideSessionProvider({ children }: { children: ReactNode }) {
  const [currentRide, setCurrentRide] = useState<RideSession | null>(null);
  const [lastCompletedRide, setLastCompletedRide] = useState<RideSession | null>(null);
  const { session } = useAuth();
  const userId = session?.user.id;
  const localOwnerId = userId ?? GUEST_RIDE_OWNER;
  const rideRef = useRef<RideSession | null>(null);
  const detector = useRef(new RideDetector());
  const pending = useRef<{ packet: TelemetryV1; at: number }[]>([]);
  const syncInProgress = useRef(false);
  const [syncStatus, setSyncStatus] = useState("");
  const [storageError, setStorageError] = useState("");
  const mounted = useRef(true);
  const activeOwner = useRef(userId);
  activeOwner.current = userId;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const retrySync = useCallback(async () => {
    if (!userId || syncInProgress.current) return;
    syncInProgress.current = true;
    setSyncStatus("Uploading saved rides...");
    try {
      await syncCloudRides(userId, () => mounted.current && activeOwner.current === userId);
      if (mounted.current && activeOwner.current === userId) setSyncStatus("Saved rides synced to cloud");
    } catch {
      if (mounted.current && activeOwner.current === userId) setSyncStatus("Cloud upload pending. Saved on this phone; retry when online.");
    } finally {
      syncInProgress.current = false;
    }
  }, [userId]);

  useEffect(() => {
    initializeCloudRideQueue();
    if (!rideRef.current) recoverInterruptedRides(localOwnerId);
    if (!userId) {
      setSyncStatus("Rides saved on this phone.");
      return;
    }
    void retrySync();
    const timer = setInterval(() => void retrySync(), 30000);
    return () => clearInterval(timer);
  }, [retrySync, userId, localOwnerId]);

  const startRideAt = useCallback((at = Date.now()) => {
    if (rideRef.current) return;
    initializeCloudRideQueue();
    const sessionId = buildSessionId();
    const sessionStartTime = new Date(at).toISOString();
    detector.current.lastActivity = Date.now();
    detector.current.lastPacket = Date.now();

    db.withTransactionSync(() => {
      createSession(sessionId, sessionStartTime, localOwnerId);
      queueRide({ id: sessionId, user_id: localOwnerId, started_at: sessionStartTime, ended_at: null });
    });

    const nextRide: RideSession = {
      session_id: sessionId,
      sessionStartTime,
      sessionEndTime: null,
      packetCount: 0,
    };
    rideRef.current = nextRide;
    setCurrentRide(nextRide);
    setStorageError("");
  }, [localOwnerId]);

  const startRide = useCallback(() => startRideAt(), [startRideAt]);

  const finishRide = useCallback((at = Date.now()) => {
    const endTime = new Date(at).toISOString();

    const prev = rideRef.current;
    if (!prev) return;
    const summary = computeSessionSummaryFromSamples(prev.session_id, prev.sessionStartTime, endTime);
    db.withTransactionSync(() => {
      finalizeSession(prev.session_id, endTime, summary);
      endQueuedRide(prev.session_id, endTime);
    });
    const finalizedRide = { ...prev, sessionEndTime: endTime, statistics: summarizeRide(localRidePackets(prev.session_id)) };
    rideRef.current = null;
    setCurrentRide(null);
    setLastCompletedRide(finalizedRide);
    setStorageError("");
    void retrySync();
  }, [retrySync]);

  const stopRide = useCallback(() => {
    finishRide();
    detector.current.suppressed = true;
    pending.current = [];
  }, [finishRide]);

  useEffect(() => {
    const timer = setInterval(() => {
      const d = detector.current;
      if (rideRef.current && Date.now() - d.lastActivity >= RIDE_IDLE_MS) {
        try {
          finishRide(Math.max(d.lastPacket, d.lastActivity));
          pending.current = [];
        } catch {
          setStorageError("Unable to finish saving this ride. Free space on your phone, then end the ride again.");
        }
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [finishRide]);

  const savePacket = useCallback((rawPacket: TelemetryV1, at: number) => {
    const pkt = liveMotorPacket(rawPacket, motorLinkFresh(rawPacket));
    const prev = rideRef.current;
    if (!prev) return;

    db.withTransactionSync(() => {
      insertSessionSample(prev.session_id, {
        ts_ms: pkt.ts_ms,
        pack_voltage_v: pkt.motor_vm_v,
        pack_current_a: pkt.curr_out_a ?? null,
        board_temp_c: pkt.board_temp_f == null ? null : fahrenheitToCelsius(pkt.board_temp_f),
        board_temp_f: pkt.board_temp_f ?? null,
        wheel_speed_kph: pkt.wheel_speed_mph === null ? null : pkt.wheel_speed_mph * MPH_TO_KPH,
        wheel_speed_mph: pkt.wheel_speed_mph,
        brake_active: pkt.brake_active ?? null,
        gnss_fix: pkt.gnss_fix ?? null,
        lat: pkt.lat ?? null,
        lng: pkt.lng ?? null,
        alt_m: pkt.alt_m ?? null,
        gnss_speed_kph: pkt.gnss_speed_kph ?? null,
        sats: pkt.sats ?? null,
        hdop: pkt.hdop ?? null,
        date: pkt.date ?? "",
        time_utc: pkt.time_utc ?? "",
        charging_state: pkt.motor_charging === true ? "charging" : pkt.wheel_speed_mph === null ? "unknown" : pkt.wheel_speed_mph > 0 ? "discharging" : "idle",
        fault_flags: [],
      });

      queuePacket(prev.session_id, prev.packetCount, rawPacket, new Date(at).toISOString());
    });
      const nextRide = { ...prev, packetCount: prev.packetCount + 1 };
      rideRef.current = nextRide;
      setCurrentRide(nextRide);
      setStorageError("");
  }, []);

  const captureTelemetryForRide = useCallback((pkt: TelemetryV1) => {
    try {
    const now = Date.now();
    if (rideRef.current && now - detector.current.lastActivity >= RIDE_IDLE_MS) {
      finishRide(Math.max(detector.current.lastPacket, detector.current.lastActivity));
      pending.current = [];
    }
    const detected = detector.current.observe(pkt, now);
    if (!rideRef.current) {
      pending.current = [...pending.current.filter(item => now - item.at <= 10_000), { packet: pkt, at: now }].slice(-200);
      if (!detected) return;
      startRideAt(pending.current[0].at);
      if (!rideRef.current) return;
      for (const item of pending.current) savePacket(item.packet, item.at);
      pending.current = [];
    } else savePacket(pkt, now);
    } catch {
      setStorageError("Ride recording could not save new readings. Free space on your phone. Previously saved readings are kept.");
    }
  }, [savePacket, startRideAt, finishRide]);

  const value = useMemo<RideSessionContextType>(
    () => ({
      storageError,
      syncStatus,
      retrySync,
      isRideActive: currentRide !== null,
      currentRide,
      lastCompletedRide,
      startRide,
      stopRide,
      captureTelemetryForRide,
    }),
    [captureTelemetryForRide, currentRide, lastCompletedRide, startRide, stopRide, syncStatus, retrySync, storageError]
  );

  return <RideSessionContext.Provider value={value}>{children}</RideSessionContext.Provider>;
}

export function useRideSession() {
  const ctx = useContext(RideSessionContext);
  if (!ctx) throw new Error("useRideSession must be used within RideSessionProvider");
  return ctx;
}
