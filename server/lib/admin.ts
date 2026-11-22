// Firebase Admin (lado do servidor): acessa o Firestore sem passar pelas regras do app.
// A chave da conta de serviço fica na variável de ambiente FIREBASE_SERVICE_ACCOUNT (JSON inteiro),
// configurada na Vercel. Ela NUNCA vai para o navegador nem para o repositório.
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import type { Firestore } from 'firebase-admin/firestore';
import type { VercelRequest, VercelResponse } from '@vercel/node';

// Os dias das metas ("comeu hoje?") são contados no horário do Brasil, não no UTC do servidor
process.env.TZ = process.env.FUSO_HORARIO || 'America/Sao_Paulo';

export class ErroApi extends Error {
  constructor(public status: number, mensagem: string) {
    super(mensagem);
  }
}

function iniciar(): void {
  if (getApps().length) return;
  const json = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!json) throw new ErroApi(500, 'Servidor sem a chave do Firebase (FIREBASE_SERVICE_ACCOUNT).');
  initializeApp({ credential: cert(JSON.parse(json)) });
}

export function banco(): Firestore {
  iniciar();
  return getFirestore();
}

// Confere o token do usuário logado (enviado pelo app no cabeçalho Authorization) e devolve o uid
export async function usuarioDaRequisicao(req: VercelRequest): Promise<string> {
  const cabecalho = String(req.headers.authorization || '');
  const token = cabecalho.startsWith('Bearer ') ? cabecalho.slice(7) : '';
  if (!token) throw new ErroApi(401, 'Faça login de novo.');
  iniciar();
  try {
    return (await getAuth().verifyIdToken(token)).uid;
  } catch {
    throw new ErroApi(401, 'Sessão expirada. Faça login de novo.');
  }
}

// Monta um endpoint: confere o método, trata os erros e responde sempre em JSON
export function endpoint(metodo: 'GET' | 'POST', fazer: (req: VercelRequest) => Promise<unknown>) {
  return async (req: VercelRequest, res: VercelResponse): Promise<void> => {
    if (req.method !== metodo) {
      res.status(405).json({ erro: 'Método não permitido.' });
      return;
    }
    try {
      res.status(200).json((await fazer(req)) ?? { ok: true });
    } catch (err) {
      const status = err instanceof ErroApi ? err.status : 500;
      if (status >= 500) console.error(err);
      res.status(status).json({ erro: err instanceof Error ? err.message : 'Erro no servidor.' });
    }
  };
}

export function corpo(req: VercelRequest): Record<string, unknown> {
  const b = req.body;
  if (typeof b === 'string') {
    try { return JSON.parse(b) as Record<string, unknown>; } catch { return {}; }
  }
  return (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
}

// Confere se o pequeno é do responsável e devolve o documento dele
export async function filhoDoResponsavel(uid: string, filhoId: unknown) {
  if (typeof filhoId !== 'string' || !filhoId) throw new ErroApi(400, 'Pequeno não informado.');
  const snap = await banco().collection('filhos').doc(filhoId).get();
  if (!snap.exists || snap.get('responsavelId') !== uid) throw new ErroApi(404, 'Pequeno não encontrado.');
  return snap;
}
