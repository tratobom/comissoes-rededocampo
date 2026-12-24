-- =====================================================================
-- Migração 2026-12-24 · 43 — Chat interno
-- Não apaga nenhum dado. Pode rodar mais de uma vez sem problema.
--
-- Conversas particulares (duas pessoas) e grupos criados à mão.
-- Quem participa vê a conversa; o administrador (is_admin) vê todas.
-- Mensagem editada mostra "(editada)"; apagada mostra "mensagem apagada".
-- O texto antigo fica em chat_msg_hist, que só o administrador lê.
-- Anexos no Storage (bucket privado "chat", pasta = id da conversa, até 20 MB).
-- Toda gravação passa por funções (security definer) que conferem quem pode.
-- =====================================================================

create table if not exists public.chat_conversas (
  id         bigserial primary key,
  tipo       text not null check (tipo in ('dm', 'grupo')),
  nome       text,                                   -- só grupo
  dm_chave   text unique,                            -- só dm: "menor-uuid|maior-uuid"
  criado_por uuid references public.pessoas(id),
  criado_em  timestamptz not null default now(),
  ultima_em  timestamptz not null default now()
);
create table if not exists public.chat_membros (
  conversa  bigint not null references public.chat_conversas(id) on delete cascade,
  pessoa    uuid not null references public.pessoas(id),
  dono      boolean not null default false,          -- pode mudar o grupo
  entrou_em timestamptz not null default now(),
  lido_em   timestamptz not null default now(),
  primary key (conversa, pessoa)
);
create index if not exists chat_membros_pessoa_idx on public.chat_membros (pessoa);
create table if not exists public.chat_msgs (
  id         bigserial primary key,
  conversa   bigint not null references public.chat_conversas(id) on delete cascade,
  autor      uuid references public.pessoas(id),     -- null = aviso do sistema ("Fulano entrou")
  texto      text,
  anexos     jsonb,                                  -- [{path, nome, tipo, tam}]
  resposta_a bigint references public.chat_msgs(id),
  criado_em  timestamptz not null default now(),
  editado_em timestamptz,
  apagado_em timestamptz
);
create index if not exists chat_msgs_conv_idx on public.chat_msgs (conversa, id desc);
create table if not exists public.chat_reacoes (
  msg    bigint not null references public.chat_msgs(id) on delete cascade,
  pessoa uuid not null references public.pessoas(id),
  emoji  text not null check (length(emoji) <= 16),
  primary key (msg, pessoa, emoji)
);
create table if not exists public.chat_msg_hist (
  id    bigserial primary key,
  msg   bigint not null references public.chat_msgs(id) on delete cascade,
  acao  text not null,                               -- editada | apagada
  texto text,
  anexos jsonb,
  por   uuid,
  em    timestamptz not null default now()
);

