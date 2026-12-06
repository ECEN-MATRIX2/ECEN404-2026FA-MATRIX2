const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const preview = process.argv.includes('--preview');
const work = path.join(root, '.local', preview ? 'ap/android' : 'android-build/android');
const secrets = path.join(root, '.local/android-signing');
const logs = path.join(root, 'artifacts');
fs.mkdirSync(logs, { recursive: true });
const task = process.argv.includes('--bundle') ? 'bundleRelease' : 'assembleRelease';
const rerunTasks = process.argv.includes('--rerun-tasks');
const extension = task === 'bundleRelease' ? 'aab' : 'apk';
const nameFlag = process.argv.indexOf('--artifact-name');
const artifactName = nameFlag === -1
  ? `${preview ? 'MATRIX2-Preview' : 'MATRIX2'}-1.0.0.${extension}`
  : process.argv[nameFlag + 1];
if (!artifactName || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(artifactName) || !artifactName.endsWith(`.${extension}`)) {
  throw new Error(`Expected --artifact-name to be a simple .${extension} filename.`);
}
const logfile = path.join(logs, nameFlag === -1
  ? (preview ? 'preview-' : '') + task + '.log'
  : artifactName + '-build.log');
const output = fs.createWriteStream(logfile);
const child = spawn('cmd.exe', ['/d', '/s', '/c', `gradlew.bat ${task} --no-daemon --console=plain --max-workers=2${rerunTasks ? ' --rerun-tasks' : ''}`], {
  cwd: work, windowsHide: true, env: { ...process.env,
    JAVA_HOME: 'C:/Program Files/Android/Android Studio/jbr',
    ANDROID_HOME: 'C:/Users/hussain/AppData/Local/Android/Sdk',
    APP_VARIANT: preview ? 'preview' : 'production',
    EXPO_PUBLIC_AUTH_SCHEME: preview ? 'matrix2-preview' : 'your-new-scheme',
    MATRIX2_UPLOAD_STORE_FILE: path.join(secrets, 'matrix2-upload.p12'),
    MATRIX2_UPLOAD_STORE_PASSWORD: fs.readFileSync(path.join(secrets, 'password.txt'), 'utf8').trim(),
  },
});
console.log(`Running ${task}; build output goes to ${path.relative(root, logfile)}`);
child.stdout.pipe(output); child.stderr.pipe(output);
child.on('error', error => { console.error(error.message); process.exitCode = 1; });
child.on('close', code => {
  output.end();
  if (code === 0) {
    const relative = task === 'bundleRelease' ? 'app/build/outputs/bundle/release/app-release.aab' : 'app/build/outputs/apk/release/app-release.apk';
    const artifact = path.join(logs, artifactName);
    fs.copyFileSync(path.join(work, relative), artifact);
    console.log(`Build succeeded: ${path.relative(root, artifact)}`);
  } else console.log(`Build failed (${code}); inspect ${path.relative(root, logfile)}`);
  process.exitCode = code ?? 1;
});
