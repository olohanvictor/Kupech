# Kupech

Sistema web que calcula o **custo total de importação** (em inglês, *Landed Cost*) de uma compra internacional **antes** de fechar o pedido.
O usuário preenche os dados da operação em 3 etapas, o sistema soma impostos, fretes e taxas, mostra o custo total e o custo por unidade, e permite guardar e comparar simulações.

> Este documento é o ponto de partida. Cada pasta tem o seu próprio README com os detalhes:
> [`backend/README.md`](backend/README.md) e [`frontend/README.md`](frontend/README.md).

---

## Como rodar

**Precisa ter:** Node.js 20 ou mais novo e um PostgreSQL rodando.

```bash
# 1. na raiz do projeto: instala a raiz, o backend e o frontend de uma vez
npm install

# 2. configurar o backend
cd backend
cp .env.example .env                  # abra o .env e preencha (banco, segredo, primeiro usuário)
npx prisma migrate dev --name init    # cria as tabelas no banco
cd ..

# 3. subir tudo (API na porta 3001 e tela na porta 5173)
npm run dev
```

Abra **http://localhost:5173** e entre com o e-mail e a senha que você colocou em `USUARIO_EMAIL` e `USUARIO_SENHA` no `.env`
(o primeiro usuário é criado sozinho na primeira vez que a API sobe).

Outros usuários: `cd backend && npm run usuario -- "Nome" email@empresa.com senha-com-8-ou-mais`.

Testes do cálculo: `cd backend && npm test`.

---

## Como o sistema é organizado

```
kupech/
├── package.json        scripts da raiz (npm run dev sobe tudo)
├── backend/            API (Node + Express + Prisma + PostgreSQL)
│   ├── prisma/schema.prisma    tabelas do banco
│   └── src/
│       ├── landed.ts           ★ campos das 3 etapas, validação e CÁLCULO
│       ├── landed.test.ts      testes do cálculo
│       ├── index.ts            rotas da API (login, simulações, parâmetros...)
│       └── novo-usuario.ts     comando para criar usuários
└── frontend/           telas (React + TypeScript + Vite)
    └── src/
        ├── App.tsx             menu lateral, tema claro/escuro, qual tela mostrar
        ├── api.ts              fala com o backend + tipos
        ├── autoPreencher.ts    ★ preenchimento automático (Parâmetros e Valores)
        ├── ui.tsx              peças reutilizáveis (cartão, botão, aviso...)
        ├── style.css           todo o visual (cores, tema, animações)
        └── pages/              uma tela por arquivo
```

**Regra de ouro: o cálculo mora só no backend (`landed.ts`).** O frontend nunca calcula nada, ele só mostra o que a API devolve. Assim existe uma única fonte de verdade para as regras.

### O caminho de uma simulação

1. A tela **Nova Simulação** pede ao backend a lista de campos (`GET /api/metodologia`) e desenha o formulário a partir dela.
2. A cada etapa, o frontend manda os dados para `POST /api/calcular`; o backend valida só aquela etapa.
3. Na etapa 3 o backend valida tudo, **calcula** e devolve o resultado.
4. Se o usuário clicar em **Salvar Simulação**, os dados e o resultado são gravados (`POST /api/simulacoes`). Nada é gravado sem esse clique.
5. A simulação salva guarda o resultado e **todos os valores usados** (alíquotas, câmbio...). Mesmo que os parâmetros mudem depois, o histórico não muda.

### A metodologia Kupech (3 etapas)

Cada etapa tem até 3 blocos, que aparecem nas telas com os mesmos nomes:

| Etapa | Dados de entrada | Custos fixos / obrigatórios | Taxas e custos condicionais |
|---|---|---|---|
| 1. Produto e origem | categoria, produto, fornecedor, NCM, país, valor FOB, moeda, quantidade, Incoterm, câmbio, prazo | N/A | anuência (LPCO) |
| 2. Frete e logística | modalidade (marítimo/aéreo) | frete e seguro internacionais | AFRMM (só marítimo) |
| 3. Nacionalização | UF de destino | II, IPI, PIS, COFINS, ICMS, taxa Siscomex | THC, armazenagem, despachante, frete interno |

---

## Parâmetros e Valores (para não digitar tudo de novo)

Em **Parâmetros e Valores** o usuário cadastra: alíquotas por NCM, ICMS por UF, taxas com nome (THC Santos, Siscomex...) e câmbio por moeda.
Depois, na simulação:

- digitou um **NCM** cadastrado → II, IPI, PIS, COFINS e anuência entram sozinhos;
- escolheu a **UF** → o ICMS entra sozinho;
- escolheu a **moeda** → a cotação entra sozinha (a lista de moedas vem do cadastro);
- campos de taxa mostram as taxas cadastradas como **botões**; se houver só uma, ela já é aplicada;
- na etapa 3, o botão **Guardar alíquotas e ICMS** cadastra o que foi digitado, para a próxima vez.

Tudo continua editável na simulação. Os campos preenchidos sozinhos piscam e um aviso diz de onde vieram.

---

## Receitas: como mudar e adicionar coisas

| Quero... | Onde mexer |
|---|---|
| **Adicionar um campo** na simulação | `backend/src/landed.ts`: um item novo em `CAMPOS`. A tela e a validação já passam a usá-lo. Se ele entra na conta, use-o em `calcular`. Veja o `backend/README.md` |
| **Mudar uma regra do cálculo** | `calcular` em `backend/src/landed.ts` + um teste em `landed.test.ts` |
| **Deixar uma taxa cadastrável** (com botões na simulação) | no campo, coloque `taxa: true`. Ele aparece sozinho em "Usada em" |
| **Nova regra de preenchimento automático** | um item em `REGRAS` no `frontend/src/autoPreencher.ts` |
| **Nova tela** | arquivo em `frontend/src/pages/` + uma linha em `MENU` e outra dentro do `<main>` do `App.tsx` |
| **Nova rota da API** | `backend/src/index.ts` (e use `api(...)` no frontend) |
| **Nova tabela no banco** | `backend/prisma/schema.prisma` e `npx prisma migrate dev --name nome` |
| **Mudar cores, tamanhos, animações** | `frontend/src/style.css` (variáveis no topo) |

---

## Boas práticas deste projeto

- **Nomes e textos em português.** Siglas técnicas (NCM, Incoterm, FOB, AFRMM...) ficam como são.
- **Pouco código:** antes de criar algo novo, veja se um componente ou função existente resolve.
- **Comentários explicam o porquê**, não o que o código já mostra.
- **Segredos só no `.env`** (ele está no `.gitignore`; o `.env.example` é o modelo sem senhas).

## Premissas de cálculo a validar

Estas regras não estão definidas na metodologia e foram assumidas (aparecem também na tela de resultado):
base de PIS/COFINS = valor aduaneiro; composição da base do ICMS "por dentro"; quais Incoterms já incluem frete e seguro; seguro em % incide sobre o FOB; cobrança da tabela progressiva de armazenagem.
Para mudar qualquer uma, ajuste `calcular` e a lista `PREMISSAS` em `backend/src/landed.ts`.

## Publicar (resumo)

Backend: defina as variáveis do `.env` no servidor, rode `npx prisma migrate deploy` e `npm start`, e coloque em `FRONTEND_URL` o endereço do site.
Frontend: `cd frontend && npm run build` gera a pasta `dist/`; defina `VITE_API_URL` com o endereço da API antes de gerar.
