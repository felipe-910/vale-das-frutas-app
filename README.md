# Vale das Frutas — área dos pais (React + TypeScript)

Mesmo app de antes (Firebase Auth + Firestore), agora em **React 18 + TypeScript + Vite**.

## Rodar

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # confere os tipos (tsc) e gera a pasta dist/
npm run preview    # testa o build
```

## Estrutura

```
src/
  main.tsx, App.tsx        entrada e rotas (react-router)
  firebase.ts              inicialização do Firebase (SDK npm, não mais CDN)
  types.ts                 tipos: Filho, Meta, Refeicao, Notificacao...
  services/                auth, filhos, refeicoes, metas, notificacoes, termos, modoCrianca
  context/                 Auth, Toast e Senha (janelas de senha dos pais)
  components/              Campo, BarraTopo, PerfilMini, BotoesTipoRefeicao, BuscaAlimento...
  pages/                   uma por tela (Login, Home, Metas, Refeicoes...)
  lib/                     idade, cores, sessão, hooks
  styles/style.css         o mesmo CSS de antes
public/                    logo, sprites, alimentos.json, manifest, sw.js
firestore.rules            + a coleção responsaveis (tutoriais da Alice que cada conta já viu)
firestore.indexes.json     igual ao de antes
```

## Rotas

`/` `/login` `/cadastro` `/recuperar-senha` `/redefinir-senha` `/termos` (públicas) e
`/home` `/perfil` `/notificacoes` `/novo-pequeno` `/escolha-personagem` `/aceitar-termos`
`/crianca` `/desempenho` `/configuracoes` `/lista-refeicoes` `/refeicoes` `/metas`
`/adicionar-meta` `/historias` (exigem login).

## Observações

- Hospedagem: como é app de página única, o servidor precisa devolver `index.html` para qualquer
  rota (no Firebase Hosting: `"rewrites": [{ "source": "**", "destination": "/index.html" }]`).
- O link de e-mail do Firebase para redefinir senha continua funcionando em
  `/redefinir-senha` e também no endereço antigo `/redefinir-senha.html`.
- `public/icons/` (favicon, apple-touch-icon e ícones do PWA) foi gerada a partir do `logo.png`. Se tiver os ícones oficiais, é só substituir os arquivos.
- Os ícones da interface ficam guardados no próprio app (`src/lib/iconesLocais.ts`), então aparecem sem internet. Se você usar um ícone novo (`mdi:...`) que não esteja nessa lista, o `Icone` tenta buscar no Iconify (precisa de internet) até você adicioná-lo ao arquivo.
- O aceite dos Termos de Uso acontece na tela "Antes de começar" (logo após o cadastro/login), não mais na tela de cadastro.
- A antiga `logado.html` ("Minha conta") não foi migrada: nada apontava para ela e o `perfil` a substitui.
- Tutorial da Alice (`src/context/TutorialContext.tsx` + `src/services/tutorial.ts`): conta nova vê o tutorial
  obrigatório no primeiro acesso (na home e na primeira vez em cada aba da criança). Depois disso ele só aparece
  pelo Menu > Tutorial (ou Perfil > "Ver o tutorial novamente"). Contas antigas não veem sozinhas.
  O que cada conta já viu fica no Firestore (`responsaveis/{uid}`): **publique o `firestore.rules`** no Console do
  Firebase (Firestore > Regras). Enquanto não publicar, o app guarda no próprio aparelho e continua funcionando.

---

# Versão app: backend Node + APK (Expo)

Esta pasta é uma **cópia** do Vale das Frutas com duas coisas a mais:

1. **Backend Node** (funções da Vercel em `api/`): o XP, as partidas dos minijogos e o progresso das metas
   passam a ser calculados no servidor, e um cron diário cria os avisos de prazo das metas.
2. **App Android** (`mobile/`, Expo): abre o site dentro do app, com ícone, tela de abertura e botão "voltar".

## Backend Node

O código fica em `server/` (TypeScript). `npm run build:api` empacota cada `server/api/*.ts` em `api/*.js`,
que é o que a Vercel roda. As regras das metas (`src/services/progressoMeta.ts`) são as mesmas do app.

| Rota | O que faz |
|---|---|
| `POST /api/partidas` | Guarda a partida e soma o XP (calculado pelas estrelas, no servidor) |
| `POST /api/metas-sincronizar` | Recalcula as metas pelas refeições, cria os avisos e acerta o XP das metas concluídas |
| `POST /api/metas-reabrir` | Reabre uma meta automática (zera a contagem) |
| `GET /api/cron-prazos` | Roda sozinho todo dia às 10h (Brasília): metas em dia e avisos de "último dia" / "prazo acabou" |

Todas as rotas (menos o cron) exigem o usuário logado: o app manda o token do Firebase e o servidor confere.

### Colocar no ar (Vercel)

1. Crie um projeto novo na Vercel com esta pasta (não use o projeto do site original).
2. Em **Settings > Environment Variables**, crie:
   - `FIREBASE_SERVICE_ACCOUNT`: o JSON inteiro da chave da conta de serviço
     (Console do Firebase > Configurações do projeto > Contas de serviço > Gerar nova chave privada).
   - `CRON_SECRET`: um texto secreto qualquer, longo (a Vercel usa para chamar o cron).
3. Faça o deploy. O endereço gerado (`https://vale-das-frutas-app.vercel.app`) é o que vai no app.

### Regras do Firestore

O `firestore.rules` desta cópia não deixa o navegador mudar o XP nem criar partidas (só o servidor).
**Atenção:** esta cópia usa o **mesmo projeto do Firebase** do site original. Se você publicar estas regras,
o site original deixa de conseguir somar XP e salvar partidas (ele faz isso pelo navegador).
Publique só quando o site original não for mais usado, ou crie um projeto do Firebase separado para a cópia
(e troque a configuração em `src/firebase.ts`).

### Rodar no computador

```bash
npm install
# crie um arquivo .env.local com FIREBASE_SERVICE_ACCOUNT={...json...}
npm run dev:api   # API em http://localhost:3001
npm run dev       # site em http://localhost:5173 (as chamadas /api vão para a API local)
```

## App Android (Expo)

Fica em `mobile/`. É um app Expo (SDK 52) que abre o site dentro de uma WebView.

1. Em `mobile/app.json`, coloque o endereço do site em `expo.extra.siteUrl`.
2. Gere o APK no EAS Build (serviço gratuito da Expo, monta o APK na nuvem):

```bash
cd mobile
npm install
npx eas-cli login        # entra na sua conta Expo (só na primeira vez)
npm run apk              # eas build -p android --profile preview  -> link para baixar o .apk
```

Dentro do app, o botão "Entrar com Google" não aparece: o Google bloqueia esse login em apps que abrem
o site numa WebView. O login com e-mail e senha funciona normalmente.
