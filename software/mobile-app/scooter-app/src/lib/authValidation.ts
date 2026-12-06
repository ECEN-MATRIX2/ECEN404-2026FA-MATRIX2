export function normalizeEmail(value: string): string {
  const email = value.trim().toLowerCase();
  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.endsWith('@test.local')
  ) {
    throw new Error('Enter a valid email address that can receive account emails.');
  }
  return email;
}

export function validateNewPassword(password: string): void {
  if (password.length < 12 || password.trim().length === 0) {
    throw new Error('Use a password with at least 12 characters.');
  }
}
