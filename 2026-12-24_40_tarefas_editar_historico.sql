-- Tarefas: editar e excluir sem perder o histórico. Já aplicado no Supabase
-- (migrations tarefas_editar_excluir_historico e tarefas_hist_ajuste).
-- Excluir = esconder (excluida = true); nada é apagado. Toda mudança (criar, editar, aprovar, feita,
-- não consegui, passar de dia, trocar pessoa, excluir) fica em tarefa_historico, por gatilho.
-- Também: marcar_tarefa, ajustar_tarefa e gerar_tarefas ignoram tarefas excluídas.
alter table public.tarefas add column excluida boolean not null default false;
alter table public.tarefa_modelos add column excluida boolean not null default false;

create table public.tarefa_historico (
  id bigint generated always as identity primary key,
  tarefa bigint references public.tarefas(id) on delete cascade,
  modelo bigint references public.tarefa_modelos(id) on delete cascade,
  responsavel uuid references public.pessoas(id) on delete cascade,
  em timestamptz not null default now(),
  autor uuid references public.pessoas(id),
  acao text not null,
  detalhe text
);
create index tarefa_historico_t on public.tarefa_historico (tarefa);
create index tarefa_historico_m on public.tarefa_historico (modelo);
alter table public.tarefa_historico enable row level security;
create policy th_sel on public.tarefa_historico for select to authenticated using (
  public.tarefa_alcanca((select public.minha_pessoa()), responsavel) or (select public.eh_admin()) or responsavel = (select public.minha_pessoa()));
revoke insert, update, delete on public.tarefa_historico from authenticated, anon;
grant select on public.tarefa_historico to authenticated;

-- a pessoa não vê tarefa excluída
drop policy tf_sel on public.tarefas;
create policy tf_sel on public.tarefas for select to authenticated using (
  (responsavel = (select public.minha_pessoa()) and aprovacao = 'aprovada' and not excluida)
  or public.tarefa_alcanca((select public.minha_pessoa()), responsavel) or (select public.eh_admin()));

create or replace function public.tarefa_hist_trg()
returns trigger language plpgsql security definer set search_path = public as $$
declare d text[] := '{}'; a text; nm text; fmt_h text := 'HH24:MI'; eh_t boolean := tg_table_name = 'tarefas'; j jsonb := to_jsonb(new); o jsonb;
begin
  if tg_op = 'INSERT' then
    a := case when eh_t and j->>'modelo' is not null then 'Gerada (tarefa fixa)' else 'Criada' end;
    d := array[format('"%s"', new.titulo), 'para ' || coalesce((select nome from pessoas where id = new.responsavel), '?')];
    if eh_t then d := d || to_char((j->>'data')::date, 'DD/MM/YYYY'); end if;
    if new.hora_limite is not null then d := d || ('até ' || to_char(new.hora_limite, fmt_h)); end if;
    if new.aprovacao = 'pendente' then d := d || 'esperando aprovação'::text; end if;
  else
    o := to_jsonb(old);
    if new.excluida and not old.excluida then a := 'Excluída';
    elsif old.aprovacao is distinct from new.aprovacao then a := case new.aprovacao when 'aprovada' then 'Aprovada' when 'recusada' then 'Não aprovada' else 'Voltou para aprovação' end;
    end if;
    if old.titulo is distinct from new.titulo then d := d || format('texto: "%s" → "%s"', old.titulo, new.titulo); end if;
    if old.descricao is distinct from new.descricao then d := d || 'detalhes alterados'::text; end if;
    if old.responsavel is distinct from new.responsavel then
      d := d || format('pessoa: %s → %s', (select nome from pessoas where id = old.responsavel), (select nome from pessoas where id = new.responsavel)); end if;
    if old.hora_limite is distinct from new.hora_limite then d := d || format('horário: %s → %s', coalesce(to_char(old.hora_limite, fmt_h), 'sem'), coalesce(to_char(new.hora_limite, fmt_h), 'sem')); end if;
    if old.urgente is distinct from new.urgente then d := d || case when new.urgente then 'virou urgente' else 'deixou de ser urgente' end; end if;
    if eh_t then
      if o->>'data' is distinct from j->>'data' then d := d || format('dia: %s → %s', to_char((o->>'data')::date, 'DD/MM'), to_char((j->>'data')::date, 'DD/MM')); end if;
      if o->>'status' is distinct from j->>'status' then
        nm := case j->>'status' when 'feita' then 'Feita' when 'nao_consegui' then 'Não conseguiu' when 'cancelada' then 'Cancelada' else 'Reaberta' end;
        if a is null then a := nm; else d := d || nm; end if;
        if j->>'status' = 'nao_consegui' and j->>'motivo' is not null then d := d || ('motivo: ' || (j->>'motivo')); end if;
      end if;
    else
      if o->'dias' is distinct from j->'dias' then d := d || 'dias da semana alterados'::text; end if;
      if o->>'ativo' is distinct from j->>'ativo' and a is null then a := case when (j->>'ativo')::boolean then 'Ligada' else 'Desligada' end; end if;
    end if;
    if a is null and cardinality(d) = 0 then return new; end if;
    a := coalesce(a, 'Editada');
  end if;
  insert into tarefa_historico (tarefa, modelo, responsavel, autor, acao, detalhe)
  values (case when eh_t then new.id end, case when eh_t then null else new.id end, new.responsavel, public.minha_pessoa(), a, nullif(array_to_string(d, ' · '), ''));
  return new;
