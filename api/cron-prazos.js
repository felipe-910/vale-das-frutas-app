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

// server/lib/metas.ts
import { FieldValue as FieldValue2, Timestamp } from "firebase-admin/firestore";

// server/lib/notificar.ts
import { FieldValue } from "firebase-admin/firestore";
async function criarNotificacao(responsavelId, n, id) {
  const dados = {
    responsavelId,
    tipo: n.tipo,
    titulo: n.titulo || "",
    mensagem: n.mensagem || "",
    ...n.filhoId ? { filhoId: n.filhoId } : {},
    ...n.filhoNome ? { filhoNome: n.filhoNome } : {},
    ...n.metaId ? { metaId: n.metaId } : {},
    criadoEm: FieldValue.serverTimestamp()
  };
  const col = banco().collection("notificacoes");
  try {
    if (id) await col.doc(id).create(dados);
    else await col.add(dados);
    return true;
  } catch (err) {
    if (err.code !== 6) console.error("Falha ao criar notifica\xE7\xE3o:", err);
    return false;
  }
}
function sufixoRevisao(meta) {
  const r = Number(meta?.revisoes) || 0;
  return r > 0 ? `_v${r}` : "";
}

// src/lib/tempo.ts
function paraData(ts) {
  return ts && typeof ts.toDate === "function" ? ts.toDate() : null;
}

// src/services/progressoMeta.ts
function normalizar(texto) {
  return (texto || "").toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}
function chaveDoDia(date) {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}
function refeicoesDaMeta(meta) {
  if (Array.isArray(meta.tiposRefeicao) && meta.tiposRefeicao.length) return meta.tiposRefeicao;
  return meta.tipoRefeicao ? [meta.tipoRefeicao] : [];
}
function xpTotalDaMeta(meta) {
  if (typeof meta.xpTotal === "number") return meta.xpTotal;
  return (meta.dias || 0) * (meta.xpPorDia || 0);
}
function corteDaMeta(meta) {
  const reaberta = paraData(meta.inicioEm);
  if (reaberta) return reaberta;
  const inicio = paraData(meta.criadoEm) ?? /* @__PURE__ */ new Date();
  return new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate());
}
function diasSemOAlimento(meta, refeicoes, agora) {
  const corte = corteDaMeta(meta).getTime();
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  const alvo = normalizar(meta.alimento);
  const comRegistro = /* @__PURE__ */ new Set();
  const comeu = /* @__PURE__ */ new Set();
  refeicoes.forEach((r) => {
    const data = paraData(r.criadoEm);
    if (!data || data.getTime() < corte || data.getTime() >= hoje) return;
    const dia = chaveDoDia(data);
    comRegistro.add(dia);
    if (r.status !== "nao_comeu" && (r.alimentos || []).some((a) => normalizar(a.nome) === alvo)) comeu.add(dia);
  });
  let dias = 0;
  comRegistro.forEach((dia) => {
    if (!comeu.has(dia)) dias++;
  });
  return dias;
}
function calcularProgressoMeta(meta, refeicoes, agora = /* @__PURE__ */ new Date()) {
  if (meta.tipo === "ausencia") {
    const total2 = meta.dias || 0;
    const diasCumpridos2 = Math.min(diasSemOAlimento(meta, refeicoes, agora), total2);
    const xpTotal2 = xpTotalDaMeta(meta);
    return {
      diasCumpridos: diasCumpridos2,
      xpAtual: total2 ? Math.round(xpTotal2 * diasCumpridos2 / total2) : 0,
      concluida: total2 > 0 && diasCumpridos2 >= total2
    };
  }
  const corte = corteDaMeta(meta).getTime();
  const alvo = refeicoesDaMeta(meta);
  const porDia = /* @__PURE__ */ new Map();
  refeicoes.forEach((r) => {
    if (r.status !== "completa") return;
    const data = paraData(r.criadoEm);
    if (!data || data.getTime() < corte) return;
    const dia = chaveDoDia(data);
    if (meta.tipo === "refeicao") {
      if (!alvo.includes(r.tipo)) return;
      const set = porDia.get(dia) ?? /* @__PURE__ */ new Set();
      set.add(r.tipo);
      porDia.set(dia, set);
    } else if ((r.alimentos || []).some((a) => normalizar(a.nome) === normalizar(meta.alimento))) {
      porDia.set(dia, /* @__PURE__ */ new Set(["ok"]));
    }
  });
  const exigidas = meta.tipo === "refeicao" ? alvo.length : 1;
  let diasOk = 0;
  porDia.forEach((set) => {
    if (exigidas > 0 && set.size >= exigidas) diasOk++;
  });
  const total = meta.dias || 0;
  const diasCumpridos = Math.min(diasOk, total);
  const xpTotal = xpTotalDaMeta(meta);
  return {
    diasCumpridos,
    xpAtual: total ? Math.round(xpTotal * diasCumpridos / total) : 0,
    concluida: total > 0 && diasCumpridos >= total
  };
}

