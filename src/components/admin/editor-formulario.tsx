"use client";

import { ArrowDown, ArrowUp, Lock, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";

import { salvarFormulario } from "@/app/actions/formulario";
import {
  Area,
  Aviso,
  BarraSalvar,
  Botao,
  Campo,
  Cartao,
  Entrada,
  Etiqueta,
  Selecao,
  TituloBloco,
} from "@/components/admin/ui";
import {
  FIXAS,
  LIMITES,
  type ConfigFormulario,
  type Pergunta,
  type TipoPergunta,
} from "@/lib/formulario";
import { cn } from "@/lib/utils";

/**
 * O editor das perguntas do cadastro.
 *
 * Cada pergunta é um cartão: texto, apoio, opções (uma por linha), se
 * está ligada e se é obrigatória. As setas mudam a ordem. Nome e
 * WhatsApp ficam sempre (com cadeado): sem eles não há com quem falar.
 * As perguntas do sistema (profissão, renda...) só desligam; as novas,
 * criadas aqui, podem ser apagadas.
 *
 * Nada é gravado até clicar em Salvar. O servidor confere tudo de novo.
 */

const NOMES_DO_CAMPO: Record<Pergunta["campo"], string> = {
  nome: "Nome",
  contato: "WhatsApp",
  profissao: "Profissão",
  idade: "Idade",
  empreendimento: "Empreendimento",
  objetivo: "Objetivo",
  renda: "Renda",
  entrada: "Entrada",
  livre: "Pergunta nova",
};

const TIPOS_LIVRES: { valor: TipoPergunta; rotulo: string }[] = [
  { valor: "texto", rotulo: "Texto curto" },
  { valor: "numero", rotulo: "Número" },
  { valor: "escolha", rotulo: "Escolha entre opções" },
];

export function EditorFormulario({
  inicial,
  empreendimentos,
}: {
  inicial: ConfigFormulario;
  empreendimentos: { id: string; nome: string }[];
}) {
  const [config, setConfig] = useState(inicial);
  const [mudou, setMudou] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [salvando, iniciar] = useTransition();

  function mudar(proximo: ConfigFormulario) {
    setConfig(proximo);
    setMudou(true);
    setAviso(null);
  }

  function mudarPergunta(i: number, parte: Partial<Pergunta>) {
    mudar({
      ...config,
      perguntas: config.perguntas.map((p, j) => (j === i ? { ...p, ...parte } : p)),
    });
  }

  function mover(i: number, passo: -1 | 1) {
    const lista = [...config.perguntas];
    const j = i + passo;
    if (j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    mudar({ ...config, perguntas: lista });
  }

  function remover(i: number) {
    mudar({ ...config, perguntas: config.perguntas.filter((_, j) => j !== i) });
  }

  function adicionar() {
    const id = `p${Date.now().toString(36)}`;
    mudar({
      ...config,
      perguntas: [
        ...config.perguntas,
        {
          id,
          campo: "livre",
          tipo: "texto",
          rotulo: "",
          pergunta: "",
          apoio: "",
          placeholder: "",
          opcoes: [],
          obrigatoria: true,
          ativa: true,
        },
      ],
    });
  }

  function salvar(json: string) {
    iniciar(async () => {
      const r = await salvarFormulario(json);
      setAviso({ ok: r.ok, texto: r.mensagem });
      if (r.ok) setMudou(false);
    });
  }

  function marcarEmpreendimento(id: string, marcado: boolean) {
    const atuais = new Set(config.empreendimentos);
    if (marcado) atuais.add(id);
    else atuais.delete(id);
    mudar({ ...config, empreendimentos: [...atuais] });
  }

  const cheio = config.perguntas.length >= LIMITES.perguntas;

  return (
    <div className="space-y-6">
      <Aviso>
        Dica: escreva <strong>{"{nome}"}</strong> no texto de uma pergunta para
        ela chamar a pessoa pelo primeiro nome, como em “Prazer, {"{nome}"}!
        Qual é o seu WhatsApp?”. Toda resposta vai na mensagem do WhatsApp e
        aparece em Cadastros.
      </Aviso>

      <ol className="space-y-4">
        {config.perguntas.map((p, i) => (
          <li key={p.id}>
            <CartaoPergunta
              pergunta={p}
              numero={i + 1}
              primeira={i === 0}
              ultima={i === config.perguntas.length - 1}
              aoMudar={(parte) => mudarPergunta(i, parte)}
              aoMover={(passo) => mover(i, passo)}
              aoRemover={() => remover(i)}
            />
          </li>
        ))}
      </ol>

      <Botao type="button" tom="neutro" onClick={adicionar} disabled={cheio}>
        <Plus className="h-4 w-4" />
        {cheio ? `Limite de ${LIMITES.perguntas} perguntas` : "Adicionar pergunta"}
      </Botao>

      <Cartao className="p-5 sm:p-7">
        <TituloBloco apoio="Os empreendimentos que aparecem como opção na pergunta do empreendimento. Sem nenhum marcado, aparecem todos os publicados. Quem vem da ficha de um empreendimento pula essa pergunta.">
          Empreendimentos na pergunta
        </TituloBloco>
        {empreendimentos.length ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {empreendimentos.map((e) => (
              <label
                key={e.id}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-[var(--borda)] px-3.5 text-sm"
              >
                <input
                  type="checkbox"
                  checked={config.empreendimentos.includes(e.id)}
                  onChange={(ev) => marcarEmpreendimento(e.id, ev.target.checked)}
                  className="h-5 w-5 accent-[var(--color-verde-800)]"
                />
                {e.nome}
              </label>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[var(--fg-tenue)]">
            Nenhum empreendimento publicado ainda.
          </p>
        )}
        <p className="mt-3 text-xs text-[var(--fg-tenue)]">
          {config.empreendimentos.length
            ? `${config.empreendimentos.length} marcado(s). A opção “Ainda não sei” aparece sempre.`
            : "Nenhum marcado: aparecem todos os publicados."}
        </p>
      </Cartao>

      {aviso ? <Aviso tipo={aviso.ok ? "ok" : "erro"}>{aviso.texto}</Aviso> : null}

      <BarraSalvar>
        <Botao
          type="button"
          onClick={() => salvar(JSON.stringify(config))}
          disabled={salvando || !mudou}
        >
          {salvando ? "Salvando…" : mudou ? "Salvar formulário" : "Tudo salvo"}
        </Botao>
        <Botao
          type="button"
          tom="suave"
          disabled={salvando}
          onClick={() => {
            if (
              window.confirm(
                "Voltar às perguntas padrão? As mudanças feitas aqui serão perdidas.",
              )
            )
              salvar("padrao");
          }}
        >
          Restaurar padrão
        </Botao>
        {mudou ? (
          <span className="text-xs text-[var(--fg-tenue)]">Há mudanças não salvas.</span>
        ) : null}
      </BarraSalvar>
    </div>
  );
}

function CartaoPergunta({
  pergunta: p,
  numero,
  primeira,
  ultima,
  aoMudar,
  aoMover,
  aoRemover,
}: {
  pergunta: Pergunta;
  numero: number;
  primeira: boolean;
  ultima: boolean;
  aoMudar: (parte: Partial<Pergunta>) => void;
  aoMover: (passo: -1 | 1) => void;
  aoRemover: () => void;
}) {
  const fixa = FIXAS.includes(p.campo);
  const livre = p.campo === "livre";
  const temOpcoes = p.tipo === "escolha" && p.campo !== "empreendimento";
  const temCampo = p.tipo !== "escolha";

  return (
    <Cartao className={cn("p-5 sm:p-6", !p.ativa && "opacity-70")}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="tabular grid h-7 min-w-7 place-items-center rounded-full bg-[var(--color-verde-950)] px-2 text-[0.6875rem] font-semibold text-[var(--color-ouro-300)]">
            {String(numero).padStart(2, "0")}
          </span>
          <span className="font-medium">{NOMES_DO_CAMPO[p.campo]}</span>
          {fixa ? (
            <Etiqueta>
              <Lock className="mr-1 inline h-3 w-3" />
              Sempre no formulário
            </Etiqueta>
          ) : p.ativa ? (
            <Etiqueta tom="verde">Ligada</Etiqueta>
          ) : (
            <Etiqueta>Desligada</Etiqueta>
          )}
        </div>
        <div className="flex items-center gap-1">
          <BotaoIcone rotulo="Subir" onClick={() => aoMover(-1)} disabled={primeira}>
            <ArrowUp className="h-4 w-4" />
          </BotaoIcone>
          <BotaoIcone rotulo="Descer" onClick={() => aoMover(1)} disabled={ultima}>
            <ArrowDown className="h-4 w-4" />
          </BotaoIcone>
          {livre ? (
            <BotaoIcone
              rotulo="Apagar pergunta"
              onClick={() => {
                if (window.confirm("Apagar esta pergunta?")) aoRemover();
              }}
            >
              <Trash2 className="h-4 w-4" />
            </BotaoIcone>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          rotulo="Pergunta"
          apoio="O texto grande, que a pessoa lê. Pode usar {nome}."
          className="sm:col-span-2"
        >
          <Entrada
            value={p.pergunta}
            maxLength={LIMITES.texto}
            onChange={(e) => aoMudar({ pergunta: e.target.value })}
            placeholder="Ex.: Você já tem algum imóvel?"
          />
        </Campo>
        <Campo
          rotulo="Texto de apoio"
          apoio="A linha menor embaixo da pergunta. Pode ficar vazia."
          className="sm:col-span-2"
        >
          <Entrada
            value={p.apoio}
            maxLength={LIMITES.texto}
            onChange={(e) => aoMudar({ apoio: e.target.value })}
          />
        </Campo>
        <Campo
          rotulo="Nome curto"
          apoio="Como a resposta aparece no resumo, no WhatsApp e em Cadastros. Ex.: Idade."
        >
          <Entrada
            value={p.rotulo}
            maxLength={40}
            onChange={(e) => aoMudar({ rotulo: e.target.value })}
          />
        </Campo>
        {livre ? (
          <Campo rotulo="Tipo de resposta">
            <Selecao
              value={p.tipo}
              onChange={(e) => aoMudar({ tipo: e.target.value as TipoPergunta })}
            >
              {TIPOS_LIVRES.map((t) => (
                <option key={t.valor} value={t.valor}>
                  {t.rotulo}
                </option>
              ))}
            </Selecao>
          </Campo>
        ) : null}
        {temCampo ? (
          <Campo rotulo="Exemplo no campo" apoio="O texto clarinho dentro do campo vazio.">
            <Entrada
              value={p.placeholder}
              maxLength={80}
              onChange={(e) => aoMudar({ placeholder: e.target.value })}
            />
          </Campo>
        ) : null}
        {temOpcoes ? (
          <Campo
            rotulo="Opções"
            apoio={`Uma por linha, até ${LIMITES.opcoes}. A pessoa escolhe uma.`}
            className="sm:col-span-2"
          >
            <Area
              rows={Math.max(3, p.opcoes.length + 1)}
              value={p.opcoes.join("\n")}
              onChange={(e) =>
                aoMudar({
                  opcoes: e.target.value.split("\n").slice(0, LIMITES.opcoes),
                })
              }
            />
          </Campo>
        ) : null}
        {p.campo === "empreendimento" ? (
          <p className="text-sm text-[var(--fg-tenue)] sm:col-span-2">
            As opções são os empreendimentos marcados no fim desta página.
          </p>
        ) : null}
      </div>

      {!fixa ? (
        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
          <Interruptor
            rotulo="Ligada"
            ligado={p.ativa}
            aoMudar={(ativa) => aoMudar({ ativa })}
          />
          <Interruptor
            rotulo="Obrigatória"
            ligado={p.obrigatoria}
            aoMudar={(obrigatoria) => aoMudar({ obrigatoria })}
          />
        </div>
      ) : null}
    </Cartao>
  );
}

function BotaoIcone({
  rotulo,
  children,
  ...props
}: React.ComponentProps<"button"> & { rotulo: string }) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      title={rotulo}
      className="grid h-10 w-10 place-items-center rounded-full text-[var(--fg-suave)] transition-colors hover:bg-[var(--bg-fundo)] hover:text-[var(--fg)] disabled:opacity-30"
      {...props}
    >
      {children}
    </button>
  );
}

function Interruptor({
  rotulo,
  ligado,
  aoMudar,
}: {
  rotulo: string;
  ligado: boolean;
  aoMudar: (v: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
      <input
        type="checkbox"
        role="switch"
        checked={ligado}
        onChange={(e) => aoMudar(e.target.checked)}
        className="h-5 w-5 accent-[var(--color-verde-800)]"
      />
      {rotulo}
    </label>
  );
}
