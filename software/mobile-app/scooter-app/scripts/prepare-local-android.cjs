const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const preview = process.argv.includes('--preview');
// Keep the preview path short enough for Windows Ninja's 260-character limit.
const work = path.join(root, '.local', preview ? 'ap' : 'android-build');
const secrets = path.join(root, '.local', 'android-signing');
fs.mkdirSync(work, { recursive: true });
fs.mkdirSync(secrets, { recursive: true });
for (const filename of ['App.tsx', 'index.ts', 'package.json', 'package-lock.json', 'tsconfig.json', 'app.json', 'app.config.js', '.env']) {
  fs.copyFileSync(path.join(root, filename), path.join(work, filename));
}
for (const dir of ['src', 'assets']) fs.cpSync(path.join(root, dir), path.join(work, dir), { recursive: true });
if (!fs.existsSync(path.join(work, 'node_modules'))) fs.symlinkSync(path.join(root, 'node_modules'), path.join(work, 'node_modules'), 'junction');

// Keep signing material out of Git and source archives. EAS receives the key
// separately as build credentials when the owner-authorized cloud build runs.
const keytool = 'C:/Program Files/Android/Android Studio/jbr/bin/keytool.exe';
const keystore = path.join(secrets, 'matrix2-upload.p12');
const passwordFile = path.join(secrets, 'password.txt');
if (!fs.existsSync(passwordFile)) fs.writeFileSync(passwordFile, crypto.randomBytes(32).toString('base64url'), { flag: 'wx' });
if (!fs.existsSync(keystore)) {
  const result = spawnSync(keytool, ['-genkeypair', '-storetype', 'PKCS12', '-keystore', keystore,
    '-storepass:file', passwordFile, '-alias', 'matrix2-upload', '-keyalg', 'RSA', '-keysize', '3072',
    '-validity', '10000', '-dname', 'CN=MATRIX2 Upload Key'], { stdio: 'inherit', windowsHide: true });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
const result = spawnSync('cmd.exe', ['/d', '/s', '/c', 'npx expo prebuild --platform android --no-install'],
  { cwd: work, stdio: 'inherit', windowsHide: true, env: { ...process.env, CI: '1',
    APP_VARIANT: preview ? 'preview' : 'production',
    EXPO_PUBLIC_AUTH_SCHEME: preview ? 'matrix2-preview' : 'your-new-scheme',
  } });
if (result.status !== 0) process.exit(result.status ?? 1);
fs.writeFileSync(path.join(work, 'android', 'local.properties'), 'sdk.dir=C:/Users/hussain/AppData/Local/Android/Sdk\n');
const propertiesFile = path.join(work, 'android', 'gradle.properties');
let properties = fs.readFileSync(propertiesFile, 'utf8');
properties = properties.replace(/^org\.gradle\.jvmargs=.*$/m, 'org.gradle.jvmargs=-Xmx2048m -XX:MaxMetaspaceSize=1024m');
properties += '\norg.gradle.workers.max=2\nkotlin.compiler.execution.strategy=in-process\n';
fs.writeFileSync(propertiesFile, properties);
const gradleFile = path.join(work, 'android', 'app', 'build.gradle');
let gradle = fs.readFileSync(gradleFile, 'utf8');
if (!gradle.includes('matrix2Upload {')) {
  gradle = gradle.replace('signingConfigs {', `signingConfigs {
        matrix2Upload {
            storeFile file(System.getenv('MATRIX2_UPLOAD_STORE_FILE'))
            storePassword System.getenv('MATRIX2_UPLOAD_STORE_PASSWORD')
            keyAlias 'matrix2-upload'
            keyPassword System.getenv('MATRIX2_UPLOAD_STORE_PASSWORD')
        }`);
  gradle = gradle.replace(/(release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/, '$1signingConfig signingConfigs.matrix2Upload');
}
// Expo's public environment values are embedded by Metro, but .env is not a
// default input of the React Native bundle task. Track it to avoid reusing a
// release bundle after a public URL or key changes.
if (!gradle.includes('matrix2EnvInput')) gradle += `
// matrix2EnvInput
tasks.matching { it.name == 'createBundleReleaseJsAndAssets' }.configureEach {
    inputs.file(rootProject.file('../.env'))
}
`;
fs.writeFileSync(gradleFile, gradle);
console.log(`Local Android ${preview ? 'preview' : 'production'} workspace and upload key prepared. No cloud services changed.`);
