-- =====================================================================
-- Migração 2026-12-21 · 27 — Estoque e projeção de compras
-- Não apaga nenhum dado.
--
-- Relatório "giro" do Órix, uma loja por arquivo (pode ser um grupo por vez):
-- estoque, vendido no período, fabricante e grupo. O período (dias) é deduzido
-- pelo app (giro × tempo de giro). Guardamos duas médias:
--  • 'ano'     = relatório de 240 dias ou mais (média histórica)
--  • 'recente' = relatório mais curto, ex.: 4 meses (ritmo atual)
-- Importar de novo atualiza só os GRUPOS que estão no arquivo, daquela loja.
-- Quem vê: administrador, somente leitura e financeiro. Quem importa:
-- administrador e financeiro.
-- =====================================================================
create table if not exists public.estoque_itens (
  unidade text not null references public.unidades(id),
  codigo text not null, nome text not null, un text, grupo text, fabricante text, cod_fabrica text,
  estoque numeric(14,3) not null default 0, a_receber numeric(14,3) not null default 0, a_faturar numeric(14,3) not null default 0,
  vendido_ano numeric(14,3), dias_ano int, vendido_rec numeric(14,3), dias_rec int,
  ativo boolean not null default true, posicao_em timestamptz not null default now(),
  primary key (unidade, codigo));
create table if not exists public.estoque_importacoes (
  id bigserial primary key, unidade text not null references public.unidades(id), em timestamptz not null default now(),
  autor uuid default auth.uid(), arquivo text, base text not null check (base in ('ano', 'recente')), dias int not null, produtos int, grupos text[]);
alter table public.estoque_itens enable row level security;
alter table public.estoque_importacoes enable row level security;
drop policy if exists ei_ler on public.estoque_itens;        create policy ei_ler on public.estoque_itens for select to authenticated using (public.eh_receber_ver());
drop policy if exists em_ler on public.estoque_importacoes;  create policy em_ler on public.estoque_importacoes for select to authenticated using (public.eh_receber_ver());
revoke all on public.estoque_itens, public.estoque_importacoes from anon, authenticated;
grant select on public.estoque_itens, public.estoque_importacoes to authenticated;

