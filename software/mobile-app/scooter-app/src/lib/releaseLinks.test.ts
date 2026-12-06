import { validatedPrivacyPolicyUrl } from './releaseLinks';

test('accepts an approved public HTTPS privacy link and rejects unsafe or missing links', () => {
  expect(validatedPrivacyPolicyUrl(' https://support.example.com/privacy ')).toBe('https://support.example.com/privacy');
  expect(validatedPrivacyPolicyUrl(undefined)).toBeNull();
  expect(validatedPrivacyPolicyUrl('http://support.example.com/privacy')).toBeNull();
  expect(validatedPrivacyPolicyUrl('https://user:password@support.example.com/privacy')).toBeNull();
  expect(validatedPrivacyPolicyUrl('not a URL')).toBeNull();
});
