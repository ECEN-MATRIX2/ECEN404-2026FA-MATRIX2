import { act } from 'react';
import * as Location from 'expo-location';
import { useIsFocused } from '@react-navigation/native';
import { useGnss } from '../context/GnssContext';
import { useConnection } from '../context/ConnectionContext';
import { useRideLocation } from './useRideLocation';
const { create } = require('react-test-renderer');

jest.mock('@react-navigation/native', () => ({ useIsFocused: jest.fn() }));
jest.mock('../context/GnssContext', () => ({ useGnss: jest.fn() }));
jest.mock('../context/ConnectionContext', () => ({ useConnection: jest.fn() }));
jest.mock('expo-location', () => ({ Accuracy: { High: 4 },
  hasServicesEnabledAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(), getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  watchPositionAsync: jest.fn(),
}));

let current: ReturnType<typeof useRideLocation>;
let screen: ReturnType<typeof create>;
let onPosition: Location.LocationCallback;
let onError: (message: string) => void;
const remove = jest.fn();
function position(lat = 42, lng = -88, timestamp = Date.now()): Location.LocationObject {
  return { timestamp, coords: { latitude: lat, longitude: lng } } as Location.LocationObject;
}
function Probe() { current = useRideLocation(); return null; }
async function mount() { await act(async () => { screen = create(<Probe />); }); }
async function refresh() { await act(async () => screen.update(<Probe />)); }
function connection(state: string) {
  jest.mocked(useConnection).mockReturnValue({ connectionState: state } as ReturnType<typeof useConnection>);
}
function gnss(change: Partial<ReturnType<typeof useGnss>>) {
  jest.mocked(useGnss).mockReturnValue({ ...useGnss(), ...change });
}
beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-10-20T12:00:00Z'));
  screen = undefined;
  jest.mocked(useIsFocused).mockReturnValue(true);
  connection('connected');
  jest.mocked(useGnss).mockReturnValue({ connectionFreshness: 'fresh',
    latestPacket: { gnss_fix: true, lat: 41.88, lng: -87.62 },
    reverseGeocodeAddress: 'Chicago',
  } as ReturnType<typeof useGnss>);
  jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue({ status: 'granted' } as Location.LocationPermissionResponse);
  jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(true);
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(null);
  jest.mocked(Location.getCurrentPositionAsync).mockImplementation(() => new Promise(() => {}));
  jest.mocked(Location.watchPositionAsync).mockImplementation(async (_, callback, error) => {
    onPosition = callback; onError = error!; return { remove };
  });
});
afterEach(() => { act(() => screen?.unmount()); jest.useRealTimers(); });

test('uses live scooter GNSS immediately without asking for phone permission', async () => {
  await mount();
  expect(current.source).toBe('gnss');
  expect(current.coordinate).toEqual({ lat: 41.88, lng: -87.62 });
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
});

test('the initial phone fix centers the map before the watch emits its first update', async () => {
  connection('disconnected');
  jest.mocked(Location.getCurrentPositionAsync).mockResolvedValue(position(30.62, -96.34));
  await mount();
  expect(current.coordinate).toMatchObject({ lat: 30.62, lng: -96.34 });
  expect(Location.getCurrentPositionAsync).toHaveBeenCalledWith(expect.objectContaining({ mayShowUserSettingsDialog: false }));
});

test.each(['disconnected', 'connecting', 'no fix', 'no packet', 'stale', 'lost', 'invalid'])('automatically starts phone GPS for %s scooter GNSS', async (condition) => {
  if (condition === 'disconnected' || condition === 'connecting') connection(condition);
  if (condition === 'no fix') gnss({ latestPacket: { ...useGnss().latestPacket!, gnss_fix: false } });
  if (condition === 'no packet') gnss({ latestPacket: null });
  if (condition === 'stale' || condition === 'lost') gnss({ connectionFreshness: condition });
  if (condition === 'invalid') gnss({ latestPacket: { ...useGnss().latestPacket!, lat: 999 } });
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(position());
  await mount();
  expect(current.source).toBe('phone');
  expect(current.coordinate).toMatchObject({ lat: 42, lng: -88 });
  expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(Location.watchPositionAsync).toHaveBeenCalledTimes(1);
  expect(Location.watchPositionAsync).toHaveBeenCalledWith(
    expect.objectContaining({ mayShowUserSettingsDialog: false }),
    expect.any(Function),
    expect.any(Function),
  );
});

