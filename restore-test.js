// Uso: node restore-test.js  (abre uma cópia do backup mais recente)
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { DatabaseSync } = require('node:sqlite');
const dir = path.join(__dirname, 'backups'), last = fs.readdirSync(dir).sort().pop();
if (!last) throw new Error('Nenhum backup encontrado');
const tmp = path.join(os.tmpdir(), 'restore-' + Date.now() + '.db');
fs.copyFileSync(path.join(dir, last), tmp);
const db = new DatabaseSync(tmp);
if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('Backup corrompido');
console.log('Restauração ok:', db.prepare('SELECT COUNT(*) n FROM orders').get().n, 'pedidos');
