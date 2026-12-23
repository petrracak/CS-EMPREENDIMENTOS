"use client";

import { ArrowLeft, Check, CornerDownLeft } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { enviarCadastro } from "@/app/actions/leads";
import { Whatsapp } from "@/components/icones-sociais";
import { registrarConversao } from "@/lib/conversao";
import {
  comNome,
  type ConfigFormulario,
  type Pergunta,
} from "@/lib/formulario";

/**
 * Quem já se cadastrou não vê mais o pop-up de saída naquele navegador.
 */
export const MARCA_CADASTRO = "cs:cadastrado";

/**
 * O cadastro do site, uma pergunta por vez.
 *
 * Todo lugar do site que pedia nome e telefone agora tem só um botão que
 * traz para cá (/cadastro), com o empreendimento já escolhido quando a
 * pessoa vem da ficha. Uma barra no topo mostra quanto falta; Enter
 * avança, as letras escolhem a opção, e o botão "Voltar" volta.
 *
 * As perguntas, a ordem, as opções e o que é obrigatório vêm do painel
 * (Conteúdo → Formulário; ver lib/formulario.ts).
 *
 * No fim não há "enviar": o botão é um link para o WhatsApp da CS com a
 * mensagem pronta, com todas as respostas. No mesmo clique o cadastro é
 * gravado no painel e conta como conversão nos pixels. Se a gravação
 * falhar, a CS ainda recebe tudo pela mensagem: nenhum interessado se
 * perde. O WhatsApp abre em outra aba (no celular, no aplicativo), então
 * esta página continua aberta e a gravação termina.
 */

type Opcao = { id: string; nome: string };

/** Uma pergunta já pronta para a tela (o texto com o nome, as opções). */
type Passo =
  | {
      id: string;
      pergunta: Pergunta;
      tipo: "texto" | "numero" | "telefone";
      titulo: string;
    }
  | {
      id: string;
      pergunta: Pergunta;
      tipo: "escolha";
      titulo: string;
      opcoes: { valor: string; rotulo: string }[];
    }
  | { id: "fim"; tipo: "fim"; titulo: string; apoio: string };

const LETRAS = "ABCDEFGHIJKLMNOP";

/** (93) 99141-5334, enquanto a pessoa digita. */
function mascararTelefone(valor: string) {
  const d = valor.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10)
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function primeiroNome(nome: string) {
  return nome.trim().split(/\s+/)[0] ?? "";
}

