import { Cabecalho } from "@/components/admin/ui";
import { EditorFormulario } from "@/components/admin/editor-formulario";
import { exigirArea } from "@/lib/auth";
import { normalizarFormulario } from "@/lib/formulario";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Formulário" };

export default async function PaginaFormulario() {
  await exigirArea("conteudo");
  const supabase = await createClient();

  const [{ data: config }, { data: empreendimentos }] = await Promise.all([
    supabase
      .from("site_settings")
      .select("valor")
      .eq("chave", "formulario")
      .maybeSingle(),
    supabase
      .from("empreendimentos")
      .select("id, nome")
      .eq("status", "publicado")
      .order("ordem"),
  ]);

  return (
    <div className="space-y-8">
      <Cabecalho
        titulo="Formulário de cadastro"
        descricao="As perguntas que aparecem uma por vez em Quero ser atendido. Mude o texto, as opções, a ordem e o que é obrigatório. Tudo vale na hora, para quem abrir o cadastro."
        acoes={
          <a
            href="/cadastro"
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-[var(--color-verde-800)] underline underline-offset-4"
          >
            Abrir o cadastro do site
          </a>
        }
      />
      <EditorFormulario
        inicial={normalizarFormulario(config?.valor)}
        empreendimentos={empreendimentos ?? []}
      />
    </div>
  );
}
