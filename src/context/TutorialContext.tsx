import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { guardarFilhoAtivo } from '../lib/sessao';
import { lerTutorialConta, salvarTutorialConta } from '../services/tutorial';
import type { TutorialConta } from '../services/tutorial';
import type { FilhoAtivo } from '../types';
// a Alice sem fundo (a mesma das histórias): mexe a boca enquanto o texto aparece
import aliceFalando from '../jogos/historia/assets/alice-falando.webp';
import aliceParada from '../jogos/historia/assets/alice-parado.webp';
import '../styles/tutorial.css';

/* ---------- Tutorial da área dos pais: um caminho só, do começo ao fim ----------
   A Alice guia a pessoa pelo app inteiro, tela por tela, como nos tutoriais de outros aplicativos:
   - partes "explicar": a tela escurece, só a parte explicada fica acesa, e segue no botão "Próximo";
   - partes "tocar": só o botão aceso pode ser tocado; quando a pessoa toca nele, o app abre a tela
     de verdade e a Alice continua lá (não tem "Próximo": é preciso tocar no botão);
   - partes "livre" (só numa conta sem criança): a pessoa preenche o cadastro da criança e o tutorial
     continua sozinho quando ela termina.
   Conta nova: aparece sozinho no primeiro acesso e é obrigatório (sem "Pular tutorial").
   Depois, só se a pessoa pedir pelo Menu > Tutorial (ou Perfil > "Ver o tutorial novamente"), e aí dá para pular.
   Visto uma vez, fica guardado na conta (services/tutorial.ts). */

interface Passo {
  rota: string; // a tela onde esta parte acontece
  alvo?: string; // seletor CSS da parte acesa (sem alvo: balão no meio da tela)
  opcional?: boolean; // parte que pode não existir (ex.: lista vazia): se não estiver na tela, é pulada
  tocar?: boolean; // a pessoa precisa tocar no alvo para continuar
  livre?: string; // a pessoa usa a tela à vontade; o tutorial segue quando ela chegar nesta rota
  titulo: string;
  texto: string;
}

const VOLTAR = '.child-topbar .back';

const INICIO: Passo = {
  rota: '/home',
  titulo: 'Oi! Eu sou a Alice!',
  texto: 'Vou te mostrar o app do começo ao fim. Quando eu pedir para tocar em um botão, toque no que estiver brilhando. Vamos juntos!',
};

// conta sem criança: primeiro a Alice ensina a cadastrar uma
const CADASTRO: Passo[] = [
  {
    rota: '/home',
    alvo: '[data-tutorial="adicionar"]',
    tocar: true,
    titulo: 'Cadastre sua criança',
    texto: 'Primeiro, vamos cadastrar a sua criança. Toque em "Adicionar criança".',
  },
  {
    rota: '/novo-pequeno',
    livre: '/escolha-personagem',
    titulo: 'Dados da criança',
    texto: 'Escreva o nome e a data de nascimento da criança. Depois, toque em Continuar.',
  },
  {
    rota: '/escolha-personagem',
    livre: '/home',
    titulo: 'Escolha o personagem',
    texto: 'Escolha o personagem que vai aparecer na foto da criança e toque em Continuar.',
  },
];

