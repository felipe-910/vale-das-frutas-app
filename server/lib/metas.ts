// Metas no servidor: recalcula o progresso das metas automáticas a partir das refeições registradas,
// cria os avisos e mantém o XP geral da criança em dia. É a mesma lógica que o app rodava no navegador,
// agora num lugar onde ninguém consegue mexer nos números.
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import type { DocumentReference, QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { banco, ErroApi } from './admin';
import { criarNotificacao, sufixoRevisao } from './notificar';
import { calcularProgressoMeta, corteDaMeta, xpTotalDaMeta } from '../../src/services/progressoMeta';
import { paraData } from '../../src/lib/tempo';
import type { GanhoMeta, Meta, PerdaMeta, Refeicao } from '../../src/types';

const DIA_MS = 24 * 60 * 60 * 1000;

export function ehAutomatica(meta: Pick<Meta, 'tipo'>): boolean {
  return meta.tipo === 'refeicao' || meta.tipo === 'alimento' || meta.tipo === 'ausencia';
}

export interface ResultadoSync {
  ganhos: GanhoMeta[];
  perdas: PerdaMeta[];
  xpGeral: number;
  xp: number | null; // XP geral da criança depois da sincronização (null se não mudou)
}

async function listarMetas(uid: string, filhoId: string): Promise<Meta[]> {
  const snap = await banco().collection('metas').where('filhoId', '==', filhoId).where('responsavelId', '==', uid).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as unknown as Meta);
}

async function listarRefeicoesDesde(uid: string, filhoId: string, desde: Date): Promise<Refeicao[]> {
  const base = banco().collection('refeicoes').where('filhoId', '==', filhoId).where('responsavelId', '==', uid);
  const mapear = (docs: QueryDocumentSnapshot[]) => docs.map((d) => ({ id: d.id, ...d.data() }) as unknown as Refeicao);
  try {
    const snap = await base.where('criadoEm', '>=', Timestamp.fromDate(desde)).orderBy('criadoEm', 'desc').get();
    return mapear(snap.docs);
  } catch (err) {
    if ((err as { code?: number }).code !== 9) throw err; // 9 = falta o índice: filtra aqui mesmo
    const corte = desde.getTime();
    return mapear((await base.get()).docs).filter((r) => (paraData(r.criadoEm)?.getTime() ?? 0) >= corte);
  }
}

// Meta concluída soma o XP dela ao XP geral; meta reaberta devolve. `xpConcedido` (na meta) guarda o que já
// foi somado, e tudo acontece numa transação: chamar duas vezes nunca soma em dobro.
async function ajustarXpGeral(metaRef: DocumentReference): Promise<{ delta: number; xpDepois: number } | null> {
  return banco().runTransaction(async (t) => {
    const metaSnap = await t.get(metaRef);
    if (!metaSnap.exists) return null;
    const meta = { id: metaSnap.id, ...metaSnap.data() } as unknown as Meta;
    const desejado = meta.concluida ? xpTotalDaMeta(meta) : 0;
    const concedido = typeof meta.xpConcedido === 'number' ? meta.xpConcedido : 0;
    const delta = desejado - concedido;
    if (delta === 0 || !meta.filhoId) return null;
    const filhoRef = banco().collection('filhos').doc(meta.filhoId);
    const filhoSnap = await t.get(filhoRef);
    if (!filhoSnap.exists) return null;
    const atual = filhoSnap.get('xp');
    const xpDepois = Math.max(0, (typeof atual === 'number' ? atual : 0) + delta);
    t.update(filhoRef, { xp: xpDepois });
    t.update(metaRef, { xpConcedido: desejado });
    return { delta, xpDepois };
  });
}

async function avisarMetaAtingida(uid: string, meta: Meta, filhoNome: string): Promise<void> {
  await criarNotificacao(uid, {
    tipo: 'meta_atingida',
    titulo: 'Meta atingida! \u{1F389}',
    mensagem: `${filhoNome || 'Seu pequeno'} atingiu a meta "${meta.titulo}"!${meta.recompensa ? ` Hora da recompensa: ${meta.recompensa}.` : ''}`,
    filhoId: meta.filhoId,
    metaId: meta.id
  }, `${meta.id}_atingida${sufixoRevisao(meta)}`);
}

