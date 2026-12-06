import { act } from "react";
import LocationStatusCard from "./LocationStatusCard";
import { useRideLocation } from "../hooks/useRideLocation";
import { useGnss } from "../context/GnssContext";
import { useConnection } from "../context/ConnectionContext";
const { create } = require("react-test-renderer");

jest.mock("../hooks/useRideLocation", () => ({ useRideLocation: jest.fn() }));
jest.mock("../context/GnssContext", () => ({ useGnss: jest.fn() }));
jest.mock("../context/ConnectionContext", () => ({ useConnection: jest.fn() }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));

test("dashboard GPS status keeps GNSS diagnostics expandable and clears disconnected readings", () => {
  jest
    .mocked(useConnection)
    .mockReturnValue({ connectionState: "disconnected" } as ReturnType<
      typeof useConnection
    >);
  jest
    .mocked(useGnss)
    .mockReturnValue({
      latestPacket: { lat: 42, lng: -88, sats: 9 },
      connectionFreshness: "lost",
      isTelemetryLost: true,
      isStale: false,
      reverseGeocodeAddress: "",
      lastUpdateTimestampMs: null,
    } as ReturnType<typeof useGnss>);
  jest
    .mocked(useRideLocation)
    .mockReturnValue({
      source: "phone",
      coordinate: { lat: 41, lng: -87 },
      status: "Using your phone location",
      selectSource: jest.fn(),
      locating: false,
      phoneEnabled: true,
    });
  let screen: ReturnType<typeof create>;
  act(() => {
    screen = create(<LocationStatusCard />);
  });
  expect(JSON.stringify(screen!.toJSON())).toContain("Phone GPS: Fix");
  expect(JSON.stringify(screen!.toJSON())).toContain("Scooter telemetry lost");
  expect(JSON.stringify(screen!.toJSON())).not.toContain(
    "Scooter GNSS Metrics",
  );
  act(() =>
    screen!.root
      .findByProps({ accessibilityLabel: "Toggle GPS details" })
      .props.onPress(),
  );
  const rendered = JSON.stringify(screen!.toJSON());
  expect(rendered).toContain("Scooter GNSS Metrics");
  expect(rendered).not.toContain("42.000000");
  expect(rendered).toContain("41.000000");
  act(() => screen!.unmount());
});
