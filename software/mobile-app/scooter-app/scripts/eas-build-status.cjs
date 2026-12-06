const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const cli = path.join(process.env.APPDATA, 'npm/node_modules/eas-cli/bin/run');
const id = process.argv[2];
if (!/^[0-9a-f-]{36}$/.test(id ?? '')) throw new Error('Expected EAS build UUID.');
const result = spawnSync(process.execPath, [cli, 'build:view', id, '--json'], { cwd: root, encoding: 'utf8', windowsHide: true });
if (result.status !== 0) throw new Error('Could not retrieve EAS build status.');
const build = JSON.parse(result.stdout);
const summary = { id, status: build.status, profile: build.buildProfile, version: build.appVersion,
  version_code: build.appBuildVersion, page: `https://expo.dev/accounts/taqih/projects/scooter-app/builds/${id}` };
if (build.error) summary.error = build.error.message;
console.log(JSON.stringify(summary, null, 2));
fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
fs.writeFileSync(path.join(root, 'artifacts', `eas-${build.buildProfile}-${id}.json`), JSON.stringify(summary, null, 2));
async function download() {
  if (!process.argv.includes('--download') || build.status !== 'FINISHED') return;
  const url = build.artifacts?.applicationArchiveUrl ?? build.artifacts?.buildUrl;
  if (!url) throw new Error('Build has no downloadable artifact.');
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Artifact download failed (${response.status})`);
  const extension = build.buildProfile === 'preview' ? 'apk' : 'aab';
  const filename = `MATRIX2-${build.appVersion}-eas-${build.appBuildVersion}.${extension}`;
  fs.writeFileSync(path.join(root, 'artifacts', filename), Buffer.from(await response.arrayBuffer()));
  console.log(`Downloaded artifacts/${filename}`);
}
download().catch(error => { console.error(error.message); process.exitCode = 1; });
