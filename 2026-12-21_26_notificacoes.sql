-- =====================================================================
-- Migração 2026-12-21 · 26 — Sininho (notificações)
-- Não apaga nenhum dado.
--
-- As notificações são CALCULADAS na hora, a partir do que já existe (mês fechado,
-- pagamento, avisos, contas…). Só guardamos:
--  • notif_comissao: quando a comissão de cada pessoa mudou de valor e quando ela
--    bateu a meta (gatilho no fim da transação, para não contar valores provisórios).
--  • notif_visto: até quando cada pessoa já viu.
-- Cada pessoa só recebe o que já pode ver no sistema (mês oculto não avisa).
-- =====================================================================
create table if not exists public.notif_comissao (
  pessoa uuid not null references public.pessoas(id) on delete cascade,
  mes date not null, valor numeric(14,2), em timestamptz, meta_em timestamptz,
  primary key (pessoa, mes));
create table if not exists public.notif_visto (
  pessoa uuid primary key references public.pessoas(id) on delete cascade,
  em timestamptz not null default now());
alter table public.notif_comissao enable row level security;
alter table public.notif_visto enable row level security;
revoke all on public.notif_comissao, public.notif_visto from anon, authenticated;

alter table public.meses add column if not exists visivel_em timestamptz;
create or replace function public.mes_liberado() returns trigger language plpgsql set search_path = public as $$
begin
  if new.visivel and old.visivel is false then new.visivel_em := now(); end if;
  return new;
end $$;
drop trigger if exists trg_mes_liberado on public.meses;
create trigger trg_mes_liberado before update on public.meses for each row execute function public.mes_liberado();

-- situação atual: não gera notificação de comissão antiga
insert into public.notif_comissao (pessoa, mes, valor, em, meta_em)
  select pessoa, mes, comissao, null, case when meta > 0 and vendido >= meta then atualizado_em end from public.lancamentos
  on conflict do nothing;

create or replace function public.notifica_lancamento() returns trigger language plpgsql security definer set search_path = public as $$
declare l record;
begin
  select * into l from public.lancamentos where pessoa = new.pessoa and mes = new.mes; -- valor final da transação
  if not found then return null; end if;
  insert into public.notif_comissao as n (pessoa, mes, valor, em, meta_em)
    values (l.pessoa, l.mes, l.comissao, case when coalesce(l.comissao, 0) > 0 then now() end, case when l.meta > 0 and l.vendido >= l.meta then now() end)
  on conflict (pessoa, mes) do update set
    em = case when coalesce(n.valor, 0) <> coalesce(excluded.valor, 0) then now() else n.em end,
    valor = excluded.valor,
    meta_em = coalesce(n.meta_em, excluded.meta_em)
  where coalesce(n.valor, 0) <> coalesce(excluded.valor, 0) or (n.meta_em is null and excluded.meta_em is not null);
  return null;
end $$;
drop trigger if exists trg_notifica_lancamento on public.lancamentos;
create constraint trigger trg_notifica_lancamento after insert or update on public.lancamentos
  deferrable initially deferred for each row execute function public.notifica_lancamento();

create or replace function public._brl(v numeric) returns text language sql immutable set search_path = public as $$
  select 'R$ ' || translate(to_char(coalesce(v, 0), 'FM999,999,999,990.00'), ',.', '.,') $$;
