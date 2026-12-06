const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');

function fixture(overrides = {}) {
  const root = path.resolve(__dirname, '..');
  const sqlite = new DatabaseSync(':memory:');
  const db = {
    execSync: sql => sqlite.exec(sql),
    runSync: (sql, params = []) => sqlite.prepare(sql).run(...params),
    getAllSync: (sql, params = []) => sqlite.prepare(sql).all(...params),
    getFirstSync: (sql, params = []) => sqlite.prepare(sql).get(...params) ?? null,
    withTransactionSync(fn) {
      sqlite.exec('BEGIN');
      try { fn(); sqlite.exec('COMMIT'); }
      catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
  };
  const modules = new Map();
  function load(relative) {
    const filename = path.resolve(root, relative);
    if (modules.has(filename)) return modules.get(filename).exports;
    const module = { exports: {} };
    modules.set(filename, module);
    const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const localRequire = name => {
      if (Object.hasOwn(overrides, name)) return overrides[name];
      if (name === './database') return { db };
      if (name.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(filename), name + '.ts')));
      return require(name);
    };
    vm.runInThisContext(`(function(require,module,exports){${compiled}\n})`, { filename })(localRequire, module, module.exports);
    return module.exports;
  }
  const init = load('src/db/initDatabase.ts');
  const sessions = load('src/db/sessions.ts');
  const queue = load('src/db/cloudRideQueue.ts');
  init.initDatabase(); queue.initializeCloudRideQueue();
  return { sqlite, db, sessions, queue, init, load, account: load('src/db/accountData.ts') };
}
module.exports = { fixture };
