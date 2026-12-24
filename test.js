// Uso: node --test test.js
const test = require('node:test'), assert = require('node:assert'), { spawn } = require('node:child_process');
const c = require('node:crypto'), os = require('node:os'), path = require('node:path');
test('pagamento repetido e atrasado', async t => {
  const srv = spawn(process.execPath, ['backend/server.js'], { cwd: __dirname, env: { ...process.env, PORT: '3999', BASE_URL: '', CORS_ORIGIN: 'http://localhost:5173', SECRET: 's', DB: path.join(os.tmpdir(), c.randomUUID() + '.db') } });
  t.after(() => srv.kill());
  await new Promise(r => srv.stdout.once('data', r));
  let cookie = '';
  const post = async (p, body, head = {}) => {
    const r = await fetch('http://localhost:3999' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie, ...head }, body: JSON.stringify(body) });
    cookie = r.headers.get('set-cookie')?.split(';')[0] || cookie; return r.json();
  };
  const hook = (order) => { const body = { order, status: 'pago' }; return post('/webhook', body, { 'x-signature': c.createHmac('sha256', 's').update(JSON.stringify(body)).digest('hex') }); };
  const invalidJson = await fetch('http://localhost:3999/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
  assert.equal(invalidJson.status, 400, 'JSON malformado deve retornar 400');
  const badOrigin = await fetch('http://localhost:3999/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://attacker.example' }, body: '{}' });
  assert.equal(badOrigin.status, 403, 'origem externa deve ser rejeitada');
  const preflight = await fetch('http://localhost:3999/api/login', { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' } });
  assert.equal(preflight.status, 204, 'preflight CORS deve ser aceito para a origem configurada');
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  const badWebhook = await fetch('http://localhost:3999/webhook', { method: 'POST', headers: { 'x-signature': 'invalid' }, body: '{}' });
  assert.equal(badWebhook.status, 401, 'webhook sem assinatura válida deve ser rejeitado');
  await post('/api/register', { email: 't@exemplo.com', password: 'senha-teste' });
  const order = async () => (await post('/api/checkout', { items: [{ id: 1, qty: 1 }], cep: '97000-000', address: 'Rua Teste, 1', idem: c.randomUUID() })).id;
  const a = await order();
  assert.ok((await hook(a)).ok); assert.ok((await hook(a)).repetido);
  const b = await order();
  await post('/api/cancel', { order: b });
  assert.ok((await hook(b)).ok); assert.ok((await hook(b)).repetido);
});
