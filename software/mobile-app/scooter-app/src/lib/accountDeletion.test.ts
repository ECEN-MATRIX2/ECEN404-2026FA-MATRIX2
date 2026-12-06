jest.mock('./supabase', () => ({ supabase: { rpc: jest.fn(), auth: { getUser: jest.fn(), signOut: jest.fn() } } }));
jest.mock('../db/accountData', () => ({ removeLocalAccountData: jest.fn() }));
import { supabase } from './supabase';
import { removeLocalAccountData } from '../db/accountData';
import { deleteCurrentAccount } from './accountDeletion';

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(supabase.auth.getUser).mockResolvedValue({ data: { user: { id: 'alice' } }, error: null } as any);
  jest.mocked(supabase.rpc).mockResolvedValue({ error: null } as any);
  jest.mocked(supabase.auth.signOut).mockResolvedValue({ error: null });
});
test('only clears owner data after the server confirms account deletion', async () => {
  await deleteCurrentAccount();
  expect(supabase.rpc).toHaveBeenCalledWith('delete_own_account');
  expect(removeLocalAccountData).toHaveBeenCalledWith('alice');
  expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
});
test('offline/server errors preserve saved rides and session for retry', async () => {
  jest.mocked(supabase.rpc).mockResolvedValue({ error: { message: 'offline' } } as any);
  await expect(deleteCurrentAccount()).rejects.toThrow('local rides have been kept');
  expect(removeLocalAccountData).not.toHaveBeenCalled();
  expect(supabase.auth.signOut).not.toHaveBeenCalled();
});
test('an invalid session cannot request deletion', async () => {
  jest.mocked(supabase.auth.getUser).mockResolvedValue({ data: { user: null }, error: null } as any);
  await expect(deleteCurrentAccount()).rejects.toThrow('Sign in again');
  expect(supabase.rpc).not.toHaveBeenCalled();
});
test('a disk error after deletion still clears the now-invalid session', async () => {
  jest.mocked(removeLocalAccountData).mockImplementationOnce(() => { throw new Error('disk unavailable'); });
  await expect(deleteCurrentAccount()).rejects.toThrow('disk unavailable');
  expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
});
