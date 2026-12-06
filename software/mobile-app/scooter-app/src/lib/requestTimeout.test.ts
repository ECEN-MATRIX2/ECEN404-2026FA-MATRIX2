import { withRequestTimeout } from './requestTimeout';
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
test('a stalled request aborts and releases its timer', async () => {
  const request = jest.fn((_input, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(new Error('aborted')));
  }));
  const pending = withRequestTimeout(request as typeof fetch, 1000)('https://test.example.com');
  const rejected = expect(pending).rejects.toThrow('aborted');
  jest.advanceTimersByTime(1000);
  await rejected;
  expect(jest.getTimerCount()).toBe(0);
});
test('caller cancellation is honored and request headers/body are preserved', async () => {
  const original = new AbortController();
  const request = jest.fn(async (_input, options) => ({ ok: true, signal: options.signal }));
  await withRequestTimeout(request as unknown as typeof fetch)('https://test.example.com', {
    method: 'POST', body: '{}', headers: { apikey: 'public' }, signal: original.signal,
  });
  expect(request.mock.calls[0][1]).toMatchObject({ method: 'POST', body: '{}', headers: { apikey: 'public' } });
  expect(jest.getTimerCount()).toBe(0);
  const stalled = jest.fn((_input, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(new Error('cancelled')));
  }));
  const pending = withRequestTimeout(stalled as typeof fetch)('https://test.example.com', { signal: original.signal });
  const rejected = expect(pending).rejects.toThrow('cancelled');
  original.abort();
  await rejected;
  expect(jest.getTimerCount()).toBe(0);
});
