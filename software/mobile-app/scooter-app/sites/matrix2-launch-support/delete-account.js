import { config } from './config.js';

const $ = id => document.getElementById(id);
let accessToken = null;
let busy = false;
// Never retain passwords, tokens, or sessions in browser storage or the URL.
if (location.hash || location.search) history.replaceState(null, '', location.pathname);
function message(text, error = false) {
  $('message').textContent = text;
  $('message').className = error ? 'error' : '';
}
function loading(value) {
  busy = value;
  for (const id of ['sign-in', 'delete-button', 'cancel']) $(id).disabled = value;
}
async function request(path, body, token = null) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    return await fetch(config.supabaseUrl + path, {
      method: 'POST', headers: { apikey: config.publishableKey, 'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body), signal: controller.signal,
    });
  } finally { clearTimeout(timer); }
}
async function signOut() {
  const token = accessToken;
  accessToken = null;
  $('confirmation').value = '';
  $('confirm').hidden = true;
  $('login').hidden = false;
  if (token) {
    try { await request('/auth/v1/logout?scope=local', {}, token); } catch {}
  }
}
$('login').addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  const email = $('email').value.trim().toLowerCase();
  const password = $('password').value;
  if (!email || !password) { message('Enter your email and password.', true); return; }
  loading(true); message('Signing in…');
  try {
    const response = await request('/auth/v1/token?grant_type=password', { email, password });
    const data = await response.json();
    if (!response.ok || !data.access_token) throw new Error('Sign-in failed. Check your email and password, then retry.');
    accessToken = data.access_token;
    $('login').hidden = true;
    $('confirm').hidden = false;
    message('Review the deletion details below.');
    $('confirmation').focus();
  } catch (error) {
    message(error.name === 'AbortError' ? 'The request timed out. Check your connection and retry.' : error.message, true);
  } finally { $('password').value = ''; loading(false); }
});
$('cancel').addEventListener('click', async () => {
  if (busy) return;
  loading(true);
  try { await signOut(); message('Signed out. Your account has been kept.'); }
  finally { loading(false); }
});
$('delete').addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || !accessToken) return;
  if ($('confirmation').value !== 'DELETE') { message('Type DELETE exactly to confirm.', true); return; }
  if (!window.confirm('Permanently delete your MATRIX2 account and cloud rides? This cannot be undone.')) return;
  loading(true); message('Deleting your account…');
  try {
    const response = await request('/rest/v1/rpc/delete_own_account', {}, accessToken);
    if (!response.ok) throw new Error('Deletion could not be confirmed. Sign in again if your session expired, or retry when online.');
    accessToken = null;
    $('confirmation').value = '';
    $('confirm').hidden = true;
    $('login').hidden = true;
    $('intro').hidden = true;
    document.querySelector('h1').textContent = 'Your account is deleted.';
    message('Your profile and cloud ride data have been removed. Clear MATRIX2 data on your devices to remove any offline copies.');
  } catch (error) {
    message(error.name === 'AbortError' ? 'The request timed out. Your deletion could not be confirmed. Retry when online.' : error.message, true);
  } finally { loading(false); }
});
