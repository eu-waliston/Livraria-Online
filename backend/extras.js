const c = require('node:crypto'), fs = require('node:fs'), path = require('node:path');
const tokenHash = token => c.createHash('sha256').update(token).digest('hex');
const projectRoot = path.resolve(__dirname, '..');
const databaseFile = process.env.DB ? path.resolve(projectRoot, process.env.DB) : path.join(projectRoot, 'data/livraria.db');
module.exports = ({ db, all, get, run, log, fail, hashPw }) => {
  const ensureColumn = (table, definition) => {
    const name = definition.trim().split(/\s+/)[0];
    const columns = db.prepare('PRAGMA table_info(' + table + ')').all();
    if (!columns.some(column => column.name === name)) db.exec('ALTER TABLE ' + table + ' ADD COLUMN ' + definition);
  };
  if (!get('SELECT 1 FROM schema_migrations WHERE version=2')) {
    db.exec('BEGIN IMMEDIATE');
    try {
      ensureColumn('users', 'name TEXT');
      ensureColumn('users', 'phone TEXT');
      ensureColumn('books', 'weight INTEGER DEFAULT 300');
      ensureColumn('books', 'length INTEGER DEFAULT 21');
      ensureColumn('books', 'width INTEGER DEFAULT 14');
      ensureColumn('books', 'height INTEGER DEFAULT 3');
      ensureColumn('orders', 'delivered INTEGER');
      run('INSERT INTO schema_migrations(version,applied_at) VALUES(2,?)', Date.now());
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  db.exec(`CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY,dest TEXT,body TEXT);
  CREATE TABLE IF NOT EXISTS resets(token TEXT PRIMARY KEY,user_id INTEGER,expires INTEGER);
  CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY,user_id INTEGER,text TEXT,reply TEXT);
  CREATE TABLE IF NOT EXISTS returns(order_id INTEGER PRIMARY KEY,reason TEXT,status TEXT DEFAULT 'solicitada');
  CREATE TABLE IF NOT EXISTS downloads(user_id INTEGER,book_id INTEGER,n INTEGER,PRIMARY KEY(user_id,book_id));
  CREATE TABLE IF NOT EXISTS tags(kind TEXT,name TEXT,PRIMARY KEY(kind,name));
  INSERT OR IGNORE INTO tags SELECT 'author',author FROM books UNION SELECT 'publisher',publisher FROM books UNION SELECT 'genre',genre FROM books;
  CREATE TRIGGER IF NOT EXISTS order_mail AFTER UPDATE OF status ON orders BEGIN
    INSERT INTO outbox(dest,body) SELECT email,'Pedido '||NEW.id||': '||NEW.status FROM users WHERE id=NEW.user_id;
    UPDATE orders SET delivered=unixepoch()*1000 WHERE id=NEW.id AND NEW.status='entregue';
  END;`);
  if (!get('SELECT 1 FROM schema_migrations WHERE version=4')) {
    db.exec('BEGIN IMMEDIATE');
    try {
      run('DELETE FROM resets');
      run('INSERT INTO schema_migrations(version,applied_at) VALUES(4,?)', Date.now());
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  const mail = (dest, body) => run('INSERT INTO outbox(dest,body) VALUES(?,?)', dest, body);
  // e-mail simulado: troque por SMTP ou API de envio
  setInterval(() => { for (const m of all('SELECT * FROM outbox')) { fs.appendFileSync((process.env.EMAIL_LOG || path.join(path.dirname(databaseFile), 'emails.log')), JSON.stringify({ id: m.id, dest: m.dest, queued: true }) + '\n'); run('DELETE FROM outbox WHERE id=?', m.id); } }, 2000).unref();
  const text = (v, max = 500) => String(v || '').trim().slice(0, max);
  const KINDS = ['author', 'publisher', 'genre'];

  return (route, { body, user, send, session }) => {
    const auth = () => user || fail('Entre na sua conta', 401);
    const staff = () => ['admin', 'operador'].includes(auth().role) || fail('Acesso negado', 403);
    const boss = () => auth().role === 'admin' || fail('Somente administrador', 403);
    const ok = (d = {}, head) => { send(d, 200, head); return true; };
    const email = text(body.email).toLowerCase();
    switch (route) {
      case 'POST /api/recover': {
        const u = get("SELECT id FROM users WHERE email=? AND role!='bloqueado'", email);
        if (u) {
          const t = c.randomBytes(32).toString('hex');
          run('INSERT INTO resets VALUES(?,?,?)', tokenHash(t), u.id, Date.now() + 18e5);
          mail(email, `Redefina a senha: ${process.env.BASE_URL || 'http://localhost:3000'}/#reset=${t}`);
        }
        return ok();
      }
      case 'POST /api/reset': {
        const r = get('SELECT * FROM resets WHERE token=? AND expires>?', tokenHash(text(body.token, 64)), Date.now()) || fail('Link inválido ou expirado');
        if (String(body.password).length < 8) fail('A senha precisa de 8+ caracteres');
        run('UPDATE users SET hash=? WHERE id=?', hashPw(String(body.password)), r.user_id);
        run('DELETE FROM resets WHERE user_id=?', r.user_id); run('DELETE FROM sessions WHERE user_id=?', r.user_id);
        return ok();
      }
      case 'POST /api/guest': {
        if (!/^\S+@\S+\.\S+$/.test(email)) fail('E-mail inválido');
        // nunca abre sessão em e-mail existente, para não expor pedidos de outra pessoa
        if (get('SELECT 1 FROM users WHERE email=?', email)) fail('E-mail já cadastrado. Entre ou recupere a senha.');
        return ok({}, session(run('INSERT INTO users(email) VALUES(?)', email).lastInsertRowid));
      }
      case 'GET /api/account': auth(); return ok({ ...get('SELECT name,phone FROM users WHERE id=?', user.id), tickets: all('SELECT * FROM tickets WHERE user_id=?', user.id), returns: all('SELECT r.* FROM returns r JOIN orders o ON o.id=order_id WHERE user_id=?', user.id) });
      case 'POST /api/profile': auth(); run('UPDATE users SET name=?,phone=? WHERE id=?', text(body.name, 100), text(body.phone, 20), user.id); return ok();
      case 'POST /api/ticket': auth(); if (!text(body.text)) fail('Escreva sua mensagem'); run('INSERT INTO tickets(user_id,text) VALUES(?,?)', user.id, text(body.text)); return ok();
      case 'POST /api/return': {
        auth();
        get("SELECT 1 FROM orders WHERE id=? AND user_id=? AND status='entregue' AND delivered>?", body.order, user.id, Date.now() - 7 * 864e5) || fail('Fora do prazo de 7 dias após a entrega');
        if (!text(body.reason)) fail('Informe o motivo da devolução');
        if (!run('INSERT OR IGNORE INTO returns(order_id,reason) VALUES(?,?)', body.order, text(body.reason)).changes) fail('Já existe uma solicitação para este pedido', 409);
        return ok();
      }
      case 'GET /api/staff': staff(); return ok({ tags: all('SELECT * FROM tags'), tickets: all('SELECT t.*,email FROM tickets t JOIN users u ON u.id=user_id WHERE reply IS NULL'), returns: all("SELECT * FROM returns WHERE status='solicitada'"), clients: user.role === 'admin' ? all('SELECT id,email,name,role FROM users') : [] });
      case 'POST /api/staff/reply': {
        staff();
        const t = get('SELECT email FROM tickets t JOIN users u ON u.id=user_id WHERE t.id=?', body.id) || fail('Chamado não encontrado', 404);
        run('UPDATE tickets SET reply=? WHERE id=?', text(body.reply), body.id); mail(t.email, text(body.reply)); return ok();
      }
      case 'POST /api/staff/return': staff(); run('UPDATE returns SET status=? WHERE order_id=?', body.approve ? 'aprovada' : 'recusada', body.order); log(user.email, `devolução do pedido ${body.order} analisada`); return ok();
      case 'POST /api/staff/tag': {
        staff(); const { kind } = body, name = text(body.name, 100), old = text(body.old, 100);
        if (!KINDS.includes(kind)) fail('Tipo inválido');
        if (!name && get(`SELECT 1 FROM books WHERE ${kind}=?`, old)) fail('Em uso por um livro');
        if (old) run('DELETE FROM tags WHERE kind=? AND name=?', kind, old);
        if (name) { run('INSERT OR IGNORE INTO tags VALUES(?,?)', kind, name); if (old) run(`UPDATE books SET ${kind}=? WHERE ${kind}=?`, name, old); }
        return ok();
      }
      case 'POST /api/staff/shipping': {
        staff(); const v = ['weight', 'length', 'width', 'height'].map(k => body[k]);
        if (!v.every(n => Number.isInteger(n) && n > 0)) fail('Peso e dimensões inválidos');
        run('UPDATE books SET weight=?,length=?,width=?,height=? WHERE id=?', ...v, body.id); return ok();
      }
      case 'POST /api/staff/role': {
        boss(); if (!['cliente', 'operador', 'admin', 'bloqueado'].includes(body.role) || body.id === user.id) fail('Alteração não permitida');
        run('UPDATE users SET role=? WHERE id=?', body.role, body.id); run('DELETE FROM sessions WHERE user_id=?', body.id);
        log(user.email, `usuário ${body.id}: ${body.role}`); return ok();
      }
    }
  };
};