const CAMINHO: Passo[] = [
  // ---------- tela inicial ----------
  {
    rota: '/home',
    alvo: '[data-tutorial="cartao"]',
    titulo: 'Seus pequenos',
    texto: 'Cada cartão é uma criança que você cadastrou, com o nome, a idade e o nível dela. A barrinha mostra quanto falta para ela subir de nível.',
  },
  {
    rota: '/home',
    alvo: '[data-tutorial="area-crianca"]',
    titulo: 'Área da criança',
    texto: 'O botão Brincar abre a área da criança: lá ela ouve as histórias e joga os minijogos. Para sair de lá e voltar para cá, é preciso digitar a senha dos pais.',
  },
  {
    rota: '/home',
    alvo: '[data-tutorial="acessar-perfil"]',
    tocar: true,
    titulo: 'Acessar perfil',
    texto: 'Já este botão é só para você: abre o acompanhamento da criança. Toque em "Acessar perfil".',
  },

  // ---------- perfil da criança ----------
  {
    rota: '/crianca',
    alvo: '.child-body .profile-mini',
    titulo: 'Perfil da criança',
    texto: 'Aqui aparecem o nome, a idade e o nível dela. A criança ganha XP jogando os minijogos e cumprindo as metas, e assim sobe de nível.',
  },
  {
    rota: '/crianca',
    alvo: '[data-tutorial="painel"]',
    tocar: true,
    titulo: 'Painel de acompanhamento',
    texto: 'Aqui fica um resumo de tudo, com gráficos. Toque em "Painel de acompanhamento".',
  },

  // ---------- painel ----------
  {
    rota: '/painel',
    alvo: '.pn-abas',
    titulo: 'Os painéis',
    texto: 'Escolha o que quer ver: Refeições (como a criança está comendo), Minijogos (como ela foi em cada partida e quais alimentos mais erra) e Metas (como estão as metas).',
  },
  {
    rota: '/painel',
    alvo: '.pn-periodo',
    opcional: true,
    titulo: 'Período e gráficos',
    texto: 'Escolha ver os últimos 7 ou 30 dias. Logo abaixo ficam os números e os gráficos: em Refeições, o personagem da criança ainda deixa um recado sobre a alimentação da semana.',
  },
  {
    rota: '/painel',
    alvo: VOLTAR,
    tocar: true,
    titulo: 'Voltar',
    texto: 'Agora toque na seta para voltar.',
  },

  // ---------- refeições ----------
  {
    rota: '/crianca',
    alvo: '[data-tutorial="lista-refeicoes"]',
    tocar: true,
    titulo: 'Registrar refeições',
    texto: 'Vamos ver as refeições. Toque em "Registrar refeições".',
  },
  {
    rota: '/lista-refeicoes',
    alvo: '.child-body > .meal-filter-tabs',
    titulo: 'Refeições anotadas',
    texto: 'Aqui ficam todas as refeições que você anotou. Nestas abas você vê só um tipo (café da manhã, almoço, lanches ou janta) e, no filtro logo acima, escolhe a semana ou o dia.',
  },
  {
    rota: '/lista-refeicoes',
    alvo: '.meal-card',
    opcional: true,
    titulo: 'Cada refeição',
    texto: 'O cartão mostra a refeição, os alimentos, como ela comeu e o dia. Toque no lápis para corrigir ou na lixeira para apagar.',
  },
  {
    rota: '/lista-refeicoes',
    alvo: '.child-body > .cta',
    tocar: true,
    titulo: 'Registrar refeição',
    texto: 'Toque em "Registrar refeição" para ver como se anota uma refeição.',
  },
  {
    rota: '/refeicoes',
    alvo: '.child-body > .meal-types',
    titulo: '1. Qual refeição?',
    texto: 'Primeiro escolha qual refeição você vai anotar: café da manhã, lanche da manhã, almoço, lanche da tarde ou janta.',
  },
  {
    rota: '/refeicoes',
    alvo: '.child-body > .search-wrap',
    titulo: '2. O que ela comeu?',
    texto: 'Digite o nome de cada alimento e toque nele nas sugestões. Os alimentos escolhidos aparecem logo abaixo, e dá para corrigir ou tirar da lista.',
  },
  {
    rota: '/refeicoes',
    alvo: '.child-body > .meal-status-options',
    titulo: '3. Como ela comeu?',
    texto: 'Marque se ela comeu tudo, pela metade ou não comeu. Isso aparece no painel e faz as metas avançarem.',
  },
  {
    rota: '/refeicoes',
    alvo: '.child-body > .cta',
    titulo: '4. Salvar',
    texto: 'Por fim, é só tocar em "Salvar refeições". Agora não precisa salvar: estamos só conhecendo.',
  },
  {
    rota: '/refeicoes',
    alvo: VOLTAR,
    tocar: true,
    titulo: 'Voltar',
    texto: 'Toque na seta para voltar.',
  },
  {
    rota: '/lista-refeicoes',
    alvo: VOLTAR,
    tocar: true,
    titulo: 'Voltar',
    texto: 'Mais uma vez: toque na seta para voltar ao perfil da criança.',
  },

  // ---------- metas ----------
  {
    rota: '/crianca',
    alvo: '[data-tutorial="metas"]',
    tocar: true,
    titulo: 'Metas',
    texto: 'Agora as metas! Toque em "Metas".',
  },
  {
    rota: '/metas',
    alvo: '.child-body > .goal-tabs',
    titulo: 'As abas das metas',
    texto: 'Em "Atuais" ficam as metas que estão valendo agora. Em "Concluídas", as que a criança já cumpriu. Em "Sugestões de metas", ideias que eu separo para você.',
  },
  {
    rota: '/metas',
    alvo: '.goal-tab-sugestoes',
    titulo: 'Sugestões de metas',
    texto: 'Eu olho as últimas refeições anotadas e, quando falta fruta, verdura ou proteína, sugiro uma meta. "Criar esta meta" usa a sugestão já preenchida, e "Agora não" esconde por uma semana.',
  },
  {
    rota: '/metas',
    alvo: '.goal-card',
    opcional: true,
    titulo: 'O cartão da meta',
    texto: 'Em cima fica o nome da meta e, logo abaixo, a recompensa que a criança ganha quando cumprir. Em Editar você muda a meta, e em Excluir apaga.',
  },
  {
    rota: '/metas',
    alvo: '.goal-card .goal-xp',
    opcional: true,
    titulo: 'Como a meta avança',
    texto: 'Esta barrinha mostra quantos dias a criança já cumpriu (por exemplo, 2 / 5 dias) e quanto XP já ganhou. Os dias contam sozinhos, com as refeições que você anota.',
  },
  {
    rota: '/metas',
    titulo: 'Prazo e avisos',
    texto: 'Uma meta de 5 dias precisa ser cumprida nos 5 dias seguintes. O sininho avisa quando ela cumpre mais um dia, quando é o último dia e quando a meta termina.',
  },
  {
    rota: '/metas',
    alvo: '.child-body > .cta',
    tocar: true,
    titulo: 'Nova meta',
    texto: 'Toque em "Nova meta" para ver como se cria uma.',
  },
  {
    rota: '/adicionar-meta',
    alvo: '.child-body > .step-indicator',
    titulo: 'Criar uma meta',
    texto: 'São só 2 passos: no 1 você monta a meta e no 2 escolhe a recompensa.',
  },
  {
    rota: '/adicionar-meta',
    alvo: '.goal-type-options > .goal-type-card:nth-child(1)',
    titulo: 'Meta simples',
    texto: 'Existem 4 tipos de meta. A simples serve para qualquer combinado, como "Ajudar a pôr a mesa". Você mesmo marca quando a criança cumprir. Ela não soma XP: o prêmio é a recompensa.',
  },
  {
    rota: '/adicionar-meta',
    alvo: '.goal-type-options > .goal-type-card:nth-child(2)',
    titulo: 'Meta de refeição',
    texto: 'Você escolhe uma ou mais refeições, como almoço e janta. O dia só conta quando a criança come tudo em todas elas. Exemplo: "Completar o almoço por 5 dias".',
  },
  {
    rota: '/adicionar-meta',
    alvo: '.goal-type-options > .goal-type-card:nth-child(3)',
    titulo: 'Meta de alimento',
    texto: 'Para incentivar um alimento, como brócolis. Conta 1 dia sempre que a criança come esse alimento numa refeição em que comeu tudo.',
  },
  {
    rota: '/adicionar-meta',
    alvo: '.goal-type-options > .goal-type-card:nth-child(4)',
    titulo: 'Meta de ausência',
    texto: 'Para diminuir um alimento, como refrigerante ou nugget. Conta cada dia em que a criança não comeu esse alimento (dias que já terminaram e tiveram refeições anotadas).',
  },
  {
    rota: '/adicionar-meta',
    alvo: '#tituloMeta',
    titulo: 'Nome da meta',
    texto: 'Escreva a meta com as suas palavras. Nas de refeição, alimento e ausência, se deixar em branco, eu crio o nome sozinha.',
  },
  {
    rota: '/adicionar-meta',
    titulo: 'Por quantos dias?',
    texto: 'Nas metas de refeição, alimento e ausência você diz por quantos dias: é quanto a criança precisa cumprir e também o prazo. Eu calculo o XP: comer brócolis por 5 dias, por exemplo, vale 75 XP.',
  },
  {
    rota: '/adicionar-meta',
    alvo: '.child-body section > .cta',
    titulo: 'Passo 2: recompensa',
    texto: 'No Próximo você escolhe a recompensa, como um livro novo ou um passeio no parque, e salva a meta. Agora não precisa criar: estamos só conhecendo.',
  },
  {
    rota: '/adicionar-meta',
    alvo: VOLTAR,
    tocar: true,
    titulo: 'Voltar',
    texto: 'Toque na seta para voltar.',
  },
  {
    rota: '/metas',
    alvo: VOLTAR,
    tocar: true,
    titulo: 'Voltar',
    texto: 'Mais uma vez: toque na seta para voltar ao perfil da criança.',
  },

  // ---------- configurações e volta para o início ----------
  {
    rota: '/crianca',
    alvo: '[data-tutorial="configuracoes"]',
    titulo: 'Configurações',
    texto: 'Aqui você muda o nome, a data de nascimento, o personagem e a cor do cartão da criança, ou exclui o cadastro dela.',
  },
  {
    rota: '/crianca',
    alvo: '.drag-topbar',
    tocar: true,
    titulo: 'Voltar para o início',
    texto: 'Toque na setinha lá em cima para voltar para a tela inicial.',
  },
  {
    rota: '/home',
    alvo: '[data-tutorial="sininho"]',
    titulo: 'Notificações',
    texto: 'No sininho chegam os avisos: meta criada, mais um dia cumprido, meta atingida e prazo acabando. A bolinha vermelha mostra quantos avisos novos você tem.',
  },
  {
    rota: '/home',
    alvo: '[data-tutorial="menu"]',
    titulo: 'Menu',
    texto: 'No menu ficam o seu perfil (foto, nome e a senha da área dos pais), o Tutorial, a Política de Privacidade e o botão de sair.',
  },
  {
    rota: '/home',
    alvo: '[data-tutorial="adicionar"]',
    titulo: 'Adicionar criança',
    texto: 'Tem mais de um pequeno em casa? Toque aqui quando quiser cadastrar outra criança.',
  },
  {
    rota: '/home',
    titulo: 'Pronto!',
    texto: 'Agora você já conhece o app inteiro. Se quiser me ver de novo, é só abrir o Menu e tocar em Tutorial.',
  },
];

