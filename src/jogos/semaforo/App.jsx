import { useState, useEffect } from 'react';
import './App.css';
import { AvisaFim, voltarParaHistorias } from '../avisarPai.jsx';
import Historia from '../historia/Historia.jsx';
import { FeedbackPersonagem } from '../historia/Feedback.jsx';
import { FEEDBACK_ALIMENTO } from './feedbacks.js';
import verde from './assets/semaforo-verde.png';
import amarelo from './assets/semaforo-amarelo.png';
import vermelho from './assets/semaforo-vermelho.png';
import apagado from './assets/semaforo-apagado.png';
import bala from '../cesta/assets/bombom.png';
import refri from '../cesta/assets/refri.png';
import linguica from '../prato/assets/linguica.png';
import queijo from '../cesta/assets/queijo.png';
import banana from '../cesta/assets/banana.png';
import pao from '../cesta/assets/pao.png';
import laranja from '../cesta/assets/laranja.png';
import cenoura from '../cesta/assets/cenoura.png';
import maca from '../cesta/assets/maca.png';
import carro from './assets/carro.png';
import cenario from './assets/cenario.jpg';

const IMG = { verde, amarelo, vermelho, apagado, carro };

const CARRO = IMG.carro;
const LUZES = { verde: IMG.verde, amarelo: IMG.amarelo, vermelho: IMG.vermelho, apagado: IMG.apagado };

// 3 alimentos para cada cor. id = nome da imagem (usado na aba "Desempenho" dos pais).
const ALIMENTOS = [
  { id: 'bombom', nome: 'Doce', cor: 'vermelho', imagem: bala },
  { id: 'refri', nome: 'Refrigerante', cor: 'vermelho', imagem: refri },
  { id: 'linguica', nome: 'Linguiça', cor: 'vermelho', imagem: linguica },
  { id: 'queijo', nome: 'Queijo', cor: 'amarelo', imagem: queijo },
  { id: 'banana', nome: 'Banana', cor: 'amarelo', imagem: banana },
  { id: 'pao', nome: 'Pão', cor: 'amarelo', imagem: pao },
  { id: 'laranja', nome: 'Laranja', cor: 'verde', imagem: laranja },
  { id: 'cenoura', nome: 'Cenoura', cor: 'verde', imagem: cenoura },
  { id: 'maca', nome: 'Maçã', cor: 'verde', imagem: maca },
];

const DICAS = {
  verde: 'Verde: faz muito bem ao corpo! Pode comer sempre.',
  amarelo: 'Amarelo: pode comer, mas sem exagerar.',
  vermelho: 'Vermelho: não é para comer no dia a dia.',
};
const ZONAS = ['verde', 'amarelo', 'vermelho'];
const RODADAS = ALIMENTOS.length;

// recorte do semáforo dentro da imagem quadrada
const LUZ_H = 300, LUZ_W = 150;
const IMG_TAM = (LUZ_H * 1920) / 1750;
const IMG_LEFT = LUZ_W / 2 - 0.5297 * IMG_TAM;
const IMG_TOP = -(120 / 1920) * IMG_TAM;

const sortear = () => [...ALIMENTOS].sort(() => Math.random() - 0.5);

function Tela({ titulo, onVoltar, tema, children }) {
  return (
    <div className={`tela${tema ? ` ${tema}` : ''}`} style={tema ? undefined : { backgroundImage: `url(${cenario})` }}>
      <div className="header">
        <button className="voltar" onClick={onVoltar} aria-label="Voltar" style={{ visibility: onVoltar ? 'visible' : 'hidden' }}><Seta /></button>
        <div className="titulo">{titulo}</div>
        <div className="voltar" />
      </div>
      {children}
      <img className="carro" src={CARRO} alt="" />
    </div>
  );
}

function Semaforo({ acesa, onEscolher, desativado }) {
  return (
    <div className="semaforo">
      <div className="luz">
        <img src={LUZES[acesa || 'apagado']} alt="" style={{ width: IMG_TAM, height: IMG_TAM, left: IMG_LEFT, top: IMG_TOP }} />
        <div className="zonas">
          {ZONAS.map((cor) => (
            <button key={cor} disabled={desativado} onClick={() => onEscolher(cor)} aria-label={`Semáforo ${cor}`} />
          ))}
        </div>
      </div>
      <div className="poste" />
    </div>
  );
}

function Inicio({ onJogar }) {
  return (
    <Tela titulo="Semáforo Saudável" onVoltar={voltarParaHistorias}>
      <div className="centro">
        <img src={LUZES.apagado} className="inicioImg" alt="" />
        <p className="txt">Veja o alimento e escolha a cor do semáforo!</p>
        <div className="legenda">
          <b style={{ color: '#3fb618' }}>● Verde: faz muito bem</b>
          <b style={{ color: '#d99a00' }}>● Amarelo: sem exagerar</b>
          <b style={{ color: '#e5484d' }}>● Vermelho: não no dia a dia</b>
        </div>
        <button className="botao" onClick={onJogar}>Jogar</button>
      </div>
    </Tela>
  );
}

const COR_NOME = { verde: '#3fa03d', amarelo: '#d99a00', vermelho: '#e5484d' };
// cor da dica: depois de 10 s sem resposta, o cartão do alimento pisca nessa cor (a resposta certa)
const COR_DICA = { verde: '#3fae4a', amarelo: '#f4b400', vermelho: '#e5484d' };

const DESC = {
  verde: 'Faz muito bem ao corpo e pode comer sempre!',
  amarelo: 'Pode comer, mas sem exagerar.',
  vermelho: 'Não é para comer no dia a dia.',
};

