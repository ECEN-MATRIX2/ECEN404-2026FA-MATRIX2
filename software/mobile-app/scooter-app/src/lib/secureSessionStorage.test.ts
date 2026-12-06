import * as SecureStore from 'expo-secure-store';
import { Buffer } from 'buffer';
import { secureSessionStorage } from './secureSessionStorage';

const mockValues = new Map<string, string>();
let mockFailWrite: (key: string) => boolean = () => false;
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockValues.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    if (require('buffer').Buffer.byteLength(value, 'utf8') > 2048) throw new Error('Oversized value');
    if (mockFailWrite(key)) throw new Error('Storage write failed');
    mockValues.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => { mockValues.delete(key); }),
}));

beforeEach(() => {
  mockValues.clear();
  mockFailWrite = () => false;
  jest.clearAllMocks();
});
const googleSession = JSON.stringify({
  access_token: 'access'.repeat(500), refresh_token: 'refresh'.repeat(100),
  user: { name: 'Rider \u{1f6b2} \u0645\u0631\u062d\u0628\u0627'.repeat(200) },
});

test('large Google sessions round-trip with every encrypted write below the limit', async () => {
  await secureSessionStorage.setItem('session', googleSession);
  expect(await secureSessionStorage.getItem('session')).toBe(googleSession);
  for (const [, value] of jest.mocked(SecureStore.setItemAsync).mock.calls) {
    expect(Buffer.byteLength(value, 'utf8')).toBeLessThanOrEqual(1800);
  }
});
test('existing directly stored sessions stay readable and migrate on the next save', async () => {
  mockValues.set('session', googleSession);
  expect(await secureSessionStorage.getItem('session')).toBe(googleSession);
  await secureSessionStorage.setItem('session', googleSession);
  expect(mockValues.get('session')).not.toBe(googleSession);
  expect(await secureSessionStorage.getItem('session')).toBe(googleSession);
});
test('small values remain directly stored', async () => {
  await secureSessionStorage.setItem('verifier', 'a-small-pkce-verifier');
  expect(mockValues.size).toBe(1);
  expect(await secureSessionStorage.getItem('verifier')).toBe('a-small-pkce-verifier');
});
test('shrinking a session removes old encrypted chunks', async () => {
  await secureSessionStorage.setItem('session', googleSession);
  await secureSessionStorage.setItem('session', 'small-session');
  expect(Object.fromEntries(mockValues)).toEqual({ session: 'small-session' });
});
test('session refresh replaces and removes the old generation', async () => {
  await secureSessionStorage.setItem('session', googleSession);
  const oldKeys = [...mockValues.keys()].filter(key => key !== 'session');
  await secureSessionStorage.setItem('session', googleSession + 'updated');
  expect(await secureSessionStorage.getItem('session')).toBe(googleSession + 'updated');
  expect(oldKeys.every(key => !mockValues.has(key))).toBe(true);
});
test('logout removes both the root and session chunks', async () => {
  await secureSessionStorage.setItem('session', googleSession);
  await secureSessionStorage.removeItem('session');
  expect(mockValues.size).toBe(0);
  expect(await secureSessionStorage.getItem('session')).toBeNull();
});
test.each(['chunk', 'root'])('a failed %s write preserves the previous session', async (failure) => {
  await secureSessionStorage.setItem('session', googleSession);
  const previous = Object.fromEntries(mockValues);
  mockFailWrite = key => failure === 'root' ? key === 'session' : key.endsWith('.1');
  await expect(secureSessionStorage.setItem('session', googleSession + 'updated')).rejects.toThrow('Storage write failed');
  expect(await secureSessionStorage.getItem('session')).toBe(googleSession);
  expect(Object.fromEntries(mockValues)).toEqual(previous);
});
test('missing chunks never produce a partial session', async () => {
  await secureSessionStorage.setItem('session', googleSession);
  mockValues.delete([...mockValues.keys()].find(key => key.endsWith('.0'))!);
  expect(await secureSessionStorage.getItem('session')).toBeNull();
});
test('concurrent session reads and writes are ordered', async () => {
  const [, firstRead, , secondRead] = await Promise.all([
    secureSessionStorage.setItem('session', googleSession),
    secureSessionStorage.getItem('session'),
    secureSessionStorage.setItem('session', 'next-session'),
    secureSessionStorage.getItem('session'),
  ]);
  expect(firstRead).toBe(googleSession);
  expect(secondRead).toBe('next-session');
  expect(mockValues.size).toBe(1);
});
