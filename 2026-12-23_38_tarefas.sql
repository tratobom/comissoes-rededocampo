-- ============ Tarefas do dia (sugestão do Matheus no Espantalho) ============
-- Já aplicado no Supabase (migrations tarefas_do_dia e tarefa_pessoas).
-- Quem passa tarefas (e para quem): escopo 'todas' | 'ita' | 'pa'. "aprova" = pode aprovar (e o que ele cria já sai aprovado).
-- Matheus: todas, aprova. Camila: Itanhandu, precisa de aprovação. Ismael: Pouso Alto, aprova.
-- A tarefa só aparece para a pessoa depois de aprovada. Gravação só pelas funções (security definer).
create table public.tarefa_gestores (
  pessoa uuid primary key references public.pessoas(id) on delete cascade,
  escopo text not null check (escopo in ('todas','ita','pa')),
  aprova boolean not null default false
);
alter table public.tarefa_gestores enable row level security;
create policy tg_sel on public.tarefa_gestores for select to authenticated using (true);
insert into public.tarefa_gestores (pessoa, escopo, aprova)
select id, 'todas', true from pessoas where nome = 'Matheus' and is_admin
union all select id, 'ita', false from pessoas where nome = 'Camila' and unidade = 'ita'
union all select id, 'pa', true from pessoas where nome = 'Ismael' and unidade = 'pa';

-- tarefas fixas (repetem nos dias da semana marcados; 0=domingo … 6=sábado)
create table public.tarefa_modelos (
  id bigint generated always as identity primary key,
  titulo text not null check (length(trim(titulo)) between 3 and 140),
  descricao text check (length(descricao) <= 1000),
  responsavel uuid not null references public.pessoas(id) on delete cascade,
  dias int[] not null check (array_length(dias, 1) >= 1 and dias <@ array[0,1,2,3,4,5,6]),
  hora_limite time, urgente boolean not null default false,
  ativo boolean not null default true,
  aprovacao text not null default 'pendente' check (aprovacao in ('pendente','aprovada','recusada')),
  criado_por uuid references public.pessoas(id), criado_em timestamptz not null default now(),
  aprovado_por uuid references public.pessoas(id), aprovado_em timestamptz
);
-- tarefas de cada dia
create table public.tarefas (
  id bigint generated always as identity primary key,
  data date not null default public.hoje_br(),
  titulo text not null check (length(trim(titulo)) between 3 and 140),
  descricao text check (length(descricao) <= 1000),
  responsavel uuid not null references public.pessoas(id) on delete cascade,
  hora_limite time, urgente boolean not null default false,
  modelo bigint references public.tarefa_modelos(id) on delete set null,
  aprovacao text not null default 'pendente' check (aprovacao in ('pendente','aprovada','recusada')),
  status text not null default 'aberta' check (status in ('aberta','feita','nao_consegui','cancelada')),
  motivo text check (length(motivo) <= 500),
  feito_em timestamptz, adiada int not null default 0,
  criado_por uuid references public.pessoas(id), criado_em timestamptz not null default now(),
  aprovado_por uuid references public.pessoas(id), aprovado_em timestamptz,
  unique (modelo, data)
);
create index tarefas_resp_data on public.tarefas (responsavel, data);
create index tarefas_data on public.tarefas (data);
create index tarefa_modelos_resp on public.tarefa_modelos (responsavel);

-- o gestor alcança esta pessoa?
create or replace function public.tarefa_alcanca(p_gestor uuid, p_pessoa uuid, p_aprovar boolean default false)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from tarefa_gestores g join pessoas p on p.id = p_pessoa
                  where g.pessoa = p_gestor and (not p_aprovar or g.aprova) and (g.escopo = 'todas' or g.escopo = p.unidade))
$$;

alter table public.tarefa_modelos enable row level security;
alter table public.tarefas enable row level security;
-- ler: a própria tarefa (só depois de aprovada), quem alcança a pessoa, ou o administrador
create policy tf_sel on public.tarefas for select to authenticated using (
  (responsavel = (select public.minha_pessoa()) and aprovacao = 'aprovada')
  or public.tarefa_alcanca((select public.minha_pessoa()), responsavel) or (select public.eh_admin()));
create policy tm_sel on public.tarefa_modelos for select to authenticated using (
  public.tarefa_alcanca((select public.minha_pessoa()), responsavel) or (select public.eh_admin()));
