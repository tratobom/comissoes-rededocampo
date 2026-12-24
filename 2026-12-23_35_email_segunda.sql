-- E-mail motivacional de toda segunda às 7h (vendedores e colaboradores). Função: funcoes/segunda-motivacional
create table if not exists public.email_segunda_cfg (
  id int primary key default 1 check (id = 1),
  ativo boolean not null default true,
  alterado_em timestamptz not null default now()
);
insert into public.email_segunda_cfg (id) values (1) on conflict do nothing;
alter table public.email_segunda_cfg enable row level security;
create policy esc_sel on public.email_segunda_cfg for select to authenticated using ((select public.eh_admin()));
create policy esc_upd on public.email_segunda_cfg for update to authenticated using ((select public.eh_admin())) with check ((select public.eh_admin()));

-- quem recebe: ativos com e-mail, menos o administrador e quem só visualiza (sem ser vendedor)
create or replace function public.destinatarios_segunda()
returns table (nome text, nome_completo text, email text, unidade text)
language sql stable security definer set search_path = public as $$
  select p.nome, p.nome_completo, lower(trim(p.email)), p.unidade from pessoas p
  where p.ativo and coalesce(trim(p.email), '') <> '' and not coalesce(p.is_admin, false)
    and not (coalesce(p.is_leitura, false) and not coalesce(p.is_vendedor, false))
$$;
revoke all on function public.destinatarios_segunda() from public, anon, authenticated;

-- toda segunda às 7h de Brasília (10h UTC)
select cron.schedule('email-segunda', '0 10 * * 1', $c$
  select net.http_post(
    url     := 'https://pdouhnvzsndpvnyzgumn.supabase.co/functions/v1/segunda-motivacional',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'aniversario_cron')),
    body    := '{}'::jsonb, timeout_milliseconds := 60000)
$c$);
