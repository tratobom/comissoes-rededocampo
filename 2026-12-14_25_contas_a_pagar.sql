-- =====================================================================
-- Migração 2026-12-14 · 25 — Contas a pagar
-- Não apaga nenhum dado.
--
-- Relatório "contas a pagar" do Órix (títulos em aberto), uma loja por arquivo.
-- Mesmo formato do contas a receber (Nome = fornecedor, Centralizador = categoria).
--  • Importar de novo SUBSTITUI a lista em aberto daquela loja:
--      - título novo            → entra em aberto
--      - saldo diminuiu         → pagamento PARCIAL (diferença)
--      - sumiu da lista         → PAGO (baixa total, data da importação)
--      - voltou a aparecer      → reaberto
--  • "Marcar como pago" no sistema: fica como pago (com forma, data e quem),
--    aguardando a baixa no Órix. Some da lista "a pagar" na hora.
--  • Dados de pagamento do fornecedor (Pix, banco, observação): digitados no
--    sistema, uma vez por fornecedor (por loja).
--  • Quem vê: administrador, somente leitura e financeiro. Quem importa, marca
--    pago e digita dados: administrador e financeiro.
-- =====================================================================

create table if not exists public.pagar_titulos (
  id              bigserial primary key,
  unidade         text not null references public.unidades(id),
  chave           text not null,                 -- espécie|série|número|parcela|fornecedor
  especie         text, serie text, numero text, parcela text, nota text,
  fornecedor_cod  text not null,
  fornecedor      text not null,
  cnpj            text,
  emissao         date,
  vencimento      date not null,
  saldo           numeric(14,2) not null,
  saldo_juros     numeric(14,2),                 -- "Saldo atual" do Órix
  valor_original  numeric(14,2),
  categoria       text,                          -- Centralizador do Órix
  historico       text,
  aberto          boolean not null default true,
  baixa_em        date,
  pago_em         date,                          -- marcado como pago no sistema
  pago_como       text,
  pago_obs        text,
  pago_por        uuid,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  unique (unidade, chave)
);
create index if not exists pagar_tit_venc_idx on public.pagar_titulos (aberto, vencimento);
create index if not exists pagar_tit_forn_idx on public.pagar_titulos (unidade, fornecedor_cod);

create table if not exists public.pagar_importacoes (
  id         bigserial primary key,
  unidade    text not null references public.unidades(id),
  em         timestamptz not null default now(),
  autor      uuid default auth.uid(),
  arquivo    text,
  titulos    int, total numeric(14,2),
  novos      int, pagos int, valor_pago numeric(14,2), parciais int, valor_parcial numeric(14,2), reabertos int
);

create table if not exists public.pagar_baixas (
  id          bigserial primary key,
  titulo      bigint not null references public.pagar_titulos(id) on delete cascade,
  unidade     text not null,
  em          date not null default current_date,
  valor       numeric(14,2) not null,
  tipo        text not null check (tipo in ('total', 'parcial')),
  importacao  bigint references public.pagar_importacoes(id)
);
create index if not exists pagar_baixas_em_idx on public.pagar_baixas (em desc);

create table if not exists public.fornecedores_pagto (
  unidade        text not null references public.unidades(id),
  codigo         text not null,
  nome           text,
  pix            text,
  banco          text,
  obs            text,
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid default auth.uid(),
  primary key (unidade, codigo)
);

alter table public.pagar_titulos enable row level security;
alter table public.pagar_importacoes enable row level security;
alter table public.pagar_baixas enable row level security;
alter table public.fornecedores_pagto enable row level security;
drop policy if exists pt_ler on public.pagar_titulos;      create policy pt_ler on public.pagar_titulos for select to authenticated using (public.eh_receber_ver());
drop policy if exists pi_ler on public.pagar_importacoes;  create policy pi_ler on public.pagar_importacoes for select to authenticated using (public.eh_receber_ver());
drop policy if exists pb_ler on public.pagar_baixas;       create policy pb_ler on public.pagar_baixas for select to authenticated using (public.eh_receber_ver());
drop policy if exists fp_ler on public.fornecedores_pagto; create policy fp_ler on public.fornecedores_pagto for select to authenticated using (public.eh_receber_ver());
revoke all on public.pagar_titulos, public.pagar_importacoes, public.pagar_baixas, public.fornecedores_pagto from anon;
grant select on public.pagar_titulos, public.pagar_importacoes, public.pagar_baixas, public.fornecedores_pagto to authenticated;

