// CRUD das metas de cada pequeno, no Firestore
import {
  collection,
  addDoc,
  doc,
  getDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  getDocs,
  serverTimestamp
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { listarRefeicoesDesde } from './refeicoes';
import { criarNotificacao, sufixoRevisao } from './notificacoes';
import { paraMillis } from '../lib/tempo';
import { calcularProgressoMeta, corteDaMeta, normalizar, refeicoesDaMeta, xpTotalDaMeta } from './progressoMeta';
import { chamarApi } from './api';
import { atualizarFilhoAtivo } from './xp';

// continuam disponíveis por aqui, como antes
export { calcularProgressoMeta, corteDaMeta, refeicoesDaMeta, xpTotalDaMeta };
import type {
  GanhoMeta,
  Meta,
  PerdaMeta,
  ProgressoMeta,
  ResultadoSincronizacao,
  TipoMeta,
  TipoRefeicao
} from '../types';

const COLECAO = 'metas';

// XP definido pelo sistema (o pai informa só os dias)
export const XP_POR_REFEICAO = 10; // por refeição completa, por dia
export const XP_POR_ALIMENTO = 15; // por dia em que o alimento foi comido
export const XP_POR_AUSENCIA = 15; // por dia sem comer o alimento (meta de ausência)

export function calcularXpMeta({ tipo, qtdRefeicoes = 0, dias = 0 }: {
  tipo: TipoMeta;
  qtdRefeicoes?: number;
  dias?: number;
}): { xpPorDia: number; xpTotal: number } {
  const xpPorDia = tipo === 'refeicao' ? qtdRefeicoes * XP_POR_REFEICAO : tipo === 'alimento' ? XP_POR_ALIMENTO : tipo === 'ausencia' ? XP_POR_AUSENCIA : 0;
  return { xpPorDia, xpTotal: xpPorDia * dias };
}

// Metas de refeição, de alimento e de ausência são acompanhadas pelo sistema; a meta simples o pai marca na mão
export function ehAutomatica(meta: Pick<Meta, 'tipo'>): boolean {
  return meta.tipo === 'refeicao' || meta.tipo === 'alimento' || meta.tipo === 'ausencia';
}

export interface DadosNovaMeta {
  filhoId: string;
  filhoNome?: string;
  titulo: string;
  descricao?: string;
  cor: string;
  recompensa: string;
  tipo?: TipoMeta;
  tiposRefeicao?: TipoRefeicao[];
  alimento?: string;
  dias?: number;
}

// CREATE - cadastra uma nova meta vinculada a um pequeno
// tipo: 'simples' (padrão), 'refeicao' ou 'alimento'
// refeicao: usa tiposRefeicao (lista, ex: ['Almoço', 'Janta']), dias e dias
// alimento: usa alimento (ex: 'Abóbora') e dias
// ausencia: usa alimento (o que a criança deve ficar sem comer, ex: 'Nugget') e dias
// O XP (por dia e total) e o progresso são calculados pelo sistema (calcularProgressoMeta)
export async function addMeta({ filhoId, filhoNome, titulo, descricao, cor, recompensa, tipo = 'simples', tiposRefeicao, alimento, dias }: DadosNovaMeta): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Nenhum usuário logado.');
  const { xpPorDia, xpTotal } = calcularXpMeta({ tipo, qtdRefeicoes: (tiposRefeicao || []).length, dias });
  await addDoc(collection(db, COLECAO), {
    responsavelId: user.uid,
    filhoId,
    titulo,
    descricao: descricao || '',
    cor,
    recompensa,
    tipo,
    ...(tipo === 'refeicao' ? { tiposRefeicao, dias, xpPorDia, xpTotal, diasCumpridos: 0, xpAtual: 0 } : {}),
    ...(tipo === 'alimento' || tipo === 'ausencia' ? { alimento, dias, xpPorDia, xpTotal, diasCumpridos: 0, xpAtual: 0 } : {}),
    concluida: false,
    criadoEm: serverTimestamp()
  });
  await criarNotificacao({
    tipo: 'meta_criada',
    titulo: 'Nova meta criada',
    mensagem: `A meta "${titulo}" foi criada para ${filhoNome || 'seu pequeno'}.`,
    filhoId
  });
}

