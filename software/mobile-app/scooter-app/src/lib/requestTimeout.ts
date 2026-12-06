// Bound a stalled cloud request so sign-in and saved-ride retry can recover.
// Preserve cancellation from the caller instead of replacing its signal.
export function withRequestTimeout(fetchImpl: typeof fetch = fetch, timeoutMs = 20000): typeof fetch {
  return async (input, init) => {
    const controller = new AbortController();
    const originalSignal = init?.signal;
    const abort = () => controller.abort();
    if (originalSignal?.aborted) abort();
    else originalSignal?.addEventListener('abort', abort, { once: true });
    const timeout = setTimeout(abort, timeoutMs);
    try {
      return await fetchImpl(input, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timeout);
      originalSignal?.removeEventListener('abort', abort);
    }
  };
}
