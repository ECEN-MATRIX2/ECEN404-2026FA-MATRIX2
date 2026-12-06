import { Session } from '@supabase/supabase-js';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { Alert, Linking } from 'react-native';
import {
  ensureProfileForCurrentUser,
  handlePasswordRecoveryUrl,
  handleEmailConfirmationUrl,
} from '../lib/auth';
import { supabase } from '../lib/supabase';
import { AUTHENTICATION_ENABLED } from '../lib/authMode';

type AuthContextType = {
  session: Session | null;
  loading: boolean;
  passwordRecovery: boolean;
  finishPasswordRecovery: () => void;
};

const AuthContext = createContext<AuthContextType>({
  session: null,
  loading: true,
  passwordRecovery: false,
  finishPasswordRecovery: () => undefined,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(AUTHENTICATION_ENABLED);
  const [passwordRecovery, setPasswordRecovery] = useState(false);

  useEffect(() => {
    if (!AUTHENTICATION_ENABLED) return;
    let active = true;

    async function openAuthUrl(url: string) {
      try {
        if (await handleEmailConfirmationUrl(url)) return;
        const isRecovery = await handlePasswordRecoveryUrl(url);
        if (active && isRecovery) {
          setPasswordRecovery(true);
        }
      } catch (error) {
        if (active) {
          Alert.alert(
            'Authentication link failed',
            error instanceof Error ? error.message : 'Unable to open this authentication link.'
          );
        }
      }
    }

    async function initialize() {
      const [{ data }, initialUrl] = await Promise.all([
        supabase.auth.getSession(),
        Linking.getInitialURL(),
      ]);
      if (!active) return;

      setSession(data.session ?? null);
      if (data.session) void ensureProfileForCurrentUser();
      if (initialUrl) await openAuthUrl(initialUrl);
      if (active) setLoading(false);
    }

    void initialize().catch(() => {
      if (active) {
        setSession(null);
        setLoading(false);
        Alert.alert('Unable to restore session', 'Please sign in again.');
      }
    });

    const linkingSubscription = Linking.addEventListener('url', ({ url }) => {
      void openAuthUrl(url);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession ?? null);
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecovery(true);
      }
      if (!nextSession) setPasswordRecovery(false);
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
      linkingSubscription.remove();
    };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        loading,
        passwordRecovery,
        finishPasswordRecovery: () => setPasswordRecovery(false),

      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
