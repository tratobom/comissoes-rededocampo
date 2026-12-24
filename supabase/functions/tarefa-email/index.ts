// =====================================================================
// Função "tarefa-email" — avisa por e-mail quem recebeu uma tarefa.
// Quem chama: o próprio banco (gatilho nas tabelas tarefas / tarefa_modelos), com a chave
// interna "x-cron" (Vault "aniversario_cron"), no momento em que a tarefa passa a aparecer
// para a pessoa: criada já aprovada, aprovada pelo Ismael/Matheus ou passada para outra pessoa.
// Usa a conta do Brevo (Secrets BREVO_API_KEY, REMETENTE_EMAIL, REMETENTE_NOME).
// Não manda duas vezes a mesma tarefa para a mesma pessoa (tabela "envios", coluna "ref").
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

const SITE = 'https://tratobom.github.io/comissoes-rededocampo/';
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

function quando(data: string, hoje: string) {
  if (data === hoje) return 'Hoje';
  const am = new Date(new Date(hoje + 'T12:00:00Z').getTime() + 864e5).toISOString().slice(0, 10);
  if (data === am) return 'Amanhã';
  const d = new Date(data + 'T12:00:00Z');
  return `${DIAS[d.getUTCDay()].replace(/^./, (c) => c.toUpperCase())}, ${data.slice(8, 10)}/${data.slice(5, 7)}`;
}
function listaDias(d: number[]) {
  const s = [...d].sort((a, b) => a - b);
  if (s.length === 7) return 'Todos os dias';
  if (s.join() === '1,2,3,4,5') return 'De segunda a sexta';
  if (s.join() === '1,2,3,4,5,6') return 'De segunda a sábado';
  return 'Toda ' + s.map((i) => DIAS[i]).join(', ').replace(/, ([^,]*)$/, ' e $1');
}