// Notificação de meta atingida (criada uma única vez por meta, ou uma vez a cada reabertura)
export function avisarMetaAtingida(meta: Meta, filhoNome?: string): Promise<boolean> {
  return criarNotificacao({
    tipo: 'meta_atingida',
    titulo: 'Meta atingida! 🎉',
    mensagem: `${filhoNome || 'Seu pequeno'} atingiu a meta "${meta.titulo}"!${meta.recompensa ? ` Hora da recompensa: ${meta.recompensa}.` : ''}`,
    filhoId: meta.filhoId,
    metaId: meta.id
  }, `${meta.id}_atingida${sufixoRevisao(meta)}`);
}

// READ - lista todas as metas de um pequeno, das mais novas para as mais antigas
export async function listarMetas(filhoId: string): Promise<Meta[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const q = query(collection(db, COLECAO), where('filhoId', '==', filhoId), where('responsavelId', '==', user.uid));
  const snap = await getDocs(q);
  const metas = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Meta);
  // mais novas no topo, mais antigas embaixo. Uma meta recém-criada ainda pode estar sem a data
  // do servidor (criadoEm vazio): ela é a mais nova de todas, então vai para o topo.
  const quando = (m: Meta) => (m.criadoEm ? paraMillis(m.criadoEm) : Number.MAX_SAFE_INTEGER);
  return metas.sort((a, b) => quando(b) - quando(a));
}

// READ - busca uma meta pelo id (só devolve se for do responsável logado)
export async function obterMeta(id: string): Promise<Meta | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const snap = await getDoc(doc(db, COLECAO, id));
  if (!snap.exists()) return null;
  const meta = { id: snap.id, ...snap.data() } as Meta;
  return meta.responsavelId === user.uid ? meta : null;
}

// UPDATE - atualiza uma meta (ex: marcar como concluída)
export async function updateMeta(id: string, dados: Record<string, unknown>): Promise<void> {
  await updateDoc(doc(db, COLECAO, id), dados);
}

// DELETE - exclui uma meta. As notificações que ela já gerou ficam no histórico.
export async function deleteMeta(id: string): Promise<void> {
  await deleteDoc(doc(db, COLECAO, id));
}

// ---------- Metas de refeição e de alimento: progresso calculado a partir das refeições registradas ----------

// Texto curto (para o toast) quando refeições apagadas/editadas reduziram o progresso de metas.
// `perdas` é a lista devolvida por sincronizarMetas.
export function mensagemPerdas(perdas: PerdaMeta[] = []): string {
  if (!perdas.length) return '';
  if (perdas.length === 1) {
    const p = perdas[0];
    return p.reaberta
      ? `A meta "${p.titulo}" voltou para "Atuais": agora tem ${p.diasDepois} de ${p.total} dias.`
      : `A meta "${p.titulo}" agora tem ${p.diasDepois} de ${p.total} dias.`;
  }
  const reabertas = perdas.filter((p) => p.reaberta).length;
  return `${perdas.length} metas perderam progresso${reabertas ? ` (${reabertas} voltou para "Atuais")` : ''}. Veja os detalhes nas notificações.`;
}

// Sincroniza as metas de TODOS os pequenos do responsável logado (no servidor).
// Usada antes de checar prazos, para não avisar "prazo acabou" com dados de progresso desatualizados.
export async function sincronizarTodasAsMetas(): Promise<void> {
  if (!auth.currentUser) return;
  try {
    const r = await chamarApi<RespostaSync>('/api/metas-sincronizar');
    atualizarXpDoAtivo(r.xpPorFilho);
  } catch (err) {
    console.error('Falha ao sincronizar as metas:', err);
  }
}

interface RespostaSync {
  ganhos: GanhoMeta[];
  perdas: PerdaMeta[];
  xpGeral: number;
  xpPorFilho: Record<string, number>;
}

// o XP do pequeno aberto (guardado no navegador) acompanha o que o servidor calculou
function atualizarXpDoAtivo(xpPorFilho: Record<string, number> = {}): void {
  Object.entries(xpPorFilho).forEach(([filhoId, xp]) => atualizarFilhoAtivo(filhoId, xp));
}

