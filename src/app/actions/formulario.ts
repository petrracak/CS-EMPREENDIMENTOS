"use server";

import { revalidatePath } from "next/cache";

import { exigirArea } from "@/lib/auth";
import { normalizarFormulario, PADRAO } from "@/lib/formulario";
import { createClient } from "@/lib/supabase/server";

export type RespostaFormulario = { ok: boolean; mensagem: string };

/**
 * Salva as perguntas do cadastro (Conteúdo → Formulário).
 *
 * Quem tem acesso ao conteúdo do site pode mexer. A gravação usa a
 * sessão da pessoa, então a política do banco confere de novo. O que
 * chega passa por normalizarFormulario: nome e WhatsApp continuam no
 * formulário, opções vazias somem, textos têm limite.
 */
export async function salvarFormulario(
  json: string,
): Promise<RespostaFormulario> {
  const perfil = await exigirArea("conteudo");

  let bruto: unknown;
  try {
    bruto = json === "padrao" ? PADRAO : JSON.parse(json);
  } catch {
    return { ok: false, mensagem: "Não entendemos o formulário enviado." };
  }
  const config = normalizarFormulario(bruto);

  const supabase = await createClient();
  const { error } = await supabase.from("site_settings").upsert(
    {
      chave: "formulario",
      valor: config as never,
      publico: true,
      descricao: "Perguntas do cadastro em passos (/cadastro).",
      updated_by: perfil.id,
    },
    { onConflict: "chave" },
  );

  if (error) return { ok: false, mensagem: "Não conseguimos salvar. Tente de novo." };

  revalidatePath("/cadastro");
  revalidatePath("/admin/formulario");
  return {
    ok: true,
    mensagem:
      json === "padrao"
        ? "Perguntas padrão restauradas. O cadastro do site já mudou."
        : "Formulário salvo. O cadastro do site já mudou.",
  };
}
