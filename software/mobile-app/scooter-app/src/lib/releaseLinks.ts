import { Alert, Linking } from 'react-native';

// Set this to the approved public HTTPS policy before making a Play release.
export function validatedPrivacyPolicyUrl(value?: string): string | null {
  const configuredPrivacyUrl = value?.trim();
  if (!configuredPrivacyUrl) return null;
  try {
    const url = new URL(configuredPrivacyUrl);
    if (url.protocol === 'https:' && url.hostname && !url.username && !url.password)
      return url.toString();
  } catch {}
  return null;
}

export const privacyPolicyUrl = validatedPrivacyPolicyUrl(process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL);
export async function openPrivacyPolicy() {
  if (!privacyPolicyUrl) return;
  try {
    await Linking.openURL(privacyPolicyUrl);
  } catch {
    Alert.alert('Could not open privacy policy', 'Check your connection and try again.');
  }
}
