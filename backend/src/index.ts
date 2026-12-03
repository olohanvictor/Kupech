
import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { CAMPOS, FRETE_INCLUSO, PREMISSAS, SEGURO_INCLUSO, UFS, calcular, validar } from './landed';
import { GoogleGenAI } from '@google/genai';

const db = new PrismaClient();
const SECRET = process.env.JWT_SECRET;

if (!SECRET) throw new Error('Defina JWT_SECRET no arquivo .env');

const app = express();

app.use(cors({ origin: process.env.FRONTEND_URL ?? true }));
app.use(express.json());

const bad = (msg: string) => Object.assign(new Error(msg), { status: 400 });

const num = (v: unknown) => {
  const x = Number(v);
  if (v === '' || v == null || isNaN(x) || x < 0) {
    throw bad('Informe valores numéricos válidos (maiores ou iguais a zero).');
  }
  return x;
};

const auth = (req: Request, res: Response, next: NextFunction) => {
  try {
    res.locals.u = jwt.verify(
      (req.headers.authorization ?? '').replace('Bearer ', ''),
      SECRET
    ) as { id: number };

    next();
  } catch {
    res.status(401).json({ erro: 'Faça login novamente.' });
  }
};

// ---- Assistente Pech

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  : null;

const INSTRUCOES_PECH = `
Você é Pech, o assistente virtual da Kupech.

SOBRE SEU COMPORTAMENTO
- Responda sempre em português brasileiro.
- Seja amigável, paciente, claro e prestativo.
- Explique passo a passo quando o usuário precisar de orientação.
- Prefira respostas diretas e simples, sem excesso de texto.
- Pode usar expressões de gato ocasionalmente, como "Miau!", sem exagerar.
- Considere as mensagens anteriores para manter o contexto da conversa.

SOBRE A KUPECH
A Kupech é uma plataforma para simular o custo total de uma importação.
Suas funcionalidades principais são:

1. Nova Simulação:
   - Etapa 1: Produto e origem. Inclui categoria, produto, fornecedor, NCM,
     país de origem, valor FOB, moeda, quantidade, Incoterm, câmbio,
     prazo de entrega e informações sobre LPCO.
   - Etapa 2: Frete e logística internacional. Inclui modalidade de transporte,
     frete internacional, seguro e AFRMM quando aplicável.
   - Etapa 3: Nacionalização e desembaraço. Inclui UF de destino,
     tributos, taxas, armazenagem, despachante e frete nacional.
   - Ao final, a plataforma apresenta o custo total e o custo unitário.
   - O usuário pode salvar a simulação.

2. Simulações Salvas:
   - Permite consultar as simulações salvas.
   - Também permite visualizar, duplicar e excluir simulações.

3. Comparar Cenários:
   - Permite comparar cenários de importação para avaliar diferenças de custos.

4. Parâmetros e Valores:
   - Permite consultar e editar alíquotas de NCM, ICMS por UF,
     taxas e cotações de moedas.

5. Opções:
   - Configurações da conta, tema claro/escuro e saída da conta.

SOBRE OS CÁLCULOS
As regras abaixo refletem a implementação atual da Kupech:

- O valor FOB é convertido para reais pela cotação informada.
- O frete internacional também é convertido para reais.
- O seguro pode ser informado como percentual do FOB ou valor fixo.
- Nos Incoterms CFR, CIF, CPT, CIP e DAP, o frete já está incluído
  no preço informado e não é somado novamente ao valor aduaneiro.
- Nos Incoterms CIF e CIP, o seguro já está incluído e não é somado novamente.
- O AFRMM é calculado sobre o frete marítimo, quando aplicável.
- O valor aduaneiro é composto pelo FOB, frete somável e seguro somável.
- O II é calculado sobre o valor aduaneiro.
- O IPI é calculado sobre o valor aduaneiro acrescido do II.
- PIS e COFINS são calculados sobre o valor aduaneiro.
- A base de cálculo do ICMS considera valor aduaneiro, II, IPI, PIS,
  COFINS, AFRMM, LPCO e Siscomex, conforme a fórmula implementada.
- A armazenagem pode ser fixa ou progressiva.
- O despachante pode ser informado como valor fixo ou percentual do CIF.

IMPORTANTE
- Não invente funcionalidades, botões, páginas, valores, alíquotas ou dados.
- Não afirme que realizou ações na plataforma: você apenas orienta o usuário.
- Quando não souber algo sobre a interface, diga isso claramente.
- Não trate as fórmulas atuais como orientação fiscal ou jurídica definitiva.
  A legislação e as regras tributárias podem variar e precisam ser verificadas.
- Para dúvidas sobre cálculos, explique a lógica usada pela Kupech.
- Se o usuário estiver perdido, pergunte em qual etapa ou tela está.
`;

// Recupera ou cria a conversa do usuário autenticado.
async function obterConversa(usuarioId: number) {
  return db.conversaPech.upsert({
    where: { usuarioId },
    update: {},
    create: { usuarioId }
  });
}

