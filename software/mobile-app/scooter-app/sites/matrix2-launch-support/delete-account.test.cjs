const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('../../node_modules/jsdom');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const script = fs.readFileSync(path.join(__dirname, 'delete-account.js'), 'utf8').replace("import { config } from './config.js';", "const config={supabaseUrl:'https://test.supabase.co',publishableKey:'public-key'};");
const tick = () => new Promise(resolve => setImmediate(resolve));
function mount() {
  const dom = new JSDOM(html, { url: 'https://support.example.com/?unexpected=value#access_token=not-trusted', runScripts: 'outside-only' });
  const calls = [];
  dom.window.confirm = () => true;
  dom.window.fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => ({ access_token: 'test-access-token' }) };
  };
  dom.window.eval(script);
  const $ = id => dom.window.document.getElementById(id);
  const submit = id => $(id).dispatchEvent(new dom.window.Event('submit', { cancelable: true }));
  async function login() { $('email').value = 'rider@example.com'; $('password').value = 'a long password'; submit('login'); await tick(); }
  return { dom, calls, $, submit, login };
}
test('sign-in clears password; sessions and URL credentials are never retained', async () => {
  const f = mount();
  try {
    assert.equal(f.dom.window.location.hash, '');
    assert.equal(f.dom.window.location.search, '');
    assert.equal(f.$('confirm').hidden, true);
    await f.login();
    assert.equal(f.$('password').value, '');
    assert.equal(f.$('confirm').hidden, false);
    assert.equal(f.dom.window.localStorage.length, 0);
    assert.equal(f.dom.window.sessionStorage.length, 0);
  } finally { f.dom.window.close(); }
});
test('only typed DELETE and the final confirmation can send an authenticated deletion', async () => {
  const f = mount();
  try {
    await f.login();
    f.submit('delete'); await tick();
    assert.equal(f.calls.length, 1);
    f.$('confirmation').value = 'DELETE';
    f.dom.window.confirm = () => false;
    f.submit('delete'); await tick();
    assert.equal(f.calls.length, 1);
    f.dom.window.confirm = () => true;
    f.submit('delete'); await tick();
    assert.equal(f.calls[1].url, 'https://test.supabase.co/rest/v1/rpc/delete_own_account');
    assert.equal(f.calls[1].options.headers.Authorization, 'Bearer test-access-token');
    assert.equal(f.calls[1].options.body, '{}');
    assert.equal(f.$('login').hidden, true);
    assert.equal(f.$('confirm').hidden, true);
    assert.match(f.$('message').textContent, /removed/);
  } finally { f.dom.window.close(); }
});
test('failed deletion keeps retry available and never claims success', async () => {
  const f = mount();
  try {
    await f.login();
    f.dom.window.fetch = async () => ({ ok: false });
    f.$('confirmation').value = 'DELETE';
    f.submit('delete'); await tick();
    assert.equal(f.$('confirm').hidden, false);
    assert.equal(f.$('delete-button').disabled, false);
    assert.match(f.$('message').textContent, /could not be confirmed/);
    assert.doesNotMatch(f.$('message').textContent, /have been removed/);
  } finally { f.dom.window.close(); }
});
test('cancel revokes the browser session and never sends deletion', async () => {
  const f = mount();
  try {
    await f.login();
    f.$('cancel').click(); await tick();
    assert.equal(f.calls[1].url, 'https://test.supabase.co/auth/v1/logout?scope=local');
    assert.equal(f.$('login').hidden, false);
    assert.equal(f.$('confirm').hidden, true);
    assert.match(f.$('message').textContent, /account has been kept/);
  } finally { f.dom.window.close(); }
});
