-- E-mail para quem recebe uma tarefa (função "tarefa-email").
-- Sai quando a tarefa passa a aparecer para a pessoa: criada já aprovada, aprovada pelo
-- Ismael/Matheus, ou passada para outra pessoa. Tarefa que a pessoa cria para si mesma não gera
-- e-mail. Tarefa fixa manda um e-mail só quando é aprovada (não um por dia).
alter table public.envios add column if not exists ref text;
create index if not exists envios_ref on public.envios (ref) where ref is not null;

create or replace function public.tarefa_email_trg()
returns trigger language plpgsql security definer set search_path = public as $$
declare fixa boolean := TG_TABLE_NAME = 'tarefa_modelos'; troca boolean := false; por uuid := public.minha_pessoa();
begin
  if new.aprovacao <> 'aprovada' or new.excluida then return new; end if;
  if not fixa then -- tarefa do dia que veio de uma tarefa fixa já foi avisada quando a fixa foi aprovada
    if new.modelo is not null or new.status <> 'aberta' then return new; end if;
  end if;
  if TG_OP = 'UPDATE' then
    troca := old.responsavel is distinct from new.responsavel;
    if old.aprovacao = 'aprovada' and not troca then return new; end if; -- nada mudou para quem recebe
  end if;
  -- tarefa que a pessoa criou (ou pegou) para si mesma não gera e-mail
  if (not troca and new.criado_por = new.responsavel) or (troca and por = new.responsavel) then return new; end if;
  perform net.http_post(
    url     := 'https://pdouhnvzsndpvnyzgumn.supabase.co/functions/v1/tarefa-email',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'aniversario_cron')),
    body    := jsonb_build_object('tipo', case when fixa then 'modelo' else 'tarefa' end, 'id', new.id, 'troca', troca,
                                  'por', case when troca then por else new.criado_por end));
  return new;
exception when others then return new; -- e-mail nunca impede de salvar a tarefa
end $$;
revoke execute on function public.tarefa_email_trg() from public, anon, authenticated;

drop trigger if exists tarefas_email on public.tarefas;
create trigger tarefas_email after insert or update of aprovacao, responsavel on public.tarefas
  for each row execute function public.tarefa_email_trg();
drop trigger if exists tarefa_modelos_email on public.tarefa_modelos;
create trigger tarefa_modelos_email after insert or update of aprovacao, responsavel on public.tarefa_modelos
  for each row execute function public.tarefa_email_trg();