create or replace function public._mes_nome(m date) returns text language sql immutable set search_path = public as $$
  select (array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'])[extract(month from m)::int] $$;

create or replace function public.minhas_notificacoes() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  eu public.pessoas; v_visto timestamptz; h date := public.hoje_br(); h0 timestamptz; desde timestamptz := now() - interval '45 days';
  leitor boolean; edita boolean; fin boolean; out jsonb := '[]'::jsonb; r record; a record; b record; n int; v numeric; prev date; loja text;
begin
  select * into eu from public.pessoas where id = public.minha_pessoa();
  if eu.id is null then return jsonb_build_object('novas', 0, 'itens', '[]'::jsonb); end if;
  h0 := h::timestamp at time zone 'America/Sao_Paulo';
  leitor := public.eh_leitor(); edita := public.eh_receber_editar(); fin := public.eh_receber_ver();
  select em into v_visto from public.notif_visto where pessoa = eu.id;

  ---------------- a própria comissão (só meses liberados)
  for r in select k.mes, m.status, m.visivel_em, m.fechado_em, m.prazo, l.comissao, l.vendido, l.meta, c.em c_em, c.meta_em
             from (select mes from public.meses union select mes from public.lancamentos where pessoa = eu.id) k
             left join public.meses m on m.mes = k.mes left join public.lancamentos l on l.mes = k.mes and l.pessoa = eu.id
             left join public.notif_comissao c on c.mes = k.mes and c.pessoa = eu.id
            where coalesce(m.visivel, true) and k.mes >= (h - 100) and (eu.is_vendedor or coalesce(eu.pct_geral, 0) > 0)
  loop
    if r.status = 'fechado' and r.fechado_em is not null then
      v := case when eu.is_vendedor and not eu.sem_comissao then coalesce(r.comissao, 0) else 0 end
           + coalesce((select sum(g.valor) from public.comissao_geral(r.mes) g where g.pessoa = eu.id), 0);
      out := out || jsonb_build_object('k', 'fec' || r.mes, 'em', greatest(r.fechado_em, r.visivel_em), 'ico', 'lock', 'rota', 'meu', 'mes', r.mes,
        't', format('Mês de %s fechado', public._mes_nome(r.mes)), 'd', case when v > 0 then 'Sua comissão: ' || public._brl(v) else 'Veja o resultado no seu painel.' end);
    elsif r.c_em is not null and eu.is_vendedor and not eu.sem_comissao and coalesce(r.comissao, 0) > 0 then
      out := out || jsonb_build_object('k', 'com' || r.mes, 'em', greatest(r.c_em, r.visivel_em), 'ico', 'coin', 'rota', 'meu', 'mes', r.mes,
        't', format('Comissão de %s lançada', public._mes_nome(r.mes)), 'd', public._brl(r.comissao) || ' até agora. Pode mudar até o fechamento.');
    end if;
    if r.meta_em is not null and r.meta > 0 and r.vendido >= r.meta and eu.is_vendedor then
      out := out || jsonb_build_object('k', 'meta' || r.mes, 'em', greatest(r.meta_em, r.visivel_em), 'ico', 'trend', 'rota', 'meu', 'mes', r.mes,
        't', format('Você bateu a meta de %s! 🎉', public._mes_nome(r.mes)), 'd', format('Vendido: %s · meta: %s', public._brl(r.vendido), public._brl(r.meta)));
    end if;
  end loop;

  for r in select p.mes, max(p.pago_em) em from public.pagamentos p where p.pessoa = eu.id and p.pago and p.pago_em is not null and public.mes_visivel(p.mes) group by p.mes loop
    out := out || jsonb_build_object('k', 'pag' || r.mes, 'em', r.em, 'ico', 'check', 'rota', 'meu', 'mes', r.mes,
      't', format('Comissão de %s paga', public._mes_nome(r.mes)), 'd', 'O pagamento foi registrado no sistema.');
  end loop;

  ---------------- recados
  for r in select x.id, x.titulo, x.mensagem, x.criado_em from public.avisos x
            where x.ativo and x.autor is distinct from eu.id and public.eh_para(x.destino, x.alvo, eu.id) and x.criado_em > desde loop
    out := out || jsonb_build_object('k', 'avi' || r.id, 'em', r.criado_em, 'ico', 'bell', 'rota', '', 't', r.titulo, 'd', left(r.mensagem, 160));
  end loop;

  ---------------- financeiro (e administração)
  if fin then
    select count(*) filter (where vencimento = h) n0, coalesce(sum(saldo) filter (where vencimento = h), 0) v0,
           count(*) filter (where vencimento between h - 7 and h - 1) n1, coalesce(sum(saldo) filter (where vencimento between h - 7 and h - 1), 0) v1
      into a from public.pagar_titulos where aberto and pago_em is null and saldo > 0;
    if a.n0 > 0 then out := out || jsonb_build_object('k', 'cph' || h, 'em', h0, 'ico', 'coin', 'rota', 'contas', 'per', 'hoje', 'alerta', true,
      't', format('%s conta%s para pagar hoje', a.n0, case when a.n0 > 1 then 's' else '' end), 'd', 'Total: ' || public._brl(a.v0)); end if;
    if a.n1 > 0 then out := out || jsonb_build_object('k', 'cpv' || h, 'em', h0, 'ico', 'info', 'rota', 'contas', 'per', 'vencidos', 'alerta', true,
      't', format('%s conta%s nos últimos 7 dias sem pagar', a.n1, case when a.n1 > 1 then 's venceram' else ' venceu' end), 'd', public._brl(a.v1) || '. Se já pagou, marque como pago.'); end if;
    select count(*) filter (where vencimento = h) n0, coalesce(sum(saldo) filter (where vencimento = h), 0) v0,
           count(*) filter (where vencimento = h - 1) n1, coalesce(sum(saldo) filter (where vencimento = h - 1), 0) v1
      into b from public.receber_titulos where aberto and saldo > 0;
    if b.n1 > 0 then out := out || jsonb_build_object('k', 'rco' || h, 'em', h0, 'ico', 'cal', 'rota', 'receber', 'per', 'ontem', 'alerta', true,
      't', format('%s título%s de clientes para cobrar', b.n1, case when b.n1 > 1 then 's' else '' end), 'd', case when b.n1 > 1 then 'Venceram' else 'Venceu' end || ' ontem: ' || public._brl(b.v1)); end if;
    if b.n0 > 0 then out := out || jsonb_build_object('k', 'rch' || h, 'em', h0, 'ico', 'cal', 'rota', 'receber', 'per', 'hoje',
      't', format('%s título%s a receber hoje', b.n0, case when b.n0 > 1 then 's' else '' end), 'd', 'Total: ' || public._brl(b.v0)); end if;
  end if;
  if edita then
    for r in select 'pagar' q, i.unidade, max(i.em) em from public.pagar_importacoes i group by 2
             union all select 'receber', i.unidade, max(i.em) from public.receber_importacoes i group by 2 loop
      n := h - (r.em at time zone 'America/Sao_Paulo')::date;
      if n >= 4 then
        select coalesce(nullif(trim(split_part(nome, '·', 2)), ''), nome) into loja from public.unidades where id = r.unidade;
        out := out || jsonb_build_object('k', 'imp' || r.q || r.unidade || h, 'em', h0, 'ico', 'clock', 'rota', case r.q when 'pagar' then 'contas' else 'receber' end, 'alerta', true,
          't', format('Contas a %s de %s: atualizar', r.q, loja), 'd', format('Última importação há %s dias. Importe o relatório do Órix.', n)); end if;
    end loop;
    for r in select m.mes, m.fechado_em, m.prazo from public.meses m where m.status = 'fechado' and m.visivel and m.fechado_em > desde loop
      select count(*), coalesce(sum(x.valor), 0) into n, v from public.pagar_mes(r.mes) x
       where not exists (select 1 from public.pagamentos p where p.pessoa = x.pessoa and p.mes = r.mes and p.tipo = x.tipo and p.pago);
      if n > 0 then out := out || jsonb_build_object('k', 'cpg' || r.mes, 'em', r.fechado_em, 'ico', 'coin', 'rota', 'pagar', 'mes', r.mes,
        't', format('Comissões de %s para pagar', public._mes_nome(r.mes)),
        'd', format('%s pagamento%s · %s%s', n, case when n > 1 then 's' else '' end, public._brl(v), case when r.prazo is not null then ' · até ' || to_char(r.prazo, 'DD/MM') else '' end)); end if;
    end loop;
  end if;

  ---------------- administração
  if public.eh_admin() then
    for r in select u.id, coalesce(nullif(trim(split_part(u.nome, '·', 2)), ''), u.nome) loja, x.ate from public.unidades u
             left join public.ultima_atualizacao(date_trunc('month', h)::date) x on x.unidade = u.id loop
      if coalesce(r.ate, date_trunc('month', h)::date - 1) < h - 3 then
        out := out || jsonb_build_object('k', 'fat' || r.id || h, 'em', h0, 'ico', 'clock', 'rota', 'importar', 'alerta', true,
          't', format('Faturamento de %s desatualizado', r.loja),
          'd', case when r.ate is null then 'Nada importado neste mês ainda.' else 'As vendas estão só até ' || to_char(r.ate, 'DD/MM') || '.' end); end if;
    end loop;
    prev := (date_trunc('month', h) - interval '1 month')::date;
    if extract(day from h) >= 3 and public.mes_aberto(prev) and exists (select 1 from public.lancamentos where mes = prev) then
      out := out || jsonb_build_object('k', 'abe' || h, 'em', h0, 'ico', 'lock', 'rota', 'fechamento', 'mes', prev, 'alerta', true,
        't', format('O mês de %s ainda está aberto', public._mes_nome(prev)), 'd', 'Confira os lançamentos e feche o mês.'); end if;
  end if;
  if leitor then
    for r in select id, nome, cadastro_ok_em from public.pessoas where cadastro_ok_em > now() - interval '7 days' and id <> eu.id loop
      out := out || jsonb_build_object('k', 'cad' || r.id, 'em', r.cadastro_ok_em, 'ico', 'users', 'rota', 'pessoas', 't', r.nome || ' completou o cadastro', 'd', '');
    end loop;
  end if;

  select coalesce(jsonb_agg(i || jsonb_build_object('nova', (i->>'em')::timestamptz > coalesce(v_visto, '-infinity')) order by (i->>'em')::timestamptz desc), '[]') into out
    from (select i from jsonb_array_elements(out) i where (i->>'em')::timestamptz > desde order by (i->>'em')::timestamptz desc limit 40) z;
  return jsonb_build_object('novas', (select count(*) from jsonb_array_elements(out) i where (i->>'nova')::boolean), 'itens', out);
end $$;

create or replace function public.marcar_notificacoes_vistas() returns void language sql security definer set search_path = public as $$
  insert into public.notif_visto (pessoa, em) select public.minha_pessoa(), now() where public.minha_pessoa() is not null
  on conflict (pessoa) do update set em = now() $$;

revoke execute on function public.mes_liberado(), public.notifica_lancamento(), public._brl(numeric), public._mes_nome(date) from public, anon, authenticated;
revoke execute on function public.minhas_notificacoes(), public.marcar_notificacoes_vistas() from public, anon;
grant execute on function public.minhas_notificacoes(), public.marcar_notificacoes_vistas() to authenticated;
