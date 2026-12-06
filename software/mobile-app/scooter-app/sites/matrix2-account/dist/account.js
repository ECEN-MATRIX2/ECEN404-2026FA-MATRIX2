import { config } from './config.js';
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.hash.slice(1));
// Keep recovery credentials out of browser history, storage, links, and analytics.
history.replaceState(null, '', location.pathname);
let accessToken = params.get('access_token');
let saving = false;
function fail(message) {
  $('title').textContent = 'Let?s try a fresh link';
  $('message').textContent = message;
  $('message').className = 'error';
  $('reset').hidden = true;
  $('open-app').hidden = false;
  $('return').hidden = false;
}
async function authRequest(path, options = {}) {
  const response = await fetch(config.supabaseUrl + '/auth/v1/' + path, {
    ...options,
    headers: { apikey: config.publishableKey, Authorization: 'Bearer ' + accessToken,
      'Content-Type': 'application/json' },
    cache: 'no-store', referrerPolicy: 'no-referrer',
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.msg || data.message || 'Unable to update your password. Please try again.');
  return data;
}
async function initialize() {
  if (params.get('error') || params.get('error_description')) {
    fail('This email link has expired or was already used. Request a fresh link in MATRIX2.'); return;
  }
  const type = params.get('type');
  if (!accessToken || !['recovery', 'signup', 'email'].includes(type)) {
    fail('Open the newest email from MATRIX2 to verify your email or reset your password.'); return;
  }
  try {
    await authRequest('user');
    if (type === 'recovery') {
      $('title').textContent = 'A fresh start.';
      $('message').textContent = 'Choose a new password for your MATRIX2 account.';
      $('reset').hidden = false;
    } else {
      $('title').textContent = 'Email verified.';
      $('message').textContent = 'Your account is ready. Sign in to MATRIX2 and start your next ride.';
      $('open-app').hidden = false;
      $('return').hidden = false;
      accessToken = null;
    }
  } catch {
    fail('We could not verify this link. Check your connection, or request a fresh email in MATRIX2.');
  }
}
$('toggle').addEventListener('click', () => {
  const show = $('password').type === 'password';
  for (const id of ['password', 'confirmation']) $(id).type = show ? 'text' : 'password';
  $('toggle').textContent = show ? 'Hide' : 'Show';
  $('toggle').setAttribute('aria-label', show ? 'Hide passwords' : 'Show passwords');
});
$('reset').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (saving) return;
  const password = $('password').value;
  if (password.length < 12 || !password.trim()) { $('message').textContent = 'Use at least 12 characters.'; return; }
  if (password !== $('confirmation').value) { $('message').textContent = 'Enter the same password in both fields.'; return; }
  saving = true;
  $('submit').disabled = true;
  $('message').textContent = 'Saving your new password?';
  try {
    await authRequest('user', { method: 'PUT', body: JSON.stringify({ password }) });
    $('password').value = ''; $('confirmation').value = '';
    $('reset').hidden = true;
    $('title').textContent = 'You?re ready to ride.';
    $('message').textContent = 'Your password is updated. Sign in to MATRIX2 with your new password.';
    $('message').className = '';
    $('open-app').hidden = false; $('return').hidden = false;
    // Revoke this browser's recovery session after the password is saved.
    await authRequest('logout?scope=local', { method: 'POST' }).catch(() => {});
    accessToken = null;
  } catch (error) {
    $('message').textContent = error.message;
    $('message').className = 'error';
  } finally { saving = false; $('submit').disabled = false; }
});
void initialize();
