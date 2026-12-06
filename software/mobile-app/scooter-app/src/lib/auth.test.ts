jest.mock('./supabase', () => ({
  supabase: { auth: {
    signUp: jest.fn(),
    resend: jest.fn(),
    setSession: jest.fn().mockResolvedValue({ error: null }),
    getUser: jest.fn().mockResolvedValue({ data: { user: null } }),
    signInWithPassword: jest.fn(),
    resetPasswordForEmail: jest.fn(),
    updateUser: jest.fn(),
    getSession: jest.fn().mockResolvedValue({ data: { session: { user: { id: 'existing' } } } }),
  } },
}));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('expo-auth-session', () => ({ makeRedirectUri: jest.fn(({ path }: { path: string }) => 'your-new-scheme://' + path) }));

import { handleEmailConfirmationUrl, resendConfirmationEmail, signUp, requestPasswordReset, completePasswordReset, handlePasswordRecoveryUrl } from './auth';
import { supabase } from './supabase';

test('username-only signup never reaches the auth server', async () => {
  await expect(signUp('rider', 'a long passphrase')).rejects.toThrow('email');
  expect(supabase.auth.signUp).not.toHaveBeenCalled();
});

test('invalid email and weak reset passwords never reach the auth server', async () => {
  await expect(requestPasswordReset('rider@test.local')).rejects.toThrow();
  await expect(completePasswordReset('short')).rejects.toThrow();
  expect(supabase.auth.resetPasswordForEmail).not.toHaveBeenCalled();
  expect(supabase.auth.updateUser).not.toHaveBeenCalled();
});

test('an existing login does not make a tokenless recovery link valid', async () => {
  await expect(handlePasswordRecoveryUrl('your-new-scheme://auth/reset-password')).rejects.toThrow('invalid');
  expect(supabase.auth.getSession).not.toHaveBeenCalled();
});


test('signup sends the approved app callback instead of the default site URL', async () => {
  jest.mocked(supabase.auth.signUp).mockResolvedValue({ data: { user: null, session: null }, error: null });
  await signUp('rider@example.com', 'a long passphrase');
  expect(supabase.auth.signUp).toHaveBeenCalledWith({
    email: 'rider@example.com', password: 'a long passphrase',
    options: { emailRedirectTo: 'https://matrix2-account.supermesa18.chatgpt.site/' },
  });
});

test('resending confirmation uses the same app callback', async () => {
  await resendConfirmationEmail('rider@example.com');
  expect(supabase.auth.resend).toHaveBeenCalledWith({
    type: 'signup', email: 'rider@example.com',
    options: { emailRedirectTo: 'https://matrix2-account.supermesa18.chatgpt.site/' },
  });
});

test('confirmation links establish the verified session', async () => {
  expect(await handleEmailConfirmationUrl('your-new-scheme://auth/callback#type=signup&access_token=access&refresh_token=refresh')).toBe(true);
  expect(supabase.auth.setSession).toHaveBeenCalledWith({ access_token: 'access', refresh_token: 'refresh' });
});

test('confirmation handling leaves OAuth and recovery to their existing handlers', async () => {
  expect(await handleEmailConfirmationUrl('your-new-scheme://auth/callback#access_token=access&refresh_token=refresh')).toBe(false);
  expect(await handleEmailConfirmationUrl('your-new-scheme://auth/reset-password#type=recovery')).toBe(false);
});

test('expired confirmation links report a useful error', async () => {
  await expect(handleEmailConfirmationUrl('your-new-scheme://auth/callback#error_code=otp_expired&error_description=Email+link+expired')).rejects.toThrow('Email link expired');
});


test('reset requests open the public account page on any device', async () => {
  await requestPasswordReset('rider@example.com');
  expect(supabase.auth.resetPasswordForEmail).toHaveBeenCalledWith('rider@example.com', {
    redirectTo: 'https://matrix2-account.supermesa18.chatgpt.site/',
  });
});

test('native recovery callbacks restore their session', async () => {
  expect(await handlePasswordRecoveryUrl('your-new-scheme://auth/reset-password#access_token=access&refresh_token=refresh&type=recovery')).toBe(true);
  expect(supabase.auth.setSession).toHaveBeenLastCalledWith({ access_token: 'access', refresh_token: 'refresh' });
});
