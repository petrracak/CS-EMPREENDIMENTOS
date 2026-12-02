"use client";

import { ArrowLeft, Check, CornerDownLeft } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { enviarCadastro } from "@/app/actions/leads";
import { Whatsapp } from "@/components/icones-sociais";
import { registrarConversao } from "@/lib/conversao";
import { cn } from "@/lib/utils";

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
 * avança, as letras escolhem a opção, e a seta volta.
 *
 * No fim não há "enviar": o botão é um link para o WhatsApp da CS com a
 * mensagem pronta, com todas as respostas. No mesmo clique o cadastro é
 * gravado no painel e conta como conversão nos pixels. Se a gravação
 * falhar, a CS ainda recebe tudo pela mensagem: nenhum interessado se
 * perde. O WhatsApp abre em outra aba (no celular, no aplicativo), então
 * esta página continua aberta e a gravação termina.
 */

type Opcao = { id: string; nome: string };

type Respostas = {
  nome: string;
  contato: string;
  empreendimento_id: string;
  objetivo: string;
  profissao: string;
  renda_mensal: string;
  valor_entrada: string;
};

type Passo =
  | {
      chave: "nome" | "contato" | "profissao";
      tipo: "texto";
      pergunta: string;
      apoio?: string;
      opcional?: boolean;
    }
  | {
      chave: "empreendimento_id" | "objetivo" | "renda_mensal" | "valor_entrada";
      tipo: "escolha";
      pergunta: string;
      apoio?: string;
      opcoes: { valor: string; rotulo: string }[];
    }
  | { chave: "fim"; tipo: "fim"; pergunta: string; apoio?: string };

const LETRAS = "ABCDEFGHIJKLMNOP";

const RENDA = [
  "Até R$ 3 mil",
  "De R$ 3 mil a R$ 6 mil",
  "De R$ 6 mil a R$ 10 mil",
  "De R$ 10 mil a R$ 20 mil",
  "Acima de R$ 20 mil",
  "Prefiro não dizer",
];

const ENTRADA = [
  "Ainda não tenho",
  "Até R$ 20 mil",
  "De R$ 20 mil a R$ 50 mil",
  "De R$ 50 mil a R$ 100 mil",
  "Acima de R$ 100 mil",
  "Ainda não sei",
];

