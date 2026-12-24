-- =====================================================================
-- Migração 2026-12-24 · 41 — Conferência das notas "Sem financeiro"
-- Não apaga nenhum dado. Pode rodar mais de uma vez sem problema.
--
-- Notas com a condição SEM FINANCEIRO do Órix não geram nada a receber e
-- não entram no faturado. Aqui cada nota pode ser marcada com o que ela é
-- (bonificação, transferência, remessa, já paga em outra nota, venda com a
-- forma errada, outro) e uma observação. A reimportação do relatório de
-- formas não apaga a marcação (o upsert só mexe nas colunas do Órix).
-- Quem marca: administrador (todas) ou quem só visualiza, da própria loja.
-- =====================================================================

alter table public.vendas_pagto add column if not exists sf_tipo text;
alter table public.vendas_pagto add column if not exists sf_obs  text;
alter table public.vendas_pagto add column if not exists sf_por  text;   -- nome de quem marcou
alter table public.vendas_pagto add column if not exists sf_em   timestamptz;
alter table public.vendas_pagto drop constraint if exists vendas_pagto_sf_tipo_chk;
alter table public.vendas_pagto add constraint vendas_pagto_sf_tipo_chk
  check (sf_tipo is null or sf_tipo in ('bonificacao', 'transferencia', 'remessa', 'ja_pago', 'venda_errada', 'outro'));

create or replace function public.classificar_sem_fin(p_id bigint, p_tipo text, p_obs text)
returns void language plpgsql security definer set search_path = public as $$
declare v public.vendas_pagto; me public.pessoas; rot text;
begin
  select * into v from public.vendas_pagto where id = p_id;
  if v.id is null or v.forma <> 'Sem financeiro' then raise exception 'NOTA_NAO_ENCONTRADA'; end if;
  select * into me from public.pessoas where auth_id = auth.uid() and ativo;
  if me.id is null or not (me.is_admin or (me.is_leitura and me.unidade = v.unidade)) then raise exception 'SEM_PERMISSAO'; end if;
  if p_tipo is not null and p_tipo not in ('bonificacao', 'transferencia', 'remessa', 'ja_pago', 'venda_errada', 'outro') then raise exception 'TIPO_INVALIDO'; end if;
  update public.vendas_pagto
     set sf_tipo = p_tipo, sf_obs = nullif(left(trim(coalesce(p_obs, '')), 500), ''),
         sf_por = case when p_tipo is null then null else me.nome end,
         sf_em  = case when p_tipo is null then null else now() end
   where id = p_id;
  rot := case p_tipo when 'bonificacao' then 'Bonificação' when 'transferencia' then 'Transferência entre lojas' when 'remessa' then 'Remessa'
           when 'ja_pago' then 'Já paga em outra nota' when 'venda_errada' then 'Venda com a forma errada' when 'outro' then 'Outro' else 'desmarcada' end;
  insert into public.alteracoes (autor, area, descricao)
    values (auth.uid(), 'Vendas', format('Sem financeiro · nota %s (%s, %s): %s%s', ltrim(v.nota, '0'), v.unidade, to_char(v.data, 'DD/MM'), rot,
                               case when nullif(trim(coalesce(p_obs, '')), '') is not null then ' — ' || left(trim(p_obs), 200) else '' end));
end $$;
revoke execute on function public.classificar_sem_fin(bigint, text, text) from public, anon;
grant execute on function public.classificar_sem_fin(bigint, text, text) to authenticated;