create or replace function public.importar_giro(p_unidade text, p_arquivo text, p_dias int, p_itens jsonb, p_simular boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_base text := case when p_dias >= 240 then 'ano' else 'recente' end; g text[]; n int; n_novos int; n_saem int; n_iguais int; r jsonb;
begin
  if not public.eh_receber_editar() then raise exception 'SEM_PERMISSAO'; end if;
  if not exists (select 1 from public.unidades where id = p_unidade) then raise exception 'LOJA_INVALIDA'; end if;
  if p_dias is null or p_dias < 15 or p_dias > 800 then raise exception 'PERIODO_INVALIDO'; end if;
  drop table if exists _gx;
  create temp table _gx on commit drop as
  select e->>'codigo' codigo, e->>'nome' nome, e->>'un' un, coalesce(e->>'grupo', 'SEM GRUPO') grupo, coalesce(e->>'fabricante', 'SEM FABRICANTE') fabricante, e->>'cod_fabrica' cod_fabrica,
         (e->>'estoque')::numeric estoque, (e->>'a_receber')::numeric a_receber, (e->>'a_faturar')::numeric a_faturar, (e->>'vendido')::numeric vendido
    from jsonb_array_elements(p_itens) e;
  select count(*), array_agg(distinct grupo order by grupo) into n, g from _gx;
  if n = 0 then raise exception 'ARQUIVO_VAZIO'; end if;
  if n <> (select count(distinct codigo) from _gx) then raise exception 'PRODUTO_REPETIDO_NO_ARQUIVO'; end if;
  select count(*) into n_novos from _gx x where not exists (select 1 from public.estoque_itens i where i.unidade = p_unidade and i.codigo = x.codigo);
  select count(*) into n_saem from public.estoque_itens i where i.unidade = p_unidade and i.ativo and i.grupo = any(g) and not exists (select 1 from _gx x where x.codigo = i.codigo);
  select count(*) into n_iguais from _gx x join public.estoque_itens i on i.codigo = x.codigo and i.unidade <> p_unidade and i.ativo
   where i.estoque = x.estoque and x.vendido = case v_base when 'ano' then i.vendido_ano else i.vendido_rec end;
  r := jsonb_build_object('produtos', n, 'novos', n_novos, 'saem', n_saem, 'base', v_base, 'grupos', to_jsonb(g), 'iguais_outra_loja', n_iguais);
  if p_simular then return r; end if;

  -- não vendeu no período: média zero (no relatório do ano, sai da lista)
  update public.estoque_itens i set ativo = case v_base when 'ano' then false else i.ativo end,
         vendido_ano = case v_base when 'ano' then 0 else i.vendido_ano end, dias_ano = case v_base when 'ano' then p_dias else i.dias_ano end,
         vendido_rec = case v_base when 'recente' then 0 else i.vendido_rec end, dias_rec = case v_base when 'recente' then p_dias else i.dias_rec end
   where i.unidade = p_unidade and i.grupo = any(g) and not exists (select 1 from _gx x where x.codigo = i.codigo);
  insert into public.estoque_itens as i (unidade, codigo, nome, un, grupo, fabricante, cod_fabrica, estoque, a_receber, a_faturar, vendido_ano, dias_ano, vendido_rec, dias_rec)
  select p_unidade, codigo, nome, un, grupo, fabricante, cod_fabrica, estoque, coalesce(a_receber, 0), coalesce(a_faturar, 0),
         case v_base when 'ano' then vendido end, case v_base when 'ano' then p_dias end, case v_base when 'recente' then vendido end, case v_base when 'recente' then p_dias end from _gx
  on conflict (unidade, codigo) do update set nome = excluded.nome, un = excluded.un, grupo = excluded.grupo, fabricante = excluded.fabricante, cod_fabrica = excluded.cod_fabrica,
    estoque = excluded.estoque, a_receber = excluded.a_receber, a_faturar = excluded.a_faturar,
    vendido_ano = coalesce(excluded.vendido_ano, i.vendido_ano), dias_ano = coalesce(excluded.dias_ano, i.dias_ano),
    vendido_rec = coalesce(excluded.vendido_rec, i.vendido_rec), dias_rec = coalesce(excluded.dias_rec, i.dias_rec), ativo = true, posicao_em = now();
  insert into public.estoque_importacoes (unidade, arquivo, base, dias, produtos, grupos) values (p_unidade, p_arquivo, v_base, p_dias, n, g);
  insert into public.alteracoes (autor, descricao, area) values (auth.uid(),
    format('Importação do estoque · %s: %s produtos · vendas de %s dias · %s', p_unidade, n, p_dias, left(array_to_string(g, ', '), 200)), 'Estoque');
  return r;
end $$;
revoke execute on function public.importar_giro(text, text, int, jsonb, boolean) from public, anon;
grant execute on function public.importar_giro(text, text, int, jsonb, boolean) to authenticated;

-- sininho: produtos acabando (um aviso por importação) e estoque sem atualizar há 30 dias
do $do$ declare d text := pg_get_functiondef('public.minhas_notificacoes()'::regprocedure); m text := '  ---------------- administração'; begin
  if position('rota'', ''estoque''' in d) > 0 then return; end if;
  if position(m in d) = 0 then raise exception 'marcador não encontrado'; end if;
  execute replace(d, m, $x$  ---------------- estoque
  if fin and (select count(distinct unidade) from public.estoque_itens) = (select count(*) from public.unidades) then
    select max(em) into a from public.estoque_importacoes;
    select count(*) into n from (
      select i.codigo from public.estoque_itens i where i.ativo group by i.codigo
      having sum(coalesce(i.vendido_ano / nullif(i.dias_ano, 0), i.vendido_rec / nullif(i.dias_rec, 0), 0)) * 30 >= 1
         and greatest(sum(greatest(i.estoque, 0) + i.a_receber - i.a_faturar), 0)
             <= sum(coalesce(i.vendido_ano / nullif(i.dias_ano, 0), i.vendido_rec / nullif(i.dias_rec, 0), 0)) * 15) z;
    if n > 0 then out := out || jsonb_build_object('k', 'est', 'em', a.max, 'ico', 'box', 'rota', 'estoque', 'per', 'acabando', 'alerta', true,
      't', format('%s produto%s acabando ou em falta', n, case when n > 1 then 's' else '' end), 'd', 'Somando as duas lojas, o estoque dura até 15 dias.'); end if;
    if edita and a.max < now() - interval '30 days' then out := out || jsonb_build_object('k', 'esd' || h, 'em', h0, 'ico', 'clock', 'rota', 'estoque', 'alerta', true,
      't', 'Estoque sem atualizar', 'd', 'Última importação em ' || to_char(a.max at time zone 'America/Sao_Paulo', 'DD/MM') || '. Importe o relatório de giro.'); end if;
  end if;

$x$ || m);
end $do$;
