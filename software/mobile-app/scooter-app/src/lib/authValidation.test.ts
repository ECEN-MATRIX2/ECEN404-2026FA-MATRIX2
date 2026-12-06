import { normalizeEmail, validateNewPassword } from './authValidation';

describe('account validation', () => {
  test('normalizes a recoverable email', () => {
    expect(normalizeEmail(' Rider@Example.com ')).toBe('rider@example.com');
  });
  test.each(['rider', '', 'rider@', 'rider@example', 'rider@test.local', 'a b@example.com'])('rejects invalid email %s', (email) => {
    expect(() => normalizeEmail(email)).toThrow();
  });
  test('requires a sufficiently long new password without modifying it', () => {
    expect(() => validateNewPassword('short')).toThrow();
    expect(() => validateNewPassword('            ')).toThrow();
    expect(() => validateNewPassword('a long passphrase')).not.toThrow();
  });
});
