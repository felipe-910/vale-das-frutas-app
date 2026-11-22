// Gerado por scripts/build-api.mjs a partir de server/api. Não edite este arquivo.

// server/api/partidas.ts
import { FieldValue } from "firebase-admin/firestore";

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
async function filhoDoResponsavel(uid, filhoId) {
  if (typeof filhoId !== "string" || !filhoId) throw new ErroApi(400, "Pequeno n\xE3o informado.");
  const snap = await banco().collection("filhos").doc(filhoId).get();
  if (!snap.exists || snap.get("responsavelId") !== uid) throw new ErroApi(404, "Pequeno n\xE3o encontrado.");
  return snap;
}

// src/lib/nivel.ts
var XP_POR_ESTRELAS = { 1: 50, 2: 75, 3: 100 };
function xpDoJogo(estrelas) {
  const e = Math.min(3, Math.max(1, Math.round(estrelas) || 1));
  return XP_POR_ESTRELAS[e];
}

// server/api/partidas.ts
var NOMES_JOGOS = {
  prato: "Monte seu prato",
  semaforo: "Sem\xE1foro Saud\xE1vel",
  cesta: "Cesta Saud\xE1vel"
};
var partidas_default = endpoint("POST", async (req) => {
  const uid = await usuarioDaRequisicao(req);
  const b = corpo(req);
  const filho = await filhoDoResponsavel(uid, b.filhoId);
  const jogo = String(b.jogo || "");
  if (!NOMES_JOGOS[jogo]) throw new ErroApi(400, "Jogo desconhecido.");
  const estrelas = Math.min(3, Math.max(1, Math.round(Number(b.estrelas)) || 1));
  const xp = xpDoJogo(estrelas);
  const narrador = b.narrador === "alice" || b.narrador === "luca" ? b.narrador : null;
  const detalhes = b.detalhes && typeof b.detalhes === "object" && JSON.stringify(b.detalhes).length < 8e3 ? b.detalhes : null;
  const db = banco();
  const partidaRef = db.collection("partidas").doc();
  const resultado = await db.runTransaction(async (t) => {
    const snap = await t.get(filho.ref);
    const atual = snap.get("xp");
    const xpAntes = typeof atual === "number" ? atual : 0;
    const xpDepois = xpAntes + xp;
    t.create(partidaRef, {
      responsavelId: uid,
      filhoId: filho.id,
      jogo,
      jogoNome: NOMES_JOGOS[jogo],
      estrelas,
      resumo: String(b.resumo || "").slice(0, 160),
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
export {
  partidas_default as default
};
