"use client";

import { Check, KeyRound, Plus, Trash2, X } from "lucide-react";
import { useActionState, useState, useTransition } from "react";

import {
  definirSenhaCorretor,
  mudarSituacaoCorretor,
  removerCorretor,
  salvarMaterialDoCorretor,
  salvarRegrasDoPortal,
  type Resposta,
} from "@/app/actions/corretores";
import {
  Abas,
  Area,
  Aviso,
  Botao,
  Campo,
  Cartao,
  Entrada,
  Etiqueta,
  Salvar,
  TituloBloco,
  Vazio,
} from "@/components/admin/ui";
import { Handshake } from "lucide-react";

type Corretor = {
  id: string;
  nome: string;
  cpf: string;
  creci: string | null;
  whatsapp: string;
  email: string;
  situacao: string;
  ultimo_acesso: string | null;
  created_at: string;
  aprovado_em: string | null;
};

type Regras = {
  comissao_com_creci: number;
  comissao_sem_creci: number;
  regras: string | null;
  aviso: string | null;
};

type Obra = {
  id: string;
  nome: string;
  slug: string;
  condicoes: string;
  materiais: { titulo: string; url: string }[];
};

const ABAS = [
  { id: "corretores", rotulo: "Corretores" },
  { id: "materiais", rotulo: "Materiais e condições" },
  { id: "regras", rotulo: "Comissão e avisos" },
] as const;

type Aba = (typeof ABAS)[number]["id"];

const FILTROS = [
  { id: "pendente", rotulo: "Aguardando aprovação" },
  { id: "aprovado", rotulo: "Aprovados" },
  { id: "bloqueado", rotulo: "Suspensos" },
  { id: "todos", rotulo: "Todos" },
] as const;

function data(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Santarem" });
}

/** "há 3 dias", "há 2 meses": para a CS ver quem sumiu. */
function haQuanto(iso: string | null) {
  if (!iso) return "Nunca entrou";
  const dias = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  if (dias < 1) return "Entrou hoje";
  if (dias === 1) return "Entrou ontem";
  if (dias < 60) return `Entrou há ${dias} dias`;
  return `Entrou há ${Math.floor(dias / 30)} meses`;
}

function cpfVisivel(cpf: string) {
  return cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
}

function zapDe(numero: string) {
  let d = numero.replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return `https://wa.me/${d}`;
}

export function PainelCorretores({
  corretores,
  regras,
  obras,
}: {
  corretores: Corretor[];
  regras: Regras;
  obras: Obra[];
}) {
  const pendentes = corretores.filter((c) => c.situacao === "pendente").length;
  const [aba, setAba] = useState<Aba>("corretores");
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["id"]>(
    pendentes ? "pendente" : "aprovado",
  );

  const lista =
    filtro === "todos" ? corretores : corretores.filter((c) => c.situacao === filtro);

  return (
    <div className="space-y-6">
      <Abas itens={ABAS} atual={aba} aoEscolher={setAba} />

      {aba === "corretores" ? (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {FILTROS.map((f) => {
              const n =
                f.id === "todos"
                  ? corretores.length
                  : corretores.filter((c) => c.situacao === f.id).length;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFiltro(f.id)}
                  aria-pressed={filtro === f.id}
                  className={
                    "min-h-10 rounded-full border px-4 text-sm transition-colors " +
                    (filtro === f.id
                      ? "border-[var(--color-verde-950)] bg-[var(--color-verde-950)] text-white"
                      : "border-[var(--borda)] bg-[var(--bg-elevado)] text-[var(--fg-suave)] hover:text-[var(--fg)]")
                  }
                >
                  {f.rotulo} <span className="tabular opacity-70">{n}</span>
                </button>
              );
            })}
          </div>

          {lista.length ? (
            <ul className="space-y-3">
              {lista.map((c) => (
                <li key={c.id}>
                  <CartaoCorretor corretor={c} />
                </li>
              ))}
            </ul>
          ) : (
            <Vazio
              icone={<Handshake className="h-6 w-6" />}
              titulo="Ninguém aqui"
              texto={
                filtro === "pendente"
                  ? "Nenhum corretor esperando aprovação. Mande o link de cadastro no grupo dos corretores."
                  : "Nenhum corretor nesta situação."
              }
            />
          )}
        </div>
      ) : null}

      {aba === "materiais" ? (
        <div className="space-y-5">
          <Aviso>
            Para cada empreendimento: as condições de venda (texto livre) e os
            links dos materiais no Google Drive (apresentação, tabela, fotos,
            vídeos). No Drive, deixe o compartilhamento como “qualquer pessoa
            com o link”. As unidades e a situação de cada uma vêm de
            Empreendimentos → Unidades.
          </Aviso>
          {obras.length ? (
            obras.map((o) => <CartaoMaterial key={o.id} obra={o} />)
          ) : (
            <p className="text-sm text-[var(--fg-tenue)]">Nenhum empreendimento publicado.</p>
          )}
        </div>
      ) : null}

      {aba === "regras" ? <FormRegras regras={regras} /> : null}
    </div>
  );
}

