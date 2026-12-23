import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Quem está na área do corretor.
 *
 * A conta do corretor é do Supabase Auth, como a da equipe, mas não tem
 * perfil em profiles (migração 0017): não abre o painel, e is_staff()
 * responde "não" para ela. O que diz se é corretor é a linha em
 * public.corretores, e o que diz se ele vê o conteúdo é a situação
 * "aprovado", que só a CS muda, pelo painel.
 *
 * O conteúdo do portal (materiais, condições, comissão) fica em tabelas
 * sem leitura pública. As páginas conferem o corretor aqui e só então
 * leem com a chave de serviço.
 */

export type Corretor = {
  id: string;
  nome: string;
  email: string;
  whatsapp: string;
  creci: string | null;
  situacao: "pendente" | "aprovado" | "bloqueado";
  ultimo_acesso: string | null;
  created_at: string;
};

/** O corretor logado, ou null (sem sessão, ou conta que não é de corretor). */
export const lerCorretor = cache(async (): Promise<Corretor | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!sub) return null;

  const { data: linha } = await supabase
    .from("corretores")
    .select("id, nome, email, whatsapp, creci, situacao, ultimo_acesso, created_at")
    .eq("id", sub)
    .maybeSingle();
  if (!linha) return null;

  // Último acesso, para a CS ver quem sumiu. Uma escrita a cada meia hora
  // de uso basta: não precisa gravar a cada clique.
  const antes = linha.ultimo_acesso ? Date.parse(linha.ultimo_acesso) : 0;
  if (Date.now() - antes > 30 * 60_000) {
    await createAdminClient()
      .from("corretores")
      .update({ ultimo_acesso: new Date().toISOString() })
      .eq("id", linha.id);
  }

  return linha as Corretor;
});

/** O corretor logado, ou a tela de entrar. */
export async function exigirCorretor(destino = "/corretor"): Promise<Corretor> {
  const corretor = await lerCorretor();
  if (!corretor) redirect(`/corretor/entrar?redirect=${encodeURIComponent(destino)}`);
  return corretor;
}

/** Só aprovado passa; os outros voltam ao início, que explica a situação. */
export async function exigirCorretorAprovado(destino = "/corretor") {
  const corretor = await exigirCorretor(destino);
  if (corretor.situacao !== "aprovado") redirect("/corretor");
  return corretor;
}

/** 529.982.247-25 → true. Confere os dois dígitos verificadores. */
export function cpfValido(cpf: string) {
  const d = cpf.replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const digito = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10]);
}

export type RegrasDoPortal = {
  comissao_com_creci: number;
  comissao_sem_creci: number;
  regras: string | null;
  aviso: string | null;
};

const REGRAS_PADRAO: RegrasDoPortal = {
  comissao_com_creci: 5,
  comissao_sem_creci: 3,
  regras: null,
  aviso: null,
};

/** Comissão e avisos gerais. Só depois de conferir o corretor. */
export async function lerRegrasDoPortal(): Promise<RegrasDoPortal> {
  const { data } = await createAdminClient()
    .from("portal_corretor")
    .select("comissao_com_creci, comissao_sem_creci, regras, aviso")
    .eq("id", 1)
    .maybeSingle();
  return data ? { ...REGRAS_PADRAO, ...data } : REGRAS_PADRAO;
}

export function comissaoDo(corretor: Pick<Corretor, "creci">, regras: RegrasDoPortal) {
  return corretor.creci ? regras.comissao_com_creci : regras.comissao_sem_creci;
}

export function porcentagem(valor: number) {
  return `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
}

export type Material = { titulo: string; url: string };

export function lerMateriais(valor: unknown): Material[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .map((m) => {
      const o = (m ?? {}) as Record<string, unknown>;
      return { titulo: String(o.titulo ?? "").trim(), url: String(o.url ?? "").trim() };
    })
    .filter((m) => m.titulo && /^https:\/\//.test(m.url));
}
