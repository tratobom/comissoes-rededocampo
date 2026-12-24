-- Consulta de preços: todo mundo com acesso ao sistema (vendedores e colaboradores) consulta preço e
-- se tem o produto em cada loja. Não mostra quantidade nem custo; o estoque detalhado continua restrito.

create table if not exists public.produtos_precos (
  codigo       text primary key,
  nome         text not null,
  un           text,
  grupo        text,
  fabricante   text,
  preco        numeric(12,2),
  preco_prazo  numeric(12,2),
  ativo        boolean not null default true,
  atualizado_em timestamptz not null default now()
);
create table if not exists public.precos_importacoes (
  id bigserial primary key,
  em timestamptz not null default now(),
  autor uuid default auth.uid(),
  arquivo text,
  produtos int,
  novos int,
  alterados int
);
alter table public.produtos_precos enable row level security;
alter table public.precos_importacoes enable row level security;
revoke all on public.produtos_precos, public.precos_importacoes from anon;
revoke insert, update, delete, truncate on public.produtos_precos, public.precos_importacoes from authenticated;
drop policy if exists precos_ler on public.produtos_precos;
create policy precos_ler on public.produtos_precos for select to authenticated using ((select public.minha_pessoa()) is not null);
drop policy if exists precos_imp_ler on public.precos_importacoes;
create policy precos_imp_ler on public.precos_importacoes for select to authenticated using ((select public.minha_pessoa()) is not null);

-- Lista para a consulta: produtos da tabela de preços + os do estoque, com situação por loja
-- (tem / pouco / falta), sem expor quantidades.
create or replace function public.consulta_produtos()
returns table (codigo text, nome text, un text, grupo text, fabricante text, preco numeric, preco_prazo numeric,
               ita text, pa text)
language sql stable security definer set search_path = public as $$
  with s as (
    select ei.codigo,
      max(ei.nome) nome, max(ei.un) un, max(ei.grupo) grupo, max(ei.fabricante) fabricante,
      max(case when ei.unidade = 'ita' then x.sit end) ita,
      max(case when ei.unidade = 'pa' then x.sit end) pa
    from estoque_itens ei
    cross join lateral (select greatest(coalesce(ei.estoque, 0), 0) - coalesce(ei.a_faturar, 0) as disp,
                               case when coalesce(ei.dias_ano, 0) > 0 then coalesce(ei.vendido_ano, 0) / ei.dias_ano else 0 end as dia) d
    cross join lateral (select case when d.disp <= 0 then 'falta' when d.disp < greatest(2, d.dia * 15) then 'pouco' else 'tem' end as sit) x
    where ei.ativo
    group by ei.codigo
  )
  select coalesce(p.codigo, s.codigo), coalesce(p.nome, s.nome), coalesce(p.un, s.un), coalesce(p.grupo, s.grupo),
         coalesce(p.fabricante, s.fabricante), p.preco, p.preco_prazo, s.ita, s.pa
  from (select * from produtos_precos where ativo) p
  full join s on s.codigo = p.codigo
  where (select public.minha_pessoa()) is not null
$$;
revoke all on function public.consulta_produtos() from public, anon;
grant execute on function public.consulta_produtos() to authenticated;

-- Importar a lista de preços (substitui tudo; o que sumiu do arquivo fica inativo).
create or replace function public.importar_precos(p_arquivo text, p_itens jsonb, p_simular boolean default false)
returns json language plpgsql security definer set search_path = public as $$
declare v_novos int; v_alt int; v_sai int; v_tot int;
begin
  if not public.eh_receber_editar() then raise exception 'SEM_PERMISSAO'; end if;
  create temp table _p on commit drop as
    select distinct on (x.codigo) x.codigo, x.nome, x.un, x.grupo, x.fabricante, x.preco, x.preco_prazo
    from jsonb_to_recordset(p_itens) as x(codigo text, nome text, un text, grupo text, fabricante text, preco numeric, preco_prazo numeric)
    where coalesce(trim(x.codigo), '') <> '' and coalesce(trim(x.nome), '') <> '';
  select count(*) into v_tot from _p;
  if v_tot = 0 then raise exception 'ARQUIVO_VAZIO'; end if;
  select count(*) into v_novos from _p where not exists (select 1 from produtos_precos p where p.codigo = _p.codigo);
  select count(*) into v_alt from _p join produtos_precos p using (codigo)
    where p.preco is distinct from _p.preco or p.preco_prazo is distinct from _p.preco_prazo or not p.ativo;
  select count(*) into v_sai from produtos_precos p where p.ativo and not exists (select 1 from _p where _p.codigo = p.codigo);
  if not p_simular then
    insert into produtos_precos as p (codigo, nome, un, grupo, fabricante, preco, preco_prazo, ativo, atualizado_em)
      select codigo, nome, un, grupo, fabricante, preco, preco_prazo, true, now() from _p
    on conflict (codigo) do update set nome = excluded.nome, un = excluded.un, grupo = excluded.grupo, fabricante = excluded.fabricante,
      preco = excluded.preco, preco_prazo = excluded.preco_prazo, ativo = true, atualizado_em = now();
    update produtos_precos p set ativo = false, atualizado_em = now() where p.ativo and not exists (select 1 from _p where _p.codigo = p.codigo);
    insert into precos_importacoes (arquivo, produtos, novos, alterados) values (p_arquivo, v_tot, v_novos, v_alt);
    insert into alteracoes (autor, descricao, area) values (auth.uid(),
      format('Importação da lista de preços: %s produtos (%s novos, %s com preço mudado, %s saíram da lista)', v_tot, v_novos, v_alt, v_sai), 'Preços');
  end if;
  return json_build_object('produtos', v_tot, 'novos', v_novos, 'alterados', v_alt, 'sairam', v_sai);
end $$;
revoke all on function public.importar_precos(text, jsonb, boolean) from public, anon;
grant execute on function public.importar_precos(text, jsonb, boolean) to authenticated;