// server/lib/metas.ts
var DIA_MS = 24 * 60 * 60 * 1e3;
function ehAutomatica(meta) {
  return meta.tipo === "refeicao" || meta.tipo === "alimento" || meta.tipo === "ausencia";
}
async function listarMetas(uid, filhoId) {
  const snap = await banco().collection("metas").where("filhoId", "==", filhoId).where("responsavelId", "==", uid).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
async function listarRefeicoesDesde(uid, filhoId, desde) {
  const base = banco().collection("refeicoes").where("filhoId", "==", filhoId).where("responsavelId", "==", uid);
  const mapear = (docs) => docs.map((d) => ({ id: d.id, ...d.data() }));
  try {
    const snap = await base.where("criadoEm", ">=", Timestamp.fromDate(desde)).orderBy("criadoEm", "desc").get();
    return mapear(snap.docs);
  } catch (err) {
    if (err.code !== 9) throw err;
    const corte = desde.getTime();
    return mapear((await base.get()).docs).filter((r) => (paraData(r.criadoEm)?.getTime() ?? 0) >= corte);
  }
}
async function ajustarXpGeral(metaRef) {
  return banco().runTransaction(async (t) => {
    const metaSnap = await t.get(metaRef);
    if (!metaSnap.exists) return null;
    const meta = { id: metaSnap.id, ...metaSnap.data() };
    const desejado = meta.concluida ? xpTotalDaMeta(meta) : 0;
    const concedido = typeof meta.xpConcedido === "number" ? meta.xpConcedido : 0;
    const delta = desejado - concedido;
    if (delta === 0 || !meta.filhoId) return null;
    const filhoRef = banco().collection("filhos").doc(meta.filhoId);
    const filhoSnap = await t.get(filhoRef);
    if (!filhoSnap.exists) return null;
    const atual = filhoSnap.get("xp");
    const xpDepois = Math.max(0, (typeof atual === "number" ? atual : 0) + delta);
    t.update(filhoRef, { xp: xpDepois });
    t.update(metaRef, { xpConcedido: desejado });
    return { delta, xpDepois };
  });
}
async function avisarMetaAtingida(uid, meta, filhoNome) {
  await criarNotificacao(uid, {
    tipo: "meta_atingida",
    titulo: "Meta atingida! \u{1F389}",
    mensagem: `${filhoNome || "Seu pequeno"} atingiu a meta "${meta.titulo}"!${meta.recompensa ? ` Hora da recompensa: ${meta.recompensa}.` : ""}`,
    filhoId: meta.filhoId,
    metaId: meta.id
  }, `${meta.id}_atingida${sufixoRevisao(meta)}`);
}
async function sincronizarMetasDoFilho(uid, filhoId, filhoNome) {
  const metas = await listarMetas(uid, filhoId);
  const ganhos = [];
  const perdas = [];
  let xpGeral = 0;
  let xp = null;
  const automaticas = metas.filter(ehAutomatica);
  if (!automaticas.length) return { ganhos, perdas, xpGeral, xp };
  const desde = new Date(Math.min(...automaticas.map((m) => corteDaMeta(m).getTime())));
  const refeicoes = await listarRefeicoesDesde(uid, filhoId, desde);
  const col = banco().collection("metas");
  for (const meta of automaticas) {
    const ref = col.doc(meta.id);
    const novo = calcularProgressoMeta(meta, refeicoes);
    const diasAntes = meta.diasCumpridos || 0;
    const xpAntes = meta.xpAtual || 0;
    const mudou = !(novo.diasCumpridos === diasAntes && novo.xpAtual === xpAntes && novo.concluida === !!meta.concluida);
    if (mudou) {
      const reaberta = !!meta.concluida && !novo.concluida;
      const regrediu = novo.diasCumpridos < diasAntes || reaberta;
      const atualizacao = { ...novo, ...regrediu ? { revisoes: (meta.revisoes || 0) + 1 } : {} };
      await ref.update(atualizacao);
      const depois = { ...meta, ...atualizacao };
      if (regrediu) {
        perdas.push({ titulo: meta.titulo, diasAntes, diasDepois: novo.diasCumpridos, total: meta.dias || 0, reaberta });
        await criarNotificacao(uid, {
          tipo: "meta_progresso_revertido",
          titulo: "Progresso da meta diminuiu",
          mensagem: `A meta "${meta.titulo}" de ${filhoNome || "seu pequeno"} passou de ${diasAntes} para ${novo.diasCumpridos} de ${meta.dias} dias, porque uma refei\xE7\xE3o foi apagada ou alterada.${reaberta ? ' Ela voltou para "Atuais".' : ""}`,
          filhoId,
          metaId: meta.id
        }, `${meta.id}_revertido${sufixoRevisao(depois)}`);
      } else if (novo.diasCumpridos > diasAntes) {
        if (novo.concluida && !meta.concluida) {
          await avisarMetaAtingida(uid, depois, filhoNome);
        } else {
          await criarNotificacao(uid, {
            tipo: "meta_dia_cumprido",
            titulo: "Mais um dia cumprido!",
            mensagem: `${filhoNome || "Seu pequeno"} cumpriu ${novo.diasCumpridos} de ${meta.dias} dias da meta "${meta.titulo}" (+${novo.xpAtual - xpAntes} XP).`,
            filhoId,
            metaId: meta.id
          }, `${meta.id}_dia_${novo.diasCumpridos}${sufixoRevisao(depois)}`);
        }
      }
      if (novo.xpAtual > xpAntes) ganhos.push({ titulo: meta.titulo, xp: novo.xpAtual - xpAntes, concluida: novo.concluida && !meta.concluida });
    }
    const ajuste = await ajustarXpGeral(ref);
    if (ajuste) {
      xpGeral += ajuste.delta;
      xp = ajuste.xpDepois;
    }
  }
  return { ganhos, perdas, xpGeral, xp };
}
function prazoDaMeta(meta) {
  const ini = paraData(meta.inicioEm) ?? paraData(meta.criadoEm);
  if (!meta.dias || !ini) return null;
  return new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + meta.dias);
}
async function verificarPrazosDoFilho(uid, filhoId, filhoNome) {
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
        tipo: "meta_prazo_proximo",
        titulo: "O dia da meta est\xE1 acabando",
        mensagem: `Hoje \xE9 o \xFAltimo dia da meta "${meta.titulo}" de ${filhoNome}. Faltam ${faltam} ${faltam === 1 ? "dia" : "dias"} para cumprir.`
      }, `${meta.id}_prazo_proximo${sufixoRevisao(meta)}`)) avisos++;
    } else if (restante <= 0 && -restante <= 7 * DIA_MS) {
      if (await criarNotificacao(uid, {
        ...base,
        tipo: "meta_prazo_encerrado",
        titulo: "O prazo da meta acabou",
        mensagem: `O prazo da meta "${meta.titulo}" de ${filhoNome} terminou com ${meta.diasCumpridos || 0} de ${meta.dias} dias cumpridos.`
      }, `${meta.id}_prazo_encerrado${sufixoRevisao(meta)}`)) avisos++;
    }
  }
  return avisos;
}

