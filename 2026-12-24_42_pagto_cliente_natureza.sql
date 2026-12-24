-- =====================================================================
-- Migração 2026-12-24 · 42 — Cliente, natureza e produtos nas notas de formas
-- Não apaga nenhum dado. Pode rodar mais de uma vez sem problema.
--
-- O relatório de formas de pagamento do Órix já traz CLIENTE_FORNECEDOR,
-- NATUREZA_NOTA / NOMECODFISCAL (CFOP) e os produtos de cada nota. Passamos
-- a guardar o cliente e a natureza de todas as notas, e a lista de produtos
-- só das notas "Sem financeiro" (para conferir o que é cada uma).
-- Notas já importadas ganham esses dados quando o relatório for importado de novo.
-- =====================================================================

alter table public.vendas_pagto add column if not exists cliente  text;
alter table public.vendas_pagto add column if not exists natureza text;
alter table public.vendas_pagto add column if not exists itens    jsonb;  -- [{p: produto, q: qtd, v: valor}]

create or replace function public.importar_pagamentos(p_unidade text, p_notas jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.eh_admin() then raise exception 'SO_ADMIN'; end if;
  insert into public.vendas_pagto (unidade, mes, data, especie, serie, nota, codigo, forma, condicao, valor, cliente, natureza, itens)
  select p_unidade, date_trunc('month', (e->>'data')::date)::date, (e->>'data')::date,
         coalesce(e->>'especie', ''), coalesce(e->>'serie', ''), e->>'nota', e->>'codigo', e->>'forma', e->>'condicao', (e->>'valor')::numeric,
         nullif(e->>'cliente', ''), nullif(e->>'natureza', ''), case when jsonb_typeof(e->'itens') = 'array' then e->'itens' end
    from jsonb_array_elements(p_notas) e
  on conflict (unidade, especie, serie, nota) do update
     set mes = excluded.mes, data = excluded.data, codigo = excluded.codigo, forma = excluded.forma,
         condicao = excluded.condicao, valor = excluded.valor,
         cliente = coalesce(excluded.cliente, vendas_pagto.cliente),
         natureza = coalesce(excluded.natureza, vendas_pagto.natureza),
         itens = coalesce(excluded.itens, vendas_pagto.itens);
  get diagnostics n = row_count;
  insert into public.alteracoes (autor, descricao)
    values (auth.uid(), format('Importação de formas de pagamento · %s: %s notas', p_unidade, n));
  return n;
end $$;
revoke execute on function public.importar_pagamentos(text, jsonb) from public, anon;
grant execute on function public.importar_pagamentos(text, jsonb) to authenticated;
