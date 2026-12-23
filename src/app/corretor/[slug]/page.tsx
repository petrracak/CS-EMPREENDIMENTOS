import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, FileText } from "lucide-react";

import {
  comissaoDo,
  exigirCorretorAprovado,
  lerRegrasDoPortal,
  porcentagem,
} from "@/lib/corretor";
import { lerDoPortal, quando } from "@/lib/portal";
import {
  formatarValor,
  SITUACOES,
  SITUACOES_UNIDADE,
  type SituacaoEmpreendimento,
  type SituacaoUnidade,
} from "@/lib/utils";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Empreendimento" };
export const dynamic = "force-dynamic";

const FILTROS = [
  { id: "todas", rotulo: "Todas" },
  { id: "disponivel", rotulo: "Disponíveis" },
  { id: "reservada", rotulo: "Reservadas" },
  { id: "vendida", rotulo: "Vendidas" },
] as const;

const COR: Record<string, string> = {
  disponivel: "bg-[#e3f7ec] text-[#00552f]",
  reservada: "bg-[#fff1d6] text-[#7a5a12]",
  vendida: "bg-[#f1f1f1] text-[#666]",
};

export default async function EmpreendimentoDoCorretor({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ situacao?: string }>;
}) {
  const { slug } = await params;
  const corretor = await exigirCorretorAprovado(`/corretor/${slug}`);
  const [{ situacao: filtroBruto }, dados, regras] = await Promise.all([
    searchParams,
    lerDoPortal(slug),
    lerRegrasDoPortal(),
  ]);
  if (!dados) notFound();

  const { obra, unidades, contagem, plantas, condicoes, materiais, atualizado } = dados;
  const filtro = FILTROS.some((f) => f.id === filtroBruto) ? filtroBruto! : "todas";
  const visiveis =
    filtro === "todas" ? unidades : unidades.filter((u) => u.situacao === filtro);
  const situacao = SITUACOES[obra.situacao as SituacaoEmpreendimento];

  return (
    <div className="space-y-10">
      <div>
        <Link
          href="/corretor"
          className="inline-flex min-h-10 items-center gap-2 text-sm text-[var(--fg-tenue)] hover:text-[var(--fg)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Todos os empreendimentos
        </Link>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-6">
          <div className="min-w-0">
            <h1 className="text-[2rem] leading-[1.1] font-light tracking-[-0.05em] text-balance text-[#28513f] sm:text-[2.5rem]">
              {obra.nome}
            </h1>
            <p className="mt-2 text-[var(--fg-tenue)]">
              {[
                situacao?.rotulo,
                obra.andamento_obra ? `${obra.andamento_obra}% da obra` : null,
                obra.previsao_entrega ? `Entrega: ${obra.previsao_entrega}` : null,
                [obra.bairro, obra.cidade].filter(Boolean).join(", "),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="rounded-2xl border border-[var(--borda)] bg-white px-5 py-3">
              <p className="text-xs text-[var(--fg-tenue)]">Sua comissão</p>
              <p className="tabular text-xl text-[#00552f]">
                {porcentagem(comissaoDo(corretor, regras))}
              </p>
            </div>
            <a
              href={`/empreendimentos/${obra.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[3.75rem] items-center gap-2 rounded-2xl border border-[var(--borda)] bg-white px-5 text-sm text-[#00552f] hover:border-[#00ab61]"
            >
              Página do site
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </div>
      </div>

      {/* ----------------------------------------------- disponibilidade */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-light tracking-[-0.04em] text-[#28513f]">
              Disponibilidade
            </h2>
            <p className="mt-1 text-sm text-[var(--fg-tenue)]">
              {atualizado ? `Última mudança ${quando(atualizado)}.` : null} Reserva vale por 24 horas.
            </p>
          </div>
          <nav aria-label="Filtrar unidades" className="flex flex-wrap gap-2">
            {FILTROS.map((f) => {
              const n =
                f.id === "todas" ? unidades.length : contagem[f.id as keyof typeof contagem];
              return (
                <Link
                  key={f.id}
                  href={f.id === "todas" ? `/corretor/${obra.slug}` : `/corretor/${obra.slug}?situacao=${f.id}`}
                  scroll={false}
                  aria-current={filtro === f.id ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm",
                    filtro === f.id
                      ? "border-[#004527] bg-[#004527] text-white"
                      : "border-[var(--borda)] bg-white text-[var(--fg-suave)] hover:border-[#00ab61]",
                  )}
                >
                  {f.rotulo}
                  <span className="tabular opacity-70">{n}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {visiveis.length ? (
          <>
            {/* Computador: tabela. Celular: um cartão por unidade. */}
            <div className="mt-5 hidden overflow-hidden rounded-2xl border border-[var(--borda)] bg-white md:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-[var(--bg)] text-xs tracking-wide text-[var(--fg-tenue)] uppercase">
                  <tr>
                    <th className="px-5 py-3 font-medium">Unidade</th>
                    <th className="px-5 py-3 font-medium">Tipo</th>
                    <th className="px-5 py-3 font-medium">Área</th>
                    <th className="px-5 py-3 font-medium">Valor</th>
                    <th className="px-5 py-3 font-medium">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--borda)]">
                  {visiveis.map((u) => (
                    <tr key={u.id}>
                      <td className="px-5 py-3.5 font-medium">
                        {u.identificacao}
                        {u.andar ? (
                          <span className="ml-2 text-xs font-normal text-[var(--fg-tenue)]">
                            {u.andar} andar
                          </span>
                        ) : null}
                        {u.observacao ? (
                          <span className="block text-xs font-normal text-[var(--fg-tenue)]">
                            {u.observacao}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-5 py-3.5 text-[var(--fg-suave)]">{u.tipo ?? "—"}</td>
                      <td className="px-5 py-3.5 text-[var(--fg-suave)]">
                        {u.area_construida ?? u.terreno_area ?? "—"}
                      </td>
                      <td className="tabular px-5 py-3.5">{formatarValor(u.valor) ?? "Consulte"}</td>
                      <td className="px-5 py-3.5">
                        <SeloSituacao situacao={u.situacao} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-5 grid gap-3 md:hidden">
              {visiveis.map((u) => (
                <li
                  key={u.id}
                  className="rounded-2xl border border-[var(--borda)] bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium">{u.identificacao}</p>
                      <p className="text-sm text-[var(--fg-tenue)]">
                        {[u.tipo, u.andar ? `${u.andar} andar` : null, u.area_construida ?? u.terreno_area]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <SeloSituacao situacao={u.situacao} />
                  </div>
                  <p className="tabular mt-2 text-sm">{formatarValor(u.valor) ?? "Valor: consulte"}</p>
                  {u.observacao ? (
                    <p className="mt-1 text-xs text-[var(--fg-tenue)]">{u.observacao}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-5 rounded-2xl border border-dashed border-[var(--borda)] p-6 text-center text-sm text-[var(--fg-tenue)]">
            {unidades.length
              ? "Nenhuma unidade nesta situação agora."
              : "As unidades deste empreendimento ainda não foram publicadas."}
          </p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* ------------------------------------------------- condições */}
        <section className="rounded-2xl border border-[var(--borda)] bg-white p-6">
          <h2 className="text-xl font-light tracking-[-0.04em] text-[#28513f]">
            Condições e detalhes
          </h2>
          {condicoes ? (
            <p className="mt-3 leading-relaxed whitespace-pre-line text-[var(--fg-suave)]">
              {condicoes}
            </p>
          ) : (
            <p className="mt-3 text-sm text-[var(--fg-tenue)]">
              A CS ainda não publicou as condições deste empreendimento.
            </p>
          )}
        </section>

        {/* ------------------------------------------------- materiais */}
        <section className="rounded-2xl border border-[var(--borda)] bg-white p-6">
          <h2 className="text-xl font-light tracking-[-0.04em] text-[#28513f]">
            Materiais para divulgação
          </h2>
          {materiais.length ? (
            <ul className="mt-4 grid gap-2">
              {materiais.map((m) => (
                <li key={m.url}>
                  <a
                    href={m.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-12 items-center gap-3 rounded-xl border border-[var(--borda)] px-4 text-sm hover:border-[#00ab61]"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-[#00552f]" />
                    <span className="min-w-0 flex-1 truncate">{m.titulo}</span>
                    <ExternalLink className="h-4 w-4 shrink-0 text-[var(--fg-tenue)]" />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-[var(--fg-tenue)]">
              Nenhum material publicado ainda.
            </p>
          )}
        </section>
      </div>

      {/* ---------------------------------------------------- plantas */}
      {plantas.length ? (
        <section>
          <h2 className="text-xl font-light tracking-[-0.04em] text-[#28513f]">Plantas</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2">
            {plantas.map((p, i) => (
              <li key={p.id} className="rounded-2xl border border-[var(--borda)] bg-white p-4">
                <Image
                    src={p.url}
                    alt={`Planta ${i + 1} do ${obra.nome}`}
                    width={1600}
                    height={1000}
                    sizes="(min-width: 640px) 50vw, 100vw"
                    className="h-auto max-h-[26rem] w-full object-contain"
                  />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function SeloSituacao({ situacao }: { situacao: string }) {
  const rotulo = SITUACOES_UNIDADE[situacao as SituacaoUnidade]?.rotulo ?? situacao;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-medium",
        COR[situacao] ?? COR.vendida,
      )}
    >
      {rotulo}
    </span>
  );
}