-- dados de pagamento do fornecedor (tudo vazio apaga)
create or replace function public.salvar_fornecedor_pagto(p_unidade text, p_codigo text, p_nome text, p_pix text, p_banco text, p_obs text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_receber_editar() then raise exception 'SEM_PERMISSAO'; end if;
  if nullif(trim(coalesce(p_pix, '')), '') is null and nullif(trim(coalesce(p_banco, '')), '') is null and nullif(trim(coalesce(p_obs, '')), '') is null then
    delete from public.fornecedores_pagto where unidade = p_unidade and codigo = p_codigo;
  else
    insert into public.fornecedores_pagto (unidade, codigo, nome, pix, banco, obs)
    values (p_unidade, p_codigo, p_nome, nullif(trim(p_pix), ''), nullif(trim(p_banco), ''), nullif(trim(p_obs), ''))
    on conflict (unidade, codigo) do update set nome = excluded.nome, pix = excluded.pix, banco = excluded.banco, obs = excluded.obs,
      atualizado_em = now(), atualizado_por = auth.uid();
  end if;
  insert into public.alteracoes (autor, descricao, area)
    values (auth.uid(), format('Dados de pagamento do fornecedor %s (%s) atualizados', p_nome, p_unidade), 'Contas a pagar');
end $$;
revoke execute on function public.salvar_fornecedor_pagto(text, text, text, text, text, text) from public, anon;
grant execute on function public.salvar_fornecedor_pagto(text, text, text, text, text, text) to authenticated;

-- marcar / desmarcar como pago no sistema (vários títulos de uma vez)
create or replace function public.marcar_pago(p_ids bigint[], p_em date, p_como text, p_obs text)
returns int language plpgsql security definer set search_path = public as $$
declare n int; v numeric; f text;
begin
  if not public.eh_receber_editar() then raise exception 'SEM_PERMISSAO'; end if;
  if nullif(trim(coalesce(p_como, '')), '') is null then raise exception 'INFORME_A_FORMA'; end if;
  update public.pagar_titulos set pago_em = coalesce(p_em, current_date), pago_como = trim(p_como), pago_obs = nullif(trim(coalesce(p_obs, '')), ''),
         pago_por = auth.uid(), atualizado_em = now()
   where id = any(p_ids) and aberto and pago_em is null;
  get diagnostics n = row_count;
  select coalesce(sum(saldo), 0), string_agg(distinct fornecedor, ', ') into v, f from public.pagar_titulos where id = any(p_ids);
  if n > 0 then insert into public.alteracoes (autor, descricao, area)
    values (auth.uid(), format('Conta paga: %s · %s título%s · R$ %s · %s%s', f, n, case when n > 1 then 's' else '' end, v, trim(p_como),
            case when nullif(trim(coalesce(p_obs, '')), '') is not null then ' · ' || trim(p_obs) else '' end), 'Contas a pagar'); end if;
  return n;
end $$;
create or replace function public.desmarcar_pago(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare t record;
begin
  if not public.eh_receber_editar() then raise exception 'SEM_PERMISSAO'; end if;
  update public.pagar_titulos set pago_em = null, pago_como = null, pago_obs = null, pago_por = null, atualizado_em = now()
   where id = p_id and pago_em is not null returning fornecedor, saldo, nota, numero into t;
  if found then insert into public.alteracoes (autor, descricao, area)
    values (auth.uid(), format('Pagamento desmarcado: %s · título %s · R$ %s', t.fornecedor, coalesce(t.nota, t.numero), t.saldo), 'Contas a pagar'); end if;
end $$;
revoke execute on function public.marcar_pago(bigint[], date, text, text), public.desmarcar_pago(bigint) from public, anon;
grant execute on function public.marcar_pago(bigint[], date, text, text), public.desmarcar_pago(bigint) to authenticated;

-- importação (com simulação)
create or replace function public.importar_pagar(p_unidade text, p_arquivo text, p_titulos jsonb, p_simular boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; v_imp bigint; n_novos int; n_pg int; v_pg numeric; n_par int; v_par numeric; n_reab int; n_tot int; v_tot numeric; n_abertos int;
begin
  if not public.eh_receber_editar() then raise exception 'SEM_PERMISSAO'; end if;
  if not exists (select 1 from public.unidades where id = p_unidade) then raise exception 'LOJA_INVALIDA'; end if;

  drop table if exists _px;
  create temp table _px on commit drop as
  select e->>'chave' chave, e->>'especie' especie, e->>'serie' serie, e->>'numero' numero, e->>'parcela' parcela, e->>'nota' nota,
         e->>'fornecedor_cod' fornecedor_cod, e->>'fornecedor' fornecedor, e->>'cnpj' cnpj, (e->>'emissao')::date emissao, (e->>'vencimento')::date vencimento,
         (e->>'saldo')::numeric saldo, (e->>'saldo_juros')::numeric saldo_juros, (e->>'valor_original')::numeric valor_original,
         e->>'categoria' categoria, e->>'historico' historico
    from jsonb_array_elements(p_titulos) e;
  if exists (select chave from _px group by chave having count(*) > 1) then raise exception 'TITULO_REPETIDO_NO_ARQUIVO'; end if;

  select count(*), coalesce(sum(saldo) filter (where saldo > 0), 0) into n_tot, v_tot from _px;
  select count(*) into n_abertos from public.pagar_titulos where unidade = p_unidade and aberto;
  select count(*) into n_novos from _px x where not exists (select 1 from public.pagar_titulos t where t.unidade = p_unidade and t.chave = x.chave);
  select count(*), coalesce(sum(t.saldo) filter (where t.saldo > 0), 0) into n_pg, v_pg
    from public.pagar_titulos t where t.unidade = p_unidade and t.aberto and not exists (select 1 from _px x where x.chave = t.chave);
  select count(*), coalesce(sum(t.saldo - x.saldo), 0) into n_par, v_par
    from public.pagar_titulos t join _px x on x.chave = t.chave where t.unidade = p_unidade and t.aberto and t.saldo > 0 and x.saldo > 0 and x.saldo < t.saldo;
  select count(*) into n_reab from public.pagar_titulos t join _px x on x.chave = t.chave where t.unidade = p_unidade and not t.aberto;

  r := jsonb_build_object('titulos', n_tot, 'total', v_tot, 'abertos_antes', n_abertos, 'novos', n_novos,
                          'pagos', n_pg, 'valor_pago', v_pg, 'parciais', n_par, 'valor_parcial', v_par, 'reabertos', n_reab);
  if p_simular then return r; end if;

  insert into public.pagar_importacoes (unidade, arquivo, titulos, total, novos, pagos, valor_pago, parciais, valor_parcial, reabertos)
    values (p_unidade, p_arquivo, n_tot, v_tot, n_novos, n_pg, v_pg, n_par, v_par, n_reab) returning id into v_imp;

  insert into public.pagar_baixas (titulo, unidade, valor, tipo, importacao)
    select t.id, t.unidade, t.saldo, 'total', v_imp from public.pagar_titulos t
     where t.unidade = p_unidade and t.aberto and t.saldo > 0 and not exists (select 1 from _px x where x.chave = t.chave);
  update public.pagar_titulos t set aberto = false, baixa_em = current_date, atualizado_em = now()
   where t.unidade = p_unidade and t.aberto and not exists (select 1 from _px x where x.chave = t.chave);

  insert into public.pagar_baixas (titulo, unidade, valor, tipo, importacao)
    select t.id, t.unidade, t.saldo - x.saldo, 'parcial', v_imp from public.pagar_titulos t join _px x on x.chave = t.chave
     where t.unidade = p_unidade and t.aberto and t.saldo > 0 and x.saldo > 0 and x.saldo < t.saldo;

  -- reaberto no Órix: limpa a marcação de pago antiga
  insert into public.pagar_titulos (unidade, chave, especie, serie, numero, parcela, nota, fornecedor_cod, fornecedor, cnpj, emissao, vencimento,
                                    saldo, saldo_juros, valor_original, categoria, historico)
  select p_unidade, chave, especie, serie, numero, parcela, nota, fornecedor_cod, fornecedor, cnpj, emissao, vencimento,
         saldo, saldo_juros, valor_original, categoria, historico from _px
  on conflict (unidade, chave) do update set
    especie = excluded.especie, serie = excluded.serie, numero = excluded.numero, parcela = excluded.parcela, nota = excluded.nota,
    fornecedor_cod = excluded.fornecedor_cod, fornecedor = excluded.fornecedor, cnpj = excluded.cnpj, emissao = excluded.emissao,
    vencimento = excluded.vencimento, saldo = excluded.saldo, saldo_juros = excluded.saldo_juros, valor_original = excluded.valor_original,
    categoria = excluded.categoria, historico = excluded.historico,
    pago_em = case when pagar_titulos.aberto then pagar_titulos.pago_em end,
    pago_como = case when pagar_titulos.aberto then pagar_titulos.pago_como end,
    pago_obs = case when pagar_titulos.aberto then pagar_titulos.pago_obs end,
    pago_por = case when pagar_titulos.aberto then pagar_titulos.pago_por end,
    aberto = true, baixa_em = null, atualizado_em = now();

  update public.fornecedores_pagto c set nome = x.fornecedor from (select distinct on (fornecedor_cod) fornecedor_cod, fornecedor from _px) x
   where c.unidade = p_unidade and c.codigo = x.fornecedor_cod and c.nome is distinct from x.fornecedor;

  insert into public.alteracoes (autor, descricao, area) values (auth.uid(),
    format('Importação do contas a pagar · %s: %s títulos em aberto (R$ %s) · %s novos · %s pagos (R$ %s) · %s parciais (R$ %s)%s',
           p_unidade, n_tot, v_tot, n_novos, n_pg, v_pg, n_par, v_par, case when n_reab > 0 then format(' · %s reabertos', n_reab) else '' end), 'Contas a pagar');
  return r || jsonb_build_object('importacao', v_imp);
end $$;
revoke execute on function public.importar_pagar(text, text, jsonb, boolean) from public, anon;
grant execute on function public.importar_pagar(text, text, jsonb, boolean) to authenticated;

create or replace function public._area_hist(d text)
returns text language sql immutable as $$
  select case
    when d ~* '^Importação do contas a receber|^Celular do cliente' then 'Contas a receber'
    when d ~* '^Importação do contas a pagar|^Dados de pagamento do fornecedor|^Conta paga:|^Pagamento desmarcado:' then 'Contas a pagar'
    when d ~* '^Importação' then 'Importação'
    when d ~* '^(Tabela de comissão|Comissões recalculadas|Comissão de .* pela Tabela|Combinado especial|Grupo da Tabela)' then 'Tabela de comissão'
    when d ~* '^Mês ' then 'Fechamento'
    when d ~* '(entrou no sistema)$' then 'Acesso'
    when d ~* '(atualizou os dados do cadastro|criou a conta)' then 'Pessoas'
    when d ~* '^E-mail' then 'E-mails'
    when d ~* '^\S.*\(\d\d/\d{4}\):' then 'Lançamentos'
    else 'Outros' end
$$;