function montar(o: { nome: string; titulo: string; descricao: string | null; quando: string; hora: string | null; urgente: boolean; pediu: string; fixa: boolean; troca: boolean }) {
  const F = 'font-family:Barlow,Arial,Helvetica,sans-serif', FC = "font-family:'Barlow Condensed','Arial Narrow',Arial,sans-serif";
  const hora = o.hora ? ` · até ${o.hora.slice(0, 5)}` : '';
  const intro = o.troca ? `${esc(o.pediu)} passou esta tarefa para você:` : o.fixa ? `${esc(o.pediu)} criou uma tarefa fixa para você:` : `${esc(o.pediu)} passou uma tarefa para você:`;
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Nova tarefa</title></head>
<body style="margin:0;padding:0;background:#F6F4EE">
<div style="display:none;max-height:0;overflow:hidden">${esc(o.titulo)} · ${esc(o.quando)}${esc(hora)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F4EE"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="background:#0B3D22;border-radius:18px 18px 0 0;padding:22px 24px" align="center">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#ffffff;border-radius:14px;padding:8px 16px"><img src="${SITE}logo.png" width="150" alt="Rede do Campo · Trato Bom" style="display:block;width:150px;height:auto;border:0"></td></tr></table>
<h1 style="${FC};margin:16px 0 0;color:#ffffff;font-size:30px;line-height:1.1;font-weight:700">📋 Nova tarefa para você</h1>
</td></tr>
<tr><td style="background:#ffffff;border:1px solid #E7E2D6;border-top:0;padding:24px 26px 8px">
<p style="${F};margin:0 0 14px;font-size:17px;line-height:1.5;color:#2B2620">Oi, ${esc(o.nome)}! ${intro}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="background:#F3F8EF;border-left:5px solid ${o.urgente ? '#D2552F' : '#2E9E3E'};border-radius:12px;padding:16px 20px">
${o.urgente ? `<div style="${F};font-size:13px;font-weight:700;color:#B23B1E;letter-spacing:1px;text-transform:uppercase;margin-bottom:4px">⚠️ Urgente</div>` : ''}
<div style="${FC};font-size:24px;line-height:1.25;color:#0B3D22;font-weight:700">${esc(o.titulo)}</div>
${o.descricao ? `<div style="${F};margin-top:8px;font-size:15px;line-height:1.5;color:#3B3428;white-space:pre-line">${esc(o.descricao)}</div>` : ''}
<div style="${F};margin-top:10px;font-size:15px;color:#2B2620"><b>📅 ${esc(o.quando)}${esc(hora)}</b></div>
</td></tr></table>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 8px"><tr><td style="background:#0B3D22;border-radius:12px"><a href="${SITE}#/tarefas" style="${F};display:inline-block;padding:14px 26px;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px">Ver minhas tarefas</a></td></tr></table>
<p style="${F};margin:6px 0 18px;font-size:14px;line-height:1.5;color:#6B6358">Quando terminar, marque como feita no sistema. Se não der para fazer, explique o motivo por lá.</p>
</td></tr>
<tr><td style="background:#ffffff;border:1px solid #E7E2D6;border-top:0;border-radius:0 0 18px 18px;padding:12px 26px 22px">
<p style="${F};margin:0;font-size:14px;color:#6B6358">Equipe <b style="color:#0B3D22">Rede do Campo - Trato Bom</b></p>
</td></tr>
</table></td></tr></table></body></html>`;
  const texto = `Oi, ${o.nome}! ${intro}\n\n${o.urgente ? 'URGENTE: ' : ''}${o.titulo}\n${o.descricao ? o.descricao + '\n' : ''}${o.quando}${hora}\n\nVer minhas tarefas: ${SITE}#/tarefas\n\nEquipe Rede do Campo - Trato Bom`;
  const assunto = `${o.urgente ? '⚠️ Urgente: ' : '📋 '}${o.titulo} (${o.quando.toLowerCase()})`;
  return { html, texto, assunto };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ erro: 'METODO' }, 405);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: seg } = await sb.rpc('segredo_aniversario');
  if (!seg || req.headers.get('x-cron') !== seg) return json({ erro: 'NAO_AUTORIZADO' }, 401);
  let b: any = {}; try { b = await req.json(); } catch { /* vazio */ }
  const fixa = b.tipo === 'modelo', id = Number(b.id);
  if (!id) return json({ erro: 'PEDIDO' }, 400);

  const { data: t } = await sb.from(fixa ? 'tarefa_modelos' : 'tarefas').select('*').eq('id', id).maybeSingle();
  if (!t || t.excluida || t.aprovacao !== 'aprovada' || (!fixa && (t.status !== 'aberta' || t.modelo))) return json({ ok: true, pulou: 'nao_vale' });
  const { data: p } = await sb.from('pessoas').select('nome,nome_completo,email,ativo').eq('id', t.responsavel).maybeSingle();
  if (!p?.ativo || !p.email) return json({ ok: true, pulou: 'sem_email' });
  const para = String(p.email).trim().toLowerCase();
  const ref = `${fixa ? 'modelo' : 'tarefa'}:${id}:${t.responsavel}`;
  const { count } = await sb.from('envios').select('id', { count: 'exact', head: true }).eq('ref', ref).eq('ok', true);
  if (count) return json({ ok: true, pulou: 'ja_enviado' });

  const { data: c } = await sb.from('pessoas').select('nome').eq('id', b.por || t.criado_por).maybeSingle();
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const e = montar({ nome: String(p.nome || '').split(/\s+/)[0] || 'colega', titulo: t.titulo, descricao: t.descricao, urgente: !!t.urgente, hora: t.hora_limite,
    quando: fixa ? listaDias(t.dias || []) : quando(t.data, hoje), pediu: c?.nome || 'A gerência', fixa, troca: !!b.troca });

  const KEY = Deno.env.get('BREVO_API_KEY'), DE = Deno.env.get('REMETENTE_EMAIL');
  const NOME = Deno.env.get('REMETENTE_NOME') || 'Rede do Campo - Trato Bom';
  if (!KEY || !DE) return json({ erro: 'NAO_CONFIGURADO' }, 500);
  let ok = false, erro: string | null = null;
  try {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': KEY, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: NOME, email: DE }, replyTo: { name: NOME, email: DE }, to: [{ email: para, name: p.nome_completo || p.nome }], subject: e.assunto, textContent: e.texto, htmlContent: e.html }) });
    ok = r.ok; if (!ok) erro = (await r.text()).slice(0, 300);
  } catch (x) { erro = String(x).slice(0, 300); }
  await sb.from('envios').insert({ para, assunto: e.assunto, tipo: 'tarefa', ok, erro, ref });
  return json({ ok, erro });
});
