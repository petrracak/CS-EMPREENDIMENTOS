import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { FormEntrar } from "@/components/corretor/formularios";
import { lerCorretor } from "@/lib/corretor";
import { lerEmpresa } from "@/lib/settings";

export const metadata: Metadata = { title: "Entrar" };

export default async function EntrarCorretor({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  const [{ redirect: destino }, corretor, empresa] = await Promise.all([
    searchParams,
    lerCorretor(),
    lerEmpresa(),
  ]);
  if (corretor) redirect("/corretor");

  const ajuda = `${empresa.whatsapp_link || "/cadastro"}`;

  return (
    <div className="mx-auto grid max-w-5xl gap-10 lg:grid-cols-[1fr_minmax(0,26rem)] lg:items-start lg:gap-16">
      <div className="lg:pt-6">
        <p className="text-sm font-medium tracking-wide text-[#00552f] uppercase">
          Corretores parceiros
        </p>
        <h1 className="mt-3 text-[2rem] leading-[1.1] font-light tracking-[-0.05em] text-balance text-[#28513f] sm:text-[2.75rem]">
          Tudo o que você precisa para vender com a CS, num lugar só.
        </h1>
        <ul className="mt-8 space-y-3 text-[var(--fg-suave)]">
          <li>• Unidades disponíveis, reservadas e vendidas, sempre atualizadas</li>
          <li>• Valores, condições, plantas e materiais de cada empreendimento</li>
          <li>• Sua comissão e as regras de reserva</li>
        </ul>
        <p className="mt-8 text-sm text-[var(--fg-tenue)]">
          Ainda não tem acesso?{" "}
          <Link href="/corretor/cadastro" className="text-[#00552f] underline underline-offset-4">
            Peça o seu cadastro
          </Link>
          . A CS confere e libera.
        </p>
      </div>

      <div className="rounded-[1.5rem] border border-[var(--borda)] bg-white p-6 shadow-[0_24px_60px_-40px_rgb(0_69_39/0.45)] sm:p-8">
        <h2 className="text-xl font-light tracking-[-0.04em] text-[#28513f]">
          Entrar na área do corretor
        </h2>
        <div className="mt-6">
          <FormEntrar destino={destino || "/corretor"} ajuda={ajuda} />
        </div>
      </div>
    </div>
  );
}
