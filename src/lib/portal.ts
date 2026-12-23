import "server-only";

import { lerMateriais, type Material } from "@/lib/corretor";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * O que a área do corretor mostra. Chamar só depois de
 * exigirCorretorAprovado(): as condições e os materiais vêm de tabelas
 * sem leitura pública, com a chave de serviço.
 *
 * Unidades e empreendimentos são os mesmos do site (publicados), lidos
 * pela chave pública. A situação de cada unidade é a que a CS marca no
 * painel, ou a que o sistema de vendas manda (api/integracao/unidades).
 */

export type Contagem = { disponivel: number; reservada: number; vendida: number };

export type ResumoEmpreendimento = {
  id: string;
  slug: string;
  nome: string;
  situacao: string;
  andamento_obra: number | null;
  previsao_entrega: string | null;
  imagem_principal: string | null;
  contagem: Contagem;
  atualizado: string | null;
};

function contar(lista: { situacao: string }[]): Contagem {
  const c: Contagem = { disponivel: 0, reservada: 0, vendida: 0 };
  for (const u of lista) {
    if (u.situacao in c) c[u.situacao as keyof Contagem]++;
  }
  return c;
}

export async function listarDoPortal(): Promise<ResumoEmpreendimento[]> {
  const supabase = createPublicClient();
  const [{ data: obras }, { data: unidades }] = await Promise.all([
    supabase
      .from("empreendimentos")
      .select("id, slug, nome, situacao, andamento_obra, previsao_entrega, imagem_principal")
      .eq("status", "publicado")
      .order("ordem"),
    supabase
      .from("unidades")
      .select("empreendimento_id, situacao, updated_at")
      .eq("status", "publicado"),
  ]);

  return (obras ?? []).map((o) => {
    const deste = (unidades ?? []).filter((u) => u.empreendimento_id === o.id);
    return {
      ...o,
      contagem: contar(deste),
      atualizado: deste.reduce<string | null>(
        (maior, u) => (!maior || u.updated_at > maior ? u.updated_at : maior),
        null,
      ),
    };
  });
}

export type UnidadeDoPortal = {
  id: string;
  identificacao: string;
  tipo: string | null;
  andar: string | null;
  area_construida: string | null;
  terreno_area: string | null;
  valor: number | null;
  situacao: string;
  observacao: string | null;
  updated_at: string;
};

export async function lerDoPortal(slug: string) {
  const supabase = createPublicClient();
  const { data: obra } = await supabase
    .from("empreendimentos")
    .select(
      "id, slug, nome, situacao, andamento_obra, previsao_entrega, imagem_principal, bairro, cidade, endereco, valor_a_partir_de, area_construida",
    )
    .eq("slug", slug)
    .eq("status", "publicado")
    .maybeSingle();
  if (!obra) return null;

  const [{ data: unidades }, { data: plantas }, { data: extra }] = await Promise.all([
    supabase
      .from("unidades")
      .select(
        "id, identificacao, andar, area_construida, terreno_area, valor, situacao, observacao, updated_at, ordem, tipo:tipos_unidade (nome)",
      )
      .eq("empreendimento_id", obra.id)
      .eq("status", "publicado")
      .order("ordem"),
    supabase
      .from("empreendimento_imagens")
      .select("id, url")
      .eq("empreendimento_id", obra.id)
      .eq("categoria", "planta")
      .order("ordem"),
    createAdminClient()
      .from("corretor_empreendimento")
      .select("condicoes, materiais, updated_at")
      .eq("empreendimento_id", obra.id)
      .maybeSingle(),
  ]);

  const lista: UnidadeDoPortal[] = (unidades ?? []).map((u) => ({
    id: u.id,
    identificacao: u.identificacao,
    tipo: (u.tipo as { nome: string } | null)?.nome ?? null,
    andar: u.andar,
    area_construida: u.area_construida,
    terreno_area: u.terreno_area,
    valor: u.valor,
    situacao: u.situacao,
    observacao: u.observacao,
    updated_at: u.updated_at,
  }));

  const materiais: Material[] = lerMateriais(extra?.materiais);

  return {
    obra,
    unidades: lista,
    contagem: contar(lista),
    plantas: plantas ?? [],
    condicoes: extra?.condicoes ?? null,
    materiais,
    atualizado: lista.reduce<string | null>(
      (maior, u) => (!maior || u.updated_at > maior ? u.updated_at : maior),
      null,
    ),
  };
}

/** "há 2 horas", "em 12/12/2026": quando a situação mudou pela última vez. */
export function quando(iso: string | null) {
  if (!iso) return null;
  const minutos = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (minutos < 2) return "agora há pouco";
  if (minutos < 60) return `há ${minutos} minutos`;
  const horas = Math.round(minutos / 60);
  if (horas < 24) return `há ${horas} hora${horas > 1 ? "s" : ""}`;
  return `em ${new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Santarem" })}`;
}