function CartaoCorretor({ corretor: c }: { corretor: Corretor }) {
  const [pendente, iniciar] = useTransition();
  const [aviso, setAviso] = useState<Resposta | null>(null);
  const [senha, setSenha] = useState<string | null>(null);

  const agir = (fn: () => Promise<Resposta>) =>
    iniciar(async () => {
      setAviso(await fn());
    });

  return (
    <Cartao className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">{c.nome}</p>
            {c.situacao === "pendente" ? (
              <Etiqueta tom="ouro">Aguardando</Etiqueta>
            ) : c.situacao === "aprovado" ? (
              <Etiqueta tom="verde">Aprovado</Etiqueta>
            ) : (
              <Etiqueta>Suspenso</Etiqueta>
            )}
            <Etiqueta>{c.creci ? `CRECI ${c.creci}` : "Sem CRECI"}</Etiqueta>
          </div>
          <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm text-[var(--fg-suave)] sm:grid-cols-2">
            <div>CPF {cpfVisivel(c.cpf)}</div>
            <div>
              <a href={zapDe(c.whatsapp)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                {c.whatsapp}
              </a>
            </div>
            <div className="truncate">{c.email}</div>
            <div>
              Pediu em {data(c.created_at)} · <strong className="font-medium">{haQuanto(c.ultimo_acesso)}</strong>
            </div>
          </dl>
        </div>

        <div className="flex flex-wrap gap-2">
          {c.situacao !== "aprovado" ? (
            <Botao
              type="button"
              disabled={pendente}
              onClick={() => agir(() => mudarSituacaoCorretor(c.id, "aprovado"))}
            >
              <Check className="h-4 w-4" />
              {c.situacao === "bloqueado" ? "Reativar" : "Aprovar"}
            </Botao>
          ) : (
            <Botao
              type="button"
              tom="neutro"
              disabled={pendente}
              onClick={() => {
                if (window.confirm(`Suspender o acesso de ${c.nome}?`))
                  agir(() => mudarSituacaoCorretor(c.id, "bloqueado"));
              }}
            >
              <X className="h-4 w-4" />
              Suspender
            </Botao>
          )}
          {c.situacao === "pendente" ? (
            <Botao
              type="button"
              tom="neutro"
              disabled={pendente}
              onClick={() => {
                if (window.confirm(`Recusar o cadastro de ${c.nome}? O acesso fica suspenso.`))
                  agir(() => mudarSituacaoCorretor(c.id, "bloqueado"));
              }}
            >
              Recusar
            </Botao>
          ) : null}
          <Botao
            type="button"
            tom="suave"
            disabled={pendente}
            onClick={() => setSenha(senha === null ? "" : null)}
          >
            <KeyRound className="h-4 w-4" />
            Senha
          </Botao>
          <Botao
            type="button"
            tom="suave"
            disabled={pendente}
            aria-label={`Remover ${c.nome}`}
            onClick={() => {
              if (window.confirm(`Remover ${c.nome}? A conta é apagada e não volta.`))
                agir(() => removerCorretor(c.id));
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Botao>
        </div>
      </div>

      {senha !== null ? (
        <form
          className="mt-4 flex flex-wrap items-end gap-3 border-t border-[var(--borda)] pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            agir(async () => {
              const r = await definirSenhaCorretor(c.id, senha);
              if (r.ok) setSenha(null);
              return r;
            });
          }}
        >
          <Campo rotulo="Senha nova" apoio="Para quem esqueceu a senha. Mínimo de 8 caracteres." className="min-w-56 flex-1">
            <Entrada
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              autoComplete="new-password"
              minLength={8}
            />
          </Campo>
          <Botao type="submit" disabled={pendente || senha.length < 8}>
            Definir senha
          </Botao>
        </form>
      ) : null}

      {aviso ? (
        <div className="mt-4">
          <Aviso tipo={aviso.ok ? "ok" : "erro"}>{aviso.mensagem}</Aviso>
        </div>
      ) : null}
    </Cartao>
  );
}