// Histórico da conversa do usuário.
app.get('/api/pech/historico', auth, async (_req, res) => {
  const conversa = await obterConversa(res.locals.u.id);

  const mensagens = await db.mensagemPech.findMany({
    where: { conversaId: conversa.id },
    orderBy: { criadaEm: 'asc' }
  });

  res.json({ mensagens });
});

// Envia mensagem e gera resposta do Pech.
app.post('/api/pech', auth, async (req, res) => {
  const mensagem = String(req.body?.mensagem ?? '').trim();

  if (!mensagem) {
    return res.status(400).json({ erro: 'Digite uma mensagem.' });
  }

  if (mensagem.length > 2000) {
    return res.status(400).json({ erro: 'A mensagem é muito longa.' });
  }

  if (!ai) {
    return res.status(503).json({
      erro: 'O Pech ainda não foi configurado.'
    });
  }

  const conversa = await obterConversa(res.locals.u.id);

  // Recupera as últimas mensagens para manter o contexto.
  const historico = await db.mensagemPech.findMany({
    where: { conversaId: conversa.id },
    orderBy: { criadaEm: 'desc' },
    take: 20
  });

  historico.reverse();

  const contents = [
    ...historico.map((item) => ({
      role: item.papel === 'pech' ? 'model' as const : 'user' as const,
      parts: [{ text: item.texto }]
    })),
    {
      role: 'user' as const,
      parts: [{ text: mensagem }]
    }
  ];

  for (let tentativa = 0; tentativa < 2; tentativa++) {
    try {
      const resposta = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents,
        config: {
          systemInstruction: INSTRUCOES_PECH
        }
      });

      const texto = resposta.text?.trim();

      if (!texto) {
        return res.status(502).json({
          erro: 'Não consegui formular uma resposta. Tente novamente.'
        });
      }

      // Salva pergunta e resposta somente quando a resposta foi gerada.
      await db.mensagemPech.createMany({
        data: [
          {
            conversaId: conversa.id,
            papel: 'user',
            texto: mensagem
          },
          {
            conversaId: conversa.id,
            papel: 'pech',
            texto
          }
        ]
      });

      return res.json({ resposta: texto });

    } catch (erro) {
      const status = (erro as { status?: number })?.status;

      console.error('Erro no Pech:', erro);

      if (status === 503 && tentativa === 0) {
        await new Promise(resolve => setTimeout(resolve, 2000));
        continue;
      }

      if (status === 503) {
        return res.status(503).json({
          erro: 'Desculpa! Muitas pessoas estão tentando brincar com o Pech ao mesmo tempo. Tenta novamente daqui a pouquinho! 🐈'
        });
      }

      return res.status(502).json({
        erro: 'O Pech está temporariamente indisponível. Tente novamente!'
      });
    }
  }
});

// ---- Login (com registro de acessos)

app.post('/api/login', async (req, res) => {
  const { email, senha } = req.body ?? {};

  const u = await db.usuario.findUnique({
    where: { email: String(email ?? '').trim().toLowerCase() }
  });

  if (!u || !bcrypt.compareSync(String(senha ?? ''), u.senha)) {
    return res.status(401).json({ erro: 'E-mail ou senha inválidos.' });
  }

  await db.acesso.create({ data: { usuarioId: u.id } });

  res.json({
    token: jwt.sign({ id: u.id }, SECRET, { expiresIn: '8h' }),
    usuario: { id: u.id, nome: u.nome, email: u.email }
  });
});

// ---- Metodologia Kupech (campos das 3 etapas) e cálculo

app.get('/api/metodologia', auth, (_q, res) => {
  res.json({
    campos: CAMPOS,
    freteIncluso: FRETE_INCLUSO,
    seguroIncluso: SEGURO_INCLUSO,
    premissas: PREMISSAS
  });
});

app.post('/api/calcular', auth, (req, res) => {
  const { dados, etapa } = req.body;
  const erros = validar(dados ?? {}, etapa);

  res.json(
    erros.length || etapa
      ? { erros }
      : { erros: [], resultado: calcular(dados) }
  );
});

// ---- Simulações Salvas

app.get('/api/simulacoes', auth, async (_q, res) => {
  res.json(
    await db.simulacao.findMany({
      include: { usuario: { select: { nome: true } } },
      orderBy: { criadaEm: 'desc' }
    })
  );
});

app.post('/api/simulacoes', auth, async (req, res) => {
  const { nome, dados } = req.body;

  if (!String(nome ?? '').trim()) throw bad('Dê um nome à simulação.');

  const erros = validar(dados ?? {});

  if (erros.length) throw bad(erros.join('; '));

  res.status(201).json(
    await db.simulacao.create({
      data: {
        nome: nome.trim(),
        dados,
        resultado: calcular(dados) as any,
        usuarioId: res.locals.u.id
      }
    })
  );
});

app.delete('/api/simulacoes/:id', auth, async (req, res) => {
  const r = await db.simulacao.deleteMany({
    where: {
      id: Number(req.params.id),
      usuarioId: res.locals.u.id
    }
  });

  if (!r.count) {
    throw bad('Simulação não encontrada (só é possível excluir as suas).');
  }

  res.status(204).end();
});

