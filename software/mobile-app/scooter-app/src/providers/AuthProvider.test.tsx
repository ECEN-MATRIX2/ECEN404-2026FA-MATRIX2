import { act } from 'react';
import { Linking } from 'react-native';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { AuthProvider, useAuth } from './AuthProvider';
import { supabase } from '../lib/supabase';
import { AUTHENTICATION_ENABLED } from '../lib/authMode';

const { create } = require('react-test-renderer');
jest.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: jest.fn(), onAuthStateChange: jest.fn() } } }));
jest.mock('../lib/auth', () => ({ ensureProfileForCurrentUser: jest.fn(), handlePasswordRecoveryUrl: jest.fn(), handleEmailConfirmationUrl: jest.fn() }));

test('restores authentication and responds to sign-in and sign-out', async () => {
  expect(AUTHENTICATION_ENABLED).toBe(true);
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
  const remove = jest.fn();
  jest.spyOn(Linking, 'addEventListener').mockReturnValue({ remove } as unknown as ReturnType<typeof Linking.addEventListener>);
  jest.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: null }, error: null });
  let onAuthChange!: (event: AuthChangeEvent, session: Session | null) => void;
  const unsubscribe = jest.fn();
  jest.mocked(supabase.auth.onAuthStateChange).mockImplementation((callback) => {
    onAuthChange = callback;
    return { data: { subscription: { id: 'test', callback, unsubscribe } } };
  });
  let auth!: ReturnType<typeof useAuth>;
  function Probe() { auth = useAuth(); return null; }
  let screen: ReturnType<typeof create>;
  await act(async () => { screen = create(<AuthProvider><Probe /></AuthProvider>); });
  try {
    expect(supabase.auth.getSession).toHaveBeenCalledTimes(1);
    expect(auth.loading).toBe(false);
    expect(auth.session).toBeNull();
    const session = { user: { id: 'rider' } } as Session;
    act(() => onAuthChange('SIGNED_IN', session));
    expect(auth.session).toBe(session);
    act(() => onAuthChange('SIGNED_OUT', null));
    expect(auth.session).toBeNull();
  } finally {
    act(() => screen.unmount());
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(1);
    jest.restoreAllMocks();
  }
});
