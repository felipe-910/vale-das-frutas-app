// Histórico das partidas dos minigames (aparece na aba "Desempenho" de cada pequeno)
import { collection, getDocs, query, where } from 'firebase/firestore';
import { chamarApi } from './api';
import { atualizarFilhoAtivo } from './xp';
import { auth, db } from '../firebase';
import type { DetalhesPartida, IdJogo, IdNarrador, Partida } from '../types';

const COLECAO = 'partidas';

export const NOMES_JOGOS: Record<IdJogo, string> = {
  prato: 'Monte seu prato',
  semaforo: 'Semáforo Saudável',
  cesta: 'Cesta Saudável'
};

export interface DadosPartida {
  filhoId: string;
  jogo: IdJogo;
  estrelas: number;
  resumo: string;
  narrador?: IdNarrador | null;
  detalhes?: DetalhesPartida | null;
}

// CREATE - guarda uma partida terminada e soma o XP, pelo SERVIDOR (POST /api/partidas).
// O servidor calcula o XP a partir das estrelas e devolve o XP antes e depois (para saber se subiu de nível).
export async function registrarPartida({ filhoId, jogo, estrelas, resumo, narrador, detalhes }: DadosPartida): Promise<{ xp: number; xpAntes: number; xpDepois: number }> {
  const r = await chamarApi<{ xp: number; xpAntes: number; xpDepois: number }>('/api/partidas', {
    filhoId, jogo, estrelas, resumo, narrador: narrador ?? null, detalhes: detalhes ?? null
  });
  atualizarFilhoAtivo(filhoId, r.xpDepois);
  return r;
}

// READ - todas as partidas de um pequeno (a ordem é escolhida na tela)
export async function listarPartidas(filhoId: string): Promise<Partida[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const q = query(collection(db, COLECAO), where('filhoId', '==', filhoId), where('responsavelId', '==', user.uid));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Partida);
}
