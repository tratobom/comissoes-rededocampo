-- Migração 2026-12-21 · 28 — Histórico só cresce: ninguém altera nem apaga registros,
-- nem administrador. Não apaga nenhum dado.
revoke insert, update, delete, truncate, references, trigger on public.alteracoes from anon, authenticated;
revoke select on public.alteracoes from anon;
create or replace function public.historico_travado() returns trigger language plpgsql set search_path = public as $$
begin raise exception 'HISTORICO_NAO_PODE_SER_ALTERADO'; end $$;
revoke execute on function public.historico_travado() from public, anon, authenticated;
drop trigger if exists trg_historico_travado on public.alteracoes;
create trigger trg_historico_travado before update or delete or truncate on public.alteracoes for each statement execute function public.historico_travado();
