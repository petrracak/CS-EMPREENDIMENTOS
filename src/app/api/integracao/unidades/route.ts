import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Integração com o sistema de vendas da CS.
 *
 * Toda vez que o sistema registra uma venda, reserva ou liberação, ele
 * chama este endereço e a situação da unidade muda no site e na área do
 * corretor na hora. O passo a passo para quem cuida do sistema está em
 * docs/integracao-vendas.md.
 *
 *   POST /api/integracao/unidades
 *   Authorization: Bearer <INTEGRACAO_VENDAS_TOKEN>
 *   { "empreendimento": "house-premium-residence",
 *     "unidade": "Casa 06",
 *     "situacao": "vendida" }
 *
 * Também aceita várias de uma vez: { "unidades": [ {...}, {...} ] }.
 *
 * Sem a variável INTEGRACAO_VENDAS_TOKEN na Vercel, o endereço fica
 * desligado (503). Ele só mexe em situação e, se vier, valor: nada de
 * apagar, criar unidade ou ler cadastro.
 */

export const dynamic = "force-dynamic";

const Item = z.object({
  empreendimento: z.string().trim().min(1).max(120),
  unidade: z.string().trim().min(1).max(120),
  situacao: z.enum(["disponivel", "reservada", "vendida"]),
  valor: z.number().positive().max(100_000_000).optional(),
});

const Corpo = z.union([
  Item.transform((i) => [i]),
  z.object({ unidades: z.array(Item).min(1).max(200) }).transform((c) => c.unidades),
]);

function autorizado(pedido: NextRequest) {
  const segredo = process.env.INTEGRACAO_VENDAS_TOKEN ?? "";
  if (segredo.length < 32) return null;
  const enviado = (pedido.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(enviado);
  const b = Buffer.from(segredo);
  return a.length === b.length && timingSafeEqual(a, b);
}

function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * A lista de empreendimentos e unidades com os nomes que o site usa, para
 * o sistema de vendas ligar os dele aos daqui. Mesma chave do POST.
 */
export async function GET(pedido: NextRequest) {
  const ok = autorizado(pedido);
  if (ok === null) {
    return NextResponse.json({ erro: "Integração desligada." }, { status: 503 });
  }
  if (!ok) return NextResponse.json({ erro: "Não autorizado." }, { status: 401 });

  const admin = createAdminClient();
  const [{ data: obras }, { data: unidades }] = await Promise.all([
    admin.from("empreendimentos").select("id, slug, nome").order("ordem"),
    admin
      .from("unidades")
      .select("id, identificacao, situacao, valor, empreendimento_id")
      .order("ordem"),
  ]);

  return NextResponse.json({
    empreendimentos: (obras ?? []).map((o) => ({
      empreendimento: o.slug,
      nome: o.nome,
      unidades: (unidades ?? [])
        .filter((u) => u.empreendimento_id === o.id)
        .map((u) => ({
          id: u.id,
          unidade: u.identificacao,
          situacao: u.situacao,
          valor: u.valor,
        })),
    })),
  });
}

export async function POST(pedido: NextRequest) {
  const ok = autorizado(pedido);
  if (ok === null) {
    return NextResponse.json({ erro: "Integração desligada." }, { status: 503 });
  }
  if (!ok) return NextResponse.json({ erro: "Não autorizado." }, { status: 401 });

  let json: unknown;
  try {
    json = await pedido.json();
  } catch {
    return NextResponse.json({ erro: "Corpo não é JSON." }, { status: 400 });
  }
  const conferido = Corpo.safeParse(json);
  if (!conferido.success) {
    return NextResponse.json(
      { erro: "Formato inválido.", detalhes: conferido.error.issues.map((i) => i.message) },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const slugs = [...new Set(conferido.data.map((i) => i.empreendimento.toLowerCase()))];
  const { data: obras } = await admin
    .from("empreendimentos")
    .select("id, slug, nome")
    .in("slug", slugs);
  const { data: unidades } = await admin
    .from("unidades")
    .select("id, identificacao, empreendimento_id")
    .in("empreendimento_id", (obras ?? []).map((o) => o.id));

  const resultado: { empreendimento: string; unidade: string; ok: boolean; erro?: string }[] = [];
  const mexidos = new Set<string>();

  for (const item of conferido.data) {
    const obra = (obras ?? []).find((o) => o.slug === item.empreendimento.toLowerCase());
    if (!obra) {
      resultado.push({ ...item, ok: false, erro: "Empreendimento não encontrado." });
      continue;
    }
    // Pelo id da unidade ou pelo nome dela ("Casa 06" = "casa 06").
    const alvo = (unidades ?? []).find(
      (u) =>
        u.empreendimento_id === obra.id &&
        (u.id === item.unidade || normalizar(u.identificacao) === normalizar(item.unidade)),
    );
    if (!alvo) {
      resultado.push({ ...item, ok: false, erro: "Unidade não encontrada." });
      continue;
    }
    const { error } = await admin
      .from("unidades")
      .update({ situacao: item.situacao, ...(item.valor ? { valor: item.valor } : {}) })
      .eq("id", alvo.id);
    resultado.push(
      error
        ? { ...item, ok: false, erro: "Não conseguimos salvar." }
        : { empreendimento: item.empreendimento, unidade: alvo.identificacao, ok: true },
    );
    if (!error) mexidos.add(obra.slug);
  }

  for (const slug of mexidos) revalidatePath(`/empreendimentos/${slug}`);
  if (mexidos.size) {
    revalidatePath("/empreendimentos");
    revalidatePath("/");
    revalidatePath("/corretor", "layout");
  }

  const falhas = resultado.filter((r) => !r.ok).length;
  return NextResponse.json(
    { atualizadas: resultado.length - falhas, falhas, resultado },
    { status: falhas && falhas === resultado.length ? 404 : 200 },
  );
}
