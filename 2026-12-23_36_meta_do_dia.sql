-- Meta do dia do vendedor (só quem tem meta): (meta do mês − vendido até ontem) ÷ dias de trabalho que faltam
-- (segunda a sábado, sem feriados nacionais fixos, contando hoje). O vendedor vê só a própria; a administração pode ver de qualquer um.
CREATE OR REPLACE FUNCTION public.meta_do_dia(p_pessoa uuid DEFAULT NULL::uuid)
 RETURNS TABLE(meta numeric, vendido_mes numeric, ate_ontem numeric, hoje_vendido numeric, dias_restantes integer, meta_dia numeric, atualizado_em timestamp with time zone, hoje date)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare v_p uuid; v_hoje date := public.hoje_br(); v_mes date := date_trunc('month', public.hoje_br())::date; v_meta numeric; v_dias int;
begin
  if p_pessoa is not null and p_pessoa is distinct from public.minha_pessoa() then
    if not public.eh_leitor() then return; end if; v_p := p_pessoa;
  else v_p := public.minha_pessoa(); end if;
  if v_p is null then return; end if;
  if not exists (select 1 from pessoas where id = v_p and ativo and is_vendedor and not coalesce(sem_comissao, false)) then return; end if;
  if exists (select 1 from meses where mes = v_mes and visivel = false) then return; end if;
  select l.meta into v_meta from lancamentos l where l.pessoa = v_p and l.mes = v_mes;
  if coalesce(v_meta, 0) <= 0 then return; end if;
  select count(*)::int into v_dias from generate_series(v_hoje, (v_mes + interval '1 month - 1 day')::date, interval '1 day') d where extract(dow from d) <> 0 and to_char(d, 'MM-DD') <> all (array['01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25']);
  return query
  with s as (
    select coalesce(sum(v.valor) filter (where v.data < v_hoje), 0) ant, coalesce(sum(v.valor) filter (where v.data = v_hoje), 0) hj, coalesce(sum(v.valor), 0) tot
      from vendas_notas v join orix_vendedores o on o.codigo = v.codigo and o.tipo = 'pessoa' and o.pessoa = v_p
     where v.mes = v_mes and v.tipo = 'faturado')
  select v_meta, s.tot, s.ant, s.hj, v_dias,
         case when v_dias > 0 then greatest(round((v_meta - s.ant) / v_dias, 2), 0) else greatest(v_meta - s.ant, 0) end,
         (select max(i.em) from importacoes i where i.tipo = 'faturado' and i.mes = v_mes), v_hoje
    from s;
end $function$;
revoke all on function public.meta_do_dia(uuid) from public, anon;
grant execute on function public.meta_do_dia(uuid) to authenticated;