end $$;
create trigger tarefas_hist after insert or update on public.tarefas for each row execute function public.tarefa_hist_trg();
create trigger tarefa_modelos_hist after insert or update on public.tarefa_modelos for each row execute function public.tarefa_hist_trg();

-- editar (tarefa do dia: p_id > 0; fixa: p_id < 0). Quem não aprova (Camila) manda de volta para aprovação.
create or replace function public.editar_tarefa(p_id bigint, p_titulo text, p_descricao text, p_hora time, p_urgente boolean, p_data date default null, p_dias int[] default null)
returns void language plpgsql security definer set search_path = public as $$
declare eu uuid := public.minha_pessoa(); r uuid; ok_ap boolean; t text;
begin
  if p_id > 0 then select responsavel, titulo into r, t from tarefas where id = p_id and not excluida;
  else select responsavel, titulo into r, t from tarefa_modelos where id = -p_id and not excluida; end if;
  if r is null or not public.tarefa_alcanca(eu, r) then raise exception 'SEM_PERMISSAO'; end if;
  ok_ap := public.tarefa_alcanca(eu, r, true);
  if p_id > 0 then
    update tarefas set titulo = trim(p_titulo), descricao = nullif(trim(p_descricao), ''), hora_limite = p_hora, urgente = coalesce(p_urgente, false),
           data = coalesce(p_data, data), aprovacao = case when ok_ap then aprovacao else 'pendente' end where id = p_id;
  else
    if p_dias is null or array_length(p_dias, 1) is null then raise exception 'DIAS'; end if;
    update tarefa_modelos set titulo = trim(p_titulo), descricao = nullif(trim(p_descricao), ''), hora_limite = p_hora, urgente = coalesce(p_urgente, false),
           dias = p_dias, aprovacao = case when ok_ap then aprovacao else 'pendente' end where id = -p_id;
    update tarefas set titulo = trim(p_titulo), descricao = nullif(trim(p_descricao), ''), hora_limite = p_hora, urgente = coalesce(p_urgente, false)
     where modelo = -p_id and data >= public.hoje_br() and status = 'aberta' and not excluida;
  end if;
  insert into alteracoes (autor, area, descricao) values (auth.uid(), 'Tarefas', format('Tarefa editada: %s', trim(p_titulo)));
end $$;

-- excluir (esconde; o histórico fica). Fixa: esconde também as próximas ainda abertas.
create or replace function public.excluir_tarefa(p_id bigint, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare eu uuid := public.minha_pessoa(); r uuid; t text;
begin
  if p_id > 0 then select responsavel, titulo into r, t from tarefas where id = p_id and not excluida;
  else select responsavel, titulo into r, t from tarefa_modelos where id = -p_id and not excluida; end if;
  if r is null or not public.tarefa_alcanca(eu, r) then raise exception 'SEM_PERMISSAO'; end if;
  if p_id > 0 then update tarefas set excluida = true where id = p_id;
  else
    update tarefa_modelos set excluida = true, ativo = false where id = -p_id;
    update tarefas set excluida = true where modelo = -p_id and data >= public.hoje_br() and status = 'aberta';
  end if;
  if coalesce(trim(p_motivo), '') <> '' then
    update tarefa_historico set detalhe = concat_ws(' · ', detalhe, 'motivo: ' || trim(p_motivo))
     where id = (select max(id) from tarefa_historico where (tarefa = p_id or modelo = -p_id) and acao = 'Excluída');
  end if;
  insert into alteracoes (autor, area, descricao) values (auth.uid(), 'Tarefas', format('Tarefa excluída: %s%s', t, coalesce(' (motivo: ' || nullif(trim(p_motivo), '') || ')', '')));
end $$;

revoke all on function public.editar_tarefa(bigint, text, text, time, boolean, date, int[]), public.excluir_tarefa(bigint, text), public.tarefa_hist_trg() from public, anon;
grant execute on function public.editar_tarefa(bigint, text, text, time, boolean, date, int[]), public.excluir_tarefa(bigint, text) to authenticated;
-- (gerar_tarefas ganhou "and not m.excluida"; marcar_tarefa e ajustar_tarefa recusam tarefa excluída.)
