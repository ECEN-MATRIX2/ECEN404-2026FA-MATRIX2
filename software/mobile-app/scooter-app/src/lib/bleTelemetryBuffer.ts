import type { TelemetryV1 } from "./telemetryValidation";
import { parseTelemetryV1Line } from "./telemetryValidation";

export type BleLineBuffer = {
  consumeBleChunk: (chunk: string) => string[];
  getRemainingBuffer: () => string;
  resetBuffer: () => void;
};

type BleTelemetryBufferOptions = {
  onInvalidLine?: (line: string) => void;
};

export type BleTelemetryBuffer = {
  consumeBleChunk: (chunk: string) => TelemetryV1[];
  getRemainingBuffer: () => string;
  resetBuffer: () => void;
};

export function createBleLineBuffer(): BleLineBuffer {
  let buffer = "";
  let discarding = false;
  const consumeBleChunk = (chunk: string): string[] => {
    const lines: string[] = [];
    for (const ch of chunk) {
      if (ch === "\n") {
        if (!discarding && buffer.trim()) lines.push(buffer.trim());
        buffer = "";
        discarding = false;
      } else if (!discarding) {
        buffer += ch;
        if (buffer.length > 16384) { buffer = ""; discarding = true; }
      }
    }
    return lines;
  };

  return {
    consumeBleChunk,
    getRemainingBuffer: () => buffer,
    resetBuffer: () => {
      buffer = "";
      discarding = false;
    },
  };
}

export function createBleTelemetryBuffer(options: BleTelemetryBufferOptions = {}): BleTelemetryBuffer {
  const lineBuffer = createBleLineBuffer();

  const consumeBleChunk = (chunk: string): TelemetryV1[] => {
    const packets: TelemetryV1[] = [];
    for (const line of lineBuffer.consumeBleChunk(chunk)) {
      const parsed = parseTelemetryV1Line(line);
      if (parsed) {
        packets.push(parsed);
      } else {
        options.onInvalidLine?.(line);
      }
    }

    return packets;
  };

  return {
    consumeBleChunk,
    getRemainingBuffer: lineBuffer.getRemainingBuffer,
    resetBuffer: lineBuffer.resetBuffer,
  };
}
