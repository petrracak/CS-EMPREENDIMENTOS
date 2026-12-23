"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { exigirArea } from "@/lib/auth";
import { senhaFraca } from "@/lib/senha";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * O painel dos corretores parceiros: aprovar, suspender, trocar senha,
 * remover, e o que a área do corretor mostra (comissão, regras, condições
 * e materiais). Quem tem acesso a Cadastros (administrador e comercial).
 *
 * As gravações nas tabelas usam a sessão da pessoa, e as políticas do
 * banco conferem de novo (pode('cadastros')). Trocar senha e apagar a
 * conta precisam da chave de serviço, depois da checagem.
 */

export type Resposta = { ok: boolean; mensagem: string };

const UUID = z.string().uuid();

function atualizar() {
  revalidatePath("/admin/corretores");
  revalidatePath("/corretor", "layout");
}

export async function mudarSituacaoCorretor(
  id: string,
  situacao: "aprovado" | "bloqueado" | "pendente",
): Promise<Resposta> {
  const perfil = await exigirArea("cadastros");
  if (!UUID.safeParse(id).success) return { ok: false, mensagem: "Corretor inválido." };
  if (!["aprovado", "bloqueado", "pendente"].includes(situacao)) {
    return { ok: false, mensagem: "Situação inválida." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("corretores")
    .update({
      situacao,
      ...(situacao === "aprovado"
        ? { aprovado_em: new Date().toISOString(), aprovado_por: perfil.id }
        : {}),
    })
    .eq("id", id);
  if (error) return { ok: false, mensagem: "Não conseguimos salvar." };

  atualizar();
  return {
    ok: true,
    mensagem:
      situacao === "aprovado"
        ? "Corretor aprovado. Ele já vê a área do corretor."
        : situacao === "bloqueado"
          ? "Acesso suspenso. O corretor deixa de ver o conteúdo na hora."
          : "Corretor voltou para pendente.",
  };
}

export async function definirSenhaCorretor(id: string, senha: string): Promise<Resposta> {
  await exigirArea("cadastros");
  if (!UUID.safeParse(id).success) return { ok: false, mensagem: "Corretor inválido." };
  if (senha.length < 8) {
    return { ok: false, mensagem: "A senha precisa ter pelo menos 8 caracteres." };
  }
  const fraca = senhaFraca(senha);
  if (fraca) return { ok: false, mensagem: fraca };

  // Só conta de corretor: esta tela não troca senha da equipe.
  const supabase = await createClient();
  const { data: corretor } = await supabase
    .from("corretores")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (!corretor) return { ok: false, mensagem: "Corretor não encontrado." };

  const { error } = await createAdminClient().auth.admin.updateUserById(id, {
    password: senha,
  });
  if (error) return { ok: false, mensagem: "Não conseguimos trocar a senha." };
  return { ok: true, mensagem: "Senha nova definida. Passe para o corretor." };
}

export async function removerCorretor(id: string): Promise<Resposta> {
  await exigirArea("cadastros");
  if (!UUID.safeParse(id).success) return { ok: false, mensagem: "Corretor inválido." };

  const supabase = await createClient();
  const { data: corretor } = await supabase
    .from("corretores")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (!corretor) return { ok: false, mensagem: "Corretor não encontrado." };

  // Apagar a conta apaga a linha do corretor junto (on delete cascade).
  const { error } = await createAdminClient().auth.admin.deleteUser(id);
  if (error) return { ok: false, mensagem: "Não conseguimos remover." };

  atualizar();
  return { ok: true, mensagem: "Corretor removido." };
}

const Regras = z.object({
  comissao_com_creci: z.coerce.number().min(0).max(20),
  comissao_sem_creci: z.coerce.number().min(0).max(20),
  regras: z.string().trim().max(4000),
  aviso: z.string().trim().max(1000),
});

export async function salvarRegrasDoPortal(
  _anterior: Resposta | null,
  dados: FormData,
): Promise<Resposta> {
  await exigirArea("cadastros");
  const v = Regras.safeParse({
    comissao_com_creci: String(dados.get("comissao_com_creci") ?? "").replace(",", "."),
    comissao_sem_creci: String(dados.get("comissao_sem_creci") ?? "").replace(",", "."),
    regras: dados.get("regras") ?? "",
    aviso: dados.get("aviso") ?? "",
  });
  if (!v.success) {
    return { ok: false, mensagem: "Confira as comissões: use números entre 0 e 20." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("portal_corretor").upsert({
    id: 1,
    comissao_com_creci: v.data.comissao_com_creci,
    comissao_sem_creci: v.data.comissao_sem_creci,
    regras: v.data.regras || null,
    aviso: v.data.aviso || null,
  });
  if (error) return { ok: false, mensagem: "Não conseguimos salvar." };

  atualizar();
  return { ok: true, mensagem: "Salvo. A área do corretor já mostra o novo texto." };
}

const Material = z.object({
  titulo: z.string().trim().min(1).max(80),
  url: z
    .string()
    .trim()
    .max(500)
    .refine((u) => /^https:\/\/\S+$/.test(u), "Use um link que comece com https://"),
});

export async function salvarMaterialDoCorretor(
  empreendimentoId: string,
  condicoes: string,
  materiais: { titulo: string; url: string }[],
): Promise<Resposta> {
  await exigirArea("cadastros");
  if (!UUID.safeParse(empreendimentoId).success) {
    return { ok: false, mensagem: "Empreendimento inválido." };
  }
  const lista = z.array(Material).max(30).safeParse(
    materiais.filter((m) => m.titulo.trim() || m.url.trim()),
  );
  if (!lista.success) {
    return {
      ok: false,
      mensagem: "Cada material precisa de um nome e de um link que comece com https://.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("corretor_empreendimento").upsert({
    empreendimento_id: empreendimentoId,
    condicoes: condicoes.trim().slice(0, 4000) || null,
    materiais: lista.data,
  });
  if (error) return { ok: false, mensagem: "Não conseguimos salvar." };

  atualizar();
  return { ok: true, mensagem: "Salvo. Os corretores já veem." };
}
