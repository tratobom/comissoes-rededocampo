-- Ranking de uso com as entradas: pontos das ações (ranking_uso) + 1 por entrada no sistema, até 5 por dia
create or replace function public.ranking_uso_geral(p_desde date)
returns table(nome text, unidade text, eu boolean, pontos integer, tarefas integer, pendencias integer, sugestoes integer, aprovadas integer, avisos integer, precos integer, telas integer, mensagens integer, acessos integer)
language sql stable security definer set search_path to 'public' as $$
  with ac as (
    select p.nome, sum(least(d.n, 5))::int n
      from (select a.autor, (a.em at time zone 'America/Sao_Paulo')::date dia, count(*) n from alteracoes a where a.area = 'Acesso' group by 1, 2) d
      join pessoas p on p.auth_id = d.autor and p.ativo and not coalesce(p.is_admin, false)
     where d.dia >= p_desde group by p.id, p.nome
  )
  select r.nome, r.unidade, r.eu, r.pontos + coalesce(ac.n, 0), r.tarefas, r.pendencias, r.sugestoes, r.aprovadas, r.avisos, r.precos, r.telas, r.mensagens, coalesce(ac.n, 0)
    from public.ranking_uso(p_desde) r left join ac on ac.nome = r.nome
   order by 4 desc, 1
$$;
revoke all on function public.ranking_uso_geral(date) from public, anon;
grant execute on function public.ranking_uso_geral(date) to authenticated;