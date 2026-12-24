-- Preços: só o administrador altera (à mão ou importando) e cada mudança fica no histórico do produto.

create table if not exists public.precos_historico (
  id bigserial primary key,
  codigo text not null,
  em timestamptz not null default now(),
  autor uuid default auth.uid(),
  origem text not null default 'manual',        -- 'manual' | 'importação'
  preco_antes numeric(12,2), preco_depois numeric(12,2),
  prazo_antes numeric(12,2), prazo_depois numeric(12,2)
);
create index if not exists precos_historico_cod on public.precos_historico (codigo, em desc);
alter table public.precos_historico enable row level security;
revoke all on public.precos_historico from anon;
revoke insert, update, delete, truncate on public.precos_historico from authenticated;
drop policy if exists precos_hist_ler on public.precos_historico;
create policy precos_hist_ler on public.precos_historico for select to authenticated using ((select public.eh_leitor()));

-- grava no histórico toda vez que o preço muda (manual ou importação)
create or replace function public.precos_hist_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.preco is null and new.preco_prazo is null then return new; end if;
  if tg_op = 'UPDATE' and new.preco is not distinct from old.preco and new.preco_prazo is not distinct from old.preco_prazo then return new; end if;
  insert into precos_historico (codigo, origem, preco_antes, preco_depois, prazo_antes, prazo_depois)
  values (new.codigo, coalesce(nullif(current_setting('app.origem_preco', true), ''), 'manual'),
          case when tg_op = 'UPDATE' then old.preco end, new.preco,
          case when tg_op = 'UPDATE' then old.preco_prazo end, new.preco_prazo);
  return new;
end $$;
drop trigger if exists trg_precos_hist on public.produtos_precos;
create trigger trg_precos_hist after insert or update on public.produtos_precos for each row execute function public.precos_hist_trg();

-- alteração manual de um produto (só admin). Produto que só existe no estoque entra na lista de preços.
create or replace function public.alterar_preco(p_codigo text, p_preco numeric, p_prazo numeric default null)
returns json language plpgsql security definer set search_path = public as $$
declare v_ant produtos_precos; v_nome text; v_un text; v_grupo text; v_fab text;
begin
  if not public.eh_admin() or coalesce((select is_leitura from pessoas where auth_id = auth.uid()), false) then raise exception 'SEM_PERMISSAO'; end if;
  if p_preco is not null and p_preco < 0 or p_prazo is not null and p_prazo < 0 then raise exception 'PRECO_INVALIDO'; end if;
  perform set_config('app.origem_preco', 'manual', true);
  select * into v_ant from produtos_precos where codigo = p_codigo;
  if v_ant.codigo is null then
    select nome, un, grupo, fabricante into v_nome, v_un, v_grupo, v_fab from estoque_itens where codigo = p_codigo order by ativo desc limit 1;
    if v_nome is null then raise exception 'PRODUTO_NAO_ENCONTRADO'; end if;
    insert into produtos_precos (codigo, nome, un, grupo, fabricante, preco, preco_prazo) values (p_codigo, v_nome, v_un, v_grupo, v_fab, p_preco, p_prazo);
  else
    if v_ant.preco is not distinct from p_preco and v_ant.preco_prazo is not distinct from p_prazo then return json_build_object('mudou', false); end if;
    v_nome := v_ant.nome;
    update produtos_precos set preco = p_preco, preco_prazo = p_prazo, ativo = true, atualizado_em = now() where codigo = p_codigo;
  end if;
  insert into alteracoes (autor, descricao, area) values (auth.uid(),
    format('Preço de %s (cód. %s): %s → %s%s', v_nome, p_codigo,
      coalesce('R$ ' || translate(to_char(v_ant.preco, 'FM999G999G990D00'), ',.', '.,'), 'sem preço'), coalesce('R$ ' || translate(to_char(p_preco, 'FM999G999G990D00'), ',.', '.,'), 'sem preço'),
      case when v_ant.preco_prazo is distinct from p_prazo then format(' · a prazo %s → %s', coalesce('R$ ' || translate(to_char(v_ant.preco_prazo, 'FM999G999G990D00'), ',.', '.,'), '—'), coalesce('R$ ' || translate(to_char(p_prazo, 'FM999G999G990D00'), ',.', '.,'), '—')) else '' end), 'Preços');
  return json_build_object('mudou', true);
end $$;
revoke all on function public.alterar_preco(text, numeric, numeric) from public, anon;
grant execute on function public.alterar_preco(text, numeric, numeric) to authenticated;

-- importar lista: só admin, e o histórico marca 'importação'
create or replace function public.importar_precos(p_arquivo text, p_itens jsonb, p_simular boolean default false)
returns json language plpgsql security definer set search_path = public as $$
declare v_novos int; v_alt int; v_sai int; v_tot int;
begin
  if not public.eh_admin() or coalesce((select is_leitura from pessoas where auth_id = auth.uid()), false) then raise exception 'SEM_PERMISSAO'; end if;
  perform set_config('app.origem_preco', 'importação', true);
  drop table if exists _p;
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


-- consulta: marca se o produto movimenta (tem estoque, venda no ano ou pedido a receber em alguma loja)
drop function if exists public.consulta_produtos();
create function public.consulta_produtos()
returns table (codigo text, nome text, un text, grupo text, fabricante text, preco numeric, preco_prazo numeric,
               ita text, pa text, movimenta boolean)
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
         coalesce(p.fabricante, s.fabricante), p.preco, p.preco_prazo, s.ita, s.pa, coalesce(s.mov, false)
  from (select * from produtos_precos where ativo) p
  full join s on s.codigo = p.codigo
  where (select public.minha_pessoa()) is not null
$$;
revoke all on function public.consulta_produtos() from public, anon;
grant execute on function public.consulta_produtos() to authenticated;
