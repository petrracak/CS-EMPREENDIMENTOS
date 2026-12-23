import { Aviso, Cabecalho } from "@/components/admin/ui";
import { PainelCorretores } from "@/components/admin/corretores";
import { exigirArea } from "@/lib/auth";
import { lerMateriais } from "@/lib/corretor";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Corretores" };

export default async function PaginaCorretores() {
  await exigirArea("cadastros");
  const supabase = await createClient();

  const [corretores, regras, obras, extras] = await Promise.all([
    supabase
      .from("corretores")
      .select("id, nome, cpf, creci, whatsapp, email, situacao, ultimo_acesso, created_at, aprovado_em")
      .order("created_at", { ascending: false }),
    supabase
      .from("portal_corretor")
      .select("comissao_com_creci, comissao_sem_creci, regras, aviso")
      .eq("id", 1)
      .maybeSingle(),
    supabase
      .from("empreendimentos")
      .select("id, nome, slug")
      .eq("status", "publicado")
      .order("ordem"),
    supabase.from("corretor_empreendimento").select("empreendimento_id, condicoes, materiais"),
  ]);

  // Banco sem a migração 0017: a tela explica em vez de quebrar.
  if (corretores.error) {
    return (
      <div className="space-y-6">
        <Cabecalho titulo="Corretores" />
        <Aviso tipo="erro">
          A área do corretor ainda não está ligada no banco de dados. Falta
          aplicar a migração 0017 (supabase/migrations) no Supabase.
        </Aviso>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <Cabecalho
        titulo="Corretores"
        descricao="Quem pediu acesso à área do corretor. Só corretor aprovado vê unidades, condições, materiais e comissão."
        acoes={
          <a
            href="/corretor/cadastro"
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-[var(--color-verde-800)] underline underline-offset-4"
          >
            Link de cadastro para os corretores
          </a>
        }
      />
      <PainelCorretores
        corretores={corretores.data ?? []}
        regras={
          regras.data ?? {
            comissao_com_creci: 5,
            comissao_sem_creci: 3,
            regras: null,
            aviso: null,
          }
        }
        obras={(obras.data ?? []).map((o) => {
          const extra = (extras.data ?? []).find((e) => e.empreendimento_id === o.id);
          return {
            ...o,
            condicoes: extra?.condicoes ?? "",
            materiais: lerMateriais(extra?.materiais),
          };
        })}
      />
    </div>
  );
}
