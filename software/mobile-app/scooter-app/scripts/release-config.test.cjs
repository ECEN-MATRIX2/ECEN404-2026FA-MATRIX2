const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { getConfig } = require('@expo/config');
const root = path.resolve(__dirname, '..');
test('preview is isolated from production and release permissions remain minimal', () => {
  const original = process.env.APP_VARIANT;
  try {
    process.env.APP_VARIANT = 'production';
    const production = getConfig(root, { skipSDKVersionRequirement: true }).exp;
    assert.equal(production.name, 'MATRIX2');
    assert.equal(production.android.package, 'com.taqih.scooterapp');
    assert.ok(production.scheme.includes('your-new-scheme'));
    assert.equal(production.android.allowBackup, false);
    process.env.APP_VARIANT = 'preview';
    const preview = getConfig(root, { skipSDKVersionRequirement: true }).exp;
    assert.equal(preview.name, 'MATRIX2 Preview');
    assert.equal(preview.android.package, 'com.taqih.scooterapp.preview');
    assert.equal(preview.scheme, 'matrix2-preview');
    const profiles = JSON.parse(fs.readFileSync(path.join(root, 'eas.json'), 'utf8')).build;
    assert.equal(profiles.preview.env.EXPO_PUBLIC_AUTH_SCHEME, preview.scheme);
    assert.equal(profiles.production.android.buildType, 'app-bundle');
    for (const permission of ['READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE', 'SYSTEM_ALERT_WINDOW', 'RECEIVE_BOOT_COMPLETED']) {
      assert.ok(preview.android.blockedPermissions.includes('android.permission.' + permission));
    }
  } finally {
    if (original === undefined) delete process.env.APP_VARIANT;
    else process.env.APP_VARIANT = original;
  }
});
