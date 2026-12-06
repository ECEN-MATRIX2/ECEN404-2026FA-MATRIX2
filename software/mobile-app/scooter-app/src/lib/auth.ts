import { supabase } from './supabase';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';
import { normalizeEmail, validateNewPassword } from './authValidation';

WebBrowser.maybeCompleteAuthSession();

const EMAIL_AUTH_REDIRECT = 'https://matrix2-account.supermesa18.chatgpt.site/';

function authCallbackRedirect() {
  const scheme = process.env.EXPO_PUBLIC_AUTH_SCHEME || 'your-new-scheme';
  return makeRedirectUri({
    scheme,
    path: 'auth/callback',
    native: `${scheme}://auth/callback`,
  });
}

export async function signUp(identifier: string, password: string) {
  const email = normalizeEmail(identifier);
  validateNewPassword(password);
  const result = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: EMAIL_AUTH_REDIRECT },
  });
  if (!result.error && result.data.session) await ensureProfileForCurrentUser();
  return result;
}

export async function resendConfirmationEmail(identifier: string) {
  return supabase.auth.resend({
    type: 'signup',
    email: normalizeEmail(identifier),
    options: { emailRedirectTo: EMAIL_AUTH_REDIRECT },
  });
}

export async function handleEmailConfirmationUrl(url: string) {
  const parsed = new URL(url);
  const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
  const getParam = (name: string) => parsed.searchParams.get(name) ?? hashParams.get(name);
  const isCallback = parsed.host === 'auth' && parsed.pathname === '/callback'
    || parsed.pathname === '/auth/callback';
  if (!isCallback) return false;
  const type = getParam('type');
  // OAuth callbacks are completed by the browser session; email links arrive here.
  if (type !== 'signup' && type !== 'email' && getParam('error_code') !== 'otp_expired') return false;
  const errorDescription = getParam('error_description') ?? getParam('error');
  if (errorDescription) throw new Error(errorDescription);
  const code = getParam('code');
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
  } else {
    const accessToken = getParam('access_token');
    const refreshToken = getParam('refresh_token');
    if (!accessToken || !refreshToken) throw new Error('This confirmation link is invalid or has expired. Request a new verification email.');
    const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
    if (error) throw error;
  }
  await ensureProfileForCurrentUser();
  return true;
}

export async function signIn(identifier: string, password: string) {
  const email = normalizeEmail(identifier);
  const result = await supabase.auth.signInWithPassword({ email, password });
  if (!result.error) await ensureProfileForCurrentUser();
  return result;
}

export async function signOut() {
  return supabase.auth.signOut();
}

export async function requestPasswordReset(email: string) {
  const normalizedEmail = normalizeEmail(email);
  return supabase.auth.resetPasswordForEmail(normalizedEmail, {
    redirectTo: EMAIL_AUTH_REDIRECT,
  });
}

export async function completePasswordReset(password: string) {
  validateNewPassword(password);
  return supabase.auth.updateUser({ password });
}

export function isPasswordRecoveryUrl(url: string) {
  const parsed = new URL(url);
  const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
  return (
    parsed.pathname.includes('reset-password') ||
    parsed.host === 'reset-password' ||
    parsed.searchParams.get('type') === 'recovery' ||
    hashParams.get('type') === 'recovery'
  );
}

export async function handlePasswordRecoveryUrl(url: string) {
  if (!isPasswordRecoveryUrl(url)) {
    return false;
  }

  const parsed = new URL(url);
  const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
  const getParam = (name: string) =>
    parsed.searchParams.get(name) ?? hashParams.get(name);
  const errorDescription = getParam('error_description');

  if (errorDescription) {
    throw new Error(errorDescription.replace(/\+/g, ' '));
  }

  const code = getParam('code');
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return true;
  }

  const accessToken = getParam('access_token');
  const refreshToken = getParam('refresh_token');
  if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (error) throw error;
    return true;
  }

  throw new Error('This password reset link is invalid or has expired.');
}

export async function signInWithGoogle() {
  const redirectTo = authCallbackRedirect();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      // Navigate the current page on web so popup blockers cannot stop login.
      skipBrowserRedirect: Platform.OS !== 'web',
    },
  });

  if (error) return { error };
  if (Platform.OS === 'web') return { error: null };
  if (!data.url) {
    return { error: new Error('Google sign-in did not return an authorization page. Please try again.') };
  }

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') {
    return { error: null, cancelled: true };
  }

  const callbackUrl = new URL(result.url);
  const hashParams = new URLSearchParams(callbackUrl.hash.replace(/^#/, ''));
  const getParam = (name: string) =>
    callbackUrl.searchParams.get(name) ?? hashParams.get(name);
  const providerError = getParam('error_description') ?? getParam('error');
  if (providerError) return { error: new Error(providerError) };

  const code = getParam('code');
  const accessToken = getParam('access_token');
  const refreshToken = getParam('refresh_token');
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return { error };
  } else if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (error) return { error };
  } else {
    return { error: new Error('Google sign-in returned without a session. Please try again.') };
  }

  await ensureProfileForCurrentUser();
  return { error: null };
}

export async function ensureProfileForCurrentUser() {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    await supabase.from('profiles').upsert({
      id: user.id,
      email: user.email,
    });
  }
}
