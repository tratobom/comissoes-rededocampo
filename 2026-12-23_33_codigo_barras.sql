-- Consulta de preços: código de barras (para achar o produto pela etiqueta)
alter table public.produtos_precos add column if not exists barras text;

create or replace function public.importar_precos(p_arquivo text, p_itens jsonb, p_simular boolean default false)
returns json language plpgsql security definer set search_path = public as $$
declare v_novos int; v_alt int; v_sai int; v_tot int;
begin
  if not public.eh_admin() or coalesce((select is_leitura from pessoas where auth_id = auth.uid()), false) then raise exception 'SEM_PERMISSAO'; end if;
  perform set_config('app.origem_preco', 'importação', true);
  drop table if exists _p;
  create temp table _p on commit drop as
    select distinct on (x.codigo) x.codigo, x.nome, x.un, x.grupo, x.fabricante, x.preco, x.preco_prazo, x.custo, x.barras
    from jsonb_to_recordset(p_itens) as x(codigo text, nome text, un text, grupo text, fabricante text, preco numeric, preco_prazo numeric, custo numeric, barras text)
    where coalesce(trim(x.codigo), '') <> '' and coalesce(trim(x.nome), '') <> '';
  select count(*) into v_tot from _p;
  if v_tot = 0 then raise exception 'ARQUIVO_VAZIO'; end if;
  select count(*) into v_novos from _p where not exists (select 1 from produtos_precos p where p.codigo = _p.codigo);
  select count(*) into v_alt from _p join produtos_precos p using (codigo)
    where p.preco is distinct from _p.preco or p.preco_prazo is distinct from _p.preco_prazo or not p.ativo;
  select count(*) into v_sai from produtos_precos p where p.ativo and not exists (select 1 from _p where _p.codigo = p.codigo);
  if not p_simular then
    insert into produtos_precos as p (codigo, nome, un, grupo, fabricante, preco, preco_prazo, barras, ativo, atualizado_em)
      select codigo, nome, un, grupo, fabricante, preco, preco_prazo, barras, true, now() from _p
    on conflict (codigo) do update set nome = excluded.nome, un = excluded.un, grupo = excluded.grupo, fabricante = excluded.fabricante,
      preco = excluded.preco, preco_prazo = excluded.preco_prazo, barras = excluded.barras, ativo = true, atualizado_em = now();
    insert into produtos_custos (codigo, custo, atualizado_em) select codigo, custo, now() from _p where custo is not null
    on conflict (codigo) do update set custo = excluded.custo, atualizado_em = now();
    update produtos_precos p set ativo = false, atualizado_em = now() where p.ativo and not exists (select 1 from _p where _p.codigo = p.codigo);
    insert into precos_importacoes (arquivo, produtos, novos, alterados) values (p_arquivo, v_tot, v_novos, v_alt);
    insert into alteracoes (autor, descricao, area) values (auth.uid(),
      format('Importação da lista de preços: %s produtos (%s novos, %s com preço mudado, %s saíram da lista)', v_tot, v_novos, v_alt, v_sai), 'Preços');
  end if;
  return json_build_object('produtos', v_tot, 'novos', v_novos, 'alterados', v_alt, 'sairam', v_sai);
end $$;

drop function if exists public.consulta_produtos();
create function public.consulta_produtos()
returns table (codigo text, nome text, un text, grupo text, fabricante text, preco numeric, preco_prazo numeric,
               ita text, pa text, movimenta boolean, barras text)
language sql stable security definer set search_path = public as $$
  with s as (
    select ei.codigo,
      max(ei.nome) nome, max(ei.un) un, max(ei.grupo) grupo, max(ei.fabricante) fabricante,
      max(case when ei.unidade = 'ita' then x.sit end) ita,
      max(case when ei.unidade = 'pa' then x.sit end) pa,
      bool_or(coalesce(ei.estoque, 0) > 0 or coalesce(ei.vendido_ano, 0) > 0 or coalesce(ei.a_receber, 0) > 0) mov
    from estoque_itens ei
    cross join lateral (select greatest(coalesce(ei.estoque, 0), 0) - coalesce(ei.a_faturar, 0) as disp,
                               case when coalesce(ei.dias_ano, 0) > 0 then coalesce(ei.vendido_ano, 0) / ei.dias_ano else 0 end as dia) d
    cross join lateral (select case when d.disp <= 0 then 'falta' when d.disp < greatest(2, d.dia * 15) then 'pouco' else 'tem' end as sit) x
    where ei.ativo
    group by ei.codigo
  )
  select coalesce(p.codigo, s.codigo), coalesce(p.nome, s.nome), coalesce(p.un, s.un), coalesce(p.grupo, s.grupo),
         coalesce(p.fabricante, s.fabricante), p.preco, p.preco_prazo, s.ita, s.pa, coalesce(s.mov, false), p.barras
  from (select * from produtos_precos where ativo) p
  full join s on s.codigo = p.codigo
  where (select public.minha_pessoa()) is not null
$$;
revoke all on function public.consulta_produtos() from public, anon;
grant execute on function public.consulta_produtos() to authenticated;
