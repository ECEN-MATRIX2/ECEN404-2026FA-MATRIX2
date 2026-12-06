import { act } from "react";
import MotorStatusCard from "./MotorStatusCard";
import { useConnection } from "../context/ConnectionContext";
import { useTelemetry } from "../context/TelemetryContext";
import { esp32Packets } from "../comms/__fixtures__/esp32Packets";
import { parseTelemetryV1Line } from "../lib/telemetryValidation";
import { motorV43, recoverySuccess } from '../comms/__fixtures__/motorV43';

const { create } = require("react-test-renderer");

jest.mock("../context/ConnectionContext", () => ({ useConnection: jest.fn() }));
jest.mock("../context/TelemetryContext", () => ({ useTelemetry: jest.fn() }));
jest.mock("../lib/auth", () => ({ signOut: jest.fn() }));
jest.mock("../components/RideRecorder", () => ({ __esModule: true, default: () => null }));
jest.mock("../components/AccountSettings", () => ({ __esModule: true, default: () => null }));
jest.mock("../components/LocationStatusCard", () => ({ __esModule: true, default: () => null }));
jest.mock("../components/Screen", () => ({
  __esModule: true,
  default: ({ children }: any) => children,
}));
jest.mock("../components/NavigationCard", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("../hooks/useReducedMotion", () => ({
  useReducedMotion: () => true,
}));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));

