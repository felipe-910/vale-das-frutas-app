// Notificações criadas pelo servidor (mesmo formato das que o app cria)
import { FieldValue } from 'firebase-admin/firestore';
import { banco } from './admin';
import type { Meta, TipoNotificacao } from '../../src/types';

export interface NovaNotificacao {
  tipo: TipoNotificacao;
  titulo?: string;
  mensagem?: string;
  filhoId?: string;
  filhoNome?: string;
  metaId?: string;
}

// Com `id`, a notificação é criada uma única vez (create falha se já existir: ALREADY_EXISTS)
export async function criarNotificacao(responsavelId: string, n: NovaNotificacao, id?: string): Promise<boolean> {
  const dados = {
    responsavelId,
    tipo: n.tipo,
    titulo: n.titulo || '',
    mensagem: n.mensagem || '',
    ...(n.filhoId ? { filhoId: n.filhoId } : {}),
    ...(n.filhoNome ? { filhoNome: n.filhoNome } : {}),
    ...(n.metaId ? { metaId: n.metaId } : {}),
    criadoEm: FieldValue.serverTimestamp()
  };
  const col = banco().collection('notificacoes');
  try {
    if (id) await col.doc(id).create(dados);
    else await col.add(dados);
    return true;
  } catch (err) {
    if ((err as { code?: number }).code !== 6) console.error('Falha ao criar notificação:', err); // 6 = já existe
    return false;
  }
}

// Mesmo sufixo do app: metas reabertas ou que perderam progresso podem avisar o mesmo marco de novo
export function sufixoRevisao(meta: Pick<Meta, 'revisoes'> | null | undefined): string {
  const r = Number(meta?.revisoes) || 0;
  return r > 0 ? `_v${r}` : '';
}
