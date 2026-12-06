export function withBleTimeout<T>(operation: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    operation.then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
  });
}

export function describeBleError(error: unknown): string {
  if (typeof error !== 'object' || error === null) return String(error ?? 'Unknown BLE error');
  const fields = error as Record<string, unknown>;
  const parts = ['message', 'reason', 'errorCode', 'attErrorCode', 'androidErrorCode', 'iosErrorCode']
    .filter(key => fields[key] !== undefined && fields[key] !== null && fields[key] !== '')
    .map(key => key === 'message' ? String(fields[key]) : `${key}: ${fields[key]}`);
  return parts.join(' | ') || 'Unknown BLE error';
}
