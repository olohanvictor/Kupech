// Parâmetros e Valores: o que for cadastrado aqui é preenchido sozinho nas próximas simulações.
// Cada bloco (NCM, UF, taxa, câmbio) usa o mesmo componente <Secao>: tabela + formulário para adicionar/editar.
import { ReactNode, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api, Metodologia, Parametros as P } from '../api';
import { Btn, Campo, Card, Erros, brl, formatNcm, useAviso } from '../ui';

const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
type Form = Record<string, string>;
interface Entrada { k: string; label: string; tipo: 'texto' | 'num' | 'ncm' | 'moeda' | 'sel'; op?: [string, string][] }
interface Ctx { recarregar: () => void; falha: (m: string[]) => void; avisar: (m: string) => void }

interface SecaoProps<T> {
  ctx: Ctx; titulo: string; dica: string; vazio: string;
  itens: T[]; chave: (x: T) => string;
  colunas: { titulo: string; valor: (x: T) => ReactNode; n?: boolean }[];
  entradas: Entrada[]; inicial: Form; travar?: string;            // travar: campo que não muda ao editar (a chave do cadastro)
  carregar: (x: T) => Form;                                       // item -> formulário (para editar)
  salvarEm: string; enviar?: (f: Form) => unknown; excluirEm: (x: T) => string;
}

