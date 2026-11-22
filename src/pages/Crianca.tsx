import { Navigate, useNavigate } from 'react-router-dom';
import Icone from '../components/Icone';
import PerfilMini from '../components/PerfilMini';
import { useFilhoAtivo } from '../lib/useFilhoAtivo';
import { usePagina } from '../lib/usePagina';

const ITENS = [
  { rota: '/painel', icone: 'mdi:view-dashboard', rotulo: 'Painel de acompanhamento', texto: 'Gráficos das refeições, minijogos e metas' },
  { rota: '/lista-refeicoes', icone: 'mdi:silverware-fork-knife', rotulo: 'Registrar refeições', texto: 'Anote o que comeu em cada refeição' },
  { rota: '/metas', icone: 'mdi:trophy', rotulo: 'Metas', texto: 'Crie metas e acompanhe o progresso' },
  { rota: '/configuracoes', icone: 'mdi:cog', rotulo: 'Configurações', texto: 'Nome, foto, cor do cartão e mais' }
];

export default function Crianca() {
  usePagina('Painel', 'home-page', '#6fa981');
  const navigate = useNavigate();
  const [filho] = useFilhoAtivo();

  if (!filho) return <Navigate to="/home" replace />;

  return (
    <>
      <button className="drag-topbar" type="button" aria-label="Voltar para a home" onClick={() => navigate('/home')}>
        <svg width="22" height="14" viewBox="0 0 22 14" fill="none">
          <path d="M2 2L11 12L20 2" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <div className="child-body crianca-pagina">
        <PerfilMini filho={filho} mostrarIdade mostrarNivel />

        <div className="menu-list">
          {ITENS.map((item) => (
            <button key={item.rota} className="menu-btn" type="button" data-tutorial={item.rota.slice(1)} onClick={() => navigate(item.rota)}>
              <span className="menu-icon"><Icone nome={item.icone} cor="6fa981" /></span>
              <span className="label">
                {item.rotulo}
                <span className="menu-texto">{item.texto}</span>
              </span>
              <span className="chevron" aria-hidden="true">&#8250;</span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