interface TutorialCtx {
  ativo: boolean;
  contaPronta: boolean; // já leu da conta o que a pessoa viu
  podeMostrar: (id: 'geral') => boolean; // aparece sozinho? (conta nova ou pediu pelo menu, e ainda não viu)
  // filho: a primeira criança da conta (null: ainda não tem nenhuma, então começa pelo cadastro)
  iniciar: (filho: FilhoAtivo | null) => void;
  // Menu > Tutorial: o tutorial volta a aparecer (e dá para pular)
  reverTudo: () => void;
}
const Contexto = createContext<TutorialCtx>({
  ativo: false, contaPronta: false, podeMostrar: () => false, iniciar: () => {}, reverTudo: () => {},
});
export const useTutorial = () => useContext(Contexto);

interface Estado {
  passos: Passo[];
  i: number;
  filho: FilhoAtivo | null;
}

const ROTAS_DA_CRIANCA = ['/crianca', '/painel', '/lista-refeicoes', '/refeicoes', '/metas', '/adicionar-meta'];

export function TutorialProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [estado, setEstado] = useState<Estado | null>(null);
  const [conta, setConta] = useState<TutorialConta | null>(null);

  // o que esta conta já viu (fica na conta: vale em qualquer aparelho)
  useEffect(() => {
    setConta(null);
    if (!user) return undefined;
    let vivo = true;
    lerTutorialConta(user.uid).then((t) => { if (vivo) setConta(t); });
    return () => { vivo = false; };
  }, [user]);

  const podeMostrar = useCallback(() => !!conta && conta.mostrar && !conta.vistos.geral, [conta]);

  const iniciar = useCallback((filho: FilhoAtivo | null) => {
    setEstado({ passos: [INICIO, ...(filho ? [] : CADASTRO), ...CAMINHO], i: 0, filho });
  }, []);

  const reverTudo = useCallback(() => {
    if (!user) return;
    const nova: TutorialConta = { mostrar: true, obrigatorio: false, vistos: {} };
    setConta(nova);
    void salvarTutorialConta(user.uid, nova);
  }, [user]);

  const fechar = useCallback(() => {
    if (user) {
      const nova: TutorialConta = { mostrar: false, obrigatorio: conta?.obrigatorio ?? false, vistos: { ...(conta?.vistos ?? {}), geral: true } };
      setConta(nova);
      void salvarTutorialConta(user.uid, nova);
    }
    setEstado(null);
  }, [user, conta]);

  const avancar = useCallback(() => {
    setEstado((e) => (e ? { ...e, i: e.i + 1 } : e));
  }, []);
  const voltar = useCallback(() => {
    setEstado((e) => (e && e.i > 0 ? { ...e, i: e.i - 1 } : e));
  }, []);
  // parte opcional que não está na tela (ex.: ainda não tem nenhuma meta): sai do caminho
  const pularParte = useCallback(() => {
    setEstado((e) => (e ? { ...e, passos: e.passos.filter((_, k) => k !== e.i) } : e));
  }, []);

  // passou da última parte: terminou
  useEffect(() => {
    if (estado && estado.i >= estado.passos.length) fechar();
  }, [estado, fechar]);

  // saiu da conta no meio: some o tutorial
  useEffect(() => {
    if (!user) setEstado(null);
  }, [user]);

  const passo = estado && estado.i < estado.passos.length ? estado.passos[estado.i] : null;

  // parte "livre": segue sozinho quando a pessoa chega na próxima tela (ex.: terminou de cadastrar a criança)
  useEffect(() => {
    if (passo?.livre && pathname === passo.livre) avancar();
  }, [passo, pathname, avancar]);

  // saiu do caminho (ex.: botão voltar do celular): depois de um instante, volta para a tela desta parte
  useEffect(() => {
    if (!passo || passo.rota === pathname) return undefined;
    if (passo.livre && pathname === passo.livre) return undefined;
    const t = window.setTimeout(() => {
      if (estado?.filho && ROTAS_DA_CRIANCA.includes(passo.rota)) guardarFilhoAtivo(estado.filho);
      navigate(passo.rota);
    }, 1500);
    return () => window.clearTimeout(t);
  }, [passo, pathname, estado?.filho, navigate]);

  const valor = useMemo(
    () => ({ ativo: !!estado, contaPronta: conta !== null, podeMostrar, iniciar, reverTudo }),
    [estado, conta, podeMostrar, iniciar, reverTudo]
  );

  const anterior = estado && estado.i > 0 ? estado.passos[estado.i - 1] : null;
  const mesmaTela = !!anterior && anterior.rota === passo?.rota;
  const podeVoltar = mesmaTela && !!anterior && !anterior.tocar && !anterior.livre;

  return (
    <Contexto.Provider value={valor}>
      {children}
      {estado && passo &&
        createPortal(
          <Balao
            key={`${estado.i}-${passo.titulo}`}
            passo={passo}
            indice={estado.i}
            total={estado.passos.length}
            podePular={!conta?.obrigatorio}
            podeVoltar={podeVoltar}
            mesmaTela={mesmaTela}
            noLugarCerto={passo.rota === pathname}
            onProximo={avancar}
            onVoltar={voltar}
            onSemAlvo={pularParte}
            onPular={fechar}
          />,
          document.body
        )}
    </Contexto.Provider>
  );
}

