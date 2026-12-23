import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { FormCadastro } from "@/components/corretor/formularios";
import { lerCorretor } from "@/lib/corretor";

export const metadata: Metadata = { title: "Pedir acesso" };

export default async function CadastroCorretor() {
  if (await lerCorretor()) redirect("/corretor");

  return (
    <div className="mx-auto max-w-2xl">
      <p className="text-sm font-medium tracking-wide text-[#00552f] uppercase">
        Corretores parceiros
      </p>
      <h1 className="mt-3 text-[2rem] leading-[1.1] font-light tracking-[-0.05em] text-balance text-[#28513f] sm:text-[2.5rem]">
        Peça o seu acesso à área do corretor
      </h1>
      <p className="mt-4 leading-relaxed text-[var(--fg-suave)]">
        Preencha seus dados. A equipe da CS confere o cadastro e libera o
        acesso. Assim que for aprovado, você entra com o e-mail e a senha
        criados aqui.
      </p>

      <div className="mt-8 rounded-[1.5rem] border border-[var(--borda)] bg-white p-6 sm:p-8">
        <FormCadastro />
      </div>

      <p className="mt-6 text-sm text-[var(--fg-tenue)]">
        Já tem cadastro?{" "}
        <Link href="/corretor/entrar" className="text-[#00552f] underline underline-offset-4">
          Entrar
        </Link>
      </p>
    </div>
  );
}
