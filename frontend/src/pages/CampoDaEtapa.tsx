// Um campo do formulário da Nova Simulação. Cada tipo de campo (NCM, categoria, moeda, lista, tabela...) é tratado aqui.
import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Campo as C, Categoria, Dados, Metodologia, Parametros } from '../api';
import { Btn, Campo, brl, formatNcm } from '../ui';

// Tabela progressiva de armazenagem: lista de períodos (dias + % sobre o CIF), guardada como JSON em um texto
function TabelaProgressiva({ valor, onChange }: { valor: string; onChange: (v: string) => void }) {
  let t: { dias: string; pct: string }[] = [];
  try { t = JSON.parse(valor || '[]'); } catch { t = []; }
  const set = (n: typeof t) => onChange(JSON.stringify(n));
  const mudar = (i: number, k: 'dias' | 'pct', v: string) => set(t.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {t.map((p, i) => (
        <div className="jun" key={i}>
          <input type="number" min="1" placeholder="Dias do período" value={p.dias} onChange={(e) => mudar(i, 'dias', e.target.value)} />
          <input type="number" min="0" step="any" placeholder="% sobre o CIF" value={p.pct} onChange={(e) => mudar(i, 'pct', e.target.value)} />
          <Btn v="ghost" onClick={() => set(t.filter((_, j) => j !== i))} aria-label="Remover período"><X size={15} /></Btn>
        </div>
      ))}
      <div><Btn v="ghost mini" onClick={() => set([...t, { dias: '', pct: '' }])}><Plus size={14} /> Período</Btn></div>
    </div>
  );
}

interface Props { campo: C; d: Dados; mudar: (patch: Dados) => void; met: Metodologia; params: Parametros | null; cats: Categoria[]; criarCategoria: (nome: string) => void; destaque: boolean }

export default function CampoDaEtapa({ campo: c, d, mudar, met, params, cats, criarCategoria, destaque }: Props) {
  const [novaCat, setNovaCat] = useState<string | null>(null); // null = campo de nova categoria fechado
  const v = d[c.k];
  const set = (valor: string) => mudar({ [c.k]: valor });
  // mantém o valor atual na lista mesmo que ele não esteja mais cadastrado (ex.: simulação duplicada)
  const lista = (itens: string[]) => (v && !itens.includes(v) ? [...itens, v] : itens);
  const select = (itens: string[]) => <select value={v} onChange={(e) => set(e.target.value)}><option value="">Selecione</option>{lista(itens).map((o) => <option key={o}>{o}</option>)}</select>;

  const controle = () => {
    if (c.k === 'ncm') return <input inputMode="numeric" placeholder="0000.00.00" maxLength={10} value={v} onChange={(e) => set(formatNcm(e.target.value))} />;
    if (c.tipo === 'categoria') {
      if (novaCat === null) return <div className="jun">{select(cats.map((x) => x.nome))}<Btn v="ghost" onClick={() => setNovaCat('')} title="Nova categoria" aria-label="Nova categoria"><Plus size={16} /></Btn></div>;
      const criar = () => { criarCategoria(novaCat); setNovaCat(null); };
      return <div className="jun"><input autoFocus placeholder="Nome da nova categoria" value={novaCat} onChange={(e) => setNovaCat(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && criar()} /><Btn onClick={criar}>Criar</Btn><Btn v="ghost" onClick={() => setNovaCat(null)} aria-label="Cancelar"><X size={15} /></Btn></div>;
    }
    if (c.tipo === 'moeda') return select(params?.cambios.map((m) => m.moeda) ?? []);
    if (c.tipo === 'sel') return select(c.op!);
    if (c.tipo === 'tabela') return <TabelaProgressiva valor={v} onChange={set} />;
    return <input type={c.tipo === 'num' ? 'number' : 'text'} min={c.tipo === 'num' ? 0 : undefined} step="any" value={v} onChange={(e) => set(e.target.value)} />;
  };

  let dica = c.dica;
  if (c.k === 'frete' && met.freteIncluso.includes(d.incoterm)) dica = `${d.incoterm}: já incluso no preço, não soma ao valor aduaneiro (serve de base ao AFRMM).`;
  if (c.k === 'seguro' && met.seguroIncluso.includes(d.incoterm)) dica = `${d.incoterm}: já incluso no preço, não soma ao valor aduaneiro.`;
  if (c.tipo === 'moeda' && params && !params.cambios.length) dica = 'Cadastre moedas em Parâmetros e Valores.';

  // taxas cadastradas para este campo viram botões: um clique preenche o valor
  const taxas = c.taxa ? params?.taxas.filter((t) => t.campo === c.k) ?? [] : [];

  return (
    <div style={c.tipo === 'tabela' ? { gridColumn: '1 / -1' } : undefined}>
      <Campo label={c.label} hint={dica} className={destaque ? 'auto' : ''}>
        {controle()}
        {taxas.length > 0 && (
          <div className="chips">{taxas.map((t) => (
            <button type="button" key={t.id} className={`chip pequeno ${String(t.valor) === v ? 'on' : ''}`} onClick={() => set(String(t.valor))}>{t.nome} · {c.k === 'aAFRMM' ? `${t.valor}%` : brl(t.valor)}</button>
          ))}</div>
        )}
      </Campo>
    </div>
  );
}