const OBJETIVO = ["Para morar", "Para investir", "Os dois"];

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
  empreendimentos,
  empreendimentoPadrao,
  unidade,
  origem,
  whatsapp,
  consentimento,
}: {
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
  const [r, setR] = useState<Respostas>({
    nome: "",
    contato: "",
    empreendimento_id: empreendimentoPadrao ?? "",
    objetivo: "",
    profissao: "",
    renda_mensal: "",
    valor_entrada: "",
  });
  const [indice, setIndice] = useState(0);
  // A pergunta mais adiante já vista: quem volta encontra a resposta marcada.
  const [alcance, setAlcance] = useState(0);
  const [sentido, setSentido] = useState<"frente" | "volta">("frente");
  const [erro, setErro] = useState<string | null>(null);
  const [aceite, setAceite] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const caixa = useRef<HTMLDivElement>(null);

  const nomeCurto = primeiroNome(r.nome);
  const escolhido = empreendimentos.find((e) => e.id === r.empreendimento_id);

  const passos = useMemo<Passo[]>(() => {
    const lista: Passo[] = [
      {
        chave: "nome",
        tipo: "texto",
        pergunta: "Para começar, qual é o seu nome?",
        apoio: "Leva menos de um minuto. No fim, você fala com a CS direto no WhatsApp.",
      },
      {
        chave: "contato",
        tipo: "texto",
        pergunta: nomeCurto
          ? `Prazer, ${nomeCurto}! Qual é o seu WhatsApp?`
          : "Qual é o seu WhatsApp?",
        apoio: "Com DDD. É por ele que o consultor vai falar com você.",
      },
    ];
    if (!empreendimentoPadrao && empreendimentos.length) {
      lista.push({
        chave: "empreendimento_id",
        tipo: "escolha",
        pergunta: "Qual empreendimento chamou a sua atenção?",
        opcoes: [
          ...empreendimentos.map((e) => ({ valor: e.id, rotulo: e.nome })),
          { valor: "", rotulo: "Ainda não sei" },
        ],
      });
    }
    lista.push(
      {
        chave: "objetivo",
        tipo: "escolha",
        pergunta: "O imóvel é para morar ou para investir?",
        opcoes: OBJETIVO.map((o) => ({ valor: o, rotulo: o })),
      },
      {
        chave: "profissao",
        tipo: "texto",
        pergunta: "Qual é a sua profissão?",
        apoio: "Ajuda o consultor a indicar o melhor caminho de financiamento.",
        opcional: true,
      },
      {
        chave: "renda_mensal",
        tipo: "escolha",
        pergunta: "Qual é a sua renda mensal, mais ou menos?",
        apoio: "Fica só entre você e a CS.",
        opcoes: RENDA.map((o) => ({ valor: o, rotulo: o })),
      },
      {
        chave: "valor_entrada",
        tipo: "escolha",
        pergunta: "Quanto você tem hoje para a entrada?",
        opcoes: ENTRADA.map((o) => ({ valor: o, rotulo: o })),
      },
      {
        chave: "fim",
        tipo: "fim",
        pergunta: nomeCurto
          ? `Tudo pronto, ${nomeCurto}. Agora é só chamar a CS.`
          : "Tudo pronto. Agora é só chamar a CS.",
        apoio:
          "O WhatsApp abre com a sua mensagem escrita. É só enviar, e um consultor responde com as opções para o seu perfil.",
      },
    );
    return lista;
  }, [empreendimentoPadrao, empreendimentos, nomeCurto]);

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

  const mensagem = useMemo(() => {
    const interesse = escolhido
      ? `${escolhido.nome}${unidade ? ` (${unidade.identificacao})` : ""}`
      : "Ainda não sei";
    return [
      "Olá! Vim pelo site da CS e quero ser atendido.",
      "",
      `Nome: ${r.nome.trim()}`,
      `WhatsApp: ${r.contato}`,
      `Interesse: ${interesse}`,
      r.objetivo ? `Objetivo: ${r.objetivo}` : null,
      r.profissao.trim() ? `Profissão: ${r.profissao.trim()}` : null,
      r.renda_mensal ? `Renda mensal: ${r.renda_mensal}` : null,
      r.valor_entrada ? `Entrada: ${r.valor_entrada}` : null,
    ]
      .filter((l) => l !== null)
      .join("\n");
  }, [r, escolhido, unidade]);

  const linkZap = /wa\.me\/\d/.test(whatsapp)
    ? `${whatsapp}?text=${encodeURIComponent(mensagem)}`
    : whatsapp;

  function conferir(): string | null {
    if (passo.chave === "nome" && r.nome.trim().length < 2)
      return "Escreva o seu nome para a gente seguir.";
    if (passo.chave === "contato" && r.contato.replace(/\D/g, "").length < 10)
      return "Confira o número: ele precisa do DDD, como (93) 99999-9999.";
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

  function escolher(chave: keyof Respostas, valor: string) {
    setR((atual) => ({ ...atual, [chave]: valor }));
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
        escolher(passo.chave, opcao.valor);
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
    dados.set("nome", r.nome.trim());
    dados.set("contato", r.contato);
    dados.set("profissao", r.profissao.trim());
    dados.set("renda_mensal", r.renda_mensal);
    dados.set("valor_entrada", r.valor_entrada);
    dados.set("empreendimento_id", r.empreendimento_id);
    dados.set("unidade_id", unidade?.id ?? "");
    dados.set("mensagem", r.objetivo ? `Objetivo: ${r.objetivo}` : "");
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

  const valorDoPasso =
    passo.tipo === "texto" ? r[passo.chave] : passo.tipo === "escolha" ? r[passo.chave] : "";

  return (
    <div className="passos">
      {/* ----------------------------------------------- barra e volta */}
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={voltar}
          disabled={indice === 0}
          aria-label="Voltar para a pergunta anterior"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[var(--borda)] text-[#28513f] transition-[opacity,border-color,background-color] duration-300 hover:border-[#00ab61] hover:bg-white disabled:pointer-events-none disabled:opacity-0"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="flex-1">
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
          <p className="tabular mt-2 text-xs text-[var(--fg-tenue)]">
            {passo.tipo === "fim"
              ? "Última etapa"
              : `Pergunta ${indice + 1} de ${total - 1}`}
          </p>
        </div>
      </div>

      {/* ---------------------------------------------- a pergunta */}
      <div
        key={passo.chave}
        ref={caixa}
        data-sentido={sentido}
        className="passos-pergunta mt-10 sm:mt-14"
      >
        <h1
          id="passo-titulo"
          className="text-[1.75rem] leading-[1.15] font-light tracking-[-0.05em] text-balance text-[#28513f] sm:text-[2.5rem]"
        >
          {passo.pergunta}
        </h1>
        {passo.apoio ? (
          <p className="mt-3 max-w-lg leading-relaxed text-[var(--fg-suave)]">
            {passo.apoio}
          </p>
        ) : null}

        {passo.tipo === "texto" ? (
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
              name={passo.chave}
              value={valorDoPasso}
              onChange={(e) => {
                const v =
                  passo.chave === "contato"
                    ? mascararTelefone(e.target.value)
                    : e.target.value;
                setR((atual) => ({ ...atual, [passo.chave]: v }));
                if (erro) setErro(null);
              }}
              type={passo.chave === "contato" ? "tel" : "text"}
              inputMode={passo.chave === "contato" ? "tel" : "text"}
              autoComplete={
                passo.chave === "nome"
                  ? "name"
                  : passo.chave === "contato"
                    ? "tel-national"
                    : "organization-title"
              }
              enterKeyHint="next"
              placeholder={
                passo.chave === "nome"
                  ? "Seu nome completo"
                  : passo.chave === "contato"
                    ? "(93) 99999-9999"
                    : "Ex.: professora, servidor público, autônomo"
              }
              maxLength={passo.chave === "contato" ? 16 : 120}
              aria-invalid={Boolean(erro)}
              aria-describedby={erro ? "passo-erro" : undefined}
              className="passos-campo"
            />
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button type="submit" className="botao-novo botao-novo-primario">
                <span>
                  {passo.opcional && !valorDoPasso.trim() ? "Pular" : "Continuar"}
                </span>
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
          <div
            role="radiogroup"
            aria-labelledby="passo-titulo"
            className="mt-8 grid gap-2.5 sm:max-w-xl"
          >
            {passo.opcoes.map((opcao, i) => {
              const marcada =
                r[passo.chave] === opcao.valor &&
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
                  onClick={() => escolher(passo.chave, opcao.valor)}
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
        ) : null}

        {passo.tipo === "fim" ? (
          <div className="mt-8 sm:max-w-xl">
            <dl className="divide-y divide-[var(--borda)] rounded-2xl border border-[var(--borda)] bg-white px-5 text-sm">
              <Resumo rotulo="Nome" valor={r.nome.trim()} />
              <Resumo rotulo="WhatsApp" valor={r.contato} />
              <Resumo
                rotulo="Interesse"
                valor={
                  escolhido
                    ? `${escolhido.nome}${unidade ? `, ${unidade.identificacao}` : ""}`
                    : "Ainda não sei"
                }
              />
              {r.objetivo ? <Resumo rotulo="Objetivo" valor={r.objetivo} /> : null}
              {r.renda_mensal ? (
                <Resumo rotulo="Renda" valor={r.renda_mensal} />
              ) : null}
              {r.valor_entrada ? (
                <Resumo rotulo="Entrada" valor={r.valor_entrada} />
              ) : null}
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
