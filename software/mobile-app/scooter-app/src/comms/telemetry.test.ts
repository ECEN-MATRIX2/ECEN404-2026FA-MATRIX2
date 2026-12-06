import {
  parseTelemetryV1Line,
  type TelemetryV1,
} from "../lib/telemetryValidation";
import { createBleTelemetryBuffer } from "../lib/bleTelemetryBuffer";
import { esp32Packets } from "./__fixtures__/esp32Packets";

describe("Unified telemetry parser", () => {
  const sampleTelemetry: TelemetryV1 = {
    ts_ms: 444800,
    vsense_adc_v: 0,
    curr_out_v: 0,
    board_temp_f: 85.71,
    wheel_speed_mph: 0,
    motor_vm_v: 36.095,
    battery_percent: 51.02,
    brake_active: false,
    gnss_fix: false,
    lat: null,
    lng: null,
    alt_m: null,
    gnss_speed_kph: null,
    sats: 0,
    hdop: 25.5,
    date: "",
    time_utc: "",
  };
  const samplePacket = JSON.stringify(sampleTelemetry);

  test("valid full line with trailing newline parses to exactly one packet", () => {
    const parser = createBleTelemetryBuffer();
    expect(parser.consumeBleChunk(`${samplePacket}\n`)).toEqual([sampleTelemetry]);
  });

  test("partial chunk with no complete JSON object parses to zero packets", () => {
    const parser = createBleTelemetryBuffer();
    expect(parser.consumeBleChunk(samplePacket.slice(0, 20))).toEqual([]);
  });

  test("complete JSON object waits for LF", () => {
    const parser = createBleTelemetryBuffer();
    expect(parser.consumeBleChunk(samplePacket)).toEqual([]);
    expect(parser.consumeBleChunk("\n")).toEqual([sampleTelemetry]);
  });

  test("two packets in one chunk parses to two packets", () => {
    const parser = createBleTelemetryBuffer();
    expect(parser.consumeBleChunk(`${samplePacket}\n${samplePacket}\n`)).toEqual([
      sampleTelemetry,
      sampleTelemetry,
    ]);
  });

  test("invalid line is ignored", () => {
    const parser = createBleTelemetryBuffer();
    expect(parser.consumeBleChunk(`{bad json}\n${samplePacket}\n`)).toEqual([sampleTelemetry]);
  });

  test("wrong core reading type is ignored", () => {
    const parser = createBleTelemetryBuffer();
    const badType = JSON.stringify({
      ...sampleTelemetry,
      wheel_speed_mph: "14.3",
    });
    expect(parser.consumeBleChunk(`${badType}\n${samplePacket}\n`)).toEqual([sampleTelemetry]);
  });

  test("missing required key is ignored", () => {
    const parser = createBleTelemetryBuffer();
    const { motor_vm_v, ...badPacket } = sampleTelemetry;
    void motor_vm_v;
    expect(parser.consumeBleChunk(`${JSON.stringify(badPacket)}\n${samplePacket}\n`)).toEqual([
      sampleTelemetry,
    ]);
  });

  test("standalone parser returns null for invalid line", () => {
    expect(parseTelemetryV1Line("{bad json}")).toBeNull();
  });

  test.each(esp32Packets)("accepts actual ESP32 packet $ts_ms without changing readings", (packet) => {
    expect(parseTelemetryV1Line(JSON.stringify(packet))).toEqual(packet);
  });

  test.each([1, 20, 182, 244])("reassembles all supplied packets in %i-byte BLE chunks", (chunkSize) => {
    const onInvalidLine = jest.fn();
    const parser = createBleTelemetryBuffer({ onInvalidLine });
    const stream = esp32Packets.map((packet) => JSON.stringify(packet)).join("\r\n") + "\r\n";
    const received: TelemetryV1[] = [];
    for (let i = 0; i < stream.length; i += chunkSize) {
      received.push(...parser.consumeBleChunk(stream.slice(i, i + chunkSize)));
    }
    expect(received).toEqual(esp32Packets);
    expect(onInvalidLine).not.toHaveBeenCalled();
    expect(parser.getRemainingBuffer()).toBe("");
  });

  test("accepts only the core readings, including zero", () => {
    const packet = { ts_ms: 0, wheel_speed_mph: 0, motor_vm_v: 0, battery_percent: 0 };
    expect(parseTelemetryV1Line(JSON.stringify(packet))).toEqual(packet);
  });

  test.each([0, 0.01, 73.25, 100, null])('preserves MCU SOC %s through fragmented ESP JSON without scaling it twice', (soc) => {
    // NIU2 socCentiPercent is divided by 100 in the ESP firmware, before BLE.
    const packet = { ...sampleTelemetry, battery_percent: soc, battery_estimate_demo: false, motor_simulated: false };
    const stream = JSON.stringify(packet) + '\n';
    const parser = createBleTelemetryBuffer();
    const received: TelemetryV1[] = [];
    for (let i = 0; i < stream.length; i += 20) received.push(...parser.consumeBleChunk(stream.slice(i, i + 20)));
    expect(received).toEqual([packet]);
  });

  test("keeps a disconnected motor's unknown flags without losing ESP telemetry", () => {
    const packet = { ...sampleTelemetry, wheel_speed_mph: null, motor_vm_v: null,
      battery_percent: null, motor_link_ok: false, motor_simulated: null,
      battery_estimate_demo: null, motor_throttle_enabled: null };
    expect(parseTelemetryV1Line(JSON.stringify(packet))).toEqual(packet);
    expect(parseTelemetryV1Line(JSON.stringify({ ...packet, motor_simulated: "false" }))).toBeNull();
  });

  test.each([
    { battery_percent: -1 }, { battery_percent: 101 },
    { motor_vm_v: "36.095" }, { motor_vm_v: -1 },
    { wheel_speed_mph: -1 }, { ts_ms: -1 },
  ])("rejects invalid core readings: %j", (invalid) => {
    expect(parseTelemetryV1Line(JSON.stringify({ ...sampleTelemetry, ...invalid }))).toBeNull();
  });

  test("ignores unavailable auxiliary readings without dropping core telemetry", () => {
    const packet = parseTelemetryV1Line(JSON.stringify({ ...sampleTelemetry, board_temp_f: null, brake_active: "false" }));
    expect(packet).toMatchObject({ wheel_speed_mph: 0, motor_vm_v: 36.095, battery_percent: 51.02 });
    expect(packet?.board_temp_f).toBeNull();
    expect(packet).not.toHaveProperty("brake_active");
  });
});
