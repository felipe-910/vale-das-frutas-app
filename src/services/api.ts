// Chamadas ao backend Node (funções em /api, na Vercel). Cada chamada leva o token do usuário logado,
// que o servidor confere antes de mexer em XP, metas e partidas.
import { auth } from '../firebase';

export async function chamarApi<T>(caminho: string, corpo: Record<string, unknown> = {}): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new Error('Nenhum usuário logado.');
  const token = await user.getIdToken();
  const resposta = await fetch(caminho, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(corpo)
  });
  const dados = (await resposta.json().catch(() => ({}))) as T & { erro?: string };
  if (!resposta.ok) throw new Error(dados.erro || `Erro ${resposta.status} no servidor.`);
  return dados;
}
