import { act } from 'react';
import { Text } from 'react-native';
import LocationScreen from './LocationScreen';
import RouteMap from '../components/RouteMap';
import NavigationCard from '../components/NavigationCard';
import { useRideLocation } from '../hooks/useRideLocation';
import { useGnss } from '../context/GnssContext';
import { useConnection } from '../context/ConnectionContext';
const { create } = require('react-test-renderer');

jest.mock('../hooks/useRideLocation', () => ({ useRideLocation: jest.fn() }));
jest.mock('../context/GnssContext', () => ({ useGnss: jest.fn() }));
jest.mock('../context/ConnectionContext', () => ({ useConnection: jest.fn() }));
jest.mock('../components/RouteMap', () => ({ __esModule: true, default: () => null }));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: () => null }));
jest.mock('../components/Screen', () => ({ __esModule: true, default: ({ children }: any) => children }));
jest.mock('../components/SwipeGuard', () => ({ __esModule: true, default: ({ children }: any) => children }));
let screen: ReturnType<typeof create>;
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useConnection).mockReturnValue({ connectionState: 'disconnected' } as ReturnType<typeof useConnection>);
  jest.mocked(useGnss).mockReturnValue({ latestPacket: null,
    reverseGeocodeAddress: '', connectionFreshness: 'lost', isStale: false, isTelemetryLost: true,
    lastUpdateTimestampMs: null, isReverseGeocodeLoading: false, reverseGeocodeError: null,
    updateGnssPacket: jest.fn(), setReverseGeocodeAddress: jest.fn(),
  } as ReturnType<typeof useGnss>);
  jest.mocked(useRideLocation).mockReturnValue({ source: 'phone', coordinate: { lat: 42, lng: -88 },
    status: 'Using your phone location', selectSource: jest.fn(), locating: false, phoneEnabled: true });
});
afterEach(() => act(() => screen?.unmount()));

test('Location opens onto the map and planner without dashboard telemetry', () => {
  act(() => { screen = create(<LocationScreen />); });
  expect(screen.root.findAllByType(NavigationCard)).toHaveLength(1);
  expect(screen.root.findAllByType(RouteMap)).toHaveLength(1);
  expect(screen.root.findByType(RouteMap).props.origin).toEqual({ lat: 42, lng: -88 });
  const rendered = JSON.stringify(screen.toJSON());
  expect(rendered).toContain('Where to next?');
  expect(rendered).not.toContain('Look Around');
  expect(rendered).not.toContain('Mode: Follow');
  expect(rendered).toContain('Parks');
  expect(rendered).toContain('Coffee');
  expect(rendered).not.toContain('Phone GPS: Fix');
  expect(rendered).not.toContain('Scooter telemetry lost');
  expect(rendered).not.toContain('Scooter GNSS Metrics');
});

test('the planner receives a missing fix instead of retaining a stale origin', () => {
  act(() => { screen = create(<LocationScreen />); });
  jest.mocked(useRideLocation).mockReturnValue({ ...useRideLocation(), coordinate: null, locating: true });
  act(() => screen.update(<LocationScreen />));
  expect(screen.root.findByType(RouteMap).props.origin).toBeNull();
});
