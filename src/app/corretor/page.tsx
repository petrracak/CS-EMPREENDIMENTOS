import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Clock, Megaphone, ShieldAlert } from "lucide-react";

import {
  comissaoDo,
  exigirCorretor,
  lerRegrasDoPortal,
  porcentagem,
} from "@/lib/corretor";
import { listarDoPortal, quando } from "@/lib/portal";
import { lerEmpresa } from "@/lib/settings";
import { SITUACOES, type SituacaoEmpreendimento } from "@/lib/utils";

export const metadata: Metadata = { title: "Início" };
export const dynamic = "force-dynamic";

export default async function InicioDoCorretor() {
  const corretor = await exigirCorretor();
  const primeiro = corretor.nome.split(/\s+/)[0];

  if (corretor.situacao !== "aprovado") {
    const empresa = await lerEmpresa();
    const bloqueado = corretor.situacao === "bloqueado";
    return (
      <div className="mx-auto max-w-2xl">
        <div className="rounded-[1.5rem] border border-[var(--borda)] bg-white p-6 sm:p-10">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#ebfff6] text-[#00552f]">
            {bloqueado ? <ShieldAlert className="h-6 w-6" /> : <Clock className="h-6 w-6" />}
          </span>
          <h1 className="mt-6 text-[1.75rem] leading-[1.15] font-light tracking-[-0.05em] text-[#28513f] sm:text-[2.25rem]">
            {bloqueado
              ? "Seu acesso está suspenso"
              : `Cadastro recebido, ${primeiro}!`}
          </h1>
          <p className="mt-4 leading-relaxed text-[var(--fg-suave)]">
            {bloqueado
              ? "Para entender o motivo ou pedir a liberação, fale com a equipe da CS."
              : "A equipe da CS vai conferir os seus dados e liberar o acesso. Assim que for aprovado, é só voltar aqui e entrar com o seu e-mail e senha."}
          </p>
          {empresa.whatsapp_link ? (
            <a
              href={empresa.whatsapp_link}
              target="_blank"
              rel="noopener noreferrer"
              className="botao-novo botao-novo-secundario mt-8"
            >
              <span className="botao-novo-gradiente">Falar com a CS</span>
            </a>
          ) : null}
        </div>
      </div>
    );
  }

  const [regras, obras] = await Promise.all([lerRegrasDoPortal(), listarDoPortal()]);
  const comissao = comissaoDo(corretor, regras);

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-sm text-[var(--fg-tenue)]">Olá, {primeiro}</p>
          <h1 className="mt-1 text-[2rem] leading-[1.1] font-light tracking-[-0.05em] text-[#28513f] sm:text-[2.5rem]">
            Empreendimentos da CS
          </h1>
        </div>
        <div className="rounded-2xl border border-[var(--borda)] bg-white px-5 py-4">
          <p className="text-xs tracking-wide text-[var(--fg-tenue)] uppercase">
            Sua comissão
          </p>
          <p className="tabular mt-1 text-2xl font-light tracking-[-0.04em] text-[#00552f]">
            {porcentagem(comissao)}
          </p>
          <p className="text-xs text-[var(--fg-tenue)]">
            {corretor.creci ? "Corretor com CRECI" : "Sem CRECI informado"}
          </p>
        </div>
      </header>

      {regras.aviso ? (
        <div className="flex gap-4 rounded-2xl border border-[#f3d694] bg-[#fff8e6] p-5">
          <Megaphone className="mt-0.5 h-5 w-5 shrink-0 text-[#8a6a1f]" />
          <p className="leading-relaxed whitespace-pre-line text-[var(--fg)]">{regras.aviso}</p>
        </div>
      ) : null}

      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {obras.map((o) => {
          const situacao = SITUACOES[o.situacao as SituacaoEmpreendimento];
          return (
            <li key={o.id}>
              <Link
                href={`/corretor/${o.slug}`}
                className="group block overflow-hidden rounded-[1.25rem] border border-[var(--borda)] bg-white transition-shadow hover:shadow-[0_24px_50px_-34px_rgb(0_69_39/0.5)]"
              >
                <div className="relative aspect-[16/10] bg-[#ebfff6]">
                  {o.imagem_principal ? (
                    <Image
                      src={o.imagem_principal}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"
                      className="object-cover"
                    />
                  ) : null}
                </div>
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-lg font-medium tracking-[-0.03em] text-[#28513f]">
                      {o.nome}
                    </h2>
                    <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-[var(--fg-tenue)] transition-transform group-hover:translate-x-0.5" />
                  </div>
                  {situacao ? (
                    <p className="mt-1 text-sm text-[var(--fg-tenue)]">
                      {situacao.rotulo}
                      {o.andamento_obra ? ` · ${o.andamento_obra}% da obra` : ""}
                    </p>
                  ) : null}
                  <dl className="tabular mt-4 grid grid-cols-3 gap-2 text-center">
                    <Numero rotulo="Disponíveis" valor={o.contagem.disponivel} destaque />
                    <Numero rotulo="Reservadas" valor={o.contagem.reservada} />
                    <Numero rotulo="Vendidas" valor={o.contagem.vendida} />
                  </dl>
                  {o.atualizado ? (
                    <p className="mt-4 text-xs text-[var(--fg-tenue)]">
                      Atualizado {quando(o.atualizado)}
                    </p>
                  ) : null}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>

      {regras.regras ? (
        <section className="rounded-2xl border border-[var(--borda)] bg-white p-6">
          <h2 className="text-lg font-light tracking-[-0.04em] text-[#28513f]">
            Regras para corretores parceiros
          </h2>
          <p className="mt-3 leading-relaxed whitespace-pre-line text-[var(--fg-suave)]">
            {regras.regras}
          </p>
        </section>
      ) : null}
    </div>
  );
}

function Numero({
  rotulo,
  valor,
  destaque,
}: {
  rotulo: string;
  valor: number;
  destaque?: boolean;
}) {
  return (
    <div className={destaque ? "rounded-xl bg-[#ebfff6] py-2" : "rounded-xl bg-[var(--bg)] py-2"}>
      <dd className={destaque ? "text-xl font-medium text-[#00552f]" : "text-xl text-[var(--fg)]"}>
        {valor}
      </dd>
      <dt className="text-[0.6875rem] text-[var(--fg-tenue)]">{rotulo}</dt>
    </div>
  );
}