function Secao<T>({ ctx, titulo, dica, vazio, itens, chave, colunas, entradas, inicial, travar, carregar, salvarEm, enviar = (f) => f, excluirEm }: SecaoProps<T>) {
  const [f, setF] = useState<Form>(inicial);
  const [editando, setEditando] = useState(false);
  const limpar = () => { setF(inicial); setEditando(false); };

  const salvar = () => api(salvarEm, 'PUT', enviar(f)).then(() => { ctx.falha([]); ctx.avisar(editando ? 'Atualizado.' : 'Salvo em Parâmetros e Valores.'); limpar(); ctx.recarregar(); }).catch((e) => ctx.falha([e.message]));
  const excluir = (x: T) => api(excluirEm(x), 'DELETE').then(() => { ctx.avisar('Excluído.'); ctx.recarregar(); }).catch((e) => ctx.falha([e.message]));

  const entrada = (e: Entrada) => {
    const set = (v: string) => setF({ ...f, [e.k]: v });
    const bloqueado = editando && travar === e.k;
    if (e.tipo === 'sel') return <select value={f[e.k]} disabled={bloqueado} onChange={(x) => set(x.target.value)}><option value="">Selecione</option>{e.op!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
    if (e.tipo === 'ncm') return <input inputMode="numeric" placeholder="0000.00.00" maxLength={10} disabled={bloqueado} value={f[e.k]} onChange={(x) => set(formatNcm(x.target.value))} />;
    if (e.tipo === 'moeda') return <input placeholder="USD" maxLength={3} disabled={bloqueado} value={f[e.k]} onChange={(x) => set(x.target.value.toUpperCase())} />;
    return <input type={e.tipo === 'num' ? 'number' : 'text'} min={e.tipo === 'num' ? 0 : undefined} step="any" value={f[e.k]} onChange={(x) => set(x.target.value)} />;
  };

  return (
    <Card>
      <h2>{titulo}</h2>
      <small style={{ display: 'block', margin: '-6px 0 12px' }}>{dica}</small>
      {itens.length ? (
        <table className="tbl">
          <thead><tr>{colunas.map((c) => <th key={c.titulo} className={c.n ? 'n' : ''}>{c.titulo}</th>)}<th /></tr></thead>
          <tbody>{itens.map((x) => (
            <tr key={chave(x)}>
              {colunas.map((c) => <td key={c.titulo} className={c.n ? 'n' : ''}>{c.valor(x)}</td>)}
              <td><div className="acoes"><Btn v="ghost mini" onClick={() => { setF(carregar(x)); setEditando(true); }} aria-label="Editar"><Pencil size={14} /></Btn><Btn v="danger mini" onClick={() => excluir(x)} aria-label="Excluir"><Trash2 size={14} /></Btn></div></td>
            </tr>
          ))}</tbody>
        </table>
      ) : <p className="vazio">{vazio}</p>}
      <div className="row fim" style={{ marginTop: 18 }}>
        {entradas.map((e) => <Campo key={e.k} label={e.label}>{entrada(e)}</Campo>)}
        <Btn onClick={salvar}>{editando ? 'Atualizar' : <><Plus size={16} /> Adicionar</>}</Btn>
        {editando && <Btn v="ghost" onClick={limpar}>Cancelar</Btn>}
      </div>
    </Card>
  );
}

export default function Parametros({ met }: { met: Metodologia }) {
  const [aba, setAba] = useState('aliquotas');
  const [p, setP] = useState<P>({ ncms: [], ufs: [], taxas: [], cambios: [] });
  const [erros, setErros] = useState<string[]>([]);
  const [aviso, avisar] = useAviso();
  const recarregar = () => api<P>('/api/parametros').then(setP).catch((e) => setErros([e.message]));
  useEffect(() => { recarregar(); }, []);
  const ctx: Ctx = { recarregar, falha: setErros, avisar };

  const camposDeTaxa = met.campos.filter((c) => c.taxa);
  const nomeDoCampo = (k: string) => camposDeTaxa.find((c) => c.k === k)?.label ?? k;
  const num = (v: number) => String(v);

  return (
    <>
      <h1>Parâmetros e Valores</h1>
      <p className="sub">Cadastre uma vez e use sempre: tudo o que estiver aqui é preenchido sozinho nas próximas simulações.</p>
      <div className="chips" style={{ marginBottom: 20 }}>
        {[['aliquotas', 'Alíquotas'], ['taxas', 'Taxas portuárias e de câmbio']].map(([id, nome]) => <button key={id} className={`chip ${aba === id ? 'on' : ''}`} onClick={() => { setAba(id); setErros([]); }}>{nome}</button>)}
      </div>
      <Erros lista={erros} />
      <div className="stagger" key={aba}>
        {aba === 'aliquotas' && (
          <>
            <Secao ctx={ctx} titulo="Alíquotas por NCM" dica="Ao digitar este NCM na simulação, II, IPI, PIS, COFINS e a anuência são preenchidos sozinhos." vazio="Nenhum NCM cadastrado."
              itens={p.ncms} chave={(x) => x.ncm} salvarEm="/api/parametros/ncm" excluirEm={(x) => `/api/parametros/ncm/${x.ncm}`} travar="ncm"
              colunas={[{ titulo: 'NCM', valor: (x) => <b>{formatNcm(x.ncm)}</b> }, { titulo: 'II %', valor: (x) => x.ii, n: true }, { titulo: 'IPI %', valor: (x) => x.ipi, n: true }, { titulo: 'PIS %', valor: (x) => x.pis, n: true }, { titulo: 'COFINS %', valor: (x) => x.cofins, n: true }, { titulo: 'Anuência (LPCO)', valor: (x) => (x.exigeLpco ? 'Sim' : 'Não') }]}
              entradas={[{ k: 'ncm', label: 'NCM', tipo: 'ncm' }, { k: 'ii', label: 'II (%)', tipo: 'num' }, { k: 'ipi', label: 'IPI (%)', tipo: 'num' }, { k: 'pis', label: 'PIS (%)', tipo: 'num' }, { k: 'cofins', label: 'COFINS (%)', tipo: 'num' }, { k: 'exigeLpco', label: 'Anuência (LPCO)', tipo: 'sel', op: [['Não', 'Não'], ['Sim', 'Sim']] }]}
              inicial={{ ncm: '', ii: '', ipi: '', pis: '', cofins: '', exigeLpco: 'Não' }}
              carregar={(x) => ({ ncm: formatNcm(x.ncm), ii: num(x.ii), ipi: num(x.ipi), pis: num(x.pis), cofins: num(x.cofins), exigeLpco: x.exigeLpco ? 'Sim' : 'Não' })}
              enviar={(f) => ({ ...f, exigeLpco: f.exigeLpco === 'Sim' })} />
            <Secao ctx={ctx} titulo="ICMS por UF" dica="Ao escolher a UF de destino na simulação, o ICMS é preenchido sozinho." vazio="Nenhuma UF cadastrada."
              itens={p.ufs} chave={(x) => x.uf} salvarEm="/api/parametros/uf" excluirEm={(x) => `/api/parametros/uf/${x.uf}`} travar="uf"
              colunas={[{ titulo: 'UF', valor: (x) => <b>{x.uf}</b> }, { titulo: 'ICMS %', valor: (x) => x.icms, n: true }]}
              entradas={[{ k: 'uf', label: 'UF', tipo: 'sel', op: UFS.map((u) => [u, u]) }, { k: 'icms', label: 'ICMS (%)', tipo: 'num' }]}
              inicial={{ uf: '', icms: '' }} carregar={(x) => ({ uf: x.uf, icms: num(x.icms) })} />
          </>
        )}
        {aba === 'taxas' && (
          <>
            <Secao ctx={ctx} titulo="Taxas portuárias e governamentais" dica="Aparecem como botões no campo escolhido da simulação. Se houver só uma para o campo, ela já é aplicada." vazio="Nenhuma taxa cadastrada."
              itens={p.taxas} chave={(x) => String(x.id)} salvarEm="/api/parametros/taxa" excluirEm={(x) => `/api/parametros/taxa/${x.id}`}
              colunas={[{ titulo: 'Nome', valor: (x) => <b>{x.nome}</b> }, { titulo: 'Usada em', valor: (x) => nomeDoCampo(x.campo) }, { titulo: 'Valor', valor: (x) => (x.campo === 'aAFRMM' ? `${x.valor}%` : brl(x.valor)), n: true }]}
              entradas={[{ k: 'nome', label: 'Nome da taxa', tipo: 'texto' }, { k: 'campo', label: 'Usada em', tipo: 'sel', op: camposDeTaxa.map((c) => [c.k, c.label]) }, { k: 'valor', label: 'Valor', tipo: 'num' }]}
              inicial={{ id: '', nome: '', campo: '', valor: '' }} carregar={(x) => ({ id: String(x.id), nome: x.nome, campo: x.campo, valor: num(x.valor) })} />
            <Secao ctx={ctx} titulo="Câmbio por moeda" dica="A moeda cadastrada aparece na lista da simulação e a cotação é preenchida sozinha." vazio="Nenhuma moeda cadastrada. Ela só aparece na simulação depois de cadastrada aqui."
              itens={p.cambios} chave={(x) => x.moeda} salvarEm="/api/parametros/cambio" excluirEm={(x) => `/api/parametros/cambio/${x.moeda}`} travar="moeda"
              colunas={[{ titulo: 'Moeda', valor: (x) => <b>{x.moeda}</b> }, { titulo: 'Cotação', valor: (x) => brl(x.valor), n: true }]}
              entradas={[{ k: 'moeda', label: 'Moeda', tipo: 'moeda' }, { k: 'valor', label: 'Cotação (R$)', tipo: 'num' }]}
              inicial={{ moeda: '', valor: '' }} carregar={(x) => ({ moeda: x.moeda, valor: num(x.valor) })} />
          </>
        )}
      </div>
      {aviso}
    </>
  );
}
