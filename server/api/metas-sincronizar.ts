// POST /api/metas-sincronizar — recalcula as metas a partir das refeições e ajusta o XP.
// Corpo: { filhoId } para um pequeno, ou {} para todos os pequenos do responsável.
import { banco, corpo, endpoint, filhoDoResponsavel, usuarioDaRequisicao } from '../lib/admin';
import { sincronizarMetasDoFilho } from '../lib/metas';
import type { GanhoMeta, PerdaMeta } from '../../src/types';

export default endpoint('POST', async (req) => {
  const uid = await usuarioDaRequisicao(req);
  const b = corpo(req);
  const filhos = b.filhoId
    ? [await filhoDoResponsavel(uid, b.filhoId)]
    : (await banco().collection('filhos').where('responsavelId', '==', uid).get()).docs;

  const ganhos: GanhoMeta[] = [];
  const perdas: PerdaMeta[] = [];
  let xpGeral = 0;
  const xpPorFilho: Record<string, number> = {};
  for (const f of filhos) {
    const r = await sincronizarMetasDoFilho(uid, f.id, String(f.get('nome') || ''));
    ganhos.push(...r.ganhos);
    perdas.push(...r.perdas);
    xpGeral += r.xpGeral;
    if (r.xp !== null) xpPorFilho[f.id] = r.xp;
  }
  return { ganhos, perdas, xpGeral, xpPorFilho };
});