describe("manual motor status controls", () => {
  let screen: ReturnType<typeof create>;

  beforeEach(() => {
    jest.mocked(useConnection).mockReturnValue({
      connectionState: "connected",
      scooterState: "IDLE",
      latestWheelSpeedMph: 999,
      latestVsenseAdcV: 0,
    } as ReturnType<typeof useConnection>);
    jest.mocked(useTelemetry).mockReturnValue({
      telemetryState: {
        latest: parseTelemetryV1Line(JSON.stringify(esp32Packets[0])),
        isStale: false,
        isTelemetryLost: false,
      },
    } as ReturnType<typeof useTelemetry>);
  });

  afterEach(() => {
    act(() => screen?.unmount());
  });

  test('keeps readings and button appearance stable between packets without starting a motor action', () => {
    const clearFaultAndEnable = jest.fn();
    jest.mocked(useConnection).mockReturnValue({ ...useConnection(), clearFaultAndEnable });
    const current = useTelemetry();
    jest.mocked(useTelemetry).mockReturnValue({ telemetryState: {
      ...current.telemetryState, latest: motorV43, motorAvailable: false,
    } });
    act(() => { screen = create(<MotorStatusCard />); });
    const button = screen.root.findAll((node: any) => node.props.accessibilityLabel === 'Clear fault & enable')[0];
    expect(button.props.disabled).toBe(false);
    expect(clearFaultAndEnable).not.toHaveBeenCalled();
    expect(JSON.stringify(screen.toJSON())).toContain('STOPPED');
  });

  test('passive controller activity does not make the manual button look pressed', () => {
    const clearFaultAndEnable = jest.fn();
    jest.mocked(useConnection).mockReturnValue({ ...useConnection(), clearFaultAndEnable,
      faultClearStatus: { pending: false, message: '', requestId: null } });
    const current = useTelemetry();
    jest.mocked(useTelemetry).mockReturnValue({ telemetryState: { ...current.telemetryState,
      latest: { ...motorV43, motor_operation_pending: true, motor_operation_state: 'pending', reset_state: 'pending' },
    } });
    act(() => { screen = create(<MotorStatusCard />); });
    expect(clearFaultAndEnable).not.toHaveBeenCalled();
    const rendered = JSON.stringify(screen.toJSON());
    expect(rendered).toContain('The controller reports an operation in progress');
    expect(rendered).not.toContain('Waiting for acknowledgement...');
    expect(rendered).not.toContain('Enabling throttle...');
  });

  test('WAIT_TORQUE shows guidance and pending clear disables the deliberate button', () => {
    const state = useTelemetry();
    jest.mocked(useTelemetry).mockReturnValue({ telemetryState: { ...state.telemetryState,
      latest: { ...state.telemetryState.latest!, motor_state: 'WAIT_TORQUE', motor_fault_code: 0, throttle_fault_code: 0, reset_request_id: 5 },
    } });
    jest.mocked(useConnection).mockReturnValue({ ...useConnection(), faultClearStatus: { pending: true, message: 'Waiting for motor acknowledgement', requestId: 6 } });
    act(() => { screen = create(<MotorStatusCard />); });
    const rendered = JSON.stringify(screen.toJSON());
    expect(rendered).toContain('Increase throttle or return to idle');
    const button = screen.root.findAll((node: any) => node.props.accessibilityLabel === 'Clear fault')[0];
    expect(button.props.disabled).toBe(true);
  });

  test('lost motor link shows unknown readings and retains timestamped last fault separately', () => {
    const state = useTelemetry();
    jest.mocked(useTelemetry).mockReturnValue({ telemetryState: { ...state.telemetryState,
      latest: { ...state.telemetryState.latest!, motor_link_ok: false },
      lastMotorFault: { motorCode: 7, throttleCode: 2, espMs: 500, receivedAt: 1000, vm: null, phase: null },
    } });
    act(() => { screen = create(<MotorStatusCard />); });
    const rendered = JSON.stringify(screen.toJSON());
    expect(rendered).toContain('Last recorded fault');
    expect(rendered).toContain('ESP timestamp:');
    expect(rendered).toContain('Unknown');
  });

  test('unknown reset outcome offers reconnection instead of a pending button', async () => {
    const recoverConnection = jest.fn().mockResolvedValue(undefined);
    const clearMotorFault = jest.fn();
    jest.mocked(useConnection).mockReturnValue({ ...useConnection(), recoverConnection, clearMotorFault,
      faultClearStatus: { pending: false, uncertain: true, message: 'No acknowledgement - state unknown', requestId: 5 } });
    act(() => { screen = create(<MotorStatusCard />); });
    const rendered = JSON.stringify(screen.toJSON());
    expect(rendered).toContain('No response');
    expect(rendered).not.toContain('Waiting for acknowledgement...');
    const button = screen.root.findAll((node: any) => node.props.accessibilityLabel === 'Reconnect scooter')[0];
    await act(async () => { button.props.onPress(); });
    expect(recoverConnection).toHaveBeenCalledTimes(1);
    expect(clearMotorFault).not.toHaveBeenCalled();
  });

  test('failed recovery stops the spinner and shows the native recovery error', async () => {
    jest.mocked(useConnection).mockReturnValue({ ...useConnection(),
      recoverConnection: jest.fn().mockRejectedValue(new Error('Bluetooth disconnect timed out. Toggle phone Bluetooth off and on, then reconnect.')),
      faultClearStatus: { pending: false, uncertain: true, message: 'BLE write failed: GATT failure', requestId: 5 },
    });
    act(() => { screen = create(<MotorStatusCard />); });
    const button = () => screen.root.findAll((node: any) => node.props.accessibilityLabel === 'Reconnect scooter')[0];
    await act(async () => { button().props.onPress(); });
    expect(button().props.disabled).toBe(false);
    const rendered = JSON.stringify(screen.toJSON());
    expect(rendered).toContain('Toggle phone Bluetooth off and on');
    expect(rendered).toContain('Could not send command');
    expect(rendered).not.toContain('Reconnecting...');
  });

  test('v4.3 button uses the combined action and distinguishes arming from motion', async () => {
    const clearFaultAndEnable = jest.fn().mockResolvedValue(undefined);
    const clearMotorFault = jest.fn();
    jest.mocked(useConnection).mockReturnValue({ ...useConnection(), clearFaultAndEnable, clearMotorFault });
    const state = useTelemetry();
    jest.mocked(useTelemetry).mockReturnValue({ telemetryState: { ...state.telemetryState, latest: motorV43 } });
    act(() => { screen = create(<MotorStatusCard />); });
    const button = screen.root.findAll((node: any) => node.props.accessibilityLabel === 'Clear fault & enable')[0];
    expect(button.props.disabled).toBe(false);
    await act(async () => { button.props.onPress(); });
    expect(clearFaultAndEnable).toHaveBeenCalledTimes(1);
    expect(clearMotorFault).not.toHaveBeenCalled();
    expect(JSON.stringify(screen.toJSON())).toContain('Not armed');
    jest.mocked(useTelemetry).mockReturnValue({ telemetryState: { ...state.telemetryState, latest: recoverySuccess } });
    act(() => screen.update(<MotorStatusCard />));
    expect(JSON.stringify(screen.toJSON())).toContain('Armed');
    jest.mocked(useTelemetry).mockReturnValue({ telemetryState: { ...state.telemetryState, latest: { ...recoverySuccess, motor_throttle_enabled: false } } });
    act(() => screen.update(<MotorStatusCard />));
    expect(JSON.stringify(screen.toJSON())).toContain('Not armed');
    jest.mocked(useTelemetry).mockReturnValue({ telemetryState: { ...state.telemetryState, latest: recoverySuccess, isStale: true } });
    act(() => screen.update(<MotorStatusCard />));
    expect(JSON.stringify(screen.toJSON())).not.toContain('Armed');
  });
});
