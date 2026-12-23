/**
 * As perguntas do cadastro (/cadastro), editáveis pelo painel.
 *
 * A configuração mora em site_settings, na chave "formulario". Sem ela
 * (banco recém-criado, ou antes de alguém salvar pelo painel), vale o
 * PADRAO daqui. O que vem do banco passa sempre por normalizarFormulario:
 * o que estiver faltando ou torto volta ao padrão, e o formulário nunca
 * quebra por causa de um campo mexido à mão.
 *
 * Cada pergunta tem um "campo", que diz para onde vai a resposta:
 *
 *   nome, contato     sempre ligadas e obrigatórias (sem elas não há
 *                     com quem falar); o texto da pergunta pode mudar
 *   profissao, renda, entrada
 *                     vão para as colunas de mesmo nome em leads
 *   empreendimento    a lista vem do banco, filtrada pelo painel
 *   idade, objetivo, livre
 *                     só na lista de respostas do cadastro (leads.respostas)
 *
 * Toda resposta vai também para a mensagem do WhatsApp e para a lista de
 * respostas, na ordem em que foram feitas.
 */

export type CampoPergunta =
  | "nome"
  | "contato"
  | "profissao"
  | "idade"
  | "empreendimento"
  | "objetivo"
  | "renda"
  | "entrada"
  | "livre";

export type TipoPergunta = "texto" | "numero" | "telefone" | "escolha";

export type Pergunta = {
  /** Estável: não muda quando o texto muda. */
  id: string;
  campo: CampoPergunta;
  tipo: TipoPergunta;
  /** Aceita {nome}, trocado pelo primeiro nome de quem responde. */
  pergunta: string;
  apoio: string;
  placeholder: string;
  /** Só para tipo "escolha" (menos empreendimento, que vem do banco). */
  opcoes: string[];
  obrigatoria: boolean;
  ativa: boolean;
  /** Rótulo curto no resumo, na mensagem e no painel ("Renda"). */
  rotulo: string;
};

export type ConfigFormulario = {
  perguntas: Pergunta[];
  /** Ids dos empreendimentos que aparecem na pergunta. Vazio: todos. */
  empreendimentos: string[];
};

/** Perguntas que não saem do formulário nem ficam opcionais. */
export const FIXAS: readonly CampoPergunta[] = ["nome", "contato"];

/** Perguntas que existem uma vez só (as "livre" podem repetir). */
export const UNICAS: readonly CampoPergunta[] = [
  "nome",
  "contato",
  "profissao",
  "idade",
  "empreendimento",
  "objetivo",
  "renda",
  "entrada",
];

export const LIMITES = {
  perguntas: 20,
  opcoes: 10,
  texto: 200,
  opcao: 80,
} as const;

export const PADRAO: ConfigFormulario = {
  empreendimentos: [],
  perguntas: [
    {
      id: "nome",
      campo: "nome",
      tipo: "texto",
      rotulo: "Nome",
      pergunta: "Para começar, qual é o seu nome?",
      apoio:
        "Leva menos de um minuto. No fim, você fala com a CS direto no WhatsApp.",
      placeholder: "Seu nome completo",
      opcoes: [],
      obrigatoria: true,
      ativa: true,
    },
    {
      id: "contato",
      campo: "contato",
      tipo: "telefone",
      rotulo: "WhatsApp",
      pergunta: "Prazer, {nome}! Qual é o seu WhatsApp?",
      apoio: "Com DDD. É por ele que o consultor vai falar com você.",
      placeholder: "(93) 99999-9999",
      opcoes: [],
      obrigatoria: true,
      ativa: true,
    },
    {
      id: "profissao",
      campo: "profissao",
      tipo: "texto",
      rotulo: "Profissão",
      pergunta: "Qual é a sua profissão?",
      apoio: "Ajuda o consultor a indicar o melhor caminho de financiamento.",
      placeholder: "Ex.: professora, servidor público, autônomo",
      opcoes: [],
      obrigatoria: true,
      ativa: true,
    },
    {
      id: "idade",
      campo: "idade",
      tipo: "numero",
      rotulo: "Idade",
      pergunta: "Quantos anos você tem?",
      apoio: "A idade entra no cálculo do prazo do financiamento.",
      placeholder: "Ex.: 32",
      opcoes: [],
      obrigatoria: true,
      ativa: true,
    },
    {
      id: "empreendimento",
      campo: "empreendimento",
      tipo: "escolha",
      rotulo: "Interesse",
      pergunta: "Qual empreendimento chamou a sua atenção?",
      apoio: "",
      placeholder: "",
      opcoes: [],
      obrigatoria: true,
      ativa: true,
    },
    {
      id: "objetivo",
      campo: "objetivo",
      tipo: "escolha",
      rotulo: "Objetivo",
      pergunta: "O imóvel é para morar ou para investir?",
      apoio: "",
      placeholder: "",
      opcoes: ["Para morar", "Para investir", "Os dois"],
      obrigatoria: true,
      ativa: true,
    },
    {
      id: "renda",
      campo: "renda",
      tipo: "escolha",
      rotulo: "Renda mensal",
      pergunta: "Qual é a sua renda mensal, mais ou menos?",
      apoio: "Fica só entre você e a CS.",
      placeholder: "",
      opcoes: [
        "De R$ 3 mil a R$ 10 mil",
        "De R$ 10 mil a R$ 20 mil",
        "Acima de R$ 20 mil",
      ],
      obrigatoria: true,
      ativa: true,
    },
    {
      id: "entrada",
      campo: "entrada",
      tipo: "escolha",
      rotulo: "Entrada",
      pergunta: "Quanto você tem hoje para a entrada?",
      apoio: "",
      placeholder: "",
      opcoes: [
        "Até R$ 30 mil",
        "De R$ 30 mil a R$ 60 mil",
        "De R$ 60 mil a R$ 100 mil",
        "Acima de R$ 100 mil",
      ],
      obrigatoria: true,
      ativa: true,
    },
  ],
};