// Recalcula as metas automáticas de UM pequeno (mesma lógica de antes no app)
export async function sincronizarMetasDoFilho(uid: string, filhoId: string, filhoNome: string): Promise<ResultadoSync> {
  const metas = await listarMetas(uid, filhoId);
  const ganhos: GanhoMeta[] = [];
  const perdas: PerdaMeta[] = [];
  let xpGeral = 0;
  let xp: number | null = null;
  const automaticas = metas.filter(ehAutomatica);
  if (!automaticas.length) return { ganhos, perdas, xpGeral, xp };

  const desde = new Date(Math.min(...automaticas.map((m) => corteDaMeta(m).getTime())));
  const refeicoes = await listarRefeicoesDesde(uid, filhoId, desde);
  const col = banco().collection('metas');

  for (const meta of automaticas) {
    const ref = col.doc(meta.id);
    const novo = calcularProgressoMeta(meta, refeicoes);
    const diasAntes = meta.diasCumpridos || 0;
    const xpAntes = meta.xpAtual || 0;
    const mudou = !(novo.diasCumpridos === diasAntes && novo.xpAtual === xpAntes && novo.concluida === !!meta.concluida);

    if (mudou) {
      const reaberta = !!meta.concluida && !novo.concluida;
      const regrediu = novo.diasCumpridos < diasAntes || reaberta;
      const atualizacao = { ...novo, ...(regrediu ? { revisoes: (meta.revisoes || 0) + 1 } : {}) };
      await ref.update(atualizacao);
      const depois: Meta = { ...meta, ...atualizacao };

      if (regrediu) {
        perdas.push({ titulo: meta.titulo, diasAntes, diasDepois: novo.diasCumpridos, total: meta.dias || 0, reaberta });
        await criarNotificacao(uid, {
          tipo: 'meta_progresso_revertido',
          titulo: 'Progresso da meta diminuiu',
          mensagem: `A meta "${meta.titulo}" de ${filhoNome || 'seu pequeno'} passou de ${diasAntes} para ${novo.diasCumpridos} de ${meta.dias} dias, porque uma refeição foi apagada ou alterada.${reaberta ? ' Ela voltou para "Atuais".' : ''}`,
          filhoId,
          metaId: meta.id
        }, `${meta.id}_revertido${sufixoRevisao(depois)}`);
      } else if (novo.diasCumpridos > diasAntes) {
        if (novo.concluida && !meta.concluida) {
          await avisarMetaAtingida(uid, depois, filhoNome);
        } else {
          await criarNotificacao(uid, {
            tipo: 'meta_dia_cumprido',
            titulo: 'Mais um dia cumprido!',
            mensagem: `${filhoNome || 'Seu pequeno'} cumpriu ${novo.diasCumpridos} de ${meta.dias} dias da meta "${meta.titulo}" (+${novo.xpAtual - xpAntes} XP).`,
            filhoId,
            metaId: meta.id
          }, `${meta.id}_dia_${novo.diasCumpridos}${sufixoRevisao(depois)}`);
        }
      }
      if (novo.xpAtual > xpAntes) ganhos.push({ titulo: meta.titulo, xp: novo.xpAtual - xpAntes, concluida: novo.concluida && !meta.concluida });
    }

    // metas concluídas (inclusive as antigas) entram no XP geral; reabertas devolvem
    const ajuste = await ajustarXpGeral(ref);
    if (ajuste) {
      xpGeral += ajuste.delta;
      xp = ajuste.xpDepois;
    }
  }
  return { ganhos, perdas, xpGeral, xp };
}

// Reabre uma meta automática concluída: a contagem recomeça agora e a próxima conclusão soma o XP de novo
export async function reabrirMeta(uid: string, metaId: unknown): Promise<void> {
  if (typeof metaId !== 'string' || !metaId) throw new ErroApi(400, 'Meta não informada.');
  const ref = banco().collection('metas').doc(metaId);
  const snap = await ref.get();
  if (!snap.exists || snap.get('responsavelId') !== uid) throw new ErroApi(404, 'Meta não encontrada.');
  const meta = { id: snap.id, ...snap.data() } as unknown as Meta;
  if (!ehAutomatica(meta)) throw new ErroApi(400, 'Só metas automáticas são reabertas por aqui.');
  await ref.update({
    concluida: false,
    diasCumpridos: 0,
    xpAtual: 0,
    inicioEm: FieldValue.serverTimestamp(),
    revisoes: (meta.revisoes || 0) + 1,
    // o XP geral que a criança já ganhou com essa meta fica com ela; a próxima conclusão soma de novo
    xpConcedido: 0
  });
}

// ---------- Prazos (usado pelo cron diário) ----------
function prazoDaMeta(meta: Meta): Date | null {
  const ini = paraData(meta.inicioEm) ?? paraData(meta.criadoEm);
  if (!meta.dias || !ini) return null;
  return new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + meta.dias);
}

// Avisa "hoje é o último dia" e "o prazo acabou" das metas automáticas em andamento de um pequeno
export async function verificarPrazosDoFilho(uid: string, filhoId: string, filhoNome: string): Promise<number> {
  const metas = (await listarMetas(uid, filhoId)).filter((m) => ehAutomatica(m) && !m.concluida);
  const agora = Date.now();
  let avisos = 0;
  for (const meta of metas) {
    const prazo = prazoDaMeta(meta);
    if (!prazo) continue;
    const restante = prazo.getTime() - agora;
    const base = { filhoId, filhoNome, metaId: meta.id };
    const faltam = Math.max(0, (meta.dias || 0) - (meta.diasCumpridos || 0));
    if (restante > 0 && restante <= DIA_MS) {
      if (await criarNotificacao(uid, {
        ...base,
        tipo: 'meta_prazo_proximo',
        titulo: 'O dia da meta está acabando',
        mensagem: `Hoje é o último dia da meta "${meta.titulo}" de ${filhoNome}. Faltam ${faltam} ${faltam === 1 ? 'dia' : 'dias'} para cumprir.`
      }, `${meta.id}_prazo_proximo${sufixoRevisao(meta)}`)) avisos++;
    } else if (restante <= 0 && -restante <= 7 * DIA_MS) {
      if (await criarNotificacao(uid, {
        ...base,
        tipo: 'meta_prazo_encerrado',
        titulo: 'O prazo da meta acabou',
        mensagem: `O prazo da meta "${meta.titulo}" de ${filhoNome} terminou com ${meta.diasCumpridos || 0} de ${meta.dias} dias cumpridos.`
      }, `${meta.id}_prazo_encerrado${sufixoRevisao(meta)}`)) avisos++;
    }
  }
  return avisos;
}