-- quem participa da conversa (ou administrador)
create or replace function public.chat_ve(p_conv bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select public.eh_admin() or exists (select 1 from public.chat_membros where conversa = p_conv and pessoa = public.minha_pessoa())
$$;
create or replace function public.chat_membro(p_conv bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.chat_membros where conversa = p_conv and pessoa = public.minha_pessoa())
$$;

alter table public.chat_conversas enable row level security;
alter table public.chat_membros   enable row level security;
alter table public.chat_msgs      enable row level security;
alter table public.chat_reacoes   enable row level security;
alter table public.chat_msg_hist  enable row level security;
drop policy if exists cc_ler on public.chat_conversas; create policy cc_ler on public.chat_conversas for select to authenticated using (public.chat_ve(id));
drop policy if exists cm_ler on public.chat_membros;   create policy cm_ler on public.chat_membros   for select to authenticated using (public.chat_ve(conversa));
drop policy if exists cg_ler on public.chat_msgs;      create policy cg_ler on public.chat_msgs      for select to authenticated using (public.chat_ve(conversa));
drop policy if exists cr_ler on public.chat_reacoes;   create policy cr_ler on public.chat_reacoes   for select to authenticated using (exists (select 1 from public.chat_msgs m where m.id = msg and public.chat_ve(m.conversa)));
drop policy if exists ch_ler on public.chat_msg_hist;  create policy ch_ler on public.chat_msg_hist  for select to authenticated using (public.eh_admin());
revoke all on public.chat_conversas, public.chat_membros, public.chat_msgs, public.chat_reacoes, public.chat_msg_hist from anon;
grant select on public.chat_conversas, public.chat_membros, public.chat_msgs, public.chat_reacoes, public.chat_msg_hist to authenticated;

-- lista de pessoas com quem dá para conversar (todo mundo ativo com login)
create or replace function public.chat_pessoas()
returns table (id uuid, nome text, unidade text) language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.unidade from public.pessoas p
   where p.ativo and p.auth_id is not null and public.minha_pessoa() is not null
   order by p.nome
$$;

-- abre (ou cria) a conversa particular com alguém
create or replace function public.chat_abrir_dm(p_pessoa uuid) returns bigint
language plpgsql security definer set search_path = public as $$
declare eu uuid := public.minha_pessoa(); k text; c bigint;
begin
  if eu is null then raise exception 'SEM_LOGIN'; end if;
  if p_pessoa = eu then raise exception 'MESMA_PESSOA'; end if;
  if not exists (select 1 from public.pessoas where id = p_pessoa and ativo) then raise exception 'PESSOA_INVALIDA'; end if;
  k := least(eu::text, p_pessoa::text) || '|' || greatest(eu::text, p_pessoa::text);
  select id into c from public.chat_conversas where dm_chave = k;
  if c is null then
    insert into public.chat_conversas (tipo, dm_chave, criado_por) values ('dm', k, eu) returning id into c;
    insert into public.chat_membros (conversa, pessoa) values (c, eu), (c, p_pessoa);
  end if;
  return c;
end $$;

-- cria grupo: quem cria é dono
create or replace function public.chat_criar_grupo(p_nome text, p_pessoas uuid[]) returns bigint
language plpgsql security definer set search_path = public as $$
declare eu uuid := public.minha_pessoa(); c bigint; meu text;
begin
  if eu is null then raise exception 'SEM_LOGIN'; end if;
  if coalesce(trim(p_nome), '') = '' then raise exception 'NOME_VAZIO'; end if;
  insert into public.chat_conversas (tipo, nome, criado_por) values ('grupo', left(trim(p_nome), 80), eu) returning id into c;
  insert into public.chat_membros (conversa, pessoa, dono) values (c, eu, true);
  insert into public.chat_membros (conversa, pessoa)
    select c, p.id from public.pessoas p where p.id = any(coalesce(p_pessoas, '{}')) and p.ativo and p.id <> eu on conflict do nothing;
  select nome into meu from public.pessoas where id = eu;
  insert into public.chat_msgs (conversa, autor, texto) values (c, null, format('%s criou o grupo "%s"', meu, left(trim(p_nome), 80)));
  return c;
end $$;

-- muda o grupo (nome, entra, sai): dono ou administrador; qualquer um pode sair sozinho
create or replace function public.chat_grupo(p_conv bigint, p_nome text, p_add uuid[], p_tirar uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare eu uuid := public.minha_pessoa(); meu text; pode boolean; x record;
begin
  if not exists (select 1 from public.chat_conversas where id = p_conv and tipo = 'grupo') then raise exception 'GRUPO_INVALIDO'; end if;
  pode := public.eh_admin() or exists (select 1 from public.chat_membros where conversa = p_conv and pessoa = eu and dono);
  select nome into meu from public.pessoas where id = eu;
  if not pode and not (p_nome is null and coalesce(array_length(p_add, 1), 0) = 0 and p_tirar = array[eu]) then raise exception 'SEM_PERMISSAO'; end if;
  if coalesce(trim(p_nome), '') <> '' then
    update public.chat_conversas set nome = left(trim(p_nome), 80) where id = p_conv and nome is distinct from left(trim(p_nome), 80);
    if found then insert into public.chat_msgs (conversa, autor, texto) values (p_conv, null, format('%s mudou o nome do grupo para "%s"', meu, left(trim(p_nome), 80))); end if;
  end if;
  for x in select p.id, p.nome from public.pessoas p where p.id = any(coalesce(p_add, '{}')) and p.ativo
             and not exists (select 1 from public.chat_membros m where m.conversa = p_conv and m.pessoa = p.id) loop
    insert into public.chat_membros (conversa, pessoa) values (p_conv, x.id);
    insert into public.chat_msgs (conversa, autor, texto) values (p_conv, null, format('%s adicionou %s', meu, x.nome));
  end loop;
  for x in select p.id, p.nome from public.pessoas p join public.chat_membros m on m.pessoa = p.id and m.conversa = p_conv where p.id = any(coalesce(p_tirar, '{}')) loop
    delete from public.chat_membros where conversa = p_conv and pessoa = x.id;
    insert into public.chat_msgs (conversa, autor, texto) values (p_conv, null, case when x.id = eu then format('%s saiu do grupo', x.nome) else format('%s removeu %s', meu, x.nome) end);
  end loop;
  update public.chat_conversas set ultima_em = now() where id = p_conv;
end $$;

-- envia mensagem: só quem participa
create or replace function public.chat_enviar(p_conv bigint, p_texto text, p_anexos jsonb, p_resposta bigint) returns bigint
language plpgsql security definer set search_path = public as $$
declare eu uuid := public.minha_pessoa(); m bigint;
begin
  if not public.chat_membro(p_conv) then raise exception 'SEM_PERMISSAO'; end if;
  if coalesce(trim(p_texto), '') = '' and coalesce(jsonb_array_length(case when jsonb_typeof(p_anexos) = 'array' then p_anexos end), 0) = 0 then raise exception 'MSG_VAZIA'; end if;
  if p_resposta is not null and not exists (select 1 from public.chat_msgs where id = p_resposta and conversa = p_conv) then p_resposta := null; end if;
  insert into public.chat_msgs (conversa, autor, texto, anexos, resposta_a)
    values (p_conv, eu, nullif(left(p_texto, 5000), ''), case when jsonb_typeof(p_anexos) = 'array' and jsonb_array_length(p_anexos) > 0 then p_anexos end, p_resposta)
    returning id into m;
  update public.chat_conversas set ultima_em = now() where id = p_conv;
  update public.chat_membros set lido_em = now() where conversa = p_conv and pessoa = eu;
  return m;
end $$;

-- edita: só o autor, mensagem não apagada
create or replace function public.chat_editar(p_msg bigint, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
declare v public.chat_msgs;
begin
  select * into v from public.chat_msgs where id = p_msg;
  if v.id is null or v.autor is distinct from public.minha_pessoa() or v.apagado_em is not null then raise exception 'SEM_PERMISSAO'; end if;
  if coalesce(trim(p_texto), '') = '' and v.anexos is null then raise exception 'MSG_VAZIA'; end if;
  if v.texto is not distinct from nullif(left(p_texto, 5000), '') then return; end if;
  insert into public.chat_msg_hist (msg, acao, texto, por) values (p_msg, 'editada', v.texto, v.autor);
  update public.chat_msgs set texto = nullif(left(p_texto, 5000), ''), editado_em = now() where id = p_msg;
end $$;

-- apaga: autor ou administrador; o conteúdo vai para o histórico (só o administrador lê)
create or replace function public.chat_apagar(p_msg bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v public.chat_msgs;
begin
  select * into v from public.chat_msgs where id = p_msg;
  if v.id is null or v.apagado_em is not null or not (v.autor = public.minha_pessoa() or public.eh_admin()) or v.autor is null then raise exception 'SEM_PERMISSAO'; end if;
  insert into public.chat_msg_hist (msg, acao, texto, anexos, por) values (p_msg, 'apagada', v.texto, v.anexos, public.minha_pessoa());
  update public.chat_msgs set texto = null, anexos = null, apagado_em = now() where id = p_msg;
  delete from public.chat_reacoes where msg = p_msg;
end $$;

-- reação com emoji (liga/desliga)
create or replace function public.chat_reagir(p_msg bigint, p_emoji text) returns void
language plpgsql security definer set search_path = public as $$
declare eu uuid := public.minha_pessoa(); c bigint;
begin
  select conversa into c from public.chat_msgs where id = p_msg and apagado_em is null;
  if c is null or not public.chat_membro(c) then raise exception 'SEM_PERMISSAO'; end if;
  if exists (select 1 from public.chat_reacoes where msg = p_msg and pessoa = eu and emoji = p_emoji) then
    delete from public.chat_reacoes where msg = p_msg and pessoa = eu and emoji = p_emoji;
  else
    insert into public.chat_reacoes (msg, pessoa, emoji) values (p_msg, eu, left(p_emoji, 16));
  end if;
end $$;

-- marca como lida
create or replace function public.chat_lido(p_conv bigint) returns void
language sql security definer set search_path = public as $$
  update public.chat_membros set lido_em = now() where conversa = p_conv and pessoa = public.minha_pessoa()
$$;

-- minhas conversas, com a última mensagem e quantas não li (administrador: também as dos outros, com p_todas)
create or replace function public.chat_lista(p_todas boolean default false)
returns table (id bigint, tipo text, nome text, membros jsonb, ultima_em timestamptz, ultima_txt text, ultima_autor text, nao_lidas int, sou_membro boolean, sou_dono boolean)
language sql stable security definer set search_path = public as $$
  with eu as (select public.minha_pessoa() as id)
  select c.id, c.tipo, c.nome,
         (select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'dono', m2.dono) order by p.nome) from public.chat_membros m2 join public.pessoas p on p.id = m2.pessoa where m2.conversa = c.id),
         c.ultima_em,
         (select case when u.apagado_em is not null then '🚫 mensagem apagada' when u.texto is not null then left(u.texto, 120) when u.anexos is not null then '📎 ' || coalesce(u.anexos->0->>'nome', 'anexo') else '' end
            from public.chat_msgs u where u.conversa = c.id order by u.id desc limit 1),
         (select pa.nome from public.chat_msgs u left join public.pessoas pa on pa.id = u.autor where u.conversa = c.id order by u.id desc limit 1),
         coalesce((select count(*)::int from public.chat_msgs u where u.conversa = c.id and m.pessoa is not null and u.criado_em > m.lido_em and u.autor is distinct from (select id from eu)), 0),
         m.pessoa is not null, coalesce(m.dono, false)
    from public.chat_conversas c
    left join public.chat_membros m on m.conversa = c.id and m.pessoa = (select id from eu)
   where m.pessoa is not null or (p_todas and public.eh_admin())
   order by c.ultima_em desc
$$;

-- total de não lidas (para o número no menu)
create or replace function public.chat_nao_lidas() returns int
language sql stable security definer set search_path = public as $$
  select coalesce(count(*)::int, 0) from public.chat_msgs u join public.chat_membros m on m.conversa = u.conversa and m.pessoa = public.minha_pessoa()
   where u.criado_em > m.lido_em and u.autor is distinct from m.pessoa
$$;

do $$ declare f text; begin
  foreach f in array array['chat_pessoas()', 'chat_abrir_dm(uuid)', 'chat_criar_grupo(text, uuid[])', 'chat_grupo(bigint, text, uuid[], uuid[])', 'chat_enviar(bigint, text, jsonb, bigint)',
                           'chat_editar(bigint, text)', 'chat_apagar(bigint)', 'chat_reagir(bigint, text)', 'chat_lido(bigint)', 'chat_lista(boolean)', 'chat_nao_lidas()', 'chat_ve(bigint)', 'chat_membro(bigint)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- tempo real (mensagens novas aparecem na hora)
do $$ begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_msgs') then alter publication supabase_realtime add table public.chat_msgs; end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_reacoes') then alter publication supabase_realtime add table public.chat_reacoes; end if;
end $$;

-- anexos: bucket privado; pasta = id da conversa
insert into storage.buckets (id, name, public, file_size_limit)
  values ('chat', 'chat', false, 20971520) on conflict (id) do update set public = false, file_size_limit = 20971520;
drop policy if exists chat_anexo_ler on storage.objects;
create policy chat_anexo_ler on storage.objects for select to authenticated
  using (bucket_id = 'chat' and public.chat_ve(nullif(split_part(name, '/', 1), '')::bigint));
drop policy if exists chat_anexo_enviar on storage.objects;
create policy chat_anexo_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and public.chat_membro(nullif(split_part(name, '/', 1), '')::bigint));
