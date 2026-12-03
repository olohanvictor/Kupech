// Nova Simulação: assistente em 3 etapas (metodologia Kupech) + tela de resultado + salvar.
// Os campos de cada etapa vêm do backend (GET /api/metodologia), então novos campos não exigem mudar esta tela.
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Save } from 'lucide-react';
import { api, Campo as C, Categoria, Dados, Metodologia, Parametros, Resultado } from '../api';
import { aplicarMudanca, aplicarTaxasUnicas } from '../autoPreencher';
import { Btn, Campo, Card, Erros, useAviso } from '../ui';
import CampoDaEtapa from './CampoDaEtapa';
import { ResultadoView } from './Resultado';

const ETAPAS = [
  { titulo: 'Produto e origem', fase: 'Pré-embarque' },
  { titulo: 'Frete e logística internacional', fase: 'Trânsito' },
  { titulo: 'Nacionalização e despacho aduaneiro', fase: 'Chegada e destino' },
];
const PASSOS = ['Produto e origem', 'Frete e logística', 'Nacionalização', 'Resultado'];
const BLOCOS: ['entrada' | 'fixos' | 'cond', string][] = [['entrada', 'Dados de entrada'], ['fixos', 'Custos fixos / obrigatórios'], ['cond', 'Taxas e custos condicionais']];

