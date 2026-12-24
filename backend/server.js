// Node 24+. API independente da aplicação web.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), c = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const PROD = process.env.NODE_ENV === 'production';
const SECRET = process.env.SECRET || (PROD ? null : 'dev-secret');
if (!SECRET) throw new Error('Defina SECRET em produção');
const projectRoot = path.resolve(__dirname, '..');
const dbPath = path.resolve(projectRoot, process.env.DB || 'data/livraria.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,hash TEXT,role TEXT DEFAULT 'cliente');
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER,expires INTEGER);
CREATE TABLE IF NOT EXISTS books(id INTEGER PRIMARY KEY,title TEXT,author TEXT,genre TEXT,description TEXT,price INTEGER,stock INTEGER CHECK(stock>=0),digital INTEGER DEFAULT 0,active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,user_id INTEGER,status TEXT,total INTEGER,shipping INTEGER,address TEXT,idem TEXT,created INTEGER,UNIQUE(user_id,idem));
CREATE TABLE IF NOT EXISTS items(order_id INTEGER REFERENCES orders(id),book_id INTEGER REFERENCES books(id),qty INTEGER,price INTEGER);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,at INTEGER,actor TEXT,action TEXT);`);

db.exec('CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)');
function ensureColumn(table, definition) {
  const name = definition.trim().split(/\s+/)[0];
  const columns = db.prepare('PRAGMA table_info(' + table + ')').all();
  if (!columns.some(column => column.name === name)) db.exec('ALTER TABLE ' + table + ' ADD COLUMN ' + definition);
}
function migrate(version, apply) {
  if (db.prepare('SELECT 1 FROM schema_migrations WHERE version=?').get(version)) return;
  db.exec('BEGIN IMMEDIATE');
  try {
    apply();
    db.prepare('INSERT INTO schema_migrations(version,applied_at) VALUES(?,?)').run(version, Date.now());
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
migrate(1, () => {
  ensureColumn('books', 'isbn TEXT');
  ensureColumn('books', 'publisher TEXT');
  ensureColumn('books', 'edition TEXT');
  ensureColumn('books', 'format TEXT');
  ensureColumn('orders', 'tracking TEXT');
});
migrate(3, () => { db.exec('DELETE FROM sessions'); });
db.exec('CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires); CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders(user_id,created DESC);');
function createBackup() {
  const dir = path.resolve(projectRoot, process.env.BACKUP_DIR || 'backups');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = path.join(dir, 'livraria-' + stamp + '.db');
  db.exec("VACUUM INTO '" + target.replace(/'/g, "''") + "'");
  fs.chmodSync(target, 0o600);
  const retentionMs = Math.max(1, Number(process.env.BACKUP_RETENTION_DAYS || 14)) * 864e5;
  for (const name of fs.readdirSync(dir)) {
    const file = path.join(dir, name);
    try { if (name.endsWith('.db') && fs.statSync(file).mtimeMs < Date.now() - retentionMs) fs.unlinkSync(file); } catch {}
  }
}
const backupIntervalMs = Math.max(1, Number(process.env.BACKUP_INTERVAL_HOURS || 24)) * 36e5;
setTimeout(() => { try { createBackup(); } catch (error) { console.error(JSON.stringify({ event: 'backup_failed', message: error.message })); } }, 5000).unref();
setInterval(() => { try { createBackup(); } catch (error) { console.error(JSON.stringify({ event: 'backup_failed', message: error.message })); } }, backupIntervalMs).unref();
const all = (s, ...a) => db.prepare(s).all(...a);
const get = (s, ...a) => db.prepare(s).get(...a);
const run = (s, ...a) => db.prepare(s).run(...a);
const log = (actor, action) => run('INSERT INTO audit(at,actor,action) VALUES(?,?,?)', Date.now(), actor, action);
const fail = (msg, code = 400) => { throw Object.assign(new Error(msg), { code }); };
const tx = fn => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };
const hmac = s => c.createHmac('sha256', SECRET).update(s).digest('hex');
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length > 0 && a.length === b.length && c.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const hashPw = (p, salt = c.randomBytes(16).toString('hex')) => salt + ':' + c.scryptSync(p, salt, 64).toString('hex');
const tokenHash = token => c.createHash('sha256').update(token).digest('hex');

if (!get('SELECT 1 FROM books')) {
  const add = (...v) => run('INSERT INTO books(title,author,genre,description,price,stock,digital) VALUES(?,?,?,?,?,?,?)', ...v);
  add('Dom Casmurro', 'Machado de Assis', 'Romance', 'Bentinho revisita o ciúme que marcou sua vida.', 3990, 12, 0);
  add('O Cortiço', 'Aluísio Azevedo', 'Romance', 'A vida coletiva num cortiço carioca.', 3490, 1, 0);
  add('Contos Gauchescos', 'Simões Lopes Neto', 'Contos', 'Blau Nunes narra o pampa.', 4200, 7, 0);
  add('Iracema (e-book)', 'José de Alencar', 'Romance', 'Edição digital em TXT, amostra de demonstração.', 990, 0, 1);
}
run("UPDATE books SET publisher=CASE WHEN id%2=0 THEN 'Editora Pampa' ELSE 'Editora Farol' END, isbn='FICTICIO-'||id, edition='1ª', format=CASE digital WHEN 1 THEN 'TXT' ELSE 'Brochura' END WHERE publisher IS NULL");
const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (ADMIN_EMAIL && ADMIN_PASSWORD && !get('SELECT 1 FROM users WHERE email=?', ADMIN_EMAIL))
  run("INSERT INTO users(email,hash,role) VALUES(?,?,'admin')", ADMIN_EMAIL, hashPw(ADMIN_PASSWORD));

const NEXT = { aguardando: ['pago', 'cancelado', 'recusado', 'expirado'], pago: ['separacao', 'reembolsado'], separacao: ['enviado', 'reembolsado'], enviado: ['entregue', 'reembolsado'], entregue: ['reembolsado'], reembolso_pendente: ['reembolsado'] };
function move(id, to, actor) {
  const o = get('SELECT status FROM orders WHERE id=?', id) || fail('Pedido não encontrado', 404);
  if (!NEXT[o.status]?.includes(to)) fail(`Não é possível passar de ${o.status} para ${to}`, 409);
  // devolve estoque só se a mercadoria não saiu; devolução física é ajustada no admin
  if (['cancelado', 'recusado', 'expirado'].includes(to) || (to === 'reembolsado' && ['pago', 'separacao'].includes(o.status)))
    for (const i of all('SELECT i.* FROM items i JOIN books b ON b.id=book_id WHERE order_id=? AND digital=0', id))
      run('UPDATE books SET stock=stock+? WHERE id=?', i.qty, i.book_id);
  run('UPDATE orders SET status=? WHERE id=?', to, id);
  log(actor, `pedido ${id}: ${o.status} -> ${to}`);
}
setInterval(() => tx(() => all("SELECT id FROM orders WHERE status='aguardando' AND created<?", Date.now() - 30 * 60e3).forEach(o => move(o.id, 'expirado', 'sistema'))), 60e3).unref();

function webhook(raw, sig) {
  if (!same(hmac(raw), sig || '')) fail('Assinatura inválida', 401);
  const { order, status } = JSON.parse(raw);
  if (!['pago', 'recusado'].includes(status)) fail('Status inválido');
  return tx(() => {
    const now = get('SELECT status FROM orders WHERE id=?', order)?.status;
    const paid = ['pago', 'separacao', 'enviado', 'entregue', 'reembolso_pendente', 'reembolsado'];
    if (now === status || (status === 'pago' && paid.includes(now))) return { repetido: true };
    if (status === 'recusado' && now !== 'aguardando') return { ignorado: true };
    // pagamento atrasado: o estoque já foi liberado, então o dinheiro precisa voltar
    if (status === 'pago' && ['expirado', 'cancelado', 'recusado'].includes(now)) {
      run("UPDATE orders SET status='reembolso_pendente' WHERE id=?", order);
      log('gateway', `pedido ${order}: pagamento atrasado, estornar`); return { ok: true };
    }
    move(order, status, 'gateway'); return { ok: true };
  });
}

function checkout(u, { items, cep, address, idem, coupon }) {
  if (!Array.isArray(items) || !items.length || typeof idem !== 'string') fail('Carrinho inválido');
  return tx(() => {
    const prev = get('SELECT id,total FROM orders WHERE user_id=? AND idem=?', u.id, idem);
    if (prev) return prev;
    let sub = 0, physical = false, grams = 0;
    const lines = items.map(({ id, qty }) => {
      if (!Number.isInteger(qty) || qty < 1 || qty > 10) fail('Quantidade inválida');
      const b = get('SELECT * FROM books WHERE id=? AND active=1', id) || fail('Livro indisponível');
      if (!b.digital) {
        physical = true; grams += qty * Math.max(b.weight, b.length * b.width * b.height / 6);
        if (!run('UPDATE books SET stock=stock-? WHERE id=? AND stock>=?', qty, id, qty).changes) fail(`Estoque insuficiente: ${b.title}`, 409);
      }
      sub += b.price * qty; return [id, qty, b.price];
    });
    const code = String(coupon || '').trim().toUpperCase();
    if (code && code !== 'LIVRO10') fail('Cupom inválido');
    const disc = code ? Math.round(sub * 0.1) : 0;
    let ship = 0;
    if (physical) {
      if (!/^\d{5}-?\d{3}$/.test(cep || '') || !address?.trim()) fail('Informe CEP e endereço válidos');
      ship = (cep[0] === '9' ? 1200 : 2500) + Math.ceil(grams / 500) * 300; // tabela fixa do MVP; ajuste à sua origem
    }
    const id = Number(run("INSERT INTO orders(user_id,status,total,shipping,address,idem,created) VALUES(?,'aguardando',?,?,?,?,?)", u.id, sub - disc + ship, ship, physical ? `${cep} ${address.slice(0, 200)}` : '', idem, Date.now()).lastInsertRowid);
    for (const l of lines) run('INSERT INTO items VALUES(?,?,?,?)', id, ...l);
    return { id, total: sub - disc + ship };
  });
}

const ext = require('./extras.js')({ db, all, get, run, log, fail, hashPw });
const hits = new Map();
function rateLimit(key, limit, windowMs = 60e3) {
  const now = Date.now();
  let bucket = hits.get(key);
  if (!bucket || bucket.until <= now) bucket = { count: 0, until: now + windowMs };
  bucket.count++;
  hits.set(key, bucket);
  if (hits.size > 10000) for (const [k, v] of hits) if (v.until <= now) hits.delete(k);
  if (bucket.count > limit) fail('Muitas requisições. Aguarde antes de tentar novamente.', 429);
}

setInterval(() => { const now = Date.now(); for (const [key, bucket] of hits) if (bucket.until <= now) hits.delete(key); }, 60e3).unref();

const allowedOrigins = String(process.env.CORS_ORIGIN || process.env.BASE_URL || '').split(',').map(value => value.trim()).filter(Boolean);
const app = async (req, res) => {
  const url = new URL(req.url, 'http://x'), route = `${req.method} ${url.pathname}`;
  const send = (data, code = 200, head = {}) => {
    const origin = req.headers.origin;
    const cors = origin && allowedOrigins.includes(origin) ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', Vary: 'Origin' } : {};
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'Cache-Control': 'no-store', ...cors, ...head });
    res.end(JSON.stringify(data));
  };
  try {
    if (req.method === 'OPTIONS') {
      const origin = req.headers.origin;
      if (origin && !allowedOrigins.includes(origin)) return send({ error: 'Origem não permitida' }, 403);
      const cors = origin ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,X-Signature', 'Access-Control-Max-Age': '600', Vary: 'Origin' } : {};
      res.writeHead(204, cors); return res.end();
    }
    if (route === 'GET /') return send({ name: 'Livraria Online API', status: 'ok', docs: '/health' });
    const start = Date.now();
    res.on('finish', () => console.log(JSON.stringify({ at: new Date().toISOString(), route, status: res.statusCode, ms: Date.now() - start })));
    const forwardedIp = process.env.TRUST_PROXY === 'true' ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '';
    const ip = forwardedIp || req.socket.remoteAddress || 'unknown';
    if (url.pathname === '/webhook') rateLimit('webhook:' + ip, 120); else rateLimit('global:' + ip, 240);
    if ((req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE') && req.headers.origin) {
      const expected = allowedOrigins.length ? allowedOrigins : ['http' + (PROD ? 's' : '') + '://' + req.headers.host];
      if (!expected.includes(req.headers.origin)) fail('Origem da requisição não permitida', 403);
    }
    let raw = '';
    for await (const chunk of req) { raw += chunk; if (Buffer.byteLength(raw) > 1e4) fail('Requisição grande demais', 413); }
    if (route === 'POST /webhook') return send(webhook(raw, req.headers['x-signature']));
    if (req.method === 'POST' && !String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) fail('Formato inválido', 415);
    let body = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch { fail('JSON inválido', 400); }
    const sid = /sid=([a-f0-9]+)/.exec(req.headers.cookie || '')?.[1];
    const user = sid && get('SELECT u.id,email,role FROM sessions s JOIN users u ON u.id=user_id WHERE token=? AND expires>?', tokenHash(sid), Date.now());
    const auth = () => user || fail('Entre na sua conta', 401);
    const admin = () => ['admin', 'operador'].includes(auth().role) || fail('Acesso negado', 403);
    const requestProto = String(req.headers['x-forwarded-proto'] || (PROD ? 'https' : 'http')).split(',')[0].trim();
    const requestOrigin = requestProto + '://' + req.headers.host;
    const crossSite = PROD && !!req.headers.origin && req.headers.origin !== requestOrigin;
    const secureCookie = process.env.COOKIE_SECURE === 'true' || !!process.env.TLS_KEY || crossSite || (PROD && requestProto === 'https');
    const cookie = (v, age) => ({ 'Set-Cookie': `sid=${v}; HttpOnly; SameSite=${crossSite ? 'None' : 'Lax'}; Path=/; Max-Age=${age}${secureCookie ? '; Secure' : ''}` });

    if (route === 'GET /api/books') return send(all('SELECT * FROM books WHERE active=1'));
    if (route === 'GET /api/me') return send(user || null);
    if (route === 'POST /api/register' || route === 'POST /api/login') {
      rateLimit('auth:' + ip, 10);
      const email = String(body.email || '').trim().toLowerCase(), pw = String(body.password || '');
      if (route.endsWith('register')) {
        if (!/^\S+@\S+\.\S+$/.test(email) || pw.length < 8) fail('Use um e-mail válido e senha com 8+ caracteres');
        if (get('SELECT 1 FROM users WHERE email=?', email)) fail('Não foi possível criar a conta');
        run('INSERT INTO users(email,hash) VALUES(?,?)', email, hashPw(pw));
      }
      const u = get('SELECT * FROM users WHERE email=?', email);
      if (!u?.hash || u.role === 'bloqueado' || !same(hashPw(pw, u.hash.split(':')[0]), u.hash)) fail('E-mail ou senha incorretos', 401);
      const t = c.randomBytes(32).toString('hex');
      run('INSERT INTO sessions VALUES(?,?,?)', tokenHash(t), u.id, Date.now() + 864e5);
      return send({ email, role: u.role }, 200, cookie(t, 86400));
    }
    if (route === 'POST /api/logout') { if (sid) run('DELETE FROM sessions WHERE token=?', tokenHash(sid)); return send({}, 200, cookie('', 0)); }
    if (route === 'POST /api/checkout') return send(checkout(auth(), body));
    if (route === 'GET /api/orders') {
      auth();
      return send(all('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC', user.id).map(o => ({ ...o, items: all('SELECT b.id,title,qty,digital FROM items JOIN books b ON b.id=book_id WHERE order_id=?', o.id) })));
    }
    if (route === 'POST /api/cancel') {
      auth(); tx(() => { get("SELECT 1 FROM orders WHERE id=? AND user_id=? AND status='aguardando'", body.order, user.id) || fail('Este pedido não pode ser cancelado', 409); move(body.order, 'cancelado', user.email); });
      return send({});
    }
    if (route === 'POST /api/simulate' && !PROD) {
      auth(); get('SELECT 1 FROM orders WHERE id=? AND user_id=?', body.order, user.id) || fail('Pedido não encontrado', 404);
      const msg = JSON.stringify({ order: body.order, status: 'pago' });
      return send(webhook(msg, hmac(msg)));
    }
    if (route === 'GET /api/download') {
      auth();
      const book = Number(url.searchParams.get('book'));
      get("SELECT 1 FROM orders o JOIN items i ON i.order_id=o.id JOIN books b ON b.id=i.book_id WHERE o.user_id=? AND b.id=? AND digital=1 AND status IN ('pago','separacao','enviado','entregue')", user.id, book) || fail('Download liberado só após o pagamento', 403);
      if ((get('SELECT n FROM downloads WHERE user_id=? AND book_id=?', user.id, book)?.n || 0) >= 5) fail('Limite de 5 downloads atingido. Fale com o suporte.', 429);
      run('INSERT INTO downloads VALUES(?,?,1) ON CONFLICT DO UPDATE SET n=n+1', user.id, book);
      const origin = req.headers.origin; const cors = origin && allowedOrigins.includes(origin) ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', Vary: 'Origin' } : {};
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': `attachment; filename="livro-${book}.txt"`, 'Cache-Control': 'no-store', ...cors });
      return res.end('Arquivo de demonstração. Substitua pelo e-book licenciado em armazenamento privado.');
    }
    if (route === 'GET /api/admin') { admin(); return send({ revenue: get("SELECT COALESCE(SUM(total),0) v FROM orders WHERE status IN ('pago','separacao','enviado','entregue')").v, books: all('SELECT * FROM books'), orders: all('SELECT * FROM orders ORDER BY id DESC LIMIT 50').map(o => ({ ...o, items: all('SELECT title,qty FROM items JOIN books b ON b.id=book_id WHERE order_id=?', o.id) })), low: all('SELECT title,stock FROM books WHERE digital=0 AND stock<3'), audit: all('SELECT * FROM audit ORDER BY id DESC LIMIT 20') }); }
    if (route === 'POST /api/admin/status') {
      admin(); if (body.status === 'reembolsado' && user.role !== 'admin') fail('Somente administrador estorna', 403); // gateway real: chamar o estorno aqui
      if (body.status === 'pago') fail('Pagamento só é confirmado pelo gateway'); const tracking = String(body.tracking || '').trim().slice(0, 40);
      if (body.status === 'enviado' && !tracking) fail('Informe o código de rastreio');
      tx(() => { move(body.order, body.status, user.email); if (tracking) run('UPDATE orders SET tracking=? WHERE id=?', tracking, body.order); }); return send({});
    }
    if (route === 'POST /api/admin/book') {
      admin();
      const { id, price, stock } = body;
      const cols = ['title', 'author', 'genre', 'description', 'isbn', 'publisher', 'edition', 'format'];
      const vals = cols.map(k => String(body[k] || '').trim().slice(0, 500));
      const title = vals[0];
      if (!title || !vals[1] || !vals[2] || !Number.isInteger(price) || price <= 0 || !Number.isInteger(stock) || stock < 0) fail('Dados do livro inválidos');
      const all8 = [...vals, price, stock, body.active ? 1 : 0];
      if (id) run(`UPDATE books SET ${cols.map(k => k + '=?')},price=?,stock=?,active=? WHERE id=?`, ...all8, id).changes || fail('Livro não encontrado', 404);
      else run(`INSERT INTO books(${cols},price,stock,active,digital) VALUES(${'?,'.repeat(11)}?)`, ...all8, body.digital ? 1 : 0);
      log(user.email, `livro salvo: ${title}`); return send({});
    }
    if (route === 'GET /health') return send({ ok: !!get('SELECT 1') });
    const session = id => { const t = c.randomBytes(32).toString('hex'); run('INSERT INTO sessions VALUES(?,?,?)', tokenHash(t), id, Date.now() + 864e5); return cookie(t, 86400); };
    if (ext(route, { body, user, send, session })) return;
    fail('Não encontrado', 404);
  } catch (e) {
    if (!e.code || typeof e.code !== 'number') console.error(e);
    send({ error: typeof e.code === 'number' ? e.message : 'Erro interno' }, typeof e.code === 'number' ? e.code : 500);
  }
};
run('DELETE FROM sessions WHERE expires<=?', Date.now());
setInterval(() => run('DELETE FROM sessions WHERE expires<=?', Date.now()), 60e3).unref();
const { TLS_KEY, TLS_CERT } = process.env;
(TLS_KEY ? require('node:https').createServer({ key: fs.readFileSync(TLS_KEY), cert: fs.readFileSync(TLS_CERT) }, app) : http.createServer(app)).listen(process.env.PORT || 3001, () => console.log('Livraria API listening on :' + (process.env.PORT || 3001)));
