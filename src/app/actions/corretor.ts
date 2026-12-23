"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { cpfValido } from "@/lib/corretor";
import {
  hash,
  ipDoVisitante,
  limparTentativas,
  passouDoLimite,
  registrarTentativa,
} from "@/lib/limite";
import { senhaFraca } from "@/lib/senha";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Cadastro e login do corretor parceiro.
 *
 * O cadastro passa pelo servidor, não pelo "signUp" público do Supabase:
 * aqui confere CPF, limite de tentativas e cria a conta já com o metadado
 * tipo = "corretor", que o gatilho do banco usa para NÃO criar perfil de
 * painel (migração 0017). A conta nasce "pendente"; só a CS aprova.
 *
 * Não há e-mail de confirmação: quem libera o acesso é a aprovação.
 */

const SENHA_MINIMA = 8;

export type EstadoCorretor = { erro?: string; erros?: Record<string, string> };

const Cadastro = z.object({
  nome: z.string().trim().min(5, "Escreva o nome completo.").max(120),
  cpf: z
    .string()
    .transform((v) => v.replace(/\D/g, ""))
    .refine(cpfValido, "Confira o CPF: ele não parece válido."),
  creci: z.string().trim().max(30).optional(),
  whatsapp: z
    .string()
    .trim()
    .refine((v) => v.replace(/\D/g, "").length >= 10, "Informe o WhatsApp com DDD.")
    .transform((v) => v.slice(0, 20)),
  email: z.string().trim().toLowerCase().max(160).pipe(z.email("E-mail inválido.")),
  senha: z
    .string()
    .min(SENHA_MINIMA, `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`)
    .max(72, "Senha longa demais."),
  aceite: z.literal("on", { message: "Precisamos do seu aceite para continuar." }),
  website: z.string().max(0).optional(),
});

export async function cadastrarCorretor(
  _anterior: EstadoCorretor,
  dados: FormData,
): Promise<EstadoCorretor> {
  const conferido = Cadastro.safeParse(Object.fromEntries(dados));
  if (!conferido.success) {
    const erros: Record<string, string> = {};
    for (const p of conferido.error.issues) erros[String(p.path[0])] ??= p.message;
    return { erros };
  }
  const v = conferido.data;
  if (v.website) redirect("/corretor");

  const fraca = senhaFraca(v.senha, [v.nome, v.email]);
  if (fraca) return { erros: { senha: fraca } };

  // Um navegador não cria dezenas de contas: 5 cadastros a cada hora.
  const ipChave = hash(`ip:corretor:${await ipDoVisitante()}`);
  if (await passouDoLimite("cadastro", [{ chave: ipChave, maximo: 5 }], 60)) {
    return { erro: "Muitos cadastros seguidos daqui. Tente de novo mais tarde." };
  }
  await registrarTentativa("cadastro", [ipChave]);

  const admin = createAdminClient();
  const { data: mesmoCpf, error: erroBusca } = await admin
    .from("corretores")
    .select("id")
    .eq("cpf", v.cpf)
    .maybeSingle();
  if (erroBusca) {
    return {
      erro: "A área do corretor ainda está sendo preparada. Tente de novo em breve ou fale com a CS.",
    };
  }
  if (mesmoCpf) {
    return { erros: { cpf: "Já existe um cadastro com esse CPF. Use Entrar." } };
  }

  const { data: criado, error } = await admin.auth.admin.createUser({
    email: v.email,
    password: v.senha,
    email_confirm: true,
    user_metadata: { nome: v.nome, tipo: "corretor" },
  });
  if (error || !criado.user) {
    return /already|exists|registered/i.test(error?.message ?? "")
      ? { erros: { email: "Já existe uma conta com esse e-mail. Use Entrar." } }
      : { erro: "Não conseguimos criar o cadastro. Tente de novo." };
  }

  const { error: erroLinha } = await admin.from("corretores").insert({
    id: criado.user.id,
    nome: v.nome,
    cpf: v.cpf,
    creci: v.creci || null,
    whatsapp: v.whatsapp,
    email: v.email,
  });
  if (erroLinha) {
    await admin.auth.admin.deleteUser(criado.user.id);
    return { erro: "Não conseguimos criar o cadastro. Tente de novo." };
  }

  const supabase = await createClient();
  await supabase.auth.signInWithPassword({ email: v.email, password: v.senha });
  revalidatePath("/corretor", "layout");
  redirect("/corretor");
}

export async function entrarCorretor(
  _anterior: EstadoCorretor,
  dados: FormData,
): Promise<EstadoCorretor> {
  const email = String(dados.get("email") ?? "").trim().toLowerCase();
  const senha = String(dados.get("senha") ?? "");
  const destino = String(dados.get("redirect") ?? "/corretor");
  if (!email || !senha) return { erro: "Informe o e-mail e a senha." };

  const ERRO = "E-mail ou senha incorretos.";
  const contaChave = hash(`corretor:${email}`);
  const ipChave = hash(`ip:${await ipDoVisitante()}`);
  if (
    await passouDoLimite(
      "login",
      [
        { chave: contaChave, maximo: 5 },
        { chave: ipChave, maximo: 20 },
      ],
      15,
    )
  ) {
    return {
      erro: "Muitas tentativas seguidas. Por segurança, o acesso foi pausado por 15 minutos.",
    };
  }

  const falhou = async () => {
    await registrarTentativa("login", [contaChave, ipChave]);
    await new Promise((r) => setTimeout(r, 700));
    return { erro: ERRO };
  };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: senha });
  if (error || !data.user) return falhou();

  // Conta da equipe (ou outra) não entra por aqui.
  const { data: corretor } = await supabase
    .from("corretores")
    .select("id")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!corretor) {
    await supabase.auth.signOut();
    return falhou();
  }

  await limparTentativas("login", contaChave);
  revalidatePath("/corretor", "layout");
  redirect(/^\/corretor(\/[\w-]*)?$/.test(destino) ? destino : "/corretor");
}

export async function sairCorretor() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/corretor", "layout");
  redirect("/corretor/entrar");
}