const CAMPOS: readonly CampoPergunta[] = [...UNICAS, "livre"];
const TIPOS: readonly TipoPergunta[] = ["texto", "numero", "telefone", "escolha"];

/** O tipo que cada campo do sistema precisa ter. "livre" escolhe. */
const TIPO_DO_CAMPO: Partial<Record<CampoPergunta, TipoPergunta>> = {
  nome: "texto",
  contato: "telefone",
  profissao: "texto",
  idade: "numero",
  empreendimento: "escolha",
  objetivo: "escolha",
  renda: "escolha",
  entrada: "escolha",
};

function texto(valor: unknown, reserva: string, max: number = LIMITES.texto) {
  return typeof valor === "string" ? valor.trim().slice(0, max) : reserva;
}

/** O que veio do banco (ou do painel), já no formato certo. */
export function normalizarFormulario(bruto: unknown): ConfigFormulario {
  const obj =
    bruto && typeof bruto === "object" ? (bruto as Record<string, unknown>) : {};
  const lista = Array.isArray(obj.perguntas) ? obj.perguntas : null;
  if (!lista || lista.length === 0) return structuredClone(PADRAO);

  const vistos = new Set<string>();
  const usados = new Set<CampoPergunta>();
  const perguntas: Pergunta[] = [];

  for (const item of lista.slice(0, LIMITES.perguntas)) {
    if (!item || typeof item !== "object") continue;
    const p = item as Record<string, unknown>;
    const campo = CAMPOS.includes(p.campo as CampoPergunta)
      ? (p.campo as CampoPergunta)
      : "livre";
    if (campo !== "livre" && usados.has(campo)) continue;

    const base = PADRAO.perguntas.find((x) => x.campo === campo);
    let id = texto(p.id, "", 40).replace(/[^a-z0-9_-]/gi, "") || `p${perguntas.length + 1}`;
    if (campo !== "livre") id = campo;
    while (vistos.has(id)) id = `${id}_`;

    const tipo =
      TIPO_DO_CAMPO[campo] ??
      (TIPOS.includes(p.tipo as TipoPergunta) && p.tipo !== "telefone"
        ? (p.tipo as TipoPergunta)
        : "texto");

    const opcoes =
      tipo === "escolha" && campo !== "empreendimento"
        ? (Array.isArray(p.opcoes) ? p.opcoes : [])
            .map((o) => texto(o, "", LIMITES.opcao))
            .filter(Boolean)
            .slice(0, LIMITES.opcoes)
        : [];

    const fixa = FIXAS.includes(campo);
    const pergunta: Pergunta = {
      id,
      campo,
      tipo,
      rotulo: texto(p.rotulo, base?.rotulo ?? "", 40) || base?.rotulo || "Resposta",
      pergunta: texto(p.pergunta, base?.pergunta ?? "") || base?.pergunta || "",
      apoio: texto(p.apoio, base?.apoio ?? ""),
      placeholder: texto(p.placeholder, base?.placeholder ?? "", 80),
      opcoes,
      obrigatoria: fixa || p.obrigatoria !== false,
      ativa: fixa || p.ativa !== false,
    };

    // Pergunta sem texto, ou de escolha sem opção, não tem como aparecer.
    if (!pergunta.pergunta) continue;
    if (tipo === "escolha" && campo !== "empreendimento" && opcoes.length === 0)
      pergunta.ativa = false;

    vistos.add(id);
    usados.add(campo);
    perguntas.push(pergunta);
  }

  // Sem nome e WhatsApp não há cadastro: voltam, no começo, se sumiram.
  for (const campo of [...FIXAS].reverse()) {
    if (!usados.has(campo)) {
      perguntas.unshift(structuredClone(PADRAO.perguntas.find((x) => x.campo === campo)!));
    }
  }

  const empreendimentos = (Array.isArray(obj.empreendimentos) ? obj.empreendimentos : [])
    .filter((v): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v))
    .slice(0, 50);

  return { perguntas, empreendimentos };
}

/** "Prazer, {nome}!" com o primeiro nome, ou sem ele, se ainda não há. */
export function comNome(textoPergunta: string, nome: string) {
  if (nome) return textoPergunta.replaceAll("{nome}", nome);
  // Sem nome: tira o "{nome}" e a pontuação que sobra em volta dele.
  return textoPergunta
    .replace(/[,\s]*\{nome\}([!.?]?)[,]?\s*/g, (_m, fim: string) =>
      fim ? `${fim} ` : " ",
    )
    .replace(/^(Prazer|Olá|Oi)!\s*/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
