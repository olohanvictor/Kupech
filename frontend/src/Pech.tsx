
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { MessageCircle, Send, X, Cat } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { api } from './api';
import './Pech.css';

interface Mensagem {
  id: number | string;
  papel: 'user' | 'pech';
  texto: string;
  criadaEm: string;
}

interface MensagemBanco {
  id: number;
  papel: string;
  texto: string;
  criadaEm: string;
}

interface HistoricoResposta {
  mensagens: MensagemBanco[];
}

interface PechResposta {
  resposta: string;
}

function horario(data: string) {
  return new Date(data).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit'
  });
}

function boasVindas(): Mensagem {
  return {
    id: 'boas-vindas',
    papel: 'pech',
    texto: 'Olá! Eu sou o Pech, seu assistente da Kupech. Como posso ajudar? Miau! 🐈',
    criadaEm: new Date().toISOString()
  };
}

export default function Pech() {
  const [aberto, setAberto] = useState(false);
  const [mensagem, setMensagem] = useState('');
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [carregandoHistorico, setCarregandoHistorico] = useState(true);
  const [erro, setErro] = useState('');

  const fimRef = useRef<HTMLDivElement>(null);

  async function carregarHistorico() {
    const dados = await api<HistoricoResposta>(
      '/api/pech/historico',
      'GET'
    );

    const historico: Mensagem[] = dados.mensagens.map((item) => ({
      id: item.id,
      papel: item.papel === 'user' ? 'user' : 'pech',
      texto: item.texto,
      criadaEm: item.criadaEm
    }));

    setMensagens(historico.length ? historico : [boasVindas()]);
  }

  useEffect(() => {
    async function iniciar() {
      try {
        await carregarHistorico();
      } catch (err) {
        setMensagens([boasVindas()]);
        setErro(
          err instanceof Error
            ? err.message
            : 'Não consegui carregar o histórico.'
        );
      } finally {
        setCarregandoHistorico(false);
      }
    }

    iniciar();
  }, []);

  useEffect(() => {
    fimRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [mensagens, carregando, carregandoHistorico]);

  async function enviar() {
    const texto = mensagem.trim();

if (!texto || carregando || carregandoHistorico) return;
    setMensagem('');
    setErro('');

    const idTemporario = `temp-${Date.now()}`;

    setMensagens((atual) => [
      ...atual,
      {
        id: idTemporario,
        papel: 'user',
        texto,
        criadaEm: new Date().toISOString()
      }
    ]);

    setCarregando(true);

    try {
      const resposta = await api<PechResposta>(
        '/api/pech',
        'POST',
        { mensagem: texto }
      );

      setMensagens((atual) => [
        ...atual,
        {
          id: `resposta-${Date.now()}`,
          papel: 'pech',
          texto: resposta.resposta,
          criadaEm: new Date().toISOString()
        }
      ]);

      // Atualiza os IDs e horários com os dados reais do banco.
      try {
        await carregarHistorico();
      } catch {
        // Mantém as mensagens exibidas caso a atualização falhe.
      }

    } catch (err) {
      const textoErro = err instanceof Error
        ? err.message
        : 'Não consegui falar com o servidor.';

      setMensagens((atual) =>
        atual.filter((item) => item.id !== idTemporario)
      );

      if (textoErro.startsWith('Desculpa!')) {
        setMensagens((atual) => [
          ...atual,
          {
            id: `erro-${Date.now()}`,
            papel: 'pech',
            texto: textoErro,
            criadaEm: new Date().toISOString()
          }
        ]);
      } else {
        setErro(textoErro);
      }

    } finally {
      setCarregando(false);
    }
  }

  function lidarComEnter(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      enviar();
    }
  }

  return (
    <>
      {!aberto && (
        <button
          className="pech-botao"
          onClick={() => setAberto(true)}
          aria-label="Abrir conversa com Pech"
        >
          <MessageCircle size={25} />
        </button>
      )}

      {aberto && (
        <section className="pech-janela">
          <header className="pech-cabecalho">
            <div className="pech-identidade">
              <div className="pech-avatar">
                <Cat size={23} />
              </div>

              <div>
                <strong>Pech</strong>
                <span>Assistente da Kupech</span>
              </div>
            </div>

            <button
              className="pech-fechar"
              onClick={() => setAberto(false)}
              aria-label="Fechar conversa"
            >
              <X size={20} />
            </button>
          </header>

          <div className="pech-mensagens">
            {carregandoHistorico && (
              <div className="pech-carregando">
                Carregando conversa...
              </div>
            )}

            {mensagens.map((item) => (
              <div
                key={item.id}
                className={`pech-grupo ${item.papel}`}
              >
                <div className={`pech-mensagem ${item.papel}`}>
                  {item.papel === 'pech' ? (
                    <ReactMarkdown>
                      {item.texto}
                    </ReactMarkdown>
                  ) : (
                    item.texto
                  )}
                </div>

                <span className="pech-horario">
                  {horario(item.criadaEm)}
                </span>
              </div>
            ))}

            {carregando && (
              <div className="pech-grupo pech">
                <div
                  className="pech-mensagem pech pech-digitando"
                  aria-label="Pech está pensando"
                >
                  <span className="pech-bolinhas">
                    <i></i>
                    <i></i>
                    <i></i>
                  </span>

                  <span>Pech está pensando</span>
                </div>
              </div>
            )}

            {erro && (
              <div className="pech-erro">
                {erro}
              </div>
            )}

            <div ref={fimRef} />
          </div>

          <form
            className="pech-entrada"
            onSubmit={(e) => {
              e.preventDefault();
              enviar();
            }}
          >
            <textarea
              value={mensagem}
              onChange={(e) => setMensagem(e.target.value)}
              onKeyDown={lidarComEnter}
              placeholder="Converse com o Pech..."
              rows={1}
              disabled={carregando || carregandoHistorico}
            />

            <button
              type="submit"
              disabled={
                !mensagem.trim() ||
                carregando ||
                carregandoHistorico
              }
              aria-label="Enviar mensagem"
            >
              <Send size={19} />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
