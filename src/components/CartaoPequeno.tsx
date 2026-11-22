import type { CSSProperties } from 'react';
import { corDaBorda } from '../lib/cores';
import { textoIdade } from '../lib/idade';
import { calcularNivel } from '../lib/nivel';
import type { Filho } from '../types';

interface Props {
  filho: Filho;
  cor: string;
  primeiro: boolean; // o primeiro cartão recebe as marcações do tutorial
  aoBrincar: () => void; // abre a área da criança (histórias e minijogos)
  aoEntrar: () => void; // abre o acompanhamento (área dos pais)
}

// Cartão de cada pequeno na home: foto, nome, idade, nível com a barrinha de XP e os dois botões
export default function CartaoPequeno({ filho, cor, primeiro, aoBrincar, aoEntrar }: Props) {
  const nivel = calcularNivel(filho.xp);
  return (
    <div
      className="kid-card"
      data-tutorial={primeiro ? 'cartao' : undefined}
      style={{ background: cor, '--kid-borda': corDaBorda(cor) } as CSSProperties}
    >
      <div className="kid-top">
        <div className="kid-avatar" style={filho.avatar ? { backgroundImage: `url('/sprite/avatar${filho.avatar}.jpg')` } : undefined} />
        <div className="kid-info">
          <span className="kid-name">{filho.nome}</span>
          <span className="kid-chips">
            <span className="kid-chip">{textoIdade(filho)}</span>
            <span className="kid-chip">Nível {nivel.nivel}</span>
          </span>
        </div>
      </div>

      <div className="kid-xp" role="img" aria-label={`Nível ${nivel.nivel}: ${nivel.xpNoNivel} de ${nivel.xpPorNivel} XP`}>
        <span className="kid-xp-barra"><span style={{ width: `${Math.max(nivel.porcento, 3)}%` }} /></span>
        <span className="kid-xp-texto">{nivel.xpNoNivel}/{nivel.xpPorNivel} XP</span>
      </div>

      <div className="kid-acoes">
        <button className="kid-enter-btn" type="button" data-tutorial={primeiro ? 'acessar-perfil' : undefined} onClick={aoEntrar}>
          Acessar perfil
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M4 12h15M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button className="kid-play-btn" type="button" aria-label={`Brincar: abrir a área da criança de ${filho.nome}`} data-tutorial={primeiro ? 'area-crianca' : undefined} onClick={aoBrincar}>
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.8v14.4a1 1 0 0 0 1.5.86l11.6-7.2a1 1 0 0 0 0-1.72L8.5 3.94A1 1 0 0 0 7 4.8z" fill="currentColor" /></svg>
          Brincar
        </button>
      </div>
    </div>
  );
}
