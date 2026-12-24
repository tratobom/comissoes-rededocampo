-- A equipe recebe só posição e nome. Pontos e detalhe só vão para o administrador.
create or replace function public.ranking_uso_geral(p_desde date)
returns table(nome text, unidade text, eu boolean, pontos integer, tarefas integer, pendencias integer, sugestoes integer, aprovadas integer, avisos integer, precos integer, telas integer, mensagens integer, acessos integer)
language sql stable security definer set search_path to 'public' as $$
  with ac as (
    select p.nome, sum(least(d.n, 5))::int n
      from (select a.autor, (a.em at time zone 'America/Sao_Paulo')::date dia, count(*) n from alteracoes a where a.area = 'Acesso' group by 1, 2) d
      join pessoas p on p.auth_id = d.autor and p.ativo and not coalesce(p.is_admin, false)
     where d.dia >= p_desde group by p.id, p.nome
  ), t as (
    select r.*, coalesce(ac.n, 0) ent, (r.eu or (select public.eh_admin())) ve
      from public.ranking_uso(p_desde) r left join ac on ac.nome = r.nome
  )
  select t.nome, t.unidade, t.eu, t.pontos + t.ent,
         case when t.ve then t.tarefas end, case when t.ve then t.pendencias end, case when t.ve then t.sugestoes end, case when t.ve then t.aprovadas end,
         case when t.ve then t.avisos end, case when t.ve then t.precos end, case when t.ve then t.telas end, case when t.ve then t.mensagens end, case when t.ve then t.ent end
    from t order by 4 desc, 1
$$;

create or replace function public.ranking_uso_posicao(p_desde date)
returns table(posicao integer, nome text, unidade text, eu boolean, pontos integer, detalhe jsonb)
language sql stable security definer set search_path to 'public' as $$
  select case when r.pontos > 0 then (rank() over (order by r.pontos desc))::int end, r.nome, r.unidade, r.eu,
         case when a.adm then r.pontos end,
         case when a.adm then to_jsonb(r) - 'nome' - 'unidade' - 'eu' - 'pontos' end
    from public.ranking_uso_geral(p_desde) r cross join (select public.eh_admin() adm) a
   order by 1 nulls last, 2
$$;

revoke all on function public.ranking_uso(date) from public, anon, authenticated;
revoke all on function public.ranking_uso_geral(date) from public, anon, authenticated;
revoke all on function public.ranking_uso_posicao(date) from public, anon;
grant execute on function public.ranking_uso_posicao(date) to authenticated;
