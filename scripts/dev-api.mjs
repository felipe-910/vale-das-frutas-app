// Servidor local da API (para desenvolver sem a Vercel): roda as mesmas funções de api/*.js
// em http://localhost:3001. O Vite (npm run dev) repassa as chamadas /api para cá.
// A chave do Firebase vem do arquivo .env.local (FIREBASE_SERVICE_ACCOUNT=...), que não vai para o git.
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');
const PORTA = Number(process.env.PORTA_API) || 3001;

createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${PORTA}`);
  const nome = url.pathname.replace(/^\/api\//, '').replace(/[^a-z0-9-]/gi, '');
  const arquivo = resolve('api', `${nome}.js`);
  const responder = (status, dados) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(dados));
  };
  if (!url.pathname.startsWith('/api/') || !existsSync(arquivo)) return responder(404, { erro: 'Rota não encontrada.' });

  let texto = '';
  for await (const parte of req) texto += parte;
  let body = {};
  try { body = texto ? JSON.parse(texto) : {}; } catch { /* corpo inválido: fica vazio */ }

  // imita o req/res da Vercel (req.body, res.status().json())
  const vreq = Object.assign(req, { body, query: Object.fromEntries(url.searchParams) });
  const vres = Object.assign(res, {
    status(codigo) { res.statusCode = codigo; return vres; },
    json(dados) { responder(res.statusCode || 200, dados); return vres; }
  });
  try {
    const modulo = await import(`${pathToFileURL(arquivo).href}?t=${Date.now()}`);
    await modulo.default(vreq, vres);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) responder(500, { erro: 'Erro no servidor local.' });
  }
}).listen(PORTA, () => console.log(`API local em http://localhost:${PORTA}/api`));