test('falls back on disconnect and stops the phone watch when scooter GNSS returns', async () => {
  await mount();
  connection('disconnected');
  await refresh();
  act(() => onPosition(position()));
  expect(current.source).toBe('phone');
  expect(current.coordinate).toMatchObject({ lat: 42, lng: -88 });
  connection('connected');
  await refresh();
  expect(current.source).toBe('gnss');
  expect(current.coordinate).toEqual({ lat: 41.88, lng: -87.62 });
  expect(remove).toHaveBeenCalledTimes(1);
});

test('explicit Phone GPS selection stays selected when a scooter fix returns', async () => {
  await mount();
  await act(async () => current.selectSource('phone'));
  act(() => onPosition(position()));
  connection('disconnected'); await refresh();
  connection('connected'); await refresh();
  expect(current.source).toBe('phone');
  expect(current.coordinate).toMatchObject({ lat: 42, lng: -88 });
  await act(async () => current.selectSource('gnss'));
  expect(current.source).toBe('gnss');
  expect(remove).toHaveBeenCalledTimes(1);
});

test('denied permission shows a useful state and Phone GPS retries it', async () => {
  connection('disconnected');
  jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue({ status: 'denied' } as Location.LocationPermissionResponse);
  await mount();
  expect(current.coordinate).toBeNull();
  expect(current.status).toContain('Location access is off');
  expect(Location.watchPositionAsync).not.toHaveBeenCalled();
  jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue({ status: 'granted' } as Location.LocationPermissionResponse);
  await act(async () => current.selectSource('phone'));
  act(() => onPosition(position()));
  expect(current.coordinate).toMatchObject({ lat: 42, lng: -88 });
});

test('phone location switched off does not prompt and a fresh scooter GNSS fix still works', async () => {
  gnss({ connectionFreshness: 'lost' });
  jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(false);
  await mount();
  expect(current.source).toBe('phone');
  expect(current.status).toContain('Phone location is off');
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  expect(Location.watchPositionAsync).not.toHaveBeenCalled();
  gnss({ connectionFreshness: 'fresh' });
  await refresh();
  expect(current.source).toBe('gnss');
  expect(current.coordinate).toEqual({ lat: 41.88, lng: -87.62 });
});

test('old cached phone fixes are rejected and live fixes expire without updates', async () => {
  connection('disconnected');
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(position(42, -88, Date.now() - 25000));
  await mount();
  expect(current.coordinate).toBeNull();
  act(() => onPosition(position()));
  expect(current.coordinate).not.toBeNull();
  act(() => jest.advanceTimersByTime(25000));
  expect(current.coordinate).toBeNull();
});

test('a late cached result cannot overwrite a newer live fix', async () => {
  connection('disconnected');
  let resolveCache!: (value: Location.LocationObject) => void;
  jest.mocked(Location.getLastKnownPositionAsync).mockReturnValue(new Promise(resolve => { resolveCache = resolve; }));
  await mount();
  act(() => onPosition(position(43, -89)));
  await act(async () => resolveCache(position(42, -88, Date.now() - 5000)));
  expect(current.coordinate).toMatchObject({ lat: 43, lng: -89 });
});

test('only the focused screen starts phone GPS and blur stops its watcher', async () => {
  connection('disconnected');
  jest.mocked(useIsFocused).mockReturnValue(false);
  await mount();
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  jest.mocked(useIsFocused).mockReturnValue(true);
  await refresh();
  act(() => onPosition(position()));
  jest.mocked(useIsFocused).mockReturnValue(false);
  await refresh();
  expect(remove).toHaveBeenCalledTimes(1);
  expect(current.coordinate).toBeNull();
});

test('watch errors clear the routing origin instead of leaving stale coordinates', async () => {
  connection('disconnected'); await mount();
  act(() => onPosition(position()));
  act(() => onError('GPS unavailable'));
  expect(current.coordinate).toBeNull();
  expect(current.status).toContain('Phone location is unavailable');
});
