-- =====================================================================
-- Ajustes de conteúdo pedidos pela CS (dezembro de 2026).
--
-- 1. A galeria mostra só o projeto pronto: sai a foto do terreno vazio
--    do Flat Premium II e as fotos de obra em andamento do House Premium
--    (uma delas era, na verdade, a garagem do Aurora). Os arquivos ficam
--    no armazenamento; só a ligação com a galeria some.
-- 2. As plantas trocam de arquivo: as do Aurora perderam o fundo branco
--    (agora transparente) e as do Flat, a margem preta em volta.
-- 3. Nenhuma foto tem legenda.
-- 4. A CS não vende terrenos: o tipo sai e os textos deixam de citá-lo.
-- =====================================================================

delete from public.empreendimento_imagens
where url in (
  'empreendimentos/flat-premium-ii/flat2-cena11.webp',
  'empreendimentos/house-premium-residence/house-obra-guarita.webp',
  'empreendimentos/house-premium-residence/house-obra-casas.webp',
  'empreendimentos/house-premium-residence/house-obra-fachada.webp'
);

update public.empreendimento_imagens
set url = replace(url, '.webp', '-recorte.webp')
where url in (
  'empreendimentos/aurora-premium-residence/aurora-planta-a.webp',
  'empreendimentos/aurora-premium-residence/aurora-planta-b.webp',
  'empreendimentos/flat-premium-ii/flat2-cena20.webp',
  'empreendimentos/flat-premium-ii/flat2-cena21.webp'
);

update public.empreendimento_imagens set legenda = null where legenda is not null;

delete from public.tipos_empreendimento
where nome ilike 'terreno%'
  and not exists (
    select 1 from public.empreendimentos e
    where e.tipo_id = tipos_empreendimento.id
  );

update public.site_settings
set valor = jsonb_set(
  valor, '{descricao}',
  to_jsonb(replace(valor->>'descricao', 'Casas, apartamentos e terrenos com', 'Casas e apartamentos com'))
)
where chave = 'seo' and valor->>'descricao' ilike '%terrenos%';

update public.site_settings
set valor = jsonb_set(
  valor, '{subtitulo}',
  to_jsonb(replace(valor->>'subtitulo', 'Casas, apartamentos e terrenos com', 'Casas e apartamentos com'))
)
where chave = 'hero' and valor->>'subtitulo' ilike '%terrenos%';

update public.site_settings
set valor = jsonb_set(
  valor, '{texto}',
  to_jsonb(replace(valor->>'texto', 'de casas e apartamentos a terrenos.', 'de casas em condomínio a flats.'))
)
where chave = 'todos_empreendimentos' and valor->>'texto' ilike '%terrenos%';
