-- Hora da última conferência de vendas com o Órix que deu certo, por loja (mesmo sem venda nova).
create table if not exists public.sinc_orix (unidade text primary key references public.unidades(id), em timestamptz not null default now());
alter table public.sinc_orix enable row level security;
revoke all on public.sinc_orix from public, anon, authenticated;

create or replace function public.registrar_sinc(p_unidade text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.eh_admin() then raise exception 'SEM_PERMISSAO'; end if;
  insert into public.sinc_orix (unidade, em) values (p_unidade, now())
  on conflict (unidade) do update set em = excluded.em;
end $$;

create or replace function public.ultima_sinc() returns table (unidade text, em timestamptz)
language sql stable security definer set search_path to 'public' as $$
  select s.unidade, s.em from public.sinc_orix s
   where public.eh_leitor() or s.unidade = (select p.unidade from public.pessoas p where p.id = public.minha_pessoa())
$$;
revoke all on function public.registrar_sinc(text) from public, anon;
revoke all on function public.ultima_sinc() from public, anon;
grant execute on function public.registrar_sinc(text) to authenticated;
grant execute on function public.ultima_sinc() to authenticated;