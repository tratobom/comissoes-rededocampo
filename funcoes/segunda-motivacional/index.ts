// =====================================================================
// Função "segunda-motivacional" — e-mail motivacional de toda segunda, 7h.
// Quem chama:
//  • o agendamento do banco (pg_cron), com a chave interna "x-cron" (Vault "aniversario_cron");
//  • o administrador pelo sistema (login), só para {previa:true} ou {teste:true} (manda só para ele).
// Usa a conta do Brevo (Secrets BREVO_API_KEY, REMETENTE_EMAIL, REMETENTE_NOME).
// Não manda duas vezes na mesma semana para a mesma pessoa (tabela "envios", tipo "segunda").
// A frase muda toda semana (52 frases = um ano sem repetir).
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

const SITE = 'https://tratobom.github.io/comissoes-rededocampo/';
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', ...CORS } });
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

// [frase, autor ('' = sem autor)]
const FRASES: [string, string][] = [
  ['Toda grande colheita começa com uma semente plantada com vontade.', ''],
  ['Quem planta com cuidado, colhe com alegria.', 'Ditado popular'],
  ['Devagar se vai ao longe. Mas quem não sai do lugar não chega a lugar nenhum.', ''],
  ['O cliente não lembra só do preço. Ele lembra de como foi atendido.', ''],
  ['Uma semana boa começa com uma segunda bem feita.', ''],
  ['Água mole em pedra dura, tanto bate até que fura.', 'Ditado popular'],
  ['Não espere o momento perfeito. Faça o momento ficar bom.', ''],
  ['Pequenos passos todo dia levam mais longe do que um salto de vez em quando.', ''],
  ['Quem tem amigos tem tudo. E cliente bem atendido vira amigo.', ''],
  ['O sucesso é a soma de pequenos esforços repetidos dia após dia.', 'Robert Collier'],
  ['Sorriso no balcão também vende.', ''],
  ['A terra dá de volta tudo o que a gente coloca nela. O trabalho também.', ''],
  ['Faça hoje o que o você de amanhã vai agradecer.', ''],
  ['Um time unido carrega qualquer peso.', ''],
  ['Quem conhece bem o produto vende com confiança.', ''],
  ['Cada "não" deixa você mais perto do próximo "sim".', ''],
  ['Depois da chuva vem o sol. E depois do sol, a colheita.', ''],
  ['O segredo de ir para a frente é começar.', 'Mark Twain'],
  ['Atender bem é plantar a próxima venda.', ''],
  ['Ninguém faz nada grande sozinho. Conte com o time e o time conta com você.', ''],
  ['Disciplina é escolher entre o que você quer agora e o que você quer mais.', ''],
  ['De grão em grão, a galinha enche o papo.', 'Ditado popular'],
  ['Hoje é um ótimo dia para bater a meta.', ''],
  ['Escutar o cliente é metade da venda.', ''],
  ['A persistência é o caminho do êxito.', 'Charles Chaplin'],
  ['Quem trabalha com gosto não cansa à toa.', ''],
  ['Faça do jeito certo, mesmo quando ninguém está olhando.', ''],
  ['O campo ensina: tudo tem seu tempo, mas nada cresce sem cuidado.', ''],
  ['Uma boa indicação de produto vale mais do que mil propagandas.', ''],
  ['Comece onde você está. Use o que você tem. Faça o que você pode.', 'Arthur Ashe'],
  ['Cliente satisfeito volta e ainda traz o vizinho.', ''],
  ['Seja a razão de alguém sair da loja sorrindo hoje.', ''],
  ['Organização hoje é tranquilidade amanhã.', ''],
  ['Quem semeia vento colhe tempestade. Quem semeia trabalho colhe resultado.', ''],
  ['A melhor hora para começar foi ontem. A segunda melhor é agora.', ''],
  ['Gentileza gera gentileza.', 'Profeta Gentileza'],
  ['Meta grande se bate um dia de cada vez.', ''],
  ['Aprender algo novo por semana faz diferença no fim do ano.', ''],
  ['Confiança se conquista no detalhe.', ''],
  ['Mar calmo nunca fez bom marinheiro.', 'Ditado popular'],
  ['Sua energia de segunda contagia a semana inteira da equipe.', ''],
  ['Fazer o simples bem feito é o que separa o bom do ótimo.', ''],
  ['O produtor confia em quem entende o campo. Mostre que você entende.', ''],
  ['Não conte os dias. Faça os dias contarem.', 'Muhammad Ali'],
  ['Quem ajuda o colega também cresce.', ''],
  ['Um passo de cada vez ainda é andar para a frente.', ''],
  ['Prometa só o que pode cumprir e cumpra tudo o que prometer.', ''],
  ['Raiz forte aguenta qualquer vento.', ''],
  ['O esforço de hoje é o resultado de amanhã.', ''],
  ['Pergunte, ofereça, sugira: o cliente agradece quem pensa nele.', ''],
  ['Trabalho em equipe divide a tarefa e multiplica o sucesso.', ''],
  ['Termine a semana orgulhoso do que você começou hoje.', ''],
];
const ASSUNTOS = ['Bom dia, {n}! Bora começar a semana 🌱', '{n}, sua frase da semana chegou ☀️', 'Boa semana, {n}! 💪', '{n}, segunda-feira é dia de plantar 🌾', 'Bom dia, {n}! Uma frase para animar a semana', '{n}, vamos com tudo nesta semana! 🚜'];
const DICAS = [
  'Antes de abrir a loja, dê uma olhada na Consulta de preços para conferir o que está em falta.',
  'Ofereça um produto complementar: quem leva ração muitas vezes precisa de vermífugo ou sal mineral.',
  'Chame o cliente pelo nome. Faz toda a diferença.',
  'Abra o sistema logo cedo: no seu painel aparece a sua meta de hoje, já calculada para você bater a meta do mês.',
  'Se não tiver o produto, ofereça um parecido ou anote para avisar quando chegar.',
  'Mantenha o balcão e as prateleiras organizados: o cliente compra mais quando encontra fácil.',
  'Tirou uma dúvida difícil de um cliente? Compartilhe com o time.',
  'Entre no sistema todo dia: assim você acompanha suas vendas e sobe no ranking de acessos.',
];

