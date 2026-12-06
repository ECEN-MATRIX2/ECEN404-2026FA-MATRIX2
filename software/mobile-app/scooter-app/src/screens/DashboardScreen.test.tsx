import { act } from "react";
import DashboardScreen from "./DashboardScreen";
import NavigationCard from "../components/NavigationCard";
import ScooterEnergyDisplay from "../components/ScooterEnergyDisplay";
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

describe("dashboard motor telemetry", () => {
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

  test("renders parsed motor readings with a labeled bench battery estimate", () => {
    act(() => {
      screen = create(<DashboardScreen />);
    });
    expect(screen.root.findByType(ScooterEnergyDisplay).props).toMatchObject({
      voltage: 36.095,
      wheelSpeedMph: 14.3,
      batteryPercent: esp32Packets[0].battery_percent,
      readingStatus: "Live",
    });
    expect(screen.root.findAllByType(NavigationCard)).toHaveLength(0);
    const rendered = JSON.stringify(screen.toJSON());
    for (const label of ["Motor VM", "36.09", "VOLTS", "SPEED", "MPH", "14.3"]) {
      expect(rendered).toContain(label);
    }
    expect(rendered).not.toContain("simulated");
    expect(rendered).not.toContain("Remaining range");
    expect(rendered).not.toContain('Gauge scale');
    expect(rendered).not.toContain('Motor status');
    expect(rendered).not.toContain('Ride history');
  });

  test("clears readings on disconnect", () => {
    jest
      .mocked(useConnection)
      .mockReturnValue({ ...useConnection(), connectionState: "disconnected" });
    act(() => {
      screen = create(<DashboardScreen />);
    });
    expect(screen.root.findByType(ScooterEnergyDisplay).props).toMatchObject({
      voltage: null,
      wheelSpeedMph: null,
      batteryPercent: null,
      readingStatus: "Offline",
    });
  });

  test("hides stale motor readings", () => {
    const state = useTelemetry();
    jest
      .mocked(useTelemetry)
      .mockReturnValue({
        ...state,
        telemetryState: { ...state.telemetryState, isStale: true },
      });
    act(() => {
      screen = create(<DashboardScreen />);
    });
    expect(screen.root.findByType(ScooterEnergyDisplay).props).toMatchObject({
      voltage: null,
      readingStatus: "Unknown",
    });
  });

  test("shows charging from a validated motor charging flag", () => {
    const state = useTelemetry();
    jest
      .mocked(useTelemetry)
      .mockReturnValue({
        ...state,
        telemetryState: {
          ...state.telemetryState,
          latest: { ...state.telemetryState.latest!, motor_charging: true },
        },
      });
    act(() => {
      screen = create(<DashboardScreen />);
    });
    expect(screen.root.findByType(ScooterEnergyDisplay).props.mode).toBe(
      "charging",
    );
    expect(JSON.stringify(screen.toJSON())).toContain("Charging in progress");
  });

  test("clears readings when connected telemetry is lost", () => {
    const state = useTelemetry();
    jest
      .mocked(useTelemetry)
      .mockReturnValue({
        ...state,
        telemetryState: { ...state.telemetryState, isTelemetryLost: true },
      });
    act(() => {
      screen = create(<DashboardScreen />);
    });
    expect(screen.root.findByType(ScooterEnergyDisplay).props).toMatchObject({
      batteryPercent: null,
      voltage: null,
      wheelSpeedMph: null,
      readingStatus: "Waiting",
    });
  });


  test("renders a live device battery reading", () => {
    const state = useTelemetry();
    jest.mocked(useTelemetry).mockReturnValue({
      ...state,
      telemetryState: { ...state.telemetryState, latest: { ...state.telemetryState.latest!, battery_estimate_demo: false, motor_simulated: false, battery_percent: 73 } },
    });
    act(() => { screen = create(<DashboardScreen />); });
    expect(screen.root.findByType(ScooterEnergyDisplay).props.batteryPercent).toBe(73);
    expect(JSON.stringify(screen.toJSON())).toContain('Reported by MCU over UART');
    expect(JSON.stringify(screen.toJSON())).not.toContain('Bench estimate');
  });

  test.each([0, 73.25, 100, null])('renders MCU SOC %s without rescaling or substituting VM voltage', (soc) => {
    const state = useTelemetry();
    jest.mocked(useTelemetry).mockReturnValue({ telemetryState: { ...state.telemetryState,
      latest: { ...state.telemetryState.latest!, battery_percent: soc, battery_estimate_demo: false, motor_simulated: false },
    } });
    act(() => { screen = create(<DashboardScreen />); });
    expect(screen.root.findByType(ScooterEnergyDisplay).props.batteryPercent).toBe(soc);
    const rendered = JSON.stringify(screen.toJSON());
    expect(rendered).toContain('MCU-reported battery percentage');
    expect(rendered).not.toContain('Bench estimate');
    if (soc === null) expect(rendered).toContain('Battery unavailable');
  });

  test('missing source flags never label a battery reading as confirmed MCU SOC', () => {
    const state = useTelemetry();
    jest.mocked(useTelemetry).mockReturnValue({ telemetryState: { ...state.telemetryState,
      latest: { ...state.telemetryState.latest!, battery_estimate_demo: null, motor_simulated: false },
    } });
    act(() => { screen = create(<DashboardScreen />); });
    expect(JSON.stringify(screen.toJSON())).toContain('source unconfirmed');
    expect(JSON.stringify(screen.toJSON())).not.toContain('MCU-reported battery percentage');
  });

  test("stale telemetry does not show active charging", () => {
    const state = useTelemetry();
    jest
      .mocked(useTelemetry)
      .mockReturnValue({
        ...state,
        telemetryState: {
          ...state.telemetryState,
          isStale: true,
          latest: { ...state.telemetryState.latest!, motor_charging: true },
        },
      });
    act(() => {
      screen = create(<DashboardScreen />);
    });
    expect(JSON.stringify(screen.toJSON())).not.toContain(
      "Charging in progress",
    );
  });


});
