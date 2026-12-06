import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from "react";
import { PermissionsAndroid, Platform } from "react-native";
import { BleManager, Device } from "react-native-ble-plx";
import { Buffer } from "buffer";
import type { Subscription } from "react-native-ble-plx";
import { useTelemetry, type ConnectionState } from "./TelemetryContext";
import { createBleLineBuffer } from "../lib/bleTelemetryBuffer";
import { parseTelemetryV1Line, type TelemetryV1 } from "../lib/telemetryValidation";
import {
  parseGnssTelemetryLine,
  type GnssTelemetryPacket,
  validateGnssTelemetryPacket,
} from "../lib/gnssTelemetryValidation";
import { CLEAR_FAULT_COMMAND, FaultClearController, type FaultClearStatus, motorLinkFresh, parseResetQueueReply } from "../lib/motorProtocol";
import { CLEAR_AND_ENABLE_COMMAND, MotorRecoveryController } from "../lib/motorRecovery";
import { withBleTimeout, describeBleError } from "../lib/bleOperations";
import { writeBleCommand } from "../lib/writeBleCommand";
import { getLastScooterId, saveLastScooterId } from "../lib/cache";

const DEVICE_NAME = "ESP32_MATRIX2";
const TARGET_ID = "";
const NUS_SERVICE = "6E400001-B5A3-F393-E0A9-E50E24DCCA9E";
const NUS_RX_CHAR = "6E400002-B5A3-F393-E0A9-E50E24DCCA9E";
const NUS_TX_CHAR = "6E400003-B5A3-F393-E0A9-E50E24DCCA9E";
const VSENSE_R_TOP_OHM = 1_000_000;
const VSENSE_R_BOTTOM_OHM = 51_000;
const VSENSE_DIVIDER_SCALE = (VSENSE_R_TOP_OHM + VSENSE_R_BOTTOM_OHM) / VSENSE_R_BOTTOM_OHM;
const BLE_EVENT_LOG_LIMIT = 120;
const RX_LINE_HISTORY_LIMIT = 80;

export type ScannedBleDevice = {
  id: string;
  name: string;
  rssi: number | null;
  isTarget: boolean;
};

type ConnectionContextType = {
  connectionState: ConnectionState;
  connectedAtMs: number | null;
  isScanning: boolean;
  scanStatus: string;
  latestTelemetry: TelemetryV1 | null;
  latestGnssTelemetry: GnssTelemetryPacket | null;
  latestBrakeActive: boolean | null;
  latestBoardTempF: number | null;
  latestWheelSpeedMph: number | null;
  latestVsenseAdcV: number | null;
  latestCurrOutV: number | null;
  scooterState: string;
  targetName: string;
  discoveredDevices: ScannedBleDevice[];
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  sendCommand: (command: string) => Promise<void>;
  clearMotorFault: () => Promise<void>;
  clearFaultAndEnable: () => Promise<void>;
  recoverConnection: () => Promise<void>;
  faultClearStatus: FaultClearStatus;
};

type BleDebugContextType = {
  latestRx: string;
  latestRxLine: string;
  latestRawLine: string;
  parseErrorCount: number;
  lastPacketValid: boolean;
  bleEventLog: string[];
};

const ConnectionContext = createContext<ConnectionContextType | null>(null);
const BleDebugContext = createContext<BleDebugContextType | null>(null);

async function requestBlePermissions(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  const granted = PermissionsAndroid.RESULTS.GRANTED;
  const api = Number(Platform.Version);

  if (api >= 31) {
    const res = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    ]);
    return (
      res[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN] === granted &&
      res[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] === granted
    );
  }

  const res = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
  );
  return res === granted;
}

function normalizeId(id?: string | null): string {
  return (id ?? "").toLowerCase().replace(/:/g, "");
}

function normalizeName(name?: string | null): string {
  return (name ?? "").toUpperCase().replace(/[\s_-]+/g, "");
}

