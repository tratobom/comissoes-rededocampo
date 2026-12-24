-- Tarefas fixas: a semana já fica criada de antemão (hoje + 7 dias).
-- Antes, cada dia de uma tarefa fixa só era criado quando alguém abria aquele dia na tela de Tarefas.
-- Por isso o Ismael não via a tarefa da Dara no dia 30.
-- Agora: ao criar, aprovar ou editar uma tarefa fixa, e todo dia de madrugada (agendamento), o banco cria
-- os próximos 7 dias. Editar os dias da semana tira os dias futuros que saíram; excluir já tirava.

create or replace function public.gerar_tarefas_interno(p_data date)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into tarefas (data, titulo, descricao, responsavel, hora_limite, urgente, modelo, aprovacao, criado_por, aprovado_por, aprovado_em)
  select p_data, m.titulo, m.descricao, m.responsavel, m.hora_limite, m.urgente, m.id, 'aprovada', m.criado_por, m.aprovado_por, now()
    from tarefa_modelos m join pessoas p on p.id = m.responsavel and p.ativo
   where m.ativo and not m.excluida and m.aprovacao = 'aprovada' and extract(dow from p_data)::int = any (m.dias)
  on conflict (modelo, data) do nothing;
  get diagnostics n = row_count; return n;
end $$;

create or replace function public.gerar_tarefas_semana()
returns int language plpgsql security definer set search_path = public as $$
declare n int := 0; i int;
begin
  for i in 0..7 loop n := n + public.gerar_tarefas_interno(public.hoje_br() + i); end loop;
  return n;
end $$;
revoke execute on function public.gerar_tarefas_interno(date) from public, anon, authenticated;
revoke execute on function public.gerar_tarefas_semana() from public, anon, authenticated;

-- a tela continua podendo pedir um dia específico (por exemplo, daqui a 10 dias)
create or replace function public.gerar_tarefas(p_data date default public.hoje_br())
returns int language plpgsql security definer set search_path = public as $$
begin
  if public.minha_pessoa() is null then return 0; end if;
  return public.gerar_tarefas_interno(p_data);
end $$;

-- criar / aprovar / editar: gera a semana toda (antes era só o dia de hoje)
do $$
declare f text;
begin
  foreach f in array array['public.criar_tarefa(text,uuid,date,time without time zone,boolean,text,integer[])', 'public.aprovar_tarefa(bigint,boolean)'] loop
    execute replace(pg_get_functiondef(f::regprocedure), 'perform public.gerar_tarefas(public.hoje_br());', 'perform public.gerar_tarefas_semana();');
  end loop;
  f := pg_get_functiondef('public.editar_tarefa(bigint,text,text,time without time zone,boolean,date,integer[])'::regprocedure);
  if position('gerar_tarefas_semana' in f) = 0 then
    f := replace(f, E'where modelo = -p_id and data >= public.hoje_br() and status = ''aberta'' and not excluida;\n  end if;',
      E'where modelo = -p_id and data >= public.hoje_br() and status = ''aberta'' and not excluida;\n'
      || E'    -- dias futuros que saíram da tarefa fixa (ou que voltaram para aprovação) somem; os novos dias entram\n'
      || E'    -- (só as geradas de antemão e ainda intocadas: apagar de verdade deixa o dia voltar se a tarefa voltar a valer)\n'
      || E'    delete from tarefas where modelo = -p_id and data > public.hoje_br() and status = ''aberta'' and not excluida and adiada = 0\n'
      || E'       and (not ok_ap or not (extract(dow from data)::int = any (p_dias)));\n'
      || E'    perform public.gerar_tarefas_semana();\n  end if;');
    if position('gerar_tarefas_semana' in f) = 0 then raise exception 'editar_tarefa: trecho não encontrado'; end if;
    execute f;
  end if;
end $$;

-- todo dia às 3h (horário de Brasília) completa a semana seguinte
select cron.unschedule('tarefas-semana') where exists (select 1 from cron.job where jobname = 'tarefas-semana');
select cron.schedule('tarefas-semana', '0 6 * * *', 'select public.gerar_tarefas_semana()');

-- já cria a semana agora
select public.gerar_tarefas_semana();
