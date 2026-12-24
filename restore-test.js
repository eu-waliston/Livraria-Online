// Uso: npm run test:restore [caminho/do/backup.db]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const backupDir = path.resolve(process.env.BACKUP_DIR || path.join(__dirname, 'backups'));
const explicit = process.argv[2] && path.resolve(process.argv[2]);
const candidates = explicit ? [explicit] : (fs.existsSync(backupDir)
  ? fs.readdirSync(backupDir).filter(name => name.endsWith('.db')).map(name => path.join(backupDir, name)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)
  : []);
const source = candidates[0];
if (!source || !fs.existsSync(source)) throw new Error('Nenhum backup SQLite encontrado. Informe o caminho como argumento.');

const tmp = path.join(os.tmpdir(), 'livraria-restore-' + Date.now() + '.db');
let db;
try {
  fs.copyFileSync(source, tmp);
  db = new DatabaseSync(tmp, { readOnly: false });
  const integrity = db.prepare('PRAGMA integrity_check').get()?.integrity_check;
  if (integrity !== 'ok') throw new Error('PRAGMA integrity_check falhou: ' + integrity);
  const fk = db.prepare('PRAGMA foreign_key_check').all();
  if (fk.length) throw new Error('Backup contém violações de chave estrangeira: ' + fk.length);
  const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name));
  for (const required of ['users', 'books', 'orders', 'items']) {
    if (!tables.has(required)) throw new Error('Tabela obrigatória ausente: ' + required);
  }
  const counts = Object.fromEntries(['users', 'books', 'orders', 'items'].map(table => [table, db.prepare('SELECT COUNT(*) AS n FROM ' + table).get().n]));
  db.exec('BEGIN IMMEDIATE');
  db.exec('CREATE TABLE restore_probe(value INTEGER)');
  db.exec('INSERT INTO restore_probe(value) VALUES(1)');
  if (db.prepare('SELECT value FROM restore_probe').get()?.value !== 1) throw new Error('Leitura/escrita de validação falhou');
  db.exec('ROLLBACK');
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='restore_probe'").get()) throw new Error('Rollback da validação falhou');
  console.log(JSON.stringify({ ok: true, source, integrity, foreignKeyViolations: 0, counts }, null, 2));
} finally {
  db?.close();
  try { fs.rmSync(tmp, { force: true }); } catch {}
}
