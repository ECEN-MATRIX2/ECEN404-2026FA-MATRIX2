const { spawnSync } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const cli = path.join(root, 'node_modules/@supabase/cli-windows-x64/bin/supabase.exe');
const result = spawnSync(cli, ['projects', 'api-keys', '--project-ref', 'lbnnepurdgjhkozjjpzr', '--reveal', '--output', 'json', '--output-format', 'json'], { cwd: root, encoding: 'utf8', windowsHide: true });
if (result.status !== 0) throw new Error('Cannot retrieve project keys (response suppressed).');
const parsed = JSON.parse(result.stdout);
function describe(value) {
  if (Array.isArray(value)) return value.map(describe);
  if (value && typeof value === 'object') {
    const output = {};
    for (const [key, item] of Object.entries(value)) {
      if (/key|token|secret|value/i.test(key)) output[key] = '[redacted]';
      else if (typeof item === 'object') output[key] = describe(item);
      else if (key === 'name' || key === 'type') output[key] = item;
      else output[key] = typeof item;
    }
    return output;
  }
  return typeof value;
}
console.log(JSON.stringify(describe(parsed), null, 2));
