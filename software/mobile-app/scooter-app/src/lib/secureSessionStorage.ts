import * as SecureStore from 'expo-secure-store';
import { Buffer } from 'buffer';

// ASCII chunks stay safely below SecureStore's 2048-byte value limit.
const CHUNK_SIZE = 1800;
const PREFIX = 'MATRIX2_SECURE_CHUNKS_V1:';
type Manifest = { generation: string; count: number };
const pending = new Map<string, Promise<unknown>>();

function serialized<T>(key: string, action: () => Promise<T>): Promise<T> {
  const result = (pending.get(key) ?? Promise.resolve()).catch(() => {}).then(action);
  pending.set(key, result);
  void result.finally(() => {
    if (pending.get(key) === result) pending.delete(key);
  }).catch(() => {});
  return result;
}

function manifest(value: string | null): Manifest | null {
  if (!value?.startsWith(PREFIX)) return null;
  const parsed = JSON.parse(value.slice(PREFIX.length)) as Manifest;
  if (!/^[a-z0-9-]+$/.test(parsed.generation) ||
      !Number.isSafeInteger(parsed.count) || parsed.count < 1 || parsed.count > 10000) {
    throw new Error('Invalid secure session storage metadata.');
  }
  return parsed;
}

function chunkKey(key: string, entry: Manifest, index: number) {
  return `${key}.matrix2.${entry.generation}.${index}`;
}

async function removeChunks(key: string, entry: Manifest | null) {
  if (!entry) return;
  await Promise.all(Array.from({ length: entry.count }, (_, index) =>
    SecureStore.deleteItemAsync(chunkKey(key, entry, index))));
}

export const secureSessionStorage = {
  getItem: (key: string): Promise<string | null> => serialized(key, async () => {
    const stored = await SecureStore.getItemAsync(key);
    const entry = manifest(stored);
    // Older versions stored the session directly. Preserve those logins.
    if (!entry) return stored;
    const chunks = await Promise.all(Array.from({ length: entry.count }, (_, index) =>
      SecureStore.getItemAsync(chunkKey(key, entry, index))));
    // Never hand a partial session to the authentication client.
    if (chunks.some((chunk) => chunk === null)) return null;
    return Buffer.from(chunks.join(''), 'base64').toString('utf8');
  }),

  setItem: (key: string, value: string): Promise<void> => serialized(key, async () => {
    const previous = manifest(await SecureStore.getItemAsync(key));
    if (Buffer.byteLength(value, 'utf8') <= CHUNK_SIZE && !value.startsWith(PREFIX)) {
      await SecureStore.setItemAsync(key, value);
    } else {
      // Write a new generation first, then atomically switch the small root value.
      // A failed write leaves the previous session intact.
      const encoded = Buffer.from(value, 'utf8').toString('base64');
      const entry: Manifest = {
        generation: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
        count: Math.ceil(encoded.length / CHUNK_SIZE),
      };
      try {
        for (let index = 0; index < entry.count; index++) {
          await SecureStore.setItemAsync(chunkKey(key, entry, index),
            encoded.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE));
        }
        await SecureStore.setItemAsync(key, PREFIX + JSON.stringify(entry));
      } catch (error) {
        await removeChunks(key, entry).catch(() => {});
        throw error;
      }
    }
    // Cleanup failure must not turn an already committed session into a login error.
    await removeChunks(key, previous).catch(() => {});
  }),

  removeItem: (key: string): Promise<void> => serialized(key, async () => {
    const previous = manifest(await SecureStore.getItemAsync(key));
    await SecureStore.deleteItemAsync(key);
    await removeChunks(key, previous);
  }),
};
