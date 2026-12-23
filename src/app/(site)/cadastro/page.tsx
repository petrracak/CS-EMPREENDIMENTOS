import type { Metadata } from "next";

import { FormularioPassos } from "@/components/site/formulario-passos";
import { Simbolo } from "@/components/site/logo";
import { normalizarFormulario } from "@/lib/formulario";
import { createPublicClient } from "@/lib/supabase/public";
import { listarParaSelecao } from "@/lib/queries";
import { lerConfig, lerEmpresa, txt } from "@/lib/settings";

export const metadata: Metadata = {
  alternates: { canonical: "/cadastro" },
  title: "Quero ser atendido",
  description:
    "Responda algumas perguntas rápidas e fale com um consultor da CS pelo WhatsApp, com as opções certas para o seu perfil.",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** wa.me com o número da CS, para a mensagem ir pronta. */
function linkDoWhatsapp(numero: string, link: string) {
  let d = numero.replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return d.length >= 12 ? `https://wa.me/${d}` : link;
}

/**
 * O cadastro, uma pergunta por vez (ver formulario-passos.tsx). Todo
 * botão de "quero ser atendido" do site traz para cá:
 *   ?empreendimento=slug   vem da ficha; a pergunta do empreendimento sai
 *   ?unidade=id            vem do catálogo de unidades
 *   ?origem=...            de onde veio (o pop-up de saída, por exemplo)
 */
export default async function PaginaCadastro({
  searchParams,
}: {
  searchParams: Promise<{
    empreendimento?: string;
    unidade?: string;
    origem?: string;
  }>;
}) {
  const busca = await searchParams;
  const [config, bruto, empresa, todos] = await Promise.all([
    lerConfig("cadastro"),
    lerConfig("formulario"),
    lerEmpresa(),
    listarParaSelecao(),
  ]);
  const formulario = normalizarFormulario(bruto);
  // O painel escolhe quais entram na pergunta; nada escolhido, todos.
  const empreendimentos = formulario.empreendimentos.length
    ? todos.filter((e) => formulario.empreendimentos.includes(e.id))
    : todos;
  const supabase = createPublicClient();

  let empreendimentoPadrao: string | undefined;
  if (busca.empreendimento) {
    const { data } = await supabase
      .from("empreendimentos")
      .select("id")
      .eq("slug", busca.empreendimento)
      .maybeSingle();
    empreendimentoPadrao = data?.id;
  }

  let unidade: { id: string; identificacao: string } | undefined;
  if (busca.unidade && UUID.test(busca.unidade)) {
    const { data } = await supabase
      .from("unidades")
      .select("id, identificacao, empreendimento_id")
      .eq("id", busca.unidade)
      .maybeSingle();
    if (data) {
      unidade = { id: data.id, identificacao: data.identificacao };
      empreendimentoPadrao ??= data.empreendimento_id ?? undefined;
    }
  }

  const origem = (
    busca.origem ||
    (busca.empreendimento ? `/empreendimentos/${busca.empreendimento}` : "/cadastro")
  ).slice(0, 200);

  return (
    <section className="relative isolate overflow-hidden bg-[linear-gradient(to_bottom,#ebfff6,var(--bg)_22rem)]">
      <Simbolo
        aria-hidden
        className="pointer-events-none absolute -right-16 -bottom-24 -z-10 hidden h-[34rem] w-auto text-[#004527]/[0.035] md:block"
      />
      <div className="mx-auto flex min-h-[calc(100svh-5rem)] w-full max-w-3xl flex-col px-4 pt-10 pb-16 sm:px-8 sm:pt-16 md:pb-24">
        <FormularioPassos
          config={formulario}
          empreendimentos={empreendimentos}
          empreendimentoPadrao={empreendimentoPadrao}
          unidade={unidade}
          origem={origem}
          whatsapp={linkDoWhatsapp(empresa.whatsapp, empresa.whatsapp_link)}
          consentimento={txt(
            config,
            "consentimento",
            "Concordo em receber contato da CS Empreendimentos pelos dados informados. Meus dados serão usados apenas para o atendimento comercial.",
          )}
        />
      </div>
    </section>
  );
}
