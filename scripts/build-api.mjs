// Empacota o backend: cada arquivo de server/api/*.ts vira api/<nome>.js (uma função Node da Vercel).
// O esbuild junta num arquivo só o código do servidor e as regras compartilhadas com o app
// (src/services/progressoMeta.ts, src/lib/nivel.ts...), então a lógica das metas é uma só.
// O firebase-admin fica de fora do pacote: a Vercel instala ele pelo package.json.
import { build } from 'esbuild';
import { readdirSync } from 'node:fs';

const entradas = readdirSync('server/api')
  .filter((f) => f.endsWith('.ts'))
  .map((f) => `server/api/${f}`);

await build({
  entryPoints: entradas,
  outdir: 'api',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  packages: 'external',
  banner: { js: '// Gerado por scripts/build-api.mjs a partir de server/api. Não edite este arquivo.' },
  logLevel: 'info'
});
