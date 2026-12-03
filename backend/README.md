# Backend do Kupech

API em **Node.js + Express + TypeScript**, com **Prisma** falando com o **PostgreSQL**.
É aqui que ficam o **cálculo do custo total de importação**, as validações e os dados.

## Arquivos

| Arquivo | Para que serve |
|---|---|
| `src/landed.ts` | ★ O coração do sistema: lista de campos (`CAMPOS`), validação (`validar`), cálculo (`calcular`) e `PREMISSAS` |
| `src/landed.test.ts` | Testes do cálculo (inclui uma conta feita à mão). Rode com `npm test` |
| `src/index.ts` | Rotas da API, login e segurança |
| `src/novo-usuario.ts` | Comando que cria um usuário: `npm run usuario -- "Nome" email senha` |
| `prisma/schema.prisma` | Tabelas do banco |
| `.env.example` | Modelo das variáveis de ambiente (copie para `.env`) |

## Variáveis (`.env`)

| Variável | O que é |
|---|---|
| `DATABASE_URL` | endereço do PostgreSQL |
| `JWT_SECRET` | segredo que assina o login (use um texto longo e aleatório) |
| `USUARIO_NOME`, `USUARIO_EMAIL`, `USUARIO_SENHA` | primeiro usuário, criado sozinho se o banco não tiver nenhum |
| `FRONTEND_URL` | (opcional) endereço do site, para liberar o CORS em produção |

## Comandos

```bash
npm run dev      # sobe a API recarregando ao salvar (porta 3001)
npm start        # sobe sem recarregar
npm test         # testes do cálculo
npm run usuario -- "Nome" email senha   # cria usuário
npx prisma migrate dev --name algo      # cria/aplica mudanças no banco
npx prisma studio                       # abre uma tela para ver os dados do banco
```

## Banco de dados

| Tabela | Guarda |
|---|---|
| `Usuario` | nome, e-mail, senha (sempre com hash, nunca em texto) |
| `Acesso` | registro de cada login (data e usuário) |
| `Simulacao` | nome, data, `dados` (tudo que foi informado) e `resultado` (o cálculo). Os dois são JSON |
| `Categoria` | categorias de produto criadas pelos usuários |
| `AliquotaNcm` | II, IPI, PIS, COFINS e anuência de cada NCM |
| `AliquotaUf` | ICMS de cada UF |
| `Taxa` | taxas com nome (`nome`, `campo` onde se aplica, `valor`) |
| `Cambio` | cotação (R$) de cada moeda |

`dados` e `resultado` são JSON de propósito: **adicionar um campo novo não exige mudar o banco**, e simulações antigas continuam intactas.

## API

Tudo começa com `/api`. Exceto o login, toda rota exige o cabeçalho `Authorization: Bearer <token>`.

| Método e rota | O que faz |
|---|---|
| `POST /login` | `{email, senha}` → `{token, usuario}` |
| `GET /metodologia` | devolve `CAMPOS` e `PREMISSAS` (o frontend desenha o formulário com isso) |
| `POST /calcular` | `{dados, etapa?}`. Com `etapa`: só valida aquela etapa. Sem `etapa`: valida tudo e devolve o `resultado` |
| `GET /simulacoes` | lista as simulações salvas |
| `POST /simulacoes` | `{nome, dados}` → valida, calcula e grava |
| `DELETE /simulacoes/:id` | exclui (só o dono) |
| `GET /parametros` | devolve `{ncms, ufs, taxas, cambios}` |
| `PUT /parametros/ncm` · `uf` · `cambio` | cria ou atualiza (a chave é o NCM, a UF ou a moeda) |
| `PUT /parametros/taxa` | com `id` atualiza; sem `id` cria |
| `DELETE /parametros/ncm/:ncm` · `uf/:uf` · `cambio/:moeda` · `taxa/:id` | exclui |
| `GET /categorias`, `POST /categorias` | lista e cria (nome repetido não duplica) |

Erros de validação voltam como `{erro: "mensagem"}` com status 400; login vencido volta 401 e o frontend leva para a tela de login.

## Como funciona o `landed.ts`

### `CAMPOS`: a lista que manda em tudo

Cada campo é um objeto:

```ts
{ k: 'frete', grupo: 'fixos', label: 'Frete internacional', etapa: 2, tipo: 'num', dica: 'Na moeda da operação.' }
```

| Propriedade | Significado |
|---|---|
| `k` | nome do campo (chave dentro de `dados`) |
| `grupo` | bloco da tela: `entrada`, `fixos` ou `cond` |
| `label` | texto mostrado (curto, para os campos alinharem) |
| `etapa` | 1, 2 ou 3 |
| `tipo` | `texto`, `num`, `sel` (lista, use `op`), `tabela`, `categoria` ou `moeda` |
| `op` | opções do `sel` |
| `obrig: false` | campo opcional (o padrão é obrigatório) |
| `pos: true` | número precisa ser maior que zero |
| `quando` | só aparece (e só é exigido) quando outro campo tem certo valor, ex.: `{ k: 'modal', valor: 'Marítimo' }` |
| `taxa: true` | o campo aceita taxas cadastradas (botões na simulação e opção em Parâmetros e Valores) |
| `dica` | texto de ajuda abaixo do campo |

### `validar(dados, etapa?)`
Devolve a lista de mensagens de erro (vazia = tudo certo). Respeita `quando` e `obrig`.

### `calcular(dados)`
Segue a metodologia, na ordem:

1. **Etapa 1:** valor FOB em reais (`valorFob × cambio`); LPCO só entra se `exigeLpco = 'Sim'`.
2. **Etapa 2:** frete e seguro em reais. Se o Incoterm já inclui um deles (`FRETE_INCLUSO`, `SEGURO_INCLUSO`), ele **não soma** de novo. AFRMM = % sobre o frete, só no marítimo.
3. **Valor aduaneiro** = FOB + frete + seguro (o que não estiver incluso no Incoterm).
4. **Etapa 3:** II sobre o valor aduaneiro; IPI sobre (valor aduaneiro + II); PIS e COFINS sobre o valor aduaneiro.
5. **ICMS "por dentro":** base = (valor aduaneiro + II + IPI + PIS + COFINS + Siscomex + AFRMM + LPCO) ÷ (1 − alíquota); ICMS = base × alíquota.
6. Despesas locais: THC, armazenagem (valor fixo ou tabela progressiva), despachante (valor fixo ou % do CIF) e frete interno.
7. **Total** = soma de todas as linhas; **custo unitário** = total ÷ quantidade.

O resultado vem em `grupos` (um por bloco da metodologia, com `linhas`), o que a tela usa para desenhar os cartões e as barras.

## Receitas

**Adicionar um campo que entra na conta**
1. Coloque um item em `CAMPOS` (escolha `etapa` e `grupo`).
2. Use `n(d.seuCampo)` dentro de `calcular` e inclua o valor em uma `linha` do grupo certo.
3. Acrescente um teste em `landed.test.ts` com a conta feita à mão.
4. Pronto: a tela mostra o campo sozinha (veja o `frontend/README.md` se for um tipo novo).

**Mudar uma regra de cálculo:** altere `calcular`, atualize `PREMISSAS` se a regra for uma suposição, e ajuste os testes.

**Nova rota:** copie uma rota parecida em `index.ts`. Use `auth` para exigir login e `throw bad('mensagem')` para devolver erro 400.

## Segurança em resumo

Senhas com `bcrypt`; login com JWT de 8 horas; todas as rotas (menos `/login`) exigem login; CORS liberado só para `FRONTEND_URL` quando definido; `.env` fora do Git.
