// Gerado por scripts/build-api.mjs a partir de server/api. Não edite este arquivo.

// server/lib/admin.ts
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
process.env.TZ = process.env.FUSO_HORARIO || "America/Sao_Paulo";
var ErroApi = class extends Error {
  constructor(status, mensagem) {
    super(mensagem);
    this.status = status;
  }
};
function iniciar() {
  if (getApps().length) return;
  const json = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!json) throw new ErroApi(500, "Servidor sem a chave do Firebase (FIREBASE_SERVICE_ACCOUNT).");
  initializeApp({ credential: cert(JSON.parse(json)) });
}
function banco() {
  iniciar();
  return getFirestore();
}
async function usuarioDaRequisicao(req) {
  const cabecalho = String(req.headers.authorization || "");
  const token = cabecalho.startsWith("Bearer ") ? cabecalho.slice(7) : "";
  if (!token) throw new ErroApi(401, "Fa\xE7a login de novo.");
  iniciar();
  try {
    return (await getAuth().verifyIdToken(token)).uid;
  } catch {
    throw new ErroApi(401, "Sess\xE3o expirada. Fa\xE7a login de novo.");
  }
}
function endpoint(metodo, fazer) {
  return async (req, res) => {
    if (req.method !== metodo) {
      res.status(405).json({ erro: "M\xE9todo n\xE3o permitido." });
      return;
    }
    try {
      res.status(200).json(await fazer(req) ?? { ok: true });
    } catch (err) {
      const status = err instanceof ErroApi ? err.status : 500;
      if (status >= 500) console.error(err);
      res.status(status).json({ erro: err instanceof Error ? err.message : "Erro no servidor." });
    }
  };
}
function corpo(req) {
  const b = req.body;
  if (typeof b === "string") {
    try {
      return JSON.parse(b);
    } catch {
      return {};
    }
  }
  return b && typeof b === "object" ? b : {};
}

// server/lib/metas.ts
import { FieldValue as FieldValue2, Timestamp } from "firebase-admin/firestore";

// server/lib/notificar.ts
import { FieldValue } from "firebase-admin/firestore";

// server/lib/metas.ts
var DIA_MS = 24 * 60 * 60 * 1e3;
function ehAutomatica(meta) {
  return meta.tipo === "refeicao" || meta.tipo === "alimento" || meta.tipo === "ausencia";
}
async function reabrirMeta(uid, metaId) {
  if (typeof metaId !== "string" || !metaId) throw new ErroApi(400, "Meta n\xE3o informada.");
  const ref = banco().collection("metas").doc(metaId);
  const snap = await ref.get();
  if (!snap.exists || snap.get("responsavelId") !== uid) throw new ErroApi(404, "Meta n\xE3o encontrada.");
  const meta = { id: snap.id, ...snap.data() };
  if (!ehAutomatica(meta)) throw new ErroApi(400, "S\xF3 metas autom\xE1ticas s\xE3o reabertas por aqui.");
  await ref.update({
    concluida: false,
    diasCumpridos: 0,
    xpAtual: 0,
    inicioEm: FieldValue2.serverTimestamp(),
    revisoes: (meta.revisoes || 0) + 1,
    // o XP geral que a criança já ganhou com essa meta fica com ela; a próxima conclusão soma de novo
    xpConcedido: 0
  });
}

// server/api/metas-reabrir.ts
var metas_reabrir_default = endpoint("POST", async (req) => {
  const uid = await usuarioDaRequisicao(req);
  await reabrirMeta(uid, corpo(req).metaId);
  return { ok: true };
});
export {
  metas_reabrir_default as default
};
