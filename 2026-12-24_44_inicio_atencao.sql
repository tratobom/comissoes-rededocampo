-- =====================================================================
-- Migração 2026-12-24 · 44 — Início: o que precisa de atenção
-- Não apaga nenhum dado. Só leitura (uma função que resume).
--
-- Junta em uma chamada os números do quadro "Precisa de atenção" da tela Início:
-- contas a pagar (vencidas, hoje, amanhã), contas a receber vencidas nos últimos
-- 30 dias, produtos que vendem bem e estão em falta ou acabando, notas Sem
-- financeiro para conferir, tarefas da equipe atrasadas, última importação do
-- faturamento e sugestões novas do Espantalho.
-- Quem pode: administrador, quem só visualiza (filtrado pela própria loja, se tiver)
-- e o financeiro (só as contas).
-- =====================================================================

create or replace function public.inicio_atencao(p_unidade text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me public.pessoas; u text := p_unidade; hoje date := public.hoje_br(); r jsonb := '{}'; ve_tudo boolean;
begin
  select * into me from public.pessoas where auth_id = auth.uid() and ativo;
  if me.id is null or not (me.is_admin or me.is_leitura or me.is_financeiro) then raise exception 'SEM_PERMISSAO'; end if;
  ve_tudo := me.is_admin or me.is_leitura;
  if not me.is_admin and me.is_leitura and me.unidade is not null then u := me.unidade; end if; -- Ismael: só Pouso Alto

  r := r || jsonb_build_object('unidade', u, 'hoje', hoje,
    'pagar', (select jsonb_build_object(
        'venc_n', count(*) filter (where vencimento < hoje and vencimento >= hoje - 30), 'venc_v', coalesce(sum(saldo) filter (where vencimento < hoje and vencimento >= hoje - 30), 0),
        'antigas_n', count(*) filter (where vencimento < hoje - 30), 'antigas_v', coalesce(sum(saldo) filter (where vencimento < hoje - 30), 0),
        'hoje_n', count(*) filter (where vencimento = hoje), 'hoje_v', coalesce(sum(saldo) filter (where vencimento = hoje), 0),
        'amanha_n', count(*) filter (where vencimento = hoje + 1), 'amanha_v', coalesce(sum(saldo) filter (where vencimento = hoje + 1), 0),
        'semana_n', count(*) filter (where vencimento between hoje + 2 and hoje + 7), 'semana_v', coalesce(sum(saldo) filter (where vencimento between hoje + 2 and hoje + 7), 0))
      from public.pagar_titulos where aberto and coalesce(saldo, 0) > 0 and (u is null or unidade = u)),
    'receber', (select jsonb_build_object('n', count(*), 'v', coalesce(sum(saldo), 0), 'clientes', count(distinct cliente_cod))
      from public.receber_titulos where aberto and coalesce(saldo, 0) > 0 and vencimento < hoje and vencimento >= hoje - 30 and (u is null or unidade = u)));

  if not ve_tudo then return r; end if; -- financeiro: só as contas

  r := r || jsonb_build_object(
    'estoque', (select coalesce(jsonb_agg(x order by x.dia desc), '[]') from (
        select ei.unidade, ei.codigo, ei.nome, round(d.dia * 30, 1) as mes, case when d.disp <= 0 then 'falta' else 'pouco' end as sit, d.dia
          from public.estoque_itens ei
          cross join lateral (select greatest(coalesce(ei.estoque, 0), 0) - coalesce(ei.a_faturar, 0) as disp,
                                     case when coalesce(ei.dias_ano, 0) > 0 then coalesce(ei.vendido_ano, 0) / ei.dias_ano else 0 end as dia) d
         where ei.ativo and (u is null or ei.unidade = u)
           and coalesce(ei.grupo, '') not in ('FÁBRICA', 'PESAVEL')   -- feito aqui / a granel: o estoque do Órix não vale
           and ei.nome !~* 'vencid' and coalesce(ei.estoque, 0) >= 0  -- estoque negativo é erro de lançamento, não falta
           and d.dia * 30 >= 4                       -- vende pelo menos 4 por mês
           and d.disp < greatest(2, d.dia * 7)       -- dá para menos de uma semana
           and coalesce(ei.a_receber, 0) <= 0        -- e não tem compra a caminho
         order by d.dia desc limit 200) x),
    'semfin', (select jsonb_build_object('n', count(*), 'v', coalesce(sum(valor), 0)) from public.vendas_pagto
                where forma = 'Sem financeiro' and sf_tipo is null and (u is null or unidade = u)),
    'tarefas', (select jsonb_build_object('atrasadas', count(*) filter (where t.data < hoje),
                                          'hoje_abertas', count(*) filter (where t.data = hoje),
                                          'pendentes_aprov', (select count(*) from public.tarefas t2 join public.pessoas p2 on p2.id = t2.responsavel
                                                               where t2.aprovacao = 'pendente' and not t2.excluida and t2.data >= hoje and (u is null or p2.unidade = u)))
                  from public.tarefas t join public.pessoas p on p.id = t.responsavel
                 where t.aprovacao = 'aprovada' and t.status = 'aberta' and not t.excluida and t.data between hoje - 14 and hoje and (u is null or p.unidade = u)),
    'importacao', (select coalesce(jsonb_object_agg(x.unidade, x.em), '{}') from (select unidade, max(em) em from public.importacoes where tipo = 'faturado' group by unidade) x
                    where u is null or x.unidade = u),
    'sugestoes', case when me.is_admin then (select count(*) from public.sugestoes where status = 'nova') else 0 end);
  return r;
end $$;
revoke execute on function public.inicio_atencao(text) from public, anon;
grant execute on function public.inicio_atencao(text) to authenticated;
