# Frontend do Kupech

Telas em **React + TypeScript**, empacotadas com **Vite**. Ícones: `lucide-react`. Não há biblioteca de componentes nem de animação: tudo é CSS simples em `src/style.css`.

O frontend **não calcula nada**: ele pergunta ao backend (`/api/...`) e mostra a resposta.

## Comandos

```bash
npm run dev      # tela em http://localhost:5173 (as chamadas /api vão para o backend na porta 3001)
npm run build    # confere os tipos e gera a pasta dist/
```
Em produção, defina `VITE_API_URL` (endereço da API) antes do `build`.

## Arquivos

| Arquivo | Para que serve |
|---|---|
| `src/App.tsx` | Estrutura da tela: menu lateral, qual página mostrar, login/sair, **tema claro/escuro** |
| `src/api.ts` | `api(url, método, corpo)` (já manda o token e trata erro) e os **tipos** (`Dados`, `Resultado`, `Parametros`...) |
| `src/autoPreencher.ts` | Regras do **preenchimento automático** com Parâmetros e Valores |
| `src/ui.tsx` | Peças reutilizáveis: `Card`, `Campo`, `Btn`, `Erros`, `Dinheiro` (número que sobe), `useAviso` (aviso no canto), `brl`, `formatNcm` |
| `src/style.css` | Todo o visual: cores, tema, tamanhos, animações |
| `src/pages/` | Uma tela por arquivo (tabela abaixo) |

### As telas (e o mapa de navegação)

| Tela no menu | Arquivo | Observação |
|---|---|---|
| Login | `Login.tsx` | aparece antes de entrar |
| Início | `Home.tsx` | resumo e simulações recentes |
| Nova Simulação | `Nova.tsx` | assistente de 3 etapas + resultado + salvar |
| | `CampoDaEtapa.tsx` | desenha **um campo** (NCM, categoria, moeda, lista, tabela...) |
| | `Resultado.tsx` | tela de resultado (também usada nos detalhes) |
| Simulações Salvas | `Salvas.tsx` | lista com pesquisa e filtro por categoria + detalhes |
| Comparar cenários | `Comparar.tsx` | escolhe simulações e mostra lado a lado |
| Parâmetros e Valores | `Parametros.tsx` | cadastros; um componente `Secao` serve para todos |
| Opções | `Opcoes.tsx` | conta, tema claro/escuro e sair |

## Como a Nova Simulação funciona

1. `Nova.tsx` recebe a lista de campos (`met.campos`) do backend e filtra pela etapa e pelo bloco (`grupo`).
2. Cada campo é desenhado por `CampoDaEtapa`. **Toda mudança passa pela função `mudar`**, que chama `aplicarMudanca` (em `autoPreencher.ts`) para preencher o que estiver cadastrado.
3. **Próximo** chama `POST /api/calcular` com a etapa; se houver erros, eles aparecem em vermelho.
4. Na etapa 3 o backend devolve o resultado, que `Resultado.tsx` desenha.
5. **Salvar Simulação** chama `POST /api/simulacoes`.

Os dados da simulação ficam em um único objeto `d` (`Record<string, string>`: todos os valores são texto; o backend converte para número).

## Preenchimento automático (`autoPreencher.ts`)

`REGRAS` diz: "quando o campo **X** mudar, procure no cadastro e preencha os campos **Y**". Hoje existem regras para `ncm`, `uf` e `moeda`.
Detalhe importante: se o valor anterior tinha vindo do cadastro e o novo não existe lá, os valores antigos são **limpos**, para nunca sobrar uma alíquota de outro NCM.
`aplicarTaxasUnicas` aplica sozinha a taxa quando só existe uma cadastrada para o campo.

## Visual e animações (`style.css`)

- **Cores:** variáveis no topo (`--azul`, `--amarelo`, `--card`, `--texto`...), uma lista para o tema claro e outra para o escuro. O `App.tsx` troca o atributo `data-tema` do `<html>`. Para mudar a cor da marca, troque `--azul` e `--amarelo`.
- **Tamanhos:** fonte base 14px no `body`; botões e campos têm 40px de altura.
- **Animações prontas**, para usar com classes:

| Classe | Efeito |
|---|---|
| `.enter` | entra subindo e aparecendo |
| `.stagger` | os filhos diretos entram um depois do outro |
| `.pop` | aparece "estourando" (usado no "salvo") |
| `.campo.auto` | brilho no campo preenchido automaticamente |
| `.toast` | aviso flutuante (use `useAviso`) |
| `.err` | erro que treme |
| `.tbl tbody tr` | linhas de tabela entram em sequência |

Quer uma animação nova? Crie um `@keyframes` no fim do `style.css` e aplique com `animation:`. A regra `prefers-reduced-motion` desliga tudo para quem prefere sem movimento.

## Receitas

**Nova tela**
1. Crie `src/pages/MinhaTela.tsx` com `export default function MinhaTela() {...}`.
2. No `App.tsx`: acrescente uma linha em `MENU` (`id`, `nome`, ícone) e `{pag === 'minhaTela' && <MinhaTela />}` dentro do `<main>`.
3. Para falar com o backend: `api<Tipo>('/api/rota')`. Tipos novos ficam em `api.ts`.

**Campo novo no formulário:** normalmente nada a fazer no frontend, só o item em `CAMPOS` no backend. Se for um **tipo novo** (diferente de texto, número, lista...), trate-o em `CampoDaEtapa.tsx`, na função `controle`.

**Novo cadastro em Parâmetros e Valores:** crie a tabela e as rotas no backend e acrescente um `<Secao ... />` em `Parametros.tsx` (copie um existente: ele define colunas, campos do formulário e as rotas).

**Novo aviso ao usuário:** `const [aviso, avisar] = useAviso();` renderize `{aviso}` na tela e chame `avisar('texto')`.

## Convenções

- Textos da interface sempre em português.
- Reaproveite `ui.tsx` e as classes do `style.css` antes de criar estilos novos.
- Erros de rede: capture com `.catch` e mostre com `<Erros lista={...} />`.