const reduzMovimento = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const FOLGA = 8; // espaço entre a parte acesa e a borda do destaque
// onde estava o destaque na parte anterior: ele desliza de lá até a próxima parte (em vez de nascer do meio)
let ultimoAlvo: DOMRect | null = null;

interface BalaoProps {
  passo: Passo;
  indice: number;
  total: number;
  podePular: boolean; // no primeiro acesso da conta é obrigatório
  podeVoltar: boolean;
  mesmaTela: boolean; // a parte anterior era nesta mesma tela: o destaque desliza de lá
  noLugarCerto: boolean; // já está na tela desta parte
  onProximo: () => void;
  onVoltar: () => void;
  onSemAlvo: () => void; // parte opcional que não apareceu na tela
  onPular: () => void;
}

function Balao({ passo, indice, total, podePular, podeVoltar, mesmaTela, noLugarCerto, onProximo, onVoltar, onSemAlvo, onPular }: BalaoProps) {
  const deslizar = !!passo.alvo && mesmaTela && ultimoAlvo !== null;
  const [alvo, setAlvo] = useState<DOMRect | null>(() => (deslizar ? ultimoAlvo : null));
  const [achou, setAchou] = useState(!passo.alvo || deslizar); // a parte acesa já apareceu na tela?
  const [desistiu, setDesistiu] = useState(false); // a parte não apareceu: mostra o balão mesmo assim
  const [n, setN] = useState(() => (reduzMovimento() ? passo.texto.length : 0));
  const [recolhido, setRecolhido] = useState(false); // parte livre: a pessoa já leu e está preenchendo a tela
  const proximoRef = useRef<HTMLButtonElement>(null);
  const ultimo = indice === total - 1;
  const tocar = !!passo.tocar && !!passo.alvo;

  useEffect(() => {
    if (achou) ultimoAlvo = alvo;
  }, [alvo, achou]);

  // acha a parte explicada (a tela pode ainda estar carregando), rola até ela e acompanha a posição
  useEffect(() => {
    if (!passo.alvo || !noLugarCerto) return undefined;
    let rolou = false;
    const medir = () => {
      const el = document.querySelector<HTMLElement>(passo.alvo as string);
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      if (!rolou) {
        rolou = true;
        el.scrollIntoView({ block: 'center', behavior: reduzMovimento() ? 'auto' : 'smooth' });
      }
      setAchou(true);
      setAlvo((a) =>
        a && Math.abs(a.top - r.top) < 1 && Math.abs(a.left - r.left) < 1 && Math.abs(a.width - r.width) < 1 && Math.abs(a.height - r.height) < 1 ? a : r
      );
    };
    medir();
    const id = window.setInterval(medir, 120);
    // não apareceu: se for opcional, pula; se não, mostra o balão no meio (e libera o "Próximo")
    const espera = window.setTimeout(() => {
      if (document.querySelector(passo.alvo as string)) return;
      if (passo.opcional) onSemAlvo();
      else {
        setAlvo(null);
        setDesistiu(true);
      }
    }, passo.opcional ? 1600 : 3500);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(espera);
    };
  }, [passo.alvo, passo.opcional, noLugarCerto, onSemAlvo]);

  // parte "tocar": quando a pessoa toca no botão aceso, o app faz o que o botão faz e a Alice segue
  useEffect(() => {
    if (!tocar || !noLugarCerto) return undefined;
    const aoTocar = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target.closest(passo.alvo as string) : null;
      if (el) window.setTimeout(onProximo, 0);
    };
    document.addEventListener('click', aoTocar, true);
    return () => document.removeEventListener('click', aoTocar, true);
  }, [tocar, noLugarCerto, passo.alvo, onProximo]);

  // o texto vai aparecendo (a Alice "fala" enquanto isso)
  const visivel = noLugarCerto && (achou || desistiu);
  useEffect(() => {
    if (!visivel || n >= passo.texto.length) return undefined;
    const id = window.setTimeout(() => setN((c) => c + 2), 24);
    return () => window.clearTimeout(id);
  }, [visivel, n, passo.texto.length]);
  const falando = n < passo.texto.length;

  useEffect(() => {
    if (visivel) proximoRef.current?.focus({ preventScroll: true });
  }, [visivel]);

  // setas do teclado também passam (menos nas partes em que é preciso tocar no botão)
  useEffect(() => {
    if (!visivel || tocar || passo.livre) return undefined;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') onProximo();
      else if (e.key === 'ArrowLeft' && podeVoltar) onVoltar();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [visivel, tocar, passo.livre, podeVoltar, onProximo, onVoltar]);

  // trocando de tela ou esperando a parte aparecer: só uma camada invisível, para não tocar em nada no meio do caminho
  if (!visivel) return <div className="tt-raiz tt-raiz--esperando" aria-hidden="true" />;

  // parte livre já lida: some a camada escura e fica só um lembrete pequeno em cima
  if (passo.livre && recolhido) {
    return (
      <div className="tt-lembrete" role="status">
        <img src={aliceParada} alt="" aria-hidden="true" />
        <span>{passo.texto}</span>
      </div>
    );
  }

  // o balão fica do lado da tela com mais espaço livre (sem parte acesa: no meio)
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const aceso = achou && !desistiu ? alvo : null;
  const lado = !aceso ? 'meio' : aceso.top > vh - aceso.bottom ? 'cima' : 'baixo';
  const destaque: CSSProperties = aceso
    ? { top: aceso.top - FOLGA, left: aceso.left - FOLGA, width: aceso.width + 2 * FOLGA, height: aceso.height + 2 * FOLGA }
    : { top: '50%', left: '50%', width: 0, height: 0 };
  // parte "tocar": tudo fica bloqueado menos o buraco em volta do botão aceso
  const buraco = tocar && aceso
    ? { top: aceso.top - FOLGA, left: aceso.left - FOLGA, right: aceso.right + FOLGA, bottom: aceso.bottom + FOLGA }
    : null;
  const tocarDeVerdade = tocar && !!buraco;

  return (
    <div
      className={`tt-raiz${tocarDeVerdade ? ' tt-raiz--tocar' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tt-titulo"
      aria-describedby="tt-texto"
    >
      <div className={`tt-destaque${aceso ? ' tt-destaque--aceso' : ''}${tocarDeVerdade ? ' tt-destaque--tocar' : ''}`} style={destaque} aria-hidden="true" />
      {buraco && (
        <>
          <div className="tt-bloqueio" style={{ top: 0, left: 0, right: 0, height: Math.max(0, buraco.top) }} />
          <div className="tt-bloqueio" style={{ top: buraco.bottom, left: 0, right: 0, bottom: 0 }} />
          <div className="tt-bloqueio" style={{ top: buraco.top, left: 0, width: Math.max(0, buraco.left), height: buraco.bottom - buraco.top }} />
          <div className="tt-bloqueio" style={{ top: buraco.top, left: buraco.right, right: 0, height: buraco.bottom - buraco.top }} />
        </>
      )}
      <div className={`tt-balao tt-balao--${lado}`}>
        <div className="tt-alice" aria-hidden="true">
          <img src={falando ? aliceFalando : aliceParada} alt="" draggable={false} />
        </div>
        <div className="tt-caixa" onClick={() => setN(passo.texto.length)}>
          <div className="tt-topo">
            <span className="tt-nome">Alice</span>
            {!ultimo && podePular && (
              <button className="tt-pular" type="button" onClick={onPular}>
                Pular tutorial
              </button>
            )}
          </div>
          <h2 id="tt-titulo" className="tt-titulo">{passo.titulo}</h2>
          <p id="tt-texto" className="tt-texto">
            <span className="tt-sr">{passo.texto}</span>
            <span aria-hidden="true">
              {passo.texto.slice(0, n)}
              <span className="tt-resto">{passo.texto.slice(n)}</span>
            </span>
          </p>
          <div className="tt-rodape">
            <span className="tt-progresso">
              <span className="tt-barra" aria-hidden="true"><i style={{ width: `${((indice + 1) / total) * 100}%` }} /></span>
              <small>{indice + 1} de {total}</small>
            </span>
            <span className="tt-botoes">
              {tocarDeVerdade ? (
                <span className="tt-dica">
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M10 2a2 2 0 0 1 2 2v6.3l4.6 1a2 2 0 0 1 1.5 2.3l-1.2 6.2A3 3 0 0 1 14 22h-3.6a3 3 0 0 1-2.5-1.3l-3.6-5.3a1.6 1.6 0 0 1 2.4-2.1L8 14.5V4a2 2 0 0 1 2-2Z" /></svg>
                  Toque no botão aceso
                </span>
              ) : (
                <>
                  {podeVoltar && !ultimo && !passo.livre && (
                    <button className="tt-voltar" type="button" onClick={(e) => { e.stopPropagation(); onVoltar(); }}>
                      Voltar
                    </button>
                  )}
                  <button
                    ref={proximoRef}
                    className="tt-proximo"
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (passo.livre) setRecolhido(true);
                      else onProximo();
                    }}
                  >
                    {passo.livre ? 'Entendi' : ultimo ? 'Começar a usar' : indice === 0 ? 'Vamos lá!' : 'Próximo'}
                  </button>
                </>
              )}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
