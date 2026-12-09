-- =====================================================================
-- Migração 2026-12-09 · 24 — Contas a receber
-- Não apaga nenhum dado.
--
-- Relatório "contas a receber" do Órix (títulos em aberto), uma loja por arquivo.
-- Guardamos só vencimentos de 2023 em diante (o app filtra antes de enviar).
--  • Importar de novo SUBSTITUI a lista em aberto daquela loja:
--      - título novo            → entra em aberto
--      - saldo diminuiu         → baixa PARCIAL (diferença)
--      - sumiu da lista         → RECEBIDO (baixa total, data da importação)
--      - voltou a aparecer      → reaberto
--  • Primeiro a tela simula (p_simular = true) e mostra o que vai acontecer.
--  • Celular do cliente: digitado no sistema, uma vez por cliente (por loja).
--  • Quem vê: administrador, somente leitura e financeiro. Quem importa e digita
--    celular: administrador e financeiro.
-- =====================================================================

create or replace function public.eh_receber_ver()
returns boolean language sql stable security definer set search_path = public as $$
  select public.eh_leitor() or public.eh_financeiro()
$$;
create or replace function public.eh_receber_editar()
returns boolean language sql stable security definer set search_path = public as $$
  select public.eh_admin() or public.eh_financeiro()
$$;
revoke execute on function public.eh_receber_ver(), public.eh_receber_editar() from public, anon;
grant execute on function public.eh_receber_ver(), public.eh_receber_editar() to authenticated;

create table if not exists public.receber_titulos (
  id             bigserial primary key,
  unidade        text not null references public.unidades(id),
  chave          text not null,                 -- espécie|série|número|parcela
  especie        text, serie text, numero text, parcela text, nota text,
  cliente_cod    text not null,
  cliente        text not null,
  emissao        date,
  vencimento     date not null,
  saldo          numeric(14,2) not null,        -- saldo do título (sem juros)
  saldo_juros    numeric(14,2),                 -- "Saldo atual" do Órix (com juros)
  valor_original numeric(14,2),
  vendedor       text,                          -- código do vendedor no Órix
  vendedor_nome  text,
  carteira       text,
  historico      text,
  aberto         boolean not null default true,
  baixa_em       date,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  unique (unidade, chave)
);
create index if not exists receber_tit_venc_idx on public.receber_titulos (aberto, vencimento);
create index if not exists receber_tit_cli_idx on public.receber_titulos (unidade, cliente_cod);

create table if not exists public.receber_importacoes (
  id         bigserial primary key,
  unidade    text not null references public.unidades(id),
  em         timestamptz not null default now(),
  autor      uuid default auth.uid(),
  arquivo    text,
  titulos    int, total numeric(14,2),
  novos      int, recebidos int, valor_recebido numeric(14,2), parciais int, valor_parcial numeric(14,2), reabertos int
);

create table if not exists public.receber_baixas (
  id          bigserial primary key,
  titulo      bigint not null references public.receber_titulos(id) on delete cascade,
  unidade     text not null,
  em          date not null default current_date,
  valor       numeric(14,2) not null,
  tipo        text not null check (tipo in ('total', 'parcial')),
  importacao  bigint references public.receber_importacoes(id)
);
create index if not exists receber_baixas_em_idx on public.receber_baixas (em desc);

create table if not exists public.clientes_contato (
  unidade       text not null references public.unidades(id),
  codigo        text not null,
  nome          text,
  celular       text,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid(),
  primary key (unidade, codigo)
);

alter table public.receber_titulos enable row level security;
alter table public.receber_importacoes enable row level security;
alter table public.receber_baixas enable row level security;
alter table public.clientes_contato enable row level security;
drop policy if exists rt_ler on public.receber_titulos;     create policy rt_ler on public.receber_titulos for select to authenticated using (public.eh_receber_ver());
drop policy if exists ri_ler on public.receber_importacoes; create policy ri_ler on public.receber_importacoes for select to authenticated using (public.eh_receber_ver());
drop policy if exists rb_ler on public.receber_baixas;      create policy rb_ler on public.receber_baixas for select to authenticated using (public.eh_receber_ver());
drop policy if exists cc_ler on public.clientes_contato;    create policy cc_ler on public.clientes_contato for select to authenticated using (public.eh_receber_ver());
revoke all on public.receber_titulos, public.receber_importacoes, public.receber_baixas, public.clientes_contato from anon;
grant select on public.receber_titulos, public.receber_importacoes, public.receber_baixas, public.clientes_contato to authenticated;

