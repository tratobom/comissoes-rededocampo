-- Tela "Minhas vendas": cada vendedor confere as próprias notas do faturamento. Só leitura.
-- Outra pessoa só pode ser consultada por quem já enxerga tudo (eh_leitor), para o "ver como".
create or replace function public.minhas_vendas(p_mes date, p_pessoa uuid default null)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare
  eu uuid := public.minha_pessoa(); v_p uuid; v_mes date := date_trunc('month', p_mes)::date; v_notas jsonb; v_cods text[];
begin
  if eu is null then raise exception 'SEM_PERMISSAO'; end if;
  v_p := coalesce(p_pessoa, eu);
  if v_p is distinct from eu and not public.eh_leitor() then raise exception 'SEM_PERMISSAO'; end if;
  if not public.mes_visivel(v_mes) and not public.eh_leitor() then
    return jsonb_build_object('oculto', true, 'notas', '[]'::jsonb);
  end if;
  select coalesce(array_agg(o.codigo), '{}') into v_cods from public.orix_vendedores o where o.pessoa = v_p and o.tipo = 'pessoa';
  select coalesce(jsonb_agg(jsonb_build_object('u', v.unidade, 'n', v.nota, 'd', v.data, 'c', v.cliente, 'v', v.valor, 'dev', coalesce(v.devolucao, false))
                            order by v.data desc, v.nota desc), '[]'::jsonb)
    into v_notas
    from public.vendas_notas v
   where v.mes = v_mes and v.tipo = 'faturado' and v.codigo = any(v_cods) and v.valor <> 0;
  return jsonb_build_object(
    'oculto', false,
    'notas', v_notas,
    'meta', (select l.meta from public.lancamentos l where l.pessoa = v_p and l.mes = v_mes),
    -- quem recebe o aviso "falta uma venda minha"
    'avisar', (select p.id from public.pessoas p where p.is_admin and p.ativo and p.auth_id is not null order by (p.nome = 'Matheus') desc, p.nome limit 1));
end $function$;
revoke all on function public.minhas_vendas(date, uuid) from public, anon;
grant execute on function public.minhas_vendas(date, uuid) to authenticated;
