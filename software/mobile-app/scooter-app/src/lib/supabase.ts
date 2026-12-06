import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { secureSessionStorage } from './secureSessionStorage';
import { createClient } from '@supabase/supabase-js';
import { withRequestTimeout } from './requestTimeout';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: { fetch: withRequestTimeout() },
  auth: {
    storage: Platform.OS === 'web' ? AsyncStorage : secureSessionStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
  },
});