-- celular do cliente (vazio apaga)
create or replace function public.salvar_celular_cliente(p_unidade text, p_codigo text, p_nome text, p_celular text)
returns text language plpgsql security definer set search_path = public as $$
declare c text := regexp_replace(coalesce(p_celular, ''), '\D', '', 'g');
begin
  if not public.eh_receber_editar() then raise exception 'SEM_PERMISSAO'; end if;
  if c like '55%' and length(c) in (12, 13) then c := substr(c, 3); end if;
  if c <> '' and length(c) not in (10, 11) then raise exception 'CELULAR_INVALIDO'; end if;
  insert into public.clientes_contato (unidade, codigo, nome, celular) values (p_unidade, p_codigo, p_nome, nullif(c, ''))
  on conflict (unidade, codigo) do update set celular = excluded.celular, nome = excluded.nome, atualizado_em = now(), atualizado_por = auth.uid();
  insert into public.alteracoes (autor, descricao, area)
    values (auth.uid(), format('Celular do cliente %s (%s) %s', p_nome, p_unidade, case when c = '' then 'apagado' else 'salvo' end), 'Contas a receber');
  return nullif(c, '');
end $$;
revoke execute on function public.salvar_celular_cliente(text, text, text, text) from public, anon;
grant execute on function public.salvar_celular_cliente(text, text, text, text) to authenticated;