function Estrela({ cheia }) {
  return (
    <svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true">
      <path
        d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.2 1.2-6.5L2.5 9.5l6.6-.9z"
        fill={cheia ? '#f7c531' : '#e3e3e3'} stroke={cheia ? '#d99a00' : '#c4c4c4'} strokeWidth="1.4" strokeLinejoin="round"
      />
    </svg>
  );
}

function Seta() {
  return (
    <svg viewBox="0 0 32 32" width="34" height="34" aria-hidden="true">
      <path d="M26 16H7M15 7l-9 9 9 9" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// casinha (ícone "home" do Material Icons, Google, licença Apache 2.0), no botão "Voltar ao Menu"
function Casa() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z" fill="currentColor" />
    </svg>
  );
}

function Recarregar() {
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
      <path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M20 3.5v5.2h-5.2" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Jogo({ onSair, narrador }) {
  const [rodadas, setRodadas] = useState(sortear);
  const [indice, setIndice] = useState(0);
  const [acertos, setAcertos] = useState(0);
  const [respostas, setRespostas] = useState([]); // o que a criança respondeu em cada alimento (aba "Desempenho")
  const [escolha, setEscolha] = useState(null);
  const [dica, setDica] = useState(false);       // demorou para responder: o cartão pisca na cor certa
  const [fim, setFim] = useState(false);

  const alimento = rodadas[indice];
  const respondido = escolha !== null;
  const acertou = respondido && escolha === alimento.cor;
  const ultima = indice + 1 >= RODADAS;
  // texto do feedback: o do alimento para a cor escolhida (se faltar, o texto genérico de antes)
  const fbAlimento = respondido
    ? FEEDBACK_ALIMENTO[alimento.id]?.[escolha] ?? { titulo: acertou ? 'Muito bem!' : 'Quase!', texto: `${alimento.nome} fica no ${alimento.cor}. ${DESC[alimento.cor]}` }
    : null;

  // 10 segundos sem escolher a cor: o cartão do alimento começa a piscar, devagar, na cor da resposta certa
  useEffect(() => {
    setDica(false);
    if (respondido || fim) return undefined;
    const id = setTimeout(() => setDica(true), 10000);
    return () => clearTimeout(id);
  }, [indice, respondido, fim]);

  const escolher = (cor) => {
    if (respondido) return;
    setEscolha(cor);
    setRespostas((l) => [...l, { id: alimento.id, nome: alimento.nome, escolha: cor, certa: alimento.cor }]);
    if (cor === alimento.cor) setAcertos((a) => a + 1);
  };

  const proximo = () => {
    if (ultima) setFim(true);
    else { setIndice((i) => i + 1); setEscolha(null); }
  };

  const reiniciar = () => { setRodadas(sortear()); setIndice(0); setAcertos(0); setRespostas([]); setEscolha(null); setFim(false); };

  if (fim) {
    const perfeito = acertos === RODADAS;
    const bom = acertos / RODADAS >= 0.6;
    const estrelas = perfeito ? 3 : bom ? 2 : 1;
    return (
      <Tela titulo="Semáforo Saudável" tema="creme">
        <div className="resCard">
          <div className="luzFim"><img src={LUZES[bom ? 'verde' : 'amarelo']} alt="" /></div>
          <div className="resDireita">
            <div className="estrelas">{[0, 1, 2].map((n) => <Estrela key={n} cheia={n < estrelas} />)}</div>
            <div className="resPill">Seu resultado</div>
            <div className="resPlacar">{acertos} de {RODADAS} acertos</div>
          </div>
        </div>
        <AvisaFim jogo="semaforo" estrelas={estrelas} resumo={`${acertos} de ${RODADAS} acertos`} narrador={narrador} detalhes={{ tipo: 'semaforo', respostas }} />
        {/* sem fala do personagem no fim (não tem dublagem): só os botões */}
        <div className="fimBotoes">
          <button className="botaoFb" onClick={reiniciar}><Recarregar />Jogar novamente</button>
          <button className="fb-botao2" onClick={onSair}><Casa />Voltar ao Menu</button>
        </div>
      </Tela>
    );
  }

  return (
    <Tela titulo="Semáforo Saudável" onVoltar={onSair}>
      <div className="progresso">
        <div className="trilho"><div className="barra" style={{ width: `${((indice + 1) / RODADAS) * 100}%` }} /></div>
        <span>{indice + 1}/{RODADAS}</span>
      </div>
      <div className="palco">
        <div className="colunaSemaforo">
          <Semaforo acesa={respondido ? escolha : null} onEscolher={escolher} desativado={respondido} />
        </div>
        <div key={indice} className={`cartao${dica && !respondido ? ' dica' : ''}`} style={{ '--dica': COR_DICA[alimento.cor] }}>
          <img src={alimento.imagem} alt={alimento.nome} />
          <span>{alimento.nome}</span>
        </div>
      </div>
      {respondido && (
        <FeedbackPersonagem
          narrador={narrador}
          positivo={acertou}
          escurecer
          titulo={fbAlimento.titulo}
          texto={fbAlimento.texto}
          botao={ultima ? 'Resultado ➜' : 'Próximo ➜'}
          onBotao={proximo}
        />
      )}
    </Tela>
  );
}

export default function App() {
  // antes do minijogo vem a história (obrigatória); quem a conta é quem dá o feedback no fim
  const [narrador, setNarrador] = useState(null);
  if (!narrador) return <Historia jogo="semaforo" fundo="#dcf3e0" titulo="Semáforo Saudável" imagem={verde} onFim={setNarrador} onSair={voltarParaHistorias} />;
  return <Jogo narrador={narrador} onSair={voltarParaHistorias} />;
}
