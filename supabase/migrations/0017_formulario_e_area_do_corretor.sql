-- =====================================================================
-- Formulário editável e área do corretor (reunião com a CS, 22/12/2026)
--
-- 1. Contas novas só viram equipe do painel quando o painel pede.
--    Até aqui, TODA conta criada no Supabase nascia com perfil de
--    "editor" (e is_staff() responde sim para qualquer perfil ativo).
--    Com o cadastro de corretores, isso daria acesso ao painel a quem se
--    cadastrasse. Agora o perfil só nasce quando a conta é criada pela
--    tela Usuários (metadado tipo = 'equipe').
-- 2. Cadastro de interessado guarda as respostas do formulário na ordem
--    em que foram feitas (as perguntas agora mudam pelo painel).
-- 3. Corretores parceiros: cadastro, aprovação pela CS e último acesso.
-- 4. Por empreendimento, o que só o corretor vê: condições e materiais
--    (links do Google Drive). E as regras gerais, com a comissão.
--
-- O que é só do corretor fica em tabelas sem leitura pública: o portal
-- confere no servidor se o corretor está aprovado e só então lê, com a
-- chave de serviço. A equipe com acesso a Cadastros administra tudo.
-- =====================================================================

-- ------------------------------------------------- 1. contas da equipe
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Corretor, ou conta criada por fora do painel: sem perfil, sem painel.
  if coalesce(new.raw_user_meta_data ->> 'tipo', '') <> 'equipe' then
    return new;
  end if;

  insert into public.profiles (id, nome, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nome', split_part(new.email, '@', 1)),
    new.email,
    'editor'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ------------------------------------------------ 2. respostas do lead
alter table public.leads
  add column if not exists respostas jsonb not null default '[]'::jsonb;

alter table public.leads drop constraint if exists leads_respostas_tamanho;
alter table public.leads
  add constraint leads_respostas_tamanho check (
    jsonb_typeof(respostas) = 'array' and pg_column_size(respostas) <= 12000
  );

comment on column public.leads.respostas is
  'Respostas do formulário na ordem: [{"pergunta": "Idade", "resposta": "32 anos"}].';

-- -------------------------------------------------------- 3. corretores
create table if not exists public.corretores (
  id             uuid primary key references auth.users (id) on delete cascade,
  nome           text not null check (char_length(nome) between 3 and 120),
  cpf            text not null unique check (cpf ~ '^\d{11}$'),
  creci          text check (creci is null or char_length(creci) <= 30),
  whatsapp       text not null check (char_length(whatsapp) <= 20),
  email          text not null check (char_length(email) <= 160),
  situacao       text not null default 'pendente'
                 check (situacao in ('pendente', 'aprovado', 'bloqueado')),
  aprovado_em    timestamptz,
  aprovado_por   uuid references public.profiles (id) on delete set null,
  ultimo_acesso  timestamptz,
  anotacoes      text check (anotacoes is null or char_length(anotacoes) <= 2000),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

drop trigger if exists corretores_touch on public.corretores;
create trigger corretores_touch before update on public.corretores
  for each row execute function public.touch_updated_at();

create index if not exists corretores_situacao_idx
  on public.corretores (situacao, created_at desc);

alter table public.corretores enable row level security;

drop policy if exists "corretor le o proprio" on public.corretores;
create policy "corretor le o proprio" on public.corretores
  for select to authenticated using (id = auth.uid());

drop policy if exists "cadastros gerencia corretores" on public.corretores;
create policy "cadastros gerencia corretores" on public.corretores
  for all to authenticated
  using (public.pode('cadastros')) with check (public.pode('cadastros'));

comment on table public.corretores is
  'Corretores parceiros. Só veem a área do corretor depois de aprovados pela CS.';

-- ------------------------------- 4. o que o corretor vê de cada projeto
create table if not exists public.corretor_empreendimento (
  empreendimento_id uuid primary key
                    references public.empreendimentos (id) on delete cascade,
  condicoes         text check (condicoes is null or char_length(condicoes) <= 4000),
  -- [{"titulo": "Apresentação", "url": "https://drive.google.com/..."}]
  materiais         jsonb not null default '[]'::jsonb
                    check (jsonb_typeof(materiais) = 'array'
                           and pg_column_size(materiais) <= 12000),
  updated_at        timestamptz not null default now()
);

drop trigger if exists corretor_empreendimento_touch on public.corretor_empreendimento;
create trigger corretor_empreendimento_touch before update on public.corretor_empreendimento
  for each row execute function public.touch_updated_at();

alter table public.corretor_empreendimento enable row level security;

drop policy if exists "cadastros gerencia material do corretor" on public.corretor_empreendimento;
create policy "cadastros gerencia material do corretor" on public.corretor_empreendimento
  for all to authenticated
  using (public.pode('cadastros')) with check (public.pode('cadastros'));

-- Regras gerais da área: comissão e avisos. Uma linha só.
create table if not exists public.portal_corretor (
  id                  smallint primary key default 1 check (id = 1),
  comissao_com_creci  numeric(4, 2) not null default 5
                      check (comissao_com_creci between 0 and 20),
  comissao_sem_creci  numeric(4, 2) not null default 3
                      check (comissao_sem_creci between 0 and 20),
  regras              text check (regras is null or char_length(regras) <= 4000),
  aviso               text check (aviso is null or char_length(aviso) <= 1000),
  updated_at          timestamptz not null default now()
);

insert into public.portal_corretor (id, regras)
values (
  1,
  E'Reservas valem por 24 horas. Depois disso a unidade volta a ficar disponível.\nA comissão cheia vale para corretor com CRECI ativo.'
)
on conflict (id) do nothing;

drop trigger if exists portal_corretor_touch on public.portal_corretor;
create trigger portal_corretor_touch before update on public.portal_corretor
  for each row execute function public.touch_updated_at();

alter table public.portal_corretor enable row level security;

drop policy if exists "cadastros gerencia portal do corretor" on public.portal_corretor;
create policy "cadastros gerencia portal do corretor" on public.portal_corretor
  for all to authenticated
  using (public.pode('cadastros')) with check (public.pode('cadastros'));
