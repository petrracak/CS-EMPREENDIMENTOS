"use client";

import Link from "next/link";
import { useActionState, useState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Eye, EyeOff, Loader2 } from "lucide-react";

import {
  cadastrarCorretor,
  entrarCorretor,
  type EstadoCorretor,
} from "@/app/actions/corretor";
import { cn } from "@/lib/utils";

/** Os formulários de entrar e de pedir acesso da área do corretor. */

const CAMPO =
  "block min-h-12 w-full rounded-xl border border-[rgb(0_69_39/0.18)] bg-white px-4 text-base text-[var(--fg)] " +
  "transition-[border-color,box-shadow] placeholder:text-[var(--fg-tenue)]/70 " +
  "focus:border-[#00ab61] focus:shadow-[0_0_0_4px_rgb(0_171_97/0.12)] focus:outline-none";

function Rotulo({
  rotulo,
  apoio,
  erro,
  children,
}: {
  rotulo: string;
  apoio?: string;
  erro?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-[var(--fg)]">{rotulo}</span>
      {apoio ? (
        <span className="ml-1.5 text-xs text-[var(--fg-tenue)]">{apoio}</span>
      ) : null}
      <span className="mt-1.5 block">{children}</span>
      {erro ? (
        <span role="alert" className="mt-1.5 block text-sm text-[var(--color-acento-forte)]">
          {erro}
        </span>
      ) : null}
    </label>
  );
}

function Campo({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(CAMPO, className)} {...props} />;
}

function CampoSenha(props: ComponentProps<"input">) {
  const [ver, setVer] = useState(false);
  return (
    <span className="relative block">
      <Campo {...props} type={ver ? "text" : "password"} className="pr-12" />
      <button
        type="button"
        onClick={() => setVer((v) => !v)}
        aria-label={ver ? "Esconder a senha" : "Mostrar a senha"}
        className="absolute top-1/2 right-1 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-[var(--fg-tenue)] hover:text-[var(--fg)]"
      >
        {ver ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </span>
  );
}

function Enviar({ children }: { children: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="botao-novo botao-novo-primario w-full justify-center sm:w-auto"
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      <span>{pending ? "Aguarde…" : children}</span>
    </button>
  );
}

function ErroGeral({ texto }: { texto?: string }) {
  if (!texto) return null;
  return (
    <p
      role="alert"
      className="rounded-xl border border-[var(--color-acento-forte)]/40 bg-[var(--color-acento)]/10 px-4 py-3 text-sm"
    >
      {texto}
    </p>
  );
}

/** (93) 99141-5334 */
function mascaraTelefone(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** 529.982.247-25 */
function mascaraCpf(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2");
}

export function FormEntrar({
  destino,
  ajuda,
}: {
  destino: string;
  /** Link do WhatsApp da CS, para quem esqueceu a senha. */
  ajuda: string;
}) {
  const [estado, acao] = useActionState<EstadoCorretor, FormData>(entrarCorretor, {});
  return (
    <form action={acao} className="space-y-5">
      <input type="hidden" name="redirect" value={destino} />
      <Rotulo rotulo="E-mail">
        <Campo name="email" type="email" autoComplete="email" required inputMode="email" />
      </Rotulo>
      <Rotulo rotulo="Senha">
        <CampoSenha name="senha" autoComplete="current-password" required />
      </Rotulo>
      <ErroGeral texto={estado.erro} />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Enviar>Entrar</Enviar>
        <a
          href={ajuda}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm text-[#00552f] underline underline-offset-4"
        >
          Esqueci a senha
        </a>
      </div>
    </form>
  );
}

export function FormCadastro() {
  const [estado, acao] = useActionState<EstadoCorretor, FormData>(cadastrarCorretor, {});
  // Tudo controlado: o React limpa os campos soltos depois de cada envio,
  // e quem errou o CPF não precisa digitar o resto de novo.
  const [nome, setNome] = useState("");
  const [cpf, setCpf] = useState("");
  const [creci, setCreci] = useState("");
  const [zap, setZap] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const e = estado.erros ?? {};

  return (
    <form action={acao} className="space-y-5">
      {/* Campo escondido que só um robô preenche. */}
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden
        className="absolute -left-[9999px] h-0 w-0 opacity-0"
      />
      <Rotulo rotulo="Nome completo" erro={e.nome}>
        <Campo name="nome" autoComplete="name" required maxLength={120} value={nome} onChange={(ev) => setNome(ev.target.value)} />
      </Rotulo>
      <div className="grid gap-5 sm:grid-cols-2">
        <Rotulo rotulo="CPF" erro={e.cpf}>
          <Campo
            name="cpf"
            inputMode="numeric"
            required
            value={cpf}
            onChange={(ev) => setCpf(mascaraCpf(ev.target.value))}
            placeholder="000.000.000-00"
          />
        </Rotulo>
        <Rotulo rotulo="CRECI" apoio="se tiver" erro={e.creci}>
          <Campo name="creci" maxLength={30} placeholder="Ex.: 12345-F/PA" value={creci} onChange={(ev) => setCreci(ev.target.value)} />
        </Rotulo>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Rotulo rotulo="WhatsApp" erro={e.whatsapp}>
          <Campo
            name="whatsapp"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            required
            value={zap}
            onChange={(ev) => setZap(mascaraTelefone(ev.target.value))}
            placeholder="(93) 99999-9999"
          />
        </Rotulo>
        <Rotulo rotulo="E-mail" erro={e.email}>
          <Campo name="email" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(ev) => setEmail(ev.target.value)} />
        </Rotulo>
      </div>
      <Rotulo rotulo="Crie uma senha" apoio="mínimo de 8 caracteres" erro={e.senha}>
        <CampoSenha name="senha" autoComplete="new-password" required minLength={8} value={senha} onChange={(ev) => setSenha(ev.target.value)} />
      </Rotulo>
      <label className="flex cursor-pointer gap-3">
        <input
          type="checkbox"
          name="aceite"
          required
          className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--acento)]"
        />
        <span className="text-sm leading-relaxed text-[var(--fg-suave)]">
          Li e aceito os{" "}
          <Link href="/termos-de-uso" target="_blank" className="text-[#00552f] underline">
            termos de uso
          </Link>{" "}
          e a{" "}
          <Link
            href="/politica-de-privacidade"
            target="_blank"
            className="text-[#00552f] underline"
          >
            política de privacidade
          </Link>
          . Meus dados servem para a CS conferir o cadastro e falar comigo.
        </span>
      </label>
      {e.aceite ? <p className="text-sm text-[var(--color-acento-forte)]">{e.aceite}</p> : null}
      <ErroGeral texto={estado.erro} />
      <Enviar>Pedir acesso</Enviar>
    </form>
  );
}
