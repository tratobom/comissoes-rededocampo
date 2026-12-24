-- Folgas: deixam de ser "tarefa" (que ficava "A fazer" para sempre e virava atrasada no dia seguinte).
-- Quem monta as tarefas (gestor da loja: Ismael, Matheus, Camila) marca a folga da pessoa no dia.
-- A pessoa vê a própria folga; o gestor vê a da equipe dele; administração e leitura veem todas.

create table if not exists public.tarefa_folgas (
  id bigserial primary key,
  pessoa uuid not null references public.pessoas(id) on delete cascade,
  data date not null,
  obs text,
  criado_por uuid references public.pessoas(id),
  criado_em timestamptz not null default now(),
  unique (pessoa, data)
);
alter table public.tarefa_folgas enable row level security;
drop policy if exists tfolga_sel on public.tarefa_folgas;
create policy tfolga_sel on public.tarefa_folgas for select to authenticated using (
  pessoa = (select public.minha_pessoa()) or public.tarefa_alcanca((select public.minha_pessoa()), pessoa)
  or (select public.eh_admin()) or (select public.eh_leitor()));
revoke insert, update, delete on public.tarefa_folgas from anon, authenticated;

-- marca folga para uma ou várias pessoas no mesmo dia
create or replace function public.marcar_folga(p_pessoas uuid[], p_data date, p_obs text default null)
returns int language plpgsql security definer set search_path = public as $$
declare eu uuid := public.minha_pessoa(); p uuid; n int := 0; k int;
begin
  if eu is null or p_pessoas is null or array_length(p_pessoas, 1) is null or p_data is null then raise exception 'PEDIDO'; end if;
  foreach p in array p_pessoas loop
    if not public.tarefa_alcanca(eu, p) then raise exception 'SEM_PERMISSAO'; end if;
    insert into tarefa_folgas (pessoa, data, obs, criado_por) values (p, p_data, nullif(left(trim(coalesce(p_obs, '')), 200), ''), eu)
      on conflict (pessoa, data) do nothing;
    get diagnostics k = row_count; n := n + k;
  end loop;
  insert into alteracoes (autor, area, descricao)
    values (auth.uid(), 'Tarefas', format('Folga marcada em %s: %s', to_char(p_data, 'DD/MM'),
            (select string_agg(nome, ', ' order by nome) from pessoas where id = any (p_pessoas))));
  return n;
end $$;

create or replace function public.tirar_folga(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare eu uuid := public.minha_pessoa(); f tarefa_folgas;
begin
  select * into f from tarefa_folgas where id = p_id;
  if f.id is null or eu is null or not public.tarefa_alcanca(eu, f.pessoa) then raise exception 'SEM_PERMISSAO'; end if;
  delete from tarefa_folgas where id = p_id;
  insert into alteracoes (autor, area, descricao)
    values (auth.uid(), 'Tarefas', format('Folga desmarcada em %s: %s', to_char(f.data, 'DD/MM'), (select nome from pessoas where id = f.pessoa)));
end $$;
revoke execute on function public.marcar_folga(uuid[], date, text) from public, anon;
revoke execute on function public.tirar_folga(bigint) from public, anon;
grant execute on function public.marcar_folga(uuid[], date, text) to authenticated;
grant execute on function public.tirar_folga(bigint) to authenticated;

-- as "FOLGA" já lançadas como tarefa viram folga de verdade (a tarefa fica excluída, com histórico)
insert into tarefa_folgas (pessoa, data, criado_por, criado_em)
select responsavel, data, criado_por, criado_em from tarefas
 where titulo ~* '^\s*folga\s*$' and not excluida and status = 'aberta'
on conflict (pessoa, data) do nothing;
update tarefas set excluida = true where titulo ~* '^\s*folga\s*$' and not excluida and status = 'aberta';
