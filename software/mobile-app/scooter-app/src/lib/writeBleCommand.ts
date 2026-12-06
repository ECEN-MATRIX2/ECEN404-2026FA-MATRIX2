import { Buffer } from 'buffer';

// One LF-delimited command, fragmented by bytes for the default BLE payload.
// Never retry an uncertain write: it may already have reached the ESP.
export async function writeBleCommand(line: string, write: (base64: string) => Promise<void>) {
  const bytes = Buffer.from(line, 'utf8');
  for (let offset = 0; offset < bytes.length; offset += 20) {
    // Encode a range directly; do not rely on a typed-array view retaining
    // Buffer methods on every React Native JavaScript engine.
    await write(bytes.toString('base64', offset, Math.min(offset + 20, bytes.length)));
  }
}
