const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const cli = path.join(process.env.APPDATA, 'npm/node_modules/eas-cli/bin/run');
const secrets = path.join(root, '.local/android-signing');
const password = fs.readFileSync(path.join(secrets, 'password.txt'), 'utf8').trim();
const credentials = { android: { keystore: {
  keystorePath: '.local/android-signing/matrix2-upload.p12', keystorePassword: password,
  keyAlias: 'matrix2-upload', keyPassword: password,
} } };
fs.writeFileSync(path.join(root, 'credentials.json'), JSON.stringify(credentials, null, 2));
console.log('Local EAS signing credentials prepared (gitignored).');
if (!process.argv.includes('--upload-environment')) process.exit(0);
const env = {};
for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)) {
  const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
  if (match) env[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, '');
}
// Upload only public client configuration to this existing Expo app project.
// Do not send administrative keys, unrelated environment values, or passwords.
for (const environment of ['preview', 'production']) {
  for (const name of ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_ANON_KEY', 'EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY']) {
    if (!env[name]) throw new Error(`${name} is missing from local configuration`);
    const result = spawnSync(process.execPath, [cli, 'env:create', '--name', name, '--value', env[name],
      '--environment', environment, '--visibility', 'sensitive', '--scope', 'project', '--non-interactive'],
      { cwd: root, encoding: 'utf8', windowsHide: true });
    // Never print the command arguments or response containing values.
    if (result.status !== 0) {
      console.error(`Could not create ${name} for ${environment}. Existing values were not overwritten. Check the Expo dashboard.`);
      process.exitCode = 1;
    } else console.log(`Configured ${name} for ${environment}.`);
  }
}