function semanaDe(d: Date) { // nº de semanas desde 05/01/2026 (uma segunda)
  return Math.floor((d.getTime() - new Date('2026-01-05T00:00:00-03:00').getTime()) / (7 * 864e5));
}
export function emailSegunda(nome: string, w: number) {
  const i = ((w % FRASES.length) + FRASES.length) % FRASES.length;
  const [frase, autor] = FRASES[i], dica = DICAS[((w % DICAS.length) + DICAS.length) % DICAS.length];
  const F = 'font-family:Barlow,Arial,Helvetica,sans-serif', FC = "font-family:'Barlow Condensed','Arial Narrow',Arial,sans-serif";
  const n = esc(nome);
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Boa semana, ${n}!</title></head>
<body style="margin:0;padding:0;background:#F6F4EE">
<div style="display:none;max-height:0;overflow:hidden">${esc(frase)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F4EE"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td style="background:#0B3D22;border-radius:18px 18px 0 0;padding:24px 24px 30px" align="center">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#ffffff;border-radius:14px;padding:10px 18px"><img src="${SITE}logo.png" width="170" alt="Rede do Campo · Trato Bom" style="display:block;width:170px;height:auto;border:0"></td></tr></table>
<div style="font-size:52px;line-height:1.1;margin:20px 0 4px">☀️</div>
<div style="${FC};color:#B9C82C;font-size:14px;letter-spacing:3px;text-transform:uppercase;font-weight:600">Frase da semana</div>
<h1 style="${FC};margin:8px 0 0;color:#ffffff;font-size:36px;line-height:1.1;font-weight:700">Bom dia, <span style="color:#F2C230">${n}!</span></h1>
</td></tr>
<tr><td style="background:#ffffff;border:1px solid #E7E2D6;border-top:0;padding:28px 26px 8px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="background:#F3F8EF;border-left:5px solid #2E9E3E;border-radius:12px;padding:20px 22px">
<div style="${FC};font-size:26px;line-height:1.25;color:#0B3D22;font-weight:700">“${esc(frase)}”</div>
${autor ? `<div style="${F};margin-top:8px;font-size:14px;color:#6B6358">— ${esc(autor)}</div>` : ''}
</td></tr></table>
<p style="${F};margin:22px 0 0;font-size:17px;line-height:1.6;color:#2B2620">Começou mais uma semana e a gente conta com você! Obrigado por todo o esforço e pelo cuidado com cada cliente. 🌱</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 6px"><tr><td style="background:#FCF3C4;border-radius:14px;padding:16px 20px">
<div style="${FC};font-size:15px;letter-spacing:2px;text-transform:uppercase;color:#5C4A00;font-weight:700">💡 Dica da semana</div>
<div style="${F};margin-top:6px;font-size:16px;line-height:1.5;color:#3B2F00">${esc(dica)}</div>
</td></tr></table>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 8px"><tr><td style="background:#0B3D22;border-radius:12px"><a href="${SITE}" style="${F};display:inline-block;padding:14px 26px;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px">Abrir o sistema</a></td></tr></table>
</td></tr>
<tr><td style="background:#ffffff;border:1px solid #E7E2D6;border-top:0;border-radius:0 0 18px 18px;padding:12px 26px 26px">
<p style="${F};margin:0;font-size:15px;line-height:1.5;color:#6B6358">Boa semana e boas vendas!<br><b style="color:#0B3D22">Equipe Rede do Campo - Trato Bom</b></p>
</td></tr>
<tr><td align="center" style="${F};padding:16px 8px;color:#6B6358;font-size:13px"><b style="color:#0B3D22">Rede do Campo - Trato Bom</b><br>Matriz Itanhandu · Filial Pouso Alto</td></tr>
</table></td></tr></table></body></html>`;
  const texto = `Bom dia, ${nome}!\n\nFrase da semana:\n"${frase}"${autor ? ` — ${autor}` : ''}\n\nComeçou mais uma semana e a gente conta com você! Obrigado por todo o esforço e pelo cuidado com cada cliente.\n\nDica da semana: ${dica}\n\nAbrir o sistema: ${SITE}\n\nBoa semana e boas vendas!\nEquipe Rede do Campo - Trato Bom`;
  const assunto = ASSUNTOS[((w % ASSUNTOS.length) + ASSUNTOS.length) % ASSUNTOS.length].replace('{n}', nome);
  return { html, texto, assunto, frase, autor };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ erro: 'METODO' }, 405);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  let body: any = {};
  try { body = await req.json(); } catch { /* vazio */ }

  // Quem está chamando: agendamento (x-cron) ou administrador logado
  const { data: seg } = await sb.rpc('segredo_aniversario');
  const ehCron = !!seg && req.headers.get('x-cron') === seg;
  let admin: { nome: string; email: string } | null = null;
  if (!ehCron) {
    const tok = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: u } = tok ? await sb.auth.getUser(tok) : { data: null as any };
    if (u?.user) { const { data: p } = await sb.from('pessoas').select('nome,email,is_admin').eq('auth_id', u.user.id).maybeSingle(); if (p?.is_admin) admin = { nome: p.nome, email: p.email }; }
    if (!admin) return json({ erro: 'NAO_AUTORIZADO' }, 401);
  }
  const w = semanaDe(new Date()) + (body?.proxima ? 1 : 0);
  if (admin && body?.previa) { const e = emailSegunda(String(body.nome || admin.nome), w); return json({ ok: true, assunto: e.assunto, frase: e.frase, autor: e.autor, html: e.html }); }

  const KEY = Deno.env.get('BREVO_API_KEY'), DE = Deno.env.get('REMETENTE_EMAIL');
  const NOME = Deno.env.get('REMETENTE_NOME') || 'Rede do Campo - Trato Bom';
  if (!KEY || !DE) return json({ erro: 'NAO_CONFIGURADO' }, 500);

  let lista: any[] = [];
  if (admin) { if (!body?.teste) return json({ erro: 'PEDIDO' }, 400); lista = [{ nome: admin.nome, email: admin.email }]; }
  else {
    const { data: cfg } = await sb.from('email_segunda_cfg').select('ativo').eq('id', 1).maybeSingle();
    if (!cfg?.ativo) return json({ ok: true, pausado: true });
    const { data, error } = await sb.rpc('destinatarios_segunda'); if (error) return json({ erro: error.message }, 500); lista = data || [];
  }
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const inicio = new Date(new Date(`${hoje}T00:00:00-03:00`).getTime() - 5 * 864e5).toISOString();
  const resultados = [];
  for (const p of lista) {
    const para = String(p.email).trim().toLowerCase();
    if (!admin) { const { count } = await sb.from('envios').select('id', { count: 'exact', head: true }).eq('tipo', 'segunda').eq('para', para).eq('ok', true).gte('em', inicio); if (count) { resultados.push({ para, ja: true }); continue; } }
    const primeiro = String(p.nome || p.nome_completo || '').trim().split(/\s+/)[0] || 'colega';
    const e = emailSegunda(primeiro, w);
    let ok = false, erro: string | null = null;
    try {
      const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': KEY, 'Content-Type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: { name: NOME, email: DE }, replyTo: { name: NOME, email: DE }, to: [{ email: para, name: p.nome_completo || p.nome }], subject: e.assunto, textContent: e.texto, htmlContent: e.html }) });
      ok = r.ok; if (!ok) erro = (await r.text()).slice(0, 300);
    } catch (x) { erro = String(x).slice(0, 300); }
    await sb.from('envios').insert({ para, assunto: e.assunto, tipo: admin ? 'segunda-teste' : 'segunda', ok, erro });
    resultados.push({ para, ok, erro });
  }
  return json({ ok: true, semana: w, enviados: resultados.filter((r: any) => r.ok).length, resultados });
});
