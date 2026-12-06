import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { signInWithGoogle } from './auth';
import { supabase } from './supabase';

jest.mock('./supabase', () => ({ supabase: {
  auth: {
    signInWithOAuth: jest.fn(), exchangeCodeForSession: jest.fn(),
    setSession: jest.fn(), getUser: jest.fn(),
  },
  from: jest.fn(),
} }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn(), openAuthSessionAsync: jest.fn() }));
jest.mock('expo-auth-session', () => ({ makeRedirectUri: jest.fn(({ native }: { native: string }) => native) }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.mocked(supabase.auth.signInWithOAuth).mockResolvedValue({
    data: { provider: 'google', url: 'https://example.com/authorize' }, error: null,
  });
  jest.mocked(supabase.auth.getUser).mockResolvedValue({ data: { user: null }, error: null } as any);
  jest.mocked(supabase.auth.setSession).mockResolvedValue({ error: null } as any);
  jest.mocked(supabase.auth.exchangeCodeForSession).mockResolvedValue({ error: null } as any);
});
afterEach(() => jest.restoreAllMocks());

function callback(url: string) {
  jest.mocked(WebBrowser.openAuthSessionAsync).mockResolvedValue({ type: 'success', url });
}

test('opens the authorization page and restores an implicit token session', async () => {
  callback('your-new-scheme://auth/callback#access_token=access&refresh_token=refresh');
  expect(await signInWithGoogle()).toEqual({ error: null });
  expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalledWith('https://example.com/authorize', 'your-new-scheme://auth/callback');
  expect(supabase.auth.setSession).toHaveBeenCalledWith({ access_token: 'access', refresh_token: 'refresh' });
  expect(supabase.auth.getUser).toHaveBeenCalled();
});

test('exchanges PKCE codes for a session', async () => {
  callback('your-new-scheme://auth/callback?code=auth-code');
  expect(await signInWithGoogle()).toEqual({ error: null });
  expect(supabase.auth.exchangeCodeForSession).toHaveBeenCalledWith('auth-code');
});

test('web uses page navigation instead of a popup', async () => {
  jest.replaceProperty(Platform, 'OS', 'web');
  expect(await signInWithGoogle()).toEqual({ error: null });
  expect(supabase.auth.signInWithOAuth).toHaveBeenCalledWith(expect.objectContaining({
    options: expect.objectContaining({ skipBrowserRedirect: false }),
  }));
  expect(WebBrowser.openAuthSessionAsync).not.toHaveBeenCalled();
});

test('reports provider errors instead of pretending login succeeded', async () => {
  callback('your-new-scheme://auth/callback#error=access_denied&error_description=Access+denied');
  expect((await signInWithGoogle()).error?.message).toBe('Access denied');
  expect(supabase.auth.getUser).not.toHaveBeenCalled();
});

test('rejects a callback without session credentials', async () => {
  callback('your-new-scheme://auth/callback');
  expect((await signInWithGoogle()).error?.message).toContain('without a session');
  expect(supabase.auth.getUser).not.toHaveBeenCalled();
});

test('reports session restoration failures', async () => {
  callback('your-new-scheme://auth/callback#access_token=access&refresh_token=refresh');
  const error = new Error('Session expired');
  jest.mocked(supabase.auth.setSession).mockResolvedValue({ error } as any);
  expect((await signInWithGoogle()).error).toBe(error);
  expect(supabase.auth.getUser).not.toHaveBeenCalled();
});

test('closing the browser cancels without showing a failure', async () => {
  jest.mocked(WebBrowser.openAuthSessionAsync).mockResolvedValue({ type: 'cancel' } as WebBrowser.WebBrowserAuthSessionResult);
  expect(await signInWithGoogle()).toEqual({ error: null, cancelled: true });
  expect(supabase.auth.getUser).not.toHaveBeenCalled();
});

test('does not open a browser when OAuth initialization fails', async () => {
  const error = new Error('Provider unavailable');
  jest.mocked(supabase.auth.signInWithOAuth).mockResolvedValue({ data: { provider: 'google', url: null }, error } as any);
  expect((await signInWithGoogle()).error).toBe(error);
  expect(WebBrowser.openAuthSessionAsync).not.toHaveBeenCalled();
});

test('the preview build returns Google login to its separate app', async () => {
  const original = process.env.EXPO_PUBLIC_AUTH_SCHEME;
  process.env.EXPO_PUBLIC_AUTH_SCHEME = 'matrix2-preview';
  try {
    callback('matrix2-preview://auth/callback#access_token=access&refresh_token=refresh');
    expect(await signInWithGoogle()).toEqual({ error: null });
    expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalledWith('https://example.com/authorize', 'matrix2-preview://auth/callback');
  } finally {
    if (original === undefined) delete process.env.EXPO_PUBLIC_AUTH_SCHEME;
    else process.env.EXPO_PUBLIC_AUTH_SCHEME = original;
  }
});