export default function Nova({ met, base, onNova, go }: { met: Metodologia; base?: Dados; onNova: (d?: Dados) => void; go: (p: string) => void }) {
  const [d, setD] = useState<Dados>(() => base ?? Object.fromEntries(met.campos.map((c) => [c.k, c.tipo === 'tabela' ? '[]' : ''])));
  const [etapa, setEtapa] = useState(1);
  const [erros, setErros] = useState<string[]>([]);
  const [r, setR] = useState<Resultado | null>(null);
  const [nome, setNome] = useState('');
  const [salvo, setSalvo] = useState(false);
  const [params, setParams] = useState<Parametros | null>(null);
  const [cats, setCats] = useState<Categoria[]>([]);
  const [auto, setAuto] = useState<{ notas: string[]; chaves: string[] }>({ notas: [], chaves: [] }); // o que foi preenchido sozinho
  const [aviso, avisar] = useAviso();

  const preenchido = (notas: string[], chaves: string[]) => {
    if (!notas.length) return;
    setAuto({ notas, chaves });
    setTimeout(() => setAuto((a) => ({ ...a, chaves: [] })), 1600); // o brilho dos campos dura só um instante
  };
  const tenta = (f: () => Promise<void>) => f().catch((e) => setErros([e.message]));

  // ao abrir: carrega Parâmetros e Valores e categorias; taxas cadastradas únicas já entram nos campos vazios
  useEffect(() => {
    api<Categoria[]>('/api/categorias').then(setCats).catch(() => {});
    api<Parametros>('/api/parametros').then((p) => {
      setParams(p);
      const { depois, notas, chaves } = aplicarTaxasUnicas(d, met.campos, p);
      setD(depois); preenchido(notas.map((n) => `taxa ${n}`), chaves);
    }).catch(() => {});
  }, []);

  // toda alteração de campo passa por aqui, para o preenchimento automático funcionar
  const mudar = (patch: Dados) => {
    const { depois, notas, chaves } = aplicarMudanca(d, patch, params);
    setD(depois); preenchido(notas, chaves);
  };
  const criarCategoria = (nome: string) => tenta(async () => {
    const c = await api<Categoria>('/api/categorias', 'POST', { nome });
    setCats((l) => [...l.filter((x) => x.id !== c.id), c].sort((a, b) => a.nome.localeCompare(b.nome)));
    setD((p) => ({ ...p, categoria: c.nome }));
  });
  const trocarEtapa = (n: number) => { setEtapa(n); setErros([]); setAuto({ notas: [], chaves: [] }); };

  const avancar = () => tenta(async () => {
    setErros([]);
    const j = await api<{ erros: string[]; resultado?: Resultado }>('/api/calcular', 'POST', { dados: d, etapa: etapa < 3 ? etapa : undefined });
    if (j.erros.length) return setErros(j.erros);
    if (etapa < 3) return trocarEtapa(etapa + 1);
    setR(j.resultado!); setNome(`${d.descricao} – ${d.exportador}`); trocarEtapa(4);
  });
  const salvar = () => tenta(async () => { setErros([]); await api('/api/simulacoes', 'POST', { nome, dados: d }); setSalvo(true); });

  // guarda as alíquotas digitadas em Parâmetros e Valores: nas próximas simulações elas entram sozinhas
  const guardarAliquotas = () => tenta(async () => {
    setErros([]);
    await api('/api/parametros/ncm', 'PUT', { ncm: d.ncm, ii: d.aII, ipi: d.aIPI, pis: d.aPIS, cofins: d.aCOFINS, exigeLpco: d.exigeLpco === 'Sim' });
    await api('/api/parametros/uf', 'PUT', { uf: d.uf, icms: d.aICMS });
    setParams(await api<Parametros>('/api/parametros'));
    avisar('Alíquotas guardadas em Parâmetros e Valores.');
  });

  const bloco = ([g, titulo]: (typeof BLOCOS)[number]) => {
    const campos = met.campos.filter((c: C) => c.etapa === etapa && c.grupo === g && (!c.quando || d[c.quando.k] === c.quando.valor));
    return (
      <div key={g} className="bloco">
        <h3>{titulo}</h3>
        {campos.length ? <div className="grid">{campos.map((c) => <CampoDaEtapa key={c.k} campo={c} d={d} mudar={mudar} met={met} params={params} cats={cats} criarCategoria={criarCategoria} destaque={auto.chaves.includes(c.k)} />)}</div>
          : <small>{g === 'fixos' ? 'N/A nesta etapa.' : 'Nenhuma taxa condicional se aplica aos dados informados.'}</small>}
      </div>
    );
  };

  return (
    <>
      <h1>Nova Simulação</h1>
      <p className="sub">Preencher os dados da operação, seguindo a metodologia Kupech de importação.</p>
      <div className="passos">{PASSOS.map((t, i) => <div key={t} className={`passo ${etapa === i + 1 ? 'on' : etapa > i + 1 ? 'feito' : ''}`}><b>{etapa > i + 1 ? <Check size={14} /> : i + 1}</b>{t}</div>)}</div>

      {etapa < 4 ? (
        <Card className="enter" key={etapa}>
          <div className="row entre">
            <div className="etapa-cab"><div className="num">{etapa}</div><div><h2>{ETAPAS[etapa - 1].titulo}</h2><small>{ETAPAS[etapa - 1].fase}</small></div></div>
            {etapa === 3 && <Btn v="ghost mini" onClick={guardarAliquotas} title="Nas próximas simulações, estas alíquotas entram sozinhas"><Save size={14} /> Guardar alíquotas e ICMS</Btn>}
          </div>
          {auto.notas.length > 0 && <p className="ok" style={{ marginTop: 16, marginBottom: 0 }}><Check size={15} />Preenchido automaticamente com Parâmetros e Valores: {auto.notas.join(', ')}. Confira os valores.</p>}
          {BLOCOS.map(bloco)}
          <Erros lista={erros} />
          <div className="row entre" style={{ marginTop: 26 }}>
            {etapa > 1 ? <Btn v="ghost" onClick={() => trocarEtapa(etapa - 1)}><ArrowLeft size={16} /> Voltar</Btn> : <span />}
            <Btn onClick={avancar}>{etapa === 3 ? 'Calcular custo total' : 'Próximo'} <ArrowRight size={16} /></Btn>
          </div>
        </Card>
      ) : (
        r && (
          <>
            <ResultadoView d={d} r={r} met={met} />
            <Card>
              <h2>Salvar Simulação</h2>
              {salvo ? (
                <>
                  <p className="ok"><span className="pop"><Check size={16} /></span>Simulação salva.</p>
                  <div className="row"><Btn onClick={() => go('salvas')}>Ver Simulações Salvas</Btn><Btn v="ghost" onClick={() => onNova(d)}>Nova Simulação a partir desta</Btn></div>
                </>
              ) : (
                <>
                  <Campo label="Nome da simulação" hint="A simulação só é guardada quando você clica em Salvar Simulação."><input value={nome} onChange={(e) => setNome(e.target.value)} /></Campo>
                  <Erros lista={erros} />
                  <div className="row entre" style={{ marginTop: 18 }}><Btn v="ghost" onClick={() => trocarEtapa(3)}><ArrowLeft size={16} /> Voltar e editar</Btn><Btn v="acento" onClick={salvar}>Salvar Simulação</Btn></div>
                </>
              )}
            </Card>
          </>
        )
      )}
      {aviso}
    </>
  );
}