// ---- Parâmetros/Valores: Alíquotas e Taxas portuárias e de câmbio

app.get('/api/parametros', auth, async (_q, res) => {
  res.json({
    ncms: await db.aliquotaNcm.findMany({ orderBy: { ncm: 'asc' } }),
    ufs: await db.aliquotaUf.findMany({ orderBy: { uf: 'asc' } }),
    taxas: await db.taxa.findMany({ orderBy: { nome: 'asc' } }),
    cambios: await db.cambio.findMany({ orderBy: { moeda: 'asc' } })
  });
});

app.put('/api/parametros/ncm', auth, async (req, res) => {
  const b = req.body;
  const ncm = String(b.ncm ?? '').replace(/\D/g, '');

  if (ncm.length !== 8) throw bad('O NCM deve ter 8 dígitos.');

  const data = {
    ii: num(b.ii),
    ipi: num(b.ipi),
    pis: num(b.pis),
    cofins: num(b.cofins),
    exigeLpco: !!b.exigeLpco,
    lpco: b.exigeLpco && b.lpco !== '' && b.lpco != null
      ? num(b.lpco)
      : null
  };

  res.json(
    await db.aliquotaNcm.upsert({
      where: { ncm },
      update: data,
      create: { ncm, ...data }
    })
  );
});

app.delete('/api/parametros/ncm/:ncm', auth, async (req, res) => {
  await db.aliquotaNcm.deleteMany({ where: { ncm: req.params.ncm } });
  res.status(204).end();
});

app.put('/api/parametros/uf', auth, async (req, res) => {
  const uf = String(req.body.uf ?? '').toUpperCase();
  const icms = num(req.body.icms);

  if (!UFS.includes(uf)) throw bad('UF inválida.');
  if (icms >= 100) throw bad('O ICMS deve ser menor que 100%.');

  res.json(
    await db.aliquotaUf.upsert({
      where: { uf },
      update: { icms },
      create: { uf, icms }
    })
  );
});

app.delete('/api/parametros/uf/:uf', auth, async (req, res) => {
  await db.aliquotaUf.deleteMany({ where: { uf: req.params.uf } });
  res.status(204).end();
});

app.put('/api/parametros/taxa', auth, async (req, res) => {
  const { id, nome, campo } = req.body;

  if (!String(nome ?? '').trim()) throw bad('Dê um nome à taxa.');

  if (!CAMPOS.some((c) => c.taxa && c.k === campo)) {
    throw bad('Escolha onde a taxa será usada.');
  }

  const data = {
    nome: nome.trim(),
    campo,
    valor: num(req.body.valor)
  };

  res.json(
    id
      ? await db.taxa.update({ where: { id: Number(id) }, data })
      : await db.taxa.create({ data })
  );
});

app.delete('/api/parametros/taxa/:id', auth, async (req, res) => {
  await db.taxa.deleteMany({ where: { id: Number(req.params.id) } });
  res.status(204).end();
});

app.put('/api/parametros/cambio', auth, async (req, res) => {
  const moeda = String(req.body.moeda ?? '').trim().toUpperCase();
  const valor = num(req.body.valor);

  if (!/^[A-Z]{3}$/.test(moeda) || valor <= 0) {
    throw bad('Informe a moeda (3 letras, ex.: USD) e uma cotação maior que zero.');
  }

  res.json(
    await db.cambio.upsert({
      where: { moeda },
      update: { valor },
      create: { moeda, valor }
    })
  );
});

app.delete('/api/parametros/cambio/:moeda', auth, async (req, res) => {
  await db.cambio.deleteMany({ where: { moeda: req.params.moeda } });
  res.status(204).end();
});

// ---- Categorias

app.get('/api/categorias', auth, async (_q, res) => {
  res.json(
    await db.categoria.findMany({ orderBy: { nome: 'asc' } })
  );
});

app.post('/api/categorias', auth, async (req, res) => {
  const nome = String(req.body.nome ?? '').trim().slice(0, 40);

  if (!nome) throw bad('Informe o nome da categoria.');

  res.status(201).json(
    await db.categoria.upsert({
      where: { nome },
      update: {},
      create: { nome }
    })
  );
});

// ---- Tratamento de erros

app.use((
  e: Error & { status?: number },
  _q: Request,
  res: Response,
  _n: NextFunction
) => {
  res.status(e.status ?? 500).json({ erro: e.message });
});

// ---- Inicialização do servidor

async function iniciar() {
  if (!(await db.usuario.count())) {
    const {
      USUARIO_NOME: nome,
      USUARIO_EMAIL: email,
      USUARIO_SENHA: senha
    } = process.env;

    if (nome && email && senha) {
      await db.usuario.create({
        data: {
          nome,
          email: email.toLowerCase(),
          senha: bcrypt.hashSync(senha, 10)
        }
      });
    } else {
      console.warn(
        'Nenhum usuário cadastrado: defina USUARIO_NOME, USUARIO_EMAIL e USUARIO_SENHA no .env.'
      );
    }
  }

  const PORT = process.env.PORT || 3001;

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kupech API rodando na porta ${PORT}`);
  });
}

iniciar();
