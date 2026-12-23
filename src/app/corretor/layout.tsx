import type { Metadata } from "next";
import Link from "next/link";
import { LogOut } from "lucide-react";

import { sairCorretor } from "@/app/actions/corretor";
import { Logo } from "@/components/site/logo";
import { lerCorretor } from "@/lib/corretor";

/**
 * A casca da área do corretor: barra verde com a logo, o nome de quem
 * entrou e o botão de sair. Fica fora do layout do site de propósito:
 * sem pop-up de saída, banner de campanha nem pixels de anúncio, que
 * não fazem sentido para quem vende com a CS.
 */
export const metadata: Metadata = {
  title: { default: "Área do corretor", template: "%s | Área do corretor CS" },
  robots: { index: false, follow: false },
};

export default async function LayoutDoCorretor({
  children,
}: {
  children: React.ReactNode;
}) {
  const corretor = await lerCorretor();

  return (
    <div className="site portal-corretor min-h-svh bg-[var(--bg)]">
      <header className="bg-[#004527] text-white">
        <div className="mx-auto flex min-h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-8">
          <Link
            href="/corretor"
            className="flex min-w-0 items-center gap-3"
            aria-label="Área do corretor, início"
          >
            <Logo variante="branca" className="h-9 w-auto" />
            <span className="hidden border-l border-white/20 pl-3 text-sm text-white/75 sm:inline">
              Área do corretor
            </span>
          </Link>
          <div className="flex items-center gap-2 sm:gap-4">
            <Link
              href="/"
              className="hidden text-sm text-white/70 underline-offset-4 hover:text-white hover:underline sm:inline"
            >
              Ir para o site
            </Link>
            {corretor ? (
              <form action={sairCorretor}>
                <button
                  type="submit"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/20 px-4 text-sm text-white/90 transition-colors hover:bg-white/10"
                >
                  <LogOut className="h-4 w-4" />
                  Sair
                </button>
              </form>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pt-8 pb-20 sm:px-8 sm:pt-12">
        {children}
      </main>
    </div>
  );
}
