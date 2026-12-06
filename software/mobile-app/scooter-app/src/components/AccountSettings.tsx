import { useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '../providers/AuthProvider';
import { useRideSession } from '../context/RideSessionContext';
import { useConnection } from '../context/ConnectionContext';
import { deleteCurrentAccount } from '../lib/accountDeletion';
import { dashboardTheme as c } from '../styles/theme';
import { openPrivacyPolicy, privacyPolicyUrl } from '../lib/releaseLinks';

export default function AccountSettings() {
  const { session } = useAuth();
  const { isRideActive } = useRideSession();
  const { connectionState } = useConnection();
  const [visible, setVisible] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!session) return null;
  const riding = isRideActive || connectionState !== 'disconnected';
  function close() {
    if (busy) return;
    setVisible(false); setConfirmation(''); setError('');
  }
  async function remove() {
    if (busy || confirmation !== 'DELETE' || riding) return;
    setBusy(true); setError('');
    try { await deleteCurrentAccount(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Account deletion failed. Please retry.'); }
    finally { setBusy(false); }
  }
  return <View style={styles.card}>
    <Text style={styles.title}>Account</Text>
    <Text style={styles.body}>{session.user.email}</Text>
    {privacyPolicyUrl && <Pressable accessibilityRole="link" accessibilityLabel="Privacy policy"
      onPress={() => void openPrivacyPolicy()} style={styles.link}>
      <Text style={styles.body}>Privacy policy</Text>
    </Pressable>}
    <Pressable accessibilityRole="button" accessibilityLabel="Delete account" onPress={() => setVisible(true)} style={styles.link}>
      <Text style={styles.danger}>Delete account</Text>
    </Pressable>
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.overlay}>
        <View accessibilityViewIsModal style={styles.dialog}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16 }}>
          <Text accessibilityRole="header" style={styles.title}>Delete your account?</Text>
          <Text style={styles.body}>This permanently deletes your account, cloud rides, and this account's saved rides on this phone. This cannot be undone.</Text>
          <Text style={styles.body}>Other devices may retain offline copies until you remove them. Uninstall the app or clear its app data on those devices.</Text>
          {riding ? <Text style={styles.danger}>End your ride and disconnect your scooter before deleting your account.</Text> : <>
            <Text style={styles.body}>Type DELETE to confirm.</Text>
            <TextInput accessibilityLabel="Type DELETE to confirm account deletion" value={confirmation} onChangeText={setConfirmation}
              autoCapitalize="characters" autoCorrect={false} editable={!busy} style={styles.input} />
          </>}
          {!!error && <Text accessibilityRole="alert" style={styles.danger}>{error}</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel="Delete permanently" disabled={busy || confirmation !== 'DELETE' || riding}
            style={[styles.delete, (busy || confirmation !== 'DELETE' || riding) && { opacity: 0.45 }]}
            onPress={() => { Keyboard.dismiss(); Alert.alert('Permanently delete account', 'Your account and associated rides will be deleted.', [
              { text: 'Cancel', style: 'cancel' }, { text: 'Delete permanently', style: 'destructive', onPress: () => void remove() },
            ]); }}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700' }}>Delete permanently</Text>}
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy} onPress={close} style={styles.link}><Text style={styles.body}>Cancel</Text></Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  </View>;
}
const styles = StyleSheet.create({
  card: { padding: 16, borderColor: c.border, borderWidth: 1, borderRadius: 17, gap: 10 },
  title: { color: c.text, fontSize: 17, fontWeight: '700' },
  body: { color: c.muted, lineHeight: 21 },
  danger: { color: '#C23B52', lineHeight: 21 },
  link: { paddingVertical: 10 },
  overlay: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(20,6,10,0.65)', padding: 24 },
  dialog: { backgroundColor: c.surface, borderRadius: 20, padding: 22, maxHeight: '90%' },
  input: { borderColor: c.border, borderWidth: 1, borderRadius: 10, padding: 12, color: c.text },
  delete: { padding: 14, borderRadius: 10, backgroundColor: '#9F1E38', alignItems: 'center' },
});
