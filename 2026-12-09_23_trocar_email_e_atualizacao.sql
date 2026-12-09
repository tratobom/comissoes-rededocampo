-- =====================================================================
-- Migração 2026-12-09 · 23 — Trocar e-mail · Data da última atualização
-- Não apaga nenhum dado.
--
-- 1) trocar_email(pessoa, email): o administrador corrige o e-mail de alguém.
--    Se a pessoa já tem conta, troca também o e-mail de LOGIN (a senha continua
--    a mesma). Recusa e-mail inválido ou já usado por outra pessoa/conta.
-- 2) ultima_atualizacao(mes): para cada loja, até que dia vão as vendas
--    importadas (faturamento) e quando foi a importação. Qualquer pessoa ativa
--    pode ver (só datas, nenhum valor). Mês oculto não aparece para a equipe.
-- =====================================================================

create or replace function public.trocar_email(p_pessoa uuid, p_email text)
returns void language plpgsql security definer set search_path = public, auth as $$
declare v_email text := lower(trim(coalesce(p_email, ''))); v_auth uuid; v_nome text; v_antigo text;
begin
  if not public.eh_admin() then raise exception 'SO_ADMIN'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'EMAIL_INVALIDO'; end if;
  select auth_id, nome, email into v_auth, v_nome, v_antigo from public.pessoas where id = p_pessoa;
  if v_nome is null then raise exception 'PESSOA_NAO_ENCONTRADA'; end if;
  if v_email = v_antigo then return; end if;
  if exists (select 1 from public.pessoas where lower(email) = v_email and id <> p_pessoa) then raise exception 'EMAIL_JA_USADO'; end if;
  if exists (select 1 from auth.users where lower(email) = v_email and id is distinct from v_auth) then raise exception 'EMAIL_JA_USADO'; end if;

  if v_auth is not null then
    update auth.users set email = v_email, email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now() where id = v_auth;
    update auth.identities set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(v_email)), updated_at = now()
     where user_id = v_auth and provider = 'email';
  end if;
  update public.pessoas set email = v_email where id = p_pessoa;  -- o histórico registra a troca (audita_pessoa)
end $$;
revoke execute on function public.trocar_email(uuid, text) from public, anon;
grant execute on function public.trocar_email(uuid, text) to authenticated;

create or replace function public.ultima_atualizacao(p_mes date)
returns table (unidade text, ate date, em timestamptz)
language sql stable security definer set search_path = public as $$
  select i.unidade,
         max(case when i.periodo ~ ' a \d\d/\d\d/\d{4}$' then to_date(split_part(i.periodo, ' a ', 2), 'DD/MM/YYYY') end),
         max(i.em)
    from public.importacoes i
   where i.mes = p_mes and i.tipo = 'faturado'
     and public.minha_pessoa() is not null
     and (public.eh_leitor() or public.mes_visivel(p_mes))
   group by i.unidade
$$;
revoke execute on function public.ultima_atualizacao(date) from public, anon;
grant execute on function public.ultima_atualizacao(date) to authenticated;
