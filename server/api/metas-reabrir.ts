// POST /api/metas-reabrir — reabre uma meta automática concluída (a contagem recomeça do zero).
// Corpo: { metaId }
import { corpo, endpoint, usuarioDaRequisicao } from '../lib/admin';
import { reabrirMeta } from '../lib/metas';

export default endpoint('POST', async (req) => {
  const uid = await usuarioDaRequisicao(req);
  await reabrirMeta(uid, corpo(req).metaId);
  return { ok: true };
});
