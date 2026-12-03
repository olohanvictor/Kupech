// Preenchimento automático com o que foi cadastrado em "Parâmetros e Valores".
// Para criar uma nova regra, basta acrescentar um item em REGRAS.
import { Campo, Dados, Parametros } from './api';

type Achado = Record<string, string | number | boolean> | undefined;

// "de": campo que dispara a regra. "busca": devolve os campos da simulação que o cadastro preenche.
const REGRAS: { de: string; nota: string; busca: (p: Parametros, valor: string) => Achado }[] = [
  { de: 'ncm', nota: 'II, IPI, PIS, COFINS e anuência do NCM', busca: (p, v) => { const r = p.ncms.find((x) => x.ncm === v.replace(/\D/g, '')); return r && { aII: r.ii, aIPI: r.ipi, aPIS: r.pis, aCOFINS: r.cofins, exigeLpco: r.exigeLpco ? 'Sim' : 'Não' }; } },
  { de: 'uf', nota: 'ICMS da UF', busca: (p, v) => { const r = p.ufs.find((x) => x.uf === v); return r && { aICMS: r.icms }; } },
  { de: 'moeda', nota: 'cotação da moeda', busca: (p, v) => { const r = p.cambios.find((x) => x.moeda === v); return r && { cambio: r.valor }; } },
];

// Aplica a mudança (patch) nos dados e preenche o que estiver cadastrado.
// Se o valor anterior tinha vindo do cadastro e o novo não existe lá, limpa os valores antigos (evita alíquota "sobrando").
// Devolve também o que foi preenchido (notas e chaves) para a tela avisar o usuário.
export function aplicarMudanca(antes: Dados, patch: Dados, p: Parametros | null) {
  const depois: Dados = { ...antes, ...patch };
  const notas: string[] = [], chaves: string[] = [];
  if (!p) return { depois, notas, chaves };
  for (const r of REGRAS) {
    if (!(r.de in patch)) continue;
    const velho = r.busca(p, antes[r.de] ?? ''), novo = r.busca(p, patch[r.de]);
    for (const k in velho) if (antes[k] === String(velho[k])) depois[k] = '';
    for (const k in novo) { depois[k] = String(novo[k]); chaves.push(k); }
    if (novo) notas.push(r.nota);
  }
  return { depois, notas, chaves };
}

// Taxas com nome: se só existe UMA cadastrada para um campo vazio, já usa o valor dela.
export function aplicarTaxasUnicas(antes: Dados, campos: Campo[], p: Parametros) {
  const depois: Dados = { ...antes };
  const notas: string[] = [], chaves: string[] = [];
  for (const c of campos.filter((x) => x.taxa)) {
    const taxas = p.taxas.filter((t) => t.campo === c.k);
    if (taxas.length === 1 && !antes[c.k]) { depois[c.k] = String(taxas[0].valor); chaves.push(c.k); notas.push(taxas[0].nome); }
  }
  return { depois, notas, chaves };
}
