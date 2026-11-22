// GET /api/cron-prazos — roda sozinho uma vez por dia (Vercel Cron, veja vercel.json).
// Para cada pequeno com meta automática em andamento: atualiza o progresso pelas refeições e
// cria os avisos de "último dia" e "prazo acabou", mesmo que ninguém tenha aberto o app.
// Só aceita chamadas da Vercel: ela manda "Authorization: Bearer <CRON_SECRET>".
import { banco, endpoint, ErroApi } from '../lib/admin';
import { ehAutomatica, sincronizarMetasDoFilho, verificarPrazosDoFilho } from '../lib/metas';

export default endpoint('GET', async (req) => {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || req.headers.authorization !== `Bearer ${segredo}`) throw new ErroApi(401, 'Não autorizado.');

  const db = banco();
  const abertas = await db.collection('metas').where('concluida', '==', false).get();
  // um item por pequeno (responsável + filho) que tem meta automática em andamento
  const pares = new Map<string, { uid: string; filhoId: string }>();
  abertas.docs.forEach((d) => {
    if (!ehAutomatica({ tipo: d.get('tipo') })) return;
    const uid = d.get('responsavelId');
    const filhoId = d.get('filhoId');
    if (uid && filhoId) pares.set(`${uid}/${filhoId}`, { uid, filhoId });
  });

  let pequenos = 0;
  let avisos = 0;
  for (const { uid, filhoId } of pares.values()) {
    try {
      const filho = await db.collection('filhos').doc(filhoId).get();
      if (!filho.exists || filho.get('responsavelId') !== uid) continue;
      const nome = String(filho.get('nome') || '');
      await sincronizarMetasDoFilho(uid, filhoId, nome);
      avisos += await verificarPrazosDoFilho(uid, filhoId, nome);
      pequenos++;
    } catch (err) {
      console.error(`Falha no cron para ${uid}/${filhoId}:`, err); // um pequeno com problema não para os outros
    }
  }
  return { pequenos, avisos };
});
