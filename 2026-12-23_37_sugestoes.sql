-- Sugestões e melhorias: qualquer pessoa manda; só o administrador vê todas, aprova/recusa e responde
create table if not exists public.sugestoes (
  id bigint generated always as identity primary key,
  autor uuid not null references public.pessoas(id) on delete cascade default public.minha_pessoa(),
  criado_em timestamptz not null default now(),
  tipo text not null default 'melhoria' check (tipo in ('melhoria','problema','duvida','ideia')),
  titulo text not null check (length(trim(titulo)) between 3 and 120),
  texto text not null check (length(trim(texto)) between 3 and 5000),
  status text not null default 'nova' check (status in ('nova','analise','aprovada','recusada','feita')),
  resposta text check (length(resposta) <= 2000),
  respondido_em timestamptz
);
create index if not exists sugestoes_autor_idx on public.sugestoes (autor);
alter table public.sugestoes enable row level security;
create policy sug_sel on public.sugestoes for select to authenticated using (autor = (select public.minha_pessoa()) or (select public.eh_admin()));
create policy sug_ins on public.sugestoes for insert to authenticated with check (autor = (select public.minha_pessoa()) and status = 'nova' and resposta is null);
create policy sug_upd on public.sugestoes for update to authenticated using ((select public.eh_admin())) with check ((select public.eh_admin()));
create policy sug_del on public.sugestoes for delete to authenticated using ((select public.eh_admin()) or (autor = (select public.minha_pessoa()) and status = 'nova'));
grant select, insert, update, delete on public.sugestoes to authenticated;
