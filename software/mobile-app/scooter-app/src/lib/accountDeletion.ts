import { supabase } from './supabase';
import { removeLocalAccountData } from '../db/accountData';

export async function deleteCurrentAccount() {
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) throw new Error('Sign in again before deleting your account.');
  const { error } = await supabase.rpc('delete_own_account');
  if (error) throw new Error('Account deletion could not be completed. Your local rides have been kept. Please retry when online.');
  try {
    removeLocalAccountData(user.id);
  } finally {
    // The server account no longer exists. Remove this device's cached session
    // even if its disk is unavailable; do not issue remote requests with it.
    await supabase.auth.signOut({ scope: 'local' });
  }
}
