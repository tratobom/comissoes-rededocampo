-- Quem mais ajudou o Espantalho (sugestão da Giovanna): conta só sugestões aprovadas ou feitas; administração fica fora.
-- Já aplicado no Supabase. Também aplicado: tipo "duvida" nas sugestões (constraint sugestoes_tipo_ok).
create or replace function public.ranking_espantalho()
returns table (nome text, unidade text, aprovadas int, feitas int, eu boolean)
language sql stable security definer set search_path = public as $$
  select p.nome, p.unidade,
         count(*) filter (where s.status = 'aprovada')::int,
         count(*) filter (where s.status = 'feita')::int,
         p.id = public.minha_pessoa()
    from sugestoes s join pessoas p on p.id = s.autor
   where public.minha_pessoa() is not null and s.status in ('aprovada','feita') and not p.is_admin and p.ativo
   group by p.id, p.nome, p.unidade
   order by count(*) desc, p.nome
$$;
revoke all on function public.ranking_espantalho() from public, anon;
grant execute on function public.ranking_espantalho() to authenticated;
