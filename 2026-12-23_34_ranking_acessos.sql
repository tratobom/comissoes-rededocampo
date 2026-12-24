-- Ranking de acessos para toda a equipe: só posição, dias, entradas e último acesso (não mostra o que cada um fez)
create or replace function public.ranking_acessos(p_desde timestamptz, p_ate timestamptz default now())
returns table (nome text, unidade text, dias int, entradas int, ultimo timestamptz, eu boolean)
language sql stable security definer set search_path = public as $$
  select p.nome, p.unidade,
         count(distinct (a.em at time zone 'America/Sao_Paulo')::date)::int,
         count(a.id)::int, max(a.em), p.auth_id = auth.uid()
  from pessoas p
  left join alteracoes a on a.autor = p.auth_id and a.area = 'Acesso' and a.em >= p_desde and a.em < p_ate
  where p.ativo and p.auth_id is not null and not coalesce(p.is_admin, false) and (select public.minha_pessoa()) is not null  -- administrador fica fora
  group by p.id
$$;
revoke all on function public.ranking_acessos(timestamptz, timestamptz) from public, anon;
grant execute on function public.ranking_acessos(timestamptz, timestamptz) to authenticated;