function isTargetNameMatch(name?: string | null): boolean {
  const candidate = normalizeName(name);
  if (!candidate) return false;
  const target = normalizeName(DEVICE_NAME);
  return candidate === target || candidate.includes(target) || target.includes(candidate);
}

async function waitForBluetoothPoweredOn(manager: BleManager, timeoutMs: number): Promise<boolean> {
  try {
    const state = await manager.state();
    if (state === "PoweredOn") return true;
  } catch {}

  return await new Promise<boolean>((resolve) => {
    let done = false;
    const timeout = setTimeout(() => {
      if (done) return;
      done = true;
      sub.remove();
      resolve(false);
    }, timeoutMs);

    const sub = manager.onStateChange((state) => {
      if (state !== "PoweredOn" || done) return;
      done = true;
      clearTimeout(timeout);
      sub.remove();
      resolve(true);
    }, true);
  });
}

function formatUtcDate(now: Date): string {
  return now.toISOString().slice(0, 10);
}

function formatUtcTime(now: Date): string {
  return now.toISOString().slice(11, 19);
}

function parseLooseGnssTelemetryFromText(text: string): GnssTelemetryPacket | null {
  const candidateMatches = text.match(/\{[^{}]*"gnss_fix"[^{}]*\}/g);
  const candidate = candidateMatches?.[candidateMatches.length - 1] ?? text;
  if (!candidate.includes("\"gnss_fix\"")) return null;

  const boolMatch = candidate.match(/"gnss_fix"\s*:\s*(true|false)/i);
  if (!boolMatch) return null;

  const numberField = (name: string): number | null => {
    const m = candidate.match(new RegExp(`"${name}"\\s*:\\s*(-?\\d+(?:\\.\\d+)?)`, "i"));
    if (!m) return null;
    const n = Number(m[1]);
    return Number.isFinite(n) ? n : null;
  };

  const stringField = (name: string): string | null => {
    const m = candidate.match(new RegExp(`"${name}"\\s*:\\s*"([^"]*)"`, "i"));
    if (!m) return null;
    return m[1];
  };

  const now = new Date();
  const gnssFix = boolMatch[1].toLowerCase() === "true";
  const lat = numberField("lat");
  const lng = numberField("lng");
  const fallbackPacket = {
    ts_ms: numberField("ts_ms") ?? Date.now(),
    gnss_fix: gnssFix && typeof lat === "number" && typeof lng === "number",
    lat: typeof lat === "number" ? lat : null,
    lng: typeof lng === "number" ? lng : null,
    alt_m: numberField("alt_m"),
    speed_kph: numberField("speed_kph") ?? numberField("gnss_speed_kph"),
    sats: Math.max(0, Math.trunc(numberField("sats") ?? 0)),
    hdop: numberField("hdop"),
    date: stringField("date") || formatUtcDate(now),
    time_utc: stringField("time_utc") || formatUtcTime(now),
  };

  return validateGnssTelemetryPacket(fallbackPacket);
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function modeFromPacket(packet: TelemetryV1): string {
  if (!motorLinkFresh(packet)) return "UNKNOWN";
  return packet.motor_state ?? (packet.motor_charging ? "CHARGE" : packet.motor_running ? "DRIVING" : "UNKNOWN");
}

function toVsenseInputVoltage(vsenseAdcV: number): number {
  return vsenseAdcV * VSENSE_DIVIDER_SCALE;
}

export function ConnectionProvider({ children }: { children: ReactNode }) {
  const { telemetryState } = useTelemetry();
  const manager = useMemo(() => new BleManager(), []);
  const {
    connectionState,
    latest: latestTelemetry,
    setConnectionState,
    applyTelemetryPacket,
    markDisconnected,
  } = telemetryState;
  const [connectedAtMs, setConnectedAtMs] = useState<number | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState("Idle");
  const [latestRx, setLatestRx] = useState("");
  const [latestRxLine, setLatestRxLine] = useState("");
  const [latestRawLine, setLatestRawLine] = useState("");
  const [parseErrorCount, setParseErrorCount] = useState(0);
  const [lastPacketValid, setLastPacketValid] = useState(false);
  const [latestGnssTelemetry, setLatestGnssTelemetry] = useState<GnssTelemetryPacket | null>(null);
  const [latestBrakeActive, setLatestBrakeActive] = useState<boolean | null>(null);
  const [latestBoardTempF, setLatestBoardTempF] = useState<number | null>(null);
  const [latestWheelSpeedMph, setLatestWheelSpeedMph] = useState<number | null>(null);
  const [latestVsenseAdcV, setLatestVsenseAdcV] = useState<number | null>(null);
  const [latestCurrOutV, setLatestCurrOutV] = useState<number | null>(null);
  const [scooterState, setScooterState] = useState("IDLE");
  const [bleEventLog, setBleEventLog] = useState<string[]>([]);
  const [discoveredDevices, setDiscoveredDevices] = useState<ScannedBleDevice[]>([]);
  const [lastScooterId, setLastScooterId] = useState<string | null>(null);
  const resetController = useRef<FaultClearController | MotorRecoveryController>(new FaultClearController());
  const motorActionRequested = useRef(false);
  const [faultClearStatus, setFaultClearStatus] = useState(resetController.current.status);
  const rawPacketRef = useRef<{ packet: TelemetryV1; receivedAt: number } | null>(null);
  const writeWithoutResponse = useRef(true);
  const writeInProgress = useRef<string | null>(null);
  const writeSequence = useRef(0);
  const connectionGeneration = useRef(0);
  const disconnectInProgress = useRef(false);
  const publishReset = useCallback(() => setFaultClearStatus({ ...resetController.current.status }), []);
  const handleDisconnected = useCallback(() => {
    motorActionRequested.current = false;
    resetController.current.cancel();
    publishReset();
    rawPacketRef.current = null;
    markDisconnected();
  }, [markDisconnected, publishReset]);
  const deviceRef = useRef<Device | null>(null);
  const notifSubRef = useRef<Subscription | null>(null);
  const lineBufferRef = useRef(createBleLineBuffer());
  const scanTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isConnectingRef = useRef(false);
  const hasAttemptedAutoConnectRef = useRef(false);

  const addBleLog = useCallback((message: string) => {
    const stamp = new Date().toLocaleTimeString();
    setBleEventLog((prev) => [`[${stamp}] ${message}`, ...prev].slice(0, BLE_EVENT_LOG_LIMIT));
  }, []);

  useEffect(() => {
    void getLastScooterId()
      .then((cachedId) => {
        if (!cachedId) return;
        setLastScooterId(cachedId);
        addBleLog(`Cached scooter id: ${cachedId}`);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (scanTimeoutRef.current) {
        clearTimeout(scanTimeoutRef.current);
        scanTimeoutRef.current = null;
      }
      try {
        manager.stopDeviceScan();
      } catch {}
      notifSubRef.current?.remove();
      notifSubRef.current = null;
      if (deviceRef.current) {
        deviceRef.current.cancelConnection().catch(() => {});
        deviceRef.current = null;
      }
      manager.destroy();
    };
  }, [manager]);

  const connect = useCallback(async () => {
    if (isConnectingRef.current || deviceRef.current || disconnectInProgress.current) return;

    const ok = await requestBlePermissions();
    if (!ok) {
      setConnectionState("disconnected");
      setIsScanning(false);
      setScanStatus("Bluetooth permissions denied");
      return;
    }

    const bluetoothReady = await waitForBluetoothPoweredOn(manager, 8000);
    if (!bluetoothReady) {
      setConnectionState("disconnected");
      setIsScanning(false);
      setScanStatus("Bluetooth is off. Turn Bluetooth on, then try again.");
      addBleLog("Bluetooth adapter not powered on");
      return;
    }

    setConnectionState("connecting");
    setIsScanning(true);
    setScanStatus(
      lastScooterId
        ? `Scanning for target "${DEVICE_NAME}" (last: ${lastScooterId})...`
        : `Scanning for target device "${DEVICE_NAME}"...`
    );
    setDiscoveredDevices([]);
    setLatestRx("");
    setLatestRxLine("");
    setLatestRawLine("");
    setLatestGnssTelemetry(null);
    setLatestBrakeActive(null);
    setLatestBoardTempF(null);
    setLatestWheelSpeedMph(null);
    setLatestVsenseAdcV(null);
    setLatestCurrOutV(null);
    setParseErrorCount(0);
    setLastPacketValid(false);
    lineBufferRef.current.resetBuffer();
    addBleLog(`Scanning for target device "${DEVICE_NAME}"`);
    isConnectingRef.current = false;

    try {
      manager.stopDeviceScan();
    } catch {}
    if (scanTimeoutRef.current) {
      clearTimeout(scanTimeoutRef.current);
      scanTimeoutRef.current = null;
    }

    scanTimeoutRef.current = setTimeout(() => {
      try {
        manager.stopDeviceScan();
      } catch {}
      isConnectingRef.current = false;
      hasAttemptedAutoConnectRef.current = false;
      setIsScanning(false);
      setScanStatus(`Scan timeout: "${DEVICE_NAME}" not found`);
      addBleLog(`Scan timeout: "${DEVICE_NAME}" not found`);
      handleDisconnected();
      scanTimeoutRef.current = null;
    }, 15000);

    manager.startDeviceScan(null, null, async (err, dev) => {
      if (err) {
        if (scanTimeoutRef.current) {
          clearTimeout(scanTimeoutRef.current);
          scanTimeoutRef.current = null;
        }
        isConnectingRef.current = false;
        hasAttemptedAutoConnectRef.current = false;
        setIsScanning(false);
        setScanStatus(`Scan error: ${err.message}`);
        addBleLog(`Scan error: ${err.message}`);
        handleDisconnected();
        return;
      }
      if (!dev || isConnectingRef.current) return;

      const foundName = dev.name ?? dev.localName;
      const isTarget =
        isTargetNameMatch(foundName) ||
        (TARGET_ID.trim().length > 0 && normalizeId(dev.id) === normalizeId(TARGET_ID));

      setDiscoveredDevices((prev) => {
        const next: ScannedBleDevice = {
          id: dev.id,
          name: foundName ?? "Unknown",
          rssi: dev.rssi ?? null,
          isTarget,
        };
        const withoutCurrent = prev.filter((d) => d.id !== dev.id);
        return [next, ...withoutCurrent].slice(0, 12);
      });

      if (!isTarget) return;

      if (scanTimeoutRef.current) {
        clearTimeout(scanTimeoutRef.current);
        scanTimeoutRef.current = null;
      }
      try {
        manager.stopDeviceScan();
      } catch {}
      isConnectingRef.current = true;
      setIsScanning(false);
      setScanStatus(`Found BLE device. Connecting to ${foundName ?? dev.id}...`);
      addBleLog(`Found ${foundName ?? dev.id}. Connecting...`);

      try {
        let connectedDevice: Device | null = null;
        let lastConnectError = "Connect failed";
        for (let attempt = 1; attempt <= 2; attempt += 1) {
          try {
            addBleLog(`Connect attempt ${attempt}/2`);
            const attemptDevice = await manager.connectToDevice(dev.id, {
              timeout: 12000,
              autoConnect: false,
            });
            if (Platform.OS === "android") {
              try {
                await manager.requestMTUForDevice(attemptDevice.id, 185);
                addBleLog("Requested MTU 185");
              } catch (mtuError) {
                addBleLog(`MTU request skipped: ${describeBleError(mtuError)}`);
              }
            }
            connectedDevice = attemptDevice;
            break;
          } catch (connectError) {
            lastConnectError = describeBleError(connectError);
            addBleLog(`Connect attempt ${attempt} failed: ${lastConnectError}`);
            try {
              await dev.cancelConnection();
            } catch {}
            if (attempt < 2) await wait(350);
          }
        }

        if (!connectedDevice) {
          throw new Error(lastConnectError);
        }

        await connectedDevice.discoverAllServicesAndCharacteristics();
        const characteristics = await connectedDevice.characteristicsForService(NUS_SERVICE);
        const rx = characteristics.find(item => item.uuid.toLowerCase() === NUS_RX_CHAR.toLowerCase());
        if (!rx || (!rx.isWritableWithoutResponse && !rx.isWritableWithResponse)) throw new Error("NUS write characteristic unavailable");
        writeWithoutResponse.current = !rx.isWritableWithResponse;
        addBleLog(`NUS write mode: ${writeWithoutResponse.current ? "without response" : "with response"}`);
        const generation = ++connectionGeneration.current;
        deviceRef.current = connectedDevice;
        notifSubRef.current?.remove();
        notifSubRef.current = connectedDevice.monitorCharacteristicForService(
          NUS_SERVICE,
          NUS_TX_CHAR,
          (notifyErr, ch) => {
            if (generation !== connectionGeneration.current) return;
            if (notifyErr) {
              addBleLog(`TX notify error: ${notifyErr.message}`);
              return;
            }
            if (!ch?.value) return;
            try {
              // Preserve bytes across chunk boundaries, including UTF-8 characters.
              const chunk = Buffer.from(ch.value, "base64").toString("latin1");
              const lines = lineBufferRef.current.consumeBleChunk(chunk);
              for (const rawLine of lines) {
                const line = Buffer.from(rawLine, "latin1").toString("utf8");
                if (__DEV__) {
                  console.log(`[BLE RX] ${line}`);
                }
                const queueReply = parseResetQueueReply(line);
                if (queueReply) {
                  if (motorActionRequested.current) {
                    resetController.current.queue(queueReply);
                    publishReset();
                    if (!resetController.current.status.pending && !resetController.current.status.uncertain) motorActionRequested.current = false;
                  }
                  setLatestRawLine(line);
                  continue;
                }
                // Parse GNSS only from complete, valid JSON lines.
                let jsonValid = false;
                try { JSON.parse(line); jsonValid = true; } catch {}
                const gnssPacket = jsonValid ? (parseGnssTelemetryLine(line) ?? parseLooseGnssTelemetryFromText(line)) : null;
                if (gnssPacket) setLatestGnssTelemetry(gnssPacket);
                setLatestRawLine(line);
                const telemetryPacket = parseTelemetryV1Line(line);
                if (telemetryPacket) {
                  rawPacketRef.current = { packet: telemetryPacket, receivedAt: Date.now() };
                  // Only track an app action after a deliberate request. Passive
                  // controller telemetry must never make the button act pressed.
                  if (motorActionRequested.current) {
                    resetController.current.observe(telemetryPacket);
                    publishReset();
                    if (!resetController.current.status.pending && !resetController.current.status.uncertain) motorActionRequested.current = false;
                  }
                  setLatestBrakeActive(telemetryPacket.brake_active ?? null);
                  setLatestBoardTempF(telemetryPacket.board_temp_f ?? null);
                  setLatestVsenseAdcV(telemetryPacket.vsense_adc_v == null ? null : toVsenseInputVoltage(telemetryPacket.vsense_adc_v));
                  setLatestCurrOutV(telemetryPacket.curr_out_v ?? null);
                  const appTelemetryPacket = telemetryPacket;
                  setLatestWheelSpeedMph(telemetryPacket.wheel_speed_mph);
                  const packetLine = JSON.stringify(appTelemetryPacket);
                  setLatestRxLine(packetLine);
                  setLatestRx((prev) => {
                    const merged = prev ? `${prev}\n${packetLine}` : packetLine;
                    const limited = merged.split("\n").slice(-RX_LINE_HISTORY_LIMIT);
                    return limited.join("\n");
                  });
                  applyTelemetryPacket(appTelemetryPacket);
                  const rxMode = modeFromPacket(appTelemetryPacket);
                  if (rxMode) setScooterState(rxMode);
                  setLastPacketValid(true);
                  continue;
                }

                if (gnssPacket) continue;
                setLastPacketValid(false);
                setParseErrorCount((count) => count + 1);
                if (__DEV__) {
                  console.warn(`[BLE telemetry] dropped invalid line: ${line}`);
                }
              }

            } catch {
              addBleLog("RX decode failed");
            }
          }
        );
        deviceRef.current = connectedDevice;
        setLastScooterId(dev.id);
        void saveLastScooterId(dev.id).catch(() => {});
        setConnectedAtMs(Date.now());
        setConnectionState("connected");
        setScanStatus(`Connected to ${foundName ?? dev.id}`);
        addBleLog(`Connected to ${foundName ?? dev.id}`);

        connectedDevice.onDisconnected(() => {
          if (generation !== connectionGeneration.current) return;
          connectionGeneration.current++;
          writeInProgress.current = null;
          isConnectingRef.current = false;
          hasAttemptedAutoConnectRef.current = false;
          notifSubRef.current?.remove();
          notifSubRef.current = null;
          lineBufferRef.current.resetBuffer();
          deviceRef.current = null;
          setIsScanning(false);
          setScanStatus("Disconnected");
          handleDisconnected();
          setConnectedAtMs(null);
          addBleLog("Disconnected");
        });
        isConnectingRef.current = false;
      } catch (connectFlowError) {
        const reason = describeBleError(connectFlowError);
        isConnectingRef.current = false;
        hasAttemptedAutoConnectRef.current = false;
        notifSubRef.current?.remove();
        notifSubRef.current = null;
        lineBufferRef.current.resetBuffer();
        deviceRef.current = null;
        setIsScanning(false);
        setScanStatus(`Connect failed: ${reason}`);
        addBleLog(`Connect failed: ${reason}`);
        handleDisconnected();
      }
    });
  }, [
    applyTelemetryPacket,
    connectionState,
    lastScooterId,
    manager,
    handleDisconnected,
    setConnectionState,
    addBleLog,
  ]);

  useEffect(() => {
    if (hasAttemptedAutoConnectRef.current) return;
    if (connectionState !== "disconnected") return;

    hasAttemptedAutoConnectRef.current = true;
    const timer = setTimeout(() => {
      void connect();
    }, 300);

    return () => clearTimeout(timer);
  }, [connectionState]);

  const disconnect = useCallback(async () => {
    if (disconnectInProgress.current) throw new Error("Bluetooth recovery is already in progress.");
    disconnectInProgress.current = true;
    // Invalidate callbacks and writes immediately, even if native cleanup stalls.
    hasAttemptedAutoConnectRef.current = true;
    connectionGeneration.current++;
    const transaction = writeInProgress.current;
    writeInProgress.current = null;
    if (transaction) void manager.cancelTransaction(transaction).catch(() => {});
    const disconnectingDevice = deviceRef.current;
    deviceRef.current = null;
    handleDisconnected();
    setConnectedAtMs(null);
    if (scanTimeoutRef.current) { clearTimeout(scanTimeoutRef.current); scanTimeoutRef.current = null; }
    try { manager.stopDeviceScan(); } catch {}
    isConnectingRef.current = false;
    setIsScanning(false);
    setScanStatus("Disconnecting...");
    notifSubRef.current?.remove();
    notifSubRef.current = null;
    lineBufferRef.current.resetBuffer();
    try {
      if (disconnectingDevice) await withBleTimeout(disconnectingDevice.cancelConnection(), 4000,
        "Bluetooth disconnect timed out. Toggle phone Bluetooth off and on, then reconnect.");
      setScanStatus("Disconnected");
    } catch (error) {
      const reason = describeBleError(error);
      addBleLog(`Disconnect failed: ${reason}`);
      setScanStatus(reason);
      throw error;
    } finally { disconnectInProgress.current = false; }
  }, [manager, handleDisconnected, addBleLog]);

  const recoverConnection = useCallback(async () => {
    await disconnect();
    await connect();
  }, [disconnect, connect]);

  const transmit = useCallback(async (line: string) => {
    const device = deviceRef.current;
    if (!device || connectionState !== "connected") throw new Error("Not connected");
    if (writeInProgress.current) throw new Error("A BLE write is already in progress");
    const transaction = `command_${++writeSequence.current}`;
    const generation = connectionGeneration.current;
    const withoutResponse = writeWithoutResponse.current;
    const mode = withoutResponse ? "without response" : "with response";
    writeInProgress.current = transaction;
    let fragment = 0;
    try {
      await writeBleCommand(line, async payload => {
        if (deviceRef.current !== device || connectionGeneration.current !== generation) throw new Error("BLE disconnected; command cancelled");
        fragment++;
        const operation = withoutResponse
          ? device.writeCharacteristicWithoutResponseForService(NUS_SERVICE, NUS_RX_CHAR, payload, transaction)
          : device.writeCharacteristicWithResponseForService(NUS_SERVICE, NUS_RX_CHAR, payload, transaction);
        await withBleTimeout(operation, 4000, "BLE write timed out");
      });
      addBleLog(`TX (${mode}): ${line.trim()}`);
    } catch (error) {
      void manager.cancelTransaction(transaction).catch(() => {});
      const reason = `Fragment ${fragment}, ${mode}: ${describeBleError(error)}`;
      addBleLog(`TX failed: ${reason}`);
      throw new Error(reason);
    } finally {
      if (writeInProgress.current === transaction) writeInProgress.current = null;
    }
  }, [connectionState, addBleLog, manager]);

  useEffect(() => {
    const timer = setInterval(() => {
      const controller = resetController.current;
      if (controller.status.pending) { controller.tick(Date.now()); publishReset(); }
      if (controller instanceof MotorRecoveryController && controller.statusQueryNeeded
        && deviceRef.current && connectionState === "connected" && !writeInProgress.current) {
        controller.statusQueryNeeded = false;
        // STATUS? is read-only. Never replay the recovery action on timeout.
        void transmit("STATUS?\n").catch(error => addBleLog(`Status query failed: ${describeBleError(error)}`));
      }
    }, 250);
    return () => clearInterval(timer);
  }, [connectionState, transmit, publishReset, addBleLog]);

  const requestMotorAction = useCallback(async (enable: boolean) => {
    if (writeInProgress.current || resetController.current.status.pending || resetController.current.status.uncertain) return;
    const snapshot = rawPacketRef.current;
    const fresh = snapshot && motorLinkFresh(snapshot.packet, Date.now() - snapshot.receivedAt);
    if (snapshot?.packet.motor_operation_pending) return;
    const controller = enable ? new MotorRecoveryController() : new FaultClearController();
    resetController.current = controller;
    if (!controller.begin(fresh ? snapshot.packet : null, Date.now(), deviceRef.current !== null && connectionState === "connected")) {
      publishReset(); return;
    }
    motorActionRequested.current = true;
    publishReset();
    const generation = connectionGeneration.current;
    try { await transmit(enable ? CLEAR_AND_ENABLE_COMMAND : CLEAR_FAULT_COMMAND); }
    catch (error) {
      if (generation !== connectionGeneration.current || resetController.current !== controller) return;
      controller.uncertain(`BLE write failed: ${describeBleError(error)}. State unknown; no automatic retry.`);
      publishReset();
    }
  }, [connectionState, transmit, publishReset]);
  const clearMotorFault = useCallback(() => requestMotorAction(false), [requestMotorAction]);
  const clearFaultAndEnable = useCallback(() => requestMotorAction(true), [requestMotorAction]);

  const sendCommand = useCallback(async (command: string) => {
    const text = command.trim();
    if (text === CLEAR_AND_ENABLE_COMMAND.trim()) { await clearFaultAndEnable(); return; }
    if (text === CLEAR_FAULT_COMMAND.trim() || text === "FAULT_CLEAR") {
      await clearMotorFault(); return;
    }
    if (resetController.current.status.pending || resetController.current.status.uncertain) throw new Error("Fault clear unresolved; disconnect to recover");
    // Only the explicit recovery action may request enable, through the ESP.
    if (!["PING", "MODE?", "STATUS?", "HELP"].includes(text)) throw new Error("Unsupported command");
    await transmit(`${text}\n`);
  }, [clearMotorFault, clearFaultAndEnable, transmit]);

  const connectionValue = useMemo<ConnectionContextType>(
    () => ({
      connectionState,
      connectedAtMs,
      isScanning,
      scanStatus,
      latestTelemetry,
      latestGnssTelemetry,
      latestBrakeActive: latestTelemetry?.brake_active ?? null,
      latestBoardTempF,
      latestWheelSpeedMph: latestTelemetry?.wheel_speed_mph ?? null,
      latestVsenseAdcV,
      latestCurrOutV,
      scooterState: latestTelemetry ? modeFromPacket(latestTelemetry) : "UNKNOWN",
      targetName: DEVICE_NAME,
      discoveredDevices,
      connect,
      disconnect,
      sendCommand,
      clearMotorFault,
      clearFaultAndEnable,
      recoverConnection,
      faultClearStatus,
    }),
    [
      connectionState,
      connectedAtMs,
      isScanning,
      scanStatus,
      latestTelemetry,
      latestGnssTelemetry,
      latestBrakeActive,
      latestBoardTempF,
      latestWheelSpeedMph,
      latestVsenseAdcV,
      latestCurrOutV,
      scooterState,
      discoveredDevices,
      connect,
      disconnect,
      sendCommand,
      clearMotorFault,
      clearFaultAndEnable,
      recoverConnection,
      faultClearStatus,
    ]
  );

  const debugValue = useMemo<BleDebugContextType>(
    () => ({
      latestRx,
      latestRxLine,
      latestRawLine,
      parseErrorCount,
      lastPacketValid,
      bleEventLog,
    }),
    [latestRx, latestRxLine, latestRawLine, parseErrorCount, lastPacketValid, bleEventLog]
  );

  return (
    <ConnectionContext.Provider value={connectionValue}>
      <BleDebugContext.Provider value={debugValue}>
        {children}
      </BleDebugContext.Provider>
    </ConnectionContext.Provider>
  );
}

export function useConnection() {
  const ctx = useContext(ConnectionContext);
  if (!ctx) throw new Error("useConnection must be used within ConnectionProvider");
  return ctx;
}

export function useBleDebug() {
  const ctx = useContext(BleDebugContext);
  if (!ctx) throw new Error("useBleDebug must be used within ConnectionProvider");
  return ctx;
}

// Keep the ticking clock local to the duration label. Updating a connection
// duration must not refresh the dashboard, map, or telemetry consumers.
export function useConnectedSeconds() {
  const { connectionState, connectedAtMs } = useConnection();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (connectionState !== "connected" || connectedAtMs === null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [connectionState, connectedAtMs]);
  return connectionState === "connected" && connectedAtMs !== null
    ? Math.max(0, Math.floor((now - connectedAtMs) / 1000)) : 0;
}