-- importação (com simulação)
create or replace function public.importar_receber(p_unidade text, p_arquivo text, p_titulos jsonb, p_simular boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; v_imp bigint; n_novos int; n_rec int; v_rec numeric; n_par int; v_par numeric; n_reab int; n_tot int; v_tot numeric; n_abertos int;
begin
  if not public.eh_receber_editar() then raise exception 'SEM_PERMISSAO'; end if;
  if not exists (select 1 from public.unidades where id = p_unidade) then raise exception 'LOJA_INVALIDA'; end if;

  drop table if exists _rx;
  create temp table _rx on commit drop as
  select e->>'chave' chave, e->>'especie' especie, e->>'serie' serie, e->>'numero' numero, e->>'parcela' parcela, e->>'nota' nota,
         e->>'cliente_cod' cliente_cod, e->>'cliente' cliente, (e->>'emissao')::date emissao, (e->>'vencimento')::date vencimento,
         (e->>'saldo')::numeric saldo, (e->>'saldo_juros')::numeric saldo_juros, (e->>'valor_original')::numeric valor_original,
         e->>'vendedor' vendedor, e->>'vendedor_nome' vendedor_nome, e->>'carteira' carteira, e->>'historico' historico
    from jsonb_array_elements(p_titulos) e;
  if exists (select chave from _rx group by chave having count(*) > 1) then raise exception 'TITULO_REPETIDO_NO_ARQUIVO'; end if;

  select count(*), coalesce(sum(saldo) filter (where saldo > 0), 0) into n_tot, v_tot from _rx;
  select count(*) into n_abertos from public.receber_titulos where unidade = p_unidade and aberto;
  select count(*) into n_novos from _rx x where not exists (select 1 from public.receber_titulos t where t.unidade = p_unidade and t.chave = x.chave);
  select count(*), coalesce(sum(t.saldo) filter (where t.saldo > 0), 0) into n_rec, v_rec
    from public.receber_titulos t where t.unidade = p_unidade and t.aberto and not exists (select 1 from _rx x where x.chave = t.chave);
  select count(*), coalesce(sum(t.saldo - x.saldo), 0) into n_par, v_par
    from public.receber_titulos t join _rx x on x.chave = t.chave where t.unidade = p_unidade and t.aberto and t.saldo > 0 and x.saldo > 0 and x.saldo < t.saldo;
  select count(*) into n_reab from public.receber_titulos t join _rx x on x.chave = t.chave where t.unidade = p_unidade and not t.aberto;

  r := jsonb_build_object('titulos', n_tot, 'total', v_tot, 'abertos_antes', n_abertos, 'novos', n_novos,
                          'recebidos', n_rec, 'valor_recebido', v_rec, 'parciais', n_par, 'valor_parcial', v_par, 'reabertos', n_reab);
  if p_simular then return r; end if;

  insert into public.receber_importacoes (unidade, arquivo, titulos, total, novos, recebidos, valor_recebido, parciais, valor_parcial, reabertos)
    values (p_unidade, p_arquivo, n_tot, v_tot, n_novos, n_rec, v_rec, n_par, v_par, n_reab) returning id into v_imp;

  -- recebidos (sumiram da lista)
  insert into public.receber_baixas (titulo, unidade, valor, tipo, importacao)
    select t.id, t.unidade, t.saldo, 'total', v_imp from public.receber_titulos t
     where t.unidade = p_unidade and t.aberto and t.saldo > 0 and not exists (select 1 from _rx x where x.chave = t.chave);
  update public.receber_titulos t set aberto = false, baixa_em = current_date, atualizado_em = now()
   where t.unidade = p_unidade and t.aberto and not exists (select 1 from _rx x where x.chave = t.chave);

  -- parciais (saldo diminuiu)
  insert into public.receber_baixas (titulo, unidade, valor, tipo, importacao)
    select t.id, t.unidade, t.saldo - x.saldo, 'parcial', v_imp from public.receber_titulos t join _rx x on x.chave = t.chave
     where t.unidade = p_unidade and t.aberto and t.saldo > 0 and x.saldo > 0 and x.saldo < t.saldo;

  -- grava a lista nova (novos, atualizados e reabertos)
  insert into public.receber_titulos (unidade, chave, especie, serie, numero, parcela, nota, cliente_cod, cliente, emissao, vencimento,
                                      saldo, saldo_juros, valor_original, vendedor, vendedor_nome, carteira, historico)
  select p_unidade, chave, especie, serie, numero, parcela, nota, cliente_cod, cliente, emissao, vencimento,
         saldo, saldo_juros, valor_original, vendedor, vendedor_nome, carteira, historico from _rx
  on conflict (unidade, chave) do update set
    especie = excluded.especie, serie = excluded.serie, numero = excluded.numero, parcela = excluded.parcela, nota = excluded.nota,
    cliente_cod = excluded.cliente_cod, cliente = excluded.cliente, emissao = excluded.emissao, vencimento = excluded.vencimento,
    saldo = excluded.saldo, saldo_juros = excluded.saldo_juros, valor_original = excluded.valor_original, vendedor = excluded.vendedor,
    vendedor_nome = excluded.vendedor_nome, carteira = excluded.carteira, historico = excluded.historico,
    aberto = true, baixa_em = null, atualizado_em = now();

  -- nome do cliente na agenda de contatos (mantém o celular)
  update public.clientes_contato c set nome = x.cliente from (select distinct on (cliente_cod) cliente_cod, cliente from _rx) x
   where c.unidade = p_unidade and c.codigo = x.cliente_cod and c.nome is distinct from x.cliente;

  insert into public.alteracoes (autor, descricao, area) values (auth.uid(),
    format('Importação do contas a receber · %s: %s títulos em aberto (R$ %s) · %s novos · %s recebidos (R$ %s) · %s parciais (R$ %s)%s',
           p_unidade, n_tot, v_tot, n_novos, n_rec, v_rec, n_par, v_par, case when n_reab > 0 then format(' · %s reabertos', n_reab) else '' end), 'Contas a receber');
  return r || jsonb_build_object('importacao', v_imp);
end $$;
revoke execute on function public.importar_receber(text, text, jsonb, boolean) from public, anon;
grant execute on function public.importar_receber(text, text, jsonb, boolean) to authenticated;

-- área do histórico
create or replace function public._area_hist(d text)
returns text language sql immutable as $$
  select case
    when d ~* '^Importação do contas a receber|^Celular do cliente' then 'Contas a receber'
    when d ~* '^Importação' then 'Importação'
    when d ~* '^(Tabela de comissão|Comissões recalculadas|Comissão de .* pela Tabela|Combinado especial|Grupo da Tabela)' then 'Tabela de comissão'
    when d ~* '^Mês ' then 'Fechamento'
    when d ~* '(entrou no sistema)$' then 'Acesso'
    when d ~* '(atualizou os dados do cadastro|criou a conta)' then 'Pessoas'
    when d ~* '^E-mail' then 'E-mails'
    when d ~* '^\S.*\(\d\d/\d{4}\):' then 'Lançamentos'
    else 'Outros' end
$$;