// server/api/cron-prazos.ts
var cron_prazos_default = endpoint("GET", async (req) => {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || req.headers.authorization !== `Bearer ${segredo}`) throw new ErroApi(401, "N\xE3o autorizado.");
  const db = banco();
  const abertas = await db.collection("metas").where("concluida", "==", false).get();
  const pares = /* @__PURE__ */ new Map();
  abertas.docs.forEach((d) => {
    if (!ehAutomatica({ tipo: d.get("tipo") })) return;
    const uid = d.get("responsavelId");
    const filhoId = d.get("filhoId");
    if (uid && filhoId) pares.set(`${uid}/${filhoId}`, { uid, filhoId });
  });
  let pequenos = 0;
  let avisos = 0;
  for (const { uid, filhoId } of pares.values()) {
    try {
      const filho = await db.collection("filhos").doc(filhoId).get();
      if (!filho.exists || filho.get("responsavelId") !== uid) continue;
      const nome = String(filho.get("nome") || "");
      await sincronizarMetasDoFilho(uid, filhoId, nome);
      avisos += await verificarPrazosDoFilho(uid, filhoId, nome);
      pequenos++;
    } catch (err) {
      console.error(`Falha no cron para ${uid}/${filhoId}:`, err);
    }
  }
  return { pequenos, avisos };
});
export {
  cron_prazos_default as default
};