// Recalcula as metas automáticas de um pequeno NO SERVIDOR (backend Node) e devolve:
//   metas  - a lista atualizada (lida de novo do Firestore)
//   ganhos - metas que ganharam XP agora
//   perdas - metas que perderam progresso (refeição apagada ou editada) e/ou voltaram a ficar abertas.
//            Cada perda também gera uma notificação (criada pelo servidor).
//   xpGeral - quanto o XP GERAL da criança mudou por metas concluídas (ou reabertas) agora
// O servidor é quem soma o XP: o navegador não consegue mais mexer nesses números.
export async function sincronizarMetas(filhoId: string, _filhoNome?: string): Promise<ResultadoSincronizacao> {
  const r = await chamarApi<RespostaSync>('/api/metas-sincronizar', { filhoId });
  atualizarXpDoAtivo(r.xpPorFilho);
  const metas = await listarMetas(filhoId);
  return { metas, ganhos: r.ganhos, perdas: r.perdas, xpGeral: r.xpGeral };
}

export interface CamposEdicaoMeta {
  titulo: string;
  descricao?: string;
  cor: string;
  recompensa: string;
  dias?: number;
  tiposRefeicao?: TipoRefeicao[];
  alimento?: string;
}

// UPDATE - edita uma meta já criada (título, descrição, cor, recompensa e, nas metas automáticas,
// também os dias e as refeições/alimento). O tipo da meta não muda.
// Nas metas automáticas o XP e o progresso são recalculados na mesma gravação, então editar
// não gera avisos de "progresso diminuiu". Se a edição já completa a meta, o aviso de meta atingida é criado.
export async function editarMeta(meta: Meta, campos: CamposEdicaoMeta, filhoNome?: string): Promise<Meta> {
  const dados: Record<string, unknown> = {
    titulo: campos.titulo,
    descricao: campos.descricao || '',
    cor: campos.cor,
    recompensa: campos.recompensa
  };
  let novo: ProgressoMeta | null = null;

  if (ehAutomatica(meta)) {
    const dias = campos.dias;
    const ehRefeicao = meta.tipo === 'refeicao';
    const chave = (lista: string[]) => [...lista].sort().join('|');
    const regraMudou = dias !== meta.dias || (ehRefeicao
      ? chave(campos.tiposRefeicao || []) !== chave(refeicoesDaMeta(meta))
      : normalizar(campos.alimento) !== normalizar(meta.alimento));

    const { xpPorDia, xpTotal } = calcularXpMeta({ tipo: meta.tipo, qtdRefeicoes: (campos.tiposRefeicao || []).length, dias });
    Object.assign(dados, { dias, xpPorDia, xpTotal }, ehRefeicao ? { tiposRefeicao: campos.tiposRefeicao } : { alimento: campos.alimento });

    const mesclada = { ...meta, ...dados } as Meta;
    const refeicoes = await listarRefeicoesDesde(meta.filhoId, corteDaMeta(mesclada));
    novo = calcularProgressoMeta(mesclada, refeicoes);
    Object.assign(dados, novo);
    if (regraMudou) dados.revisoes = (meta.revisoes || 0) + 1;
  }

  await updateDoc(doc(db, COLECAO, meta.id), dados);
  const atualizada = { ...meta, ...dados } as Meta;
  if (novo && novo.concluida && !meta.concluida) await avisarMetaAtingida(atualizada, filhoNome);
  // mudar dias/refeições muda o XP da meta concluída: o servidor acerta o XP geral
  if (ehAutomatica(atualizada)) await sincronizarMetas(meta.filhoId).catch((err) => console.error('Falha ao acertar o XP da meta:', err));
  return atualizada;
}

// UPDATE - reabre uma meta automática já concluída, recomeçando a contagem a partir de agora
// (0 dias cumpridos). Sem isso ela seria concluída de novo na hora, pelas refeições antigas.
export async function reabrirMetaAutomatica(meta: Meta): Promise<void> {
  // feito pelo servidor: zera o "XP já concedido" da meta, que o navegador não pode alterar
  await chamarApi('/api/metas-reabrir', { metaId: meta.id });
}
