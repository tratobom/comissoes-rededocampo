-- Migração 2026-12-22 · 29 — Desempenho: a regra de quem pode ver é conferida uma vez por consulta,
-- não uma vez por linha (com o estoque, eram milhares de conferências por tela). Quem vê o quê não muda.
do $do$ declare r record; q text; c text; rx text := '(?<![a-z_.])(eh_admin|eh_leitor|eh_financeiro|eh_receber_ver|eh_receber_editar|minha_pessoa)\(\)'; begin
  for r in select * from pg_policies where schemaname = 'public' loop
    q := case when r.qual is not null then regexp_replace(r.qual, rx, '(select public.\1())', 'g') end;
    c := case when r.with_check is not null then regexp_replace(r.with_check, rx, '(select public.\1())', 'g') end;
    if q is distinct from r.qual then execute format('alter policy %I on public.%I using (%s)', r.policyname, r.tablename, q); end if;
    if c is distinct from r.with_check then execute format('alter policy %I on public.%I with check (%s)', r.policyname, r.tablename, c); end if;
  end loop;
end $do$;
