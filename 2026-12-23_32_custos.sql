-- Custo: só o administrador vê. Fica numa tabela separada, que a consulta dos vendedores nunca lê.
create table if not exists public.produtos_custos (
  codigo text primary key,
  custo numeric(12,4),
  atualizado_em timestamptz not null default now()
);
alter table public.produtos_custos enable row level security;
revoke all on public.produtos_custos from anon;
revoke insert, update, delete, truncate on public.produtos_custos from authenticated;
drop policy if exists custos_ler on public.produtos_custos;
create policy custos_ler on public.produtos_custos for select to authenticated using ((select public.eh_admin()));

create or replace function public.importar_precos(p_arquivo text, p_itens jsonb, p_simular boolean default false)
returns json language plpgsql security definer set search_path = public as $$
declare v_novos int; v_alt int; v_sai int; v_tot int;
begin
  if not public.eh_admin() or coalesce((select is_leitura from pessoas where auth_id = auth.uid()), false) then raise exception 'SEM_PERMISSAO'; end if;
  perform set_config('app.origem_preco', 'importação', true);
  drop table if exists _p;
  create temp table _p on commit drop as
    select distinct on (x.codigo) x.codigo, x.nome, x.un, x.grupo, x.fabricante, x.preco, x.preco_prazo, x.custo
    from jsonb_to_recordset(p_itens) as x(codigo text, nome text, un text, grupo text, fabricante text, preco numeric, preco_prazo numeric, custo numeric)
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
    insert into produtos_custos (codigo, custo, atualizado_em) select codigo, custo, now() from _p where custo is not null
    on conflict (codigo) do update set custo = excluded.custo, atualizado_em = now();
    update produtos_precos p set ativo = false, atualizado_em = now() where p.ativo and not exists (select 1 from _p where _p.codigo = p.codigo);
    insert into precos_importacoes (arquivo, produtos, novos, alterados) values (p_arquivo, v_tot, v_novos, v_alt);
    insert into alteracoes (autor, descricao, area) values (auth.uid(),
      format('Importação da lista de preços: %s produtos (%s novos, %s com preço mudado, %s saíram da lista)', v_tot, v_novos, v_alt, v_sai), 'Preços');
  end if;
  return json_build_object('produtos', v_tot, 'novos', v_novos, 'alterados', v_alt, 'sairam', v_sai);
end $$;
