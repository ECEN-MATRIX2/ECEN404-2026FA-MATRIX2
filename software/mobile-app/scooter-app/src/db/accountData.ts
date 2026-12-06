import { db } from './database';

// Called only after the server confirms the user's explicit account deletion.
// Never clear the database: another account may have unsynced rides on this phone.
export function removeLocalAccountData(userId: string) {
  db.withTransactionSync(() => {
    db.runSync(`DELETE FROM session_samples WHERE session_id IN (
      SELECT id FROM sessions WHERE user_id = ?
      UNION SELECT id FROM cloud_ride_queue WHERE user_id = ?
    )`, [userId, userId]);
    db.runSync('DELETE FROM sessions WHERE user_id = ?', [userId]);
    db.runSync(`DELETE FROM cloud_packet_queue WHERE ride_id IN (
      SELECT id FROM cloud_ride_queue WHERE user_id = ?
    )`, [userId]);
    db.runSync('DELETE FROM cloud_ride_queue WHERE user_id = ?', [userId]);
  });
}
