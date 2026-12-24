-- Ranking de uso: pontos pelo que a pessoa FAZ no sistema (entrar não vale ponto).
-- uso_diario guarda só quantidades por dia: qual tela abriu e quantas consultas de preço fez. Nunca o texto pesquisado.
create table if not exists public.uso_diario (
  pessoa uuid not null references public.pessoas(id) on delete cascade,
  dia date not null default public.hoje_br(),
  tipo text not null check (tipo in ('tela', 'preco')),
  chave text not null default '' check (chave ~ '^[a-z]{0,20}$'),
  n integer not null default 1,
  primary key (pessoa, dia, tipo, chave)
);
alter table public.uso_diario enable row level security;   -- sem políticas: só as funções abaixo leem e gravam
revoke all on public.uso_diario from anon, authenticated;

create or replace function public.registrar_uso(p_tipo text, p_chave text default '')
returns void language plpgsql security definer set search_path to 'public' as $$
declare eu uuid := public.minha_pessoa(); v_chave text := case when p_tipo = 'tela' then coalesce(p_chave, '') else '' end;
begin
  if eu is null or p_tipo is null or p_tipo not in ('tela', 'preco') then return; end if;
  if p_tipo = 'tela' and v_chave not in ('historico','receber','contas','estoque','precos','tarefas','sugestoes','projecao','painel','lancar','fechamento','metas','avisos','faturamento','liquidado','formas','semfin','chat','importar','tabela','geral','pagar','pessoas','backup','minhasvendas','meu') then return; end if;
  insert into uso_diario (pessoa, dia, tipo, chave) values (eu, public.hoje_br(), p_tipo, v_chave)
  on conflict (pessoa, dia, tipo, chave) do update set n = least(uso_diario.n + 1, 1000);
end $$;

create or replace function public.ranking_uso(p_desde date)
returns table(nome text, unidade text, eu boolean, pontos integer, tarefas integer, pendencias integer, sugestoes integer, aprovadas integer, avisos integer, precos integer, telas integer, mensagens integer)
language sql stable security definer set search_path to 'public' as $$
  with g as (
    select p.id, p.auth_id, p.nome, p.unidade from pessoas p
     where p.ativo and p.auth_id is not null and not coalesce(p.is_admin, false) and (select public.minha_pessoa()) is not null
  ), ev as (
    -- cada linha: pessoa, dia, tipo, quantidade no dia
    select t.responsavel pessoa, (t.feito_em at time zone 'America/Sao_Paulo')::date dia, 'tarefa' tipo, count(*) n
      from tarefas t where t.status = 'feita' and not coalesce(t.excluida, false) group by 1, 2
    union all
    select g.id, (a.em at time zone 'America/Sao_Paulo')::date, 'pendencia', count(distinct a.descricao)
      from alteracoes a join g on g.auth_id = a.autor
     where a.area not in ('Acesso', 'Avisos', 'E-mails', 'Pessoas') and a.descricao !~* 'desmarcad' group by 1, 2
    union all
    select s.autor, (s.criado_em at time zone 'America/Sao_Paulo')::date, 'sugestao', count(*) from sugestoes s group by 1, 2
    union all
    select s.autor, (coalesce(s.respondido_em, s.criado_em) at time zone 'America/Sao_Paulo')::date, 'aprovada', count(*)
      from sugestoes s where s.status in ('aprovada', 'feita') group by 1, 2
    union all
    select l.pessoa, (l.lido_em at time zone 'America/Sao_Paulo')::date, 'aviso', count(*) from avisos_lidos l group by 1, 2
    union all
    select m.autor, (m.criado_em at time zone 'America/Sao_Paulo')::date, 'mensagem', count(*) from chat_msgs m where m.apagado_em is null group by 1, 2
    union all
    select u.pessoa, u.dia, u.tipo, case when u.tipo = 'tela' then count(*) else sum(u.n) end from uso_diario u group by 1, 2, 3
  ), t as (
    select g.id, g.nome, g.unidade,
      coalesce(sum(e.n) filter (where e.tipo = 'tarefa'), 0)::int tarefas,
      coalesce(sum(e.n) filter (where e.tipo = 'pendencia'), 0)::int pendencias,
      coalesce(sum(least(e.n, 2)) filter (where e.tipo = 'sugestao'), 0)::int sugestoes,
      coalesce(sum(e.n) filter (where e.tipo = 'aprovada'), 0)::int aprovadas,
      coalesce(sum(e.n) filter (where e.tipo = 'aviso'), 0)::int avisos,
      coalesce(sum(least(e.n, 15)) filter (where e.tipo = 'preco'), 0)::int precos,
      coalesce(sum(least(e.n, 8)) filter (where e.tipo = 'tela'), 0)::int telas,
      coalesce(sum(least(e.n, 5)) filter (where e.tipo = 'mensagem'), 0)::int mensagens
    from g left join ev e on e.pessoa = g.id and e.dia >= p_desde
    group by g.id, g.nome, g.unidade
  )
  select t.nome, t.unidade, t.id = public.minha_pessoa(),
         t.tarefas * 10 + t.aprovadas * 20 + t.sugestoes * 5 + t.pendencias * 3 + t.avisos * 3 + t.precos + t.telas + t.mensagens,
         t.tarefas, t.pendencias, t.sugestoes, t.aprovadas, t.avisos, t.precos, t.telas, t.mensagens
    from t order by 4 desc, 1
$$;

revoke all on function public.registrar_uso(text, text) from public, anon;
revoke all on function public.ranking_uso(date) from public, anon;
grant execute on function public.registrar_uso(text, text) to authenticated;
grant execute on function public.ranking_uso(date) to authenticated;
