// POST /api/partidas — guarda uma partida de minijogo e soma o XP ao pequeno.
// O XP é calculado AQUI, a partir das estrelas: o navegador não escolhe quanto XP ganha.
// Corpo: { filhoId, jogo: 'cesta' | 'semaforo' | 'prato', estrelas: 1-3, resumo, narrador, detalhes }
import { FieldValue } from 'firebase-admin/firestore';
import { banco, corpo, endpoint, ErroApi, filhoDoResponsavel, usuarioDaRequisicao } from '../lib/admin';
import { xpDoJogo } from '../../src/lib/nivel';

const NOMES_JOGOS: Record<string, string> = {
  prato: 'Monte seu prato',
  semaforo: 'Semáforo Saudável',
  cesta: 'Cesta Saudável'
};

export default endpoint('POST', async (req) => {
  const uid = await usuarioDaRequisicao(req);
  const b = corpo(req);
  const filho = await filhoDoResponsavel(uid, b.filhoId);
  const jogo = String(b.jogo || '');
  if (!NOMES_JOGOS[jogo]) throw new ErroApi(400, 'Jogo desconhecido.');
  const estrelas = Math.min(3, Math.max(1, Math.round(Number(b.estrelas)) || 1));
  const xp = xpDoJogo(estrelas);
  const narrador = b.narrador === 'alice' || b.narrador === 'luca' ? b.narrador : null;
  // detalhes vêm do jogo (o que acertou/errou); só guardamos se for um objeto pequeno
  const detalhes = b.detalhes && typeof b.detalhes === 'object' && JSON.stringify(b.detalhes).length < 8000 ? b.detalhes : null;

  const db = banco();
  const partidaRef = db.collection('partidas').doc();
  const resultado = await db.runTransaction(async (t) => {
    const snap = await t.get(filho.ref);
    const atual = snap.get('xp');
    const xpAntes = typeof atual === 'number' ? atual : 0;
    const xpDepois = xpAntes + xp;
    t.create(partidaRef, {
      responsavelId: uid,
      filhoId: filho.id,
      jogo,
      jogoNome: NOMES_JOGOS[jogo],
      estrelas,
      resumo: String(b.resumo || '').slice(0, 160),
      xp,
      narrador,
      detalhes,
      criadoEm: FieldValue.serverTimestamp()
    });
    t.update(filho.ref, { xp: xpDepois });
    return { xpAntes, xpDepois };
  });
  return { xp, ...resultado };
});