revoke insert, update, delete on public.tarefas, public.tarefa_modelos, public.tarefa_gestores from authenticated, anon;

-- cria as tarefas fixas do dia (aprovadas) se ainda não existem
create or replace function public.gerar_tarefas(p_data date default public.hoje_br())
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if public.minha_pessoa() is null then return 0; end if;
  insert into tarefas (data, titulo, descricao, responsavel, hora_limite, urgente, modelo, aprovacao, criado_por, aprovado_por, aprovado_em)
  select p_data, m.titulo, m.descricao, m.responsavel, m.hora_limite, m.urgente, m.id, 'aprovada', m.criado_por, m.aprovado_por, now()
    from tarefa_modelos m join pessoas p on p.id = m.responsavel and p.ativo
   where m.ativo and m.aprovacao = 'aprovada' and extract(dow from p_data)::int = any (m.dias)
  on conflict (modelo, data) do nothing;
  get diagnostics n = row_count; return n;
end $$;

-- criar tarefa do dia ou fixa (fixa devolve o id negativo)
create or replace function public.criar_tarefa(p_titulo text, p_responsavel uuid, p_data date default null, p_hora time default null,
  p_urgente boolean default false, p_descricao text default null, p_dias int[] default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare eu uuid := public.minha_pessoa(); ok_aprova boolean; ap text; novo bigint; quem text;
begin
  if eu is null or not public.tarefa_alcanca(eu, p_responsavel) then raise exception 'SEM_PERMISSAO'; end if;
  ok_aprova := public.tarefa_alcanca(eu, p_responsavel, true); ap := case when ok_aprova then 'aprovada' else 'pendente' end;
  select nome into quem from pessoas where id = p_responsavel;
  if p_dias is not null and array_length(p_dias, 1) >= 1 then
    insert into tarefa_modelos (titulo, descricao, responsavel, dias, hora_limite, urgente, aprovacao, criado_por, aprovado_por, aprovado_em)
    values (trim(p_titulo), nullif(trim(p_descricao), ''), p_responsavel, p_dias, p_hora, p_urgente, ap, eu, case when ok_aprova then eu end, case when ok_aprova then now() end)
    returning id into novo;
    if ok_aprova then perform public.gerar_tarefas(public.hoje_br()); end if;
    insert into alteracoes (autor, area, descricao) values (auth.uid(), 'Tarefas', format('Tarefa fixa criada para %s: %s', quem, trim(p_titulo)));
    return -novo;
  end if;
  insert into tarefas (data, titulo, descricao, responsavel, hora_limite, urgente, aprovacao, criado_por, aprovado_por, aprovado_em)
  values (coalesce(p_data, public.hoje_br()), trim(p_titulo), nullif(trim(p_descricao), ''), p_responsavel, p_hora, p_urgente, ap, eu,
          case when ok_aprova then eu end, case when ok_aprova then now() end)
  returning id into novo;
  insert into alteracoes (autor, area, descricao) values (auth.uid(), 'Tarefas', format('Tarefa criada para %s (%s): %s', quem, to_char(coalesce(p_data, public.hoje_br()), 'DD/MM'), trim(p_titulo)));
  return novo;
end $$;

-- aprovar / recusar (tarefa do dia: p_id > 0; tarefa fixa: p_id < 0)
create or replace function public.aprovar_tarefa(p_id bigint, p_ok boolean)
returns void language plpgsql security definer set search_path = public as $$
declare eu uuid := public.minha_pessoa(); r uuid;
begin
  if p_id > 0 then select responsavel into r from tarefas where id = p_id; else select responsavel into r from tarefa_modelos where id = -p_id; end if;
  if r is null or not public.tarefa_alcanca(eu, r, true) then raise exception 'SEM_PERMISSAO'; end if;
  if p_id > 0 then
    update tarefas set aprovacao = case when p_ok then 'aprovada' else 'recusada' end, aprovado_por = eu, aprovado_em = now() where id = p_id;
  else
    update tarefa_modelos set aprovacao = case when p_ok then 'aprovada' else 'recusada' end, aprovado_por = eu, aprovado_em = now() where id = -p_id;
    if p_ok then perform public.gerar_tarefas(public.hoje_br()); end if;
  end if;
end $$;

-- quem recebeu marca: feita / não consegui (com motivo) / reabrir
create or replace function public.marcar_tarefa(p_id bigint, p_status text, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare t tarefas;
begin
  select * into t from tarefas where id = p_id;
  if t.id is null or t.responsavel is distinct from public.minha_pessoa() or t.aprovacao <> 'aprovada' or t.status = 'cancelada' then raise exception 'SEM_PERMISSAO'; end if;
  if p_status not in ('aberta','feita','nao_consegui') then raise exception 'STATUS'; end if;
  if p_status = 'nao_consegui' and coalesce(trim(p_motivo), '') = '' then raise exception 'MOTIVO'; end if;
  update tarefas set status = p_status, motivo = case when p_status = 'nao_consegui' then trim(p_motivo) end,
         feito_em = case when p_status = 'aberta' then null else now() end where id = p_id;
end $$;

-- gestor: passar para outro dia, trocar responsável, cancelar, reabrir
create or replace function public.ajustar_tarefa(p_id bigint, p_acao text, p_data date default null, p_responsavel uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare eu uuid := public.minha_pessoa(); t tarefas;
begin
  select * into t from tarefas where id = p_id;
  if t.id is null or not public.tarefa_alcanca(eu, t.responsavel) then raise exception 'SEM_PERMISSAO'; end if;
  if p_acao = 'adiar' then
    update tarefas set data = coalesce(p_data, public.hoje_br() + 1), status = 'aberta', motivo = null, feito_em = null, adiada = adiada + 1, modelo = null where id = p_id;
  elsif p_acao = 'trocar' then
    if p_responsavel is null or not public.tarefa_alcanca(eu, p_responsavel) then raise exception 'SEM_PERMISSAO'; end if;
    update tarefas set responsavel = p_responsavel,
           aprovacao = case when public.tarefa_alcanca(eu, p_responsavel, true) then aprovacao else 'pendente' end where id = p_id;
  elsif p_acao = 'cancelar' then
    update tarefas set status = 'cancelada' where id = p_id;
  elsif p_acao = 'reabrir' then
    update tarefas set status = 'aberta', motivo = null, feito_em = null where id = p_id;
  else raise exception 'ACAO'; end if;
end $$;

-- gestor: desligar/ligar tarefa fixa
create or replace function public.ativar_modelo(p_id bigint, p_ativo boolean)
returns void language plpgsql security definer set search_path = public as $$
declare r uuid;
begin
  select responsavel into r from tarefa_modelos where id = p_id;
  if r is null or not public.tarefa_alcanca(public.minha_pessoa(), r) then raise exception 'SEM_PERMISSAO'; end if;
  update tarefa_modelos set ativo = p_ativo where id = p_id;
end $$;

-- pessoas que eu posso escolher como responsável (alcanca) + nomes de quem cria/aprova
create or replace function public.tarefa_pessoas()
returns table (id uuid, nome text, unidade text, alcanca boolean, aprova boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.unidade,
         public.tarefa_alcanca(public.minha_pessoa(), p.id) and p.ativo,
         public.tarefa_alcanca(public.minha_pessoa(), p.id, true) and p.ativo
    from pessoas p
   where public.minha_pessoa() is not null
     and (p.ativo and (public.tarefa_alcanca(public.minha_pessoa(), p.id) or public.eh_admin())
          or p.id in (select pessoa from tarefa_gestores) or p.id = public.minha_pessoa())
   order by p.nome
$$;

revoke all on function public.tarefa_alcanca(uuid, uuid, boolean), public.gerar_tarefas(date), public.criar_tarefa(text, uuid, date, time, boolean, text, int[]),
  public.aprovar_tarefa(bigint, boolean), public.marcar_tarefa(bigint, text, text), public.ajustar_tarefa(bigint, text, date, uuid), public.ativar_modelo(bigint, boolean), public.tarefa_pessoas() from public, anon;
grant execute on function public.tarefa_alcanca(uuid, uuid, boolean), public.gerar_tarefas(date), public.criar_tarefa(text, uuid, date, time, boolean, text, int[]),
  public.aprovar_tarefa(bigint, boolean), public.marcar_tarefa(bigint, text, text), public.ajustar_tarefa(bigint, text, date, uuid), public.ativar_modelo(bigint, boolean), public.tarefa_pessoas() to authenticated;
grant select on public.tarefas, public.tarefa_modelos, public.tarefa_gestores to authenticated;
