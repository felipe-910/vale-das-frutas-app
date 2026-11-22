// XP do pequeno: fica no campo `xp` do documento dele (coleção "filhos").
// Quem soma o XP agora é o SERVIDOR (backend Node em /api): partidas dos minijogos (/api/partidas)
// e metas concluídas (/api/metas-sincronizar). As regras do Firestore não deixam o navegador mudar o XP.
import { guardarFilhoAtivo, lerFilhoAtivo } from '../lib/sessao';

// mantém o "pequeno ativo" guardado no navegador em dia, para o perfil mostrar o nível novo
export function atualizarFilhoAtivo(filhoId: string, xp: number): void {
  const ativo = lerFilhoAtivo();
  if (ativo && ativo.id === filhoId) guardarFilhoAtivo({ ...ativo, xp });
}
