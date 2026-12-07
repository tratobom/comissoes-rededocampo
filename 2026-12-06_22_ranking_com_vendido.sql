-- =====================================================================
-- Migração 2026-12-06 · 22 — Ranking da equipe passa a mostrar o vendido
-- Não apaga nenhum dado. Pedido do administrador: a equipe vê quanto cada um
-- vendeu no ranking. Meta, % da meta e comissão dos outros continuam ocultos.
-- =====================================================================
drop function if exists public.ranking_equipe(date);
create function public.ranking_equipe(p_mes date)
returns table (pos int, nome text, unidade text, eu boolean, vendido numeric)
language sql stable security definer set search_path = public as $$
  select (row_number() over (order by l.vendido desc, p.nome))::int, p.nome, p.unidade, p.id = public.minha_pessoa(), l.vendido
    from public.lancamentos l join public.pessoas p on p.id = l.pessoa
   where l.mes = p_mes and l.vendido is not null and p.ativo and p.is_vendedor and not p.sem_comissao
     and public.minha_pessoa() is not null
     and (public.eh_leitor() or public.mes_visivel(p_mes))
   order by 1
$$;
revoke execute on function public.ranking_equipe(date) from public, anon;
grant execute on function public.ranking_equipe(date) to authenticated;