export function FormularioPassos({
  config,
  empreendimentos,
  empreendimentoPadrao,
  unidade,
  origem,
  whatsapp,
  consentimento,
}: {
  /** As perguntas, na ordem do painel (ver lib/formulario.ts). */
  config: ConfigFormulario;
  /** Os empreendimentos da pergunta, já filtrados pelo painel. */
  empreendimentos: Opcao[];
  /** Id do empreendimento de quem veio da ficha: a pergunta é pulada. */
  empreendimentoPadrao?: string;
  /** A unidade escolhida no catálogo, quando houver. */
  unidade?: { id: string; identificacao: string };
  origem: string;
  /** wa.me com o número da CS, sem a mensagem. */
  whatsapp: string;
  consentimento: string;
}) {
  const ativas = useMemo(
    () =>
      config.perguntas.filter(
        (p) =>
          p.ativa &&
          !(p.campo === "empreendimento" && (empreendimentoPadrao || !empreendimentos.length)),
      ),
    [config, empreendimentoPadrao, empreendimentos.length],
  );
  const idDo = (campo: string) =>
    config.perguntas.find((p) => p.campo === campo)?.id ?? campo;

  const [r, setR] = useState<Record<string, string>>(() =>
    empreendimentoPadrao ? { [idDo("empreendimento")]: empreendimentoPadrao } : {},
  );
  const [indice, setIndice] = useState(0);
  // A pergunta mais adiante já vista: quem volta encontra a resposta marcada.
  const [alcance, setAlcance] = useState(0);
  const [sentido, setSentido] = useState<"frente" | "volta">("frente");
  const [erro, setErro] = useState<string | null>(null);
  const [aceite, setAceite] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const caixa = useRef<HTMLDivElement>(null);

  const resposta = (campoDaPergunta: string) => (r[idDo(campoDaPergunta)] ?? "").trim();
  const nomeCurto = primeiroNome(resposta("nome"));
  const escolhido = empreendimentos.find((e) => e.id === resposta("empreendimento"));

  const passos = useMemo<Passo[]>(() => {
    const lista: Passo[] = ativas.map((p) => {
      const titulo = comNome(p.pergunta, nomeCurto);
      if (p.tipo !== "escolha") return { id: p.id, pergunta: p, tipo: p.tipo, titulo };
      const opcoes =
        p.campo === "empreendimento"
          ? [
              ...empreendimentos.map((e) => ({ valor: e.id, rotulo: e.nome })),
              { valor: "", rotulo: "Ainda não sei" },
            ]
          : p.opcoes.map((o) => ({ valor: o, rotulo: o }));
      return { id: p.id, pergunta: p, tipo: "escolha", titulo, opcoes };
    });
    lista.push({
      id: "fim",
      tipo: "fim",
      titulo: nomeCurto
        ? `Tudo pronto, ${nomeCurto}. Agora é só chamar a CS.`
        : "Tudo pronto. Agora é só chamar a CS.",
      apoio:
        "O WhatsApp abre com a sua mensagem escrita. É só enviar, e um consultor responde com as opções para o seu perfil.",
    });
    return lista;
  }, [ativas, empreendimentos, nomeCurto]);

  const passo = passos[Math.min(indice, passos.length - 1)];
  const total = passos.length;
  // A barra conta as perguntas respondidas; no fim, cheia.
  const progresso = passo.tipo === "fim" ? 1 : indice / (total - 1);

  // Foco no campo de cada pergunta, sem pular a tela.
  useEffect(() => {
    const alvo =
      campo.current ??
      caixa.current?.querySelector<HTMLElement>("[data-opcao][aria-checked='true'], [data-opcao]");
    alvo?.focus({ preventScroll: true });
  }, [indice]);

  /** O que foi respondido, na ordem, com o rótulo de cada pergunta. */
  const respondidas = useMemo(() => {
    const linhas: { pergunta: Pergunta; rotulo: string; valor: string }[] = [];
    for (const p of ativas) {
      const bruto = (r[p.id] ?? "").trim();
      if (p.campo === "empreendimento") {
        linhas.push({
          pergunta: p,
          rotulo: p.rotulo,
          valor: escolhido
            ? `${escolhido.nome}${unidade ? ` (${unidade.identificacao})` : ""}`
            : "Ainda não sei",
        });
      } else if (bruto) {
        linhas.push({
          pergunta: p,
          rotulo: p.rotulo,
          valor: p.campo === "idade" ? `${bruto} anos` : bruto,
        });
      }
    }
    // Veio da ficha: o interesse não foi perguntado, mas vai na mensagem.
    if (empreendimentoPadrao && escolhido) {
      const p = config.perguntas.find((x) => x.campo === "empreendimento");
      linhas.splice(Math.min(2, linhas.length), 0, {
        pergunta: p ?? ativas[0],
        rotulo: p?.rotulo || "Interesse",
        valor: `${escolhido.nome}${unidade ? ` (${unidade.identificacao})` : ""}`,
      });
    }
    return linhas;
  }, [ativas, r, escolhido, unidade, empreendimentoPadrao, config.perguntas]);

  const mensagem = useMemo(
    () =>
      [
        "Olá! Vim pelo site da CS e quero ser atendido.",
        "",
        ...respondidas.map((l) => `${l.rotulo}: ${l.valor}`),
      ].join("\n"),
    [respondidas],
  );

  const linkZap = /wa\.me\/\d/.test(whatsapp)
    ? `${whatsapp}?text=${encodeURIComponent(mensagem)}`
    : whatsapp;

  function conferir(): string | null {
    if (passo.tipo === "fim") return null;
    const p = passo.pergunta;
    const valor = (r[p.id] ?? "").trim();
    if (p.campo === "nome" && valor.length < 2)
      return "Escreva o seu nome para a gente seguir.";
    if (p.tipo === "telefone" && valor.replace(/\D/g, "").length < 10)
      return "Confira o número: ele precisa do DDD, como (93) 99999-9999.";
    if (!valor && p.obrigatoria)
      return p.tipo === "escolha"
        ? "Escolha uma das opções para continuar."
        : "Responda esta pergunta para continuar.";
    if (valor && p.tipo === "numero") {
      const n = Number(valor);
      if (!Number.isFinite(n)) return "Use só números.";
      if (p.campo === "idade" && (n < 16 || n > 100))
        return "Confira a idade: escreva só o número, como 32.";
    }
    return null;
  }

  function avancar() {
    const problema = conferir();
    if (problema) {
      setErro(problema);
      return;
    }
    setErro(null);
    irPara(indice + 1);
  }

  function irPara(proximo: number) {
    const n = Math.min(Math.max(proximo, 0), total - 1);
    setSentido(n >= indice ? "frente" : "volta");
    setIndice(n);
    setAlcance((a) => Math.max(a, n));
  }

  function voltar() {
    setErro(null);
    irPara(indice - 1);
  }

  function escolher(id: string, valor: string) {
    setR((atual) => ({ ...atual, [id]: valor }));
    setErro(null);
    // Um respiro para a pessoa ver a marca na opção antes de passar.
    window.setTimeout(() => irPara(indice + 1), 260);
  }

  // Letras do teclado escolhem a opção (A, B, C…), como nos formulários
  // de pergunta por pergunta que a pessoa já conhece.
  useEffect(() => {
    if (passo.tipo !== "escolha") return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const i = LETRAS.indexOf(e.key.toUpperCase());
      const opcao = i >= 0 ? passo.opcoes[i] : undefined;
      if (opcao && e.key.length === 1) {
        e.preventDefault();
        escolher(passo.id, opcao.valor);
      }
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
    // escolher depende do passo atual, que já está na lista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passo, indice]);

  /** No clique do link: grava, conta a conversão e deixa o link abrir. */
  function aoChamar(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!aceite) {
      e.preventDefault();
      setErro("Marque a autorização de contato para continuar.");
      return;
    }
    setErro(null);
    const dados = new FormData();
    dados.set("nome", resposta("nome"));
    dados.set("contato", resposta("contato"));
    dados.set("profissao", resposta("profissao"));
    dados.set("renda_mensal", resposta("renda"));
    dados.set("valor_entrada", resposta("entrada"));
    dados.set("empreendimento_id", escolhido?.id ?? "");
    dados.set("unidade_id", unidade?.id ?? "");
    dados.set(
      "respostas",
      JSON.stringify(respondidas.map((l) => ({ pergunta: l.rotulo, resposta: l.valor }))),
    );
    dados.set("origem", origem);
    dados.set("consentimento", "on");
    if (!enviado) {
      void enviarCadastro({ ok: false }, dados).catch(() => {});
      try {
        localStorage.setItem(MARCA_CADASTRO, "1");
      } catch {
        // Sem armazenamento, o pop-up de saída pode voltar. Tudo bem.
      }
      registrarConversao(origem);
    }
    setEnviado(true);
  }

  const valorDoPasso = passo.tipo === "fim" ? "" : (r[passo.id] ?? "");
  const opcional = passo.tipo !== "fim" && !passo.pergunta.obrigatoria;

  return (
    <div className="passos">
      {/* ----------------------------------------------- barra e volta */}
      <div>
        <div
          role="progressbar"
          aria-label="Andamento do cadastro"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progresso * 100)}
          className="passos-barra"
        >
          <span style={{ transform: `scaleX(${Math.max(progresso, 0.04)})` }} />
        </div>
        <div className="mt-3 flex min-h-10 items-center justify-between gap-4">
          <p className="tabular text-xs text-[var(--fg-tenue)]">
            {passo.tipo === "fim"
              ? "Última etapa"
              : `Pergunta ${indice + 1} de ${total - 1}`}
          </p>
          {indice > 0 ? (
            <button
              type="button"
              onClick={voltar}
              className="passos-voltar"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar
            </button>
          ) : null}
        </div>
      </div>

      {/* ---------------------------------------------- a pergunta */}
      <div
        key={passo.id}
        ref={caixa}
        data-sentido={sentido}
        className="passos-pergunta mt-8 sm:mt-12"
      >
        <h1
          id="passo-titulo"
          className="text-[1.75rem] leading-[1.15] font-light tracking-[-0.05em] text-balance text-[#28513f] sm:text-[2.5rem]"
        >
          {passo.titulo}
        </h1>
        {(passo.tipo === "fim" ? passo.apoio : passo.pergunta.apoio) ? (
          <p className="mt-3 max-w-lg leading-relaxed text-[var(--fg-suave)]">
            {passo.tipo === "fim" ? passo.apoio : passo.pergunta.apoio}
          </p>
        ) : null}

        {passo.tipo === "texto" || passo.tipo === "numero" || passo.tipo === "telefone" ? (
          <form
            className="mt-8"
            onSubmit={(e) => {
              e.preventDefault();
              avancar();
            }}
          >
            <input
              ref={campo}
              aria-labelledby="passo-titulo"
              name={passo.id}
              value={valorDoPasso}
              onChange={(e) => {
                const bruto = e.target.value;
                const v =
                  passo.tipo === "telefone"
                    ? mascararTelefone(bruto)
                    : passo.tipo === "numero"
                      ? bruto.replace(/[^\d]/g, "").slice(0, 6)
                      : bruto;
                setR((atual) => ({ ...atual, [passo.id]: v }));
                if (erro) setErro(null);
              }}
              type={passo.tipo === "telefone" ? "tel" : "text"}
              inputMode={
                passo.tipo === "telefone"
                  ? "tel"
                  : passo.tipo === "numero"
                    ? "numeric"
                    : "text"
              }
              autoComplete={
                passo.pergunta.campo === "nome"
                  ? "name"
                  : passo.pergunta.campo === "contato"
                    ? "tel-national"
                    : passo.pergunta.campo === "profissao"
                      ? "organization-title"
                      : "off"
              }
              enterKeyHint="next"
              placeholder={passo.pergunta.placeholder}
              maxLength={passo.tipo === "telefone" ? 16 : 120}
              aria-invalid={Boolean(erro)}
              aria-describedby={erro ? "passo-erro" : undefined}
              className="passos-campo"
            />
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button type="submit" className="botao-novo botao-novo-primario">
                <span>{opcional && !valorDoPasso.trim() ? "Pular" : "Continuar"}</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/site/seta.svg"
                  alt=""
                  width={24}
                  height={24}
                  className="botao-novo-seta"
                />
              </button>
              <span className="hidden items-center gap-1.5 text-xs text-[var(--fg-tenue)] [@media(hover:hover)]:inline-flex">
                ou aperte Enter
                <CornerDownLeft className="h-3.5 w-3.5" />
              </span>
            </div>
          </form>
        ) : null}

        {passo.tipo === "escolha" ? (
          <>
            <div
              role="radiogroup"
              aria-labelledby="passo-titulo"
              className="mt-8 grid gap-2.5 sm:max-w-xl"
            >
              {passo.opcoes.map((opcao, i) => {
                const marcada =
                  (r[passo.id] ?? "") === opcao.valor &&
                  // "Ainda não sei" (valor vazio) só aparece marcado depois
                  // que alguém respondeu esta pergunta.
                  (opcao.valor !== "" || alcance > indice);
                return (
                  <button
                    key={opcao.rotulo}
                    type="button"
                    role="radio"
                    aria-checked={marcada}
                    data-opcao
                    onClick={() => escolher(passo.id, opcao.valor)}
                    className="passos-opcao"
                  >
                    <span aria-hidden className="passos-letra">
                      {marcada ? <Check className="h-3.5 w-3.5" /> : LETRAS[i]}
                    </span>
                    <span className="flex-1 text-left">{opcao.rotulo}</span>
                  </button>
                );
              })}
            </div>
            {opcional ? (
              <button
                type="button"
                onClick={() => {
                  setErro(null);
                  irPara(indice + 1);
                }}
                className="mt-5 min-h-11 text-sm text-[var(--fg-tenue)] underline underline-offset-4 hover:text-[var(--fg)]"
              >
                Pular esta pergunta
              </button>
            ) : null}
          </>
        ) : null}

        {passo.tipo === "fim" ? (
          <div className="mt-8 sm:max-w-xl">
            <dl className="divide-y divide-[var(--borda)] rounded-2xl border border-[var(--borda)] bg-white px-5 text-sm">
              {respondidas.map((l) => (
                <Resumo key={`${l.rotulo}-${l.valor}`} rotulo={l.rotulo} valor={l.valor} />
              ))}
            </dl>

            <label className="mt-6 flex cursor-pointer gap-3">
              <input
                type="checkbox"
                checked={aceite}
                onChange={(e) => {
                  setAceite(e.target.checked);
                  if (e.target.checked) setErro(null);
                }}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--acento)]"
              />
              <span className="text-xs leading-relaxed text-[var(--fg-suave)]">
                {consentimento}{" "}
                <a
                  href="/politica-de-privacidade"
                  target="_blank"
                  className="text-[#00552f] underline underline-offset-2"
                >
                  Ver a Política de privacidade
                </a>
                .
              </span>
            </label>

            <a
              href={linkZap}
              target="_blank"
              rel="noopener noreferrer"
              onClick={aoChamar}
              aria-describedby={erro ? "passo-erro" : undefined}
              className="botao-novo botao-novo-primario passos-zap mt-7"
            >
              <Whatsapp className="botao-novo-zap" />
              <span>{enviado ? "Abrir o WhatsApp de novo" : "Falar com a CS no WhatsApp"}</span>
            </a>

            {enviado ? (
              <p role="status" className="mt-4 flex items-start gap-2 text-sm text-[var(--color-verde-700)]">
                <Check className="mt-0.5 h-4 w-4 shrink-0" />
                Cadastro recebido. Se o WhatsApp não abriu, toque no botão de
                novo.
              </p>
            ) : null}
          </div>
        ) : null}

        {erro ? (
          <p
            id="passo-erro"
            role="alert"
            className="mt-5 rounded-xl border border-[var(--color-acento-forte)]/40 bg-[var(--color-acento)]/10 px-4 py-3 text-sm text-[var(--fg)]"
          >
            {erro}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Resumo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex gap-4 py-3">
      <dt className="w-24 shrink-0 text-[var(--fg-tenue)]">{rotulo}</dt>
      <dd className="min-w-0 flex-1 font-medium break-words text-[var(--fg)]">
        {valor}
      </dd>
    </div>
  );
}