function CartaoMaterial({ obra }: { obra: Obra }) {
  const [condicoes, setCondicoes] = useState(obra.condicoes);
  const [materiais, setMateriais] = useState(
    obra.materiais.length ? obra.materiais : [{ titulo: "", url: "" }],
  );
  const [aviso, setAviso] = useState<Resposta | null>(null);
  const [pendente, iniciar] = useTransition();

  const mudar = (i: number, parte: Partial<{ titulo: string; url: string }>) =>
    setMateriais((lista) => lista.map((m, j) => (j === i ? { ...m, ...parte } : m)));

  return (
    <Cartao className="p-5 sm:p-7">
      <TituloBloco>{obra.nome}</TituloBloco>
      <div className="space-y-5">
        <Campo
          rotulo="Condições e detalhes"
          apoio="Formas de pagamento, entrada, parcelas, prazo de reserva, o que o corretor precisa saber. Cada linha vira uma linha na área do corretor."
        >
          <Area
            rows={5}
            maxLength={4000}
            value={condicoes}
            onChange={(e) => setCondicoes(e.target.value)}
            placeholder={"Entrada a partir de 20%\nParcelamento direto com a CS em até 120 meses\nReserva válida por 24 horas"}
          />
        </Campo>

        <div>
          <p className="text-[0.8125rem] font-medium">Materiais (links do Google Drive)</p>
          <ul className="mt-2 space-y-2">
            {materiais.map((m, i) => (
              <li key={i} className="grid gap-2 sm:grid-cols-[minmax(0,14rem)_1fr_auto]">
                <Entrada
                  aria-label="Nome do material"
                  placeholder="Ex.: Apresentação"
                  value={m.titulo}
                  maxLength={80}
                  onChange={(e) => mudar(i, { titulo: e.target.value })}
                />
                <Entrada
                  aria-label="Link do material"
                  placeholder="https://drive.google.com/..."
                  value={m.url}
                  inputMode="url"
                  onChange={(e) => mudar(i, { url: e.target.value })}
                />
                <Botao
                  type="button"
                  tom="suave"
                  aria-label="Tirar este material"
                  onClick={() => setMateriais((lista) => lista.filter((_, j) => j !== i))}
                >
                  <Trash2 className="h-4 w-4" />
                </Botao>
              </li>
            ))}
          </ul>
          <Botao
            type="button"
            tom="neutro"
            className="mt-3"
            onClick={() => setMateriais((lista) => [...lista, { titulo: "", url: "" }])}
          >
            <Plus className="h-4 w-4" />
            Adicionar material
          </Botao>
        </div>

        {aviso ? <Aviso tipo={aviso.ok ? "ok" : "erro"}>{aviso.mensagem}</Aviso> : null}

        <Botao
          type="button"
          disabled={pendente}
          onClick={() =>
            iniciar(async () => {
              setAviso(await salvarMaterialDoCorretor(obra.id, condicoes, materiais));
            })
          }
        >
          {pendente ? "Salvando…" : "Salvar"}
        </Botao>
      </div>
    </Cartao>
  );
}

function FormRegras({ regras }: { regras: Regras }) {
  const [estado, acao] = useActionState<Resposta | null, FormData>(salvarRegrasDoPortal, null);
  return (
    <Cartao className="p-5 sm:p-7">
      <form action={acao} className="space-y-5">
        <TituloBloco apoio="A comissão aparece para cada corretor conforme o cadastro: com CRECI informado, a primeira; sem CRECI, a segunda.">
          Comissão
        </TituloBloco>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Com CRECI (%)">
            <Entrada
              name="comissao_com_creci"
              inputMode="decimal"
              defaultValue={String(regras.comissao_com_creci).replace(".", ",")}
            />
          </Campo>
          <Campo rotulo="Sem CRECI (%)">
            <Entrada
              name="comissao_sem_creci"
              inputMode="decimal"
              defaultValue={String(regras.comissao_sem_creci).replace(".", ",")}
            />
          </Campo>
        </div>
        <Campo
          rotulo="Aviso no topo"
          apoio="Um recado em destaque para todos os corretores, como um lançamento ou uma mudança de tabela. Vazio, não aparece."
        >
          <Area name="aviso" rows={3} maxLength={1000} defaultValue={regras.aviso ?? ""} />
        </Campo>
        <Campo
          rotulo="Regras para corretores parceiros"
          apoio="Aparece no fim da tela inicial da área do corretor."
        >
          <Area name="regras" rows={6} maxLength={4000} defaultValue={regras.regras ?? ""} />
        </Campo>
        {estado ? <Aviso tipo={estado.ok ? "ok" : "erro"}>{estado.mensagem}</Aviso> : null}
        <Salvar />
      </form>
    </Cartao>
  );
}
