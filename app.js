/* Rede do Campo · Sistema de Comissões — versão 1 */
(function () {
'use strict';
const CFG = window.APP_CONFIG || {};
const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY);
const $app = document.getElementById('app');
const S = { session: null, me: null, mes: null, unidades: [] };
// link de e-mail (recuperar senha / confirmar) que voltou com erro: vencido ou já usado
try { const h = new URLSearchParams(location.hash.replace(/^#/, '') + '&' + location.search.replace(/^\?/, '')); const ec = h.get('error_code') || h.get('error');
  if (ec) { S.linkErro = /expired|invalid|access_denied/i.test(ec + ' ' + (h.get('error_description') || '')) ? 'Esse link já venceu ou já foi usado. Clique em "Esqueci minha senha" UMA vez e abra só o e-mail mais recente (veja também a caixa de spam).' : 'Não deu certo abrir o link: ' + (h.get('error_description') || ec); history.replaceState(null, '', location.pathname); } } catch (e) {}

/* ---------------- utilidades ---------------- */
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const brl = (n) => 'R$ ' + fmt.format(Number(n) || 0);
const num2 = (n) => (n == null || n === '' ? '' : fmt.format(Number(n)));
function parseNum(s) {
  if (s == null) return null;
  s = String(s).trim().replace(/[R$\s]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // "330.000" = trezentos e trinta mil
  const n = Number(s);
  return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
}
const pctN = (v, m) => (v != null && v !== '' && m > 0 ? (v / m) * 100 : null);
const chipPct = (p) => (p == null ? '<span class="chip cinza">—</span>' : `<span class="chip ${p >= 100 ? 'ok' : 'al'}">${Math.round(p)}%</span>`);
const barra = (p) => `<div class="barra ${p != null && p < 100 ? 'baixo' : ''}"><i style="width:${Math.max(0, Math.min(100, p || 0))}%"></i></div>`;
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const mesLabel = (m) => { const [y, mo] = m.split('-'); return MESES[+mo - 1].replace(/^./, (c) => c.toUpperCase()) + '/' + y; };
const mesCurto = (m) => { const [y, mo] = m.split('-'); return MESES[+mo - 1].slice(0, 3) + '/' + y; };
function addMes(m, d) { const [y, mo] = m.split('-').map(Number); const dt = new Date(Date.UTC(y, mo - 1 + d, 1)); return dt.toISOString().slice(0, 10); }
function mesAtual() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; }
function fimMes(m) { return addMes(m, 1) > m ? new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10) : m; }
function quintoDiaUtil(m) { // 5º dia útil do mês seguinte (seg–sex; feriados: ajustar manualmente)
  const [y, mo] = addMes(m, 1).split('-').map(Number); let d = 1, c = 0;
  while (true) { const dt = new Date(Date.UTC(y, mo - 1, d)); const w = dt.getUTCDay(); if (w > 0 && w < 6) { c++; if (c === 5) return dt.toISOString().slice(0, 10); } d++; }
}
const dataBR = (d) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '—');
const nomeUnid = (id) => (S.unidades.find((u) => u.id === id) || {}).nome || '—';
const curtoUnid = (id) => (id === 'ita' ? 'Itanhandu' : id === 'pa' ? 'Pouso Alto' : '—');
function toast(msg, ms = 2600) { const t = document.getElementById('toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(t._h); t._h = setTimeout(() => (t.style.display = 'none'), ms); }
function erro(e) { console.error(e); toast('Erro: ' + (e && (e.message || e.error_description) || e), 5000); }
async function q(p) { const { data, error } = await p; if (error) throw error; return data; }
try { const m = localStorage.getItem('mes'); if (m && /^\d{4}-\d{2}-01$/.test(m)) S.mes = m; } catch (e) {}
if (!S.mes) S.mes = mesAtual();
function setMes(m) { S.mes = m; try { localStorage.setItem('mes', m); } catch (e) {} render(); }

const I = {
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>', plus: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 010 6.8M18 14.8c2 .7 3.2 2.5 3.5 5.2"/>',
  shop: '<path d="M3 9l1.5-5h15L21 9"/><path d="M3 9h18v2a3 3 0 01-6 0 3 3 0 01-6 0 3 3 0 01-6 0V9z"/><path d="M5 13v7h14v-7"/>', coin: '<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2"/>',
  logout: '<path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/>', lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>', target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>', plus: '<path d="M12 5v14M5 12h14"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2V17h5v-1.1c0-.8.4-1.5 1-2A6 6 0 0012 3z"/>',
  tag: '<path d="M3 12V4a1 1 0 011-1h8l9 9-9 9-9-9z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  box: '<path d="M3 8l9-5 9 5v8l-9 5-9-5V8z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  bell: '<path d="M6 16V11a6 6 0 0112 0v5l2 2H4l2-2z"/><path d="M10 20a2 2 0 004 0"/>', down: '<path d="m6 9 6 6 6-6"/>', pin: '<path d="M9 3h6l-1 6 4 4H6l4-4-1-6z"/><path d="M12 13v8"/>',
  chat: '<path d="M4 5h16v11H9l-5 4V5z"/><path d="M8 9h8M8 12h5"/>',
  clip: '<path d="M20 11.5l-8.2 8.2a5 5 0 01-7.1-7.1l8.5-8.5a3.3 3.3 0 014.7 4.7l-8.5 8.5a1.7 1.7 0 01-2.4-2.4l7.8-7.8"/>', doc: '<path d="M6 3h8l4 4v14H6V3z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>',
  truck: '<path d="M2 6h12v10H2zM14 10h4l4 3v3h-8z"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>', back: '<path d="M15 6l-6 6 6 6"/>',
};
const ic = (n, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n] || ''}</svg>`;

/* ---------------- dados ---------------- */
const D = {
  async unidades() { if (!S.unidades.length) S.unidades = await q(sb.from('unidades').select('*').order('id')); return S.unidades; },
  pessoas: () => q(sb.from('pessoas').select('*').order('nome')),
  lanc: (mes) => q(sb.from('lancamentos').select('*').eq('mes', mes)),
  lancMeses: (meses) => q(sb.from('lancamentos').select('*').in('mes', meses)),
  meus: (pid) => q(sb.from('lancamentos').select('*').eq('pessoa', pid || S.me.id).lte('mes', S.mes).order('mes', { ascending: false }).limit(12)),
  lancPeriodo: (de, ate) => q(sb.from('lancamentos').select('*').gte('mes', de).lte('mes', ate)),
  metasLojaPeriodo: (de, ate) => q(sb.from('metas_loja').select('*').gte('mes', de).lte('mes', ate)),
  mesesPeriodo: (de, ate) => q(sb.from('meses').select('*').gte('mes', de).lte('mes', ate)),
  async mes(mes) { const r = await q(sb.from('meses').select('*').eq('mes', mes)); return r[0] || { mes, status: 'aberto', prazo: null, versao: 1 }; },
  metasLoja: (mes) => q(sb.from('metas_loja').select('*').eq('mes', mes)),
  resumo: (mes) => q(sb.rpc('resumo_unidades', { p_mes: mes })),
  geral: (mes) => q(sb.rpc('comissao_geral', { p_mes: mes })),
  pagamentos: (mes) => q(sb.from('pagamentos').select('*').eq('mes', mes)),
  avisos: () => q(sb.from('avisos').select('*').order('criado_em', { ascending: false }).limit(60)),
  lidos: (pid) => q(sb.from('avisos_lidos').select('*').eq('pessoa', pid)),
  alteracoes: () => q(sb.from('alteracoes').select('*').order('em', { ascending: false }).limit(15)),
};
// média dos últimos 3 meses fechados/lançados antes de "mes", usando só os meses que existem
function medias(hist, mes) {
  const prev = [addMes(mes, -1), addMes(mes, -2), addMes(mes, -3)]; const out = {};
  for (const l of hist) { if (!prev.includes(l.mes) || l.vendido == null) continue; (out[l.pessoa] = out[l.pessoa] || []).push(Number(l.vendido)); }
  const r = {}; for (const k in out) r[k] = { media: out[k].reduce((a, b) => a + b, 0) / out[k].length, meses: out[k].length }; return r;
}
const ativoNoMes = (p, mes) => p.ativo && (!p.inicio || p.inicio <= fimMes(mes));
// "comissionado" = vendedor com meta e comissão. Quem "vende, mas não é comissionado"
// (sem_comissao) só soma no total da loja: sem meta, sem comissão, fora do ranking.
const comissionado = (p) => !!p.is_vendedor && !p.sem_comissao;
const chipSemCom = '<span class="chip cinza" title="Vende, mas não é comissionado">sem comissão</span>';
/* ---------------- Contas a pagar (relatório "contas a pagar" do Órix, mesmo formato do receber) ----------------
   Importar de novo substitui a lista da loja: o que sumiu = pago (o banco dá a baixa).
   "Marcar como pago" aqui: sai da lista na hora e fica aguardando a baixa no Órix.
   Dados de pagamento do fornecedor (Pix, banco, observação) digitados aqui, uma vez por fornecedor. */
const CP_FORMAS = ['Pix', 'Boleto', 'Transferência', 'Dinheiro', 'Cheque', 'Sangria do caixa', 'Cartão', 'Outro'];
const cnpjFmt = (s) => { const d = String(s || '').replace(/\D/g, ''); if (!d || /^0+$/.test(d)) return '';
  return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d.length === 11 ? d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') : String(s).trim(); };
const categoriaCurta = (c) => String(c || '').replace(/^\d+\s*-\s*/, '').replace(/Forncedores/, 'Fornecedores').trim();

function pagarDoArquivo(linhas) {
  const ih = linhas.findIndex((r) => String(r.L || '').trim() === 'Nome' && String(r.I || '').trim() === 'Vencimento' && String(r.K || '').trim() === 'Saldo');
  if (ih < 0) throw new Error('Este arquivo não parece o relatório de contas a pagar do Órix (não achei as colunas Nome, Vencimento e Saldo).');
  const out = [], vistos = new Set(); let zerados = 0;
  for (const r of linhas.slice(ih + 1)) {
    const venc = xlsData(r.I); if (!venc) continue;
    const saldo = Math.round(Number(r.K || 0) * 100) / 100; if (!saldo) { zerados++; continue; }
    const base = [r.D, r.E, r.F, r.G, r.M].map((x) => String(x || '').trim()).join('|'); let chave = base; for (let k = 2; vistos.has(chave); k++) chave = base + '#' + k; vistos.add(chave);
    let forn = String(r.L || '').trim(); if (!forn || /^0+$/.test(forn)) forn = String(r.AA || '').trim() || 'Sem nome';
    const cod = String(r.M || '').trim(); const n = (v) => (v !== undefined && v !== '' ? Math.round(Number(v) * 100) / 100 : null);
    out.push({ chave, especie: String(r.D || '').trim(), serie: String(r.E || '').trim(), numero: semZeros(r.F), parcela: String(r.G || '').trim(),
      nota: semZeros(r.Q) !== '0' && r.Q ? semZeros(r.Q) : semZeros(r.F), fornecedor_cod: cod && !/^0+$/.test(cod) ? cod : forn, fornecedor: forn,
      cnpj: cnpjFmt(r.N) || null, emissao: xlsData(r.H), vencimento: venc, saldo, saldo_juros: n(r.AO), valor_original: n(r.Y),
      categoria: String(r.AR || '').trim() || null, historico: [r.AA, r.AB].map((x) => String(x || '').trim()).filter(Boolean).join(' ') || null });
  }
  return { titulos: out, zerados };
}

const CP_PER = [['vencidos', 'Vencidos'], ['hoje', 'Hoje'], ['amanha', 'Amanhã'], ['semana', 'Próx. 7 dias'], ['mes', 'Até o fim do mês'], ['proximo', 'Próximo mês'], ['antigos', 'Antigos (+1 ano)'], ['todos', 'Todos em aberto']];
function cpFaixa(per) { const h = hojeISO(), ano = addDiaISO(h, -365); return per === 'vencidos' ? [ano, addDiaISO(h, -1)] : per === 'antigos' ? [null, addDiaISO(ano, -1)] : rcFaixa(per); }

async function vContasPagar() {
  await D.unidades();
  const F = S._cpf || (S._cpf = { u: '', per: 'semana', cat: '', busca: '', aba: 'abertos', mais: 0 });
  const [tit, forn, imps] = await Promise.all([
    lerTudo(() => { let qb = sb.from('pagar_titulos').select('id,unidade,especie,serie,numero,parcela,nota,fornecedor_cod,fornecedor,cnpj,emissao,vencimento,saldo,saldo_juros,valor_original,categoria,historico,pago_em,pago_como,pago_obs').eq('aberto', true).order('vencimento'); return F.u ? qb.eq('unidade', F.u) : qb; }),
    lerTudo(() => sb.from('fornecedores_pagto').select('unidade,codigo,pix,banco,obs')),
    q(sb.from('pagar_importacoes').select('unidade,em,titulos,total,pagos,valor_pago').order('em', { ascending: false }).limit(40))]);
  const FP = {}; forn.forEach((f) => (FP[f.unidade + '|' + f.codigo] = f));
  const ultImp = {}; imps.forEach((i) => { if (!ultImp[i.unidade]) ultImp[i.unidade] = i; });
  const hoje = hojeISO(), amanha = addDiaISO(hoje, 1), pode = podeEditarRc();
  const marcados = tit.filter((t) => t.pago_em), abertos = tit.filter((t) => !t.pago_em);
  const pos = abertos.filter((t) => Number(t.saldo) > 0), creditos = abertos.filter((t) => Number(t.saldo) < 0);
  const soma = (l) => l.reduce((a, t) => a + Number(t.saldo), 0);
  const dentro = (t, [de, ate]) => (!de || t.vencimento >= de) && (!ate || t.vencimento <= ate);
  const kpi = (per) => { const l = pos.filter((t) => dentro(t, cpFaixa(per))); return { n: l.length, v: soma(l), f: new Set(l.map((t) => t.unidade + '|' + t.fornecedor_cod)).size }; };
  const cats = [...new Set(pos.map((t) => t.categoria).filter(Boolean))].sort();
  const busca = F.busca.trim().toLowerCase();
  const lista = pos.filter((t) => dentro(t, cpFaixa(F.per)) && (!F.cat || t.categoria === F.cat)
    && (!busca || t.fornecedor.toLowerCase().includes(busca) || String(t.nota).includes(busca) || String(t.numero).includes(busca) || String(t.historico || '').toLowerCase().includes(busca)));
  const porDia = ['hoje', 'amanha', 'semana', 'mes', 'proximo'].includes(F.per);
  const G = new Map(); lista.forEach((t) => { const k = (porDia ? t.vencimento + '#' : '') + t.unidade + '|' + t.fornecedor_cod;
    if (!G.has(k)) G.set(k, { k, fk: t.unidade + '|' + t.fornecedor_cod, unidade: t.unidade, cod: t.fornecedor_cod, fornecedor: t.fornecedor, cnpj: t.cnpj, dia: porDia ? t.vencimento : null, ts: [] }); G.get(k).ts.push(t); });
  const grupos = [...G.values()].map((g) => ({ ...g, total: soma(g.ts) }));
  if (porDia) grupos.sort((a, b) => a.dia.localeCompare(b.dia) || b.total - a.total); else grupos.sort((a, b) => b.total - a.total);
  const LIM = 120 + F.mais * 120; const vis = grupos.slice(0, LIM);
  const atrasoDias = (d) => Math.round((Date.parse(hoje) - Date.parse(d)) / 86400000);
  const docT = (t) => `${/^(TM|NF)$/.test(t.especie || '') || t.nota ? 'Nota' : 'Título'} <b>${esc(t.nota || t.numero)}</b>${t.parcela && !/^0*1$/.test(t.parcela) ? ` · parc. ${esc(semZeros(t.parcela))}` : ''}`;
  const linhaT = (t, gi) => { const venc = t.vencimento < hoje ? `<span class="rc-atr">venc. ${dataBR(t.vencimento)} · ${atrasoDias(t.vencimento)} dia${atrasoDias(t.vencimento) > 1 ? 's' : ''}</span>` : t.vencimento === hoje ? '<b class="rc-hoje">vence hoje</b>' : t.vencimento === amanha ? '<b>vence amanhã</b>' : `venc. ${dataBR(t.vencimento)}`;
    return `<label class="rc-t cp-t">${pode ? `<input type="checkbox" data-sel="${gi}" value="${t.id}" checked>` : ''}<span>${docT(t)} · ${venc}${t.categoria && !/^21001/.test(t.categoria) ? ` · <small class="chip cinza">${esc(categoriaCurta(t.categoria))}</small>` : ''}${t.historico ? `<small class="cp-hist">${esc(t.historico)}</small>` : ''}</span><b>${brl(t.saldo)}</b></label>`; };
  const dadosF = (fp) => (fp ? `<div class="cp-dados">${fp.pix ? `<span><b>Pix:</b> ${esc(fp.pix)} <button class="lnk" data-cpix="${esc(fp.pix)}">copiar</button></span>` : ''}${fp.banco ? `<span><b>Banco:</b> ${esc(fp.banco)}</span>` : ''}${fp.obs ? `<span><b>Obs.:</b> ${esc(fp.obs)}</span>` : ''}</div>` : '');
  let ultDia = '';
  const cards = vis.map((g, i) => { const fp = FP[g.fk]; let cab = '';
    if (porDia && g.dia !== ultDia) { ultDia = g.dia; const doDia = grupos.filter((x) => x.dia === g.dia); cab = `<div class="rc-dia"><span>${g.dia === hoje ? 'Hoje · ' : g.dia === amanha ? 'Amanhã · ' : ''}${new Date(g.dia + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }).replace(/^./, (c) => c.toUpperCase())}</span><b>${brl(doDia.reduce((a, x) => a + x.total, 0))}</b></div>`; }
    return `${cab}<div class="rc-cli" data-g="${i}"><div class="rc-cab"><div class="rc-nome"><b>${esc(tituloCase(g.fornecedor))}</b><span class="rc-info">${F.u ? '' : curtoUnid(g.unidade) + ' · '}${g.cnpj ? 'CNPJ/CPF ' + esc(g.cnpj) : 'sem CNPJ'}${pode ? ` · <button class="lnk" data-df="${i}">${fp ? 'editar dados de pagamento' : '+ Pix / banco'}</button>` : ''}</span></div>
<div class="rc-tot"><b>${brl(g.total)}</b><small>${g.ts.length} título${g.ts.length > 1 ? 's' : ''}</small></div></div>${dadosF(fp)}
${g.ts.slice(0, 5).map((t) => linhaT(t, i)).join('')}${g.ts.length > 5 ? `<details class="rc-mais"><summary>ver os outros ${g.ts.length - 5} títulos</summary>${g.ts.slice(5).map((t) => linhaT(t, i)).join('')}</details>` : ''}
${pode ? `<div class="rc-acoes"><button class="btn" data-pg="${i}" style="min-height:36px">${ic('check', 16)} Marcar como pago</button></div>` : ''}</div>`; }).join('');
  const K = Object.fromEntries(['vencidos', 'hoje', 'amanha', 'semana', 'mes', 'antigos'].map((p) => [p, kpi(p)]));
  const cardK = (per, rot, cls) => `<button class="rc-k ${cls}${F.per === per ? ' on' : ''}" data-per="${per}"><small>${rot}</small><b>${brl(K[per].v)}</b><span>${K[per].f} fornecedor${K[per].f === 1 ? '' : 'es'} · ${K[per].n} título${K[per].n === 1 ? '' : 's'}</span></button>`;
  const infoImp = S.unidades.map((u) => { const i = ultImp[u.id]; return `<span><b>${curtoUnid(u.id)}:</b> ${i ? `atualizado em ${new Date(i.em).toLocaleDateString('pt-BR')} às ${new Date(i.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : 'ainda não importado'}</span>`; }).join(' · ');
  // aba Pagos: marcados aqui (aguardando o Órix) + baixas das importações (60 dias)
  let pagosHTML = '';
  if (F.aba === 'pagos') {
    const desde = addDiaISO(hoje, -60);
    const bx = await lerTudo(() => { let qb = sb.from('pagar_baixas').select('em,valor,tipo,unidade,pagar_titulos(fornecedor,nota,numero,parcela,vencimento,especie,pago_como)').gte('em', desde).order('em', { ascending: false }); return F.u ? qb.eq('unidade', F.u) : qb; });
    const dias = {}; bx.forEach((b) => (dias[b.em] = dias[b.em] || []).push(b));
    pagosHTML = `${marcados.length ? `<h2 style="font-size:21px">Marcados como pagos aqui · aguardando baixa no Órix</h2><small style="color:var(--suave)">Somem desta lista quando o título sair do relatório do Órix na próxima importação.</small>
${marcados.map((t) => `<div class="rc-t" style="padding:8px 4px"><span><b>${esc(tituloCase(t.fornecedor))}</b> · ${docT(t)} · venc. ${dataBR(t.vencimento)}${F.u ? '' : ' · ' + curtoUnid(t.unidade)}<small class="cp-hist">Pago em ${dataBR(t.pago_em)} · ${esc(t.pago_como || '')}${t.pago_obs ? ' · ' + esc(t.pago_obs) : ''}${pode ? ` · <button class="lnk" data-desf="${t.id}">desfazer</button>` : ''}</small></span><b style="color:var(--ok-fg)">${brl(t.saldo)}</b></div>`).join('')}
<div style="height:18px"></div>` : ''}<h2 style="font-size:21px">Baixados no Órix (últimos 60 dias)</h2>
${Object.keys(dias).sort().reverse().map((d) => `<div class="rc-dia"><span>${new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }).replace(/^./, (c) => c.toUpperCase())} · ${dias[d].length} baixa${dias[d].length > 1 ? 's' : ''}</span><b>${brl(dias[d].reduce((a, b) => a + Number(b.valor), 0))}</b></div>
${dias[d].map((b) => { const t = b.pagar_titulos || {}; return `<div class="rc-t" style="padding:8px 4px"><span><b>${esc(tituloCase(t.fornecedor || ''))}</b> · ${esc(t.nota || t.numero || '')}${t.parcela && !/^0*1$/.test(t.parcela) ? ' · parc. ' + esc(semZeros(t.parcela)) : ''} · venc. ${dataBR(t.vencimento)}${F.u ? '' : ' · ' + curtoUnid(b.unidade)}${t.pago_como ? ' · ' + esc(t.pago_como) : ''} ${b.tipo === 'parcial' ? '<span class="chip sol">parcial</span>' : ''}</span><b style="color:var(--ok-fg)">${brl(b.valor)}</b></div>`; }).join('')}`).join('')
      || '<div class="vazio" style="padding:18px 0;color:var(--suave)">Nenhuma baixa ainda. Aparecem quando você importa o relatório de novo e um título sumiu da lista (foi pago no Órix) ou o saldo diminuiu.</div>'}`;
  }
  shell('contas', `${topo('Contas a pagar', 'Títulos em aberto do Órix com tudo para pagar: vencimento, fornecedor, CNPJ, Pix e observações', `${pode ? `<button class="btn" id="cp-imp">${ic('plus', 18)} Importar relatório</button>` : ''}<button class="btn sec" id="cp-xls">${ic('print', 18)} Baixar Excel</button>`, false)}
<div id="cp-imp-box"></div>
<div class="rc-upd">${ic('clock', 16)}<div>${infoImp}</div></div>
<div class="abas" role="tablist" style="margin:0 0 14px"><button role="tab" data-aba="abertos" class="${F.aba === 'abertos' ? 'on' : ''}">A pagar</button><button role="tab" data-aba="pagos" class="${F.aba === 'pagos' ? 'on' : ''}">Pagos${marcados.length ? ` (${marcados.length} aguardando o Órix)` : ''}</button></div>
<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px"><button class="chip-btn ${!F.u ? 'on' : ''}" data-u="">Todas as lojas</button>${S.unidades.map((u) => `<button class="chip-btn ${F.u === u.id ? 'on' : ''}" data-u="${u.id}">${curtoUnid(u.id)}</button>`).join('')}</div>
${F.aba === 'pagos' ? `<div class="card pad">${pagosHTML}</div>` : !tit.length ? `<div class="card vazio" style="padding:30px;text-align:center">${ic('info', 28)}<p><b>Nenhum título importado${F.u ? ' de ' + curtoUnid(F.u) : ''} ainda.</b><br>Tire no Órix o relatório de <b>contas a pagar</b> (títulos em aberto) de uma loja e clique em <b>Importar relatório</b>.</p></div>` : `
<div class="rc-ks">${cardK('vencidos', 'Vencido', 'al')}${cardK('hoje', 'Hoje', 'hj')}${cardK('amanha', 'Amanhã', '')}${cardK('semana', 'Próximos 7 dias', '')}${cardK('mes', 'Até o fim do mês', '')}</div>
${K.antigos.n ? `<div class="aviso laranja" style="margin-bottom:14px">${ic('info')}<div><b>${K.antigos.n} títulos vencidos há mais de 1 ano (${brl(K.antigos.v)})</b> ainda constam em aberto no Órix. Muitos devem já ter sido pagos sem baixa (ex.: "pago com sangria"). <button class="lnk" data-per="antigos">Ver a lista</button> para conferir e dar baixa no Órix. Eles não entram no total "Vencido".</div></div>` : ''}
<div class="card pad" style="margin-bottom:14px;display:flex;flex-direction:column;gap:12px">
<div style="display:flex;flex-wrap:wrap;gap:8px">${CP_PER.map(([k, l]) => `<button class="chip-btn ${F.per === k ? 'on' : ''}" data-per="${k}">${l}</button>`).join('')}</div>
<div class="hs-filtros"><label class="campo">Categoria<select class="inp" id="cp-cat"><option value="">Todas</option>${cats.map((c) => `<option value="${esc(c)}" ${F.cat === c ? 'selected' : ''}>${esc(categoriaCurta(c))}</option>`).join('')}</select></label>
<label class="campo">Procurar fornecedor, nota ou observação<input class="inp" id="cp-busca" placeholder="Nome do fornecedor, número da nota…" value="${esc(F.busca)}"></label></div></div>
<div class="card pad">
<div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:6px"><h2 style="font-size:22px">${esc((CP_PER.find((p) => p[0] === F.per) || [0, ''])[1])}</h2><b style="font-family:'Barlow Condensed';font-size:22px;color:var(--g700)">${brl(soma(lista))}</b></div>
<small style="color:var(--suave)">${grupos.length} fornecedor${grupos.length === 1 ? '' : 'es'} · ${lista.length} título${lista.length === 1 ? '' : 's'}${porDia ? ' · por dia de vencimento' : ' · do maior valor para o menor'}.${pode ? ' Depois de pagar, clique em <b>Marcar como pago</b> (desmarque os títulos que não pagou).' : ''}</small>
${cards || '<div class="vazio" style="padding:24px 0;text-align:center;color:var(--suave)">Nada para pagar neste período.</div>'}
${grupos.length > LIM ? `<div style="text-align:center;margin-top:14px"><button class="btn sec" id="cp-mais">Mostrar mais (${grupos.length - LIM} fornecedores)</button></div>` : ''}
</div>
${creditos.length ? `<details class="card pad" style="margin-top:14px"><summary style="cursor:pointer"><b>Créditos com fornecedores</b> · ${creditos.length} · ${brl(-soma(creditos))} <small style="color:var(--suave)">saldo negativo no Órix, não entra no total a pagar</small></summary>${creditos.map((t) => `<div class="rc-t"><span><b>${esc(tituloCase(t.fornecedor))}</b> · ${dataBR(t.vencimento)}${F.u ? '' : ' · ' + curtoUnid(t.unidade)}${t.historico ? ` <small class="cp-hist">${esc(t.historico)}</small>` : ''}</span><b>${brl(-t.saldo)}</b></div>`).join('')}</details>` : ''}`}`);
  const ir = (m) => { Object.assign(F, m); render(); };
  $app.querySelectorAll('[data-per]').forEach((b) => (b.onclick = () => ir({ per: b.dataset.per, mais: 0 })));
  $app.querySelectorAll('[data-u]').forEach((b) => (b.onclick = () => ir({ u: b.dataset.u, cat: '', mais: 0 })));
  $app.querySelectorAll('[data-aba]').forEach((b) => (b.onclick = () => ir({ aba: b.dataset.aba })));
  const cs = document.getElementById('cp-cat'); if (cs) cs.onchange = () => ir({ cat: cs.value, mais: 0 });
  const bu = document.getElementById('cp-busca'); if (bu) { let tm; bu.oninput = () => { clearTimeout(tm); tm = setTimeout(() => ir({ busca: bu.value, mais: 0 }), 400); }; if (F.busca) { bu.focus(); bu.setSelectionRange(bu.value.length, bu.value.length); } }
  const mm = document.getElementById('cp-mais'); if (mm) mm.onclick = () => ir({ mais: F.mais + 1 });
  $app.querySelectorAll('[data-cpix]').forEach((b) => (b.onclick = async (e) => { e.preventDefault(); try { await navigator.clipboard.writeText(b.dataset.cpix); toast('Chave Pix copiada.'); } catch (er) { window.prompt('Copie a chave Pix:', b.dataset.cpix); } }));
  // atualiza o botão com o total dos títulos marcados no cartão
  $app.querySelectorAll('[data-sel]').forEach((c) => (c.onchange = () => { const i = c.dataset.sel, g = vis[+i], b = $app.querySelector(`[data-pg="${i}"]`);
    const sel = [...$app.querySelectorAll(`[data-sel="${i}"]:checked`)].map((x) => +x.value); const v = g.ts.filter((t) => sel.includes(t.id)).reduce((a, t) => a + Number(t.saldo), 0);
    b.disabled = !sel.length; b.innerHTML = `${ic('check', 16)} ${sel.length === g.ts.length ? 'Marcar como pago' : `Marcar ${sel.length} como pago${sel.length > 1 ? 's' : ''} · ${brl(v)}`}`; }));
  $app.querySelectorAll('[data-pg]').forEach((b) => (b.onclick = () => { const g = vis[+b.dataset.pg]; const sel = [...$app.querySelectorAll(`[data-sel="${b.dataset.pg}"]:checked`)].map((x) => +x.value);
    const ts = g.ts.filter((t) => sel.includes(t.id)); if (ts.length) dialogoPago(g, ts, FP[g.fk]); }));
  $app.querySelectorAll('[data-df]').forEach((b) => (b.onclick = () => { const g = vis[+b.dataset.df]; dialogoFornecedor(g, FP[g.fk]); }));
  $app.querySelectorAll('[data-desf]').forEach((b) => (b.onclick = async () => { if (!confirm('Desfazer o pagamento? O título volta para a lista a pagar.')) return;
    try { await q(sb.rpc('desmarcar_pago', { p_id: +b.dataset.desf })); toast('Pagamento desfeito.'); render(); } catch (e) { erro(e); } }));
  document.getElementById('cp-xls').onclick = async (ev) => { const bt = ev.currentTarget; bt.disabled = true; try {
    await carregaScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'); const X = window.XLSX, wb = X.utils.book_new();
    const fonte = F.aba === 'abertos' ? lista : pos; const fp = (t) => FP[t.unidade + '|' + t.fornecedor_cod] || {};
    const ws = X.utils.aoa_to_sheet([['Loja', 'Fornecedor', 'CNPJ/CPF', 'Nota/Título', 'Parcela', 'Emissão', 'Vencimento', 'Dias de atraso', 'Saldo', 'Categoria', 'Observação (Órix)', 'Pix', 'Banco', 'Obs. de pagamento'],
      ...fonte.map((t) => [curtoUnid(t.unidade), tituloCase(t.fornecedor), t.cnpj || '', t.nota || t.numero, semZeros(t.parcela), t.emissao ? dataBR(t.emissao) : '', dataBR(t.vencimento),
        t.vencimento < hoje ? atrasoDias(t.vencimento) : 0, Number(t.saldo), categoriaCurta(t.categoria), t.historico || '', fp(t).pix || '', fp(t).banco || '', fp(t).obs || ''])]);
    ws['!cols'] = [{ wch: 11 }, { wch: 36 }, { wch: 19 }, { wch: 12 }, { wch: 8 }, { wch: 11 }, { wch: 11 }, { wch: 8 }, { wch: 12 }, { wch: 24 }, { wch: 40 }, { wch: 24 }, { wch: 24 }, { wch: 30 }];
    X.utils.book_append_sheet(wb, ws, 'Contas a pagar'); X.writeFile(wb, `contas-a-pagar-${F.aba === 'abertos' ? F.per : 'todos'}-${hoje}${F.u ? '-' + F.u : ''}.xlsx`);
  } catch (e) { erro(e); } bt.disabled = false; };
  const bi = document.getElementById('cp-imp'); if (bi) bi.onclick = () => abrirImportPagar();
}

function dialogoPago(g, ts, fp) {
  const w = document.createElement('div'); w.className = 'modal-fundo'; const v = ts.reduce((a, t) => a + Number(t.saldo), 0);
  const sug = fp && fp.pix ? 'Pix' : '';
  w.innerHTML = `<form class="modal" style="display:flex;flex-direction:column;gap:12px"><h2 style="font-size:24px">Marcar como pago</h2>
<p style="margin:0"><b>${esc(tituloCase(g.fornecedor))}</b> · ${ts.length} título${ts.length > 1 ? 's' : ''} · <b>${brl(v)}</b></p>
<div class="hs-filtros"><label class="campo">Como foi pago<select class="inp" name="como" required><option value="">Escolha…</option>${CP_FORMAS.map((f) => `<option ${f === sug ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
<label class="campo">Data do pagamento<input class="inp" type="date" name="em" value="${hojeISO()}" required></label></div>
<label class="campo">Observação (opcional)<input class="inp" name="obs" placeholder="ex.: pago pelo Jayme, comprovante no WhatsApp"></label>
<small style="color:var(--suave)">O título sai da lista a pagar agora e fica em "Pagos", aguardando a baixa no Órix. Lembre de dar a baixa lá também.</small>
<div class="acoes" style="justify-content:flex-end"><button type="button" class="btn sec" data-x>Cancelar</button><button class="btn" type="submit">${ic('check', 18)} Confirmar pagamento</button></div></form>`;
  document.body.appendChild(w); const fm = w.querySelector('form');
  w.querySelector('[data-x]').onclick = () => w.remove(); w.onclick = (e) => { if (e.target === w) w.remove(); };
  fm.onsubmit = async (e) => { e.preventDefault(); const bt = fm.querySelector('[type=submit]'); bt.disabled = true;
    try { const n = await q(sb.rpc('marcar_pago', { p_ids: ts.map((t) => t.id), p_em: fm.em.value, p_como: fm.como.value, p_obs: fm.obs.value }));
      w.remove(); toast(`${n} título${n > 1 ? 's' : ''} marcado${n > 1 ? 's' : ''} como pago${n > 1 ? 's' : ''}.`); render(); } catch (er) { erro(er); bt.disabled = false; } };
}
function dialogoFornecedor(g, fp) {
  fp = fp || {}; const w = document.createElement('div'); w.className = 'modal-fundo';
  w.innerHTML = `<form class="modal" style="display:flex;flex-direction:column;gap:12px"><h2 style="font-size:24px">Dados de pagamento</h2>
<p style="margin:0"><b>${esc(tituloCase(g.fornecedor))}</b> · ${curtoUnid(g.unidade)}${g.cnpj ? ' · ' + esc(g.cnpj) : ''}</p>
<label class="campo">Chave Pix<input class="inp" name="pix" value="${esc(fp.pix || '')}" placeholder="CNPJ, e-mail, celular ou chave aleatória"></label>
<label class="campo">Banco / agência / conta<input class="inp" name="banco" value="${esc(fp.banco || '')}" placeholder="ex.: Sicoob · ag. 1234 · cc 56789-0"></label>
<label class="campo">Observação<input class="inp" name="obs" value="${esc(fp.obs || '')}" placeholder="ex.: boleto chega por e-mail; falar com Fulano"></label>
<small style="color:var(--suave)">Fica salvo para este fornecedor nesta loja e aparece em todos os títulos dele. Deixe tudo vazio para apagar.</small>
<div class="acoes" style="justify-content:flex-end"><button type="button" class="btn sec" data-x>Cancelar</button><button class="btn" type="submit">${ic('check', 18)} Salvar</button></div></form>`;
  document.body.appendChild(w); const fm = w.querySelector('form');
  w.querySelector('[data-x]').onclick = () => w.remove(); w.onclick = (e) => { if (e.target === w) w.remove(); };
  fm.onsubmit = async (e) => { e.preventDefault(); const bt = fm.querySelector('[type=submit]'); bt.disabled = true;
    try { await q(sb.rpc('salvar_fornecedor_pagto', { p_unidade: g.unidade, p_codigo: g.cod, p_nome: g.fornecedor, p_pix: fm.pix.value, p_banco: fm.banco.value, p_obs: fm.obs.value }));
      w.remove(); toast('Dados do fornecedor salvos.'); render(); } catch (er) { erro(er); bt.disabled = false; } };
}

function abrirImportPagar() {
  const box = document.getElementById('cp-imp-box'); if (!box) return;
  box.innerHTML = `<div class="card pad" style="margin-bottom:14px;display:flex;flex-direction:column;gap:12px;border:2px solid var(--g700)"><h2 style="font-size:22px">Importar contas a pagar</h2>
<small style="color:var(--suave)">Relatório do Órix com os títulos <b>em aberto</b> de <b>uma loja</b>. A lista da loja é substituída: o que sumiu do relatório é dado como <b>pago</b>. Antes de gravar, o sistema mostra o que vai mudar.</small>
<div class="hs-filtros"><label class="campo">De qual loja é este relatório?<select class="inp" id="cpi-u"><option value="">Escolha…</option>${S.unidades.map((u) => `<option value="${u.id}">${esc(u.nome)}</option>`).join('')}</select></label>
<label class="campo">Arquivo (.xlsx)<input class="inp" type="file" id="cpi-arq" accept=".xlsx" style="padding-top:10px"></label></div>
<div id="cpi-res"></div><div class="acoes"><button class="btn sec" id="cpi-x">Cancelar</button></div></div>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const res = document.getElementById('cpi-res'); document.getElementById('cpi-x').onclick = () => (box.innerHTML = '');
  const go = async () => { const u = document.getElementById('cpi-u').value, f = document.getElementById('cpi-arq').files[0]; if (!u || !f) return;
    res.innerHTML = '<p style="color:var(--suave)">Lendo o arquivo…</p>';
    try { const L = await lerXlsx(f); if (L.some((r) => String(r.Z || '').match(/^\s*\d+\s*-\s*\S/)) && !L.some((r) => /Forn?cedores|Despesas/i.test(String(r.AR || '')))) throw new Error('Este arquivo parece o contas a RECEBER (tem vendedor nos títulos). Para ele, use a tela Contas a receber.');
      const R = pagarDoArquivo(L); if (!R.titulos.length) throw new Error('Não encontrei títulos em aberto neste arquivo.');
      const sim = await q(sb.rpc('importar_pagar', { p_unidade: u, p_arquivo: f.name, p_titulos: R.titulos, p_simular: true }));
      const muito = sim.abertos_antes > 20 && sim.pagos > sim.abertos_antes * 0.4;
      res.innerHTML = `<div class="aviso ${muito ? 'laranja' : ''}" style="margin:0">${ic('info')}<div><b>${curtoUnid(u)}: ${sim.titulos.toLocaleString('pt-BR')} títulos em aberto · ${brl(sim.total)}</b><br>
${sim.abertos_antes ? `O que muda desde a última importação: <b>${sim.novos}</b> novos · <b>${sim.pagos}</b> pagos (${brl(sim.valor_pago)}) · <b>${sim.parciais}</b> pagos em parte (${brl(sim.valor_parcial)})${sim.reabertos ? ` · <b>${sim.reabertos}</b> reabertos` : ''}.` : 'Primeira importação desta loja.'}
${R.zerados ? `<br><small>Ignorados: ${R.zerados} com saldo zero.</small>` : ''}
${muito ? `<br><b>Atenção: muitos títulos sumiram (${sim.pagos} de ${sim.abertos_antes}). Confira se escolheu a loja certa antes de gravar.</b>` : ''}</div></div>
<div class="acoes" style="margin-top:10px"><button class="btn" id="cpi-ok">${ic('check', 18)} Gravar importação</button></div>`;
      document.getElementById('cpi-ok').onclick = async (ev) => { ev.currentTarget.disabled = true;
        try { const r = await q(sb.rpc('importar_pagar', { p_unidade: u, p_arquivo: f.name, p_titulos: R.titulos, p_simular: false }));
          toast(`Importado! ${r.titulos} títulos em aberto${r.pagos ? ` · ${r.pagos} pagos` : ''}.`, 4500); S._cpf.u = u; render(); } catch (e) { erro(e); ev.currentTarget.disabled = false; } };
    } catch (e) { res.innerHTML = `<div class="aviso laranja" style="margin:0">${ic('info')}<div>${esc(e.message || String(e))}</div></div>`; } };
  const lojaPeloNome = (n) => { const l = /filial|pouso|\bpa\b/i.test(n) ? 'pa' : /matriz|itanhandu|\bita\b/i.test(n) ? 'ita' : ''; return S.unidades.some((u) => u.id === l) ? l : ''; };
  document.getElementById('cpi-u').onchange = go;
  document.getElementById('cpi-arq').onchange = () => { const f = document.getElementById('cpi-arq').files[0], l = f && lojaPeloNome(f.name); if (l) document.getElementById('cpi-u').value = l; go(); };
}
/* ---------------- Estoque e projeção de compras (relatório "giro" do Órix, uma loja por arquivo) ----------------
   Levantamento do que falta para durar N meses, somando as lojas. Precisa = venda por dia × dias − estoque (negativo conta como zero)
   − o que já foi pedido (à receber) + o que falta entregar (à faturar). Menos de meia unidade não entra. */
const ES_MESES = [1, 2, 3, 4, 6, 12]; const esDias = (m) => (m === 12 ? 365 : m * 30);
const ES_VER = [['comprar', 'Precisa comprar'], ['acabando', 'Acaba em até 15 dias'], ['falta', 'Zerados'], ['negativo', 'Estoque negativo'], ['parado', 'Parados'], ['todos', 'Todos os produtos']];
const ES_POR = [['fabricante', 'Fabricante'], ['grupo', 'Grupo'], ['lista', 'Lista única']];
const nq = (v, c = 0) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: c });

function giroDoArquivo(linhas) {
  const ih = linhas.findIndex((r) => { const v = Object.values(r).map((x) => String(x).trim()); return v.includes('Tempo Giro (dias)') && v.includes('Em Estoque') && v.includes('Vendido'); });
  if (ih < 0) throw new Error('Este arquivo não parece o relatório de giro do Órix (não achei as colunas Vendido, Tempo Giro e Em Estoque).');
  const H = {}; Object.entries(linhas[ih]).forEach(([c, n]) => { const k = String(n).trim(); if (!(k in H)) H[k] = c; });
  const g = (r, n) => (H[n] ? r[H[n]] : undefined), num = (r, n) => { const v = Number(g(r, n)); return isFinite(v) ? v : 0; }, nomeDe = (v) => String(v || '').trim().replace(/-\d+$/, '').trim() || null;
  const itens = [], cont = {};
  for (const r of linhas.slice(ih + 1)) { const codigo = String(g(r, 'Código') || '').trim(), nome = String(g(r, 'Descrição') || '').trim(); if (!codigo || !nome) continue;
    const d = Math.round(num(r, 'Giro') * num(r, 'Tempo Giro (dias)')); if (d > 0) cont[d] = (cont[d] || 0) + 1; // giro × tempo de giro = dias do período
    itens.push({ codigo, nome, un: String(g(r, 'Unid.') || '').trim() || null, grupo: nomeDe(g(r, 'Grupo')), fabricante: nomeDe(g(r, 'Fabricante')), cod_fabrica: String(g(r, 'Nº Fábrica') || '').trim() || null,
      estoque: num(r, 'Em Estoque'), a_receber: num(r, 'à Receber'), a_faturar: num(r, 'à Faturar'), vendido: num(r, 'Vendido') }); }
  const dias = +(Object.entries(cont).sort((a, b) => b[1] - a[1])[0] || [0])[0];
  if (!itens.length) throw new Error('Não encontrei produtos neste arquivo.');
  if (!dias) throw new Error('Não consegui descobrir o período de vendas deste relatório (coluna Tempo Giro vazia).');
  if (dias > 800) { const ano = Math.round(new Date().getFullYear() - dias / 365.2425);
    throw new Error(`O período deste relatório está errado: as vendas cobrem ${dias.toLocaleString('pt-BR')} dias${ano < 1990 ? ` (a data inicial saiu com o ano ${String(Math.max(0, ano)).padStart(4, '0')})` : ''}. Tire de novo no Órix, conferindo a data inicial com 4 números no ano.`); }
  if (dias < 14) throw new Error(`O período deste relatório é muito curto (${dias + 1} dias) para fazer uma média. Use 4 meses ou 1 ano.`);
  return { itens, dias: dias + 1 };
}

// junta as lojas e calcula a projeção de cada produto
function projetaEstoque(linhas, { u, base, meses, unidades }) {
  const M = new Map(), alvo = esDias(meses);
  linhas.forEach((l) => { if (!M.has(l.codigo)) M.set(l.codigo, { cod: l.codigo, nome: l.nome, un: l.un || '', grupo: l.grupo || 'SEM GRUPO', fabricante: l.fabricante || 'SEM FABRICANTE', cf: l.cod_fabrica || '', L: {} });
    const v = base === 'rec' ? l.vendido_rec : l.vendido_ano, d = base === 'rec' ? l.dias_rec : l.dias_ano; const est = Number(l.estoque);
    const dia = v != null && d ? Math.max(0, Number(v)) / d : 0;
    M.get(l.codigo).L[l.unidade] = { est, rec: Number(l.a_receber || 0), fat: Number(l.a_faturar || 0), disp: Math.max(0, est) + Number(l.a_receber || 0) - Number(l.a_faturar || 0), vend: Number(v || 0), dia, pos: l.posicao_em }; });
  const us = u ? [u] : unidades;
  return [...M.values()].filter((p) => us.some((x) => p.L[x])).map((p) => { const ls = us.map((x) => p.L[x]).filter(Boolean); const s = (k) => ls.reduce((a, l) => a + l[k], 0);
    p.est = s('est'); p.fisico = ls.reduce((a, l) => a + Math.max(0, l.est), 0); p.disp = Math.max(0, s('disp')); p.rec = s('rec'); p.fat = s('fat'); p.vend = s('vend'); p.dia = s('dia'); p.precisa = p.dia * alvo;
    const f = p.precisa - s('disp'); p.comprar = f >= 0.5 ? Math.ceil(f - 1e-6) : 0; p.dura = p.dia > 0 ? p.disp / p.dia : null; p.neg = ls.some((l) => l.est < 0);
    p.susp = us.filter((x) => p.L[x] && p.L[x].fat > Math.max(p.L[x].dia * 180, 10)).map((x) => ({ u: x, n: p.L[x].fat }));
    const pos = ls.map((l) => l.pos).sort()[0]; p.acaba = p.dura != null && p.dura < 730 ? new Date(Date.parse(pos) + p.dura * 86400000).toLocaleDateString('sv-SE') : null;
    p.transf = null; if (!u) us.forEach((a) => us.forEach((b) => { const A = p.L[a], B = p.L[b]; if (a === b || !B) return; const fa = (A ? A.dia * alvo - A.disp : 0), sb2 = B.disp - B.dia * alvo; const n = Math.floor(Math.min(Math.ceil(fa - 1e-6), sb2)); if (fa >= 0.5 && n >= 1) p.transf = { de: b, para: a, n }; }));
    return p; });
}
const esFiltro = { comprar: (p) => p.comprar > 0, acabando: (p) => p.dura != null && p.dia * 30 >= 1 && p.dura <= 15, falta: (p) => p.fisico <= 0, negativo: (p) => p.neg, parado: (p) => p.fisico > 0 && (p.dura == null || p.dura >= 365), todos: () => true };

// proj = false: consulta do estoque de hoje; proj = true: projeção de compras. Cada tela guarda os próprios filtros.
async function vEstoque(proj) {
  await D.unidades();
  const ch = proj ? '_pj' : '_es'; const F = S[ch] || (S[ch] = { u: '', meses: 4, base: 'ano', ver: proj ? 'comprar' : 'todos', por: 'fabricante', grupo: '', fab: '', busca: '', mais: 0, fora: new Set(), ab: new Set() });
  const [linhas, imps] = await Promise.all([
    lerTudo(() => sb.from('estoque_itens').select('unidade,codigo,nome,un,grupo,fabricante,cod_fabrica,estoque,a_receber,a_faturar,vendido_ano,dias_ano,vendido_rec,dias_rec,posicao_em').eq('ativo', true).order('codigo').order('unidade')),
    q(sb.from('estoque_importacoes').select('unidade,em,base,dias,produtos,grupos').order('em', { ascending: false }).limit(200))]);
  const pode = podeEditarRc(), us = S.unidades.map((u) => u.id);
  const temAno = linhas.some((l) => l.dias_ano), temRec = linhas.some((l) => l.dias_rec); if (F.base === 'ano' && !temAno && temRec) F.base = 'rec'; if (F.base === 'rec' && !temRec) F.base = 'ano';
  const campoD = F.base === 'rec' ? 'dias_rec' : 'dias_ano';
  const todos = projetaEstoque(linhas, { u: F.u, base: F.base, meses: F.meses, unidades: us });
  const ord = (a) => [...new Set(a)].sort((x, y) => x.localeCompare(y)); const grupos = ord(todos.map((p) => p.grupo)), fabs = ord(todos.filter((p) => !F.grupo || p.grupo === F.grupo).map((p) => p.fabricante));
  if (F.grupo && !grupos.includes(F.grupo)) F.grupo = ''; if (F.fab && !fabs.includes(F.fab)) F.fab = '';
  const b = F.busca.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const escopo = todos.filter((p) => (!F.grupo || p.grupo === F.grupo) && (!F.fab || p.fabricante === F.fab) && b.every((t) => (p.nome + ' ' + p.cod + ' ' + p.cf).toLowerCase().includes(t)));
  const lista = escopo.filter(esFiltro[F.ver]).sort((x, y) => x.nome.localeCompare(y.nome));
  // grupo importado em uma loja só: a soma fica incompleta
  const furo = F.u ? [] : us.map((x) => [x, grupos.filter((g) => !linhas.some((l) => l.unidade === x && l.grupo === g && l[campoD]))]).filter(([, g]) => g.length);
  const secoes = F.por === 'lista' ? [['', lista]] : ord(lista.map((p) => p[F.por])).map((k) => [k, lista.filter((p) => p[F.por] === k)]);
  const duraTxt = (p) => (p.fisico <= 0 ? '<span class="chip al">sem estoque</span>' : p.dura == null ? '<span style="color:var(--suave)">sem venda</span>' : p.dura >= 730 ? 'mais de 2 anos'
    : `<b class="${p.dura <= 15 ? 'es-al' : ''}">${dataBR(p.acaba).slice(0, p.acaba.slice(0, 4) === hojeISO().slice(0, 4) ? 5 : 10)}</b><small>${p.dura < 1 ? 'acabando agora' : `dura ${nq(p.dura)} dia${Math.round(p.dura) === 1 ? '' : 's'}`}</small>`);
  const colU = F.u ? [] : S.unidades; const nEst = (l) => (l ? `<span class="${l.est < 0 ? 'es-al' : ''}">${nq(l.est, 2)}</span>` : '—');
  const linha = (p) => `<tr class="${F.fora.has(p.cod) ? 'es-fora' : ''}"><td><input type="checkbox" class="check" data-es-s="${esc(p.cod)}" ${F.fora.has(p.cod) ? '' : 'checked'} aria-label="Incluir ${esc(p.nome)} no Excel"></td>
<td class="es-n"><b>${esc(p.nome)}</b><small>${esc(p.cod)} · ${esc(p.un)}${F.por === 'fabricante' ? '' : ' · ' + esc(tituloCase(p.fabricante))}${F.por === 'grupo' ? '' : ' · ' + esc(tituloCase(p.grupo))}</small>${proj && p.transf && p.transf.n ? `<small class="es-tr">Dá para transferir ${nq(p.transf.n)} de ${curtoUnid(p.transf.de)} para ${curtoUnid(p.transf.para)}</small>` : ''}<small class="es-m">${proj ? `Tem ${nq(p.est, 2)} · ` : ''}vende ${nq(p.dia * 30, 1)} por mês</small>${p.rec ? `<small>${nq(p.rec)} já pedido${p.rec > 1 ? 's' : ''}, a receber</small>` : ''}${p.susp.length ? `<small class="es-sus">${ic('info', 13)} Confira no Órix: ${p.susp.map((z) => `${nq(z.n)} a entregar em ${curtoUnid(z.u)}`).join(', ')}, muito acima da venda. Pode ser pedido antigo em aberto.</small>` : p.fat ? `<small class="es-tr">${nq(p.fat)} já vendido${p.fat > 1 ? 's' : ''}, a entregar</small>` : ''}</td>
${colU.map((u) => `<td class="r es-l">${nEst(p.L[u.id])}</td>`).join('')}<td class="r ${proj ? 'es-l' : ''}">${proj ? nq(p.est, 2) : `<b class="es-c${p.est < 0 ? ' es-al' : ''}">${nq(p.est, 2)}</b>`}</td><td class="r es-l">${nq(p.dia * 30, 1)}</td><td class="es-d">${duraTxt(p)}</td>${proj ? `<td class="r"><b class="es-c">${p.comprar ? nq(p.comprar) : '—'}</b></td>` : ''}</tr>`;
  const LIM = 150 + F.mais * 150;
  const tabela = (ps) => `<div class="tab-wrap"><table class="es-t"><thead><tr><th></th><th>Produto</th>${colU.map((u) => `<th class="r es-l">${curtoUnid(u.id)}</th>`).join('')}<th class="r ${proj ? 'es-l' : ''}">${F.u ? 'Estoque' : 'Total'}</th><th class="r es-l">Vende/mês</th><th>Acaba em</th>${proj ? '<th class="r">Comprar</th>' : ''}</tr></thead><tbody>${ps.map(linha).join('')}</tbody></table></div>`;
  const nC = (ps) => ps.filter((p) => p.comprar > 0).length; const abre = (k) => F.ab.has(F.por + k) || secoes.length === 1 || (b.length && lista.length <= 60);
  const corpo = !lista.length ? '<div class="vazio">Nenhum produto com esse filtro.</div>' : F.por === 'lista' ? tabela(lista.slice(0, LIM)) + (lista.length > LIM ? `<div style="text-align:center;margin-top:14px"><button class="btn sec" id="es-mais">Mostrar mais (${lista.length - LIM})</button></div>` : '')
    : secoes.map(([k, ps], i) => `<details class="es-sec" data-sec="${i}" ${abre(k) ? 'open' : ''}><summary><b>${esc(tituloCase(k))}</b><span>${ps.length} produto${ps.length > 1 ? 's' : ''}${proj && F.ver !== 'comprar' ? ` · ${nC(ps)} para comprar` : ''}</span></summary><div>${abre(k) ? tabela(ps) : ''}</div></details>`).join('');
  const K = (v, rot, cls) => { const n = escopo.filter(esFiltro[v]).length; return `<button class="rc-k ${cls}${F.ver === v ? ' on' : ''}" data-es-ver="${v}"><small>${rot}</small><b>${nq(n)}</b><span>produto${n === 1 ? '' : 's'}</span></button>`; };
  const info = S.unidades.map((u) => { const i = imps.find((x) => x.unidade === u.id); return `<span><b>${curtoUnid(u.id)}:</b> ${i ? `estoque de ${new Date(i.em).toLocaleDateString('pt-BR')}, vendas de ${i.dias} dias` : 'ainda não importado'}</span>`; }).join(' · ');
  const txM = F.meses === 12 ? '1 ano' : F.meses + (F.meses > 1 ? ' meses' : ' mês');
  const chip = (at, v, l, on, dis) => `<button class="chip-btn ${on ? 'on' : ''}" ${at}="${v}" ${dis ? 'disabled title="Importe um relatório de giro com esse período"' : ''}>${l}</button>`;
  shell(proj ? 'projecao' : 'estoque', `${topo(proj ? 'Projeção de compras' : 'Estoque', proj ? 'O que falta para o estoque durar o tempo que você escolher' : 'O que tem hoje em cada loja e quando acaba', `${pode && !proj ? `<button class="btn" id="est-imp">${ic('plus', 18)} Importar relatório</button>` : ''}`, false)}
<div id="est-box"></div>${proj ? '<div id="pc-aviso"></div>' : ''}<div class="rc-upd">${ic('clock', 16)}<div>${info}</div></div>
${!linhas.length ? `<div class="card vazio" style="padding:30px">${ic('box', 28)}<p><b>Nenhum estoque importado ainda.</b><br>Tire no Órix o relatório de <b>giro</b> de cada loja e ${proj ? 'importe na tela <a href="#/estoque"><b>Estoque</b></a>' : 'clique em <b>Importar relatório</b>'}.</p></div>` : `
${furo.length ? `<div class="aviso laranja" style="margin-bottom:14px">${ic('info')}<div><b>A soma das lojas está incompleta.</b> ${furo.map(([x, g]) => `Falta importar ${curtoUnid(x)}: ${g.length > 4 ? g.length + ' grupos' : esc(g.map(tituloCase).join(', '))}`).join('. ')}. ${proj ? 'A quantidade a comprar' : 'O total'} considera só o que foi importado.</div></div>` : ''}
<div class="card pad es-filtros"><div><small>Loja</small>${chip('data-es-u', '', 'Lojas somadas', !F.u)}${S.unidades.map((u) => chip('data-es-u', u.id, curtoUnid(u.id), F.u === u.id)).join('')}</div>
${proj ? `<div><small>Para durar</small>${ES_MESES.map((m) => chip('data-es-m', m, m === 12 ? '1 ano' : m + (m > 1 ? ' meses' : ' mês'), F.meses === m)).join('')}</div>` : ''}
<div><small>Média de venda</small>${chip('data-es-b', 'ano', 'Último ano', F.base === 'ano', !temAno)}${chip('data-es-b', 'rec', 'Últimos meses', F.base === 'rec', !temRec)}</div>
<div class="hs-filtros"><label class="campo">Grupo<select class="inp" id="es-grupo"><option value="">Todos</option>${grupos.map((g) => `<option value="${esc(g)}" ${F.grupo === g ? 'selected' : ''}>${esc(tituloCase(g))}</option>`).join('')}</select></label>
<label class="campo">Fabricante<select class="inp" id="es-fab"><option value="">Todos</option>${fabs.map((g) => `<option value="${esc(g)}" ${F.fab === g ? 'selected' : ''}>${esc(tituloCase(g))}</option>`).join('')}</select></label>
<label class="campo">Procurar produto<input class="inp" id="es-busca" placeholder="Nome ou código" value="${esc(F.busca)}"></label></div></div>
<div class="rc-ks">${proj ? K('comprar', 'Precisa comprar', 'hj') + K('acabando', 'Acaba em até 15 dias', 'al') + K('todos', 'Todos', '') : K('todos', 'Todos', 'hj') + K('acabando', 'Acaba em até 15 dias', 'al') + K('falta', 'Zerados', 'al') + K('negativo', 'Estoque negativo', '') + K('parado', 'Parados', '')}</div>
${proj && F.meses >= 6 ? `<div class="aviso" style="margin-bottom:14px">${ic('info')}<div>Para períodos longos, confira a <b>validade</b> de medicamentos, vacinas e rações antes de comprar.</div></div>` : ''}
${lista.some((p) => p.susp.length) ? `<div class="aviso laranja" style="margin-bottom:14px">${ic('info')}<div><b>${(() => { const n = lista.filter((p) => p.susp.length).length; return `${n} produto${n > 1 ? 's têm' : ' tem'}`; })()} “a entregar” muito acima da venda</b>, marcado${lista.filter((p) => p.susp.length).length > 1 ? 's' : ''} em laranja na lista. Costuma ser pedido de venda antigo em aberto no Órix${proj ? ', e isso aumenta a quantidade a comprar' : ''}. Confira e cancele no Órix; na próxima importação corrige.</div></div>` : ''}
${F.ver === 'parado' ? `<div class="aviso" style="margin-bottom:14px">${ic('info')}<div>Produtos com estoque para <b>1 ano ou mais</b> no ritmo atual de venda, ou sem nenhuma venda no período.</div></div>` : ''}
${F.ver === 'negativo' ? `<div class="aviso" style="margin-bottom:14px">${ic('info')}<div>Estoque negativo é erro de cadastro ou de entrada no Órix. Na projeção, ele conta como <b>zero</b>.</div></div>` : ''}
<div class="card pad"><div class="es-cab"><div><h2 style="font-size:22px">${esc(ES_VER.find((v) => v[0] === F.ver)[1])}${proj ? ' · ' + txM : ''}</h2><small id="es-sel"></small></div>
<div class="es-xl"><label class="campo">Excel<select class="inp" id="es-abas"><option value="">Lista única</option><option value="fabricante">Uma aba por fabricante</option><option value="grupo">Uma aba por grupo</option></select></label><button class="btn" id="es-xls">${ic('print', 18)} Baixar Excel</button></div></div>
<div class="es-por"><small>Separar por</small>${ES_POR.map(([k, l]) => chip('data-es-por', k, l, F.por === k)).join('')}</div>${corpo}</div>`}`);
  const ir = (m) => { Object.assign(F, { mais: 0 }, m); render(); };
  if (proj) avisoPedidos();
  const im = document.getElementById('est-imp'); if (im) im.onclick = () => abrirImportEstoque();
  if (!linhas.length) return;
  const liga = (a, f) => $app.querySelectorAll(`[${a}]`).forEach((x) => (x.onclick = () => f(x.getAttribute(a))));
  liga('data-es-u', (v) => ir({ u: v })); liga('data-es-m', (v) => ir({ meses: +v })); liga('data-es-b', (v) => ir({ base: v })); liga('data-es-ver', (v) => ir({ ver: v })); liga('data-es-por', (v) => ir({ por: v }));
  const val = (id, k) => { const e = document.getElementById(id); e.onchange = () => ir(k === 'grupo' ? { grupo: e.value, fab: '' } : { [k]: e.value }); }; val('es-grupo', 'grupo'); val('es-fab', 'fab');
  const bu = document.getElementById('es-busca'); let tm; bu.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { S._esFoco = 1; ir({ busca: bu.value }); }, 400); };
  if (S._esFoco) { S._esFoco = 0; bu.focus(); bu.setSelectionRange(bu.value.length, bu.value.length); }
  const mm = document.getElementById('es-mais'); if (mm) mm.onclick = () => ir({ mais: F.mais + 1 });
  const escolhidos = () => lista.filter((p) => !F.fora.has(p.cod));
  const conta = () => { const n = escolhidos().length, t = lista.length - n; document.getElementById('es-sel').innerHTML = `${nq(n)} produto${n === 1 ? '' : 's'} no Excel${t ? ` · ${t} desmarcado${t > 1 ? 's' : ''} <button class="lnk" data-es-volta>marcar todos</button>` : '. Desmarque o que não quiser levar.'}`;
    const v = $app.querySelector('[data-es-volta]'); if (v) v.onclick = () => { lista.forEach((p) => F.fora.delete(p.cod)); render(); }; document.getElementById('es-xls').disabled = !n; };
  const ligaSel = (el) => el.querySelectorAll('[data-es-s]').forEach((c) => (c.onchange = () => { c.checked ? F.fora.delete(c.dataset.esS) : F.fora.add(c.dataset.esS); c.closest('tr').classList.toggle('es-fora', !c.checked); conta(); }));
  ligaSel($app); conta();
  $app.querySelectorAll('.es-sec').forEach((d) => (d.ontoggle = () => { const [k, ps] = secoes[+d.dataset.sec]; d.open ? F.ab.add(F.por + k) : F.ab.delete(F.por + k); const c = d.lastElementChild; if (d.open && !c.innerHTML) { c.innerHTML = tabela(ps); ligaSel(c); } }));
  document.getElementById('es-xls').onclick = async (ev) => { const bt = ev.currentTarget; bt.disabled = true; try {
    await carregaScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'); const wb = excelEstoque(window.XLSX, escolhidos(), { F, unidades: colU, por: document.getElementById('es-abas').value, txM, proj });
    window.XLSX.writeFile(wb, `${proj ? 'projecao' : 'estoque'}-${F.ver}${proj ? '-' + txM.replace(' ', '-') : ''}${F.u ? '-' + F.u : ''}-${hojeISO()}.xlsx`); } catch (e) { erro(e); } bt.disabled = false; };
}

function excelEstoque(X, ps, { unidades, por, txM, proj }) {
  const wb = X.utils.book_new(), r2 = (v) => Math.round(v * 100) / 100;
  const cab = ['Código', 'Produto', 'Un.', 'Grupo', 'Fabricante', 'Nº fábrica', ...unidades.map((u) => 'Estoque ' + curtoUnid(u.id)), unidades.length ? 'Estoque total' : 'Estoque', 'A receber', 'A entregar', 'Vendido no período', 'Vende por mês', 'Dura (dias)', 'Acaba em', 'Atenção', ...(proj ? [`Precisa para ${txM}`, 'Comprar', ...(unidades.length ? ['Transferir antes'] : []), 'Quantidade a pedir'] : [])];
  const lin = (p) => [p.cod, p.nome, p.un, p.grupo, p.fabricante, p.cf, ...unidades.map((u) => (p.L[u.id] ? p.L[u.id].est : 0)), p.est, p.rec, p.fat, r2(p.vend), r2(p.dia * 30), p.dura == null ? '' : Math.round(p.dura), p.fisico <= 0 ? 'sem estoque' : p.acaba ? dataBR(p.acaba) : '', p.susp.length ? 'Confira no Órix: ' + p.susp.map((z) => `${z.n} a entregar em ${curtoUnid(z.u)}`).join(', ') : '',
    ...(proj ? [r2(p.precisa), p.comprar, ...(unidades.length ? [p.transf ? `${p.transf.n} de ${curtoUnid(p.transf.de)} para ${curtoUnid(p.transf.para)}` : ''] : []), ''] : [])];
  const usados = new Set(); const aba = (nome, l) => { const ws = X.utils.aoa_to_sheet([cab, ...l.map(lin)]); ws['!cols'] = cab.map((c, i) => ({ wch: i === 1 ? 44 : i === 3 || i === 4 ? 24 : i === 5 ? 15 : c === 'Transferir antes' ? 32 : c === 'Atenção' ? 40 : Math.max(9, c.length + 1) }));
    ws['!autofilter'] = { ref: X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: l.length, c: cab.length - 1 } }) };
    let n = nome.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Produtos'; for (let k = 2; usados.has(n.toLowerCase()); k++) n = n.slice(0, 27) + ' ' + k; usados.add(n.toLowerCase()); X.utils.book_append_sheet(wb, ws, n); };
  if (!por) aba('Estoque', ps); else [...new Set(ps.map((p) => p[por]))].sort((a, b) => a.localeCompare(b)).forEach((k) => aba(tituloCase(k), ps.filter((p) => p[por] === k)));
  return wb;
}

function abrirImportEstoque() {
  const box = document.getElementById('est-box'); if (!box) return;
  box.innerHTML = `<div class="card pad" style="margin-bottom:14px;display:flex;flex-direction:column;gap:12px;border:2px solid var(--g700)"><h2 style="font-size:22px">Importar estoque</h2>
<small style="color:var(--suave)">Relatório de <b>giro</b> do Órix, de <b>uma loja</b>. Pode ser com todos os grupos ou um grupo por vez: só os grupos do arquivo são atualizados. Com 1 ano de vendas, vira a média do <b>último ano</b>; com 4 meses, a média dos <b>últimos meses</b>.</small>
<div class="hs-filtros"><label class="campo">Arquivo (.xlsx)<input class="inp" type="file" id="esi-arq" accept=".xlsx" style="padding-top:10px"></label>
<label class="campo">De qual loja é este relatório?<select class="inp" id="esi-u"><option value="">Escolha…</option>${S.unidades.map((u) => `<option value="${u.id}">${esc(u.nome)}</option>`).join('')}</select></label></div>
<div id="esi-res"></div><div class="acoes"><button class="btn sec" id="esi-x">Cancelar</button></div></div>`;
  const res = document.getElementById('esi-res'), sel = document.getElementById('esi-u'), arq = document.getElementById('esi-arq'); document.getElementById('esi-x').onclick = () => (box.innerHTML = '');
  const pelaNome = (n) => { const l = /filial|pouso|\bpa\b/i.test(n) ? 'pa' : /matriz|itanhandu|\bita\b/i.test(n) ? 'ita' : ''; return S.unidades.some((u) => u.id === l) ? l : ''; };
  let vez = 0;
  const go = async () => { const f = arq.files[0], u = sel.value, minha = ++vez; if (!f || !u) { res.innerHTML = ''; return; }
    res.innerHTML = '<p style="color:var(--suave)">Lendo o arquivo…</p>';
    try { const R = giroDoArquivo(await lerXlsx(f)); const sim = await q(sb.rpc('importar_giro', { p_unidade: u, p_arquivo: f.name, p_dias: R.dias, p_itens: R.itens, p_simular: true })); if (minha !== vez) return;
      const trocada = pelaNome(f.name) && pelaNome(f.name) !== u, igual = sim.iguais_outra_loja > 20 && sim.iguais_outra_loja > sim.produtos * 0.5;
      res.innerHTML = `<div class="aviso ${trocada || igual ? 'laranja' : ''}" style="margin:0">${ic('info')}<div><b>${curtoUnid(u)}: ${nq(sim.produtos)} produtos · vendas de ${R.dias} dias</b> (média ${sim.base === 'ano' ? 'do último ano' : 'dos últimos meses'})<br>
Grupos: ${esc(sim.grupos.map(tituloCase).join(', '))}<br>${nq(sim.novos)} novos${sim.saem ? ` · ${nq(sim.saem)} ${sim.base === 'ano' ? 'saem da lista' : 'sem venda no período'}` : ''}
${trocada ? '<br><b>Atenção: pelo nome, o arquivo parece ser da outra loja. Confira antes de gravar.</b>' : igual ? '<br><b>Atenção: este arquivo é quase igual ao da outra loja. Confira antes de gravar.</b>' : ''}</div></div>
<div class="acoes" style="margin-top:10px"><button class="btn" id="esi-ok">${ic('check', 18)} Gravar importação</button></div>`;
      const ok = document.getElementById('esi-ok'); ok.onclick = async () => { ok.disabled = true;
        try { await q(sb.rpc('importar_giro', { p_unidade: u, p_arquivo: f.name, p_dias: R.dias, p_itens: R.itens, p_simular: false })); toast(`Estoque de ${curtoUnid(u)} importado.`, 4000); render(); } catch (e) { erro(e); ok.disabled = false; } };
    } catch (e) { if (minha === vez) res.innerHTML = `<div class="aviso laranja" style="margin:0">${ic('info')}<div>${esc(e.message || String(e))}</div></div>`; } };
  arq.onchange = () => { const l = arq.files[0] && pelaNome(arq.files[0].name); if (l) sel.value = l; go(); }; sel.onchange = go;
}
/* ---------------- Transferência entre lojas ----------------
   Uma lista aberta para cada sentido (matriz → filial e filial → matriz). Todos colocam produtos; no dia do carro alguém marca
   no celular o que foi colocado e finaliza; quem recebe confere do mesmo jeito. As marcações ficam no banco. O que não foi marcado continua na lista para a próxima viagem. A baixa no Órix continua sendo feita lá:
   cada carga fica com "Falta lançar no Órix" até alguém marcar que lançou. */
const trRota = (o) => `${curtoUnid(o)} → ${curtoUnid(o === 'ita' ? 'pa' : 'ita')}`;
const trHora = (em) => new Date(em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às');
const TR_ND = 'Não definido', trND = (c) => c.motorista === TR_ND; // carga pronta, esperando quem leve
const trSaiu = (c) => `${trND(c) ? 'pronta desde' : 'saiu'} ${trHora(c.saiu_em)}`;
/* NFs para precificar: o preço é feito no Órix; aqui fica o que falta e o que já foi. */
async function vNfs() {
  const F = S._nf || (S._nf = { aba: 'falta', u: '', busca: '', ab: new Set() });
  const N = await q(sb.rpc('nfs_precificar')), pode = S.me._nf === 'precifica';
  const nn = (n) => String(n).replace(/^0+(?=.)/, ''), qt = (v) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
  const mudou = (i) => i.atual != null && i.antes != null && Number(i.atual) !== Number(i.antes);
  const falta = N.filter((x) => !x.precificada_em), feitas = N.filter((x) => x.precificada_em).sort((a, b) => (a.precificada_em < b.precificada_em ? 1 : -1));
  const desenha = () => {
    const t = semAcento(F.busca).trim(), base = F.aba === 'falta' ? falta : feitas;
    const l = base.filter((x) => (!F.u || x.unidade === F.u) && (!t || semAcento([nn(x.nota), x.fornecedor, ...x.itens.map((i) => i.codigo + ' ' + i.nome)].join(' ')).includes(t)));
    return l.map((x) => { const m = x.itens.filter(mudou).length, k = x.itens.length;
      return `<details class="card pad tr-carga" data-nf="${x.id}" ${F.ab.has(x.id) ? 'open' : ''}><summary><div class="tr-n"><b>${esc(x.fornecedor || 'Fornecedor não informado')}</b><small>Nota ${esc(nn(x.nota))} · ${esc(curtoUnid(x.unidade))} · entrada ${dataBR(x.entrada).slice(0, 5)} · ${k} produto${k > 1 ? 's' : ''}</small></div><span class="chip ${x.precificada_em ? 'ok' : 'sol'}">${x.precificada_em ? 'Precificada ✓' : 'Falta precificar'}</span>${m ? `<span class="chip cinza">${m} de ${k} ${m > 1 ? 'mudaram' : 'mudou'} de preço</span>` : ''}<span class="nf-ver"><span class="nf-v1">Ver produtos e preços</span><span class="nf-v2">Esconder produtos</span> ${ic('down', 16)}</span></summary>
<div class="nf-its${pode ? '' : ' nf-2'}">${x.itens.map((i) => `<div><span class="nf-n"><b>${esc(i.nome)}</b><small>Cód. ${esc(i.codigo)} · ${qt(i.qtd)} ${esc(i.un || '')}</small></span>${pode ? `<span><small>Custo</small>${i.custo == null ? '—' : brl(i.custo)}</span>` : ''}<span class="${mudou(i) ? 'nf-m' : ''}"><small>Preço no Órix</small>${i.atual == null ? '—' : brl(i.atual)}${mudou(i) ? `<small>antes ${brl(i.antes)}</small>` : ''}${x.precificada_em && i.hoje != null && Number(i.hoje) !== Number(i.atual) ? `<small><b>hoje ${brl(i.hoje)}</b></small>` : ''}</span></div>`).join('')}</div>${pesoLn(x.itens)}
${x.precificada_em ? `<button type="button" class="btn tr-larg" data-nf-imp>${ic('print', 18)} Imprimir preços</button>` : ''}${x.precificada_em ? `<div class="tr-orix"><span>✓ Marcada em ${trHora(x.precificada_em)}</span>${pode ? '<button type="button" class="lnk" data-nf-v>desfazer</button>' : ''}</div>` : pode ? `<button type="button" class="btn tr-larg" data-nf-ok>${ic('check', 18)} Precificada</button>` : ''}</details>`; }).join('')
      || `<div class="card pad vazio">${t || F.u ? 'Nenhuma nota encontrada.' : F.aba === 'falta' ? 'Tudo precificado. Quando entrar nota nova no Órix, ela aparece aqui.' : 'Nenhuma nota marcada ainda.'}</div>`; };
  const aba = (k, l, n) => `<button role="tab" data-nf-aba="${k}" class="${F.aba === k ? 'on' : ''}">${l} (${n})</button>`;
  shell('nfs', `${topo('NFs para precificar', pode ? 'Precifique no Órix. Quando terminar a nota, marque aqui.' : 'Veja o que falta e o que já foi precificado.', '', false)}
<div class="abas tr-abas" role="tablist">${aba('falta', 'Falta precificar', falta.length)}${aba('feitas', 'Precificadas', feitas.length)}</div>
<div class="nf-f"><select class="inp" id="nf-u" aria-label="Loja"><option value="">As duas lojas</option>${['ita', 'pa'].map((u) => `<option value="${u}" ${F.u === u ? 'selected' : ''}>${esc(curtoUnid(u))}</option>`).join('')}</select><input class="inp" type="search" id="nf-b" value="${esc(F.busca)}" placeholder="Nota, fornecedor ou produto" aria-label="Buscar nota"></div>
<div id="nf-l">${desenha()}</div>
<p class="nf-p">As notas e os preços são atualizados a cada 15 minutos. ${F.aba === 'falta' ? (pode ? 'Ao marcar, os responsáveis recebem o aviso no sininho, no horário de trabalho.' : 'Quando a nota for precificada, você recebe o aviso no sininho.') : 'Aqui ficam as dos últimos 60 dias.'}</p>`);
  const liga = () => {
    $app.querySelectorAll('[data-nf]').forEach((d) => { const id = Number(d.dataset.nf), x = N.find((y) => y.id === id);
      d.ontoggle = () => (d.open ? F.ab.add(id) : F.ab.delete(id));
      const marca = async (b, ok) => { b.disabled = true; try { await q(sb.rpc('nf_marcar', { p_nf: id, p_ok: ok })); F.ab.delete(id); toast(ok ? `Nota ${nn(x.nota)} precificada. Os responsáveis serão avisados.` : `Nota ${nn(x.nota)} voltou para "Falta precificar".`, 3500); render(); } catch (e) { erro(e); b.disabled = false; } };
      const p = d.querySelector('[data-nf-imp]'); if (p) p.onclick = () => imprimeNf(x);
      const s = d.querySelector('[data-nf-ok]'), v = d.querySelector('[data-nf-v]'); if (s) s.onclick = () => marca(s, true); if (v) v.onclick = () => marca(v, false); }); };
  const refaz = () => { document.getElementById('nf-l').innerHTML = desenha(); liga(); };
  $app.querySelectorAll('[data-nf-aba]').forEach((b) => (b.onclick = () => { F.aba = b.dataset.nfAba; render(); }));
  document.getElementById('nf-u').onchange = (e) => { F.u = e.target.value; refaz(); };
  document.getElementById('nf-b').oninput = (e) => { F.busca = e.target.value; refaz(); };
  liga();
}
function imprimeNf(x) { // folha para etiquetar: sem custo, com o preço de hoje
  document.querySelectorAll('.tr-folha').forEach((e) => e.remove()); const f = document.createElement('div'); f.className = 'tr-folha tf-cor tf-nf';
  const p = (i) => Number(i.hoje != null ? i.hoje : i.atual) || 0, qt = (v) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
  f.innerHTML = `<header><img src="logo.png" alt=""><div><h1>Preços para etiquetar</h1><p>Loja ${esc(curtoUnid(x.unidade))} · impresso em ${trHora(new Date())}</p></div></header>
<p class="tf-qt"><b>${esc(x.fornecedor || 'Fornecedor não informado')}</b> · Nota ${esc(String(x.nota).replace(/^0+(?=.)/, ''))} · entrada ${dataBR(x.entrada)} · ${x.itens.length} produto${x.itens.length > 1 ? 's' : ''}</p>
<table><thead><tr><th></th><th>Código</th><th>Produto</th><th>Qtd.</th><th>Preço</th></tr></thead><tbody>${x.itens.map((i) => `<tr><td><i></i></td><td>${esc(i.codigo)}</td><td><b>${esc(i.nome)}</b></td><td>${qt(i.qtd)} ${esc(i.un || '')}</td><td>${p(i) > 0.05 ? `<b>${brl(p(i))}</b>` : '<small>sem preço</small>'}${i.antes != null && p(i) > 0.05 && Number(i.antes) > 0.05 && Number(i.antes) !== p(i) ? `<small>mudou, era ${brl(i.antes)}</small>` : ''}</td></tr>`).join('')}</tbody></table>${pesoTx(x.itens) ? `<div class="tf-fim"><p><b>Peso total: ${pesoTx(x.itens)}</b></p></div>` : ''}`;
  soltaFolha(f);
}
/* Entregas: o vendedor monta, o entregador leva com tudo na mão e registra a chegada com foto.
   Sem sinal, o registro fica guardado no celular (IndexedDB) e sobe sozinho quando a internet volta. */
const EN_FORMA = { dinheiro: 'dinheiro', cartao: 'cartão', pix: 'Pix' };
const EN_EV = { criada: 'Entrega criada', alterada: 'Dados alterados', remarcada: 'Remarcada', saiu: 'Saiu para entregar', largou: 'Voltou para a lista', entregue: 'Entregue', ninguem: 'Ninguém em casa', problema: 'Não deu para entregar', cancelada: 'Cancelada', caixa: 'Recebimento conferido' };
const enNum = (t) => { let s = String(t == null ? '' : t).replace(/[^\d,.]/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); const n = parseFloat(s); return Number.isNaN(n) ? null : Math.round(n * 100) / 100; };
const enVal = (n) => (n == null ? '' : Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const enQt = (v) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const enSemRede = (e) => !navigator.onLine || /failed to fetch|load failed|network|fetch/i.test((e && e.message) || String(e));
const enDia = (d) => { const h = hojeISO(); if (d === h) return 'Hoje'; const x = new Date(d + 'T12:00:00'), a = new Date(h + 'T12:00:00'), n = Math.round((x - a) / 864e5); return n === 1 ? 'Amanhã' : `${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][x.getDay()]}, ${dataBR(d).slice(0, 5)}`; };
const enPag = (e) => (e.pag === 'pago' ? '<span class="chip ok">Já pago</span>' : e.pag === 'prazo' ? '<span class="chip cinza">A prazo</span>' : `<span class="chip sol">Receber ${brl(e.receber)} · ${EN_FORMA[e.forma] || ''}</span>`);
const enRota = (e) => 'https://www.google.com/maps/dir/?api=1&travelmode=driving&dir_action=navigate&destination=' + encodeURIComponent(e.replace(/\s+/g, ' ').trim() + (/\b(MG|SP|RJ)\b/i.test(e) ? '' : ', MG')); // abre já na rota
/* fila do celular */
function enFila(modo, f) {
  return new Promise((ok, no) => { const r = indexedDB.open('silo-entregas', 1); r.onupgradeneeded = () => r.result.createObjectStore('fila', { keyPath: 'uid' }); r.onerror = () => no(r.error);
    r.onsuccess = () => { const t = r.result.transaction('fila', modo), p = f(t.objectStore('fila')); t.oncomplete = () => { r.result.close(); ok(p && p.result); }; t.onerror = t.onabort = () => { r.result.close(); no(t.error); }; }; });
}
const enEspera = (p, ms, v) => Promise.race([p, new Promise((r) => setTimeout(() => r(v), ms))]); // internet fraca nunca prende a tela
const enNaFila = async () => { try { return (await enEspera(enFila('readonly', (s) => s.getAll()), 4000, [])).filter((x) => x.pessoa === S.me.id); } catch (e) { return []; } };
let enEnviando = null;
function enviaFila() { // manda o que ficou guardado; devolve quantos foram
  if (enEnviando) return enEnviando;
  enEnviando = (async () => { let n = 0;
    for (const x of S.me && !S.me._sim ? await enNaFila() : []) {
      try {
        if (x.foto && !x.fotoOk) { const { error } = await sb.storage.from('entregas').upload(x.dados.foto, x.foto, { contentType: 'image/jpeg', upsert: false });
          if (error && !/exist|duplicate/i.test(error.message || '')) throw error; x.fotoOk = true; await enFila('readwrite', (s) => s.put(x)); }
        await q(sb.rpc('entrega_concluir', { p_id: x.entrega, p_uid: x.uid, p_tipo: x.tipo, p: x.dados })); await enFila('readwrite', (s) => s.delete(x.uid)); n++;
      } catch (e) { if (enSemRede(e)) break; x.erro = e.message || String(e); await enFila('readwrite', (s) => s.put(x)).catch(() => {}); }
    } return n; })().finally(() => { enEnviando = null; });
  return enEnviando;
}
const enTenta = async () => { if (!S.me || !S.session) return; const n = await enviaFila().catch(() => 0); if (n) { toast(n > 1 ? `${n} entregas enviadas.` : 'Registro da entrega enviado.', 3500); if (location.hash.startsWith('#/entregas') && !document.querySelector('.modal-fundo')) render(); } };
window.addEventListener('online', enTenta); setInterval(async () => { if (S.me && S.me._ent && S.me._ent.leva && navigator.onLine && (await enNaFila()).some((x) => !x.erro)) enTenta(); }, 60000);

async function vEntregas() {
  const me = S.me, leva = me._ent && me._ent.leva, so = me._ent && me._ent.so;
  const F = S._ent || (S._ent = { aba: leva ? 'levar' : 'aguardando', tipo: '', busca: '', cod: '', sel: new Set(), ab: new Set() });
  let P, velho = false; const ck = 'ent-rota-' + me.id;
  try { P = await q(sb.rpc('entregas_painel', { p_busca: F.busca || null })); if (leva && !F.busca) try { localStorage.setItem(ck, JSON.stringify({ ...P, entregas: P.entregas.filter((x) => x.minha && x.status === 'rota') })); } catch (e) {} }
  catch (e) { let g = null; try { g = JSON.parse(localStorage.getItem(ck)); } catch (x) {} if (!g || !enSemRede(e)) throw e; P = g; velho = true; }
  const fila = leva ? await enNaFila() : [], naFila = (id) => fila.find((x) => x.entrega === id);
  const T = P.entregas.filter((x) => !F.tipo || (F.tipo === 'fabrica' ? x.tipo === 'fabrica' : x.tipo === 'loja' && x.unidade === F.tipo));
  const comigo = T.filter((x) => x.minha && x.status === 'rota'), paraLevar = T.filter((x) => x.levo && x.status === 'aguardando');
  const conf = P.entregas.filter((x) => x.status === 'entregue' && Number(x.recebido) > 0 && !x.caixa_em && (P.confere || []).includes(x.unidade));
  const L = { levar: [...comigo, ...paraLevar], aguardando: T.filter((x) => x.status === 'aguardando'), rota: T.filter((x) => x.status === 'rota'), voltou: T.filter((x) => x.status === 'voltou'),
    entregue: T.filter((x) => x.status === 'entregue' || x.status === 'cancelada').sort((a, b) => ((a.fim_em || a.criado_em) < (b.fim_em || b.criado_em) ? 1 : -1)), conferir: conf };
  const abas = [...(leva ? [['levar', 'Para levar']] : []), ...(so ? [] : [['aguardando', 'Aguardando'], ['rota', 'Na rua']]), ['voltou', 'Voltaram'], ['entregue', 'Entregues'], ...(conf.length ? [['conferir', 'Conferir dinheiro']] : [])];
  if (!abas.some((a) => a[0] === F.aba)) F.aba = abas[0][0];
  [...F.sel].forEach((id) => { if (!paraLevar.some((x) => x.id === id)) F.sel.delete(id); });
  const quem = (t, u) => (P.levam || []).filter((g) => g.tipo === t && (t === 'fabrica' || g.unidade === u)).map((g) => g.nome);
  const situ = (x) => ({ aguardando: x.dia < hojeISO() ? ['al', 'Atrasada'] : ['cinza', 'Aguardando'], rota: ['sol', 'Na rua'], entregue: ['ok', 'Entregue ✓'], voltou: ['al', x.motivo === 'Ninguém em casa' ? x.motivo : 'Não entregue'], cancelada: ['cinza', 'Cancelada'] })[x.status];
  const cartao = (x) => { const f = naFila(x.id), s = f ? (f.erro ? ['al', 'Não enviado'] : ['sol', 'Guardado, esperando internet']) : situ(x), fone = String(x.celular || '').replace(/\D/g, ''), marca = F.aba === 'levar' && x.status === 'aguardando' && !f;
    const its = (x.itens || []).map((i) => `<div><span>${esc(i.n)}<small class="tr-cod">Cód. ${esc(i.c)}</small></span><b>${enQt(i.q)}</b></div>`).join('');
    return `<div class="card pad en-c" data-en="${x.id}"><div class="en-cab">${marca ? `<input type="checkbox" data-en-sel ${F.sel.has(x.id) ? 'checked' : ''} aria-label="Levar a entrega de ${esc(x.cliente)}">` : ''}<div class="tr-n"><b>${esc(x.cliente)}</b><small>${enDia(x.dia)}${x.horario ? ' · ' + esc(x.horario) : ''} · ${x.tipo === 'fabrica' ? 'caminhão da fábrica' : 'carro da loja'} · ${esc(curtoUnid(x.unidade))}${x.nota ? ' · nota ' + esc(x.nota) : ''}</small></div><span class="chip ${s[0]}">${s[1]}</span></div>
<div class="en-end">${ic('pin', 18)}<div>${esc(x.endereco)}${x.referencia ? `<small>Referência: ${esc(x.referencia)}</small>` : ''}</div></div>
<div class="en-ch">${enPag(x)}${x.troco ? `<span class="chip cinza">Levar troco para ${brl(x.troco)}</span>` : ''}${pesoTx(x.itens) ? `<span class="chip cinza">Peso ${pesoTx(x.itens).split(' (')[0]}</span>` : ''}${x.sem_venda && x.status !== 'cancelada' ? '<span class="chip al">Venda cancelada no Órix</span>' : ''}</div>
${x.obs ? `<p class="en-obs">${esc(x.obs)}</p>` : ''}
${f && f.erro ? `<div class="aviso laranja" style="margin:10px 0 0">${ic('info')}<div>${esc(f.erro)}<br><button type="button" class="lnk" data-en-re>Tentar de novo</button> · <button type="button" class="lnk" data-en-desc>Descartar registro</button></div></div>` : ''}
${['aguardando', 'rota', 'voltou'].includes(x.status) ? `<div class="en-lk"><a class="btn sg-b en-ir" target="_blank" rel="noopener" href="${enRota(x.endereco)}">${ic('pin', 16)} Ir</a>${fone.length >= 10 ? `<a class="btn sec sg-b" href="tel:${fone}">Ligar</a><a class="btn sec sg-b" target="_blank" rel="noopener" href="https://wa.me/55${fone.replace(/^55(?=\d{10,11}$)/, '')}">WhatsApp</a>` : ''}</div>` : ''}
<details data-en-d ${F.ab.has(x.id) ? 'open' : ''}><summary class="lnk">Produtos e histórico</summary>
${its || x.produtos ? `<div class="pc-lst">${its}${x.produtos ? `<div><span>${esc(x.produtos)}</span></div>` : ''}</div>${pesoLn(x.itens)}` : '<p class="en-obs">Os produtos desta nota ainda não chegaram do Órix.</p>'}
<div class="en-h">${x.eventos.map((v) => `<div><span><b>${EN_EV[v.t] || ''}</b> ${trHora(v.feito || v.em)} · ${esc(v.quem || '')}${v.obs ? `<small>${esc(v.obs)}</small>` : ''}</span>${v.foto ? `<button type="button" class="btn sec sg-b" data-en-foto="${esc(v.foto)}">Ver foto</button>` : ''}</div>`).join('')}</div>
${x.mexe && !me._ent.so && (x.status === 'aguardando' || x.status === 'voltou') ? `<div class="acoes" style="margin-top:12px">${x.status === 'aguardando' ? '<button type="button" class="btn sec sg-b" data-en-ed>Alterar</button>' : ''}<button type="button" class="lnk" data-en-x>Cancelar entrega</button></div>` : ''}</details>
${x.status === 'entregue' ? `<p class="en-obs">Recebeu: <b>${esc(x.recebeu || '—')}</b>${Number(x.recebido) > 0 ? ` · pagou <b>${brl(x.recebido)}</b> (${EN_FORMA[x.recebido_forma] || '—'})${x.caixa_em ? ` · conferido por ${esc(x.caixa_por || '')}` : ' · <b>falta conferir</b>'}` : ''}${x.pag === 'receber' && Number(x.recebido || 0) !== Number(x.receber) ? `<br><span class="chip al">Era para receber ${brl(x.receber)}</span>` : ''}</p>` : ''}
${x.status === 'voltou' || x.status === 'cancelada' ? `<p class="en-obs"><b>${esc(x.motivo || '')}</b>${x.entregador ? ' · ' + esc(x.entregador) : ''}</p>` : ''}${x.status === 'rota' && !x.minha ? `<p class="en-obs">Com <b>${esc(x.entregador || '')}</b> desde ${trHora(x.saiu_em)}</p>` : ''}
${x.status === 'voltou' && x.mexe ? '<button type="button" class="btn tr-larg" data-en-ed>Remarcar entrega</button>' : ''}
${F.aba === 'conferir' ? `<button type="button" class="btn tr-larg" data-en-cx>${ic('check', 18)} Recebi ${brl(x.recebido)}</button>` : ''}
${x.minha && x.status === 'rota' && !f ? `<div class="en-ac"><button type="button" class="btn" data-en-f="entregue">${ic('check', 18)} Entregue</button><button type="button" class="btn sol" data-en-f="ninguem">Ninguém em casa</button><button type="button" class="btn sec" data-en-f="problema">Não deu para entregar</button></div><button type="button" class="lnk en-lg" data-en-largar>Não vou levar agora</button>` : ''}</div>`; };
  const pSel = () => { const t = pesoTx(P.entregas.filter((x) => F.sel.has(x.id)).flatMap((x) => x.itens || [])); return t ? ' · ' + t.split(' (')[0] : ''; };
  const porDia = (l) => { let d = ''; return l.map((x) => { const t = x.dia < hojeISO() ? 'Atrasadas' : enDia(x.dia), c = t !== d ? `<h2 class="en-d">${t}</h2>` : ''; d = t; return c + cartao(x); }).join(''); };
  const lista = () => { const t = semAcento(F.busca).trim(); let l = L[F.aba];
    if (F.aba === 'levar') return `${comigo.length ? `<h2 class="en-d">Comigo agora (${comigo.length})</h2>${comigo.map(cartao).join('')}` : ''}${porDia(paraLevar)}` || '<div class="card pad vazio">Nenhuma entrega para levar agora.</div>';
    return (['aguardando', 'voltou'].includes(F.aba) ? porDia(l) : l.map(cartao).join('')) || `<div class="card pad vazio">${t ? 'Nada encontrado nesta aba. Veja também as outras.' : { aguardando: 'Nenhuma entrega esperando.', rota: 'Nenhuma entrega na rua agora.', voltou: 'Nenhuma entrega voltou.', entregue: 'Nenhuma entrega nos últimos 30 dias.' }[F.aba] || 'Tudo conferido.'}</div>`; };
  shell('entregas', `${topo('Entregas', so ? 'Escolha o que vai levar e registre cada chegada.' : 'Monte a entrega e acompanhe até chegar no cliente.', so || !(P.lojas.length || me.is_vendedor) || (me.soLeitura && !me.unidade) ? '' : `<button type="button" class="btn" id="en-nova">${ic('plus', 18)} Nova entrega</button>`, false)}
${velho ? `<div class="aviso laranja" style="margin-bottom:14px">${ic('info')}<div><b>Sem internet.</b> Estas são as entregas que já estavam com você. Pode registrar normalmente: sobe quando o sinal voltar. Não feche o SILO.</div></div>` : ''}
${so ? '' : `<button type="button" class="btn sec" id="en-rel" style="margin-bottom:14px">${ic('print', 18)} Relatório</button>`}<div class="cor-abas" role="tablist">${abas.map(([k, l]) => `<button role="tab" data-en-aba="${k}" class="${F.aba === k ? 'on' : ''}">${l} (${L[k].length})</button>`).join('')}</div>
<form class="nf-f" id="en-bf">${so ? '' : `<select class="inp" id="en-t" aria-label="Quem leva"><option value="">Todas</option>${[['ita', 'Loja Itanhandu'], ['pa', 'Loja Pouso Alto'], ['fabrica', 'Fábrica']].map(([v, l]) => `<option value="${v}" ${F.tipo === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`}<input class="inp" type="search" id="en-b" value="${esc(F.busca)}" placeholder="Cliente, endereço ou nota" aria-label="Buscar entrega"><button class="btn sec" type="submit">Buscar</button></form>
<div id="en-l">${lista()}</div>
${F.aba === 'levar' ? `<div class="en-sai" id="en-sai" ${F.sel.size ? '' : 'hidden'}><button type="button" class="btn">Sair com ${F.sel.size}${pSel()}</button></div>` : ''}`);
  const cada = (s, f) => $app.querySelectorAll(s).forEach(f), de = (b) => P.entregas.find((x) => x.id === Number(b.closest('[data-en]').dataset.en));
  const faz = (s, f) => cada(s, (b) => (b.onclick = async () => { b.disabled = true; try { if ((await f(b)) !== false) return render(); } catch (e) { erro(e); } b.disabled = false; }));
  cada('[data-en-aba]', (b) => (b.onclick = () => { F.aba = b.dataset.enAba; render(); }));
  document.getElementById('en-bf').onsubmit = (e) => { e.preventDefault(); F.busca = document.getElementById('en-b').value.trim(); render(); };
  document.getElementById('en-b').onsearch = (e) => { if (!e.target.value && F.busca) { F.busca = ''; render(); } };
  const tp = document.getElementById('en-t'); if (tp) tp.onchange = () => { F.tipo = tp.value; render(); };
  const rl = document.getElementById('en-rel'); if (rl) rl.onclick = enRelatorio; const nv = document.getElementById('en-nova'); if (nv) nv.onclick = () => enEscolheVenda(P, quem);
  cada('[data-en-d]', (d) => (d.ontoggle = () => { const id = de(d).id; d.open ? F.ab.add(id) : F.ab.delete(id); }));
  cada('[data-en-ed]', (b) => (b.onclick = () => enForm(P, quem, de(b), null)));
  cada('[data-en-foto]', (b) => (b.onclick = () => { const x = de(b); enVerFoto(x, x.eventos.find((v) => v.foto === b.dataset.enFoto)); }));
  cada('[data-en-f]', (b) => (b.onclick = () => enConcluir(de(b), b.dataset.enF)));
  faz('[data-en-largar]', (b) => (confirm(`A entrega de ${de(b).cliente} volta para a lista. Confirma?`) ? q(sb.rpc('entrega_sair', { p_ids: [de(b).id], p_ok: false })) : false));
  faz('[data-en-x]', async (b) => { const m = prompt(`Cancelar a entrega de ${de(b).cliente}. Qual o motivo?`); if (!m || m.trim().length < 3) return false; await q(sb.rpc('entrega_cancelar', { p_id: de(b).id, p_motivo: m.trim() })); toast('Entrega cancelada.'); });
  faz('[data-en-cx]', async (b) => { const x = de(b); if (!confirm(`${x.entregador} entregou ${brl(x.recebido)} (${EN_FORMA[x.recebido_forma] || ''}) da entrega de ${x.cliente}?`)) return false; await q(sb.rpc('entrega_caixa', { p_id: x.id })); toast('Recebimento conferido.'); });
  faz('[data-en-re]', async (b) => { const f = naFila(de(b).id); f.erro = null; await enFila('readwrite', (s) => s.put(f)); await enviaFila(); });
  faz('[data-en-desc]', async (b) => { const f = naFila(de(b).id); if (!confirm('Descartar este registro? A foto que não foi enviada será perdida.')) return false; await enFila('readwrite', (s) => s.delete(f.uid)); });
  if (fila.some((x) => !x.erro) && navigator.onLine) enTenta();
  const bar = document.getElementById('en-sai');
  cada('[data-en-sel]', (c) => (c.onchange = () => { const id = de(c).id; c.checked ? F.sel.add(id) : F.sel.delete(id); bar.hidden = !F.sel.size; bar.querySelector('button').textContent = `Sair com ${F.sel.size}${pSel()}`; }));
  if (bar) bar.querySelector('button').onclick = async (e) => { const b = e.target; b.disabled = true; try { const n = await q(sb.rpc('entrega_sair', { p_ids: [...F.sel], p_ok: true })); F.sel.clear(); toast(`Boa viagem! ${n} entrega${n > 1 ? 's' : ''} com você. 🚚`, 3500); render(); } catch (er) { erro(er); b.disabled = false; } };
}
function enModal(html, cls = '') { const w = document.createElement('div'); w.className = 'modal-fundo'; w.innerHTML = `<div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div>`; document.body.appendChild(w); w.onclick = (e) => { if (e.target.closest('[data-x]')) w.remove(); }; return w; }
async function enVerFoto(x, v) {
  const w = enModal(`<h2 style="font-size:24px">${esc(x.cliente)}</h2><p style="color:var(--suave)">${EN_EV[v.t]} · ${trHora(v.feito || v.em)} · ${esc(v.quem || '')}<br>Chegou no sistema em ${trHora(v.em)}</p><div class="en-ft">Carregando a foto…</div>
<div class="acoes" style="justify-content:flex-end;margin-top:12px">${v.lat != null ? `<a class="btn sec" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${Number(v.lat)},${Number(v.lon)}">Onde foi tirada</a>` : '<small style="color:var(--suave)">Foto sem localização</small>'}<button type="button" class="btn" data-x>Fechar</button></div>`);
  try { const { data, error } = await sb.storage.from('entregas').createSignedUrl(v.foto, 3600); if (error) throw error; const i = new Image(); i.alt = 'Foto da entrega'; i.src = data.signedUrl; w.querySelector('.en-ft').replaceChildren(i); } catch (e) { w.querySelector('.en-ft').textContent = 'Não consegui abrir a foto. Tente de novo.'; }
}
/* ---- relatório das entregas: imprimir e mandar no WhatsApp ---- */
const EN_SIT = { aguardando: 'Aguardando', rota: 'Na rua', entregue: 'Entregue', voltou: 'Não entregue', cancelada: 'Cancelada' };
const enSit = (x) => (x.status === 'voltou' && x.motivo ? x.motivo : EN_SIT[x.status]);
const enLeva = (x) => x.entregador || (x.tipo === 'fabrica' ? 'Fábrica' : 'Carro da loja');
function enRelMonta(l) {
  const c = (f) => l.filter(f).length, rec = l.filter((x) => x.status === 'entregue' && Number(x.recebido) > 0), soma = (a) => a.reduce((s, x) => s + Number(x.recebido), 0), P = {};
  l.filter((x) => x.entregador && ['entregue', 'voltou'].includes(x.status)).forEach((x) => { const p = (P[x.entregador] = P[x.entregador] || { ok: 0, nao: 0, v: 0 }); if (x.status === 'entregue') { p.ok++; p.v += Number(x.recebido || 0); } else p.nao++; });
  return { l, peso: pesoTx(l.flatMap((x) => x.itens || [])), n: l.length, sit: Object.keys(EN_SIT).map((k) => [EN_SIT[k], c((x) => x.status === k)]).filter((a) => a[1]), formas: Object.keys(EN_FORMA).map((k) => [EN_FORMA[k], soma(rec.filter((x) => x.recebido_forma === k))]).filter((a) => a[1] > 0),
    total: soma(rec), falta: soma(rec.filter((x) => !x.conferido)), quem: Object.entries(P).sort((a, b) => b[1].ok - a[1].ok) };
}
const enQuem = ([k, p]) => `${k}: ${p.ok} entregue${p.ok === 1 ? '' : 's'}${p.nao ? `, ${p.nao} não entregue${p.nao === 1 ? '' : 's'}` : ''}${p.v ? `, recebeu ${brl(p.v)}` : ''}`;
function enRelTexto(r, per, filtro) {
  return ['🚚 *Relatório de entregas*', per, filtro || null, '', `*${r.n} entrega${r.n === 1 ? '' : 's'}*`, ...r.sit.map(([k, n]) => `▪️ ${k}: ${n}`), ...(r.peso ? [`⚖️ Peso total: ${r.peso}`] : []), ...(r.quem.length ? ['', '*Por entregador*', ...r.quem.map((q1) => '▪️ ' + enQuem(q1))] : []),
    ...(r.total ? ['', `*Recebido na entrega: ${brl(r.total)}*`, ...r.formas.map(([k, v]) => `▪️ ${k}: ${brl(v)}`), r.falta ? `⚠️ Falta conferir: ${brl(r.falta)}` : '✅ Tudo conferido'] : []), '', '*Entregas*',
    ...r.l.map((x) => `${x.status === 'entregue' ? '✅' : x.status === 'voltou' ? '❌' : '🕒'} ${dataBR(x.data).slice(0, 5)} · ${x.cliente}${x.nota ? ' · nota ' + x.nota : ''} · ${enSit(x)} · ${enLeva(x)}${Number(x.recebido) > 0 ? ' · ' + brl(x.recebido) : ''}`), '', '🌱 Rede do Campo - Trato Bom'].filter((x) => x !== null).join('\n');
}
function enRelImprime(r, per, filtro) {
  document.querySelectorAll('.tr-folha').forEach((e) => e.remove()); const f = document.createElement('div'); f.className = 'tr-folha tf-cor tf-ent';
  f.innerHTML = `<header><img src="logo.png" alt=""><div><h1>Relatório de entregas</h1><p>${esc(per)}${filtro ? ' · ' + esc(filtro) : ''}</p><p>Impresso em ${trHora(new Date())}</p></div></header>
<p class="tf-qt"><b>${r.n} entrega${r.n === 1 ? '' : 's'}</b> · ${r.sit.map(([k, n]) => `${k}: ${n}`).join(' · ')}</p>
<table><thead><tr><th></th><th>Dia</th><th>Cliente</th><th>Quem leva</th><th>Situação</th><th>Recebido</th></tr></thead><tbody>${r.l.map((x, i) => `<tr><td>${i + 1}</td><td>${dataBR(x.data).slice(0, 5)}</td><td><b>${esc(x.cliente)}</b><small>${esc(x.endereco)}</small><small>${x.nota ? `Nota ${esc(x.nota)} · ` : ''}${esc(curtoUnid(x.unidade))}${x.autor ? ` · lançada por ${esc(x.autor)}` : ''}${pesoTx(x.itens) ? ` · ${pesoTx(x.itens).split(' (')[0]}` : ''}</small></td><td>${esc(enLeva(x))}</td><td>${esc(enSit(x))}${x.status === 'entregue' && x.recebeu ? `<small>Recebeu: ${esc(x.recebeu)}</small>` : ''}${x.status !== 'voltou' && Number(x.tentativas) ? `<small>${x.tentativas} tentativa${x.tentativas > 1 ? 's' : ''} antes</small>` : ''}</td><td>${Number(x.recebido) > 0 ? `<b>${brl(x.recebido)}</b><small>${EN_FORMA[x.recebido_forma] || ''}${x.conferido ? '' : ' · falta conferir'}</small>` : x.pag === 'pago' ? 'já pago' : x.pag === 'prazo' ? 'a prazo' : `<small>a receber ${brl(x.receber)}</small>`}</td></tr>`).join('')}</tbody></table>
<div class="tf-fim">${r.peso ? `<p><b>Peso total: ${r.peso}</b></p>` : ''}${r.quem.map((k) => `<p>${esc(enQuem(k))}</p>`).join('')}${r.total ? `<p><b>Recebido na entrega: ${brl(r.total)}</b> (${r.formas.map(([k, v]) => `${k} ${brl(v)}`).join(' · ')})${r.falta ? ` · falta conferir ${brl(r.falta)}` : ' · tudo conferido'}</p>` : ''}</div>`;
  soltaFolha(f);
}
async function enRelImagens(r, per, filtro) { // desenhada no aparelho; lista comprida vira mais de uma imagem
  const L = 1080, M = 56, BC = '"Barlow Condensed"', N = '600 28px Barlow', T0 = '400 25px Barlow', CZ = '#6B6358', VD = '#0E6B34', PR = '#3B2A12';
  try { await Promise.all([`700 40px ${BC}`, T0, N].map((f) => document.fonts.load(f))); } catch (e) {}
  const logo = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'logo.png'; });
  const res = [...r.sit.map(([k, n]) => [k, String(n)]), ...(r.peso ? [['Peso total', r.peso]] : []), ...r.formas.map(([k, v]) => ['Recebido em ' + k, brl(v)]), ...(r.falta ? [['Falta conferir', brl(r.falta)]] : [])], POR = 22, pgs = []; for (let i = 0; i < r.l.length; i += POR) pgs.push(r.l.slice(i, i + POR));
  const out = []; for (let p = 0; p < pgs.length; p++) {
    const cv = document.createElement('canvas'), x = cv.getContext('2d'), rs = p ? [] : res, qm = p ? [] : r.quem; cv.width = L; cv.height = 270 + (p ? 0 : 74 + rs.length * 40 + qm.length * 38 + 20) + pgs[p].length * 104 + 50;
    const T = (t, px, py, f, cor, al, w) => { x.font = f; x.fillStyle = cor; x.textAlign = al || 'left'; let s = String(t); if (w && x.measureText(s).width > w) { while (s.length > 1 && x.measureText(s + '…').width > w) s = s.slice(0, -1); s += '…'; } x.fillText(s, px, py); };
    x.fillStyle = '#fff'; x.fillRect(0, 0, L, cv.height); if (logo) x.drawImage(logo, M, 36, 330, (330 * logo.height) / logo.width);
    T('ENTREGAS', L - M, 90, `700 58px ${BC}`, '#0B3D22', 'right'); T(per, L - M, 132, N, PR, 'right', 600); T([filtro, pgs.length > 1 ? `página ${p + 1} de ${pgs.length}` : ''].filter(Boolean).join(' · '), L - M, 170, T0, CZ, 'right', 600); x.fillStyle = VD; x.fillRect(0, 212, L, 8);
    let y = 270; if (!p) { T(`${r.n} entrega${r.n === 1 ? '' : 's'}${r.total ? ` · ${brl(r.total)} recebidos` : ''}`, M, y + 10, `700 44px ${BC}`, '#0B3D22', 'left', L - 2 * M); y += 58; rs.forEach(([k, v]) => { T(k, M, y, T0, PR); T(v, L - M, y, N, PR, 'right'); y += 40; }); qm.forEach((k) => { T(enQuem(k), M, y, T0, CZ, 'left', L - 2 * M); y += 38; }); y += 36; }
    pgs[p].forEach((e) => { const cor = e.status === 'entregue' ? VD : e.status === 'voltou' ? '#B3261E' : '#8A5A00', st = enSit(e); x.fillStyle = '#E7E2D6'; x.fillRect(M, y - 30, L - 2 * M, 2); x.font = N; const w = Math.min(x.measureText(st).width, 380); T(st, L - M, y + 10, N, cor, 'right', 380); T(e.cliente, M, y + 10, N, PR, 'left', L - 2 * M - w - 30);
      const v = Number(e.recebido) > 0 ? brl(e.recebido) : ''; if (v) T(v, L - M, y + 48, N, PR, 'right'); T(`${dataBR(e.data).slice(0, 5)} · ${enLeva(e)}${e.nota ? ' · nota ' + e.nota : ''} · ${curtoUnid(e.unidade)}`, M, y + 48, T0, CZ, 'left', L - 2 * M - (v ? 200 : 0)); y += 104; });
    out.push(await new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('Não consegui montar a imagem.'))), 'image/png')));
  } return out;
}
function enRelatorio() {
  const h = hojeISO(), mais = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }, ds = new Date(h + 'T12:00:00').getDay();
  const PER = { hoje: ['Hoje', h, h], ontem: ['Ontem', mais(h, -1), mais(h, -1)], semana: ['Esta semana', mais(h, -((ds + 6) % 7)), mais(h, 6 - ((ds + 6) % 7))], mes: ['Este mês', h.slice(0, 8) + '01', mais(mais(h.slice(0, 8) + '01', 31).slice(0, 8) + '01', -1)] };
  const F = { ini: h, fim: h, un: '', quem: '', sit: '' }; let D0 = [], vez = 0, vi = 0;
  const w = enModal(`<h2 style="font-size:24px">Relatório de entregas</h2><div class="pc-chips" style="margin:10px 0">${Object.entries(PER).map(([k, a]) => `<button type="button" class="chip-btn" data-p="${k}">${a[0]}</button>`).join('')}</div>
<div class="pc-dois"><label class="campo">De<input class="inp" type="date" data-c="ini" value="${h}"></label><label class="campo">Até<input class="inp" type="date" data-c="fim" value="${h}"></label></div>
<div class="er-f"><label class="campo">Loja<select class="inp" data-c="un"><option value="">Todas</option><option value="ita">Itanhandu</option><option value="pa">Pouso Alto</option></select></label><label class="campo">Quem leva<select class="inp" data-c="quem"></select></label><label class="campo">Situação<select class="inp" data-c="sit"><option value="">Todas, menos canceladas</option><option value="entregue">Entregues</option><option value="voltou">Não entregues</option><option value="abertas">Por entregar</option><option value="cancelada">Canceladas</option></select></label></div>
<div class="er-r" aria-live="polite"></div><button type="button" class="btn sec tr-larg" data-x>Fechar</button>`, 'pc-form'), cx = w.querySelector('.er-r'), C = (k) => w.querySelector(`[data-c="${k}"]`), sai = () => { w.remove(); window.removeEventListener('hashchange', sai); }; window.addEventListener('hashchange', sai);
  const pinta = () => {
    const r = enRelMonta(D0.filter((x) => (!F.un || x.unidade === F.un) && (!F.quem || enLeva(x) === F.quem) && (F.sit === '' ? x.status !== 'cancelada' : F.sit === 'abertas' ? ['aguardando', 'rota'].includes(x.status) : x.status === F.sit))), eu = ++vi;
    const per = F.ini === F.fim ? dataBR(F.ini) : `${dataBR(F.ini)} a ${dataBR(F.fim)}`, filtro = [F.un && curtoUnid(F.un), F.quem, F.sit && C('sit').selectedOptions[0].textContent].filter(Boolean).join(' · ');
    if (!r.n) { cx.innerHTML = '<div class="vazio" style="padding:18px 0">Nenhuma entrega neste período.</div>'; return; }
    cx.innerHTML = `<div class="cc-tot"><span>${r.n} entrega${r.n === 1 ? '' : 's'}</span>${r.total ? `<b>${brl(r.total)}</b>` : ''}</div><div class="en-ch">${r.sit.map(([k, n]) => `<span class="chip cinza">${k}: ${n}</span>`).join('')}${r.formas.map(([k, v]) => `<span class="chip ok">${k} ${brl(v)}</span>`).join('')}${r.falta ? `<span class="chip al">Falta conferir ${brl(r.falta)}</span>` : ''}</div>${pesoLn(r.l.flatMap((x) => x.itens || []))}
<div class="cc-lista" style="margin:12px 0">${r.l.map((x) => `<div class="cc-n"><b>${esc(x.cliente)}</b><div><span>${dataBR(x.data).slice(0, 5)} · ${esc(enLeva(x))}${x.nota ? ' · nota ' + esc(x.nota) : ''}</span><span>${Number(x.recebido) > 0 ? brl(x.recebido) : ''}</span></div><div class="${x.status === 'voltou' ? 'cc-at' : x.status === 'entregue' ? 'cc-ok' : ''}"><span>${esc(enSit(x))}</span></div></div>`).join('')}</div>
<div class="er-b"><button type="button" class="btn or-zap" data-img disabled>${ic('chat', 20)} <span>Preparando a imagem…</span></button><button type="button" class="btn sec" data-tx>${ic('chat', 20)} Enviar em texto no WhatsApp</button><button type="button" class="btn sec" data-imp>${ic('print', 18)} Imprimir</button><small data-dica></small></div>`;
    const texto = enRelTexto(r, per, filtro), im = cx.querySelector('[data-img]'), dica = cx.querySelector('[data-dica]');
    cx.querySelector('[data-imp]').onclick = () => enRelImprime(r, per, filtro);
    cx.querySelector('[data-tx]').onclick = async () => { if (encodeURIComponent(texto).length <= 6000) { window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank', 'noopener'); return; }
      try { await navigator.clipboard.writeText(texto); toast('O relatório é comprido, então copiei o texto. Abra a conversa no WhatsApp e cole.', 5000); } catch (e) { window.prompt('Copie o texto:', texto); } };
    enRelImagens(r, per, filtro).then((bl) => { if (eu !== vi || !im.isConnected) return; const ar = bl.map((b, k) => new File([b], `entregas-${F.ini}${F.fim !== F.ini ? '-a-' + F.fim : ''}${bl.length > 1 ? '-' + (k + 1) : ''}.png`, { type: 'image/png' })), fone = matchMedia('(pointer: coarse)').matches, varias = ar.length > 1;
      const envia = fone && !!(navigator.canShare && navigator.canShare({ files: ar })), copia = !fone && !varias && !!(navigator.clipboard && window.ClipboardItem); im.disabled = false; im.querySelector('span').textContent = envia || copia ? `Enviar ${varias ? ar.length + ' imagens' : 'imagem'} no WhatsApp` : varias ? `Baixar as ${ar.length} imagens` : 'Baixar a imagem';
      dica.textContent = envia ? 'Toque, escolha o WhatsApp e depois o contato ou grupo.' : copia ? 'A imagem é copiada e o WhatsApp abre. Escolha a conversa e cole (Ctrl + V).' : 'Baixe e anexe na conversa.';
      const baixa = () => ar.forEach((f, k) => setTimeout(() => { const l = document.createElement('a'); l.href = URL.createObjectURL(f); l.download = f.name; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5000); }, k * 400));
      im.onclick = async () => { if (envia) { try { await navigator.share({ files: ar }); } catch (e) { if (e.name !== 'AbortError') { baixa(); toast('Não consegui abrir o WhatsApp. Baixei a imagem para você anexar.', 4500); } } return; }
        if (copia) { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': ar[0] })]); toast('Imagem copiada. Escolha a conversa e cole com Ctrl + V.', 5000); window.open('https://web.whatsapp.com/', '_blank', 'noopener'); return; } catch (e) {} } baixa(); };
    }).catch(() => { if (eu === vi && im.isConnected) { im.hidden = true; dica.textContent = 'Não consegui montar a imagem. Envie em texto.'; } });
  };
  const busca = async () => { const eu = ++vez; vi++; w.querySelectorAll('[data-p]').forEach((b) => b.classList.toggle('on', PER[b.dataset.p][1] === F.ini && PER[b.dataset.p][2] === F.fim)); if (!F.ini || !F.fim || F.fim < F.ini) { cx.innerHTML = '<div class="vazio" style="padding:18px 0">Confira as datas.</div>'; return; }
    cx.innerHTML = '<div class="vazio" style="padding:18px 0">Carregando…</div>'; try { const d = await q(sb.rpc('entregas_relatorio', { p_ini: F.ini, p_fim: F.fim })); if (eu !== vez || !w.isConnected) return; D0 = d;
      const qs = [...new Set(D0.map(enLeva))].sort(); if (!qs.includes(F.quem)) F.quem = ''; C('quem').innerHTML = '<option value="">Todos</option>' + qs.map((k) => `<option ${k === F.quem ? 'selected' : ''}>${esc(k)}</option>`).join(''); pinta(); } catch (e) { if (eu === vez) cx.innerHTML = `<div class="vazio">${esc(e.message || e)}</div>`; } };
  w.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { F.ini = C('ini').value = PER[b.dataset.p][1]; F.fim = C('fim').value = PER[b.dataset.p][2]; busca(); }));
  w.querySelectorAll('[data-c]').forEach((i) => (i.onchange = () => { F[i.dataset.c] = i.value; ['ini', 'fim'].includes(i.dataset.c) ? busca() : pinta(); })); busca();
}
function enEscolheVenda(P, quem) {
  const w = enModal(`<h2 style="font-size:24px">Qual é a venda?</h2><input class="inp" type="search" placeholder="Número da nota ou cliente" aria-label="Buscar venda" style="margin:10px 0"><div class="en-vs"><div class="vazio">Carregando…</div></div><p class="en-obs">A venda leva até 15 minutos para chegar do Órix.</p>
<div class="acoes" style="justify-content:space-between;margin-top:12px"><button type="button" class="btn sec" data-x>Cancelar</button><button type="button" class="btn sec" data-mao>Preencher sem escolher a venda</button></div>`);
  const cx = w.querySelector('.en-vs'), inp = w.querySelector('input'); let vez = 0, tm = 0;
  const busca = async () => { const eu = ++vez; try { const l = await q(sb.rpc('entrega_vendas', { p_busca: inp.value.trim() || null })); if (eu !== vez) return;
    cx.innerHTML = l.map((v, i) => `<button type="button" data-v="${i}" ${v.entrega ? 'disabled' : ''}><span><b>${esc(v.cliente)}</b><small>Nota ${esc(v.nota)} · ${dataBR(v.data).slice(0, 5)} · ${esc(v.forma || '')}${v.vendedor ? ' · ' + esc(v.vendedor) : ''}${v.itens && v.itens[0] ? '<br>' + esc(v.itens[0].n) + (v.itens.length > 1 ? ` e mais ${v.itens.length - 1}` : '') : ''}</small></span><span>${brl(v.valor)}${v.entrega ? '<small>já tem entrega</small>' : ''}</span></button>`).join('') || `<div class="vazio">${inp.value.trim() ? 'Nenhuma venda encontrada nos últimos 20 dias.' : 'Busque pelo número da nota ou pelo cliente.'}</div>`;
    cx.querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => { w.remove(); enForm(P, quem, null, l[+b.dataset.v]); })); } catch (e) { if (eu === vez) cx.innerHTML = `<div class="vazio">${esc(e.message || e)}</div>`; } };
  inp.oninput = () => { clearTimeout(tm); tm = setTimeout(busca, 350); }; w.querySelector('[data-mao]').onclick = () => { w.remove(); enForm(P, quem, null, null); }; busca();
}
function enForm(P, quem, e, v) { // e = entrega que já existe; v = venda escolhida
  const me = S.me, gen = v && /^(ENTREGAS?|CONSUMIDOR FINAL)\b/i.test(v.cliente), un = e ? e.unidade : v ? v.unidade : P.lojas.includes(me.unidade) ? me.unidade : P.lojas[0] || me.unidade || 'ita';
  const x = e || { cliente: v && !gen ? v.cliente : '', nota: v ? v.nota : '', valor: v ? v.valor : null, dia: hojeISO(), pag: v && v.forma === 'A prazo' ? 'prazo' : '', receber: v ? v.valor : null };
  const dia = x.dia < hojeISO() ? hojeISO() : x.dia, op = (l, s) => l.map(([k, t]) => `<option value="${k}" ${k === (s || '') ? 'selected' : ''}>${t}</option>`).join(''), its = (e ? e.itens : v && v.itens) || [];
  const leg = (t, u) => { const n = quem(t, u); return n.length ? ` (${n.map(esc).join(', ')})` : ''; };
  const w = enModal(`<form class="pc-form" autocomplete="off"><h2 style="font-size:24px">${e ? (e.status === 'voltou' ? 'Remarcar entrega' : 'Alterar entrega') : 'Nova entrega'}</h2>
${x.nota ? `<p class="en-obs" style="margin:0">Nota <b>${esc(x.nota)}</b>${x.valor ? ' · ' + brl(x.valor) : ''}${its.length ? '<br>' + its.map((i) => `${enQt(i.q)} × ${esc(i.n)}`).join('<br>') : ''}</p>${pesoLn(its)}` : ''}
${!e && !v && P.lojas.length > 1 ? `<label class="campo">Loja<select class="inp" name="unidade">${op([['ita', 'Itanhandu'], ['pa', 'Pouso Alto']], un)}</select></label>` : ''}
${!v && !(e && e.itens) ? `<label class="campo">Número da nota, se já tiver<input class="inp" name="nota" inputmode="numeric" maxlength="15" value="${esc(x.nota || '')}"></label><label class="campo">Produtos<textarea class="inp" name="produtos" maxlength="600" placeholder="Ex.: 40 sacos de soja">${esc(x.produtos || '')}</textarea></label>` : ''}
<div class="en-cl"><label class="campo">Cliente<input class="inp" name="cliente" required minlength="3" maxlength="120" value="${esc(x.cliente)}" placeholder="Nome de quem vai receber"></label><div class="pc-res"></div></div>
<label class="campo">Celular<input class="inp" name="celular" type="tel" maxlength="30" value="${esc(x.celular || '')}" placeholder="(35) 9…"></label>
<label class="campo">Endereço<textarea class="inp" name="endereco" required minlength="3" maxlength="300" placeholder="Rua, número, bairro e cidade, ou nome do sítio">${esc(x.endereco || '')}</textarea></label>
<label class="campo">Referência<input class="inp" name="referencia" maxlength="300" value="${esc(x.referencia || '')}" placeholder="Ex.: portão verde, depois da ponte"></label>
<div class="pc-dois"><label class="campo">Dia<input class="inp" name="dia" type="date" required min="${hojeISO()}" value="${dia}"></label><label class="campo">Horário<input class="inp" name="horario" list="en-hs" maxlength="60" value="${esc(x.horario || '')}" placeholder="Ex.: até as 11h"></label></div><datalist id="en-hs"><option>De manhã</option><option>À tarde</option><option>Qualquer horário</option></datalist>
<label class="campo">Quem leva<select class="inp" name="tipo" required>${op([['', 'Escolha'], ['loja', 'Carro da loja' + leg('loja', un)], ['fabrica', 'Caminhão da fábrica' + leg('fabrica', un)]], x.tipo)}</select></label>
<label class="campo">Pagamento<select class="inp" name="pag" required>${op([['', 'Escolha'], ['pago', 'Já está pago'], ['prazo', 'A prazo (na conta)'], ['receber', 'Receber na entrega']], x.pag)}</select></label>
<div class="en-rc" hidden><div class="pc-dois"><label class="campo">Valor a receber<input class="inp" name="receber" inputmode="decimal" maxlength="14" value="${enVal(x.receber)}"></label><label class="campo">Forma<select class="inp" name="forma">${op([['', 'Escolha'], ['dinheiro', 'Dinheiro'], ['cartao', 'Cartão'], ['pix', 'Pix']], x.forma)}</select></label></div><label class="campo" data-tr>Levar troco para, se precisar<input class="inp" name="troco" inputmode="decimal" maxlength="14" value="${enVal(x.troco)}"></label></div>
<label class="campo">Observação<textarea class="inp" name="obs" maxlength="400" placeholder="O que o entregador precisa saber">${esc(x.obs || '')}</textarea></label>
<div class="acoes" style="justify-content:flex-end"><button type="button" class="btn sec" data-x>Cancelar</button><button class="btn" type="submit">${ic('check', 18)} ${e && e.status === 'voltou' ? 'Remarcar' : 'Salvar entrega'}</button></div></form>`);
  const f = w.querySelector('form'), C = f.elements, res = w.querySelector('.pc-res'); let cod = x.cliente_cod || '', vez = 0, tm = 0;
  const pg = () => { w.querySelector('.en-rc').hidden = C.pag.value !== 'receber'; w.querySelector('[data-tr]').hidden = C.forma.value !== 'dinheiro'; }; C.pag.onchange = C.forma.onchange = pg; pg();
  if (C.unidade) C.unidade.onchange = () => { C.tipo.options[1].textContent = 'Carro da loja' + (quem('loja', C.unidade.value).length ? ` (${quem('loja', C.unidade.value).join(', ')})` : ''); };
  const poe = (c, troca) => { cod = c.codigo || ''; const en = c.endereco ? c.endereco + (c.cidade && !semAcento(c.endereco).includes(semAcento(c.cidade)) ? ', ' + c.cidade : '') : ''; if (troca) C.cliente.value = c.nome; if (troca || !C.celular.value) C.celular.value = c.celular || ''; if (troca || !C.endereco.value) C.endereco.value = en; if (troca || !C.referencia.value) C.referencia.value = c.referencia || ''; res.innerHTML = ''; };
  const acha = async (auto) => { const t = C.cliente.value.trim(), eu = ++vez; if (t.length < 3) { res.innerHTML = ''; return; } try { const l = await q(sb.rpc('entrega_clientes', { p_busca: t })); if (eu !== vez || !w.isConnected) return;
    if (auto) { const m = l.filter((c) => semAcento(c.nome).trim() === semAcento(t)); if (m.length && (m[0].o === 1 || m.length === 1)) poe(m[0], false); return; }
    res.innerHTML = l.map((c, i) => `<button type="button" data-c="${i}"><b>${esc(c.nome)}</b><small>${c.o === 1 ? 'última entrega: ' : ''}${esc([c.endereco, c.cidade].filter(Boolean).join(', ') || 'sem endereço no cadastro')}</small></button>`).join(''); res.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => poe(l[+b.dataset.c], true))); } catch (er) { res.innerHTML = ''; } };
  C.cliente.oninput = () => { cod = ''; clearTimeout(tm); tm = setTimeout(() => acha(false), 350); }; if (!e && x.cliente) acha(true);
  f.onsubmit = async (ev) => { ev.preventDefault(); const bt = f.querySelector('[type=submit]'), g = (n) => (C[n] ? C[n].value.trim() : ''); const rec = g('pag') === 'receber';
    if (rec && !(enNum(g('receber')) > 0 && g('forma'))) { toast('Informe quanto receber e a forma.', 4000); return; }
    if (C.produtos && !g('nota') && g('produtos').length < 3) { toast('Escreva os produtos ou o número da nota.', 4000); return; }
    bt.disabled = true;
    try { await q(sb.rpc('entrega_salvar', { p: { id: e ? e.id : null, unidade: C.unidade ? C.unidade.value : un, nota: C.nota ? g('nota') : x.nota || '', produtos: C.produtos ? g('produtos') : x.produtos || '', valor: x.valor == null ? '' : String(x.valor), cliente: g('cliente'), cliente_cod: cod, celular: g('celular'), endereco: g('endereco'), referencia: g('referencia'), dia: g('dia'), horario: g('horario'), tipo: g('tipo'), pag: g('pag'), receber: rec ? String(enNum(g('receber'))) : '', forma: rec ? g('forma') : '', troco: rec && g('forma') === 'dinheiro' && enNum(g('troco')) ? String(enNum(g('troco'))) : '', obs: g('obs') } }));
      w.remove(); toast(e ? 'Entrega atualizada.' : 'Entrega criada. O entregador já vê na lista dele.', 3500); if (!me._ent.leva) S._ent.aba = 'aguardando'; render(); } catch (er) { erro(er); bt.disabled = false; } };
}
async function enFotoPronta(arq, linhas) { // reduz e escreve data, hora e cliente na própria foto
  const u = URL.createObjectURL(arq), i = new Image(); await new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(new Error('Não consegui abrir a foto. Tire outra.')); i.src = u; });
  const k = Math.min(1, 1280 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
  const g = c.getContext('2d'); g.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); const t = Math.max(16, Math.round(c.width / 36)), h = linhas.length * t * 1.35 + t * 0.8;
  g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, c.height - h, c.width, h); g.fillStyle = '#fff'; g.font = `600 ${t}px sans-serif`; linhas.forEach((l, n) => g.fillText(l, t * 0.7, c.height - h + t * 1.3 + n * t * 1.35, c.width - t * 1.4));
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Não consegui guardar a foto. Tire outra.'))), 'image/jpeg', 0.72));
}
function enConcluir(x, tipo) {
  const T = { entregue: ['Entregue', 'Foto da entrega (se quiser)'], ninguem: ['Ninguém em casa', 'Tire uma foto do local, com a casa ou o portão aparecendo'], problema: ['Não deu para entregar', 'Foto (se ajudar)'] }[tipo], rec = tipo === 'entregue' && x.pag === 'receber';
  const w = enModal(`<form class="pc-form"><h2 style="font-size:24px">${T[0]}</h2><p style="color:var(--suave);margin:0"><b>${esc(x.cliente)}</b><br>${esc(x.endereco)}</p>
<label class="en-fo"><input type="file" name="foto" accept="image/*" capture="environment" ${tipo === 'ninguem' ? 'required' : ''}><span>📷 ${T[1]}</span><img hidden alt="Foto tirada"></label>
${tipo === 'entregue' ? '<label class="campo">Quem recebeu<input class="inp" name="recebeu" required minlength="2" maxlength="80" autocomplete="off" placeholder="Nome da pessoa"></label>' : ''}
${rec ? `<div class="pc-dois"><label class="campo">Valor recebido<input class="inp" name="recebido" inputmode="decimal" required maxlength="14" value="${enVal(x.receber)}"></label><label class="campo">Como pagou<select class="inp" name="rf">${Object.entries({ dinheiro: 'Dinheiro', cartao: 'Cartão', pix: 'Pix' }).map(([k, l]) => `<option value="${k}" ${x.forma === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>` : ''}
<label class="campo">${tipo === 'problema' ? 'O que aconteceu' : 'Observação'}<textarea class="inp" name="obs" maxlength="300" ${tipo === 'problema' ? 'required minlength="3"' : ''}></textarea></label>
<small style="color:var(--suave)">A localização é registrada só junto com a foto. Se o celular pedir, toque em permitir.</small>
<div class="acoes" style="justify-content:flex-end"><button type="button" class="btn sec" data-x>Voltar</button><button class="btn" type="submit">${ic('check', 18)} Registrar</button></div></form>`);
  const f = w.querySelector('form'), C = f.elements, im = w.querySelector('.en-fo img'); let pos = null, quando = null;
  C.foto.onchange = () => { const a = C.foto.files[0]; if (!a) return; quando = new Date(); im.src = URL.createObjectURL(a); im.hidden = false; w.querySelector('.en-fo span').textContent = '📷 Tirar outra';
    if (navigator.geolocation) pos = new Promise((ok) => { navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude, precisao: Math.round(p.coords.accuracy) }), () => ok(null), { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }); }); };
  f.onsubmit = async (ev) => { ev.preventDefault(); const a = C.foto.files[0], v = rec ? enNum(C.recebido.value) : null; if (rec && v == null) { toast('Informe quanto recebeu.'); return; }
    if (rec && v !== Number(x.receber) && !confirm(`Era para receber ${brl(x.receber)} e você anotou ${brl(v)}. Está certo?`)) return;
    const bt = f.querySelector('[type=submit]'); bt.disabled = true;
    try { const uid = crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2, 12), agora = quando || new Date(); let foto = null, l = null;
      if (a) { toast('Guardando a foto…', 3000); foto = await enFotoPronta(a, [`${T[0]} · ${dataBR(hojeISO())} ${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`, `${x.cliente}${x.nota ? ' · nota ' + x.nota : ''}`]); l = await pos; }
      const reg = { uid, pessoa: S.me.id, entrega: x.id, tipo, foto, dados: { feito_em: agora.toISOString(), obs: C.obs.value.trim(), recebeu: C.recebeu ? C.recebeu.value.trim() : '', recebido: v == null ? '' : String(v), recebido_forma: rec ? C.rf.value : '', foto: foto ? `${x.id}/${uid}.jpg` : '', ...(l || {}) } };
      await enFila('readwrite', (s) => s.put(reg)); await enEspera(enviaFila(), 25000); const fi = (await enNaFila()).find((y) => y.uid === uid); w.remove();
      toast(!fi ? 'Registrado! ✓' : fi.erro ? 'Não foi enviado: ' + fi.erro : 'Sem internet: ficou guardado no celular e sobe sozinho. Não feche o SILO.', fi ? 6000 : 3000); render();
    } catch (er) { erro(er); bt.disabled = false; } };
}
/* Correções: o sistema acha, a equipe acerta no Órix e o item sai sozinho da lista. */
const COR_T = { preco: ['Preço diferente', 'As duas lojas precisam ter o mesmo preço no Órix.'], sem_preco: ['Sem preço', 'Produto ativo, com estoque ou venda, e sem preço no Órix.'], custo: ['Abaixo do custo', 'O preço está menor que o custo. Confira também se o custo está certo. Só a gestão vê esta lista.'], estoque: ['Estoque negativo', 'Confira se falta lançar no Órix uma entrada, transferência ou ajuste. Esta lista é conferida toda noite: o que for acertado sai na manhã seguinte.'], barras: ['Código de barras repetido', 'O mesmo código de barras está em mais de um produto. Ao passar no leitor, pode sair o produto errado. A lista é conferida às 6:30 e às 12:30.'], outro: ['Outros', 'Outros pontos para conferir.'] };
async function vCorrecoes() {
  const F = S._cor || (S._cor = { t: 'preco', busca: '', mais: 60, sel: new Set() }), P = await q(sb.rpc('correcoes_painel')), g = P.gestor;
  const ab = P.itens.filter((x) => !x.resolvida_em && !x.ignorada_em), n = (t) => ab.filter((x) => x.tipo === t).length;
  const feitas = P.itens.filter((x) => x.resolvida_em).sort((a, b) => (a.resolvida_em < b.resolvida_em ? 1 : -1)), ign = P.itens.filter((x) => x.ignorada_em && !x.resolvida_em);
  const tipos = Object.keys(COR_T).filter((t) => n(t)), abas = [...tipos.map((t) => [t, COR_T[t][0], n(t)]), ['feitas', 'Corrigidas', feitas.length], ...(ign.length ? [['ign', 'Não é erro', ign.length]] : [])];
  if (!abas.some((x) => x[0] === F.t)) F.t = abas[0][0];
  const est = (v) => (v == null ? '—' : `<span class="${v < 0 ? 'cor-neg' : ''}">${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 3 })}</span>`), preco = (x) => x.tipo === 'preco' || x.tipo === 'sem_preco';
  const val = (v) => (v == null ? '—' : Number(v) > 0.05 ? brl(v) : 'sem preço');
  const linha = (x) => { const custo = x.tipo === 'custo', aberto = !x.resolvida_em && !x.ignorada_em;
    return `<div class="card pad cor-i" data-cor="${x.id}"><div class="cor-n${aberto ? ' cor-ck' : ''}">${aberto ? `<input type="checkbox" data-cor-marca ${F.sel.has(x.id) ? 'checked' : ''} aria-label="Marcar ${esc(x.nome || x.codigo)} para imprimir">` : ''}<b>${esc(x.nome || 'Produto ' + x.codigo)}</b><small>${x.tipo === 'outro' || x.tipo === 'barras' ? '' : 'Cód. ' + esc(x.codigo)}${aberto ? '' : ' · ' + COR_T[x.tipo][0]}${x.resolvida_em ? ' · corrigido em ' + trHora(x.resolvida_em) : ''}</small>${x.obs ? `<p class="cor-o">${esc(x.obs)}</p>` : ''}</div>
${x.tipo === 'outro' || x.tipo === 'barras' || !aberto ? '' : `<div class="cor-v">${x.tipo === 'estoque' ? `<span><small>Itanhandu</small>${est(x.ita)}</span><span><small>Pouso Alto</small>${est(x.pa)}</span>` : custo ? `<span><small>Custo</small>${val(x.custo)}</span><span><small>Preço</small>${val(x.ita == null ? x.pa : x.ita)}</span>` : `<span><small>Itanhandu</small>${val(x.ita)}</span><span><small>Pouso Alto</small>${val(x.pa)}</span>`}</div>`}
${aberto && x.certo ? `<div class="cor-c">Preço certo: <b>${brl(x.certo)}</b></div>` : ''}${aberto && x.parado && preco(x) ? '<p class="cor-p">Sem estoque e sem venda no último ano. Se não trabalham mais com ele, inative no Órix.</p>' : ''}
<div class="cor-a">${aberto && g && preco(x) ? '<button type="button" class="btn sec sg-b" data-cor-c>' + (x.certo ? 'Mudar preço certo' : 'Informar preço certo') + '</button>' : ''}${aberto && x.tipo === 'outro' ? '<button type="button" class="btn sg-b" data-cor-f>Resolvido</button>' : ''}${aberto && g ? '<button type="button" class="lnk" data-cor-x>não é erro</button>' : ''}${x.ignorada_em && !x.resolvida_em ? '<button type="button" class="lnk" data-cor-v>voltar para a lista</button>' : ''}</div></div>`; };
  const filtra = () => { const t = semAcento(F.busca).trim(), b = F.t === 'feitas' ? feitas : F.t === 'ign' ? ign : ab.filter((x) => x.tipo === F.t);
    return b.filter((x) => !t || semAcento(x.codigo + ' ' + (x.nome || '') + ' ' + (x.obs || '')).includes(t)); };
  const lista = () => { const l = filtra(), t = F.busca.trim();
    return l.slice(0, F.mais).map(linha).join('') + (l.length > F.mais ? `<button type="button" class="btn sec tr-larg" data-cor-mais>Mostrar mais (faltam ${l.length - F.mais})</button>` : '') || `<div class="card pad vazio">${t ? 'Nenhum produto encontrado.' : 'Nada por aqui.'}</div>`; };
  shell('correcoes', `${topo('Correções', 'Possíveis erros para acertar no Órix.', '', false)}
<div class="cor-abas" role="tablist">${abas.map(([k, l, q2]) => `<button role="tab" data-cor-t="${k}" class="${F.t === k ? 'on' : ''}">${l} (${q2})</button>`).join('')}</div>
${COR_T[F.t] ? `<div class="aviso" style="margin-bottom:14px">${ic('info')}<div>${COR_T[F.t][1]}${['outro', 'estoque', 'barras'].includes(F.t) ? '' : ' Depois de corrigido, o produto sai da lista sozinho em até 15 minutos, das 7h às 19h.'}</div></div>` : ''}
<div class="cor-f"><input class="inp" type="search" id="cor-b" value="${esc(F.busca)}" placeholder="Nome ou código" aria-label="Buscar produto">${COR_T[F.t] ? `<button type="button" class="btn sec" id="cor-imp">${ic('print', 18)} <span></span></button>` : ''}</div>${COR_T[F.t] ? `<div class="cor-s"><span id="cor-qt" aria-live="polite"></span><button type="button" class="lnk" id="cor-mt"></button><button type="button" class="lnk" id="cor-ml">Desmarcar tudo</button></div>` : ''}<div id="cor-l">${lista()}</div>`);
  // marcados desta aba (continuam marcados ao buscar outro produto); sem nada marcado, imprime a lista que está na tela
  const marcados = () => ab.filter((x) => x.tipo === F.t && F.sel.has(x.id));
  const conta = () => { const im = document.getElementById('cor-imp'); if (!im) return; const m = marcados().length, l = filtra(), todos = l.length && l.every((x) => F.sel.has(x.id)), mt = document.getElementById('cor-mt');
    im.querySelector('span').textContent = m ? `Imprimir (${m})` : 'Imprimir tudo'; document.getElementById('cor-qt').textContent = m ? `${m} ${m > 1 ? 'marcados' : 'marcado'}` : 'Marque o que quer imprimir';
    mt.hidden = !l.length || !!todos; mt.textContent = F.busca.trim() ? `Marcar os ${l.length} da busca` : `Marcar os ${l.length}`; document.getElementById('cor-ml').hidden = !m; };
  const redes = () => { document.getElementById('cor-l').innerHTML = lista(); liga(); conta(); };
  const liga = () => { const mais = $app.querySelector('[data-cor-mais]'); if (mais) mais.onclick = () => { F.mais += 100; redes(); }; $app.querySelectorAll('[data-cor]').forEach((d) => { const id = Number(d.dataset.cor), x = P.itens.find((y) => y.id === id);
    const faz = async (b, acao, msg) => { b.disabled = true; try { await q(sb.rpc('correcao_editar', { p_id: id, p_acao: acao })); toast(msg); render(); } catch (e) { erro(e); b.disabled = false; } };
    const em = (s, f) => { const b = d.querySelector(s); if (b) b.onclick = () => f(b); };
    const ck = d.querySelector('[data-cor-marca]'); if (ck) ck.onchange = () => { if (ck.checked) F.sel.add(id); else F.sel.delete(id); conta(); };
    em('[data-cor-x]', (b) => faz(b, 'ignorar', 'Tirado da lista.')); em('[data-cor-v]', (b) => faz(b, 'voltar', 'Voltou para a lista.')); em('[data-cor-f]', (b) => faz(b, 'feita', 'Marcado como resolvido.')); em('[data-cor-c]', () => abrePrecoCerto(x)); }); };
  $app.querySelectorAll('[data-cor-t]').forEach((b) => (b.onclick = () => { F.t = b.dataset.corT; F.mais = 60; render(); }));
  const imp = document.getElementById('cor-imp'); if (imp) { imp.onclick = () => { const m = marcados(), l = m.length ? m : filtra(); if (l.length) imprimeCorrecoes(F.t, l, m.length ? '' : F.busca.trim()); else toast('Nada para imprimir.'); };
    document.getElementById('cor-mt').onclick = () => { filtra().forEach((x) => F.sel.add(x.id)); redes(); }; document.getElementById('cor-ml').onclick = () => { marcados().forEach((x) => F.sel.delete(x.id)); redes(); }; }
  document.getElementById('cor-b').oninput = (e) => { F.busca = e.target.value; F.mais = 60; redes(); };
  liga(); conta();
}
function imprimeCorrecoes(t, l, busca) { // imprime a lista inteira da aba (ou só o que foi buscado), com espaço para anotar
  document.querySelectorAll('.tr-folha').forEach((e) => e.remove()); const f = document.createElement('div'); f.className = 'tr-folha tf-cor';
  const v = (n) => (n == null ? '—' : Number(n) > 0.05 ? brl(n) : 'sem preço'), e = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 3 }));
  const nome = (x, p) => `<b>${esc(x.nome || 'Produto ' + x.codigo)}</b>${p && x.parado ? '<small>Sem estoque e sem venda no último ano</small>' : ''}`;
  const precos = [['Código', 'Produto', 'Itanhandu', 'Pouso Alto', 'Preço certo'], (x) => [esc(x.codigo), nome(x, true), v(x.ita), v(x.pa), x.certo ? `<b>${brl(x.certo)}</b>` : '']];
  const [cab, lin] = { preco: precos, sem_preco: precos, custo: [['Código', 'Produto', 'Custo', 'Preço', 'Anotação'], (x) => [esc(x.codigo), nome(x), v(x.custo), v(x.ita == null ? x.pa : x.ita), '']],
    estoque: [['Código', 'Produto', 'Itanhandu', 'Pouso Alto', 'Contagem'], (x) => [esc(x.codigo), nome(x), e(x.ita), e(x.pa), '']],
    barras: [['Código de barras', 'Produtos com o mesmo código', 'Anotação'], (x) => [esc(x.codigo), esc(x.obs || '').replace(/\n/g, '<br>'), '']], outro: [['O que conferir', 'Anotação'], (x) => [nome(x) + (x.obs ? `<small>${esc(x.obs)}</small>` : ''), '']] }[t];
  f.innerHTML = `<header><img src="logo.png" alt=""><div><h1>${COR_T[t][0]}</h1><p>Correções para fazer no Órix · ${dataBR(hojeISO())}</p></div></header>
<p class="tf-qt">${l.length} ${l.length > 1 ? 'itens' : 'item'}${busca ? ` com "${esc(busca)}"` : ''}. Marque o quadradinho depois de corrigir.</p>
<table class="tf-${t}"><thead><tr><th></th>${cab.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${l.map((x) => `<tr><td><i></i></td>${lin(x).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  soltaFolha(f);
}
function abrePrecoCerto(x) { // só anota para quem vai corrigir; o preço muda no Órix
  const w = document.createElement('div'); w.className = 'modal-fundo';
  w.innerHTML = `<form class="modal pc-form" role="dialog" aria-modal="true" aria-labelledby="cor-m"><h2 id="cor-m" style="font-size:24px">Preço certo</h2><p style="color:var(--suave)">${esc(x.nome || x.codigo)}. Isso só orienta quem vai corrigir. O preço muda quando for acertado no Órix.</p>
<label class="campo">Preço certo<input class="inp" name="v" inputmode="decimal" autocomplete="off" maxlength="12" placeholder="0,00" value="${x.certo ? num2(x.certo) : ''}"></label>
<div class="acoes" style="justify-content:flex-end"><button type="button" class="btn sec" data-x>Cancelar</button><button class="btn" type="submit">Salvar</button></div></form>`;
  document.body.appendChild(w); const f = w.querySelector('form'); w.onclick = (e) => { if (e.target === w || e.target.closest('[data-x]')) w.remove(); }; f.v.focus();
  f.onsubmit = async (e) => { e.preventDefault(); const v = parseNum(f.v.value); if (v !== null && !(v > 0)) { toast('Escreva um preço válido.'); return; } const bt = f.querySelector('[type=submit]'); bt.disabled = true;
    try { await q(sb.rpc('correcao_editar', { p_id: x.id, p_acao: 'certo', p_valor: v })); w.remove(); toast(v ? 'Preço certo anotado.' : 'Preço certo apagado.'); render(); } catch (er) { erro(er); bt.disabled = false; } };
}
async function vTransf() {
  const me = S.me; const F = S._tr || (S._tr = { o: me.unidade === 'ita' ? 'pa' : 'ita', carga: false, rec: 0, prod: null });
  const [P, , prods] = await Promise.all([q(sb.rpc('transf_painel')), D.unidades(), pcProdutos().catch(() => [])]);
  const sit = {}; prods.forEach((p) => { sit[p.codigo] = p[F.o]; PESO_UN[p.codigo] = p.un; });
  const its = P.itens.filter((x) => x.origem === F.o), cargas = P.cargas.filter((c) => c.origem === F.o), n = (o) => P.itens.filter((x) => x.origem === o).length;
  const marc = its.filter((x) => x.no_carro);
  const linha = (x) => { const s = x.codigo && PR_SIT[sit[x.codigo]];
    return `<div class="tr-it${F.carga && x.no_carro ? ' tr-ok' : ''}" data-tr-id="${x.id}">${F.carga ? `<input type="checkbox" data-tr-ok ${x.no_carro ? 'checked' : ''} aria-label="Já está no carro">` : ''}
<div class="tr-n"><b>${esc(x.nome)}</b><small>${[x.codigo ? 'Cód. ' + esc(x.codigo) : 'fora do cadastro', esc(x.autor_nome), x.obs ? esc(x.obs) : ''].filter(Boolean).join(' · ')}</small>${s && sit[x.codigo] !== 'tem' ? `<span class="chip ${s[0]}">${s[1]} em ${esc(curtoUnid(F.o))}</span>` : ''}</div>
<input class="inp tr-q" data-tr-q value="${esc(x.qtd || '')}" maxlength="30" placeholder="Qtd." aria-label="Quantidade de ${esc(x.nome)}">${F.carga ? '' : `<button class="icon-btn" data-tr-x aria-label="Tirar ${esc(x.nome)} da lista">✕</button>`}</div>`; };
  const rec = F.rec && cargas.find((c) => c.id === F.rec && !c.recebido_por); if (rec) return telaRecebe(rec, F, P.equipe);
  const semOrix = cargas.filter((c) => !c.lancado_por); const falt = (c) => (c.recebido_por ? c.itens.filter((x) => !x.chegou).length : 0);
  shell('transf', `${topo('Transferência entre lojas', 'Coloque aqui o que precisa ir de uma loja para a outra.', '', false)}
<div class="abas tr-abas" role="tablist">${['ita', 'pa'].map((o) => `<button role="tab" data-tr-o="${o}" class="${F.o === o ? 'on' : ''}">${trRota(o)} (${n(o)})</button>`).join('')}</div>
${F.carga ? `<div class="aviso" style="margin-bottom:14px">${ic('info')}<div><b>Carregando o carro.</b> Marque o que já foi colocado e acerte a quantidade. O que ficar sem marcar continua na lista para a próxima viagem.</div></div>`
    : `<form class="card pad tr-add" id="tr-f"><div class="tr-busca"><input class="inp" id="tr-b" type="search" autocomplete="off" placeholder="Produto para ${esc(curtoUnid(F.o === 'ita' ? 'pa' : 'ita'))}: nome ou código" aria-label="Produto"><div id="tr-r" class="pc-res"></div></div><input class="inp tr-q" id="tr-qt" maxlength="30" placeholder="Qtd." aria-label="Quantidade"><button class="btn" type="submit">${ic('plus', 18)} Colocar</button><input class="inp tr-obs" id="tr-ob" maxlength="120" placeholder="Observação (se precisar)" aria-label="Observação"></form>`}
<div class="card pad"><div class="tr-cab"><h2 style="font-size:22px">${F.carga ? `No carro: ${marc.length} de ${its.length}` : 'Próxima viagem'}</h2>${its.length && F.carga ? '<button class="btn sec sg-b" data-tr-todos>Marcar todos</button>' : ''}</div>
${its.map(linha).join('') || '<div class="vazio">Nenhum produto na lista ainda.</div>'}<div id="tr-pe">${pesoLn(F.carga ? marc : its)}</div>
${its.length ? `<div class="acoes" style="justify-content:flex-end;margin-top:14px">${F.carga ? `<button class="btn sec" data-tr-volta>Voltar</button><button class="btn" data-tr-fim ${marc.length ? '' : 'disabled'}>${ic('check', 18)} Finalizar carga (${marc.length})</button>` : `<button class="btn sec" data-tr-lista>${ic('chat', 18)} Lista para carregar</button><button class="btn sol" data-tr-carga>Carregar o carro</button>`}</div>` : ''}</div>
${!F.carga && semOrix.length ? `<div class="aviso laranja" style="margin-top:16px">${ic('info')}<div><b>${semOrix.length === 1 ? '1 carga falta' : semOrix.length + ' cargas faltam'} lançar no Órix.</b> Sem isso, o estoque de lá fica com diferença.</div></div>` : ''}
${!F.carga && cargas.length ? `<h2 style="font-size:22px;margin:20px 0 10px">Cargas enviadas</h2>${cargas.map((c) => `<details class="card pad tr-carga" data-tr-c="${c.id}"><summary><div class="tr-n"><b>${trHora(c.saiu_em)}</b><small>${c.itens.length} produto${c.itens.length > 1 ? 's' : ''} · ${trND(c) ? 'sem motorista ainda' : `motorista ${esc(c.motorista)}`}</small></div><span class="chip ${falt(c) ? 'al' : c.recebido_por ? 'ok' : 'sol'}">${falt(c) ? `Faltou ${falt(c)}` : c.recebido_por ? 'Recebida ✓' : trND(c) ? 'Esperando motorista' : 'A caminho'}</span>${c.lancado_por ? '' : '<span class="chip al">Falta lançar no Órix</span>'}</summary>
${trQuem(c)}<div class="pc-lst">${c.itens.map((x) => `<div><span>${esc(x.nome)}<small class="tr-cod">${x.codigo ? 'Cód. ' + esc(x.codigo) : 'fora do cadastro'}</small></span>${c.recebido_por && !x.chegou ? '<span class="chip al">Não chegou</span>' : ''}<b>${esc(x.qtd || '')}</b></div>`).join('')}</div>${pesoLn(c.itens)}${trND(c) && !c.recebido_por ? `<button type="button" class="btn sol tr-larg" data-tr-mot>🚚 Definir quem vai levar</button>` : ''}${c.recebido_por ? '' : `<button class="btn${trND(c) ? ' sec' : ''} tr-larg" data-tr-rec>${ic('check', 18)} Conferir chegada</button>`}
<button type="button" class="btn sec tr-larg" data-tr-img>${ic('chat', 18)} Enviar lista no WhatsApp</button>
${c.lancado_por ? `<div class="tr-orix"><span>✓ Lançada no Órix por <b>${esc(c.lancado_por)}</b>, ${trHora(c.lancado_em)}</span><button type="button" class="lnk" data-tr-ox>ver lista</button></div>` : '<button class="btn sec tr-larg" data-tr-ox>Lançar no Órix</button>'}</details>`).join('')}` : ''}`);
  const cada = (s, f) => $app.querySelectorAll(s).forEach(f), idDe = (e) => Number(e.closest('[data-tr-id]').dataset.trId);
  const faz = (s, f) => cada(s, (b) => (b.onclick = async () => { b.disabled = true; try { if ((await f(b)) !== false) return render(); } catch (e) { erro(e); } b.disabled = false; }));
  cada('[data-tr-o]', (b) => (b.onclick = () => { S._tr = { o: b.dataset.trO, carga: false, rec: 0, prod: null }; render(); }));
  cada('[data-tr-q]', (e) => (e.onchange = async () => { const x = its.find((y) => y.id === idDe(e)); try { await q(sb.rpc('transf_quantidade', { p_id: x.id, p_qtd: e.value.trim() || null })); x.qtd = e.value.trim(); document.getElementById('tr-pe').innerHTML = pesoLn(F.carga ? marc : its); } catch (er) { erro(er); e.value = x.qtd || ''; } }));
  cada('[data-tr-ok]', (e) => (e.onchange = async () => { try { await q(sb.rpc('transf_marcar', { p_ids: [idDe(e)], p_ok: e.checked })); render(); } catch (er) { erro(er); e.checked = !e.checked; } }));
  faz('[data-tr-x]', (b) => { const x = its.find((y) => y.id === idDe(b)); return confirm(`Tirar ${x.nome} da lista?`) ? q(sb.rpc('transf_tirar', { p_id: x.id })) : false; });
  faz('[data-tr-carga]', () => { F.carga = true; }); faz('[data-tr-volta]', () => { F.carga = false; }); faz('[data-tr-todos]', () => q(sb.rpc('transf_marcar', { p_ids: its.map((x) => x.id), p_ok: true })));
  cada('[data-tr-fim]', (b) => (b.onclick = () => abreFimTransf(F.o, marc.length, its.length - marc.length, P.equipe, async (m, c) => {
    await q(sb.rpc('transf_finalizar', { p_origem: F.o, p_ids: marc.map((x) => x.id), p_motorista: m, p_carregou: c })); F.carga = false; F.nova = 1; toast(m === TR_ND ? 'Carga pronta, esperando motorista.' : 'Carga finalizada. Boa viagem! 🚚', 3500); })));
  cada('[data-tr-mot]', (b) => (b.onclick = () => abreMotorista(cargas.find((c) => c.id === Number(b.closest('[data-tr-c]').dataset.trC)), P.equipe)));
  cada('[data-tr-lista]', (b) => (b.onclick = () => abreImgTransf({ lista: true, id: F.o, origem: F.o, saiu_em: new Date().toISOString(), itens: its })));
  cada('[data-tr-img]', (b) => (b.onclick = () => abreImgTransf(cargas.find((c) => c.id === Number(b.closest('[data-tr-c]').dataset.trC)))));
  if (F.nova) { F.nova = 0; const u = cargas.reduce((m, c) => (!m || c.id > m.id ? c : m), null); if (u) abreImgTransf(u); } // acabou de finalizar: já mostra a lista para enviar
  faz('[data-tr-rec]', (b) => { F.rec = Number(b.closest('[data-tr-c]').dataset.trC); window.scrollTo(0, 0); });
  cada('[data-tr-ox]', (b) => (b.onclick = () => abreOrix(cargas.find((c) => c.id === Number(b.closest('[data-tr-c]').dataset.trC)))));
  const f = document.getElementById('tr-f'); if (!f) return; const bu = document.getElementById('tr-b'), res = document.getElementById('tr-r'), qt = document.getElementById('tr-qt'); let tm;
  if (F.foco) { F.foco = 0; bu.focus(); }
  bu.oninput = () => { F.prod = null; clearTimeout(tm); tm = setTimeout(() => { const t = semAcento(bu.value).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean); if (t.join('').length < 2) { res.innerHTML = ''; return; }
    const l = prods.filter((p) => t.every((k) => p._k.includes(' ' + k))).slice(0, 7);
    res.innerHTML = l.map((p, i) => { const s = PR_SIT[p[F.o]]; return `<button type="button" data-i="${i}"><b>${esc(p.nome)}</b><small>Cód. ${esc(p.codigo)}${s ? ` · ${s[1]} em ${esc(curtoUnid(F.o))}` : ''}</small></button>`; }).join('') || '<small class="pc-nada">Não achei no cadastro. Se quiser, coloque assim mesmo.</small>';
    res.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { F.prod = l[b.dataset.i]; bu.value = F.prod.nome; res.innerHTML = ''; qt.focus(); })); }, 200); };
  f.onsubmit = async (e) => { e.preventDefault(); const nome = bu.value.trim(); if (nome.length < 3) { toast('Escreva o produto.'); bu.focus(); return; }
    if (!F.prod && res.querySelector('[data-i]') && !confirm(`"${nome}" não foi escolhido na lista. Colocar assim mesmo?`)) return;
    const bt = f.querySelector('[type=submit]'); bt.disabled = true;
    try { const r = await q(sb.rpc('transf_colocar', { p_origem: F.o, p_codigo: F.prod ? F.prod.codigo : null, p_nome: nome, p_qtd: qt.value.trim() || null, p_obs: document.getElementById('tr-ob').value.trim() || null })); F.prod = null; F.foco = 1; toast(r && r.ja_estava ? 'Esse produto já estava na lista.' : 'Colocado na lista.'); render(); } catch (er) { erro(er); bt.disabled = false; } };
}
const trNomes = (eq) => `<datalist id="tr-eq">${(eq || []).map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>`;
const trQuem = (c) => `<div class="tr-quem">${[['Motorista', c.motorista], ['Quem carregou', c.carregou], ['Quem recebeu', c.recebeu]].map(([l, v]) => `<div><small>${l}</small><b>${v ? esc(v) : '—'}</b></div>`).join('')}</div>`;
function abreMotorista(c, eq) { // carga pronta: anota quem está levando; a hora da saída passa a ser agora
  const w = document.createElement('div'); w.className = 'modal-fundo';
  w.innerHTML = `<form class="modal pc-form" role="dialog" aria-modal="true" aria-labelledby="trm-t"><h2 id="trm-t" style="font-size:24px">Quem vai levar?</h2><p style="color:var(--suave)">${trRota(c.origem)} · ${c.itens.length} produto${c.itens.length > 1 ? 's' : ''}. A saída fica marcada com a hora de agora.</p>
<label class="campo">Motorista<input class="inp" name="mot" list="tr-eq" required minlength="2" maxlength="60" autocomplete="off" placeholder="Quem vai dirigir"></label>${trNomes(eq)}
<div class="acoes" style="justify-content:flex-end"><button type="button" class="btn sec" data-x>Cancelar</button><button class="btn" type="submit">${ic('check', 18)} Saiu com a carga</button></div></form>`;
  document.body.appendChild(w); const f = w.querySelector('form'); w.onclick = (e) => { if (e.target === w || e.target.closest('[data-x]')) w.remove(); }; f.mot.focus();
  f.onsubmit = async (e) => { e.preventDefault(); const m = f.mot.value.trim(); if (m.length < 2) { toast('Escreva quem vai levar.'); return; } const bt = f.querySelector('[type=submit]'); bt.disabled = true;
    try { await q(sb.rpc('transf_motorista', { p_carga: c.id, p_motorista: m })); w.remove(); toast('Motorista anotado. Boa viagem! 🚚', 3500); render(); } catch (er) { erro(er); bt.disabled = false; } };
}
function abreFimTransf(o, n, fica, eq, envia) { // motorista e quem carregou, antes de fechar a carga
  const w = document.createElement('div'); w.className = 'modal-fundo';
  w.innerHTML = `<form class="modal pc-form" role="dialog" aria-modal="true" aria-labelledby="trf-t"><h2 id="trf-t" style="font-size:24px">Finalizar carga</h2><p style="color:var(--suave)">${trRota(o)} · ${n} produto${n > 1 ? 's' : ''} no carro.${fica ? ` ${fica} sem marcar continua${fica > 1 ? 'm' : ''} na lista para a próxima viagem.` : ''}</p>
<label class="campo">Motorista<input class="inp" name="mot" list="tr-eq" required minlength="2" maxlength="60" autocomplete="off" placeholder="Quem vai dirigir"></label>
<label class="tr-nd"><input type="checkbox" name="nd"><span>Motorista ainda não definido<small>A carga fica pronta. Quem passar e levar, anota o nome depois.</small></span></label>
<label class="campo">Quem carregou o carro<input class="inp" name="car" list="tr-eq" required minlength="2" maxlength="80" autocomplete="off" value="${esc(S.me.nome)}"></label>${trNomes(eq)}
<div class="acoes" style="justify-content:flex-end"><button type="button" class="btn sec" data-x>Cancelar</button><button class="btn" type="submit">${ic('check', 18)} Finalizar carga</button></div></form>`;
  document.body.appendChild(w); const f = w.querySelector('form'); w.onclick = (e) => { if (e.target === w || e.target.closest('[data-x]')) w.remove(); }; f.mot.focus();
  f.nd.onchange = () => { f.mot.disabled = f.nd.checked; f.mot.placeholder = f.nd.checked ? 'Não definido' : 'Quem vai dirigir'; if (f.nd.checked) f.mot.value = ''; else f.mot.focus(); };
  f.onsubmit = async (e) => { e.preventDefault(); const m = f.nd.checked ? TR_ND : f.mot.value.trim(), c = f.car.value.trim(); if (m.length < 2 || c.length < 2) { toast('Preencha o motorista e quem carregou.'); return; } const bt = f.querySelector('[type=submit]'); bt.disabled = true; try { await envia(m, c); w.remove(); render(); } catch (er) { erro(er); bt.disabled = false; } };
}
/* imagem da carga finalizada, no mesmo modelo do orçamento (desenhada no aparelho; nada sai até a pessoa enviar) */
async function trImagem(c, obs) {
  const L = 1080, M = 64, X = M + (c.lista ? 58 : 0), CP = 150 + X - M, CQ = 250, cv = document.createElement('canvas'), x = cv.getContext('2d'), BC = '"Barlow Condensed"';
  try { await Promise.all([`700 40px ${BC}`, '400 28px Barlow', '600 28px Barlow'].map((f) => document.fonts.load(f))); } catch (e) {}
  const logo = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'logo.png'; });
  const FN = '600 30px Barlow', FT = '400 26px Barlow', FQ = '600 32px Barlow', FL = `700 62px ${BC}`;
  const quebra = (t, f, w) => { x.font = f; const out = []; let l = ''; String(t).trim().split(/\s+/).forEach((s) => { if (l && x.measureText(l + ' ' + s).width > w) { out.push(l); l = s; } else l = l ? l + ' ' + s : s; }); out.push(l); return out; };
  const its = c.itens.map((i) => ({ cod: i.codigo || '—', nome: quebra(i.nome, FN, L - 2 * M - CP - CQ - 20), obs: i.obs ? quebra('Obs.: ' + i.obs, FT, L - 2 * M - CP - CQ - 20) : [], qtd: quebra(i.qtd || 'sem qtd.', FQ, CQ), sem: !i.qtd }));
  const T = (t, px, py, f, cor, al) => { x.font = f; x.fillStyle = cor; x.textAlign = al || 'left'; x.fillText(t, px, py); }, risco = (py) => { x.fillStyle = '#E7E2D6'; x.fillRect(M, py, L - 2 * M, 2); };
  const de = curtoUnid(c.origem), para = curtoUnid(c.origem === 'ita' ? 'pa' : 'ita'), ob = obs ? obs.split('\n').flatMap((p) => quebra(p, '400 28px Barlow', L - 2 * M - 56)) : [];
  const desenha = (alt) => { // a primeira vez só mede a altura
    x.fillStyle = '#fff'; x.fillRect(0, 0, L, alt); if (logo) x.drawImage(logo, M, 40, 380, (380 * logo.height) / logo.width);
    T(c.lista ? 'LISTA PARA CARREGAR' : 'TRANSFERÊNCIA', L - M, 96, `700 58px ${BC}`, '#0B3D22', 'right'); T(c.lista ? 'transferência entre lojas' : 'entre lojas', L - M, 134, FT, '#6B6358', 'right'); T(c.lista ? `Feita em ${trHora(c.saiu_em)}` : `Carga nº ${c.id} · ${trHora(c.saiu_em)}`, L - M, 176, '600 26px Barlow', '#0E6B34', 'right');
    x.fillStyle = '#0B3D22'; x.fillRect(0, 240, L, 150); const meio = L / 2;
    T('SAI DE', M, 288, '600 24px Barlow', '#CFE3CF'); T(de, M, 354, FL, '#fff'); T('VAI PARA', L - M, 288, '600 24px Barlow', '#CFE3CF', 'right'); T(para, L - M, 354, FL, '#F1D016', 'right');
    x.fillStyle = '#F1D016'; x.fillRect(meio - 70, 322, 100, 10); x.beginPath(); x.moveTo(meio + 24, 299); x.lineTo(meio + 70, 327); x.lineTo(meio + 24, 355); x.fill();
    let y = 442; T('Código', X, y, '600 24px Barlow', '#6B6358'); T('Produto', M + CP, y, '600 24px Barlow', '#6B6358'); T('Quantidade', L - M, y, '600 24px Barlow', '#6B6358', 'right'); y += 18; risco(y); y += 46;
    its.forEach((i) => { if (c.lista) { x.strokeStyle = '#3B2A12'; x.lineWidth = 3; x.strokeRect(M + 2, y - 27, 32, 32); } T(i.cod, X, y, FN, '#0E6B34'); i.qtd.forEach((l, k) => T(l, L - M, y + k * 36, FQ, i.sem ? '#B3401F' : '#0B3D22', 'right'));
      let z = y; i.nome.forEach((l) => { T(l, M + CP, z, FN, '#3B2A12'); z += 36; }); i.obs.forEach((l) => { T(l, M + CP, z, FT, '#6B6358'); z += 32; }); y = Math.max(z, y + i.qtd.length * 36) - 14; risco(y); y += 46; });
    y += 4; T(`${its.length} produto${its.length > 1 ? 's' : ''} ${c.lista ? 'para carregar' : 'nesta carga'}`, M, y, '600 30px Barlow', '#0B3D22'); y += 46; const pes = pesoTx(c.itens); if (pes) { T(`Peso total: ${pes}`, M, y, '600 30px Barlow', '#0E6B34'); y += 46; }
    if (!c.lista && trND(c)) { y += 6; T('Motorista:', M, y, FT, '#3B2A12'); x.fillStyle = '#8A8172'; x.fillRect(M + 140, y + 4, 580, 2); y += 44; }
    [['Motorista', trND(c) ? '' : c.motorista], ['Quem carregou', c.carregou]].forEach(([l, v]) => { if (v) { quebra(`${l}: ${v}`, FT, L - 2 * M).forEach((t) => { T(t, M, y, FT, '#3B2A12'); y += 36; }); } });
    if (c.lista) ['Motorista', 'Quem carregou'].forEach((l) => { y += 14; T(l + ':', M, y, FT, '#3B2A12'); x.fillStyle = '#8A8172'; x.fillRect(M + 200, y + 4, 520, 2); y += 40; });
    // quadro da observação: com o texto, ou em branco para anotar à mão
    y += 6; const hq = 66 + Math.max(ob.length * 38, 120) + 14; x.strokeStyle = '#CFC8B8'; x.lineWidth = 2; x.beginPath(); if (x.roundRect) x.roundRect(M, y, L - 2 * M, hq, 16); else x.rect(M, y, L - 2 * M, hq); x.stroke();
    T('Observação', M + 28, y + 42, '600 24px Barlow', '#6B6358'); ob.forEach((t, k) => T(t, M + 28, y + 88 + k * 38, '400 28px Barlow', '#3B2A12')); return y + hq + 44;
  };
  const alt = desenha(10), k = Math.min(1, 14000 / alt); // lista enorme: reduz, porque o iPhone não aceita imagem alta demais
  cv.width = Math.round(L * k); cv.height = Math.round(alt * k); x.scale(k, k); desenha(alt);
  return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('Não consegui montar a imagem.'))), 'image/png'));
}
function abreImgTransf(c) { // mostra a imagem e envia: no celular abre o WhatsApp; no computador copia para colar
  const w = document.createElement('div'); w.className = 'modal-fundo'; let url = '';
  w.innerHTML = `<div class="modal pc-form" role="dialog" aria-modal="true" aria-labelledby="tri-t"><div><h2 id="tri-t" style="font-size:24px">${c.lista ? 'Lista para carregar' : 'Lista da carga'}</h2><p style="color:var(--suave)">${trRota(c.origem)} · ${c.lista ? `${c.itens.length} produto${c.itens.length > 1 ? 's' : ''}` : `${trSaiu(c)}`}</p></div>
<label class="campo">Observação (sai na imagem)<textarea class="inp" data-tr-obs rows="2" maxlength="400" placeholder="Se quiser, escreva aqui. Vazio, sai um quadro em branco."></textarea></label>
<div class="tr-img"><span>Preparando a imagem…</span></div><button type="button" class="btn or-zap" data-env disabled>${ic('chat', 20)} <span>Preparando a imagem…</span></button><small data-dica style="color:var(--suave);text-align:center"></small>
<div class="acoes" style="justify-content:flex-end">${c.lista ? '<button type="button" class="btn sec" data-imp>🖨️ Imprimir</button>' : ''}<button type="button" class="btn sec" data-bx disabled>Baixar</button><button type="button" class="btn sec" data-x>Fechar</button></div></div>`;
  const fecha = () => { w.remove(); window.removeEventListener('hashchange', fecha); if (url) setTimeout(() => URL.revokeObjectURL(url), 5000); };
  document.body.appendChild(w); window.addEventListener('hashchange', fecha); w.onclick = (e) => { if (e.target === w || e.target.closest('[data-x]')) fecha(); };
  const g = (s) => w.querySelector(s), bt = g('[data-env]'), bx = g('[data-bx]'), quadro = g('.tr-img'), ob = g('[data-tr-obs]'), chave = 'tr-obs-' + c.id; let vez = 0, tm;
  if (!c.lista) try { ob.value = localStorage.getItem(chave) || ''; } catch (e) {}
  if (c.lista) g('[data-imp]').onclick = () => imprimeLista(c, ob.value.trim());
  ob.oninput = () => { vez++; bt.disabled = bx.disabled = true; bt.querySelector('span').textContent = 'Preparando a imagem…'; clearTimeout(tm); tm = setTimeout(() => { if (!c.lista) try { localStorage.setItem(chave, ob.value.trim()); } catch (e) {} monta(); }, 500); };
  const monta = () => { const minha = ++vez; trImagem(c, ob.value.trim()).then((blob) => {
    if (!w.isConnected || minha !== vez) return; if (url) URL.revokeObjectURL(url); const arq = new File([blob], `${c.lista ? 'para-carregar' : 'transferencia'}-${c.id}.png`, { type: 'image/png' }), fone = matchMedia('(pointer: coarse)').matches; url = URL.createObjectURL(blob);
    quadro.innerHTML = `<img src="${url}" alt="Lista da carga ${c.id}">`;
    const envia = fone && !!(navigator.canShare && navigator.canShare({ files: [arq] })), copia = !fone && !!(navigator.clipboard && window.ClipboardItem);
    const baixa = () => { const l = document.createElement('a'); l.href = url; l.download = arq.name; l.click(); }; bx.disabled = bt.disabled = false; bx.onclick = baixa; if (!envia && !copia) bx.hidden = true;
    bt.querySelector('span').textContent = envia || copia ? 'Enviar imagem no WhatsApp' : 'Baixar a imagem'; g('[data-dica]').textContent = envia ? 'Toque, escolha o WhatsApp e depois a pessoa ou o grupo.' : copia ? 'A imagem é copiada e o WhatsApp abre. Lá, é só colar (Ctrl + V) e enviar.' : 'Baixe e anexe na conversa.';
    bt.onclick = async () => {
      if (envia) { try { await navigator.share({ files: [arq] }); } catch (e) { if (e.name !== 'AbortError') { baixa(); toast('Não consegui abrir o WhatsApp. Baixei a imagem para você anexar.', 4500); } } return; }
      if (copia) { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); toast('Imagem copiada. Cole na conversa com Ctrl + V.', 5000); window.open('https://web.whatsapp.com/', '_blank', 'noopener'); return; } catch (e) {} }
      baixa(); };
  }).catch((e) => { console.error(e); if (!w.isConnected || minha !== vez) return; quadro.textContent = 'Não consegui montar a imagem. Feche e tente de novo.'; bt.hidden = true; }); };
  monta();
}
function imprimeLista(c, obs) { // folha própria para o papel: a tabela continua certinha em mais de uma página
  document.querySelectorAll('.tr-folha').forEach((e) => e.remove()); const f = document.createElement('div'); f.className = 'tr-folha';
  f.innerHTML = `<header><img src="logo.png" alt=""><div><h1>Lista para carregar</h1><p>Transferência entre lojas · ${trHora(c.saiu_em)}</p></div></header>
<p class="tf-rota">Sai de <b>${esc(curtoUnid(c.origem))}</b> &nbsp;➜&nbsp; vai para <b>${esc(curtoUnid(c.origem === 'ita' ? 'pa' : 'ita'))}</b></p>
<table><thead><tr><th></th><th>Código</th><th>Produto</th><th>Quantidade</th></tr></thead><tbody>${c.itens.map((i) => `<tr><td><i></i></td><td>${esc(i.codigo || '—')}</td><td><b>${esc(i.nome)}</b>${i.obs ? `<small>Obs.: ${esc(i.obs)}</small>` : ''}</td><td><b>${esc(i.qtd || '________')}</b></td></tr>`).join('')}</tbody></table>
<div class="tf-fim"><p>${c.itens.length} produto${c.itens.length > 1 ? 's' : ''} para carregar${pesoTx(c.itens) ? ` · <b>peso total ${pesoTx(c.itens)}</b>` : ''}</p><p class="tf-ass"><span>Motorista:</span><span>Quem carregou:</span></p><div class="tf-obs"><small>Observação</small>${esc(obs || '').replace(/\n/g, '<br>')}</div></div>`;
  soltaFolha(f);
}
function soltaFolha(f) {
  document.body.appendChild(f); document.body.classList.add('imp-folha');
  const fim = () => { document.body.classList.remove('imp-folha'); f.remove(); window.removeEventListener('afterprint', fim); }; window.addEventListener('afterprint', fim);
  const im = f.querySelector('img'), vai = () => window.print(); if (im.complete) vai(); else { im.onload = vai; im.onerror = () => { im.remove(); vai(); }; }
}
const trNum = (t) => { const m = String(t || '').match(/\d+(?:[.,]\d+)?/); return m ? m[0].replace('.', ',') : ''; };
function abreOrix(c) { // código e quantidade na ordem, para digitar a transferência no Órix
  const com = c.itens.filter((x) => x.codigo), sem = c.itens.filter((x) => !x.codigo), semQ = com.filter((x) => !trNum(x.qtd)).length, w = document.createElement('div'); w.className = 'modal-fundo';
  w.innerHTML = `<div class="modal pc-form" role="dialog" aria-modal="true" aria-labelledby="trx-t"><div><h2 id="trx-t" style="font-size:24px">Lançar no Órix</h2><p style="color:var(--suave)">${trRota(c.origem)} · ${trSaiu(c)} · ${com.length} produto${com.length === 1 ? '' : 's'}</p></div>
${semQ ? `<div class="aviso laranja" style="margin:0">${ic('info')}<div>${semQ} produto${semQ > 1 ? 's estão' : ' está'} sem quantidade. Confira antes de lançar.</div></div>` : ''}
<div class="tr-ox">${com.map((x) => `<label><input type="checkbox"><b class="tr-oc">${esc(x.codigo)}</b><span>${esc(x.nome)}${c.recebido_por && !x.chegou ? ' <span class="chip al">Não chegou</span>' : ''}</span><b class="tr-oq${trNum(x.qtd) ? '' : ' es-al'}">${esc(x.qtd || 'sem qtd.')}</b></label>`).join('') || '<div class="vazio">Nenhum produto com código.</div>'}</div>
${sem.length ? `<small style="color:var(--suave)"><b>Fora do cadastro, sem código:</b> ${sem.map((x) => esc(x.nome)).join(', ')}</small>` : ''}
<div class="acoes" style="justify-content:flex-end"><button type="button" class="btn sec" data-x>Fechar</button><button type="button" class="btn sec" data-cp>Copiar lista</button>${c.lancado_por ? '<button type="button" class="btn sec" data-ox="0">Não foi lançada</button>' : `<button type="button" class="btn" data-ox="1">${ic('check', 18)} Já lancei no Órix</button>`}</div></div>`;
  document.body.appendChild(w); w.onclick = (e) => { if (e.target === w || e.target.closest('[data-x]')) w.remove(); };
  w.querySelector('[data-cp]').onclick = async () => { const t = com.map((x) => `${x.codigo}\t${trNum(x.qtd)}\t${x.nome}`).join('\n'); try { await navigator.clipboard.writeText(t); toast('Lista copiada: código, quantidade e nome.', 3000); } catch (e) { window.prompt('Copie a lista:', t); } };
  const b = w.querySelector('[data-ox]'); b.onclick = async () => { const sim = b.dataset.ox === '1'; if (sim && !confirm('A transferência já foi lançada no Órix?')) return; b.disabled = true;
    try { await q(sb.rpc('transf_lancar', { p_carga: c.id, p_ok: sim })); w.remove(); toast(sim ? 'Marcada como lançada no Órix.' : 'Voltou para "Falta lançar no Órix".', 3000); render(); } catch (e) { erro(e); b.disabled = false; } };
}
function telaRecebe(c, F, eq) { // quem recebe marca o que desceu do carro
  const ok = c.itens.filter((x) => x.chegou), falta = c.itens.length - ok.length;
  shell('transf', `${topo('Conferir chegada', `${trRota(c.origem)} · ${trSaiu(c)} · motorista ${esc(c.motorista)}`, '', false)}
<div class="card pad"><div class="tr-cab"><h2 style="font-size:22px">Chegou: ${ok.length} de ${c.itens.length}</h2>${falta ? '<button class="btn sec sg-b" data-rc-todos>Marcar todos</button>' : ''}</div>
${c.itens.map((x) => `<label class="tr-it${x.chegou ? ' tr-ok' : ''}"><input type="checkbox" data-rc="${x.id}" ${x.chegou ? 'checked' : ''}><div class="tr-n"><b>${esc(x.nome)}</b>${x.obs ? `<small>${esc(x.obs)}</small>` : ''}</div><b>${esc(x.qtd || '')}</b></label>`).join('')}
<label class="campo" style="margin-top:14px">Quem recebeu a carga<input class="inp" id="rc-quem" list="tr-eq" maxlength="80" autocomplete="off" value="${esc(F.recebeu || S.me.nome)}"></label>${trNomes(eq)}
<div class="acoes" style="justify-content:flex-end;margin-top:14px"><button class="btn sec" data-rc-volta>Voltar</button><button class="btn" data-rc-fim ${ok.length ? '' : 'disabled'}>${ic('check', 18)} Confirmar chegada</button></div></div>`);
  const marca = async (ids, v) => { try { await q(sb.rpc('transf_conferir', { p_ids: ids, p_ok: v })); } catch (e) { erro(e); } render(); };
  $app.querySelectorAll('[data-rc]').forEach((e) => (e.onchange = () => marca([Number(e.dataset.rc)], e.checked)));
  const td = $app.querySelector('[data-rc-todos]'); if (td) td.onclick = () => marca(c.itens.map((x) => x.id), true);
  $app.querySelector('[data-rc-volta]').onclick = () => { F.rec = 0; render(); };
  const fm = $app.querySelector('[data-rc-fim]'); const qr = document.getElementById('rc-quem'); qr.oninput = () => (F.recebeu = qr.value); fm.onclick = async () => { const quem = qr.value.trim(); if (quem.length < 2) { toast('Escreva quem recebeu.'); qr.focus(); return; } if (!confirm(falta ? `${falta} produto${falta > 1 ? 's' : ''} sem marcar vai aparecer como "Não chegou". Confirmar assim?` : 'Tudo chegou. Confirmar?')) return;
    fm.disabled = true; try { await q(sb.rpc('transf_receber', { p_carga: c.id, p_recebeu: quem })); F.rec = 0; F.recebeu = ''; toast('Chegada confirmada.', 3000); render(); } catch (e) { erro(e); fm.disabled = false; } };
}
/* ---------------- Pedidos de compra ----------------
   A equipe avisa o que precisa ser comprado: produto que a loja já trabalha ou produto novo que os clientes estão procurando.
   Todos veem a lista (evita pedir duas vezes) e podem marcar "Também preciso". Quem compra (tabela compradores) muda a situação
   e manda a cópia do que já comprou: o sistema lê os produtos e a equipe vê o que está para chegar. Preço da cópia não é guardado. */
const PC_ST = { novo: ['Esperando', 'sol'], comprado: ['Comprado', 'ok'], chegou: ['Chegou ✓', 'ok'], recusado: ['Não vai comprar', 'cinza'] };
const PC_FIL = [['novo', 'Esperando'], ['comprado', 'Comprados'], ['chegou', 'Chegaram'], ['recusado', 'Não vai comprar'], ['meus', 'Meus pedidos']];
async function pcProdutos() {
  if (S._pcp && Date.now() - S._pcp.em < 600000) return S._pcp.l;
  const l = await lerTudo(() => sb.rpc('consulta_produtos').order('codigo'));
  l.forEach((p) => (p._k = ' ' + semAcento([p.nome, p.codigo, p.fabricante, p.barras].join(' ')).replace(/[^a-z0-9]+/g, ' ')));
  l.sort((a, b) => (b.movimenta ? 1 : 0) - (a.movimenta ? 1 : 0) || String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  S._pcp = { em: Date.now(), l }; return l;
}
async function vPedidos() {
  const me = S.me, F = S._pc || (S._pc = { st: 'novo', tipo: '', u: '' });
  const [P] = await Promise.all([q(sb.rpc('compras_painel')), D.unidades()]); const lista = P.pedidos, gere = P.comprador && !me._sim; S._pcCheg = P.chegando;
  if (P.copias && F.aba === 'cheg') return telaChegando(P.chegando, gere, F);
  if (gere && F.aba === 'cargas') return telaCargas(P, F);
  const noFil = (x, k) => (k === 'meus' ? x.meu || x.apoiei : x.status === k);
  const base = lista.filter((x) => (!F.tipo || x.tipo === F.tipo) && (!F.u || x.unidade === F.u));
  const vis = base.filter((x) => noFil(x, F.st)).sort((a, b) => (b.urgente ? 1 : 0) - (a.urgente ? 1 : 0) || b.apoios - a.apoios || new Date(b.criado_em) - new Date(a.criado_em));
  const dt = (em) => new Date(em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const chip = (at, v, l, on) => `<button type="button" role="tab" class="chip-btn ${on ? 'on' : ''}" ${at}="${v}">${l}</button>`;
  const item = (x) => { const [sl, sc] = PC_ST[x.status] || PC_ST.novo;
    return `<div class="pc-it" data-pc="${x.id}"><div class="pc-cab"><div class="pc-nome"><b>${esc(x.nome)}</b><small>${[x.codigo ? 'Cód. ' + esc(x.codigo) : '', esc(curtoUnid(x.unidade)), x.qtd ? 'pediu <b>' + esc(x.qtd) + '</b>' : '', pesoTx([x])].filter(Boolean).join(' · ')}</small></div>
<div class="pc-chips">${x.urgente && x.status === 'novo' ? '<span class="chip al">Urgente</span>' : ''}${x.tipo === 'novidade' ? '<span class="chip pc-nov">Produto novo</span>' : ''}<span class="chip ${sc}">${sl}</span></div></div>
${x.obs ? `<div class="pc-obs">${esc(x.obs).replace(/\n/g, '<br>')}</div>` : ''}
${gere && x.estoque != null ? `<div class="pc-est">${ic('box', 15)} No Órix: <b>${nq(x.estoque, 1)}</b> em estoque${Number(x.a_receber) > 0 ? ` · <b>${nq(x.a_receber, 1)}</b> já a caminho` : ' · nada a caminho'}</div>` : ''}
${x.resp_nome && x.status !== 'recusado' ? `<div class="pc-quem">${ic('users', 15)} ${x.resp_eu ? '<b>Você</b>' : `<b>${esc(x.resp_nome)}</b>`} ${x.status === 'novo' ? 'vai comprar' : 'comprou'}</div>` : ''}
${x.resposta ? `<div class="pc-resp"><b>Resposta:</b> ${esc(x.resposta).replace(/\n/g, '<br>')}</div>` : ''}
<div class="pc-pe"><small>${esc(x.autor_nome)} · ${dt(x.criado_em)}${x.apoios ? ` · <b>+${x.apoios} ${x.apoios > 1 ? 'pessoas também precisam' : 'pessoa também precisa'}</b>` : ''}</small><div class="pc-ac">
${x.status === 'novo' && !x.meu ? `<button class="btn sec sg-b${x.apoiei ? ' pc-on' : ''}" data-pc-ap>${x.apoiei ? '✓ Também preciso' : 'Também preciso'}</button>` : ''}
${gere && x.status === 'novo' ? (x.resp_eu ? '<button class="btn sec sg-b" data-pc-as="0">Não vou mais comprar</button>' : x.resp_nome ? '' : '<button class="btn sol sg-b" data-pc-as="1">Eu compro</button>') : ''}
${gere && (x.status !== 'novo' || !x.resp_nome || x.resp_eu) ? [['comprado', 'Comprado'], ['chegou', 'Chegou'], ['recusado', 'Não vai comprar'], ['novo', 'Voltar para esperando']].filter(([k]) => ({ novo: ['comprado', 'recusado'], comprado: ['chegou', 'novo'], chegou: ['novo'], recusado: ['novo'] })[x.status].includes(k)).map(([k, l]) => `<button class="btn ${k === 'comprado' || k === 'chegou' ? '' : 'sec'} sg-b" data-pc-st="${k}">${l}</button>`).join('') : ''}
${x.meu && x.status === 'novo' && !x.resp_nome ? '<button class="btn sec sg-b" data-pc-del>Apagar</button>' : ''}</div></div></div>`; };
  shell('pedidos', `${topo('Pedidos de compra', 'Faltou produto ou o cliente procurou algo que não temos? Avise aqui.', `<button class="btn sec" id="pc-varios">${ic('plus', 18)} Pedir vários</button> <button class="btn" id="pc-novo">${ic('plus', 18)} Pedir produto</button>`, false)}${P.copias ? abasPc(F, P.chegando) : gere ? cgAbas(F, 0) : ''}
<div class="card pad pc-fil"><div>${PC_FIL.map(([k, l]) => chip('data-pc-f', k, `${l} (${base.filter((x) => noFil(x, k)).length})`, F.st === k)).join('')}</div>
<div>${[['', 'Todos'], ['trabalha', 'Já trabalhamos'], ['novidade', 'Produtos novos']].map(([k, l]) => chip('data-pc-t', k, l, F.tipo === k)).join('')}<i></i>${[['', 'As duas lojas'], ...S.unidades.map((u) => [u.id, curtoUnid(u.id)])].map(([k, l]) => chip('data-pc-u', k, esc(l), F.u === k)).join('')}</div></div>
<div class="card pad">${vis.map(item).join('') || `<div class="vazio">${F.st === 'novo' ? 'Nenhum pedido esperando.' : 'Nada por aqui.'}</div>`}${pesoLn(vis)}</div>`);
  const liga = (a, k) => $app.querySelectorAll(`[${a}]`).forEach((b) => (b.onclick = () => { F[k] = b.getAttribute(a); render(); }));
  ligaAbasPc(F); liga('data-pc-f', 'st'); liga('data-pc-t', 'tipo'); liga('data-pc-u', 'u');
  const nv = document.getElementById('pc-novo'); if (nv) nv.onclick = () => abrirPedido(); document.getElementById('pc-varios').onclick = () => abrirVarios(); cgLigaAbas(F);
  const doBt = (b) => lista.find((x) => x.id === Number(b.closest('[data-pc]').dataset.pc));
  const faz = (sel, f) => $app.querySelectorAll(sel).forEach((b) => (b.onclick = async () => { b.disabled = true; try { if ((await f(doBt(b), b)) !== false) return render(); } catch (e) { erro(e); } b.disabled = false; }));
  faz('[data-pc-ap]', (x) => q(sb.rpc('pedido_compra_apoiar', { p_id: x.id })));
  faz('[data-pc-as]', (x, b) => assumePedido(x.id, b.dataset.pcAs === '1'));
  faz('[data-pc-del]', (x) => (confirm(`Apagar o pedido de ${x.nome}?`) ? q(sb.rpc('pedido_compra_apagar', { p_id: x.id })) : false));
  faz('[data-pc-st]', async (x, b) => { const st = b.dataset.pcSt; let r = null;
    if (st === 'recusado') { r = window.prompt('Por que não vai comprar? (a equipe vê a resposta)', ''); if (r == null) return false; }
    await q(sb.rpc('pedido_compra_situacao', { p_id: x.id, p_status: st, p_resposta: r && r.trim() ? r.trim() : null })); toast('Situação atualizada: ' + PC_ST[st][0] + '.'); });
}
/* ---- cargas: o comprador junta os pedidos das duas lojas por fornecedor e fecha o peso do caminhão ---- */
const cgKg = (v) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' kg';
const cgN = (v) => { const x = orNum(v); return x || null; };
/* peso escrito no nome do produto, somado embaixo de pedidos, notas e entregas.
   Não conta o que só cita kg: balança, comedouro, concha, remédio por peso do animal. */
const PESO_UN = {};
function cgPesoNome(p) {
  const t = String(p.nome || '').toUpperCase(), gra = p.un === 'KGS' ? 1 : p.un === 'GRS' ? 0.001 : null; if (/GRANEL/.test(t)) return gra;
  if (/^(BALAN|COMED|BEBED|CONCHA|GUIA|FORMA |REGULADOR|BOMBA|COLEIRA|DOSADOR|DESSORADOR|PRENSADOR|CATETER|CAIXA DE ISOPOR|SACO (PARA |SILAGEM))/.test(t) || /\d\s*(MG|ML)\b|\bCOMP(\b|RIMIDO)|CAPSULA|\d\s*(A|ATE|ATÉ|-)\s*\d+([.,]\d+)?\s*KG|\s(ATE|ATÉ|ACIMA)\s|KG\/H/.test(t)) return null;
  const m = t.match(/(\d+(?:[.,]\d+)?)\s*KGS?(?![A-Z])/), g = !m && t.match(/(\d+(?:[.,]\d+)?)(?:\s*GRS?|G)(?![A-Z])/), v = m || g; return v ? parseFloat(v[1].replace(',', '.')) * (m ? 1 : 0.001) : gra;
}
function pesoItem(i) {
  const nome = i.nome || i.n, un = i.un || i.u || PESO_UN[i.codigo || i.c], q0 = i.qtd ?? i.q, p = cgPesoNome({ nome, un }); if (p == null) return null; if (typeof q0 === 'number') return p * q0;
  const t = String(q0 || ''), k = t.match(/(\d+(?:[.,]\d+)?)\s*(kgs?|quilos?)\b/i); if (k) return orNum(k[1]);
  if (/fardo|\bfds?\b|pal+et|caixa|\bcxs?\b/i.test(t) || (/\bsa?c/i.test(t) && /GRANEL/i.test(nome))) return null; const n = t.match(/\d[\d.,]*/); return n && orNum(n[0]) ? p * orNum(n[0]) : null;
}
function pesoTx(l) { // vazio quando nada tem peso no nome
  let kg = 0, sem = 0; (l || []).forEach((i) => { const p = pesoItem(i); if (p == null) sem++; else kg += p; }); if (kg < 0.05) return ''; return cgKg(kg) + (sem ? ` (${sem} produto${sem > 1 ? 's' : ''} sem peso informado)` : '');
}
const pesoLn = (l) => { const t = pesoTx(l); return t ? `<div class="pes"><span>Peso total</span><b>${t.replace(' (', '</b> <small>(')}${t.includes(' (') ? '</small>' : '</b>'}</div>` : ''; };
const cgCada = (i) => (i.p == null ? null : i.un === 'fardo' ? (i.fd ? i.p * i.fd : null) : i.p);
const cgTot = (i) => (i.ita || 0) + (i.pa || 0);
function cgSoma(l) { const s = { kg: 0, ita: 0, pa: 0, sem: 0, n: 0 }; l.forEach((i) => { const t = cgTot(i); if (!t) return; s.n++; const k = cgCada(i); if (k == null) { s.sem++; return; } s.kg += k * t; s.ita += k * (i.ita || 0); s.pa += k * (i.pa || 0); }); return s; }
const cgQt = (v, i) => (v ? `${enQt(v)}${i.un === 'fardo' ? (v === 1 ? ' fardo' : ' fardos') : ''}` : '—');
const cgAbas = (F, n) => `<div class="cor-abas" role="tablist"><button role="tab" data-cg-aba="" class="${F.aba ? '' : 'on'}">Pedidos da equipe</button><button role="tab" data-cg-aba="cargas" class="${F.aba ? 'on' : ''}">Montar carga${n ? ` (${n})` : ''}</button></div>`;
const cgLigaAbas = (F) => $app.querySelectorAll('[data-cg-aba]').forEach((b) => (b.onclick = () => { F.aba = b.dataset.cgAba; S._cg = null; render(); }));
function cgNovo(p, pesos) { const w = pesos[p.codigo] || {}, k = w.p != null ? Number(w.p) : cgPesoNome(p); return { c: p.codigo || '', n: p.nome, un: 'un', p: k, fd: w.fd != null ? Number(w.fd) : k === 5 && /SOMA/i.test(p.fabricante || p.nome) ? 6 : null, ita: null, pa: null, t: {} }; }
function cgPuxa(itens, peds, M, pesos) { // traz os pedidos da equipe sem mexer no que já foi digitado
  let n = 0; peds.forEach((x) => { let i = itens.find((y) => (x.codigo ? y.c === x.codigo : !y.c && y.n === x.nome)); if (!i) { i = cgNovo(M.get(x.codigo) || { codigo: '', nome: x.nome }, pesos); itens.push(i); }
    const t = String(x.qtd || ''), m = t.match(/\d+(?:[.,]\d+)?/); if (i.t[x.unidade] != null) return; n++; i.t[x.unidade] = t; if (i[x.unidade] == null && m) i[x.unidade] = parseFloat(m[0].replace(',', '.'));
    if (/fardo|\bfds?\b/i.test(t)) i.un = 'fardo'; if (/\bsa?c/i.test(t) && i.p === 1) i.p = null; }); // saco de produto a granel: o peso do saco precisa ser informado
  itens.sort((a, b) => a.n.localeCompare(b.n, 'pt-BR')); return n;
}
async function telaCargas(P, F) {
  const [d, prod] = await Promise.all([q(sb.rpc('cargas_painel')), pcProdutos()]), M = new Map(prod.map((p) => [p.codigo, p]));
  if (S._cg) { if (S._cg.sujo || S._cg.indo) return telaCarga(P, F, d, M); const c = d.cargas.find((x) => x.id === S._cg.id); if (c && c.status === 'aberta') { S._cg = { ...c }; return telaCarga(P, F, d, M); } S._cg = null; }
  const fab = (x) => (M.get(x.codigo) || {}).fabricante || 'Sem fornecedor', gr = new Map(); P.pedidos.filter((x) => x.status === 'novo').forEach((x) => gr.set(fab(x), [...(gr.get(fab(x)) || []), x]));
  const ab = d.cargas.filter((c) => c.status === 'aberta'), ok = d.cargas.filter((c) => c.status === 'comprada');
  const cart = (c) => { const s = cgSoma(c.itens); return `<div class="card pad cg-c" data-cg="${c.id}"><div class="pc-cab"><div class="pc-nome"><b>${esc(c.fornecedor)}</b><small>${s.n} produto${s.n === 1 ? '' : 's'} · ${c.status === 'comprada' ? 'comprada em ' + trHora(c.comprada_em) : `mexida por ${esc(c.alterou_nome || c.autor_nome)} em ${trHora(c.atualizado_em)}`}</small></div><b class="cg-kg">${cgKg(s.kg)}</b></div>
<div class="pc-ac" style="margin-top:10px">${c.status === 'aberta' ? '<button type="button" class="btn sg-b" data-cg-abre>Abrir</button>' : '<button type="button" class="btn sec sg-b" data-cg-volta>Reabrir</button>'}<button type="button" class="btn sec sg-b" data-cg-env>Imprimir ou enviar</button></div></div>`; };
  shell('pedidos', `${topo('Pedidos de compra', 'Junte o que as duas lojas precisam e feche o peso do caminhão.', `<button class="btn" id="cg-nova">${ic('plus', 18)} Carga em branco</button>`, false)}${cgAbas(F, ab.length)}
${ab.length ? `<h2 class="en-d">Em montagem</h2>${ab.map(cart).join('')}` : ''}
<h2 class="en-d">Pedidos da equipe esperando, por fornecedor</h2>${[...gr.entries()].sort((a, b) => b[1].length - a[1].length).map(([f, l]) => `<div class="card pad cg-c"><div class="pc-cab"><div class="pc-nome"><b>${esc(tituloCase(f))}</b><small>${l.length} produto${l.length > 1 ? 's' : ''} · ${[...new Set(l.map((x) => `${x.autor_nome} (${curtoUnid(x.unidade)})`))].map(esc).join(', ')}</small></div><button type="button" class="btn sg-b" data-cg-monta="${esc(f)}">Montar carga</button></div></div>`).join('') || '<div class="card pad vazio">Nenhum pedido esperando.</div>'}
${ok.length ? `<details style="margin-top:16px"><summary class="lnk">Cargas já compradas (${ok.length})</summary><div style="margin-top:12px">${ok.map(cart).join('')}</div></details>` : ''}`);
  cgLigaAbas(F); const de = (b) => d.cargas.find((c) => c.id === Number(b.closest('[data-cg]').dataset.cg)), cada = (s, f) => $app.querySelectorAll(s).forEach((b) => (b.onclick = () => f(b)));
  const cria = async (forn, itens, bt) => { bt.disabled = true; try { const r = await q(sb.rpc('carga_salvar', { p_id: null, p_versao: null, p: { fornecedor: forn, itens, limite: '', obs: '' } })); S._cg = { id: r.id }; window.scrollTo(0, 0); render(); } catch (e) { erro(e); bt.disabled = false; } };
  cada('[data-cg-abre]', (b) => { S._cg = { ...de(b) }; window.scrollTo(0, 0); render(); }); cada('[data-cg-env]', (b) => cgEnvia(de(b)));
  cada('[data-cg-volta]', async (b) => { if (!confirm('Reabrir esta carga para mexer? Os pedidos que já foram marcados como comprados continuam assim.')) return; try { await q(sb.rpc('carga_situacao', { p_id: de(b).id, p_versao: de(b).versao, p_status: 'aberta' })); render(); } catch (e) { erro(e); } });
  cada('[data-cg-monta]', (b) => { const f = b.dataset.cgMonta, ja = ab.find((c) => semAcento(c.fornecedor) === semAcento(f)); if (ja && confirm(`Já existe uma carga de ${tituloCase(f)} em montagem. Quer abrir ela?`)) { S._cg = { ...ja }; return render(); } const it = []; cgPuxa(it, gr.get(f), M, d.pesos); cria(tituloCase(f), it, b); });
  document.getElementById('cg-nova').onclick = (e) => { const f = window.prompt('Qual é o fornecedor?', ''); if (f && f.trim().length > 1) cria(f.trim(), [], e.currentTarget); };
}
async function telaCarga(P, F, d, M) {
  const G = S._cg, novo = P.pedidos.filter((x) => x.status === 'novo'), fabs = new Set(G.itens.map((i) => (M.get(i.c) || {}).fabricante).filter((f) => f && f !== 'DIVERSOS')); d.cargas.filter((c) => c.id === G.id).forEach(() => {});
  const faltam = novo.filter((x) => x.codigo && ((M.get(x.codigo) || {}).fabricante ? fabs.has(M.get(x.codigo).fabricante) : false) && !G.itens.some((i) => i.c === x.codigo && i.t && i.t[x.unidade] != null));
  let E = {}; try { E = await q(sb.rpc('compra_estoque', { p_cods: G.itens.map((i) => i.c).filter(Boolean) })); } catch (e) {}
  const est = (i, u) => { const x = (E[i.c] || {})[u]; return `${i.t && i.t[u] ? `pediu ${esc(i.t[u])}<br>` : ''}${x ? `tem ${enQt(Math.round(x.e))}${Number(x.r) > 0 ? ` +${enQt(Math.round(x.r))} vindo` : ''} · vende ${enQt(Math.round(x.m))}/mês` : ''}`; };
  const campo = (k, u, v, l) => `<label><span>${l}</span><input class="inp" inputmode="decimal" maxlength="9" data-cg-i="${k}" data-k="${u}" value="${v == null ? '' : enQt(v)}">`;
  shell('pedidos', `${topo('Montar carga', 'Mude as quantidades: o peso soma na hora e tudo é salvo sozinho.', `<button type="button" class="btn sec" id="cg-sai">Voltar</button>`, false)}
<div class="card pad" style="margin-bottom:14px"><div class="pc-dois"><label class="campo">Fornecedor<input class="inp" id="cg-f" maxlength="80" value="${esc(G.fornecedor)}"></label><label class="campo">Peso do caminhão (kg)<input class="inp" id="cg-l" inputmode="decimal" maxlength="9" placeholder="Ex.: 14.000" value="${G.limite ? enQt(G.limite) : ''}"></label></div>
<div class="pc-ac" style="margin-top:12px"><button type="button" class="btn sec sg-b" id="cg-mais">${ic('plus', 16)} Adicionar produtos</button>${faltam.length ? `<button type="button" class="btn sol sg-b" id="cg-puxa">Trazer ${faltam.length} pedido${faltam.length > 1 ? 's' : ''} da equipe</button>` : ''}<small id="cg-sv" role="status"></small></div></div>
<div class="card cg-l">${G.itens.map((i, k) => `<div class="cg-i" data-cg-k="${k}"><div class="cg-n"><b>${esc(i.n)}</b><button type="button" class="lnk" data-cg-x="${k}" aria-label="Tirar ${esc(i.n)}">Tirar</button></div>
<div class="cg-q">${campo(k, 'ita', i.ita, 'Itanhandu')}<small>${est(i, 'ita')}</small></label>${campo(k, 'pa', i.pa, 'Pouso Alto')}<small>${est(i, 'pa')}</small></label>
<label><span>Pedir em</span><select class="inp" data-cg-u="${k}"><option value="un" ${i.un === 'un' ? 'selected' : ''}>saco/unid.</option><option value="fardo" ${i.un === 'fardo' ? 'selected' : ''}>fardo</option></select></label>
${campo(k, 'p', i.p, i.un === 'fardo' ? 'kg do pacote' : 'kg de cada')}</label>${i.un === 'fardo' ? campo(k, 'fd', i.fd, 'pacotes no fardo') + '</label>' : ''}<div class="cg-s"><span>Peso</span><b data-cg-s="${k}"></b></div></div></div>`).join('') || '<div class="vazio" style="padding:24px">Toque em “Adicionar produtos” para começar.</div>'}</div>
<label class="campo" style="margin-top:14px">Observação para o fornecedor<textarea class="inp" id="cg-o" rows="2" maxlength="500">${esc(G.obs || '')}</textarea></label>
<div class="acoes" style="margin:14px 0"><button type="button" class="lnk" id="cg-del">Apagar carga</button><button type="button" class="btn sec" id="cg-env">${ic('print', 18)} Imprimir ou enviar</button><button type="button" class="btn" id="cg-ok">${ic('check', 18)} Já comprei</button></div>
<div class="cg-pe" id="cg-pe" aria-live="polite"></div>`);
  const $i = (x) => document.getElementById(x), sv = $i('cg-sv');
  const pinta = () => { const s = cgSoma(G.itens), lim = Number(G.limite) || 0, r = lim - s.kg; G.itens.forEach((i, k) => { const e = $app.querySelector(`[data-cg-s="${k}"]`), t = cgTot(i), c = cgCada(i); if (e) { e.textContent = !t ? '—' : c == null ? 'falta o peso' : cgKg(c * t); e.className = t && c == null ? 'cg-al' : ''; } });
    $i('cg-pe').innerHTML = `<div class="cg-t"><div><small>Peso da carga</small><b>${cgKg(s.kg)}</b></div><div><small>Itanhandu ${cgKg(s.ita)}</small><small>Pouso Alto ${cgKg(s.pa)}</small></div>${lim ? `<div class="${r < -0.05 ? 'cg-al' : ''}"><small>${r < -0.05 ? 'Passou' : 'Ainda cabe'}</small><b>${cgKg(Math.abs(r))}</b></div>` : ''}</div>${lim ? `<div class="cg-b"><i class="${r < -0.05 ? 'x' : ''}" style="width:${Math.min(100, (s.kg / lim) * 100)}%"></i></div>` : ''}${s.sem ? `<small class="cg-al">${s.sem} produto${s.sem > 1 ? 's' : ''} sem peso, fora da soma. Preencha o “kg”.</small>` : ''}`; };
  const salva = async () => { clearTimeout(G.tm); if (G.indo) { G.dnv = true; return G.indo; } if (!G.sujo) return; G.sujo = false; const t = (x) => { const e = $i('cg-sv'); if (e && S._cg === G) e.textContent = x; }; t('Salvando…');
    G.indo = q(sb.rpc('carga_salvar', { p_id: G.id, p_versao: G.versao, p: { fornecedor: G.fornecedor, itens: G.itens, limite: G.limite ? String(G.limite) : '', obs: G.obs || '' } })).then((r) => { G.versao = r.versao; G.ruim = false; t('Salvo ✓'); }, (e) => { G.sujo = true; G.ruim = true; const m = e.message || String(e); t('Não salvou');
      if (/CONFLITO/.test(m)) { if (confirm(m.replace(/.*CONFLITO: /, '') + ' Quer carregar a versão mais nova? O que você mudou agora se perde.')) { S._cg = { id: G.id }; render(); } } else toast('Não salvei a última mudança: ' + m, 5000); });
    await G.indo; G.indo = null; if (G.dnv && !G.ruim) { G.dnv = false; G.sujo = true; return salva(); } G.dnv = false; };
  const mudou = () => { G.sujo = true; pinta(); sv.textContent = ''; clearTimeout(G.tm); G.tm = setTimeout(salva, 900); };
  const certo = async () => { await salva(); return !G.sujo; };
  $app.querySelectorAll('[data-cg-i]').forEach((x) => { x.oninput = () => { G.itens[x.dataset.cgI][x.dataset.k] = cgN(x.value); mudou(); }; x.onfocus = () => x.select(); x.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); const l = [...$app.querySelectorAll(`[data-cg-i][data-k="${x.dataset.k}"]`)], n = l[l.indexOf(x) + 1]; if (n) n.focus(); } }; });
  $app.querySelectorAll('[data-cg-u]').forEach((x) => (x.onchange = () => { G.itens[x.dataset.cgU].un = x.value; mudou(); render(); }));
  $app.querySelectorAll('[data-cg-x]').forEach((x) => (x.onclick = () => { if (!confirm(`Tirar ${G.itens[x.dataset.cgX].n} desta carga?`)) return; G.itens.splice(x.dataset.cgX, 1); mudou(); render(); }));
  $i('cg-f').oninput = (e) => { G.fornecedor = e.target.value; if (G.fornecedor.trim().length > 1) mudou(); }; $i('cg-l').oninput = (e) => { G.limite = cgN(e.target.value); mudou(); }; $i('cg-o').oninput = (e) => { G.obs = e.target.value; mudou(); };
  $i('cg-sai').onclick = async () => { if (!(await certo()) && !confirm('A última mudança não foi salva. Sair mesmo assim?')) return; S._cg = null; render(); };
  const px = $i('cg-puxa'); if (px) px.onclick = () => { cgPuxa(G.itens, faltam, M, d.pesos); mudou(); render(); };
  $i('cg-mais').onclick = () => escolheVarios({ titulo: 'Adicionar produtos', fab: [...fabs][0] || '', fora: new Set(G.itens.map((i) => i.c)), marca: true, feito: async (l) => { l.forEach(({ p }) => G.itens.push(cgNovo(p, d.pesos))); G.itens.sort((a, b) => a.n.localeCompare(b.n, 'pt-BR')); mudou(); render(); } });
  $i('cg-env').onclick = async () => { await salva(); cgEnvia(G); };
  $i('cg-del').onclick = async () => { if (!confirm('Apagar esta carga? Os pedidos da equipe continuam esperando.')) return; if (!(await certo())) return; try { await q(sb.rpc('carga_situacao', { p_id: G.id, p_versao: G.versao, p_status: 'cancelada' })); S._cg = null; toast('Carga apagada.'); render(); } catch (e) { erro(e); } };
  $i('cg-ok').onclick = async () => { const s = cgSoma(G.itens); if (!s.n) { toast('Coloque a quantidade de algum produto.'); return; } if (!confirm(`Marcar como comprada? ${s.n} produtos, ${cgKg(s.kg)}. Os pedidos da equipe destes produtos passam para “Comprado”.`)) return; if (!(await certo())) return;
    try { const r = await q(sb.rpc('carga_situacao', { p_id: G.id, p_versao: G.versao, p_status: 'comprada' })); S._cg = null; toast(`Carga comprada. ${r.pedidos} pedido${r.pedidos === 1 ? '' : 's'} da equipe marcado${r.pedidos === 1 ? '' : 's'}.`, 4500); render(); } catch (e) { erro(e); } };
  pinta(); if (G.sujo && !G.tm) mudou();
}
/* escolher vários de uma vez: a equipe digita a quantidade; na carga, só marca */
async function escolheVarios({ titulo, fab, fora, marca, topoHTML = '', botao, feito }) {
  const w = enModal(`<h2 style="font-size:24px">${titulo}</h2>${topoHTML}<div class="pc-dois" style="margin:10px 0"><label class="campo">Fornecedor ou marca<select class="inp" data-f></select></label><label class="campo">Procurar<input class="inp" type="search" data-b placeholder="Nome ou código" autocomplete="off"></label></div><div class="cg-v"><div class="vazio">Carregando…</div></div><div data-pe></div><div class="acoes" style="justify-content:flex-end;margin-top:12px"><button type="button" class="btn sec" data-x>Cancelar</button><button type="button" class="btn" data-ok disabled></button></div>`, 'pc-larga');
  let L; try { L = await pcProdutos(); } catch (e) { erro(e); w.remove(); return; } const Q = new Map(), sf = w.querySelector('[data-f]'), bu = w.querySelector('[data-b]'), cx = w.querySelector('.cg-v'), ok = w.querySelector('[data-ok]');
  const fs = {}; L.forEach((p) => { if (p.fabricante) fs[p.fabricante] = (fs[p.fabricante] || 0) + 1; }); sf.innerHTML = '<option value="">Todos</option>' + Object.keys(fs).sort((a, b) => a.localeCompare(b, 'pt-BR')).map((f) => `<option value="${esc(f)}" ${f === fab ? 'selected' : ''}>${esc(tituloCase(f))} (${fs[f]})</option>`).join('');
  const conta = () => { ok.disabled = !Q.size; ok.textContent = `${botao || 'Adicionar'}${Q.size ? ` (${Q.size})` : ''}`; if (!marca) w.querySelector('[data-pe]').innerHTML = pesoLn([...Q.values()].map((x) => ({ nome: x.p.nome, un: x.p.un, qtd: x.q }))); };
  const pinta = () => { const t = semAcento(bu.value).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean); if (!sf.value && t.join('').length < 2) { cx.innerHTML = `<div class="vazio">${Q.size ? `${Q.size} escolhido${Q.size > 1 ? 's' : ''}. ` : ''}Escolha o fornecedor ou procure pelo nome.</div>`; return; }
    const l = L.filter((p) => (!sf.value || p.fabricante === sf.value) && !(fora && fora.has(p.codigo)) && t.every((k) => p._k.includes(' ' + k))).slice(0, 150);
    cx.innerHTML = l.map((p, i) => `<label><span><b>${esc(p.nome)}</b><small>Cód. ${esc(p.codigo)}</small></span>${marca ? `<input type="checkbox" data-i="${i}" ${Q.has(p.codigo) ? 'checked' : ''}>` : `<input class="inp" data-i="${i}" maxlength="40" placeholder="Qtd." value="${esc(Q.has(p.codigo) ? Q.get(p.codigo).q : '')}" aria-label="Quantidade de ${esc(p.nome)}">`}</label>`).join('') || '<div class="vazio">Nada encontrado.</div>';
    cx.querySelectorAll('[data-i]').forEach((c) => (c.oninput = () => { const p = l[c.dataset.i], v = marca ? c.checked : c.value.trim(); if (v) Q.set(p.codigo, { p, q: marca ? '' : v }); else Q.delete(p.codigo); conta(); })); };
  let tm; bu.oninput = () => { clearTimeout(tm); tm = setTimeout(pinta, 250); }; sf.onchange = pinta; conta(); pinta();
  ok.onclick = async () => { ok.disabled = true; try { await feito([...Q.values()], w); w.remove(); } catch (e) { erro(e); conta(); } };
}
function abrirVarios() {
  escolheVarios({ titulo: 'Pedir vários produtos', botao: 'Enviar pedido', topoHTML: `<p style="color:var(--suave);margin:4px 0 10px">Escolha o fornecedor e coloque a quantidade só do que precisa. Ex.: 10 ou 6 fardos.</p><div class="pc-dois"><label class="campo">Para qual loja?<select class="inp" data-u>${S.unidades.map((u) => `<option value="${u.id}" ${u.id === S.me.unidade ? 'selected' : ''}>${esc(curtoUnid(u.id))}</option>`).join('')}</select></label><label class="campo">Observação<input class="inp" data-o maxlength="300"></label></div><label class="pc-urg"><input type="checkbox" data-g> É urgente</label>`,
    feito: async (l, w) => { const r = await q(sb.rpc('pedido_compra_varios', { p_unidade: w.querySelector('[data-u]').value, p_itens: l.map((x) => ({ c: x.p.codigo, n: x.p.nome, q: x.q })), p_obs: w.querySelector('[data-o]').value.trim() || null, p_urgente: w.querySelector('[data-g]').checked }));
      toast([`${r.novos} produto${r.novos === 1 ? '' : 's'} pedido${r.novos === 1 ? '' : 's'}`, r.ja_na_lista ? `${r.ja_na_lista} já estava${r.ja_na_lista > 1 ? 'm' : ''} na lista (a quantidade de antes continua)` : '', r.ja_comprados ? `${r.ja_comprados} já comprado${r.ja_comprados > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ') + '.', 5500); S._pc = { st: 'novo', tipo: '', u: '' }; render(); } });
}
/* pedido para o fornecedor: sem estoque, sem preço */
function cgTexto(c, sep) { const l = c.itens.filter(cgTot), s = cgSoma(l); return ['*Pedido de compra*', '🌱 Rede do Campo - Trato Bom', `${c.fornecedor} · ${dataBR(hojeISO())}`, '', ...l.map((i) => `▪️ ${i.n}: *${cgQt(cgTot(i), i)}*${i.un === 'fardo' && i.fd ? ` de ${enQt(i.fd)}` : ''}${sep ? ` (Itanhandu ${enQt(i.ita || 0)} · Pouso Alto ${enQt(i.pa || 0)})` : ''}${cgCada(i) == null ? '' : ' · ' + cgKg(cgCada(i) * cgTot(i))}`), '', `*Peso total: ${cgKg(s.kg)}*`, sep ? `Itanhandu: ${cgKg(s.ita)}\nPouso Alto: ${cgKg(s.pa)}` : null, s.sem ? `_${s.sem} produto${s.sem > 1 ? 's' : ''} sem peso informado._` : null, c.obs ? `\nObs.: ${c.obs}` : null].filter((x) => x !== null).join('\n'); }
function cgImprime(c, sep) {
  document.querySelectorAll('.tr-folha').forEach((e) => e.remove()); const f = document.createElement('div'), l = c.itens.filter(cgTot), s = cgSoma(l); f.className = 'tr-folha tf-cor tf-cg';
  f.innerHTML = `<header><img src="logo.png" alt=""><div><h1>Pedido de compra</h1><p>${esc(c.fornecedor)} · ${dataBR(hojeISO())}</p></div></header><p class="tf-qt">${l.length} produto${l.length > 1 ? 's' : ''} · <b>peso total ${cgKg(s.kg)}</b></p>
<table><thead><tr><th></th><th>Produto</th>${sep ? '<th>Itanhandu</th><th>Pouso Alto</th>' : ''}<th>Total</th><th>Peso</th></tr></thead><tbody>${l.map((i, k) => `<tr><td>${k + 1}</td><td><b>${esc(i.n)}</b>${i.un === 'fardo' && i.fd ? `<small>fardo com ${enQt(i.fd)}</small>` : ''}</td>${sep ? `<td>${cgQt(i.ita, i)}</td><td>${cgQt(i.pa, i)}</td>` : ''}<td><b>${cgQt(cgTot(i), i)}</b></td><td>${cgCada(i) == null ? 'sem peso' : cgKg(cgCada(i) * cgTot(i))}</td></tr>`).join('')}</tbody></table>
<div class="tf-fim"><p><b>Peso total: ${cgKg(s.kg)}</b>${sep ? ` · Itanhandu ${cgKg(s.ita)} · Pouso Alto ${cgKg(s.pa)}` : ''}</p>${s.sem ? `<p>${s.sem} produto${s.sem > 1 ? 's' : ''} sem peso informado, fora da soma.</p>` : ''}${c.obs ? `<div class="tf-obs"><small>Observação</small>${esc(c.obs).replace(/\n/g, '<br>')}</div>` : ''}</div>`;
  soltaFolha(f);
}
async function cgImagens(c, sep) {
  const L = 1080, M = 56, BC = '"Barlow Condensed"', N = '600 27px Barlow', T0 = '400 25px Barlow', CZ = '#6B6358', VD = '#0E6B34', PR = '#3B2A12', l = c.itens.filter(cgTot), s = cgSoma(l);
  try { await Promise.all([`700 40px ${BC}`, T0, N].map((f) => document.fonts.load(f))); } catch (e) {}
  const logo = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'logo.png'; }), POR = 34, pgs = []; for (let i = 0; i < l.length; i += POR) pgs.push(l.slice(i, i + POR));
  const out = []; for (let p = 0; p < pgs.length; p++) { const cv = document.createElement('canvas'), x = cv.getContext('2d'), fim = p === pgs.length - 1, HL = sep ? 92 : 64; x.font = T0; const ob = []; if (fim && c.obs) { let a = ''; ('Obs.: ' + c.obs).split(/\s+/).forEach((t) => { if (a && x.measureText(a + ' ' + t).width > L - 2 * M) { ob.push(a); a = t; } else a = a ? a + ' ' + t : t; }); ob.push(a); }
    cv.width = L; cv.height = 290 + pgs[p].length * HL + (fim ? 150 + (sep ? 40 : 0) + (s.sem ? 40 : 0) + ob.length * 36 : 60) + 30;
    const T = (t, px, py, f, cor, al, w) => { x.font = f; x.fillStyle = cor; x.textAlign = al || 'left'; let r = String(t); if (w && x.measureText(r).width > w) { while (r.length > 1 && x.measureText(r + '…').width > w) r = r.slice(0, -1); r += '…'; } x.fillText(r, px, py); };
    x.fillStyle = '#fff'; x.fillRect(0, 0, L, cv.height); if (logo) x.drawImage(logo, M, 36, 330, (330 * logo.height) / logo.width); T('PEDIDO DE COMPRA', L - M, 90, `700 54px ${BC}`, '#0B3D22', 'right'); T(c.fornecedor, L - M, 132, N, PR, 'right', 600); T(dataBR(hojeISO()) + (pgs.length > 1 ? ` · página ${p + 1} de ${pgs.length}` : ''), L - M, 170, T0, CZ, 'right'); x.fillStyle = VD; x.fillRect(0, 212, L, 8);
    let y = 270; T('Produto', M, y, T0, CZ); T('Quantidade', L - M - 190, y, T0, CZ, 'right'); T('Peso', L - M, y, T0, CZ, 'right'); y += 48;
    pgs[p].forEach((i) => { x.fillStyle = '#E7E2D6'; x.fillRect(M, y - 34, L - 2 * M, 2); T(i.n, M, y, N, PR, 'left', 590); T(cgQt(cgTot(i), i), L - M - 190, y, N, VD, 'right'); T(cgCada(i) == null ? 'sem peso' : cgKg(cgCada(i) * cgTot(i)), L - M, y, T0, PR, 'right'); if (sep) T(`Itanhandu ${enQt(i.ita || 0)} · Pouso Alto ${enQt(i.pa || 0)}${i.un === 'fardo' && i.fd ? ` · fardo com ${enQt(i.fd)}` : ''}`, M, y + 32, '400 22px Barlow', CZ); y += HL; });
    if (fim) { y -= 20; x.fillStyle = '#0B3D22'; x.fillRect(M, y, L - 2 * M, 92); T('PESO TOTAL', M + 28, y + 60, `700 42px ${BC}`, '#fff'); T(cgKg(s.kg), L - M - 28, y + 63, `700 52px ${BC}`, '#F1D016', 'right'); y += 134; if (sep) { T(`Itanhandu ${cgKg(s.ita)} · Pouso Alto ${cgKg(s.pa)}`, M, y, T0, PR); y += 40; } if (s.sem) { T(`${s.sem} produto${s.sem > 1 ? 's' : ''} sem peso informado, fora da soma.`, M, y, T0, CZ); y += 40; } ob.forEach((o) => { T(o, M, y, T0, PR); y += 36; }); } else T('Continua na próxima imagem', M, y, N, CZ);
    out.push(await new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('Não consegui montar a imagem.'))), 'image/png'))); } return out;
}
function cgEnvia(c) {
  if (!c.itens.some(cgTot)) { toast('Coloque a quantidade de algum produto primeiro.', 3500); return; } const s = cgSoma(c.itens); let sep = true, vez = 0;
  const w = enModal(`<h2 style="font-size:24px">Pedido para ${esc(c.fornecedor)}</h2><p style="margin:6px 0 10px">${s.n} produtos · <b>${cgKg(s.kg)}</b></p>${s.sem ? `<div class="aviso laranja" style="margin:0 0 10px">${ic('info')}<div>${s.sem} produto${s.sem > 1 ? 's estão' : ' está'} sem peso e fora da soma.</div></div>` : ''}<label class="pc-urg"><input type="checkbox" checked data-sep> Mostrar a quantidade de cada loja</label>
<div class="er-b" style="margin-top:12px"><button type="button" class="btn or-zap" data-img disabled>${ic('chat', 20)} <span>Preparando a imagem…</span></button><button type="button" class="btn sec" data-tx>${ic('chat', 20)} Enviar em texto no WhatsApp</button><button type="button" class="btn sec" data-imp>${ic('print', 18)} Imprimir</button><small data-dica></small></div><button type="button" class="btn sec tr-larg" data-x>Fechar</button>`), im = w.querySelector('[data-img]'), dica = w.querySelector('[data-dica]');
  const monta = () => { const eu = ++vez; im.disabled = true; cgImagens(c, sep).then((bl) => { if (eu !== vez || !im.isConnected) return; const ar = bl.map((b, k) => new File([b], `pedido-${semAcento(c.fornecedor).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}${bl.length > 1 ? '-' + (k + 1) : ''}.png`, { type: 'image/png' })), fone = matchMedia('(pointer: coarse)').matches, v = ar.length > 1, envia = fone && !!(navigator.canShare && navigator.canShare({ files: ar })), copia = !fone && !v && !!(navigator.clipboard && window.ClipboardItem);
    im.disabled = false; im.querySelector('span').textContent = envia || copia ? `Enviar ${v ? ar.length + ' imagens' : 'imagem'} no WhatsApp` : v ? `Baixar as ${ar.length} imagens` : 'Baixar a imagem'; dica.textContent = envia ? 'Toque, escolha o WhatsApp e depois o fornecedor.' : copia ? 'A imagem é copiada e o WhatsApp abre. Escolha a conversa e cole (Ctrl + V).' : 'Baixe e anexe na conversa.';
    const baixa = () => ar.forEach((f, k) => setTimeout(() => { const l = document.createElement('a'); l.href = URL.createObjectURL(f); l.download = f.name; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5000); }, k * 400));
    im.onclick = async () => { if (envia) { try { await navigator.share({ files: ar }); } catch (e) { if (e.name !== 'AbortError') baixa(); } return; } if (copia) { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': ar[0] })]); toast('Imagem copiada. Escolha a conversa e cole com Ctrl + V.', 5000); window.open('https://web.whatsapp.com/', '_blank', 'noopener'); return; } catch (e) {} } baixa(); }; }).catch(() => { if (eu === vez) { im.hidden = true; dica.textContent = 'Não consegui montar a imagem. Envie em texto.'; } }); };
  w.querySelector('[data-sep]').onchange = (e) => { sep = e.target.checked; monta(); }; w.querySelector('[data-imp]').onclick = () => cgImprime(c, sep);
  w.querySelector('[data-tx]').onclick = async () => { const t = cgTexto(c, sep); if (encodeURIComponent(t).length <= 6000) { window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank', 'noopener'); return; } try { await navigator.clipboard.writeText(t); toast('O pedido é comprido, então copiei o texto. Abra a conversa e cole.', 5000); } catch (e) { window.prompt('Copie o texto:', t); } }; monta();
}
async function assumePedido(id, sim) { // um só dos compradores fica com a compra; quem chega depois é avisado
  const r = await q(sb.rpc('pedido_compra_assumir', { p_id: id, p_assumir: sim }));
  toast(r && r.ok ? (sim ? 'Combinado: esta compra ficou com você.' : 'A compra voltou a ficar livre.') : r && r.quem ? `${r.quem} já assumiu esta compra.` : 'Este pedido não está mais esperando.', 3500); return r;
}
/* linha embaixo da notificação de pedido */
const sinoPedido = (n) => (!n.pedido ? '' : `<div class="sino-pc" data-pcs="${n.pedido}">${n.resp_eu ? '<b>✓ Você vai comprar</b><button type="button" class="lnk" data-as="0">não vou mais</button>' : n.resp ? `<b>✓ ${esc(n.resp)} vai comprar</b>` : '<button type="button" class="btn sg-b" data-as="1">Eu compro</button>'}</div>`);
function ligaSinoPedido(w) {
  w.querySelectorAll('[data-pcs] [data-as]').forEach((b) => (b.onclick = async () => { const box = b.closest('[data-pcs]'), sim = b.dataset.as === '1'; b.disabled = true;
    try { const r = await assumePedido(Number(box.dataset.pcs), sim), n = { pedido: box.dataset.pcs, resp_eu: r.ok && sim, resp: r.ok ? null : r.quem };
      if (!r.ok && !r.quem) box.remove(); else { box.outerHTML = sinoPedido(n); ligaSinoPedido(w); }
      if (location.hash === '#/pedidos') render(); } catch (e) { erro(e); b.disabled = false; } }));
}
const abasPc = (F, cheg) => `<div class="abas" role="tablist"><button role="tab" data-pc-aba="" class="${F.aba ? '' : 'on'}">Pedidos da equipe</button><button role="tab" data-pc-aba="cheg" class="${F.aba ? 'on' : ''}">Já comprado (${cheg.length})</button></div>`;
const ligaAbasPc = (F) => $app.querySelectorAll('[data-pc-aba]').forEach((b) => (b.onclick = () => { F.aba = b.dataset.pcAba; render(); }));
const pcDia = (d) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '');
/* o que já foi comprado e ainda não chegou */
function telaChegando(cheg, gere, F) {
  const t = semAcento(F.busca || '').replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean);
  const vis = cheg.filter((x) => (!F.u || x.unidade === F.u) && t.every((k) => (' ' + semAcento([x.nome, x.codigo, x.fornecedor].join(' ')).replace(/[^a-z0-9]+/g, ' ')).includes(' ' + k)));
  const comp = new Map(); vis.forEach((x) => comp.set(x.compra, [...(comp.get(x.compra) || []), x]));
  shell('pedidos', `${topo('Pedidos de compra', 'O que já foi comprado e está para chegar. Confira aqui antes de pedir.', gere ? `<button class="btn" id="pc-copia">${ic('plus', 18)} Mandar cópia do pedido</button>` : '', false)}${abasPc(F, cheg)}
<div class="card pad pc-fil"><input class="inp" id="pc-busca" type="search" placeholder="Procurar produto ou fornecedor" value="${esc(F.busca || '')}" autocomplete="off"><div>${[['', 'As duas lojas'], ...S.unidades.map((u) => [u.id, curtoUnid(u.id)])].map(([k, l]) => `<button type="button" role="tab" class="chip-btn ${F.u === k ? 'on' : ''}" data-pc-u="${k}">${esc(l)}</button>`).join('')}</div></div>
${[...comp.values()].map((l) => { const c = l[0], tarde = c.previsao && c.previsao < hojeISO(); return `<div class="card pad pc-comp" data-pc-comp="${c.compra}"><div class="pc-cab"><div class="pc-nome"><b>${esc(c.fornecedor)}</b><small>${esc(curtoUnid(c.unidade))} · comprado em ${pcDia(c.comprado_em)}</small></div><div class="pc-chips"><span class="chip ${tarde ? 'al' : 'ok'}">${c.previsao ? (tarde ? 'Era para ' : 'Chega ') + pcDia(c.previsao) : 'Sem previsão'}</span></div></div>
<div class="pc-lst">${l.map((x) => `<div><span>${esc(x.nome)}${x.codigo ? '' : ' <span class="chip pc-nov">Produto novo</span>'}</span><b>${esc(x.qtd || '')}</b>${gere ? `<button class="btn sec sg-b" data-pc-ch="${x.id}">Chegou</button>` : ''}</div>`).join('')}</div>
${gere ? `<div class="pc-pe"><span></span><div class="pc-ac"><button class="btn sec sg-b" data-pc-cx>Apagar</button><button class="btn sg-b" data-pc-ct>Chegou tudo</button></div></div>` : ''}</div>`; }).join('') || `<div class="card vazio">${cheg.length ? 'Nada encontrado.' : 'Nenhuma compra a caminho.'}</div>`}`);
  ligaAbasPc(F); $app.querySelectorAll('[data-pc-u]').forEach((b) => (b.onclick = () => { F.u = b.dataset.pcU; render(); }));
  const bu = document.getElementById('pc-busca'); let tm; bu.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { F.busca = bu.value; F.foco = 1; render(); }, 350); };
  if (F.foco) { F.foco = 0; bu.focus(); bu.setSelectionRange(bu.value.length, bu.value.length); }
  const cp = document.getElementById('pc-copia'); if (cp) cp.onclick = () => abrirCopia();
  const faz = (sel, f) => $app.querySelectorAll(sel).forEach((b) => (b.onclick = async () => { b.disabled = true; try { if ((await f(b)) !== false) return render(); } catch (e) { erro(e); } b.disabled = false; }));
  const cid = (b) => Number(b.closest('[data-pc-comp]').dataset.pcComp);
  faz('[data-pc-ch]', (b) => q(sb.rpc('compra_chegou', { p_compra: cid(b), p_item: Number(b.dataset.pcCh) })));
  faz('[data-pc-ct]', (b) => (confirm('Chegou tudo desta compra?') ? q(sb.rpc('compra_chegou', { p_compra: cid(b), p_item: null })) : false));
  faz('[data-pc-cx]', (b) => (confirm('Apagar esta compra da lista?') ? q(sb.rpc('compra_apagar', { p_compra: cid(b) })) : false));
}
/* leitura da cópia: PDF, Excel ou texto colado viram linhas; cada linha é comparada com o cadastro */
async function linhasDaCopia(f) {
  if (/\.xlsx?$/i.test(f.name)) return (await lerXlsx(f)).map((r) => Object.values(r).map((v) => String(v).trim()).filter(Boolean).join('  '));
  if (/\.(txt|csv)$/i.test(f.name)) return (await f.text()).split(/\r?\n/);
  if (!/\.pdf$/i.test(f.name)) throw new Error('Mande o pedido em PDF ou Excel, ou cole o texto dele.');
  const base = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/'; if (!window.pdfjsLib) await carregaScript(base + 'pdf.min.js');
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
  const pdf = await window.pdfjsLib.getDocument({ data: await f.arrayBuffer(), isEvalSupported: false }).promise, out = [];
  for (let n = 1; n <= Math.min(pdf.numPages, 30); n++) { const lin = []; // junta os pedaços que estão na mesma altura da página
    (await (await pdf.getPage(n)).getTextContent()).items.forEach((i) => { if (!i.str.trim()) return; const y = i.transform[5]; let l = lin.find((x) => Math.abs(x.y - y) < 3); if (!l) lin.push(l = { y, p: [] }); l.p.push([i.transform[4], i.str]); });
    lin.sort((a, c) => c.y - a.y).forEach((l) => out.push(l.p.sort((a, c) => a[0] - c[0]).map((x) => x[1]).join('  '))); }
  if (!out.length) throw new Error('Este PDF é uma foto, sem texto para ler. Cole o texto do pedido ou use o PDF original do fornecedor.');
  return out;
}
const PC_UN = 'sacos?|scs?|sco|un|und|unid|unidades?|cxs?|caixas?|kgs?|fds?|fardos?|pcs?|p[cç]s?|pct|pacotes?|lts?|litros?|gl|galoes|mts?|metros|rolos?|rl|bd|baldes?|fr|frascos?';
function acharProdutos(linhas, prod) {
  const pal = (t) => semAcento(t).replace(/(\d)[.,](\d)/g, '$1p$2').replace(/(\d)\s*(kg|ml|mm|mts?|lt?|gr?|cm)\b/g, '$1$2').replace(/[^a-z0-9]+/g, ' ').split(' ').filter((x) => x.length > 1);
  const df = {}, idx = {}, bar = {}; prod.forEach((p) => { if (p.barras) bar[String(p.barras).replace(/\D/g, '')] = p; p._p = p._p || [...new Set(pal(p.nome))]; p._p.forEach((w) => { df[w] = (df[w] || 0) + 1; (idx[w] = idx[w] || []).push(p); }); });
  const peso = (w) => Math.log(1 + prod.length / (df[w] || 1)); const out = [];
  for (const bruta of linhas) { const l = bruta.replace(/\s+$/, '').trim(); if (l.length < 4 || !/[a-zà-ú]{3}/i.test(l)) continue;
    const un = l.match(new RegExp(`(?:^|\\s)(\\d{1,5}(?:[.,]\\d{1,4})?)\\s*(${PC_UN})(?=\\s|$|\\.)`, 'i')) || l.match(new RegExp(`(?:^|\\s)(${PC_UN})\\s+(\\d{1,5}(?:[.,]\\d{1,4})?)(?=\\s|$)`, 'i'));
    const pri = l.match(/^(\d{1,4})\s*x?\s+(?=[a-zà-ú])/i); let qtd = '';
    if (pri) qtd = pri[1]; else if (un) { const [n, u] = /^\d/.test(un[1]) ? [un[1], un[2]] : [un[2], un[1]]; qtd = n.replace(/[.,]0+$/, '') + ' ' + u.toLowerCase(); }
    let p = null, certo = false; for (const c of l.match(/\b\d{8,14}\b/g) || []) if (bar[c.replace(/^0+(?=\d{13}$)/, '')]) { p = bar[c.replace(/^0+(?=\d{13}$)/, '')]; certo = true; break; }
    if (!p) { const ws = [...new Set(pal(l))].filter((w) => df[w]), pts = new Map(); ws.forEach((w) => { if (df[w] < 1500) idx[w].forEach((x) => pts.set(x, (pts.get(x) || 0) + peso(w))); });
      let m = 0; pts.forEach((v, x) => { const tot = x._p.reduce((s, w) => s + peso(w), 0), nota = (v / tot) * (x.movimenta ? 1 : 0.93); if (x._p.filter((w) => ws.includes(w)).length >= Math.min(2, x._p.length) && nota > m) { m = nota; p = x; } }); if (m < 0.6) p = null; certo = m >= 0.85; }
    if (p || (qtd && /[a-zà-ú]{4}/i.test(l) && !/total|telefone|fone|cep|cnpj|pagamento|vencimento|endere/i.test(l))) out.push({ linha: l, p, certo, qtd, vai: !!p }); }
  return out;
}
function abrirCopia() {
  const w = document.createElement('div'); w.className = 'modal-fundo'; let itens = [];
  w.innerHTML = `<form class="modal pc-form pc-larga" role="dialog" aria-modal="true" aria-labelledby="pcc-t"><h2 id="pcc-t" style="font-size:24px">Mandar cópia do pedido</h2>
<div class="pc-dois"><label class="campo">Fornecedor<input class="inp" name="forn" required maxlength="80"></label><label class="campo">Para qual loja?<select class="inp" name="u">${S.unidades.map((u) => `<option value="${u.id}" ${u.id === S.me.unidade ? 'selected' : ''}>${esc(curtoUnid(u.id))}</option>`).join('')}</select></label><label class="campo">Previsão de chegada<input class="inp" type="date" name="prev"></label></div>
<div id="pcc-e"><label class="campo">Arquivo do pedido (PDF ou Excel)<input class="inp" type="file" id="pcc-a" accept=".pdf,.xlsx,.xls,.txt,.csv" style="padding-top:10px"></label><label class="campo" style="margin-top:12px">Ou cole o texto do pedido<textarea class="inp" id="pcc-x" rows="4" placeholder="40 sacos sal comum 25kg"></textarea></label><button type="button" class="btn sec" id="pcc-l" style="margin-top:10px">Ler texto</button></div>
<div id="pcc-r"></div><div class="acoes" style="justify-content:flex-end"><button type="button" class="btn sec" data-x>Cancelar</button><button class="btn" type="submit" disabled>${ic('check', 18)} Publicar para a equipe</button></div></form>`;
  document.body.appendChild(w); const f = w.querySelector('form'), r = w.querySelector('#pcc-r'), bt = f.querySelector('[type=submit]'); w.onclick = (e) => { if (e.target.closest('[data-x]')) w.remove(); };
  const pinta = () => { const n = itens.filter((i) => i.vai).length; bt.disabled = !n;
    r.innerHTML = `<b>Confira o que foi lido: ${n} de ${itens.length} vão para a lista</b><div class="pc-lidos">${itens.map((i, k) => `<div class="${i.vai ? '' : 'pc-off'}"><input type="checkbox" data-v="${k}" ${i.vai ? 'checked' : ''} aria-label="Incluir"><div><b>${esc(i.p ? i.p.nome : i.linha)}</b><small>${i.p ? `${i.certo ? '' : '<span class="pc-duv">Confira se é este.</span> '}No pedido: ${esc(i.linha)}` : 'Não achei no cadastro. Marque se for produto novo.'}</small></div><input class="inp" data-q="${k}" value="${esc(i.qtd)}" maxlength="40" placeholder="Qtd." aria-label="Quantidade">${i.p ? `<button type="button" class="lnk" data-n="${k}">não é este</button>` : ''}</div>`).join('')}</div>`;
    r.querySelectorAll('[data-v]').forEach((c) => (c.onchange = () => { itens[c.dataset.v].vai = c.checked; pinta(); })); r.querySelectorAll('[data-q]').forEach((c) => (c.oninput = () => (itens[c.dataset.q].qtd = c.value)));
    r.querySelectorAll('[data-n]').forEach((c) => (c.onclick = () => { Object.assign(itens[c.dataset.n], { p: null, vai: false }); pinta(); })); };
  const ler = async (pega) => { r.innerHTML = '<p style="color:var(--suave)">Lendo o pedido…</p>'; try { const l = await pega(); itens = acharProdutos(l, await pcProdutos()); if (!itens.length) throw new Error('Não encontrei produtos neste pedido.'); pinta(); } catch (e) { itens = []; bt.disabled = true; r.innerHTML = `<div class="aviso laranja" style="margin:0">${ic('info')}<div>${esc(e.message || String(e))}</div></div>`; } };
  w.querySelector('#pcc-a').onchange = (e) => { const a = e.target.files[0]; if (a) ler(() => linhasDaCopia(a)); }; w.querySelector('#pcc-l').onclick = () => ler(async () => w.querySelector('#pcc-x').value.split(/\r?\n/));
  f.onsubmit = async (e) => { e.preventDefault(); bt.disabled = true; const d = new FormData(f);
    try { const x = await q(sb.rpc('compra_registrar', { p_unidade: d.get('u'), p_fornecedor: String(d.get('forn')).trim(), p_previsao: d.get('prev') || null, p_itens: itens.filter((i) => i.vai).map((i) => ({ codigo: i.p ? i.p.codigo : null, nome: (i.p ? i.p.nome : i.linha).slice(0, 120), qtd: i.qtd.trim() || null })) }));
      w.remove(); toast(`Compra publicada para a equipe.${x && x.atendidos ? ` ${x.atendidos} pedido${x.atendidos > 1 ? 's' : ''} da equipe marcado${x.atendidos > 1 ? 's' : ''} como comprado${x.atendidos > 1 ? 's' : ''}.` : ''}`, 4500); render(); } catch (err) { erro(err); bt.disabled = false; } };
}
function abrirPedido() {
  const w = document.createElement('div'); w.className = 'modal-fundo'; let esc1 = null, tipo = 'trabalha';
  w.innerHTML = `<form class="modal pc-form" role="dialog" aria-modal="true" aria-labelledby="pcf-t"><h2 id="pcf-t" style="font-size:24px">Pedir produto</h2>
<div class="sg-tipos"><label><input type="radio" name="tipo" value="trabalha" checked><span>📦 Já trabalhamos</span></label><label><input type="radio" name="tipo" value="novidade"><span>✨ Produto novo</span></label></div>
<div id="pcf-a"><label class="campo">Qual produto?<input class="inp" id="pcf-b" type="search" autocomplete="off" placeholder="Nome, código ou código de barras"></label><div id="pcf-r" class="pc-res"></div></div><div id="pcf-j"></div>
<label class="campo" id="pcf-n" hidden>Nome do produto e marca<input class="inp" name="nome" maxlength="120" placeholder="ex.: Bebedouro automático 20 litros, marca X"></label>
<div class="pc-dois"><label class="campo">Para qual loja?<select class="inp" name="u">${S.unidades.map((u) => `<option value="${u.id}" ${u.id === S.me.unidade ? 'selected' : ''}>${esc(curtoUnid(u.id))}</option>`).join('')}</select></label>
<label class="campo">Quantidade (se souber)<input class="inp" name="qtd" maxlength="40" placeholder="ex.: 10 sacos"></label></div>
<label class="campo">Observação<textarea class="inp" name="obs" rows="2" maxlength="500" placeholder="ex.: 3 clientes procuraram esta semana"></textarea></label>
<label class="pc-urg"><input type="checkbox" name="urg"> É urgente (cliente esperando ou já acabou)</label>
<div class="acoes" style="justify-content:flex-end"><button type="button" class="btn sec" data-x>Cancelar</button><button class="btn" type="submit">${ic('check', 18)} Enviar pedido</button></div></form>`;
  document.body.appendChild(w); const f = w.querySelector('form'), bu = w.querySelector('#pcf-b'), res = w.querySelector('#pcf-r'); const fecha = () => w.remove();
  w.onclick = (e) => { if (e.target === w || e.target.closest('[data-x]')) fecha(); };
  f.querySelectorAll('[name=tipo]').forEach((r) => (r.onchange = () => { tipo = r.value; w.querySelector('#pcf-a').hidden = tipo !== 'trabalha'; w.querySelector('#pcf-n').hidden = tipo === 'trabalha'; jaVem(); }));
  const jaVem = () => { const a = tipo === 'trabalha' && esc1 ? (S._pcCheg || []).filter((x) => x.codigo === esc1.codigo) : [], aqui = a.find((x) => x.unidade === f.u.value), x = aqui || a[0]; const av = w.querySelector('#pcf-j'); f.querySelector('[type=submit]').disabled = !!aqui;
    av.innerHTML = x ? `<div class="aviso ${aqui ? 'laranja' : ''}" style="margin:0">${ic('info')}<div><b>${aqui ? 'Já foi comprado, não precisa pedir.' : 'Já foi comprado para ' + esc(curtoUnid(x.unidade)) + '.'}</b><br>${[x.qtd ? esc(x.qtd) : '', esc(x.fornecedor), x.previsao ? 'previsão ' + pcDia(x.previsao) : 'sem previsão de chegada'].filter(Boolean).join(' · ')}</div></div>` : ''; };
  f.u.onchange = () => jaVem();
  const escolhe = (p) => { esc1 = p; bu.value = ''; bu.closest('label').hidden = !!p;
    res.innerHTML = p ? `<div class="pc-esc"><div><b>${esc(p.nome)}</b><small>Cód. ${esc(p.codigo)}${p.fabricante ? ' · ' + esc(tituloCase(p.fabricante)) : ''}</small></div><button type="button" class="lnk" data-tr>trocar</button></div>` : '';
    jaVem(); const t = res.querySelector('[data-tr]'); if (t) t.onclick = () => { escolhe(null); bu.focus(); }; };
  let tm; bu.oninput = () => { clearTimeout(tm); tm = setTimeout(async () => { const t = semAcento(bu.value).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean);
    if (t.join('').length < 2) { res.innerHTML = ''; return; }
    try { const l = (await pcProdutos()).filter((p) => t.every((k) => p._k.includes(' ' + k))).slice(0, 8);
      res.innerHTML = l.map((p, i) => `<button type="button" data-i="${i}"><b>${esc(p.nome)}</b><small>Cód. ${esc(p.codigo)}${p.fabricante ? ' · ' + esc(tituloCase(p.fabricante)) : ''}</small></button>`).join('') || '<small class="pc-nada">Não achei. Se a loja ainda não trabalha com ele, marque “Produto novo”.</small>';
      res.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => escolhe(l[b.dataset.i]))); } catch (e) { erro(e); } }, 250); };
  bu.onkeydown = (e) => { if (e.key === 'Enter') e.preventDefault(); };
  f.onsubmit = async (e) => { e.preventDefault(); const d = new FormData(f), nome = String(d.get('nome') || '').trim();
    if (tipo === 'trabalha' && !esc1) { toast('Procure e escolha o produto na lista.'); bu.focus(); return; }
    if (tipo === 'novidade' && nome.length < 3) { toast('Escreva o nome do produto.'); f.nome.focus(); return; }
    const bt = f.querySelector('[type=submit]'); bt.disabled = true;
    try { const r = await q(sb.rpc('pedido_compra_criar', { p_unidade: d.get('u'), p_codigo: tipo === 'trabalha' ? esc1.codigo : null, p_nome: tipo === 'trabalha' ? esc1.nome : nome, p_qtd: String(d.get('qtd') || '').trim() || null, p_obs: String(d.get('obs') || '').trim() || null, p_urgente: !!d.get('urg') }));
      fecha(); toast(r && r.ja_comprado ? 'Esse produto já foi comprado para esta loja e está para chegar. Não precisa pedir.' : r && r.ja_existia ? 'Esse produto já estava na lista. Marquei que você também precisa.' : 'Pedido enviado. Obrigado!', 4000); S._pc = { st: 'novo', tipo: '', u: '' }; render(); } catch (err) { erro(err); bt.disabled = false; } };
}
async function avisoPedidos() { // aviso no topo da projeção de compras
  const box = document.getElementById('pc-aviso'); if (!box) return;
  try { const n = (await q(sb.rpc('compras_painel'))).pedidos.filter((x) => x.status === 'novo'); if (!n.length || !box.isConnected) return; const nv = n.filter((x) => x.tipo === 'novidade').length, ur = n.filter((x) => x.urgente).length;
    box.innerHTML = `<a class="card pad pc-faixa" href="#/pedidos">${ic('users', 20)}<div><b>${n.length} pedido${n.length > 1 ? 's' : ''} da equipe esperando</b><small>${[`${n.length - nv} que já trabalhamos`, `${nv} produto${nv === 1 ? '' : 's'} novo${nv === 1 ? '' : 's'}`, ur ? `${ur} urgente${ur > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')}</small></div><span>Ver pedidos ›</span></a>`; } catch (e) {}
}
/* ---------------- Orçamentos ----------------
   Cliente do Órix (ou nome digitado), produtos com o preço do sistema, desconto por item e no total, e envio pelo WhatsApp em texto ou imagem.
   Desconto livre, mas o cliente só recebe depois que o administrador aprova; ele vê custo, margem e a comissão estimada pela Tabela de comissão.
   O orçamento não baixa estoque, não entra no Órix e não muda comissão nenhuma. */
const OR_ST = { pendente: ['Esperando aprovação', 'sol'], devolvido: ['Devolvido', 'al'], aprovado: ['Aprovado', 'ok'], vendido: ['Virou venda', 'ok'], perdido: ['Não fechou', 'cinza'] };
const OR_PAG = ['À vista', 'Pix', 'Dinheiro', 'Cartão de débito', 'Cartão de crédito', 'Boleto', 'A prazo', 'A combinar'];
const orNum = (v) => { // número do banco passa direto; digitado aceita 1.000,50 / 1.000 / 2,5 / 2.5
  if (typeof v === 'number') return v > 0 ? v : 0;
  const s = String(v ?? '').trim(), x = parseFloat(s.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s); return Number.isFinite(x) && x > 0 ? x : 0;
};
const orTx = (v) => (v ? String(v).replace('.', ',') : '');
const orR = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
const orDesc = (base, d, t) => Math.min(base, orR(t === 'r' ? orNum(d) : (base * orNum(d)) / 100));
function orConta(o) {
  let bruto = 0, liq = 0; const it = o.itens.map((i) => { const b = orR(orNum(i.qtd) * orNum(i.preco)), d = orDesc(b, i.desc, i.dt); bruto += b; liq += b - d; return { b, d, t: orR(b - d) }; });
  bruto = orR(bruto); liq = orR(liq); const dg = orDesc(liq, o.desc, o.dt), fr = orR(orNum(o.frete)), desc = orR(bruto - liq + dg);
  return { it, peso: o.itens, bruto, desc, frete: fr, total: orR(liq - dg + fr), pc: bruto ? (desc / bruto) * 100 : 0 };
}
const orDia = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '');
const orCel = (c) => { let x = String(c || '').replace(/\D/g, ''); if (/^55\d{10,11}$/.test(x)) x = x.slice(2); return /^\d{10,11}$/.test(x) ? x : ''; };
const orCelF = (c) => { const x = orCel(c); return x ? `(${x.slice(0, 2)}) ${x.slice(2, -4)}-${x.slice(-4)}` : ''; };
const orNovo = () => ({ id: null, cod: null, novo: false, cliente: '', cidade: '', celular: '', endereco: '', unidade: S.me.unidade || S.unidades[0].id, itens: [], desc: '', dt: 'p', frete: '', pagamento: 'À vista', validade: addDiaISO(hojeISO(), 7), obs: '' });
/* fechar por um valor: a diferença vira desconto em reais, dividido por igual entre os produtos (nenhum fica negativo; centavos que sobram vão nos primeiros) */
function orFecha(o, alvo) {
  const c = orConta(o), ct = (v) => Math.round(v * 100), A = ct(alvo), fr = ct(c.frete), br = c.it.map((r) => ct(r.b)), soma = (l) => l.reduce((s, v) => s + v, 0);
  if (!o.itens.length || br.some((v) => !v)) return { erro: 'Antes, confira os produtos, as quantidades e os preços.' };
  if (A > soma(br) + fr) return { erro: `Sem desconto o total é ${brl((soma(br) + fr) / 100)}. Coloque um valor igual ou menor.` };
  if (A <= fr) return { erro: fr ? `O valor precisa ser maior que o frete (${brl(c.frete)}).` : 'Coloque o valor total.' };
  let liq = c.it.map((r) => ct(r.t)), falta = soma(liq) + fr - A; const doCheio = falta < 0; if (doCheio) { liq = br.slice(); falta = soma(br) + fr - A; } // subiu o valor: recalcula do preço cheio
  const tira = falta, parte = br.map(() => 0); let ab = liq.map((v, k) => k).filter((k) => liq[k] > 0);
  while (falta > 0 && ab.length) { const cada = Math.floor(falta / ab.length); if (!cada) { ab.slice(0, falta).forEach((k) => (parte[k] += 1)); falta = 0; break; } ab.forEach((k) => { const x = Math.min(cada, liq[k] - parte[k]); parte[k] += x; falta -= x; }); ab = ab.filter((k) => liq[k] > parte[k]); }
  o.itens.forEach((i, k) => { const d = br[k] - liq[k] + parte[k]; if (parte[k] || doCheio) { i.desc = d ? (d / 100).toFixed(2).replace('.', ',') : ''; i.dt = 'r'; } }); o.desc = '';
  return { tira: tira / 100, pc: (tira / soma(br)) * 100, menor: Math.min(...parte) / 100, maior: Math.max(...parte) / 100 };
}
const orAnda = (o) => ['pendente', 'devolvido', 'aprovado'].includes(o.status);
const orVenceu = (o) => orAnda(o) && o.validade < hojeISO();
/* quanto cada produto ficou de verdade: o desconto do total é dividido entre os produtos */
function orAnalise(o) {
  const c = orConta(o), liq = c.it.reduce((s, r) => s + r.t, 0), k = liq ? (c.total - c.frete) / liq : 1;
  const it = o.itens.map((i, n) => { const v = c.it[n].t * k, qt = orNum(i.qtd), cu = Number(i.custo) > 0 ? Number(i.custo) : null; return { v, un: qt ? v / qt : 0, pc: c.it[n].b ? (1 - v / c.it[n].b) * 100 : 0, cu, mg: cu != null && v ? ((v - cu * qt) / v) * 100 : null, com: Number(i.com_pct) ? orR((v * Number(i.com_pct)) / 100) : 0 }; });
  const comCusto = it.filter((r) => r.cu != null), vc = comCusto.reduce((s, r) => s + r.v, 0), custo = o.itens.reduce((s, i, n) => s + (it[n].cu != null ? it[n].cu * orNum(i.qtd) : 0), 0);
  return { it, custo, lucro: vc - custo, mg: vc ? ((vc - custo) / vc) * 100 : null, sem: it.length - comCusto.length, com: orR(it.reduce((s, r) => s + r.com, 0)) };
}
const orResumo = (c) => `<div><span>Produtos</span><span>${brl(c.bruto)}</span></div>${c.desc ? `<div class="or-des"><span>Desconto (${nq(c.pc, c.pc < 1 ? 2 : 1)}%)</span><span>− ${brl(c.desc)}</span></div>` : ''}${c.frete ? `<div><span>Frete</span><span>${brl(c.frete)}</span></div>` : ''}<div class="or-tt"><span>Total</span><b>${brl(c.total)}</b></div>${pesoLn(c.peso)}`;

async function vOrcamentos() {
  const [P] = await Promise.all([q(sb.rpc('orcamentos_painel')), D.unidades()]); const F = S._or && S._or.de === S.me.id ? S._or : (S._or = { de: S.me.id, st: P.lista.some((o) => o.decide && o.status === 'pendente') ? 'pendente' : 'anda', busca: '' }); S._orAp = P.direto;
  if (F.ed) return orEditor(F.ed);
  if (F.ver) { const o = P.lista.find((x) => x.id === F.ver); if (o) return orVer(o, P); F.ver = null; }
  const t = semAcento(F.busca).split(/\s+/).filter(Boolean), base = P.lista.filter((o) => t.every((k) => semAcento(`${o.cliente} ${o.id} ${o.autor_nome}`).includes(k))), noF = (o, k) => (k === 'anda' ? orAnda(o) : o.status === k && (k !== 'pendente' || o.decide)), vis = base.filter((o) => noF(o, F.st)), FIL = [...(P.aprova ? [['pendente', 'Para aprovar']] : []), ['anda', 'Em andamento'], ['vendido', 'Virou venda'], ['perdido', 'Não fechou']];
  shell('orcamentos', `${topo('Orçamentos', P.loja ? `Os orçamentos da equipe de ${esc(curtoUnid(P.loja))}.`  : P.todos ? 'Os orçamentos de toda a equipe.' : 'Monte o orçamento. Depois de aprovado, mande para o cliente pelo WhatsApp.', S.me._sim ? '' : `<button class="btn" id="or-novo">${ic('plus', 18)} Novo orçamento</button>`, false)}
<div class="card pad pc-fil"><input class="inp" id="or-b" type="search" placeholder="Procurar cliente ou número" value="${esc(F.busca)}" autocomplete="off"><div>${FIL.map(([k, l]) => `<button type="button" class="chip-btn ${F.st === k ? 'on' : ''}" data-or-st="${k}">${l} (${base.filter((o) => noF(o, k)).length})</button>`).join('')}</div></div>
<div class="card pad">${vis.map((o) => `<button type="button" class="or-lin" data-or="${o.id}"><span><b>${esc(o.cliente)}</b><small>Nº ${o.id} · ${new Date(o.criado_em).toLocaleDateString('pt-BR')} · ${o.itens.length} ${o.itens.length === 1 ? 'item' : 'itens'}${P.todos ? ' · ' + esc(o.autor_nome) : ''}</small></span><span class="or-dir"><b>${brl(orConta(o).total)}</b>${orVenceu(o) ? '<span class="chip al">Venceu</span>' : orAnda(o) ? `<span class="chip ${OR_ST[o.status][1]}">${OR_ST[o.status][0]}</span>` : `<small>${orDia(o.validade)}</small>`}</span></button>`).join('') || `<div class="vazio">${F.st === 'pendente' ? 'Nenhum orçamento esperando a sua aprovação.' : F.st === 'anda' ? 'Nenhum orçamento em andamento.' : 'Nada por aqui.'}</div>`}</div>`);
  const nv = document.getElementById('or-novo'); if (nv) nv.onclick = () => { F.ed = orNovo(); render(); };
  $app.querySelectorAll('[data-or-st]').forEach((b) => (b.onclick = () => { F.st = b.dataset.orSt; render(); }));
  $app.querySelectorAll('[data-or]').forEach((b) => (b.onclick = async () => { F.ver = Number(b.dataset.or); await render(); scrollTo(0, 0); }));
  const bu = document.getElementById('or-b'); let tm; bu.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { F.busca = bu.value; F.foco = 1; render(); }, 350); };
  if (F.foco) { F.foco = 0; bu.focus(); bu.setSelectionRange(bu.value.length, bu.value.length); }
}

function orEditor(o) {
  const F = S._or, sel = (a, v) => `<select class="inp or-dt" ${a} aria-label="Tipo de desconto"><option value="p" ${v === 'p' ? 'selected' : ''}>%</option><option value="r" ${v === 'r' ? 'selected' : ''}>R$</option></select>`;
  shell('orcamentos', `${topo(o.id ? `Alterar orçamento ${o.id}` : 'Novo orçamento', S._orAp ? 'Escolha o cliente, coloque os produtos e salve.' : 'Escolha o cliente, coloque os produtos e mande para aprovação.', '', false)}
${o.recado ? `<div class="aviso laranja" style="margin-bottom:14px">${ic('info')}<div><b>Devolvido para ajustar:</b> ${esc(o.recado)}</div></div>` : ''}<form id="or-f" class="or-f" novalidate><div class="card pad"><h2>1. Cliente</h2><div id="or-cli"></div>
<div class="pc-dois"><label class="campo">WhatsApp do cliente<input class="inp" id="or-cel" type="tel" maxlength="20" placeholder="(35) 99999-9999" value="${esc(orCelF(o.celular) || o.celular || '')}"></label><label class="campo">Loja<select class="inp" id="or-u">${S.unidades.map((u) => `<option value="${u.id}" ${u.id === o.unidade ? 'selected' : ''}>${esc(curtoUnid(u.id))}</option>`).join('')}</select></label></div><label class="campo">Endereço<input class="inp" id="or-en" maxlength="250" autocomplete="off" placeholder="Rua ou sítio, número, bairro, cidade" value="${esc(o.endereco || '')}"></label></div>
<div class="card pad"><h2>2. Produtos</h2><input class="inp" id="or-p" type="search" autocomplete="off" placeholder="Nome, código ou código de barras" aria-label="Procurar produto"><div id="or-pr" class="pc-res"></div><div id="or-it"></div></div>
<div class="card pad"><h2>3. Condições</h2><div class="or-3"><label class="campo">Desconto no total<span class="or-par"><input class="inp" id="or-d" inputmode="decimal" placeholder="0" value="${esc(o.desc)}">${sel('id="or-dt"', o.dt)}</span></label><label class="campo">Frete (R$)<input class="inp" id="or-fr" inputmode="decimal" placeholder="0,00" value="${esc(o.frete)}"></label>
<label class="campo">Pagamento<select class="inp" id="or-pg">${OR_PAG.map((x) => `<option ${x === o.pagamento ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label class="campo">Vale até<input class="inp" id="or-v" type="date" min="${hojeISO()}" value="${o.validade}"></label></div>
<label class="campo">Observação para o cliente<textarea class="inp" id="or-o" rows="2" maxlength="400" placeholder="ex.: entrega na propriedade em até 3 dias">${esc(o.obs)}</textarea></label></div>
<div class="card pad"><div class="or-tot" id="or-tot"></div><div class="or-fe"><label class="campo" for="or-tf">Fechar o valor total em (R$)</label><span class="or-par"><input class="inp" id="or-tf" inputmode="decimal" autocomplete="off" placeholder="ex.: 1.100,00" value="${esc(o._alvo || '')}"><button type="button" class="btn sec" id="or-ta">Aplicar</button></span><small id="or-tm" role="status">O sistema calcula o desconto e divide por igual entre os produtos.</small></div></div><div class="acoes" style="justify-content:flex-end"><button type="button" class="btn sec" id="or-x">Cancelar</button><button class="btn" type="submit">${ic('check', 18)} ${S._orAp ? 'Salvar orçamento' : 'Mandar para aprovação'}</button></div></form>`);
  const g = (i) => document.getElementById(i), f = g('or-f'), bt = f.querySelector('[type=submit]');
  const soma = () => {
    const c = orConta(o);
    $app.querySelectorAll('[data-t]').forEach((e) => { const x = c.it[e.dataset.t]; e.innerHTML = `${x.d ? `<s>${brl(x.b)}</s> ` : ''}<b>${brl(x.t)}</b>`; });
    g('or-tot').innerHTML = orResumo(c); bt.disabled = !o.itens.length;
  };
  // valor fechado: guarda os descontos de antes, para poder trocar o valor ou desfazer
  const AJ = 'O sistema calcula o desconto e divide por igual entre os produtos.', diz = (t, ruim) => { const m = g('or-tm'); m.textContent = t; m.classList.toggle('or-er', !!ruim); };
  const mostraDesc = () => { const poe = (e, v) => { if (e && e.value !== String(v)) e.value = v; }; $app.querySelectorAll('#or-it [data-c=desc],#or-it [data-c=dt]').forEach((e) => poe(e, o.itens[e.dataset.k][e.dataset.c])); poe(g('or-d'), o.desc); };
  const desfaz = () => { if (!o._b) return false; o.itens.forEach((i) => { const b = o._b.it.get(i); if (b) Object.assign(i, b); }); o.desc = o._b.desc; o._b = null; return true; };
  const fecha = () => {
    const v = g('or-tf').value.trim(); desfaz(); o._alvo = v; let r = null;
    if (v) { const b = { it: new Map(o.itens.map((i) => [i, { desc: i.desc, dt: i.dt }])), desc: o.desc }; r = orFecha(o, orNum(v)); if (!r.erro) o._b = b; }
    mostraDesc(); soma(); const n = o.itens.length;
    if (!r) diz(AJ); else if (r.erro) diz(r.erro, true); else if (!r.tira) diz('O total já é este valor, sem desconto a mais.');
    else diz(`Desconto de ${brl(r.tira)} (${nq(r.pc, 2)}%): ${n === 1 ? 'todo no único produto.' : r.maior - r.menor > 0.011 ? `dividido entre os ${n} produtos. Os mais baratos chegaram a zero e o resto foi para os outros.` : `${r.maior > r.menor ? 'cerca de ' : ''}${brl(r.maior)} em cada um dos ${n} produtos.`}`);
    return !r || !r.erro;
  };
  const mudou = () => { if (desfaz()) { o._alvo = ''; g('or-tf').value = ''; mostraDesc(); diz('O orçamento mudou e tirei o desconto do valor fechado. Coloque o valor total de novo.', true); } };
  const pintaItens = () => {    g('or-it').innerHTML = o.itens.map((i, k) => `<div class="or-i"><div class="or-ic"><div><b>${esc(i.nome)}</b><small>Cód. ${esc(i.codigo)}${i.un ? ' · ' + esc(i.un) : ''}</small></div><button type="button" class="or-rm" data-rm="${k}" aria-label="Tirar ${esc(i.nome)}">×</button></div>
<div class="or-cs"><label>Qtd.<input class="inp" inputmode="decimal" data-k="${k}" data-c="qtd" value="${esc(i.qtd)}"></label><label>Preço${i.fixo ? `<span class="or-fx">${brl(i.preco)}</span>` : `<input class="inp" inputmode="decimal" data-k="${k}" data-c="preco" value="${esc(i.preco || '')}" placeholder="0,00">`}</label><label>Desconto<span class="or-par"><input class="inp" inputmode="decimal" data-k="${k}" data-c="desc" value="${esc(i.desc)}" placeholder="0">${sel(`data-k="${k}" data-c="dt"`, i.dt)}</span></label></div><div class="or-st" data-t="${k}"></div></div>`).join('') || '<div class="vazio">Nenhum produto ainda. Procure acima.</div>';
    g('or-it').querySelectorAll('[data-c]').forEach((e) => (e.oninput = () => { if (['desc', 'dt'].includes(e.dataset.c)) { if (o._b) { o._b = null; o._alvo = ''; g('or-tf').value = ''; diz(AJ); } } else mudou(); o.itens[e.dataset.k][e.dataset.c] = e.value; soma(); }));
    g('or-it').querySelectorAll('[data-rm]').forEach((e) => (e.onclick = () => { mudou(); o.itens.splice(Number(e.dataset.rm), 1); pintaItens(); })); soma();
  };
  const pintaCli = () => {
    const c = g('or-cli'), limpa = (novo, nome) => { Object.assign(o, { cod: null, novo, cliente: nome || '', cidade: '', celular: '', endereco: '' }); g('or-cel').value = ''; g('or-en').value = ''; pintaCli(); };
    if (o.novo) { // sem cadastro no Órix: nome e endereço digitados
      c.innerHTML = `<label class="campo">Nome do cliente novo<input class="inp" id="or-nn" maxlength="120" autocomplete="off" value="${esc(o.cliente)}" placeholder="Nome completo"></label><button type="button" class="lnk or-tr">Procurar no cadastro do Órix</button>`;
      g('or-nn').oninput = () => { o.cliente = g('or-nn').value; }; c.querySelector('.or-tr').onclick = () => { limpa(false); g('or-c').focus(); }; return;
    }
    if (o.cliente) {
      c.innerHTML = `<div class="pc-esc"><div><b>${esc(o.cliente)}</b><small>${o.cod ? 'Cód. ' + esc(o.cod) : 'Sem cadastro no Órix'}${o.cidade ? ' · ' + esc(tituloCase(o.cidade)) : ''}</small></div><button type="button" class="lnk">trocar</button></div>`;
      c.querySelector('button').onclick = () => { limpa(false); g('or-c').focus(); }; return;
    }
    c.innerHTML = `<input class="inp" id="or-c" type="search" autocomplete="off" maxlength="80" placeholder="Nome ou código do cliente" aria-label="Procurar cliente"><div class="pc-res" id="or-cr"></div><button type="button" class="btn sec or-tr" id="or-cn">${ic('plus', 18)} Cliente novo</button>`;
    const bu = g('or-c'), r = g('or-cr'); let tm, vez = 0; const usa = (x) => { Object.assign(o, x); g('or-cel').value = orCelF(o.celular); g('or-en').value = o.endereco || ''; pintaCli(); }; const novo = () => { limpa(true, bu.value.trim()); g('or-nn').focus(); }; g('or-cn').onclick = novo;
    bu.onkeydown = (e) => { if (e.key === 'Enter') e.preventDefault(); };
    bu.oninput = () => { clearTimeout(tm); tm = setTimeout(async () => {
      const t = bu.value.trim(), eu = ++vez; if (t.length < 2) { r.innerHTML = ''; return; }
      try {
        const l = await q(sb.rpc('orcamento_clientes', { p_busca: t })); if (eu !== vez || !r.isConnected) return;
        r.innerHTML = l.map((x, i) => `<button type="button" data-i="${i}"><b>${esc(x.nome)}</b><small>Cód. ${esc(x.codigo)}${x.cidade ? ' · ' + esc(tituloCase(x.cidade)) : ''}${x.celular ? ' · ' + orCelF(x.celular) : ''}</small></button>`).join('') + `<button type="button" data-sem><b>Cliente novo: “${esc(t)}”</b><small>Sem cadastro no Órix. Você coloca o endereço.</small></button>`;
        r.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { const x = l[b.dataset.i]; usa({ cod: x.codigo, cliente: x.nome, cidade: x.cidade || '', celular: x.celular || '', endereco: x.endereco || '' }); }));
        r.querySelector('[data-sem]').onclick = novo;
      } catch (e) { erro(e); } }, 300); };
  };
  const bp = g('or-p'), rp = g('or-pr'); let tp; bp.onkeydown = (e) => { if (e.key === 'Enter') e.preventDefault(); };
  bp.oninput = () => { clearTimeout(tp); tp = setTimeout(async () => {
    const t = semAcento(bp.value).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean); if (t.join('').length < 2) { rp.innerHTML = ''; return; }
    try {
      const l = (await pcProdutos()).filter((x) => t.every((k) => x._k.includes(' ' + k))).slice(0, 8); if (!rp.isConnected) return;
      rp.innerHTML = l.map((x, i) => `<button type="button" data-i="${i}" class="or-pb"><span><b>${esc(x.nome)}</b><small>Cód. ${esc(x.codigo)} · ${S.unidades.map((u) => `${esc(curtoUnid(u.id))}: ${{ tem: 'tem', pouco: 'pouco', falta: 'em falta' }[x[u.id]] || 'não trabalha'}`).join(' · ')}</small></span><b>${Number(x.preco) > 0 ? brl(x.preco) : 'sem preço'}</b></button>`).join('') || '<small class="pc-nada">Não achei este produto.</small>';
      rp.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => {
        const x = l[b.dataset.i], ja = o.itens.find((i) => i.codigo === x.codigo), tem = Number(x.preco) > 0; mudou();
        if (ja) { ja.qtd = orTx(orNum(ja.qtd) + 1); toast('Já estava no orçamento. Somei mais 1.'); } else o.itens.push({ codigo: x.codigo, nome: x.nome, un: x.un, qtd: '1', preco: tem ? Number(x.preco) : '', fixo: tem, desc: '', dt: 'p' });
        bp.value = ''; rp.innerHTML = ''; pintaItens();
      }));
    } catch (e) { erro(e); } }, 250); };
  [['or-cel', 'celular'], ['or-en', 'endereco'], ['or-u', 'unidade'], ['or-d', 'desc'], ['or-dt', 'dt'], ['or-fr', 'frete'], ['or-pg', 'pagamento'], ['or-v', 'validade'], ['or-o', 'obs']].forEach(([i, k]) => (g(i).oninput = () => { const v = g(i).value; if (['desc', 'dt', 'frete'].includes(k)) mudou(); o[k] = v; if (g(i).value !== v) g(i).value = v; soma(); }));
  g('or-tf').onchange = fecha; g('or-ta').onclick = fecha; g('or-tf').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); fecha(); } };
  g('or-x').onclick = () => { if (!o.itens.length || confirm('Sair sem salvar o orçamento?')) { F.ed = null; render(); } };
  f.onsubmit = async (e) => {
    e.preventDefault(); if (bt.disabled) return;
    if (o.cliente.trim().length < 2) { toast(o.novo ? 'Escreva o nome do cliente.' : 'Escolha o cliente.'); (g('or-nn') || g('or-c')).focus(); return; }
    if (o.celular && !orCel(o.celular)) { toast('Confira o WhatsApp: precisa do DDD e do número.', 3500); g('or-cel').focus(); return; }
    if (!o.validade || o.validade < hojeISO()) { toast('Confira a data de validade.'); g('or-v').focus(); return; }
    const ruim = o.itens.find((i) => !orNum(i.qtd) || !orNum(i.preco)); if (ruim) { toast(`Confira a quantidade e o preço de ${ruim.nome}.`, 3500); return; }
    if (g('or-tf').value.trim() && !fecha()) { toast('Confira o valor total.'); g('or-tf').focus(); return; }
    bt.disabled = true;
    try {
      const r = await q(sb.rpc('orcamento_salvar', { p_id: o.id, p_dados: { cod: o.cod, cliente: o.cliente.trim(), endereco: String(o.endereco || '').trim() || null, celular: orCel(o.celular) || null, unidade: o.unidade, desc: orNum(o.desc), dt: o.dt, frete: orNum(o.frete), pagamento: o.pagamento, validade: o.validade, obs: o.obs.trim() || null, itens: o.itens.map((i) => ({ codigo: i.codigo, qtd: orNum(i.qtd), preco: orNum(i.preco), desc: orNum(i.desc), dt: i.dt })) } }));
      F.ed = null; F.ver = r; F.st = 'anda'; toast(S._orAp ? 'Orçamento salvo. Agora é só enviar.' : 'Enviado para aprovação. Você recebe um aviso quando sair a resposta.', 4000); await render(); scrollTo(0, 0);
    } catch (err) { erro(err); bt.disabled = false; }
  };
  pintaCli(); pintaItens();
}

const OR_UN = { SCO: ['saco', 'sacos'], UND: ['un', 'un'], PCS: ['peça', 'peças'], KGS: ['kg', 'kg'], GRS: ['g', 'g'], MET: ['m', 'm'], LIT: ['litro', 'litros'], CXA: ['caixa', 'caixas'], PCT: ['pacote', 'pacotes'], FRC: ['frasco', 'frascos'], GAL: ['galão', 'galões'], BLD: ['balde', 'baldes'], RLO: ['rolo', 'rolos'], PAR: ['par', 'pares'], DUZ: ['dúzia', 'dúzias'], JGO: ['jogo', 'jogos'], CJN: ['conjunto', 'conjuntos'], KIT: ['kit', 'kits'], LAT: ['lata', 'latas'] };
const orQt = (i) => { const n = Number(i.qtd), u = OR_UN[i.un]; return `${nq(n, n % 1 ? 2 : 0)}${u ? ' ' + u[n >= 2 ? 1 : 0] : ''}`; };
function orTexto(o) {
  const c = orConta(o), nome = nomeSaudacao(o.cliente);
  return [`Olá, *${nome}*! Tudo bem?`, `Segue o seu orçamento da *Rede do Campo - Trato Bom* (nº ${o.id}):`, '', ...o.itens.map((i, k) => `▪️ *${i.nome}*\n${orQt(i)} x ${brl(i.preco)}${c.it[k].d ? ` (desconto ${brl(c.it[k].d)})` : ''} = *${brl(c.it[k].t)}*`), '',
    c.desc ? `Produtos: ${brl(c.bruto)}\nDesconto: ${brl(c.desc)}` : null, c.frete ? `Frete: ${brl(c.frete)}` : null, `*TOTAL: ${brl(c.total)}*`, pesoTx(o.itens) ? `Peso total: ${pesoTx(o.itens)}` : null, '', `Pagamento: ${o.pagamento}`, `Válido até ${orDia(o.validade)}`, o.endereco ? `Endereço: ${o.endereco}` : null, o.obs ? `Obs.: ${o.obs}` : null, '', 'Posso separar para você?', `${o.autor_nome} · Loja ${curtoUnid(o.unidade)}`].filter((x) => x !== null).join('\n');
}
/* imagem do orçamento, desenhada aqui mesmo (nada sai do aparelho até a pessoa enviar) */
async function orImagem(o) {
  const c = orConta(o), L = 1080, M = 64, cv = document.createElement('canvas'), x = cv.getContext('2d'), BC = '"Barlow Condensed"';
  try { await Promise.all([`700 40px ${BC}`, '400 28px Barlow', '600 28px Barlow'].map((f) => document.fonts.load(f))); } catch (e) {}
  const logo = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'logo.png'; });
  const quebra = (t, f, w) => { x.font = f; const out = []; String(t).split('\n').forEach((p) => { let l = ''; p.split(' ').forEach((s) => { if (l && x.measureText(l + ' ' + s).width > w) { out.push(l); l = s; } else l = l ? l + ' ' + s : s; }); out.push(l); }); return out; };
  const FN = '600 30px Barlow', FT = '400 26px Barlow', FC = `700 44px ${BC}`, nomes = o.itens.map((i) => quebra(i.nome, FN, L - 2 * M - 230)), ob = o.obs ? quebra('Obs.: ' + o.obs, FT, L - 2 * M) : [], cl = quebra(o.cliente, FC, L - 2 * M), en = o.endereco ? quebra(o.endereco, FT, L - 2 * M) : [];
  const T = (t, px, py, f, cor, al) => { x.font = f; x.fillStyle = cor; x.textAlign = al || 'left'; x.fillText(t, px, py); }, risco = (py) => { x.fillStyle = '#E7E2D6'; x.fillRect(M, py, L - 2 * M, 2); };
  // desenha duas vezes: a primeira só mede a altura
  const desenha = () => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, L, cv.height); if (logo) x.drawImage(logo, M, 40, 380, (380 * logo.height) / logo.width);
    T('ORÇAMENTO', L - M, 96, `700 58px ${BC}`, '#0B3D22', 'right'); T(`Nº ${o.id} · ${new Date(o.criado_em).toLocaleDateString('pt-BR')}`, L - M, 138, FT, '#6B6358', 'right'); T(`Válido até ${orDia(o.validade)}`, L - M, 176, '600 26px Barlow', '#0E6B34', 'right');
    x.fillStyle = '#0E6B34'; x.fillRect(0, 240, L, 8); let y = 300; T('Cliente', M, y, FT, '#6B6358'); y += 48; cl.forEach((l) => { T(l, M, y, FC, '#3B2A12'); y += 50; }); if (en.length) { y -= 10; en.forEach((l) => { T(l, M, y, FT, '#6B6358'); y += 34; }); y += 2; } y -= 14; risco(y); y += 48;
    o.itens.forEach((i, k) => { const r = c.it[k]; T(brl(r.t), L - M, y, '600 32px Barlow', '#0B3D22', 'right'); nomes[k].forEach((l) => { T(l, M, y, FN, '#3B2A12'); y += 36; }); T(`${orQt(i)} x ${brl(i.preco)}${r.d ? `  (desconto de ${brl(r.d)})` : ''}`, M, y, FT, '#6B6358'); y += 22; risco(y); y += 46; });
    y += 8; const lt = (a, b, cor) => { T(a, M, y, '400 28px Barlow', cor); T(b, L - M, y, '600 28px Barlow', cor, 'right'); y += 42; };
    if (c.desc || c.frete) lt('Produtos', brl(c.bruto), '#3B2A12'); if (c.desc) lt('Desconto', '− ' + brl(c.desc), '#0E6B34'); if (c.frete) lt('Frete', brl(c.frete), '#3B2A12');
    x.fillStyle = '#0B3D22'; x.beginPath(); if (x.roundRect) x.roundRect(M, y - 14, L - 2 * M, 96, 18); else x.rect(M, y - 14, L - 2 * M, 96); x.fill(); T('TOTAL', M + 30, y + 48, `700 42px ${BC}`, '#fff'); T(brl(c.total), L - M - 30, y + 52, `700 54px ${BC}`, '#F1D016', 'right'); y += 136;
    if (pesoTx(o.itens)) { T(`Peso total: ${pesoTx(o.itens)}`, M, y, '600 28px Barlow', '#0E6B34'); y += 42; }
    T(`Pagamento: ${o.pagamento}`, M, y, '600 28px Barlow', '#3B2A12'); y += 42; ob.forEach((l) => { T(l, M, y, FT, '#3B2A12'); y += 36; }); y += 10; T(`${o.autor_nome} · Loja ${curtoUnid(o.unidade)}`, M, y, FT, '#6B6358'); return y + 50;
  };
  cv.width = L; cv.height = 10; cv.height = desenha(); desenha();
  return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('Não consegui montar a imagem.'))), 'image/png'));
}
/* só para quem aprova: desconto, custo, margem e comissão de cada produto */
function orQuadro(o) {
  const a = orAnalise(o), pc = (v) => nq(v, v > 0 && v < 1 ? 2 : 1) + '%', cel = (l, v, c = '') => `<div class="${c}"><small>${l}</small><b>${v}</b></div>`;
  return `<div class="card pad or-ap"><h2>Análise para aprovação</h2>${o.itens.map((i, k) => { const r = a.it[k], abaixo = r.cu != null && r.un < r.cu; return `<div class="or-ai"><b>${esc(i.nome)}</b><small>${esc(orQt(i))}${abaixo ? ' · <span class="chip al">Abaixo do custo</span>' : ''}${i.preco_hoje != null && Number(i.preco_hoje) !== Number(i.preco) ? ` · <span class="chip sol">Preço mudou: hoje ${brl(i.preco_hoje)}</span>` : ''}</small>
<div class="or-gr">${cel('Preço normal', brl(i.preco))}${cel('Preço orçado', brl(r.un))}${cel('Desconto', r.pc > 0.004 ? pc(r.pc) : 'sem', r.pc > 0.004 ? 'or-am' : '')}${cel('Custo', r.cu != null ? brl(r.cu) : 'sem custo')}${cel('Margem', r.mg != null ? pc(r.mg) : '—', r.mg != null && r.mg < 10 ? 'or-rm2' : '')}${cel(`Comissão${Number(i.com_pct) ? ` (${nq(i.com_pct, 2)}%)` : ''}`, brl(r.com))}</div></div>`; }).join('')}
<div class="or-gr or-gt">${cel('Desconto total', pc(orConta(o).pc))}${cel('Custo total', brl(a.custo))}${cel('Lucro bruto', brl(a.lucro), a.lucro < 0 ? 'or-rm2' : '')}${cel('Margem', a.mg != null ? pc(a.mg) : '—', a.mg != null && a.mg < 10 ? 'or-rm2' : '')}${cel('Comissão de ' + esc(o.autor_nome.split(' ')[0]), o.sem_comissao ? 'não recebe' : brl(a.com))}${cel('Sobra depois da comissão', brl(a.lucro - (o.sem_comissao ? 0 : a.com)))}</div>
<small>${a.sem ? `${a.sem} ${a.sem > 1 ? 'produtos sem custo cadastrado ficaram' : 'produto sem custo cadastrado ficou'} fora do lucro e da margem. ` : ''}Comissão estimada pela Tabela de comissão de hoje, com o desconto dado. O valor final é o do liquidado.</small>
${o.status === 'pendente' ? `<div class="or-bts"><button class="btn" id="or-ok">${ic('check', 20)} Aprovar</button><button class="btn sec" id="or-no">Devolver para ajustar</button></div>` : ''}</div>`;
}
function orVer(o, P) {
  const F = S._or, c = orConta(o), cel = orCel(o.celular), [sl, sc] = OR_ST[o.status], pronto = o.status === 'aprovado' && !orVenceu(o), zap = `https://wa.me/${cel ? '55' + cel : ''}?text=${encodeURIComponent(orTexto(o))}`;
  shell('orcamentos', `${topo(`Orçamento ${o.id}`, `${esc(o.cliente)}${cel ? ' · ' + orCelF(cel) : ''}`, '', false)}<button type="button" class="btn sec sg-b" id="or-vt" style="margin-bottom:12px">‹ Voltar para a lista</button>
${o.decide && o.itens.some((i) => 'custo' in i) && ['pendente', 'devolvido', 'aprovado'].includes(o.status) ? orQuadro(o) : ''}${o.status === 'devolvido' ? `<div class="aviso laranja" style="margin-bottom:14px">${ic('info')}<div><b>Devolvido para ajustar${o.recado ? ':' : '.'}</b> ${esc(o.recado || '')}</div></div>` : o.status === 'pendente' && !o.decide ? `<div class="aviso amarelo" style="margin-bottom:14px">${ic('clock')}<div><b>Esperando aprovação.</b> Assim que for aprovado, o botão do WhatsApp aparece aqui.</div></div>` : ''}${orVenceu(o) ? `<div class="aviso laranja" style="margin-bottom:14px">${ic('info')}<div>Este orçamento venceu em ${orDia(o.validade)}. ${o.meu ? 'Toque em Alterar para renovar com o preço de hoje.' : ''}</div></div>` : ''}${pronto ? `<div class="card pad or-env"><button type="button" class="btn or-zap" id="or-img" disabled>${ic('chat', 20)} <span>Preparando a imagem…</span></button><small id="or-dica"></small><a class="btn sec" href="${esc(zap)}" target="_blank" rel="noopener">${ic('chat', 20)} Enviar em texto no WhatsApp</a><small>${cel ? 'Abre direto a conversa do cliente, com a mensagem pronta.' : 'Sem número neste orçamento: você escolhe o contato.'}</small></div>` : ''}
<div class="card pad"><div class="pc-chips" style="margin-bottom:8px"><span class="chip ${sc}">${sl}</span></div>${o.itens.map((i, k) => `<div class="or-v"><span><b>${esc(i.nome)}</b><small>${esc(orQt(i))} x ${brl(i.preco)}${c.it[k].d ? ` · desconto ${brl(c.it[k].d)}` : ''}</small></span><b>${brl(c.it[k].t)}</b></div>`).join('')}
<div class="or-tot" style="margin-top:12px">${orResumo(c)}</div>
<p class="or-pe">Pagamento: <b>${esc(o.pagamento)}</b> · Vale até <b>${orDia(o.validade)}</b> · ${esc(o.autor_nome)}, ${esc(curtoUnid(o.unidade))}${o.endereco ? `<br>Endereço: ${esc(o.endereco)}` : ''}${o.obs ? `<br>Obs.: ${esc(o.obs)}` : ''}</p>
${S.me._sim ? '' : `<div class="acoes">${o.status === 'aprovado' ? '<button class="btn sg-b" data-or-s="vendido">Virou venda</button>' : ''}${orAnda(o) && (o.meu || o.decide) ? '<button class="btn sec sg-b" data-or-s="perdido">Não fechou</button>' : ''}${orAnda(o) && o.meu ? '<button class="btn sec sg-b" id="or-ed">Alterar</button>' : ''}<button class="btn sec sg-b" id="or-cp">Fazer outro igual</button>${P.direto && o.status !== 'vendido' ? `<button class="btn sec sg-b" id="or-ex" style="color:#9A2B12">Excluir</button>` : ''}</div>`}</div>`);
  const g = (i) => document.getElementById(i); g('or-vt').onclick = () => { F.ver = null; render(); };
  // alterar ou copiar: sempre com o preço de hoje
  const abre = async (copia) => { try {
    const P = await pcProdutos(), e = { ...o, id: copia ? null : o.id, desc: orTx(o.desc), frete: orTx(o.frete), obs: o.obs || '', celular: o.celular || '', endereco: o.endereco || '', novo: !o.cod, cidade: '', validade: copia || orVenceu(o) ? addDiaISO(hojeISO(), 7) : o.validade }; let mudou = 0;
    e.itens = o.itens.map((i) => { const p = P.find((y) => y.codigo === i.codigo), fixo = !!p && Number(p.preco) > 0; if (fixo && Number(p.preco) !== Number(i.preco)) mudou++; return { ...i, qtd: orTx(i.qtd), desc: orTx(i.desc), fixo, preco: fixo ? Number(p.preco) : orTx(i.preco) }; });
    F.ed = e; F.ver = null; await render(); scrollTo(0, 0); if (mudou) toast(`O preço de ${mudou} ${mudou > 1 ? 'produtos mudou' : 'produto mudou'}. Já coloquei o preço de hoje.`, 4500); } catch (e) { erro(e); } };
  if (g('or-ex')) g('or-ex').onclick = async () => {
    if (!confirm(`Excluir o orçamento ${o.id}, de ${o.cliente}? Ele some da lista de todo mundo.`)) return; const b = g('or-ex'); b.disabled = true;
    try { await q(sb.rpc('orcamento_excluir', { p_id: o.id })); toast(`Orçamento ${o.id} excluído.`, 3500); F.ver = null; await render(); scrollTo(0, 0); } catch (e) { erro(e); b.disabled = false; } };
  if (g('or-ed')) g('or-ed').onclick = () => abre(false); if (g('or-cp')) g('or-cp').onclick = () => abre(true);
  $app.querySelectorAll('[data-or-s]').forEach((b) => (b.onclick = async () => { b.disabled = true; try { await q(sb.rpc('orcamento_situacao', { p_id: o.id, p_status: b.dataset.orS })); toast('Situação atualizada: ' + OR_ST[b.dataset.orS][0] + '.'); F.ver = null; render(); } catch (e) { erro(e); b.disabled = false; } }));
  const decide = async (b, ok, recado) => { b.disabled = true; try { await q(sb.rpc('orcamento_decidir', { p_id: o.id, p_aprovar: ok, p_recado: recado })); toast(ok ? 'Aprovado. O vendedor foi avisado.' : 'Devolvido com o seu recado.', 3500); F.ver = null; render(); } catch (e) { erro(e); b.disabled = false; } };
  if (g('or-ok')) { g('or-ok').onclick = () => decide(g('or-ok'), true, null); g('or-no').onclick = () => { const r = window.prompt('O que precisa ajustar? (o vendedor vê este recado)', ''); if (r != null) decide(g('or-no'), false, r.trim() || null); }; }
  // celular: compartilha a imagem e a pessoa escolhe o contato. Computador: copia a imagem e abre a conversa, é só colar.
  const im = g('or-img'); if (im) orImagem(o).then((blob) => {
    if (!im.isConnected) return; const arq = new File([blob], `orcamento-${o.id}.png`, { type: 'image/png' }), tx = im.querySelector('span'), dica = g('or-dica'), fone = matchMedia('(pointer: coarse)').matches;
    const envia = fone && !!(navigator.canShare && navigator.canShare({ files: [arq] })), copia = !fone && !!(navigator.clipboard && window.ClipboardItem);
    im.disabled = false; tx.textContent = envia || copia ? 'Enviar imagem no WhatsApp' : 'Baixar a imagem'; dica.textContent = envia ? 'Toque, escolha o WhatsApp e depois o cliente.' : copia ? 'A imagem é copiada e a conversa abre. Lá, é só colar (Ctrl + V) e enviar.' : 'Baixe e anexe na conversa do cliente.';
    const baixa = () => { const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = arq.name; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5000); };
    im.onclick = async () => {
      if (envia) { try { await navigator.share({ files: [arq] }); } catch (e) { if (e.name !== 'AbortError') { baixa(); toast('Não consegui abrir o WhatsApp. Baixei a imagem para você anexar.', 4500); } } return; }
      if (copia) { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); toast('Imagem copiada. Cole na conversa com Ctrl + V.', 5000); window.open(cel ? 'https://wa.me/55' + cel : 'https://web.whatsapp.com/', '_blank', 'noopener'); return; } catch (e) {} }
      baixa(); };
  }).catch(() => { im.hidden = true; });
}

/* ---------------- Sugestões e melhorias ----------------
   Qualquer pessoa manda e acompanha as suas. Só o administrador vê todas, muda a situação e responde. */
const NOME_SUG = 'Pergunte ao Espantalho';
const SG_TIPO = { melhoria: ['Melhoria no sistema', '🛠️'], problema: ['Algo não está funcionando', '⚠️'], duvida: ['Dúvida sobre o sistema', '❓'], ideia: ['Ideia para a loja', '💡'] };
const SG_ST = { nova: ['Nova', 'sol'], analise: ['Em análise', 'cinza'], aprovada: ['Aprovada', 'ok'], recusada: ['Não aprovada', 'al'], feita: ['Feita ✓', 'ok'] };
async function vSugestoes() {
  const adm = S.me.is_admin && !S.me.soLeitura, verTudo = adm; const F = S._sg || (S._sg = { st: 'abertas' });
  const [lista, ps] = await Promise.all([q(sb.from('sugestoes').select('*').order('criado_em', { ascending: false })), verTudo ? D.pessoas() : Promise.resolve([])]);
  const NOME = {}; ps.forEach((p) => (NOME[p.id] = p.nome)); NOME[S.me.id] = S.me.nome;
  const minhas = lista.filter((x) => x.autor === S.me.id);
  const dt = (em) => new Date(em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const item = (x, gerir) => { const [tl, te] = SG_TIPO[x.tipo] || SG_TIPO.melhoria, [sl, sc] = SG_ST[x.status] || SG_ST.nova;
    return `<div class="sg-it" data-sg="${x.id}"><div class="sg-cab"><span class="sg-ico">${te}</span><div style="flex:1;min-width:0"><b>${esc(x.titulo)}</b><small>${gerir ? `<b>${esc(NOME[x.autor] || '—')}</b> · ` : ''}${esc(tl)} · ${dt(x.criado_em)}</small></div><span class="chip ${sc}">${sl}</span></div>
<div class="sg-txt">${esc(x.texto).replace(/\n/g, '<br>')}</div>
${x.resposta ? `<div class="sg-resp"><b>Resposta${x.respondido_em ? ' · ' + dt(x.respondido_em) : ''}:</b> ${esc(x.resposta).replace(/\n/g, '<br>')}</div>` : ''}
${gerir && adm ? `<div class="sg-acoes">${[['analise', 'Em análise'], ['aprovada', 'Aprovar'], ['recusada', 'Não aprovar'], ['feita', 'Marcar como feita']].filter(([k]) => k !== x.status).map(([k, l]) => `<button class="btn sec sg-b" data-sg-st="${k}">${l}</button>`).join('')}<button class="btn sec sg-b" data-sg-resp>${x.resposta ? 'Editar resposta' : 'Responder'}</button><button class="btn sec sg-b" data-sg-del title="Apagar">Apagar</button></div>` : ''}
${!gerir && x.status === 'nova' ? `<div class="sg-acoes"><button class="btn sec sg-b" data-sg-del>Apagar</button></div>` : ''}</div>`; };
  const form = `<form class="card pad" id="f-sg" style="display:flex;flex-direction:column;gap:12px;margin-bottom:16px"><h2 style="font-size:23px">Mandar uma sugestão</h2>
<div class="sg-tipos">${Object.entries(SG_TIPO).map(([k, [l, e]], i) => `<label><input type="radio" name="tipo" value="${k}" ${i ? '' : 'checked'}><span>${e} ${esc(l)}</span></label>`).join('')}</div>
<label class="campo">Assunto<input class="inp" name="titulo" maxlength="120" required minlength="3" placeholder="ex.: Mostrar o estoque na consulta de preços pelo celular"></label>
<label class="campo">Conte com detalhes<textarea class="inp" name="texto" rows="5" maxlength="5000" required minlength="3" placeholder="O que poderia ser melhor? Como você imagina que ficaria?"></textarea></label>
<div class="acoes" style="justify-content:flex-end"><button class="btn" type="submit">${ic('bulb', 18)} Enviar sugestão</button></div></form>`;
  let corpo;
  if (verTudo) {
    const FIL = [['abertas', 'Para decidir'], ['aprovada', 'Aprovadas'], ['feita', 'Feitas'], ['recusada', 'Não aprovadas'], ['todas', 'Todas']];
    const filtra = (x) => F.st === 'todas' || (F.st === 'abertas' ? ['nova', 'analise'].includes(x.status) : x.status === F.st);
    const cont = (k) => lista.filter((x) => k === 'todas' || (k === 'abertas' ? ['nova', 'analise'].includes(x.status) : x.status === k)).length;
    const vis = lista.filter(filtra);
    corpo = (adm ? `<details class="card pad sg-novo" style="margin-bottom:16px"><summary style="cursor:pointer;font-weight:700;color:var(--g900)">${ic('bulb', 16)} Mandar uma sugestão minha</summary><div style="margin-top:12px">${form.replace('class="card pad" id="f-sg"', 'id="f-sg"').replace('<h2 style="font-size:23px">Mandar uma sugestão</h2>', '')}</div></details>` : '')
      + `<div class="card pad" style="margin-bottom:16px;display:flex;flex-wrap:wrap;gap:8px;align-items:center">${FIL.map(([k, l]) => `<button class="chip-btn ${F.st === k ? 'on' : ''}" data-sg-f="${k}">${l} (${cont(k)})</button>`).join('')}
${lista.some((x) => x.status === 'aprovada') ? `<button class="btn sec" id="sg-copiar" style="margin-left:auto;min-height:38px">Copiar as aprovadas</button>` : ''}</div>
<div class="card pad">${vis.map((x) => item(x, true)).join('') || '<div class="vazio" style="padding:24px 0;text-align:center;color:var(--suave)">Nada por aqui.</div>'}</div>`;
  } else {
    corpo = form + `<div class="card pad"><h2 style="font-size:23px;margin-bottom:6px">Minhas sugestões</h2>${minhas.map((x) => item(x, false)).join('') || '<div class="vazio" style="padding:20px 0;color:var(--suave)">Você ainda não mandou nenhuma. O Espantalho está esperando a primeira semente! 🌱</div>'}</div>`;
  }
  const novas = lista.filter((x) => x.status === 'nova').length;
  const fala = verTudo ? `Oi! Aqui ficam as ideias da equipe. ${novas ? `Tem <b>${novas} nova${novas > 1 ? 's' : ''}</b> esperando você.` : 'Nenhuma nova por enquanto.'} Eu fico de olho na plantação, e o que for aprovado a gente planta no sistema. 🌱`
    : `Oi! Eu sou o <b>Espantalho</b> e tomo conta da plantação da Rede do Campo. Tem uma ideia para o sistema ou a loja, ou viu algo que não funciona? Me conta aqui! Ideia boa a gente planta e vê crescer. 🌾`;
  shell('sugestoes', `${topo(NOME_SUG, 'Sugestões e melhorias', '', false)}<div class="jd-cab"><img src="espantalho.png" alt="Espantalho, o mascote da Rede do Campo" class="jd-img" width="286" height="400"><div class="jd-fala">${fala}</div></div>${corpo}`);
  const fs = document.getElementById('f-sg');
  if (fs) fs.onsubmit = async (e) => { e.preventDefault(); const f = new FormData(fs); const bt = fs.querySelector('[type=submit]'); bt.disabled = true;
    try { await q(sb.from('sugestoes').insert({ tipo: f.get('tipo'), titulo: String(f.get('titulo')).trim(), texto: String(f.get('texto')).trim() })); toast('Sugestão enviada. Obrigado!', 3500); render(); } catch (err) { erro(err); bt.disabled = false; } };
  $app.querySelectorAll('[data-sg-f]').forEach((b) => (b.onclick = () => { F.st = b.dataset.sgF; render(); }));
  const idDe = (b) => Number(b.closest('[data-sg]').dataset.sg);
  $app.querySelectorAll('[data-sg-st]').forEach((b) => (b.onclick = async () => {
    try { await q(sb.from('sugestoes').update({ status: b.dataset.sgSt }).eq('id', idDe(b))); toast('Situação atualizada: ' + SG_ST[b.dataset.sgSt][0] + '.'); render(); } catch (e) { erro(e); } }));
  $app.querySelectorAll('[data-sg-resp]').forEach((b) => (b.onclick = async () => { const x = lista.find((y) => y.id === idDe(b));
    const r = window.prompt(`Resposta para ${NOME[x.autor] || 'a pessoa'} (ela vê na tela de sugestões):`, x.resposta || ''); if (r == null) return;
    try { await q(sb.from('sugestoes').update({ resposta: r.trim() || null, respondido_em: r.trim() ? new Date().toISOString() : null }).eq('id', x.id)); toast('Resposta salva.'); render(); } catch (e) { erro(e); } }));
  $app.querySelectorAll('[data-sg-del]').forEach((b) => (b.onclick = async () => { if (!confirm('Apagar esta sugestão? Não dá para desfazer.')) return;
    try { await q(sb.from('sugestoes').delete().eq('id', idDe(b))); toast('Sugestão apagada.'); render(); } catch (e) { erro(e); } }));
  const cp = document.getElementById('sg-copiar');
  if (cp) cp.onclick = async () => { const ap = lista.filter((x) => x.status === 'aprovada');
    const txt = 'Sugestões aprovadas para fazer no sistema:\n\n' + ap.map((x, i) => `${i + 1}. ${x.titulo} (${NOME[x.autor] || ''}, ${(SG_TIPO[x.tipo] || SG_TIPO.melhoria)[0]})\n${x.texto}${x.resposta ? `\nMinha resposta: ${x.resposta}` : ''}`).join('\n\n');
    try { await navigator.clipboard.writeText(txt); toast(`${ap.length} sugestão(ões) copiada(s). É só colar na conversa com o Claude.`, 4500); } catch (e) { window.prompt('Copie o texto:', txt); } };
}

/* ---------------- Tarefas do dia ----------------
   Quem passa tarefas está em tarefa_gestores (Matheus: as duas lojas; Camila: Itanhandu; Ismael: Pouso Alto).
   A tarefa só aparece para a pessoa depois de aprovada pelo Matheus ou pelo Ismael (o que eles criam já sai aprovado).
   Tudo é conferido no banco (funções criar_tarefa, aprovar_tarefa, marcar_tarefa, ajustar_tarefa). */
const TF_PRONTAS = [['Abertura', ['Conferir a temperatura da geladeira de vacinas', 'Limpar a frente da loja', 'Conferir o troco do caixa']],
  ['Loja', ['Repor ração e sal mineral', 'Conferir preços nas gôndolas', 'Separar produtos perto do vencimento']],
  ['Vendas', ['Ligar para 5 clientes sumidos', 'Retornar orçamentos abertos', 'Oferecer o produto da campanha']],
  ['Entregas', ['Separar os pedidos', 'Confirmar endereço e horário com o cliente']],
  ['Fechamento', ['Anotar o que faltou', 'Organizar o depósito', 'Conferir a geladeira de novo']]];
const DIA_SEM = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const TF_ST = { aberta: ['A fazer', 'cinza'], feita: ['Feita ✓', 'ok'], nao_consegui: ['Não consegui', 'al'], cancelada: ['Cancelada', 'cinza'] };
const tfProxima = (dias, de = hojeISO()) => { for (let i = 0; i < 7; i++) { const d = addDiaISO(de, i); if (dias.includes(new Date(d + 'T12:00:00').getDay())) return d; } return null; };
const tfMsg = (e) => { const m = String((e && e.message) || e); if (/SEM_PERMISSAO/.test(m)) return 'Você não tem permissão para isso.'; if (/MOTIVO/.test(m)) return 'Conte o motivo.'; return m; };
async function vTarefas() {
  const hoje = hojeISO(); const F = S._tf || (S._tf = { aba: '', data: hoje });
  const sim = !!S.me._sim;
  // semana (segunda a domingo) que contém o dia escolhido
  const seg = (d) => addDiaISO(d, -((new Date(d + 'T12:00:00').getDay() + 6) % 7));
  const sIni = seg(F.data), sFim = addDiaISO(sIni, 6), SEM = [0, 1, 2, 3, 4, 5, 6].map((i) => addDiaISO(sIni, i));
  if (!sim) { const gerar = F.aba === 'semana' ? SEM.filter((d) => d >= hoje) : F.data >= hoje ? [F.data] : [];
    await Promise.all(gerar.map((d) => Promise.resolve(sb.rpc('gerar_tarefas', { p_data: d })).then(() => {}, () => {}))); }
  const [gs, ps, doDia, mods, atras, pend, hist] = await Promise.all([
    q(sb.from('tarefa_gestores').select('*')), q(sb.rpc('tarefa_pessoas')),
    q(sb.from('tarefas').select('*').eq('data', F.data).eq('excluida', false).order('hora_limite', { ascending: true, nullsFirst: false }).order('id')),
    q(sb.from('tarefa_modelos').select('*').eq('excluida', false).order('id')),
    q(sb.from('tarefas').select('*').lt('data', hoje).gte('data', addDiaISO(hoje, -14)).eq('excluida', false).eq('status', 'aberta').neq('aprovacao', 'recusada').order('data')),
    q(sb.from('tarefas').select('*').eq('aprovacao', 'pendente').eq('excluida', false).gte('data', hoje).order('data')),
    S._tfH ? q(sb.from('tarefa_historico').select('*').eq(S._tfH > 0 ? 'tarefa' : 'modelo', Math.abs(S._tfH)).order('id')) : Promise.resolve([])]);
  const [folgas, daSemana] = await Promise.all([q(sb.from('tarefa_folgas').select('*').gte('data', sIni < hoje ? sIni : hoje).lte('data', addDiaISO(sFim > hoje ? sFim : hoje, 14))).catch(() => []),
    q(sb.from('tarefas').select('*').gte('data', sIni < hoje ? sIni : hoje).lte('data', addDiaISO(sFim > hoje ? sFim : hoje, 14)).eq('excluida', false).neq('aprovacao', 'recusada').order('hora_limite', { ascending: true, nullsFirst: false }).order('id')).catch(() => [])]);
  const folgaDe = (pid, d) => folgas.find((f) => f.pessoa === pid && f.data === d);
  const G = gs.find((g) => g.pessoa === S.me.id);
  const verTudo = S.me.is_admin && !S.me.soLeitura; // administração vê tudo
  const NOME = {}, UN = {}; ps.forEach((p) => { NOME[p.id] = p.nome; UN[p.id] = p.unidade; });
  const alcanca = (pid, ap) => !!G && (!ap || G.aprova) && (G.escopo === 'todas' || G.escopo === UN[pid]);
  const gestor = !!G || verTudo, pode = !!G && !sim;
  const time = ps.filter((p) => (G ? alcanca(p.id) : verTudo) && (p.alcanca || verTudo || sim));
  const doTime = (t) => (G ? alcanca(t.responsavel) : verTudo);
  const abas = gestor ? [['equipe', 'Dia'], ['semana', 'Semana'], ['minhas', 'Minhas'], ['aprovar', G && G.aprova ? 'Para aprovar' : 'Aprovações'], ['fixas', 'Tarefas fixas']] : [['minhas', 'Minhas']];
  if (!abas.some(([k]) => k === F.aba)) F.aba = abas[0][0];
  const agora = new Date(); const hhmm = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
  const hora = (t) => (t.hora_limite ? String(t.hora_limite).slice(0, 5) : '');
  const atrasada = (t) => t.status === 'aberta' && t.aprovacao === 'aprovada' && (t.data < hoje || (t.data === hoje && hora(t) && hora(t) < hhmm));
  const dDM = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const dLabel = (d) => (d === hoje ? 'Hoje' : d === addDiaISO(hoje, 1) ? 'Amanhã' : d === addDiaISO(hoje, -1) ? 'Ontem' : DIA_SEM[new Date(d + 'T12:00:00').getDay()]) + ', ' + dDM(d);
  const info = (t, quem) => [quem ? `<b>${esc(NOME[t.responsavel] || '—')}</b>` : '', hora(t) ? `até ${hora(t)}` : '', t.urgente ? '<span class="chip al">Urgente</span>' : '',
    atrasada(t) ? '<span class="chip sol">Atrasada</span>' : '', t.modelo ? 'fixa' : '', t.adiada ? `passada ${t.adiada}x` : '',
    !quem && t.criado_por && t.criado_por !== S.me.id ? `por ${esc((NOME[t.criado_por] || '').split(' ')[0])}` : ''].filter(Boolean).join(' · ');
  const extra = (t) => `${t.descricao ? `<div class="tf-desc">${esc(t.descricao).replace(/\n/g, '<br>')}</div>` : ''}${t.motivo ? `<div class="tf-mot"><b>Motivo:</b> ${esc(t.motivo)}</div>` : ''}`;

  const doDiaX = (d) => daSemana.filter((x) => x.data === d && x.status !== 'cancelada' && (F.aba === 'minhas' ? x.responsavel === S.me.id && x.aprovacao === 'aprovada' : doTime(x)));
  const folgasX = (d) => folgas.filter((f) => f.data === d && (F.aba === 'minhas' ? f.pessoa === S.me.id : time.some((p) => p.id === f.pessoa)));
  const nav = `<div class="tf-strip"><button class="btn sec tf-sa" data-tf-sem="-7" title="Semana anterior">‹</button><div class="tf-dias">${SEM.map((d) => { const n = doDiaX(d), fg = folgasX(d).length, ab = n.filter((x) => x.status === 'aberta').length;
    return `<button class="tf-dd${d === F.data ? ' on' : ''}${d === hoje ? ' hj' : ''}${d < hoje ? ' pas' : ''}" data-tf-ir-dia="${d}"><small>${d === hoje ? 'Hoje' : DIA_SEM[new Date(d + 'T12:00:00').getDay()]}</small><b>${d.slice(8, 10)}</b><span class="tf-ddn" data-n="${n.length || '—'}">${n.length ? `${n.length} tarefa${n.length > 1 ? 's' : ''}` : '—'}</span>${fg ? `<span class="tf-ddf">🌴 ${fg}</span>` : ''}${ab && d < hoje ? '<i class="tf-dda" title="Ficou tarefa por fazer"></i>' : ''}</button>`; }).join('')}</div><button class="btn sec tf-sa" data-tf-sem="7" title="Próxima semana">›</button></div>
<div class="tf-dtit"><h2>${dLabel(F.data)}</h2>${F.data !== hoje ? '<button class="chip-btn" data-tf-d="0">Voltar para hoje</button>' : ''}</div>`;
  // dia sem nada: mostra os próximos dias que têm tarefa, para não parecer que não existe nenhuma
  const proxDias = (mine) => { const ds = [...new Set(daSemana.filter((x) => x.data > F.data && x.status !== 'cancelada' && (mine ? x.responsavel === S.me.id && x.aprovacao === 'aprovada' : doTime(x))).map((x) => x.data))].sort().slice(0, 5);
    if (!ds.length) return '';
    return `<div class="tf-prox"><b>Próximos dias com tarefa</b>${ds.map((d) => { const ts = daSemana.filter((x) => x.data === d && x.status !== 'cancelada' && (mine ? x.responsavel === S.me.id && x.aprovacao === 'aprovada' : doTime(x)));
      const quem = [...new Set(ts.map((x) => (NOME[x.responsavel] || '').split(' ')[0]))];
      return `<button class="tf-pd" data-tf-ir-dia="${d}"><span class="tf-pdd">${dLabel(d)}</span><span class="tf-pdt">${mine ? ts.slice(0, 2).map((x) => esc(x.titulo)).join(' · ') + (ts.length > 2 ? ` · +${ts.length - 2}` : '') : `${ts.length} tarefa${ts.length > 1 ? 's' : ''} · ${quem.slice(0, 4).map(esc).join(', ')}${quem.length > 4 ? ` e mais ${quem.length - 4}` : ''}`}</span><span class="tf-pdi">Ver →</span></button>`; }).join('')}</div>`; };
  // ---- minhas
  const minhas = doDia.filter((t) => t.responsavel === S.me.id && t.aprovacao === 'aprovada' && t.status !== 'cancelada');
  const nFeitas = minhas.filter((t) => t.status === 'feita').length;
  const marca = F.data <= hoje && !sim;
  const itMinha = (t) => `<div class="tf-it ${t.status} ${t.urgente ? 'urg' : ''}" data-tf="${t.id}">
<button class="tf-ck ${t.status === 'feita' ? 'on' : ''}" data-tf-ok ${marca ? '' : 'disabled'} title="${t.status === 'feita' ? 'Desmarcar' : 'Marcar como feita'}">${ic('check', 20)}</button>
<div class="tf-txt"><b>${esc(t.titulo)}</b><small>${info(t, false) || '&nbsp;'}</small>${extra(t)}</div>
${marca && t.status === 'aberta' ? `<button class="btn sec tf-b" data-tf-nc>Não consegui</button>` : ''}${marca && t.status === 'nao_consegui' ? `<button class="btn sec tf-b" data-tf-volta>Desfazer</button>` : ''}</div>`;
  const minhasAtr = F.data === hoje ? atras.filter((t) => t.responsavel === S.me.id && t.aprovacao === 'aprovada') : [];
  const minhaFolga = folgaDe(S.me.id, F.data);
  const vMinhas = `${minhaFolga ? `<div class="aviso verde tf-folga-av">🌴 <div><b>${F.data === hoje ? 'Hoje é sua folga!' : 'Folga neste dia.'}</b>${minhaFolga.obs ? ' ' + esc(minhaFolga.obs) : ' Bom descanso.'}</div></div>` : ''}${minhasAtr.length ? `<div class="card pad tf-pend" style="margin-bottom:14px"><div class="tf-pcab"><b>⚠️ Ficaram pendentes</b><small>de dias anteriores, ainda para fazer</small></div>${minhasAtr.map((t) => itMinha(t).replace('<small>', `<small>${dLabel(t.data)} · `)).join('')}</div>` : ''}<div class="card pad">${minhas.length ? `<div class="tf-prog"><b>${nFeitas} de ${minhas.length}</b> feita${nFeitas === 1 ? '' : 's'}${nFeitas === minhas.length ? ' 🎉 Tudo pronto!' : ''}<div class="ac-barra"><i style="width:${Math.round((nFeitas / minhas.length) * 100)}%"></i></div></div>` : ''}
${minhas.map(itMinha).join('') || `<div class="tf-vz-c"><span>🌾</span><div><b>Nenhuma tarefa para você ${F.data === hoje ? 'hoje' : 'neste dia'}</b><small>Quando chegar alguma, aparece aqui.</small></div></div>${proxDias(true)}`}</div>`;

  // ---- editar / excluir / histórico (k > 0 tarefa do dia, k < 0 tarefa fixa)
  const btsGerir = (x, k) => `<button class="btn sec tf-b" data-tf-ed="${k}">${ic('edit', 14)} Editar</button><button class="btn sec tf-b" data-tf-del="${k}">Excluir</button><button class="btn sec tf-b ${S._tfH === k ? 'on' : ''}" data-tf-hist="${k}">Histórico</button>`;
  // ação principal à mostra; o resto fica no botão ⋯
  const maisMenu = (dentro) => `<details class="tf-mais"><summary class="btn sec tf-b" title="Mais opções">⋯</summary><div class="tf-mais-l">${dentro}</div></details>`;
  const edForm = (x, k) => `<form class="tf-edf" data-tf-edf="${k}"><label class="campo">O que fazer<input class="inp" name="titulo" required minlength="3" maxlength="140" value="${esc(x.titulo)}"></label>
<div class="tf-grid">${k > 0 ? `<label class="campo">Dia<input class="inp" type="date" name="data" value="${x.data}"></label>` : `<div class="tf-rep" style="grid-column:1/2"><b>Dias</b><div>${DIA_SEM.map((d, i) => `<label class="tf-dia"><input type="checkbox" name="dias" value="${i}" ${x.dias.includes(i) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</div></div>`}
<label class="campo">Até que horas<input class="inp" type="time" name="hora" value="${hora(x)}"></label><label class="tf-chk" style="align-self:end;padding-bottom:10px"><input type="checkbox" name="urg" ${x.urgente ? 'checked' : ''}> <span>Urgente</span></label></div>
<label class="campo">Detalhes<textarea class="inp" name="desc" rows="2" maxlength="1000">${esc(x.descricao || '')}</textarea></label>
${G && !G.aprova ? '<small class="tf-esp">Depois de salvar, a tarefa volta para aprovação do Matheus.</small>' : ''}
<div class="tf-acs"><button class="btn tf-b" type="submit">${ic('check', 14)} Salvar</button><button class="btn sec tf-b" type="button" data-tf-edx>Cancelar</button></div></form>`;
  const dtH = (em) => new Date(em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const histBox = (k) => (S._tfH === k ? `<div class="tf-hist"><b>Histórico</b>${hist.map((h) => `<div><small>${dtH(h.em)}${h.autor ? ' · ' + esc((NOME[h.autor] || '').split(' ')[0]) : ''}</small> <b>${esc(h.acao)}</b>${h.detalhe ? ' — ' + esc(h.detalhe) : ''}</div>`).join('') || '<div><small>Sem registros.</small></div>'}</div>` : '');

  // ---- equipe
  const opcoes = (sel) => time.filter((p) => p.id !== sel).map((p) => `<option value="${p.id}">${esc(p.nome)}${G && G.escopo === 'todas' ? ' · ' + esc(curtoUnid(p.unidade || '')) : ''}</option>`).join('');
  const acoesG = (t, passado) => {
    if (!pode || !alcanca(t.responsavel)) return histBox(t.id);
    if (S._tfEd === t.id) return edForm(t, t.id);
    if (passado) return `<div class="tf-acs"><button class="btn sec tf-b" data-tf-adiar="${hoje}">Passar para hoje</button>${maisMenu(`<button class="btn sec tf-b" data-tf-cancel>Cancelar</button>${btsGerir(t, t.id)}`)}</div>${histBox(t.id)}`;
    const ab = t.status === 'aberta' || t.status === 'nao_consegui';
    return `<div class="tf-acs">${ab ? maisMenu(`<button class="btn sec tf-b" data-tf-adiar="${addDiaISO(t.data, 1)}">Passar para ${t.data === hoje ? 'amanhã' : dDM(addDiaISO(t.data, 1))}</button>
<select class="inp tf-troca" data-tf-troca><option value="">Trocar pessoa…</option>${opcoes(t.responsavel)}</select><button class="btn sec tf-b" data-tf-cancel>Cancelar</button>${btsGerir(t, t.id)}`) : `<button class="btn sec tf-b" data-tf-reabrir>Reabrir</button>${maisMenu(btsGerir(t, t.id))}`}</div>${histBox(t.id)}`; };
  const itEq = (t, passado) => `<div class="tf-it ${t.status} ${t.urgente ? 'urg' : ''}" data-tf="${t.id}"><div class="tf-txt"><div class="tf-l1"><b>${esc(t.titulo)}</b>${t.aprovacao === 'pendente' ? '<span class="chip sol">Esperando aprovação</span>' : t.aprovacao === 'recusada' ? '<span class="chip al">Não aprovada</span>' : `<span class="chip ${TF_ST[t.status][1]}">${TF_ST[t.status][0]}</span>`}</div>
<small>${passado ? dLabel(t.data) + ' · ' : ''}${info(t, false)}</small>${extra(t)}${acoesG(t, passado)}</div></div>`;
  const eqDia = doDia.filter(doTime), aprov = eqDia.filter((t) => t.aprovacao === 'aprovada' && t.status !== 'cancelada');
  const cnt = { feita: aprov.filter((t) => t.status === 'feita').length, aberta: aprov.filter((t) => t.status === 'aberta').length, atr: aprov.filter(atrasada).length, nc: aprov.filter((t) => t.status === 'nao_consegui').length, pend: eqDia.filter((t) => t.aprovacao === 'pendente').length };
  const porPessoa = time.map((p) => ({ p, ts: eqDia.filter((t) => t.responsavel === p.id) })).filter((x) => x.ts.length)
    .sort((a, b) => String(a.p.unidade).localeCompare(String(b.p.unidade)) || a.p.nome.localeCompare(b.p.nome));
  const folgaDia = time.filter((p) => folgaDe(p.id, F.data));
  const semTarefa = time.filter((p) => !eqDia.some((t) => t.responsavel === p.id) && p.id !== S.me.id && !folgaDe(p.id, F.data));
  const faixaFolga = folgaDia.length ? `<div class="card pad tf-folgas"><b>🌴 De folga ${F.data === hoje ? 'hoje' : 'neste dia'}:</b> ${folgaDia.map((p) => { const f = folgaDe(p.id, F.data);
    return `<span class="chip folga" title="${esc(f.obs || '')}">${esc(p.nome)}${f.obs ? ' · ' + esc(f.obs) : ''}${pode && alcanca(p.id) ? ` <button type="button" class="tf-fx" data-tf-folga-x="${f.id}" title="Desmarcar folga">✕</button>` : ''}</span>`; }).join(' ')}</div>` : '';
  const passados = atras.filter((t) => doTime(t) && t.aprovacao === 'aprovada');
  const lojasTime = [...new Set(time.map((p) => p.unidade || ''))].filter(Boolean);
  const sugs = TF_PRONTAS.map(([g, l]) => `<div class="tf-sg"><small>${g}</small>${l.map((x) => `<button type="button" class="chip-btn" data-tf-sug="${esc(x)}">${esc(x)}</button>`).join('')}</div>`).join('');
  const form = pode ? `<details class="card pad tf-novo" ${F.abrirForm ? 'open' : ''} style="margin-bottom:16px"><summary>${ic('plus', 16)} Nova tarefa ou folga</summary>
<form id="f-tf" class="${F.tipo === 'folga' ? 'eh-folga' : ''}" style="display:flex;flex-direction:column;gap:12px;margin-top:12px">
<div class="tf-tipo"><label><input type="radio" name="tipo" value="tarefa" ${F.tipo === 'folga' ? '' : 'checked'}><span>📋 Tarefa</span></label><label><input type="radio" name="tipo" value="folga" ${F.tipo === 'folga' ? 'checked' : ''}><span>🌴 Folga</span></label></div>
<label class="campo so-tarefa">O que fazer<input class="inp" name="titulo" minlength="3" maxlength="140" placeholder="ex.: Repor ração e sal mineral"></label>
<details class="tf-prontas so-tarefa"><summary>Ver tarefas prontas para escolher</summary>${sugs}</details>
<div class="campo"><span>Para quem <small class="tf-npes"></small></span><div class="tf-pessoas">${lojasTime.length > 1 || lojasTime[0] ? lojasTime.map((u) => `<button type="button" class="chip-btn" data-tf-todos="${esc(u)}">Todos ${lojasTime.length > 1 ? 'de ' + esc(curtoUnid(u)) : 'da loja'}</button>`).join('') : ''}<button type="button" class="chip-btn" data-tf-todos="">Limpar</button></div>
<div class="tf-pessoas">${time.map((p) => `<label class="tf-pes-ck" data-u="${esc(p.unidade || '')}"><input type="checkbox" name="resp" value="${p.id}"><span>${esc(p.nome.split(' ')[0])}${G && G.escopo === 'todas' ? ' · ' + esc(curtoUnid(p.unidade || '')) : ''}</span></label>`).join('')}</div></div>
<div class="tf-grid"><label class="campo">Dia<input class="inp" type="date" name="data" value="${F.data < hoje ? hoje : F.data}" min="${hoje}"></label>
<label class="campo so-tarefa">Até que horas (opcional)<input class="inp" type="time" name="hora"></label>
<label class="campo so-folga">Observação (opcional)<input class="inp" name="obs" maxlength="200" placeholder="ex.: troca com a Larissa"></label></div>
<label class="campo so-tarefa">Detalhes (opcional)<textarea class="inp" name="desc" rows="2" maxlength="1000"></textarea></label>
<label class="tf-chk so-tarefa"><input type="checkbox" name="urg"> <span>Urgente</span></label>
<div class="tf-rep so-tarefa"><b>Repetir toda semana</b> <small>(vira tarefa fixa; deixe sem marcar para ser só deste dia)</small><div>${DIA_SEM.map((d, i) => `<label class="tf-dia"><input type="checkbox" name="dias" value="${i}"><span>${d}</span></label>`).join('')}</div></div>
${G && !G.aprova ? `<div class="aviso amarelo so-tarefa" style="margin:0">${ic('clock')}<div>A tarefa só aparece para a pessoa depois que o <b>Matheus</b>${G.escopo === 'pa' ? ' ou o <b>Ismael</b>' : ''} aprovar.</div></div>` : ''}
<div class="acoes" style="justify-content:flex-end"><button class="btn so-tarefa" type="submit">${ic('check', 18)} ${G && G.aprova ? 'Publicar tarefa' : 'Mandar para aprovação'}</button><button class="btn so-folga" type="submit">🌴 Marcar folga</button></div></form></details>` : '';
  const vEquipe = `${form}${faixaFolga}${eqDia.length ? `<div class="tf-res">${[['feita', 'Feitas', 'ok'], ['aberta', 'A fazer', ''], ['atr', 'Atrasadas', 'sol'], ['nc', 'Não conseguiram', 'al'], ['pend', 'Esperando aprovação', 'sol']]
    .filter(([k]) => cnt[k] || k === 'feita' || k === 'aberta').map(([k, l, c]) => `<div class="tf-n ${cnt[k] ? c : ''}"><b>${cnt[k]}</b><small>${l}</small></div>`).join('')}</div>` : ''}
${porPessoa.map(({ p, ts }) => { const ap = ts.filter((t) => t.aprovacao === 'aprovada' && t.status !== 'cancelada'), fe = ap.filter((t) => t.status === 'feita').length;
    return `<div class="card pad tf-pes"><div class="tf-pcab"><b>${esc(p.nome)}</b><small>${esc(curtoUnid(p.unidade || ''))}${ap.length ? ` · ${fe} de ${ap.length} feita${fe === 1 ? '' : 's'}` : ''}</small></div>${ts.map((t) => itEq(t, false)).join('')}</div>`; }).join('')
    || `<div class="card pad tf-vz"><div class="tf-vz-c"><span>📭</span><div><b>Nenhuma tarefa ${F.data === hoje ? 'para hoje' : 'neste dia'}</b><small>${pode ? 'Use <b>Nova tarefa ou folga</b> para lançar.' : 'Escolha outro dia na faixa acima.'}</small></div></div>${proxDias(false)}</div>`}
${semTarefa.length && porPessoa.length ? `<small class="tf-sem">Sem tarefa ${F.data === hoje ? 'hoje' : 'neste dia'}: ${semTarefa.map((p) => esc(p.nome)).join(', ')}</small>` : ''}
${passados.length && F.data === hoje ? `<div class="card pad tf-pes" style="margin-top:16px"><div class="tf-pcab"><b>Ficaram de dias anteriores</b><small>passe para hoje ou cancele</small></div>${passados.map((t) => itEq({ ...t }, true).replace('<small>', `<small><b>${esc(NOME[t.responsavel] || '')}</b> · `)).join('')}</div>` : ''}`;

  // ---- aprovações
  const pendT = pend.filter(doTime), pendM = mods.filter((m) => m.aprovacao === 'pendente' && doTime(m));
  const nAprovar = G && G.aprova ? pendT.filter((t) => alcanca(t.responsavel, true)).length + pendM.filter((m) => alcanca(m.responsavel, true)).length : pendT.length + pendM.length;
  const itAp = (x, fixa) => { const meu = G && alcanca(x.responsavel, true) && !sim;
    return `<div class="tf-it" data-tf-ap-id="${fixa ? -x.id : x.id}"><div class="tf-txt"><div class="tf-l1"><b>${esc(x.titulo)}</b>${x.urgente ? '<span class="chip al">Urgente</span>' : ''}</div>
<small><b>${esc(NOME[x.responsavel] || '—')}</b> · ${fixa ? 'toda ' + x.dias.map((d) => DIA_SEM[d]).join(', ') : dLabel(x.data)}${hora(x) ? ' · até ' + hora(x) : ''} · pedida por ${esc((NOME[x.criado_por] || '—').split(' ')[0])}</small>${extra(x)}
${meu ? `<div class="tf-acs"><button class="btn tf-b" data-tf-ap="1">${ic('check', 16)} Aprovar</button><button class="btn sec tf-b" data-tf-ap="0">Não aprovar</button></div>` : '<small class="tf-esp">Esperando aprovação</small>'}</div></div>`; };
  const vAprovar = `${G && G.aprova && nAprovar > 1 && !sim ? `<div class="acoes" style="margin-bottom:12px;justify-content:flex-end"><button class="btn" id="tf-ap-todas">${ic('check', 18)} Aprovar todas (${nAprovar})</button></div>` : ''}
<div class="card pad">${pendT.map((t) => itAp(t, false)).join('')}${pendM.map((m) => itAp(m, true)).join('') || (pendT.length ? '' : '<div class="vazio tf-vazio">Nada esperando aprovação. ✅</div>')}</div>`;

  // ---- fixas
  const fixas = mods.filter((m) => doTime(m) && m.aprovacao !== 'recusada');
  const vFixas = `<div class="card pad"><small class="tf-sem" style="margin:0 0 8px">Tarefas fixas entram sozinhas nos dias marcados. Para criar uma, use <b>Nova tarefa</b> e marque os dias em "Repetir toda semana".</small>
${fixas.map((m) => `<div class="tf-it ${m.ativo ? '' : 'cancelada'}" data-tf-mod="${m.id}"><div class="tf-txt"><div class="tf-l1"><b>${esc(m.titulo)}</b>${m.aprovacao === 'pendente' ? '<span class="chip sol">Esperando aprovação</span>' : m.ativo ? '<span class="chip ok">Ligada</span>' : '<span class="chip cinza">Desligada</span>'}</div>
<small><b>${esc(NOME[m.responsavel] || '—')}</b> · ${m.dias.length === 7 ? 'todo dia' : m.dias.map((d) => DIA_SEM[d]).join(', ')}${hora(m) ? ' · até ' + hora(m) : ''}${m.urgente ? ' · urgente' : ''}${m.ativo && m.aprovacao === 'aprovada' && tfProxima(m.dias) ? ` · <b>próxima: ${dLabel(tfProxima(m.dias)).toLowerCase()}</b>` : ''}</small>
${pode && alcanca(m.responsavel) ? (S._tfEd === -m.id ? edForm(m, -m.id) : `<div class="tf-acs"><button class="btn sec tf-b" data-tf-mod-ativo="${m.ativo ? 0 : 1}">${m.ativo ? 'Desligar' : 'Ligar de novo'}</button>${maisMenu(btsGerir(m, -m.id))}</div>`) : ''}${histBox(-m.id)}</div></div>`).join('') || '<div class="vazio tf-vazio">Nenhuma tarefa fixa ainda.</div>'}</div>`;

  // ---- semana: pessoas × dias
  const semTime = time.slice().sort((a, b) => String(a.unidade).localeCompare(String(b.unidade)) || a.nome.localeCompare(b.nome));
  const icoSt = (x) => (x.aprovacao === 'pendente' ? '⏳' : x.status === 'feita' ? '✅' : x.status === 'nao_consegui' ? '⚠️' : x.status === 'cancelada' ? '✖️' : atrasada(x) ? '🟠' : '▫️');
  const cel = (p, d) => { const f = folgaDe(p.id, d), ts = daSemana.filter((x) => x.responsavel === p.id && x.data === d && x.status !== 'cancelada');
    return `<td class="${d === hoje ? 'hj' : ''}${f ? ' fg' : ''}" data-tf-ir="${d}">${f ? `<span class="sm-folga">🌴 Folga</span>` : ''}${ts.slice(0, 3).map((x) => `<span class="sm-t ${x.status}" title="${esc(x.titulo)}">${icoSt(x)} ${esc(x.titulo.length > 26 ? x.titulo.slice(0, 25) + '…' : x.titulo)}</span>`).join('')}${ts.length > 3 ? `<small>+${ts.length - 3}</small>` : ''}</td>`; };
  const vSemana = `<div class="card pad tf-nav"><button class="btn sec" data-tf-sem="-7" title="Semana anterior">‹</button><b>Semana de ${dDM(sIni)} a ${dDM(sFim)}</b><button class="btn sec" data-tf-sem="7" title="Próxima semana">›</button>${sIni !== seg(hoje) ? '<button class="chip-btn" data-tf-d="0">Voltar para esta semana</button>' : ''}</div>
${form}<div class="card tf-semana"><div class="tab-wrap"><table><thead><tr><th>Pessoa</th>${SEM.map((d) => `<th class="${d === hoje ? 'hj' : ''}" data-tf-ir="${d}">${DIA_SEM[new Date(d + 'T12:00:00').getDay()]}<small>${dDM(d)}</small></th>`).join('')}</tr></thead>
<tbody>${semTime.map((p) => `<tr><td class="sm-p"><b>${esc(p.nome)}</b><small>${esc(curtoUnid(p.unidade || ''))}</small></td>${SEM.map((d) => cel(p, d)).join('')}</tr>`).join('')}</tbody></table></div>
<small class="tf-sem" style="padding:10px 16px 14px;margin:0">▫️ a fazer · ✅ feita · 🟠 atrasada · ⚠️ não conseguiu · ⏳ esperando aprovação · 🌴 folga. Toque num dia para ver e mexer nas tarefas.</small></div>`;
  const tabs = abas.length > 1 ? `<div class="tf-abas">${abas.map(([k, l]) => `<button class="chip-btn ${F.aba === k ? 'on' : ''}" data-tf-aba="${k}">${l}${k === 'aprovar' && nAprovar ? ` (${nAprovar})` : k === 'minhas' && minhas.length - nFeitas + minhasAtr.length ? ` (${minhas.length - nFeitas + minhasAtr.length})` : ''}</button>`).join('')}</div>` : '';
  const corpo = F.aba === 'equipe' ? nav + vEquipe : F.aba === 'semana' ? vSemana : F.aba === 'aprovar' ? vAprovar : F.aba === 'fixas' ? vFixas : nav + vMinhas;
  S._tfAv = null;
  shell('tarefas', `${topo('Tarefas do dia', gestor ? 'Monte o dia da equipe e acompanhe o que foi feito.' : 'O que você tem para fazer. Toque no quadrado quando terminar.', '', false)}${tabs}${corpo}`);

  // ---- ações
  const run = async (p, ok) => { try { await q(p); if (ok) toast(ok); render(); } catch (e) { toast(tfMsg(e), 4000); } };
  const idDe = (b) => Number(b.closest('[data-tf]').dataset.tf);
  $app.querySelectorAll('[data-tf-aba]').forEach((b) => (b.onclick = () => { F.aba = b.dataset.tfAba; render(); }));
  $app.querySelectorAll('[data-tf-d]').forEach((b) => (b.onclick = () => { const n = Number(b.dataset.tfD); F.data = n ? addDiaISO(F.data, n) : hoje; render(); }));
  $app.querySelectorAll('[data-tf-sem]').forEach((b) => (b.onclick = () => { F.data = addDiaISO(F.data, Number(b.dataset.tfSem)); render(); }));
  $app.querySelectorAll('[data-tf-ir]').forEach((c) => (c.onclick = () => { F.data = c.dataset.tfIr; F.aba = 'equipe'; render(); }));
  $app.querySelectorAll('[data-tf-ir-dia]').forEach((c) => (c.onclick = () => { F.data = c.dataset.tfIrDia; render(); }));
  $app.querySelectorAll('[data-tf-folga-x]').forEach((b) => (b.onclick = () => { if (confirm('Desmarcar esta folga?')) run(sb.rpc('tirar_folga', { p_id: Number(b.dataset.tfFolgaX) }), 'Folga desmarcada.'); }));
  $app.querySelectorAll('[data-tf-ok]').forEach((b) => (b.onclick = () => { const t = [...minhas, ...minhasAtr].find((x) => x.id === idDe(b));
    run(sb.rpc('marcar_tarefa', { p_id: t.id, p_status: t.status === 'feita' ? 'aberta' : 'feita' }), t.status === 'feita' ? '' : 'Boa! Tarefa feita. ✅'); }));
  $app.querySelectorAll('[data-tf-nc]').forEach((b) => (b.onclick = () => { const m = window.prompt('O que aconteceu? Por que não deu para fazer?'); if (m == null) return;
    if (!m.trim()) return toast('Conte o motivo para o gerente saber.'); run(sb.rpc('marcar_tarefa', { p_id: idDe(b), p_status: 'nao_consegui', p_motivo: m.trim() }), 'Avisado. O gerente vai ver o motivo.'); }));
  $app.querySelectorAll('[data-tf-volta]').forEach((b) => (b.onclick = () => run(sb.rpc('marcar_tarefa', { p_id: idDe(b), p_status: 'aberta' }))));
  $app.querySelectorAll('[data-tf-adiar]').forEach((b) => (b.onclick = () => run(sb.rpc('ajustar_tarefa', { p_id: idDe(b), p_acao: 'adiar', p_data: b.dataset.tfAdiar }), 'Tarefa passada para ' + dLabel(b.dataset.tfAdiar).toLowerCase() + '.')));
  $app.querySelectorAll('[data-tf-cancel]').forEach((b) => (b.onclick = () => { if (confirm('Cancelar esta tarefa?')) run(sb.rpc('ajustar_tarefa', { p_id: idDe(b), p_acao: 'cancelar' }), 'Tarefa cancelada.'); }));
  $app.querySelectorAll('[data-tf-reabrir]').forEach((b) => (b.onclick = () => run(sb.rpc('ajustar_tarefa', { p_id: idDe(b), p_acao: 'reabrir' }), 'Tarefa reaberta.')));
  $app.querySelectorAll('[data-tf-troca]').forEach((s) => (s.onchange = () => { if (s.value) run(sb.rpc('ajustar_tarefa', { p_id: idDe(s), p_acao: 'trocar', p_responsavel: s.value }), 'Tarefa passada para ' + (NOME[s.value] || '').split(' ')[0] + '.'); }));
  $app.querySelectorAll('[data-tf-ap]').forEach((b) => (b.onclick = () => { const id = Number(b.closest('[data-tf-ap-id]').dataset.tfApId);
    run(sb.rpc('aprovar_tarefa', { p_id: id, p_ok: b.dataset.tfAp === '1' }), b.dataset.tfAp === '1' ? 'Aprovada. Já aparece para a pessoa.' : 'Tarefa não aprovada.'); }));
  const apT = document.getElementById('tf-ap-todas');
  if (apT) apT.onclick = async () => { const ids = [...pendT.filter((t) => alcanca(t.responsavel, true)).map((t) => t.id), ...pendM.filter((m) => alcanca(m.responsavel, true)).map((m) => -m.id)];
    apT.disabled = true; try { for (const id of ids) await q(sb.rpc('aprovar_tarefa', { p_id: id, p_ok: true })); toast(`${ids.length} tarefa(s) aprovada(s).`); } catch (e) { toast(tfMsg(e), 4000); } render(); };
  $app.querySelectorAll('[data-tf-mod-ativo]').forEach((b) => (b.onclick = () => run(sb.rpc('ativar_modelo', { p_id: Number(b.closest('[data-tf-mod]').dataset.tfMod), p_ativo: b.dataset.tfModAtivo === '1' }), 'Tarefa fixa atualizada.')));
  $app.querySelectorAll('[data-tf-ed]').forEach((b) => (b.onclick = () => { S._tfEd = Number(b.dataset.tfEd); render(); }));
  $app.querySelectorAll('[data-tf-edx]').forEach((b) => (b.onclick = () => { S._tfEd = null; render(); }));
  $app.querySelectorAll('[data-tf-hist]').forEach((b) => (b.onclick = () => { const k = Number(b.dataset.tfHist); S._tfH = S._tfH === k ? null : k; render(); }));
  $app.querySelectorAll('[data-tf-del]').forEach((b) => (b.onclick = () => { const k = Number(b.dataset.tfDel);
    const m = window.prompt(`Excluir esta tarefa${k < 0 ? ' fixa (e as próximas que ela ia gerar)' : ''}? Ela some da lista, mas fica no histórico.\n\nMotivo (opcional):`, ''); if (m == null) return;
    S._tfEd = null; run(sb.rpc('excluir_tarefa', { p_id: k, p_motivo: m.trim() || null }), 'Tarefa excluída. O histórico foi guardado.'); }));
  $app.querySelectorAll('[data-tf-edf]').forEach((fe) => (fe.onsubmit = async (e) => { e.preventDefault(); const k = Number(fe.dataset.tfEdf); const f = new FormData(fe); const dias = f.getAll('dias').map(Number);
    if (k < 0 && !dias.length) return toast('Marque pelo menos um dia.');
    try { await q(sb.rpc('editar_tarefa', { p_id: k, p_titulo: String(f.get('titulo')).trim(), p_descricao: String(f.get('desc') || '').trim() || null, p_hora: f.get('hora') || null, p_urgente: !!f.get('urg'),
        p_data: k > 0 ? f.get('data') || null : null, p_dias: k < 0 ? dias : null })); S._tfEd = null; toast(G && !G.aprova ? 'Salvo. Voltou para aprovação.' : 'Tarefa atualizada.'); render(); } catch (err) { toast(tfMsg(err), 4000); } }));
  const ff = document.getElementById('f-tf');
  if (ff) {
    const det = ff.closest('details'); det.ontoggle = () => (F.abrirForm = det.open);
    ff.querySelectorAll('[data-tf-sug]').forEach((b) => (b.onclick = () => { ff.titulo.value = b.dataset.tfSug; ff.titulo.focus(); }));
    const conta = () => { const n = ff.querySelectorAll('[name=resp]:checked').length; ff.querySelector('.tf-npes').textContent = n ? `· ${n} pessoa${n > 1 ? 's' : ''}` : ''; };
    ff.querySelectorAll('[name=resp]').forEach((c) => (c.onchange = conta));
    ff.querySelectorAll('[data-tf-todos]').forEach((b) => (b.onclick = () => { const u = b.dataset.tfTodos; ff.querySelectorAll('.tf-pes-ck').forEach((l) => { l.querySelector('input').checked = !!u && l.dataset.u === u ? true : u ? l.querySelector('input').checked : false; }); conta(); }));
    ff.querySelectorAll('[name=tipo]').forEach((r) => (r.onchange = () => { F.tipo = ff.tipo.value; ff.classList.toggle('eh-folga', F.tipo === 'folga'); }));
    ff.onsubmit = async (e) => { e.preventDefault(); const f = new FormData(ff); const dias = f.getAll('dias').map(Number), resp = f.getAll('resp'), folga = f.get('tipo') === 'folga', dia = f.get('data') || hoje;
      if (!resp.length) return toast('Escolha para quem.');
      const nomes = resp.map((id) => (NOME[id] || '').split(' ')[0]).join(', ');
      if (folga) { const bt = ff.querySelector('.so-folga'); bt.disabled = true;
        try { await q(sb.rpc('marcar_folga', { p_pessoas: resp, p_data: dia, p_obs: String(f.get('obs') || '').trim() || null })); toast(`Folga marcada em ${dDM(dia)}: ${nomes}. 🌴`, 5000); F.abrirForm = false; render(); }
        catch (err) { toast(tfMsg(err), 4000); bt.disabled = false; } return; }
      const titulo = String(f.get('titulo') || '').trim(); if (titulo.length < 3) { ff.titulo.focus(); return toast('Escreva o que fazer.'); }
      if (!dias.length) { const deFolga = resp.filter((id) => folgaDe(id, dia)); // aviso de folga (só dá para saber na semana carregada)
        if (deFolga.length && !confirm(`${deFolga.map((id) => (NOME[id] || '').split(' ')[0]).join(', ')} está de folga em ${dDM(dia)}. Lançar a tarefa mesmo assim?`)) return; }
      const bt = ff.querySelector('.so-tarefa[type=submit]'); bt.disabled = true; let ok = 0;
      try { for (const id of resp) { await q(sb.rpc('criar_tarefa', { p_titulo: titulo, p_responsavel: id, p_data: dia, p_hora: f.get('hora') || null,
          p_urgente: !!f.get('urg'), p_descricao: String(f.get('desc') || '').trim() || null, p_dias: dias.length ? dias : null })); ok++; }
        const px = dias.length ? tfProxima(dias) : null;
        toast(!G.aprova ? `Mandada para aprovação (${nomes}).` : dias.length ? `Tarefa fixa criada para ${nomes}. ${px === hoje ? 'Já aparece hoje' : 'A primeira aparece ' + dLabel(px).toLowerCase()}.` : `Tarefa publicada para ${nomes}.`, 6000); F.abrirForm = true; render();
      } catch (err) { toast((ok ? `${ok} de ${resp.length} lançada(s). ` : '') + tfMsg(err), 5000); if (ok) render(); else bt.disabled = false; } };
  }
}

/* ---------------- Ranking de uso (toda a equipe vê) ----------------
   Pontos pelo que a pessoa FAZ no sistema; entrar também vale, com peso menor. A conta e os limites por dia ficam no banco.
   A equipe vê só a posição e o nome; pontos e detalhe só o administrador recebe (ranking_uso_posicao).
   É um ranking só, acumulado desde que o sistema começou: os pontos nunca zeram. */
const USO_PTS = [['tarefas', 10, 'tarefa feita', 'tarefas feitas'], ['aprovadas', 20, 'ideia aprovada', 'ideias aprovadas'], ['sugestoes', 5, 'sugestão', 'sugestões'], ['pendencias', 3, 'pendência ou lançamento', 'pendências e lançamentos'],
  ['avisos', 3, 'aviso lido', 'avisos lidos'], ['precos', 1, 'consulta de preço', 'consultas de preço'], ['telas', 1, 'tela usada', 'telas usadas'], ['mensagens', 1, 'mensagem', 'mensagens'], ['acessos', 1, 'entrada', 'entradas']];
async function vUso() {
  const [lista, esp] = await Promise.all([q(sb.rpc('ranking_uso_posicao', { p_desde: '2026-01-01' })), Promise.resolve(sb.rpc('ranking_espantalho')).then((r) => (r && r.data) || [], () => []), D.unidades()]);
  if (S.me._sim) lista.forEach((r) => (r.eu = r.nome === S.me.nome));
  const ajudou = new Set(esp.map((r) => r.nome));
  const adm = S.me.is_admin && !S.me.soLeitura, max = Math.max(1, ...lista.map((r) => r.pontos || 0));
  const detalhe = (d) => USO_PTS.filter(([k]) => d && d[k]).sort((a, b) => d[b[0]] * b[1] - d[a[0]] * a[1]).map(([k, , um, varios]) => `${d[k]} ${d[k] === 1 ? um : varios}`).join(' · ') || 'nenhuma ação ainda';
  const eu = lista.find((r) => r.eu);
  // pódio dos 3 primeiros lugares (empate divide o degrau; com empate demais, fica só a lista)
  const topo3 = lista.filter((r) => r.posicao && r.posicao <= 3), usaPodio = topo3.length > 1 && topo3.length <= 4;
  const degrau = (n) => { const g = topo3.filter((r) => r.posicao === n); if (!g.length) return '';
    return `<div class="uso-deg uso-d${n}">${n === 1 ? '<span class="uso-coroa" aria-hidden="true">👑</span>' : ''}<div class="uso-avs">${g.map((r) => `<span class="uso-av">${esc(r.nome.trim()[0].toUpperCase())}</span>`).join('')}</div>
${g.map((r) => `<b class="uso-nm">${esc(r.nome)}${ajudou.has(r.nome) ? ' 🌾' : ''}</b><small>${r.unidade ? esc(curtoUnid(r.unidade)) : ''}${adm ? ` · ${nq(r.pontos)} pts` : ''}</small>${r.eu ? '<span class="chip ok">você</span>' : ''}`).join('')}
<div class="uso-base"><span>${n}º</span></div></div>`; };
  const podio = usaPodio ? `<div class="card pad uso-podio" aria-label="Pódio">${[2, 1, 3].map(degrau).join('')}</div>` : '';
  const linhas = lista.filter((r) => adm || !usaPodio || !topo3.includes(r)).map((r) => `<div class="ac-rk uso-rk ${adm ? '' : 'uso-pos'} ${r.posicao ? '' : 'zero'} ${r.eu ? 'ac-eu' : ''}"><div class="ac-pos ${r.posicao && r.posicao <= 3 ? 'p' + r.posicao : ''}">${r.posicao ? r.posicao + 'º' : '—'}</div>
<div class="ac-quem"><b>${esc(r.nome)}${ajudou.has(r.nome) ? ' <span title="Já teve sugestão aprovada no Espantalho">🌾</span>' : ''}${r.eu ? ' <span class="chip ok">você</span>' : ''}</b><small>${[r.unidade ? esc(curtoUnid(r.unidade)) : '', adm ? detalhe(r.detalhe) : ''].filter(Boolean).join(' · ')}</small>${adm ? `<div class="ac-barra"><i style="width:${Math.round((r.pontos / max) * 100)}%"></i></div>` : ''}</div>
${adm ? `<div class="ac-num"><b>${nq(r.pontos)}</b><small>ponto${r.pontos === 1 ? '' : 's'}</small></div>` : ''}</div>`).join('');
  shell('uso', `${topo('Ranking de uso', 'Quem mais usa o sistema. Os pontos vão somando desde o começo: entrar já vale, mas fazer coisas vale mais.', '', false)}
${eu ? `<div class="aviso ${eu.posicao && eu.posicao <= 3 ? '' : 'amarelo'}" style="margin-bottom:14px">${ic('target')}<div>${eu.posicao ? `Você está em <b>${eu.posicao}º lugar</b>.${eu.posicao <= 3 ? ' Parabéns!' : ' Use mais o sistema para subir!'}` : 'Você ainda não entrou no ranking. Consulte um preço ou conclua uma tarefa para aparecer!'}</div></div>` : ''}
${adm ? `<div class="aviso" style="margin-bottom:14px">${ic('eye')}<div>Os pontos e o detalhe só aparecem para os administradores. A equipe vê só a posição e o nome.</div></div>` : ''}
<div class="card pad" style="margin-bottom:16px"><details class="uso-como" style="margin-top:0"><summary>Como ganhar pontos</summary><ul><li><b>20</b> ideia aprovada no Espantalho</li><li><b>10</b> tarefa concluída</li><li><b>5</b> sugestão enviada (até 2 por dia)</li><li><b>3</b> pendência resolvida ou lançamento feito</li><li><b>3</b> aviso lido</li><li><b>1</b> consulta de preço (até 15 por dia)</li><li><b>1</b> cada tela diferente que usar (até 8 por dia)</li><li><b>1</b> mensagem enviada (até 5 por dia)</li><li><b>1</b> entrada no sistema (até 5 por dia)</li></ul>
<small>Entradas com menos de 30 minutos de diferença contam uma só. As consultas de preço e as telas usadas contam a partir de 24/12/2026.</small></details></div>
${podio}<div class="card pad">${linhas ||'<div class="vazio" style="padding:30px 0;text-align:center;color:var(--suave)">Ninguém para mostrar.</div>'}</div>
<div class="card pad" style="margin-top:16px"><div class="esp-rk-cab"><img src="espantalho.png" alt="" class="esp-mini" width="286" height="400"><div><h2 style="font-size:23px">🌾 Quem mais ajudou o Espantalho</h2><small style="color:var(--suave)">Conta as sugestões aprovadas ou já feitas no sistema, desde o começo. Mande a sua em <a href="#/sugestoes">${NOME_SUG}</a>!</small></div></div>
${esp.map((r, i) => { const n = r.aprovadas + r.feitas; const p = esp.findIndex((x) => x.aprovadas + x.feitas === n) + 1;
    return `<div class="ac-rk esp-rk ${r.eu ? 'ac-eu' : ''}"><div class="ac-pos ${p <= 3 ? 'p' + p : ''}">${p}º</div><div class="ac-quem"><b>${esc(r.nome)}${r.eu ? ' <span class="chip ok">você</span>' : ''}</b><small>${r.unidade ? esc(curtoUnid(r.unidade)) : ''}</small></div>
<div class="ac-num"><b>${n}</b><small>ideia${n === 1 ? '' : 's'}</small></div><div class="ac-num"><b>${r.feitas}</b><small>já feita${r.feitas === 1 ? '' : 's'}</small></div></div>`; }).join('')
  || '<div class="vazio" style="padding:18px 0;color:var(--suave)">Ninguém ainda. A primeira ideia aprovada coloca você aqui! 🌱</div>'}</div>`);
}
/* ---------------- Consulta de preços ----------------
   Para todo mundo (vendedores e colaboradores): preço e se tem o produto em cada loja (Tem / Pouco / Em falta),
   sem mostrar quantidade. Preço vem da lista importada do Órix; a situação vem do último estoque importado. */
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const PR_SIT = { tem: ['ok', 'Tem'], pouco: ['sol', 'Pouco'], falta: ['al', 'Em falta'] };
const PR_POR_PAG = 40;
async function vPrecos() {
  const chaveF = 'pr-filtros-' + S.me.id;
  if (!S._pr || S._pr._de !== S.me.id) { let salvo = {}; try { salvo = JSON.parse(localStorage.getItem(chaveF) || '{}'); } catch (e) {}
    S._pr = { busca: '', grupo: '', fab: '', loja: '', ordem: '', parados: false, mais: 0, ...salvo, _de: S.me.id }; }
  const F = S._pr;
  const souAdm = S.me.is_admin && !S.me.soLeitura;
  if (!souAdm && /^m/.test(F.ordem)) F.ordem = '';
  if (!S._prd || Date.now() - S._prd.em > 600000) {
    const [lista, imp, custos] = await Promise.all([lerTudo(() => sb.rpc('consulta_produtos').order('codigo')), q(sb.from('precos_importacoes').select('em').order('em', { ascending: false }).limit(1)).catch(() => []),
      souAdm ? lerTudo(() => sb.from('produtos_custos').select('codigo,custo').order('codigo')).catch(() => []) : [], D.unidades()]);
    const CU = {}; custos.forEach((c) => (CU[c.codigo] = c.custo)); lista.forEach((p) => { if (CU[p.codigo] != null) p.custo = Number(CU[p.codigo]); });
    lista.forEach((p) => (p._k = ' ' + semAcento([p.nome, p.codigo, p.fabricante, p.barras].join(' ')).replace(/[^a-z0-9]+/g, ' ')));
    lista.sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
    S._prd = { em: Date.now(), lista, atualizado: imp[0] && imp[0].em };
  }
  const { lista, atualizado } = S._prd;
  const grupos = [...new Set(lista.map((p) => p.grupo).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const termos = semAcento(F.busca).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean);
  const temEm = (p, u) => p[u] === 'tem' || p[u] === 'pouco';
  const naLoja = (p) => !F.loja || (F.loja === 'alguma' ? S.unidades.some((u) => temEm(p, u.id)) : temEm(p, F.loja));
  const doGrupo = lista.filter((p) => !F.grupo || p.grupo === F.grupo);
  const fabs = [...new Set(doGrupo.map((p) => p.fabricante).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  if (F.fab && !fabs.includes(F.fab)) F.fab = '';
  const casam = doGrupo.filter((p) => (!F.fab || p.fabricante === F.fab) && naLoja(p) && termos.every((t) => p._k.includes(' ' + t)));
  const achados = F.parados ? casam : casam.filter((p) => p.movimenta), nParados = casam.length - casam.filter((p) => p.movimenta).length;
  const margem = (p) => (p.custo != null && p.preco ? ((p.preco - p.custo) / p.preco) * 100 : null);
  const valor = { 'p-': (p) => p.preco ?? Infinity, 'p+': (p) => -(p.preco ?? -Infinity), 'm-': (p) => margem(p) ?? Infinity, 'm+': (p) => -(margem(p) ?? -Infinity) }[F.ordem];
  if (valor) achados.sort((a, b) => valor(a) - valor(b));
  const mostra = achados.slice(0, PR_POR_PAG * (F.mais + 1));
  const lojas = S.unidades;
  const sit = (v) => { const x = PR_SIT[v]; return x ? `<span class="chip ${x[0]}">${x[1]}</span>` : '<span class="chip cinza">Não trabalha</span>'; };
  const linha = (p) => `<div class="pr-lin"><div class="pr-nome"><b>${esc(p.nome)}</b><small>Cód. ${esc(p.codigo)}${p.un ? ' · ' + esc(p.un) : ''}${p.fabricante ? ' · ' + esc(tituloCase(p.fabricante)) : ''}</small>
<div class="pr-lojas">${lojas.map((u) => `<span class="pr-loja"><small>${esc(curtoUnid(u.id))}</small>${sit(p[u.id])}</span>`).join('')}</div></div>
<div class="pr-preco">${p.preco != null ? `<b>${brl(p.preco)}</b>${p.preco_prazo != null && Number(p.preco_prazo) !== Number(p.preco) ? `<small>a prazo ${brl(p.preco_prazo)}</small>` : ''}` : '<small>sem preço</small>'}${souAdm && p.custo != null ? `<small class="pr-custo ${margem(p) != null && margem(p) < 15 ? 'pr-baixa' : ''}">custo ${brl(p.custo)}${margem(p) != null ? ` · margem ${nq(margem(p), 1)}%` : ''}</small>` : ''}${p.movimenta ? '' : '<small>parado</small>'}
${souAdm ? `<button class="btn sec pr-edbtn" data-pr-ed="${esc(p.codigo)}" title="Alterar preço e ver histórico">${ic('edit', 16)} Preço</button>` : ''}</div></div>${souAdm && S._prEd === p.codigo ? `<div class="pr-ed" id="pr-ed"></div>` : ''}`;
  const temPreco = lista.some((p) => p.preco != null);
  shell('precos', `${topo('Consulta de preços', 'Procure pelo nome, código ou fabricante. Mostra o preço e se tem o produto em cada loja.', souAdm ? `<button class="btn sec" id="pr-imp">${ic('plus', 18)} Importar lista de preços</button>` : '', false)}
<div id="pr-box"></div>
${!temPreco ? `<div class="aviso laranja" style="margin-bottom:14px">${ic('info')}<div>A lista de preços ainda não foi importada. Por enquanto aparece só se tem o produto em cada loja.</div></div>` : ''}
<div class="card pad pr-filtros">
<input class="inp pr-busca" id="pr-busca" type="search" placeholder="Nome, código ou código de barras. Ex.: ivermectina, ração 25kg" value="${esc(F.busca)}" autocomplete="off" enterkeyhint="search">
<div class="pr-lojasel">${[['', 'Todas'], ['alguma', 'Tem em alguma loja'], ...S.unidades.map((u) => [u.id, 'Tem em ' + curtoUnid(u.id)])].map(([k, l]) => `<button type="button" class="chip-btn ${F.loja === k ? 'on' : ''}" data-pr-loja="${k}">${esc(l)}</button>`).join('')}</div>
<div class="pr-f2"><select class="inp" id="pr-grupo"><option value="">Todos os grupos</option>${grupos.map((g) => `<option ${F.grupo === g ? 'selected' : ''} value="${esc(g)}">${esc(tituloCase(g))}</option>`).join('')}</select>
<select class="inp" id="pr-fab"><option value="">Todos os fabricantes</option>${fabs.map((f) => `<option ${F.fab === f ? 'selected' : ''} value="${esc(f)}">${esc(tituloCase(f))}</option>`).join('')}</select>
<select class="inp pr-ordem" id="pr-ordem"><option value="">Ordem: nome (A–Z)</option><option value="p-" ${F.ordem === 'p-' ? 'selected' : ''}>Menor preço primeiro</option><option value="p+" ${F.ordem === 'p+' ? 'selected' : ''}>Maior preço primeiro</option>${souAdm ? `<option value="m-" ${F.ordem === 'm-' ? 'selected' : ''}>Menor margem primeiro</option><option value="m+" ${F.ordem === 'm+' ? 'selected' : ''}>Maior margem primeiro</option>` : ''}</select></div>
<div class="pr-f2"><label class="pr-sotem"><input type="checkbox" id="pr-parados" ${F.parados ? 'checked' : ''}> Mostrar produtos parados${nParados && !F.parados ? ` (${nParados})` : ''}</label>
${F.grupo || F.fab || F.loja || F.ordem || F.parados || F.busca ? '<button type="button" class="btn sec pr-limpa" id="pr-limpa">Limpar filtros</button>' : ''}</div>
<small style="color:var(--suave)">${nq(achados.length)} produto${achados.length === 1 ? '' : 's'}${atualizado ? ` · preços atualizados em ${new Date(atualizado).toLocaleDateString('pt-BR')}` : ''} · "Pouco" = pode acabar em poucos dias${!F.parados && nParados ? ` · ${nq(nParados)} parado${nParados === 1 ? '' : 's'} escondido${nParados === 1 ? '' : 's'} (sem estoque e sem venda no último ano)` : ''}</small>
</div>
<div class="card pad pr-lista">${mostra.map(linha).join('') || '<div class="vazio" style="padding:30px 0;text-align:center;color:var(--suave)">Nenhum produto encontrado. Tente outra palavra.</div>'}
${achados.length > mostra.length ? `<div style="text-align:center;margin-top:14px"><button class="btn sec" id="pr-mais">Mostrar mais (${nq(achados.length - mostra.length)} restantes)</button></div>` : ''}</div>`);
  const ir = (m) => { Object.assign(F, m); try { const { grupo, fab, loja, ordem, parados } = F; localStorage.setItem(chaveF, JSON.stringify({ grupo, fab, loja, ordem, parados })); } catch (e) {} render(); };
  $app.querySelectorAll('[data-pr-loja]').forEach((b) => (b.onclick = () => ir({ loja: b.dataset.prLoja, mais: 0 })));
  document.getElementById('pr-fab').onchange = (e) => ir({ fab: e.target.value, mais: 0 });
  const lp = document.getElementById('pr-limpa'); if (lp) lp.onclick = () => ir({ busca: '', grupo: '', fab: '', loja: '', ordem: '', parados: false, mais: 0 });
  const bu = document.getElementById('pr-busca'); let tm;
  bu.oninput = () => { clearTimeout(tm); tm = setTimeout(() => ir({ busca: bu.value, mais: 0 }), 250); };
  if (F.busca || window.innerWidth > 860) { bu.focus(); bu.setSelectionRange(bu.value.length, bu.value.length); }
  document.getElementById('pr-grupo').onchange = (e) => ir({ grupo: e.target.value, fab: '', mais: 0 });
  const mb = document.getElementById('pr-mais'); if (mb) mb.onclick = () => ir({ mais: F.mais + 1 });
  const ib = document.getElementById('pr-imp'); if (ib) ib.onclick = abrirImportPrecos;
  const po = document.getElementById('pr-ordem'); if (po) po.onchange = (e) => ir({ ordem: e.target.value, mais: 0 });
  document.getElementById('pr-parados').onchange = (e) => ir({ parados: e.target.checked, mais: 0 });
  $app.querySelectorAll('[data-pr-ed]').forEach((b) => (b.onclick = () => { S._prEd = S._prEd === b.dataset.prEd ? null : b.dataset.prEd; render(); }));
  const ed = document.getElementById('pr-ed'); if (ed) editaPreco(ed, lista.find((p) => p.codigo === S._prEd));
}
/* só o administrador: muda o preço ali mesmo e vê o histórico do produto */
async function editaPreco(box, p) {
  if (!p) return;
  const v = (n) => (n == null ? '' : Number(n).toFixed(2).replace('.', ','));
  box.innerHTML = `<div class="pr-edf"><label class="campo">Preço de venda (R$)<input class="inp" id="pr-ed-p" inputmode="decimal" value="${v(p.preco)}" placeholder="0,00"></label>
<label class="campo">A prazo (R$) <small style="font-weight:400;color:var(--suave)">opcional</small><input class="inp" id="pr-ed-z" inputmode="decimal" value="${v(p.preco_prazo)}" placeholder="—"></label>
${p.custo != null ? `<small id="pr-ed-m" class="pr-edm"></small>` : ''}
<div class="acoes"><button class="btn" id="pr-ed-ok">${ic('check', 18)} Salvar</button><button class="btn sec" id="pr-ed-x">Fechar</button></div></div>
<div class="pr-hist"><b>Histórico de preço</b><div id="pr-ed-h"><small style="color:var(--suave)">Carregando…</small></div></div>`;
  const ip = document.getElementById('pr-ed-p'), iz = document.getElementById('pr-ed-z'), ok = document.getElementById('pr-ed-ok');
  ip.focus(); ip.select();
  const em = document.getElementById('pr-ed-m');
  const mostraM = () => { if (!em) return; const n = num(ip.value); em.innerHTML = n > 0 ? `Custo ${brl(p.custo)} · margem com esse preço: <b class="${(n - p.custo) / n < 0.15 ? 'pr-sobe' : ''}">${nq(((n - p.custo) / n) * 100, 1)}%</b> · lucro ${brl(n - p.custo)} por ${esc(p.un || 'unidade')}` : `Custo ${brl(p.custo)}`; };
  const num = (t) => { t = String(t).trim(); if (!t) return null; const n = Number(t.replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN; };
  const salva = async () => { const np = num(ip.value), nz = num(iz.value);
    if (Number.isNaN(np) || Number.isNaN(nz)) { toast('Confira o valor digitado.'); return; }
    ok.disabled = true;
    try { const r = await q(sb.rpc('alterar_preco', { p_codigo: p.codigo, p_preco: np, p_prazo: nz }));
      if (r && r.mudou === false) toast('O preço já era esse.'); else toast(`Preço de ${tituloCase(p.nome)} salvo: ${np == null ? 'sem preço' : brl(np)}`, 3500);
      p.preco = np; p.preco_prazo = nz; render();
    } catch (e) { erro(e); ok.disabled = false; } };
  mostraM(); ip.oninput = mostraM;
  ok.onclick = salva; [ip, iz].forEach((el) => (el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); salva(); } if (e.key === 'Escape') { S._prEd = null; render(); } }));
  document.getElementById('pr-ed-x').onclick = () => { S._prEd = null; render(); };
  try {
    const [hs, pessoas] = await Promise.all([q(sb.from('precos_historico').select('*').eq('codigo', p.codigo).order('em', { ascending: false }).limit(50)), D.pessoas()]);
    const NOME = {}; pessoas.forEach((x) => { if (x.auth_id) NOME[x.auth_id] = x.nome; });
    const pr = (n) => (n == null ? '—' : brl(n));
    const h = document.getElementById('pr-ed-h'); if (!h) return;
    h.innerHTML = hs.length ? hs.map((x) => { const d = new Date(x.em), sobe = x.preco_antes != null && x.preco_depois != null ? Math.sign(x.preco_depois - x.preco_antes) : 0;
      return `<div class="pr-hl"><span>${d.toLocaleDateString('pt-BR')} <small>${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small></span>
<span>${x.preco_antes == null && x.prazo_antes == null ? `Primeiro preço: <b>${pr(x.preco_depois)}</b>` : `${pr(x.preco_antes)} → <b class="${sobe > 0 ? 'pr-sobe' : sobe < 0 ? 'pr-desce' : ''}">${pr(x.preco_depois)}</b>${sobe && x.preco_antes ? ` <small>(${sobe > 0 ? '+' : ''}${nq((x.preco_depois / x.preco_antes - 1) * 100, 1)}%)</small>` : ''}`}${x.prazo_depois != null || x.prazo_antes != null ? ` <small>· a prazo ${pr(x.prazo_antes)} → ${pr(x.prazo_depois)}</small>` : ''}</span>
<small>${x.origem === 'manual' ? 'à mão' : 'importação'}${x.autor && NOME[x.autor] ? ' · ' + esc(NOME[x.autor]) : ''}</small></div>`; }).join('') : '<small style="color:var(--suave)">Ainda sem mudanças registradas. A partir de agora, cada mudança de preço fica aqui.</small>';
  } catch (e) { const h = document.getElementById('pr-ed-h'); if (h) h.innerHTML = `<small>${esc(e.message || e)}</small>`; }
}
/* lê a lista de preços do Órix: acha a linha de títulos (código, descrição, preço) e as colunas pelo nome */
function precosDoArquivo(linhas) {
  const txt = (v) => semAcento(String(v == null ? '' : v).trim()).replace(/\s+/g, ' ');
  const QUAL = { // por ordem de preferência; custo e margem nunca entram
    codigo: [/^codigo$/, /^cod(igo)?[ ._]?(do )?produto$/, /^cod\.?$/, /^referencia$/],
    nome: [/^nome$/, /^descricao$/, /^produto$/, /^nome do produto$/, /^descricao[ _]?codigo$/, /^descri/],
    preco: [/^prec(o)?[ ._]?(de )?venda$/, /^preco$/, /^preco a vista$/, /^valor[ ._]?(de )?venda$/, /^venda$/],
    prazo: [/prazo/],
    un: [/^(un|und|unid|unidade)\.?$/],
    grupo: [/^nome[ _]grupo$/, /^grupo$/],
    fabricante: [/^nome[ _]fabricante$/, /^fabricante$/, /^marca$/],
    custo: [/^cust(o)?[ _]?final$/, /^custo$/, /^cust(o)?[ _]?medio$/, /^custo[ _]?unit/],
    barras: [/^cod(igo)?[ _]?(de )?barras?$/, /^ean$/, /^gtin$/] };
  let ih = -1, C = {};
  for (let i = 0; i < Math.min(linhas.length, 40) && ih < 0; i++) {
    const r = linhas[i], c = {};
    Object.entries(QUAL).forEach(([campo, rxs]) => { for (const rx of rxs) { const k = Object.keys(r).find((k) => rx.test(txt(r[k])) && (campo === 'custo' || !/cust|compra|margem|ult/.test(txt(r[k])))); if (k) { c[campo] = k; break; } } });
    if (c.codigo && c.nome && c.preco) { ih = i; C = c; C.outrosBarras = Object.keys(r).filter((k) => /^n[ _]?fabrica\d*$/.test(txt(r[k]))); }
  }
  if (ih < 0) throw new Error('Não achei as colunas de código, descrição e preço de venda neste arquivo. Confira se é o relatório de produtos do Órix.');
  const num = (v) => { if (v === '' || v == null) return null; if (typeof v === 'number') return Math.round(v * 100) / 100; const s = String(v).replace(/[^\d,.-]/g, ''); const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s); return isFinite(n) ? Math.round(n * 100) / 100 : null; };
  const pos = (v) => { const n = num(v); return n && n > 0 ? n : null; };
  const itens = [];
  for (const r of linhas.slice(ih + 1)) {
    const codigo = String(r[C.codigo] == null ? '' : r[C.codigo]).trim(), nome = String(r[C.nome] || '').replace(/\s*-\s*\d{3,}$/, '').trim();
    if (!codigo || !nome || !/\d/.test(codigo)) continue;
    itens.push({ codigo, nome, un: C.un ? String(r[C.un] || '').trim() || null : null, grupo: C.grupo ? String(r[C.grupo] || '').trim() || null : null,
      fabricante: C.fabricante ? String(r[C.fabricante] || '').trim() || null : null, preco: pos(r[C.preco]), preco_prazo: C.prazo ? pos(r[C.prazo]) : null, custo: C.custo ? pos(r[C.custo]) : null,
      barras: [...new Set([C.barras, ...(C.outrosBarras || [])].filter(Boolean).map((k) => String(r[k] || '').replace(/\D/g, '')).filter((b) => b.length >= 8))].join(' ') || null });
  }
  if (!itens.length) throw new Error('O arquivo não tem produtos depois da linha de títulos.');
  return itens;
}
function abrirImportPrecos() {
  const box = document.getElementById('pr-box'); if (!box) return;
  box.innerHTML = `<div class="card pad" style="margin-bottom:14px;display:flex;flex-direction:column;gap:12px;border:2px solid var(--g700)"><h2 style="font-size:22px">Importar lista de preços</h2>
<small style="color:var(--suave)">Relatório do Órix com todos os produtos e preços. Importar de novo substitui a lista: o que mudou de preço é atualizado, e o que não vier no arquivo sai da consulta.</small>
<label class="campo">Arquivo (.xlsx)<input class="inp" type="file" id="pri-arq" accept=".xlsx,.xls" style="padding-top:10px"></label>
<div id="pri-res"></div><div class="acoes"><button class="btn sec" id="pri-x">Cancelar</button></div></div>`;
  const res = document.getElementById('pri-res'), arq = document.getElementById('pri-arq'); document.getElementById('pri-x').onclick = () => (box.innerHTML = '');
  arq.onchange = async () => { const f = arq.files[0]; if (!f) return; res.innerHTML = '<p style="color:var(--suave)">Lendo o arquivo…</p>';
    try { const itens = precosDoArquivo(await lerXlsx(f)); const sim = await q(sb.rpc('importar_precos', { p_arquivo: f.name, p_itens: itens, p_simular: true }));
      const semPreco = itens.filter((i) => i.preco == null).length;
      res.innerHTML = `<div class="aviso" style="margin:0">${ic('info')}<div><b>${nq(sim.produtos)} produtos</b> · ${nq(sim.novos)} novos · ${nq(sim.alterados)} com preço mudado${sim.sairam ? ` · ${nq(sim.sairam)} saem da lista` : ''}${semPreco ? `<br>${nq(semPreco)} sem preço no arquivo` : ''}
<br><small>Exemplo: ${esc(itens[0].nome)} · ${itens[0].preco != null ? brl(itens[0].preco) : 'sem preço'}</small></div></div>
<div class="acoes" style="margin-top:10px"><button class="btn" id="pri-ok">${ic('check', 18)} Gravar lista de preços</button></div>`;
      const ok = document.getElementById('pri-ok'); ok.onclick = async () => { ok.disabled = true;
        try { await q(sb.rpc('importar_precos', { p_arquivo: f.name, p_itens: itens, p_simular: false })); S._prd = null; toast('Lista de preços importada.', 4000); render(); } catch (e) { erro(e); ok.disabled = false; } };
    } catch (e) { res.innerHTML = `<div class="aviso laranja" style="margin:0">${ic('info')}<div>${esc(e.message || String(e))}</div></div>`; } };
}
function param(n) { const m = location.hash.match(new RegExp('[?&]' + n + '=([^&]+)')); return m ? decodeURIComponent(m[1]) : null; }

/* ---------------- estrutura ---------------- */
function menu() {
  const me = S.me; const it = [];
  if (me.is_admin) it.push(['inicio', 'home', 'Início', 'Início'], ['painel', 'chart', 'Resumo de comissões', 'Resumo'], ['lancar', 'plus', 'Lançar comissões', 'Lançar'], ['fechamento', 'chart', 'Relatórios e fechamento', 'Fechamento'], ['metas', 'cal', 'Metas do ano', 'Metas'], ['tabela', 'coin', 'Tabela de comissão', 'Tabela'], ['geral', 'shop', 'Comissão geral', 'Geral'], ['pagar', 'coin', 'Comissões a pagar', 'A pagar'], ['importar', 'plus', 'Importação Órix', 'Importar'], ['faturamento', 'trend', 'Faturamento', 'Faturamento'], ['liquidado', 'check', 'Liquidado', 'Liquidado'], ['formas', 'coin', 'Formas de pagamento', 'Formas'], ['receber', 'cal', 'Contas a receber', 'Receber'], ['contas', 'coin', 'Contas a pagar', 'Pagar contas'], ['estoque', 'box', 'Estoque', 'Estoque'], ['projecao', 'trend', 'Projeção de compras', 'Projeção'], ['pessoas', 'users', 'Pessoas e permissões', 'Pessoas'], ['avisos', 'bell', 'Avisos', 'Avisos'], ['historico', 'clock', 'Histórico do sistema', 'Histórico'], ['backup', 'lock', 'Backup dos dados', 'Backup']);
  else if (me.is_financeiro) it.push(['inicio', 'home', 'Início', 'Início'], ['pagar', 'coin', 'Comissões a pagar', 'A pagar'], ['receber', 'cal', 'Contas a receber', 'Receber'], ['contas', 'coin', 'Contas a pagar', 'Pagar contas'], ['estoque', 'box', 'Estoque', 'Estoque'], ['projecao', 'trend', 'Projeção de compras', 'Projeção']);
  if (!me.is_admin && !me.is_financeiro && me.ativo) it.push(['inicio', 'home', 'Início', 'Início']); // equipe: o que tem para fazer hoje
  if (!me.is_admin && (me.is_vendedor || Number(me.pct_geral) > 0)) it.push(['meu', 'coin', 'Meu painel', 'Meu painel']);
  if (!me.is_admin && me.is_vendedor) it.push(['minhasvendas', 'trend', 'Minhas vendas', 'Vendas']);
  if (me.ativo) it.push(['orcamentos', 'edit', 'Orçamentos', 'Orçamentos'], ['precos', 'tag', 'Consulta de preços', 'Preços'], ['pedidos', 'plus', 'Pedidos de compra', 'Pedir'], ['transf', 'shop', 'Transferência entre lojas', 'Transferir'], ['tarefas', 'check', 'Tarefas do dia', 'Tarefas'], ['uso', 'target', 'Ranking de uso', 'Ranking'], ['sugestoes', 'bulb', NOME_SUG, 'Espantalho'], ['chat', 'chat', 'Mensagens', 'Mensagens']); // todo mundo
  if (me._ent && me._ent.so && !me._sim) return [['entregas', 'truck', 'Entregas', 'Entregas']]; // motorista da fábrica: só as entregas
  if (me.ativo && me._ent && !me._sim) it.push(['entregas', 'truck', 'Entregas', 'Entregas']);
  if (me._cta && !me._sim) it.push(['conta', 'coin', 'Conta do cliente', 'Conta']);
  if (me._cor && !me._sim) it.push(['correcoes', 'edit', 'Correções', 'Correções']);
  if (me._nf && !me._sim) it.push(['nfs', 'tag', 'NFs para precificar', 'NFs']);
  if (me.ativo && !me.is_admin) it.push(['recados', 'bell', 'Avisos', 'Avisos']);
  return me.soLeitura ? it.filter((x) => x[0] !== 'importar') : it; // somente leitura não importa
}
/* Áreas do sistema: cada tela pertence a uma. Área nova = uma linha em GRUPOS + as telas em GRUPO_DA. */
const GRUPOS = [['ini', 'home', 'Início'], ['com', 'coin', 'Comissões'], ['ven', 'trend', 'Vendas'], ['fin', 'cal', 'Financeiro'], ['est', 'box', 'Estoque'], ['eqp', 'target', 'Equipe'], ['msg', 'chat', 'Mensagens'], ['adm', 'users', 'Administração']];
const GRUPO_DA = { inicio: 'ini', painel: 'com', lancar: 'com', fechamento: 'com', metas: 'com', tabela: 'com', geral: 'com', pagar: 'com', meu: 'com', minhasvendas: 'ven', orcamentos: 'ven', entregas: 'ven', conta: 'ven', vendas: 'ven', importar: 'ven', faturamento: 'ven', liquidado: 'ven', formas: 'ven', receber: 'fin', contas: 'fin', estoque: 'est', projecao: 'est', pedidos: 'est', transf: 'est', nfs: 'est', correcoes: 'est', precos: 'est', tarefas: 'eqp', uso: 'eqp', sugestoes: 'eqp', recados: 'eqp', chat: 'msg', pessoas: 'adm', avisos: 'adm', historico: 'adm', backup: 'adm' };
const gruposMenu = (it) => GRUPOS.map(([id, i, l]) => ({ id, i, l, itens: it.filter((x) => (GRUPO_DA[x[0]] || 'com') === id) })).filter((g) => g.itens.length);
function gruposAbertos() { try { return new Set(JSON.parse(localStorage.getItem('menu-aberto') || '[]')); } catch (e) { return new Set(); } }
function salvaAbertos(s) { try { localStorage.setItem('menu-aberto', JSON.stringify([...s])); } catch (e) {} }
function abreLista(titulo, itens) {
  const w = document.createElement('div'); w.className = 'modal-fundo';
  w.innerHTML = `<div class="modal"><h2 style="font-size:24px;margin-bottom:8px">${esc(titulo)}</h2>${itens.map(([r, i, l]) => `<a href="#/${r}" class="lin" style="text-decoration:none;color:var(--madeira);font-weight:600">${ic(i)}<span class="t">${l}</span></a>`).join('')}<div class="acoes" style="justify-content:flex-end;margin-top:12px"><button class="btn sec" data-x>Fechar</button></div></div>`;
  document.body.appendChild(w); const fecha = () => w.remove();
  w.onclick = (ev) => { if (ev.target === w || ev.target.closest('[data-x]') || ev.target.closest('a')) fecha(); };
}
// somente leitura: trava tudo que grava; deixa navegar, filtrar, abrir detalhes, imprimir e baixar
const LIVRE = '#sim-sair, #mv-busca, [data-sf-f], #sf-xls, [data-esp-x], [data-tf-aba], [data-tf-d], [data-tf-hist], [data-sg-f], [data-uso], [data-hs-modo], [data-ac-vis], .mes-pick button, [role=tab], [data-vt], [data-vc], [data-vg], [data-itn], [data-excel], [data-copia], [data-lido], [data-rk], [data-aba], [data-sem], [data-ir], [data-aniv-x], [data-per], [data-u], [data-juros], [data-cp], [data-zap], [data-conta], [data-cpix], [data-forma], [data-dia], [id^=hs-], [id^=es-], [data-es-u], [data-es-m], [data-es-b], [data-es-ver], [data-es-por], [data-es-s], [data-es-volta], [id^=pr-], [data-pr-loja], #rc-vend, #rc-busca, #rc-mais, #rc-xls, #cp-cat, #cp-busca, #cp-mais, #cp-xls, #fp-excel, #imprimir, #v-ok, #v-limpa, #v-u, #v-c, #v-g, #sel-ano, #bk-ok';
function travaLeitura() {
  const trava = () => $app.querySelectorAll('main button, main input, main select, main textarea').forEach((el) => {
    if (el.matches(LIVRE) || el.closest('.mes-pick, .filtro-box')) return; el.disabled = true; el.title = 'Somente leitura'; });
  trava(); setTimeout(trava, 0); // telas que montam pedaços logo depois
  $app.querySelectorAll('main a[href="#/importar"]').forEach((a) => a.remove());
}
function rotaPadrao() { const m = menu(); return m.length ? m[0][0] : 'sem-acesso'; }
function shell(rota, html) {
  const it = menu(); const me = S.me; const ini = esc((me.nome || '?').trim().slice(0, 1).toUpperCase());
  const papel = me._papel || papelDe(me); const sim = !!me._sim; const rotaM = rota === 'semfin' ? 'formas' : rota;
  const link = ([r, i, l]) => `<a href="#/${r}" class="${r === rotaM ? 'on' : ''}"${r === rotaM ? ' aria-current="page"' : ''}>${ic(i)}<span>${l}</span></a>`;
  const gs = gruposMenu(it); const agrupar = it.length > 3; const ab = gruposAbertos();
  const ativo = (g) => g.itens.some((x) => x[0] === rotaM);
  // computador: áreas que abrem e fecham; a área da tela atual fica sempre aberta
  const side = agrupar ? gs.map((g) => { const on = ativo(g), open = on || ab.has(g.id);
    if (g.itens.length === 1) return `<a href="#/${g.itens[0][0]}" class="grp-solo${on ? ' on' : ''}"${on ? ' aria-current="page"' : ''} data-grp-solo="${g.id}">${ic(g.i)}<span>${g.l}</span></a>`;
    return `<div class="grp${open ? ' aberto' : ''}${on ? ' ativo' : ''}"><button type="button" class="grp-cab" data-grp="${g.id}" aria-expanded="${open}">${ic(g.i)}<span>${g.l}</span><span class="seta">${ic('down', 16)}</span></button><div class="grp-itens">${g.itens.map(link).join('')}</div></div>`; }).join('')
    : gs.map((g) => `<div class="rot">${g.l}</div>${g.itens.map(link).join('')}`).join('');
  // celular: um botão por área; área com várias telas abre a lista dela
  const mob = agrupar ? gs.filter((g) => g.id !== 'msg').map((g) => g.itens.length === 1
      ? `<a href="#/${g.itens[0][0]}" class="${ativo(g) ? 'on' : ''}"><span class="i">${ic(g.i, 22)}</span>${g.l}</a>`
      : `<a href="#" data-area="${g.id}" class="${ativo(g) ? 'on' : ''}"><span class="i">${ic(g.i, 22)}</span>${g.l}</a>`).join('')
    : it.map(([r, i, , c]) => `<a href="#/${r}" class="${r === rota ? 'on' : ''}"><span class="i">${ic(i, 22)}</span>${c}</a>`).join('');
  $app.innerHTML = `<div class="shell">
<header class="mtop"><a href="#/" class="mlogo"><img src="logo.png" alt="Rede do Campo · Trato Bom"></a>${marcaSilo()}<div style="display:flex;align-items:center;gap:6px">${sim ? '' : `<button class="icon-btn sino" data-sino aria-label="Notificações">${ic('bell', 22)}<i class="sino-n" hidden></i></button>`}<span class="avatar" title="${esc(me.nome)}">${ini}</span><button class="icon-btn" data-sair aria-label="Sair">${ic('logout')}</button></div></header>
<aside class="side"><div class="logo"><img src="logo.png" alt="Rede do Campo · Trato Bom"></div>${marcaSilo()}${sim ? '' : `<button type="button" class="sino sino-d" data-sino>${ic('bell')}<span>Notificações</span><i class="sino-n" hidden></i></button>`}<nav${agrupar ? ' class="agrupado"' : ''}>${side}</nav>
<div class="eu"><span class="avatar">${ini}</span><div class="nm">${esc(me.nome)}<small>${papel}</small></div><button class="icon-btn" data-sair aria-label="Sair" style="color:#B8D4B9">${ic('logout', 18)}</button></div></aside>
<main class="main">${sim ? `<div class="sim-faixa nao-print">${ic('eye', 18)}<span>Você está vendo o sistema como <b>${esc(me.nome)}</b> (${esc(papel)}). Nada pode ser alterado aqui.</span><button type="button" id="sim-sair">Voltar para mim</button></div>` : ''}<div class="wrap">${me.soLeitura && !sim && !['tarefas', 'semfin', 'chat', 'pedidos', 'transf', 'orcamentos', 'conta', 'correcoes', 'nfs', 'entregas', 'sugestoes'].includes(rota) ? `<div class="aviso nao-print" style="margin-bottom:14px">${ic('eye')}<div><b>Modo somente leitura.</b> Você vê tudo, mas não consegue alterar nada.</div></div>` : ''}${faixaAniversario()}<div id="tf-aviso"></div>${!sim && !['meu', 'painel', 'inicio', 'ver', 'chat'].includes(rota) && localStorage.getItem('esp-ola-' + me.id) !== hojeISO() ? saudacaoEsp(me, { fechar: true }) : ''}${html}</div></main>
${it.length > 1 ? `<nav class="mnav" aria-label="Menu">${mob}</nav>` : ''}${sim || rota === 'chat' || !me.ativo || (me._ent && me._ent.so) ? '' : `<a href="#/chat" class="ch-fab nao-print" aria-label="Mensagens" title="Mensagens">${ic('chat', 28)}</a>`}</div>`;
  $app.querySelectorAll('[data-sair]').forEach((b) => (b.onclick = async () => { if (S.eu) return sairVerComo(); try { await Promise.race([sb.rpc('presenca_online', { p_sair: true }), new Promise((r) => setTimeout(r, 1500))]); } catch (e) {} await sb.auth.signOut(); }));
  const ss = document.getElementById('sim-sair'); if (ss) ss.onclick = sairVerComo;
  if (!sim) ligaSino(); sinalOnline();
  avisoTarefas(rota); avisoChat();
  const ex = $app.querySelector('[data-esp-x]'); if (ex) ex.onclick = () => { localStorage.setItem('esp-ola-' + me.id, hojeISO()); ex.closest('.esp-ola').remove(); };
  if (me.soLeitura && (sim || !['tarefas', 'semfin', 'chat', 'pedidos', 'transf', 'orcamentos', 'conta', 'correcoes', 'nfs', 'entregas', 'sugestoes'].includes(rota))) travaLeitura();
  const fx = $app.querySelector('[data-aniv-x]'); if (fx) fx.onclick = () => { const f = fx.closest('[data-aniv]'); try { localStorage.setItem('aniv-visto', f.dataset.aniv); } catch (e) {} f.remove(); };
  $app.querySelectorAll('[data-grp]').forEach((b) => (b.onclick = () => {
    const box = b.parentElement; if (box.classList.contains('ativo')) return; // a área da tela atual não fecha
    const open = !box.classList.contains('aberto'); box.classList.toggle('aberto', open); b.setAttribute('aria-expanded', String(open));
    const s = gruposAbertos(); open ? s.add(b.dataset.grp) : s.delete(b.dataset.grp); salvaAbertos(s); }));
  $app.querySelectorAll('[data-area]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); const g = gs.find((x) => x.id === a.dataset.area); abreLista(g.l, g.itens); }));
}
function topo(t, sub, extra = '', comMes = true) {
  const curto = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  const [y] = S.mes.split('-').map(Number);
  const sel = comMes ? `<div class="mes-pick" id="mes-pick">
<button type="button" class="mes-seta" data-mes-delta="-1" aria-label="Mês anterior">‹</button>
<button type="button" class="mes-atual" id="mes-abrir" aria-haspopup="true" aria-expanded="false">${mesLabel(S.mes)}</button>
<button type="button" class="mes-seta" data-mes-delta="1" aria-label="Próximo mês">›</button>
<div class="mes-pop" id="mes-pop" hidden>
<div class="mes-ano"><button type="button" data-ano="-1" aria-label="Ano anterior">‹</button><b id="mes-ano-txt">${y}</b><button type="button" data-ano="1" aria-label="Próximo ano">›</button></div>
<div class="mes-grade">${curto.map((m, i) => `<button type="button" data-mes-num="${i + 1}">${m}</button>`).join('')}</div>
</div></div>` : '';
  return `<div class="topo"><div><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="acoes">${sel}${extra}</div></div>`;
}
function ligaMes() {
  const box = document.getElementById('mes-pick'); if (!box) return;
  const pop = document.getElementById('mes-pop'), abrir = document.getElementById('mes-abrir'), anoTxt = document.getElementById('mes-ano-txt');
  let ano = Number(S.mes.slice(0, 4));
  const pinta = () => { anoTxt.textContent = ano; box.querySelectorAll('[data-mes-num]').forEach((b) => {
    const m = `${ano}-${String(b.dataset.mesNum).padStart(2, '0')}-01`; b.classList.toggle('on', m === S.mes); b.classList.toggle('hoje', m === mesAtual()); }); };
  box.querySelectorAll('[data-mes-delta]').forEach((b) => (b.onclick = () => setMes(addMes(S.mes, Number(b.dataset.mesDelta)))));
  abrir.onclick = (e) => { e.stopPropagation(); const fechado = pop.hidden; pop.hidden = !fechado; abrir.setAttribute('aria-expanded', String(fechado)); ano = Number(S.mes.slice(0, 4)); pinta(); };
  box.querySelectorAll('[data-ano]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); ano += Number(b.dataset.ano); pinta(); }));
  box.querySelectorAll('[data-mes-num]').forEach((b) => (b.onclick = () => setMes(`${ano}-${String(b.dataset.mesNum).padStart(2, '0')}-01`)));
  document.addEventListener('click', (e) => { if (!box.contains(e.target)) { pop.hidden = true; abrir.setAttribute('aria-expanded', 'false'); } }, { once: true });
}
const statusChip = (m) => (m.status === 'fechado' ? `<span class="chip cinza">${ic('lock', 13)} Fechado</span>` : '<span class="chip al">Em aberto</span>');

/* ---------------- telas ---------------- */
/* Nome do sistema (SILO) ao lado ou embaixo da logo: o O tem o sol e os morros da Rede do Campo. A cor vem do texto em volta. */
let nSilo = 0;
const marcaSilo = () => { const i = 'silo-o' + (++nSilo); return `<span class="silo-m" role="img" aria-label="SILO">SIL<svg viewBox="0 0 100 100" aria-hidden="true"><clipPath id="${i}"><circle cx="50" cy="50" r="43"/></clipPath><g clip-path="url(#${i})"><circle cx="52" cy="46" r="22" fill="#F1D016"/><path d="M0 62Q30 42 100 66V100H0Z" fill="#B9C82C"/><path d="M0 84Q50 52 100 66V100H0Z" fill="#2E9E3E"/></g><circle cx="50" cy="50" r="43" fill="none" stroke="currentColor" stroke-width="13"/></svg></span>`; };
async function vLogin(modo) {
  const rec = modo === 'recuperar'; const cad = modo === 'cadastro';
  $app.innerHTML = `<div class="login">
<section class="login-hero"><div class="txt"><small>Sistema interno · SILO</small><h2>Controle, facilidade e resultado.</h2><p>Toda a operação das lojas em um só lugar, no computador ou no celular.</p></div>
<svg width="100%" height="160" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true"><circle cx="250" cy="70" r="34" fill="#F1D016"/><path d="M0 78 C90 48 190 46 300 72 L400 96 L400 120 L0 120 Z" fill="#B9C82C"/><path d="M60 120 C150 70 260 52 400 70 L400 120 Z" fill="#2E9E3E"/><path d="M180 120 C260 92 330 86 400 92 L400 120 Z" fill="#0E6B34"/></svg></section>
<section class="login-form"><div class="box"><img src="logo.png" alt="Rede do Campo · Trato Bom">${marcaSilo()}<p class="silo-sig">Sistema Integrado das Lojas e Operação</p>
<form class="card pad" id="f" style="display:flex;flex-direction:column;gap:14px;padding:28px">
<h1 style="font-size:30px">${rec ? 'Criar nova senha' : cad ? 'Primeiro acesso' : 'Entrar'}</h1>
${cad ? '<p style="margin:0;color:var(--suave);font-size:14px">Use o e-mail e o código que o administrador mandou no convite, e crie a sua senha.</p>' : ''}
${rec ? '' : '<label class="campo">E-mail<input class="inp" type="email" name="email" autocomplete="username" required></label>'}
${cad ? '<label class="campo">Código de convite<input class="inp" name="codigo" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" placeholder="ex.: ABCD-2345" required><small style="font-weight:400;color:var(--suave)">Está na mensagem de convite que o administrador mandou.</small></label>' : ''}
<label class="campo">${rec || cad ? 'Crie uma senha (mínimo 8 caracteres)' : 'Senha'}<input class="inp" type="password" name="senha" autocomplete="${rec || cad ? 'new-password' : 'current-password'}" minlength="${rec || cad ? 8 : 1}" required></label>
${cad ? '<label class="campo">Repita a senha<input class="inp" type="password" name="senha2" autocomplete="new-password" minlength="8" required></label>' : ''}
<button class="btn" type="submit" style="min-height:50px;font-size:17px">${rec ? 'Salvar senha' : cad ? 'Criar minha conta' : 'Entrar'}</button>
${rec || cad ? '' : '<button class="btn sec" type="button" id="esqueci">Esqueci minha senha</button><button class="btn sec" type="button" id="primeiro">Primeiro acesso? Criar minha senha</button>'}
${cad ? '<button class="btn sec" type="button" id="voltar">Já tenho conta: entrar</button>' : ''}
<p id="msg" style="margin:0;font-size:14px;color:var(--alerta-fg)"></p></form></div></section></div>`;
  const f = document.getElementById('f'), msg = document.getElementById('msg');
  f.onsubmit = async (e) => {
    e.preventDefault(); msg.textContent = ''; const fd = new FormData(f);
    if (rec) { const { error } = await sb.auth.updateUser({ password: fd.get('senha') }); if (error) msg.textContent = error.message; else { toast('Senha salva!'); location.hash = '#/'; boot(); } return; }
    if (cad) {
      if (fd.get('senha') !== fd.get('senha2')) { msg.textContent = 'As senhas não são iguais.'; return; }
      const { data, error } = await sb.auth.signUp({ email: String(fd.get('email')).trim().toLowerCase(), password: fd.get('senha'), options: { data: { codigo: String(fd.get('codigo') || '').trim() } } });
      if (error) { msg.textContent = /database error|EMAIL_NAO_CADASTRADO|CONVITE_INVALIDO|saving new user/i.test(error.message) ? 'O e-mail ou o código de convite não confere. Confira a mensagem de convite ou peça um código novo ao administrador.' : /registered|already/i.test(error.message) ? 'Este e-mail já tem conta. Use "Entrar" ou "Esqueci minha senha".' : error.message; return; }
      if (!data.session) { msg.style.color = 'var(--g700)'; msg.textContent = 'Conta criada! Confira seu e-mail para confirmar e depois entre.'; }
      return;
    }
    const { error } = await sb.auth.signInWithPassword({ email: String(fd.get('email')).trim(), password: fd.get('senha') });
    if (error) msg.textContent = 'E-mail ou senha incorretos.';
  };
  const pa = document.getElementById('primeiro'); if (pa) pa.onclick = () => vLogin('cadastro');
  const vo = document.getElementById('voltar'); if (vo) vo.onclick = () => vLogin();
  const es = document.getElementById('esqueci');
  if (S.linkErro) msg.textContent = S.linkErro;
  if (es) es.onclick = async () => {
    const email = String(new FormData(f).get('email') || '').trim();
    if (!email) { msg.textContent = 'Digite seu e-mail acima e clique de novo.'; return; }
    if (es.disabled) return;
    S.linkErro = null;
    es.disabled = true; es.textContent = 'Enviando…'; msg.textContent = '';
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    const espera = error && /(\d+)\s*seconds?/i.exec(error.message);
    if (error && !espera && !/rate|limit/i.test(error.message)) { msg.style.color = ''; msg.textContent = 'Não foi possível enviar agora: ' + error.message; es.disabled = false; es.textContent = 'Esqueci minha senha'; return; }
    msg.style.color = 'var(--g700)';
    msg.textContent = error ? 'O link já foi enviado há pouco. Confira seu e-mail (e o spam) e use só o e-mail mais recente.' : 'Pronto! Se o e-mail estiver cadastrado, chega um link para criar nova senha. Abra só o e-mail mais recente (veja também o spam). Pedir de novo cancela o link anterior.';
    let t = espera ? Number(espera[1]) : 60;
    const tick = () => { if (!document.body.contains(es)) return; if (t <= 0) { es.disabled = false; es.textContent = 'Esqueci minha senha'; return; } es.textContent = 'Pedir de novo em ' + t + 's'; t--; setTimeout(tick, 1000); };
    tick();
  };
}

async function carregarMes(mes, comHist = true) {
  await D.unidades();
  const prev = [addMes(mes, -1), addMes(mes, -2), addMes(mes, -3)];
  const [pessoas, lanc, m, metasLoja, geral, hist, resumo, imps] = await Promise.all([D.pessoas(), D.lanc(mes), D.mes(mes), D.metasLoja(mes), D.geral(mes), comHist ? D.lancMeses(prev) : [], D.resumo(mes).catch(() => []),
    S.me.is_admin ? q(sb.from('importacoes').select('unidade,em,periodo').eq('mes', mes).eq('tipo', 'faturado').order('em', { ascending: false })).catch(() => []) : []]);
  const R = {}; resumo.forEach((r) => (R[r.unidade] = r)); const IMP = {}; imps.forEach((i) => { if (!IMP[i.unidade]) IMP[i.unidade] = i; });
  const L = {}; lanc.forEach((l) => (L[l.pessoa] = l));
  const vend = pessoas.filter((p) => p.is_vendedor && ativoNoMes(p, mes));
  const porUnid = {}; S.unidades.forEach((u) => (porUnid[u.id] = vend.filter((p) => p.unidade === u.id)));
  const ML = {}; metasLoja.forEach((x) => (ML[x.unidade] = Number(x.valor)));
  const tot = (lista) => lista.reduce((a, p) => { const l = L[p.id]; if (l) { a.meta += Number(l.meta) || 0; a.vend += Number(l.vendido) || 0; a.com += Number(l.comissao) || 0; a.n++; } return a; }, { meta: 0, vend: 0, com: 0, n: 0 });
  // total vendido NA LOJA: com importação do Órix vem das notas da loja; sem importação, soma dos vendedores da unidade
  const vendLoja = (u) => (IMP[u] && R[u] ? Number(R[u].vendido) : tot(porUnid[u] || []).vend);
  return { pessoas, L, m, ML, geral, vend, porUnid, tot, med: medias(hist, mes), R, IMP, vendLoja };
}

// Bloco "à vista × a prazo + tabela por forma" (usado no Painel e em Vendas › Formas de pagamento)
function blocoFormas({ T, Q, rotulo, extraEsq = '', dev = null }) {
  const tot = Object.values(T).reduce((a, x) => a + x, 0), notas = Object.values(Q).reduce((a, x) => a + x, 0);
  const prazo = somaPrazo(T), vista = tot - prazo, pc = (v) => (tot ? Math.round((v / tot) * 1000) / 10 : 0), pcTxtF = (v) => String(pc(v)).replace('.', ',') + '%';
  const vistaF = Object.keys(T).filter((f) => !ePrazo(f) && Q[f]).sort((a, b) => T[b] - T[a]);
  const max = Math.max(1, ...Object.values(T)), tk = (f) => brl(T[f] / Q[f]);
  const linha = (f) => `<div class="vh-l" data-forma="${esc(f)}" title="Ver só ${esc(f)}"><span class="vh-f"><i style="background:${corForma(f)}"></i>${esc(f)}</span><span class="vh-b"><i style="width:${Math.max(2, (T[f] / max) * 100)}%;background:${corForma(f)}"></i></span><b class="vh-v">${brl(T[f])}</b><span class="vh-p">${pcTxtF(T[f])}</span><span class="vh-n">${Q[f]}</span><span class="vh-t">${tk(f)}</span>
<small class="vh-m">${pcTxtF(T[f])} · ${Q[f]} nota${Q[f] > 1 ? 's' : ''} · ticket ${tk(f)}</small></div>`;
  return `<div class="vh-grid"><div class="vh-esq">
<small class="vh-rot">${rotulo}</small><div class="vh-total">${brl(tot)}</div><small class="vh-sub">${notas} nota${notas > 1 ? 's' : ''} · ticket médio ${brl(tot / (notas || 1))}</small>
<div class="vh-split" role="img" aria-label="À vista ${pcTxtF(vista)}, a prazo ${pcTxtF(prazo)}">${vista > 0 ? `<i style="flex:${vista};background:${COR_VISTA}"></i>` : ''}${prazo > 0 ? `<i style="flex:${prazo};background:${COR_PRAZO}"></i>` : ''}</div>
<div class="vh-vp"><div><b style="color:var(--g700)">À vista · ${pcTxtF(vista)}</b><strong>${brl(vista)}</strong><small>entrou no caixa</small></div><div style="text-align:right"><b style="color:var(--alerta-fg)">A prazo · ${pcTxtF(prazo)}</b><strong>${brl(prazo)}</strong><small>a receber</small></div></div>
${extraEsq}</div>
<div class="vh-dir"><div class="vh-l vh-h"><span class="vh-f">Forma</span><span class="vh-b"></span><span class="vh-v">Valor</span><span class="vh-p">%</span><span class="vh-n">Notas</span><span class="vh-t">Ticket médio</span></div>
${vistaF.length ? `<div class="vh-g" style="color:var(--g700)">À vista</div>${vistaF.map(linha).join('')}` : ''}
${prazo > 0 ? `<div class="vh-g vh-gp" style="color:var(--alerta-fg)">A prazo</div>${FORMAS_PRAZO.filter((f) => Q[f]).map(linha).join('')}` : ''}
${dev && dev.n ? `<div class="vh-g vh-gd">Devoluções</div><div class="vh-l vh-dev" title="Notas de devolução do faturamento importado, no mesmo período"><span class="vh-f"><i style="background:#B23B3B"></i>Devoluções</span><span class="vh-b"><i style="width:${Math.max(2, (Math.abs(dev.v) / max) * 100)}%;background:#B23B3B"></i></span><b class="vh-v">${brl(dev.v)}</b><span class="vh-p">${pcTxtF(Math.abs(dev.v))}</span><span class="vh-n">${dev.n}</span><span class="vh-t"></span>
<small class="vh-m">${dev.n} nota${dev.n > 1 ? 's' : ''} de devolução</small></div>
<div class="vh-l vh-liq"><span class="vh-f"><b>Líquido</b></span><span class="vh-b"><small>vendido − devoluções</small></span><b class="vh-v">${brl(tot + dev.v)}</b><span class="vh-p"></span><span class="vh-n"></span><span class="vh-t"></span></div>` : ''}</div></div>`;
}
// Painel: card "Vendas de hoje" (último dia importado do mês, do relatório de formas de pagamento do Órix)
const COR_VISTA = '#2E6B33', COR_PRAZO = '#D08A36';
async function cardFormasDia() {
  let rs = [];
  for (let de = 0; ; de += 1000) { const pg = await q(sb.from('vendas_pagto').select('data,forma,valor').eq('mes', S.mes).range(de, de + 999)).catch(() => []); rs = rs.concat(pg); if (pg.length < 1000) break; }
  rs = rs.filter((x) => x.forma !== SEM_FIN);
  if (!rs.length) return '';
  const dia = rs.map((x) => x.data).sort().pop(), hoje = hojeISO(), ontem = addDiaISO(hoje, -1);
  const T = {}, Q = {}; let tot = 0, totM = 0;
  rs.forEach((x) => { const v = Number(x.valor); totM += v; if (x.data !== dia) return; T[x.forma] = (T[x.forma] || 0) + v; Q[x.forma] = (Q[x.forma] || 0) + 1; tot += v; });
  const semana = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'][new Date(dia + 'T12:00:00').getDay()];
  const rot = dia === hoje ? 'Hoje' : dia === ontem ? 'Ontem' : 'Dia ' + dataBR(dia).slice(0, 5);
  return `<div class="card pad vh" style="margin-bottom:18px">
<div class="vh-cab"><h2 style="font-size:24px">${dia === hoje ? 'Vendas de hoje' : 'Vendas do dia'}</h2><small>${semana}, ${dataBR(dia)}${dia !== hoje ? ' · último dia importado' : ''} · dados do Órix</small></div><!--sinc-->
${blocoFormas({ T, Q, rotulo: rot, extraEsq: `<div class="vh-mes">No mês até agora: <b>${brl(totM)}</b> · ${dia === hoje ? 'hoje' : dataBR(dia).slice(0, 5)} = ${totM ? Math.round((tot / totM) * 100) : 0}%</div>` })}
<div class="vh-rodape"><a href="#/formas" data-ir-formas>Ver por dia, mês e vendedor →</a></div></div>`;
}
/* ---------------- Início: o que precisa de atenção hoje ----------------
   Administrador, quem só visualiza (Ismael: só a loja dele) e financeiro. Cada cartão só
   aparece quando tem algo para resolver, com o link para resolver. Embaixo, o resumo das vendas. */
/* Próximas tarefas (amanhã até 7 dias): linha discreta, separada das de hoje */
function cartaoProximas(fut, hoje) {
  if (!fut.length) return '';
  fut = fut.slice().sort((a, b) => (a.data < b.data ? -1 : 1));
  const dia = (d) => (d === addDiaISO(hoje, 1) ? 'amanhã' : dataCurta(d));
  return cartaoAt({ e: '🗓️', tit: 'Próximas tarefas', val: `${fut.length} nos próximos dias`, sub: fut.slice(0, 2).map((x) => `${dia(x.data)}: ${esc(x.titulo)}`).join(' · ') + (fut.length > 2 ? ` · e mais ${fut.length - 2}` : ''), href: '#/tarefas', nivel: 'leve', lbl: 'Ver' });
}
function cartaoAt({ e, tit, val, sub, linhas, nota, href, nivel = 'sol', lbl = 'Ver' }) {
  // uma linha por assunto, no estilo da lista do Top 5 / aniversários
  return `<a class="at-r${nivel === 'al' ? ' urg' : nivel === 'leve' ? ' leve' : ''}" href="${href}"><span class="at-e">${e}</span><div class="at-t"><b>${tit}</b>${sub ? `<small>${sub}</small>` : ''}${linhas ? `<small class="at-l">${linhas}</small>` : ''}${nota ? `<small class="at-n">${nota}</small>` : ''}</div><div class="at-v">${val || ''}</div><span class="at-ir">${lbl} →</span></a>`;
}
/* Hora da última conferência com o Órix que deu certo, por loja (vale mesmo sem venda nova). Só no mês atual. */
const quandoSinc = (em) => `${em.toLocaleDateString('pt-BR')} às ${em.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
async function buscarSinc(lojas) {
  if (S.mes.slice(0, 7) !== hojeISO().slice(0, 7)) return [];
  const r = await q(sb.rpc('ultima_sinc')).catch(() => []);
  // última vez em que deveria ter atualizado: a cada 15 min, das 7h às 19h, de segunda a sábado
  const agora = new Date(), dev = new Date(agora);
  if (agora.getDay() === 0 || agora.getHours() < 7) { do dev.setDate(dev.getDate() - 1); while (dev.getDay() === 0); dev.setHours(19, 0, 0, 0); }
  else if (agora.getHours() >= 19) dev.setHours(19, 0, 0, 0);
  const abriu = new Date(dev); abriu.setHours(7, 0, 0, 0);
  return r.filter((x) => lojas.includes(x.unidade)).map((x) => { const em = new Date(x.em); return { u: x.unidade, em, parou: dev - em > 40 * 60000 && dev - abriu > 40 * 60000 }; }).sort((a, z) => a.em - z.em);
}
async function linhaSinc(lojas) {
  const L = await buscarSinc(lojas); if (!L.length) return '';
  const ruins = L.filter((x) => x.parou);
  if (!ruins.length) return `<div class="sinc nao-print"><i></i><span>Atualizado em <b>${quandoSinc(L[0].em)}</b></span></div>`;
  return `<div class="sinc parou nao-print"><i></i><span>${ruins.length < L.length ? `<b>${esc(curtoUnid(ruins[0].u))}</b>: sem` : 'Sem'} atualizar desde <b>${quandoSinc(ruins[0].em)}</b></span></div>`;
}
async function vInicio() {
  if (!S.me.is_admin && !S.me.is_financeiro) return vInicioEquipe();
  await D.unidades();
  const me = S.me, hoje = hojeISO(), sim = !!me._sim, soFin = !me.is_admin && me.is_financeiro;
  const minhaLoja = me.soLeitura && me.unidade ? me.unidade : null;
  const lojas = S.unidades.filter((u) => !minhaLoja || u.id === minhaLoja);
  let [ld, at, fa, chatN, minhas, d, formasDia, folgasHj, sinc] = await Promise.all([cardLojasDia(),
    q(sb.rpc('inicio_atencao', { p_unidade: null })).catch((e) => { console.error(e); return {}; }),
    faixaAvisos(me), sim ? 0 : q(sb.rpc('chat_nao_lidas')).catch(() => 0),
    q(sb.from('tarefas').select('id,data,titulo').eq('responsavel', me.id).eq('excluida', false).eq('aprovacao', 'aprovada').eq('status', 'aberta').lte('data', addDiaISO(hoje, 7)).gte('data', addDiaISO(hoje, -14)).order('data')).catch(() => []),
    soFin ? null : carregarMes(S.mes), soFin ? '' : cardFormasDia(),
    q(sb.from('tarefa_folgas').select('pessoa,obs,pessoas!tarefa_folgas_pessoa_fkey(nome,unidade)').eq('data', hoje)).catch(() => []), soFin ? '' : linhaSinc(lojas.map((u) => u.id))]);
  const C = [], n = (x) => Number(x) || 0, s = (k, um, v) => `${k} ${k === 1 ? um : v}`;
  // tarefas
  const tf = at.tarefas || {}, futuras = minhas.filter((t) => t.data > hoje); minhas = minhas.filter((t) => t.data <= hoje); const minhasAtr = minhas.filter((t) => t.data < hoje).length;
  if (minhas.length) C.push(cartaoAt({ e: '📋', tit: 'Suas tarefas', val: s(minhas.length, 'pendente', 'pendentes'), sub: minhasAtr ? `${minhasAtr} de dias anteriores` : 'para hoje', href: '#/tarefas', nivel: minhasAtr ? 'al' : 'sol' }));
  if (futuras.length) C.push(cartaoProximas(futuras, hoje));
  const fgs = folgasHj.filter((f) => f.pessoas && (!minhaLoja || f.pessoas.unidade === minhaLoja));
  if (fgs.length) C.push(cartaoAt({ e: '🌴', tit: 'De folga hoje', val: `${fgs.length} pessoa${fgs.length > 1 ? 's' : ''}`, sub: fgs.map((f) => esc(f.pessoas.nome.split(' ')[0]) + (lojas.length > 1 && !minhaLoja ? ' (' + esc(curtoUnid(f.pessoas.unidade)) + ')' : '')).join(', '), href: '#/tarefas', nivel: 'leve', lbl: 'Ver' }));
  if (n(tf.atrasadas) || n(tf.pendentes_aprov)) C.push(cartaoAt({ e: '👥', tit: 'Tarefas da equipe', val: n(tf.atrasadas) ? s(n(tf.atrasadas), 'atrasada', 'atrasadas') : s(n(tf.pendentes_aprov), 'para aprovar', 'para aprovar'),
    sub: [n(tf.atrasadas) && n(tf.pendentes_aprov) ? `${n(tf.pendentes_aprov)} esperando aprovação` : '', n(tf.hoje_abertas) ? `${n(tf.hoje_abertas)} abertas hoje` : ''].filter(Boolean).join(' · '), href: '#/tarefas', nivel: n(tf.atrasadas) ? 'al' : 'sol' }));
  // contas a pagar
  const pg = at.pagar || {};
  if (n(pg.venc_n) || n(pg.hoje_n) || n(pg.amanha_n)) C.push(cartaoAt({ e: '💸', tit: 'Contas a pagar', val: n(pg.hoje_n) ? `${brl(pg.hoje_v)} hoje` : n(pg.venc_n) ? `${brl(pg.venc_v)} vencidas` : `${brl(pg.amanha_v)} amanhã`,
    sub: [n(pg.venc_n) ? `Vencidas no mês: ${brl(pg.venc_v)}` : '', n(pg.amanha_n) ? `Amanhã: ${brl(pg.amanha_v)}` : '', n(pg.semana_n) ? `Próx. 7 dias: ${brl(pg.semana_v)}` : ''].filter(Boolean).join(' · '),
    nota: n(pg.antigas_n) ? `+ ${n(pg.antigas_n)} antigas (mais de 30 dias) em aberto: conferir se já foram pagas` : '', href: '#/contas', nivel: n(pg.venc_n) || n(pg.hoje_n) ? 'al' : 'sol' }));
  // contas a receber
  const rc = at.receber || {};
  if (n(rc.n)) C.push(cartaoAt({ e: '💰', tit: 'Contas a receber vencidas', val: brl(rc.v), sub: `${s(n(rc.clientes), 'cliente', 'clientes')} · vencidas no último mês`, href: '#/receber', nivel: 'sol', lbl: 'Cobrar' }));
  // notas sem financeiro
  const sf = at.semfin || {};
  if (n(sf.n)) C.push(cartaoAt({ e: '🧾', tit: 'Notas "Sem financeiro"', val: s(n(sf.n), 'para conferir', 'para conferir'), sub: `${brl(sf.v)} sem nada a receber`, href: '#/semfin', nivel: 'sol', lbl: 'Conferir' }));
  // estoque
  const es = Array.isArray(at.estoque) ? at.estoque : [];
  if (es.length) { const fal = es.filter((x) => x.sit === 'falta').length;
    C.push(cartaoAt({ e: '📦', tit: 'Estoque acabando', val: `${es.length} produto${es.length > 1 ? 's' : ''}`, sub: `Vendem bem, ${fal} em falta e sem compra a caminho · ex.: ${es.slice(0, 2).map((x) => esc(x.nome.toLowerCase())).join(', ')}`, href: '#/projecao', nivel: fal ? 'al' : 'sol', lbl: 'Ver compras' })); }
  // importação do Órix atrasada
  const im = at.importacao || {};
  lojas.forEach((u) => { const em = im[u.id]; const h = em ? (Date.now() - new Date(em)) / 36e5 : Infinity;
    if (!soFin && h > 30) C.push(cartaoAt({ e: '🔄', tit: `Faturamento de ${curtoUnid(u.id)}`, val: em ? `Importado há ${Math.floor(h / 24)} dia${Math.floor(h / 24) > 1 ? 's' : ''}` : 'Nunca importado', sub: em ? `Última: ${new Date(em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · números podem estar desatualizados` : '', href: '#/importar', nivel: h > 72 ? 'al' : 'sol', lbl: me.soLeitura ? 'Ver' : 'Importar' })); });
  // espantalho e mensagens
  if (n(at.sugestoes)) C.push(cartaoAt({ e: '🌾', tit: 'Pergunte ao Espantalho', val: s(n(at.sugestoes), 'sugestão nova', 'sugestões novas'), sub: 'Esperando resposta', href: '#/sugestoes', nivel: 'sol', lbl: 'Responder' }));
  if (n(chatN)) C.push(cartaoAt({ e: '💬', tit: 'Mensagens', val: s(n(chatN), 'não lida', 'não lidas'), href: '#/chat', nivel: 'sol', lbl: 'Abrir' }));
  const bk = me.is_admin && !me.soLeitura ? avisoBackup() : '';
  const atencao = `<div class="card pad at-box"><div class="at-cab"><h2>⚠️ Precisa de atenção</h2><small>${minhaLoja ? curtoUnid(minhaLoja) + ' · ' : ''}${new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }).replace(/^./, (c) => c.toUpperCase())}</small></div>
${C.length ? `<div class="at-lista">${C.join('')}</div>` : '<div class="at-ok">✅ <b>Tudo em dia!</b> Nada pendente por aqui.</div>'}</div>${bk}`;
  const minhaMeta = soFin && me.is_vendedor && !me.sem_comissao ? await blocoVendedor(me, sim) : '';
  // resumo das vendas por loja (sem financeiro só)
  let vendas = '';
  if (d) { const dias = (() => { const x = new Date(S.mes + 'T12:00:00'), fim = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); const hj = new Date(); return S.mes.slice(0, 7) === hoje.slice(0, 7) ? Math.max(1, fim - hj.getDate() + 1) : 0; })();
    vendas = `<div class="card pad" style="margin-bottom:18px"><div class="at-cab"><h2>Vendas de ${mesLabel(S.mes)}</h2><a href="#/painel" class="at-mais">Resumo de comissões →</a></div>${sinc}<div class="vd-grid">${lojas.map((u) => {
      const sv = d.vendLoja(u.id), t = d.tot(d.porUnid[u.id] || []), ml = d.ML[u.id] != null ? d.ML[u.id] : t.meta, p = pctN(sv, ml), falta = Math.max(0, (ml || 0) - sv);
      return `<div class="vd-l"><div class="vd-cab"><b>${esc(curtoUnid(u.id))}</b>${chipPct(p)}</div><div class="vd-v">${brl(sv)}</div><small>${ml ? `de ${brl(ml)} da meta` : 'meta da loja não definida'}</small>${barra(p)}
<small>${ml ? (falta ? `Faltam <b>${brl(falta)}</b>${dias ? ` · ${brl(falta / dias)} por dia até o fim do mês` : ''}` : '<b style="color:var(--g700)">Meta batida! 🎉</b>') : ''}</small></div>`; }).join('')}</div></div>`; }
  shell('inicio', `${topo('Olá, ' + esc(me.nome.split(' ')[0]), 'O que precisa da sua atenção hoje')}${caixaOnline()}${saudacaoEsp(me, { avisos: fa.n })}${fa.html}${ld}${atencao}${minhaMeta}${vendas}${d ? blocoRanking(d, minhaLoja, true) : ''}${(formasDia || '').replace('<!--sinc-->', () => sinc)}${soFin ? '' : cardProxAniversarios()}`);
  ligaMes(); fa.ligar();
  $app.querySelectorAll('[data-rk]').forEach((b) => (b.onclick = () => { S._rk = b.dataset.rk; render(); }));
  $app.querySelectorAll('[data-ir-formas]').forEach((a) => (a.onclick = () => { S._vd = ''; S._vf = ''; }));
  $app.querySelectorAll('.vh [data-forma]').forEach((el) => (el.onclick = () => { S._vd = ''; S._vf = el.dataset.forma; location.hash = '#/formas'; }));
}
/* Top 5 e ranking do mês (Resumo de comissões e Início). loja: só os vendedores daquela loja */
function blocoRanking(d, loja, soTop) {
  const lanc = d.vend.filter((p) => comissionado(p) && d.L[p.id] && d.L[p.id].vendido != null && (!loja || p.unidade === loja));
  // ranking: por padrão quem mais vendeu; opção de ordenar pelo % da meta (empate: quem vendeu mais)
  const porPct = S._rk === 'pct'; const vd = (p) => Number(d.L[p.id].vendido) || 0;
  const rank = lanc.slice().sort((a, b) => (porPct ? (pctN(d.L[b.id].vendido, d.L[b.id].meta) || 0) - (pctN(d.L[a.id].vendido, d.L[a.id].meta) || 0) : 0) || vd(b) - vd(a));
  const top5 = lanc.slice().sort((a, b) => vd(b) - vd(a)).slice(0, 5); const maxV = top5.length ? vd(top5[0]) : 0;
  const topHTML = top5.length ? `<div class="card pad top5" style="margin-bottom:18px"><h2 style="font-size:23px;margin-bottom:10px">Top 5 do mês · quem mais vendeu</h2>${top5.map((p, i) => `<div class="t5"><span class="pos p${i + 1}">${i + 1}º</span><div class="t5n"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${esc(p.nome)}</b><span><b style="color:var(--g700)">${brl(vd(p))}</b> <small style="color:var(--suave)">${curtoUnid(p.unidade)}</small></span></div><div class="barra"><i style="width:${maxV ? Math.max(3, (vd(p) / maxV) * 100) : 0}%"></i></div></div></div>`).join('')}</div>` : '';
  if (soTop) return topHTML.replace('<h2 style="font-size:23px;margin-bottom:10px">Top 5 do mês · quem mais vendeu</h2>', '<div class="at-cab"><h2 style="font-size:23px">Top 5 do mês · quem mais vendeu</h2><a href="#/painel" class="at-mais">Ver ranking geral →</a></div>'); // Início: só o Top 5
  const rows = rank.map((p, i) => { const l = d.L[p.id]; const pc = pctN(l.vendido, l.meta); return `<tr><td>${i + 1}</td><td><a href="#/ver?p=${p.id}" title="Ver como ${esc(p.nome)} vê" style="color:inherit;text-decoration:none"><b>${esc(p.nome)}</b></a></td><td>${curtoUnid(p.unidade)}</td><td class="r">${brl(l.meta)}</td><td class="r"><b>${brl(l.vendido)}</b></td><td class="c">${chipPct(pc)}</td><td class="r verde">${brl(l.comissao)}</td></tr>`; }).join('');
  const mrows = rank.map((p, i) => { const l = d.L[p.id]; return `<div class="lin"><span class="chip ${i < 3 ? 'sol' : 'cinza'}">${i + 1}</span><div class="t"><b>${esc(p.nome)}</b><small>${curtoUnid(p.unidade)} · vendido ${brl(l.vendido)}</small></div><div class="v"><b>${brl(l.comissao)}</b>${chipPct(pctN(l.vendido, l.meta))}</div></div>`; }).join('');
  return `${topHTML}<div class="card" style="margin-bottom:18px"><div class="pad" style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center"><h2 style="font-size:23px">Ranking do mês</h2><div class="abas" role="tablist" style="margin:0"><button role="tab" data-rk="vend" class="${porPct ? '' : 'on'}">Mais vendeu</button><button role="tab" data-rk="pct" class="${porPct ? 'on' : ''}">% da meta</button></div><a href="#/fechamento">Relatório completo</a></div>
${rank.length ? `<div class="desk tab-wrap"><table><thead><tr><th>#</th><th>Vendedor</th><th>Unidade</th><th class="r">Meta</th><th class="r">Vendido</th><th class="c">%</th><th class="r">Comissão</th></tr></thead><tbody>${rows}</tbody></table></div><div class="mob">${mrows}</div>` : '<div class="vazio">Nenhum lançamento neste mês ainda.</div>'}</div>`;
}
async function vPainel() {
  const [d, sinc] = await Promise.all([carregarMes(S.mes), D.unidades().then(() => linhaSinc(S.unidades.map((u) => u.id)))]);
  const T = d.tot(d.vend); const G = d.geral.reduce((a, g) => a + Number(g.valor), 0);
  const lanc = d.vend.filter((p) => comissionado(p) && d.L[p.id] && d.L[p.id].vendido != null); // ranking: só comissionados
  const acima = lanc.filter((p) => Number(d.L[p.id].vendido) >= Number(d.L[p.id].meta || Infinity)).length;
  const falta = d.vend.filter((p) => !d.L[p.id] || d.L[p.id].vendido == null);
  const VL = S.unidades.reduce((a, u) => a + d.vendLoja(u.id), 0); // faturado somando as lojas
  const liqLoja = (u) => (d.R[u] && d.R[u].liquidado != null ? Number(d.R[u].liquidado) : null);
  const LQ = S.unidades.reduce((a, u) => (liqLoja(u.id) != null ? (a || 0) + liqLoja(u.id) : a), null); // liquidado somando as lojas
  const unid = S.unidades.map((u) => { const t = d.tot(d.porUnid[u.id]); const ml = d.ML[u.id]; const sv = d.vendLoja(u.id); const p = pctN(sv, ml != null ? ml : t.meta);
    return `<div class="card pad" style="display:flex;flex-direction:column;gap:12px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h2 style="font-size:23px">${esc(u.nome)}</h2>${chipPct(p)}</div>${barra(p)}
<div class="kpis-loja"><div>META<b style="color:var(--madeira)">${brl(t.meta)}</b></div><div>FATURADO<b style="color:var(--g700)">${brl(sv)}</b><small>vendido no mês</small></div><div>LIQUIDADO<b style="color:${liqLoja(u.id) != null ? '#1F6FB2' : 'var(--suave)'}">${liqLoja(u.id) != null ? brl(liqLoja(u.id)) : '—'}</b><small>${liqLoja(u.id) != null ? 'recebido · base da comissão' : 'ainda não importado'}</small></div><div>COMISSÕES<b style="color:var(--madeira)">${brl(t.com)}</b><small>sobre o liquidado</small></div></div>
<div style="font-size:13px;color:var(--suave)">Meta da loja (no faturado): ${ml != null ? `${brl(ml)} · ${sv >= ml ? '<span class="chip ok">batida</span>' : '<span class="chip al">não batida</span>'}` : '<a href="#/lancar">definir</a>'}</div></div>`; }).join('');
  shell('painel', `${topo('Resumo de comissões', 'Vendas, metas e comissões de ' + mesLabel(S.mes))}
${sinc}<div class="grid">
<div class="card pad kpi"><div class="rot"><span class="ico">${ic('trend')}</span>Faturado no mês</div><div class="val">${brl(VL)}</div><small>${T.meta ? Math.round(pctN(VL, T.meta) * 10) / 10 + '% da soma das metas' : 'sem metas lançadas'}<br>Liquidado (recebido): <b style="color:#1F6FB2">${LQ != null ? brl(LQ) : 'não importado'}</b></small></div>
<div class="card pad kpi"><div class="rot"><span class="ico">${ic('coin')}</span>Comissões do mês</div><div class="val">${brl(T.com + G)}</div><small>Vendas ${brl(T.com)} + geral ${brl(G)}</small></div>
<div class="card pad kpi"><div class="rot"><span class="ico">${ic('target')}</span>Acima da meta</div><div class="val">${acima} de ${lanc.length}</div><small>vendedores lançados</small></div>
<div class="card pad kpi"><div class="rot"><span class="ico">${ic('lock')}</span>Status do mês</div><div class="val" style="font-size:26px">${d.m.status === 'fechado' ? 'Fechado' : 'Em aberto'}</div><small>${d.m.status === 'fechado' ? 'Pagamento até ' + dataBR(d.m.prazo) : 'Falta conferir e fechar'}</small></div></div>
<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr))">${unid}</div>
${falta.length ? `<div class="aviso laranja">${ic('info')}<div><b>Falta lançar ${falta.length} vendedor(es):</b> ${falta.map((p) => esc(p.nome)).join(', ')}. <a href="#/lancar">Lançar agora</a></div></div>` : ''}
${blocoRanking(d)}`);
  ligaMes();
  $app.querySelectorAll('[data-rk]').forEach((b) => (b.onclick = () => { S._rk = b.dataset.rk; render(); }));
}

async function vLancar() {
  const d = await carregarMes(S.mes);
  let aba = S._aba || S.unidades[0].id; if (!d.porUnid[aba]) aba = S.unidades[0].id;
  const fechado = d.m.status === 'fechado'; const dis = fechado ? 'disabled' : '';
  const lista = d.porUnid[aba];
  const linhas = lista.map((p) => { const l = d.L[p.id] || {}; const md = d.med[p.id]; const sc = !comissionado(p);
    const dica = (sc ? 'vende, mas não é comissionado · conta só no total da loja' : md ? `média ${md.meses === 1 ? 'de 1 mês' : md.meses + ' meses'}: ${brl(md.media)}` : 'sem histórico') + (l.liquidado != null ? ` · recebido ${brl(l.liquidado)}` : '') + (!sc && l.comissao_orix != null ? ` · Órix calculou ${brl(l.comissao_orix)}` : '')
      + (!sc && Number(l.comissao_especial) ? ` · <b style="color:#1F6FB2">+ combinado especial ${brl(l.comissao_especial)}</b>` : '')
      + (!sc && naoBateu(l) ? ` · <b style="color:var(--alerta-fg)">meta não batida: sem comissão da Tabela (seria ${brl(l.comissao_calc)})${Number(l.comissao_especial) ? ', o combinado especial continua' : ''}</b>` : '')
      + (!sc && Number(l.ajuste_comissao) ? ` · <b style="color:var(--madeira)">Tabela ${brl(l.comissao_calc)} ${Number(l.ajuste_comissao) > 0 ? '+' : '−'} ajuste ${brl(Math.abs(l.ajuste_comissao))}${l.ajuste_motivo ? ' (' + esc(l.ajuste_motivo) + ')' : ''}</b>` : '');
    const semCampo = (cls, rot) => `<div class="${cls}" style="text-align:right;color:var(--suave)"><span class="mob" style="font-size:13px;font-weight:600;color:var(--madeira);text-align:left">${rot}</span>—</div>`;
    return `<div class="ll" data-p="${p.id}"${sc ? ' data-sc' : ''}><div class="nome"><b>${esc(p.nome)}</b>${sc ? ' ' + chipSemCom : ''}<small>${dica}</small></div>
${sc ? semCampo('meta-c', 'Meta do mês') : `<label class="meta-c"><span>Meta do mês</span><input class="inp num" inputmode="decimal" data-f="meta" value="${num2(l.meta)}" placeholder="0,00" ${dis} aria-label="Meta de ${esc(p.nome)}"></label>`}
<label class="vend-c"><span>Total vendido</span><input class="inp num" inputmode="decimal" data-f="vendido" value="${num2(l.vendido)}" placeholder="0,00" ${dis} aria-label="Vendido por ${esc(p.nome)}"></label>
${sc ? semCampo('com-c', 'Comissão') : `<label class="com-c"><span>Comissão</span><input class="inp num" inputmode="decimal" data-f="comissao" value="${num2(l.comissao)}" placeholder="0,00" ${dis} aria-label="Comissão de ${esc(p.nome)}"></label>`}
<div class="pc c" data-pc>${sc ? '' : chipPct(pctN(l.vendido, l.meta))}</div></div>`; }).join('');
  shell('lancar', `${topo('Lançar comissões', 'A comissão é só sobre o liquidado (recebido no mês), calculada pela Tabela de comissão ao importar os liquidados, e só é paga se o vendedor bater a meta do mês. Se corrigir um valor aqui, a diferença vira um ajuste que não some ao importar de novo.')}
${fechado ? `<div class="aviso laranja">${ic('lock')}<div><b>${mesLabel(S.mes)} está fechado.</b> Para corrigir, reabra o mês em <a href="#/fechamento">Relatórios e fechamento</a>.</div></div>` : ''}
${Object.keys(d.IMP).length ? `<div class="aviso">${ic('info')}<div><b>Vendido importado do Órix:</b> ${Object.values(d.IMP).map((i) => `${curtoUnid(i.unidade)} (${esc(i.periodo || '')}, em ${new Date(i.em).toLocaleDateString('pt-BR')})`).join(' · ')}. Se importar de novo, o vendido é recalculado. <a href="#/faturamento">Ver as notas</a></div></div>` : ''}
<div class="abas" role="tablist">${S.unidades.map((u) => `<button role="tab" data-aba="${u.id}" class="${u.id === aba ? 'on' : ''}">${curtoUnid(u.id)} · ${d.porUnid[u.id].length}</button>`).join('')}</div>
<div class="card pad" style="margin-bottom:16px;display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end"><label class="campo" style="flex:1 1 220px">Meta da loja (${curtoUnid(aba)}) — para a comissão geral<input class="inp num" id="meta-loja" inputmode="decimal" value="${num2(d.ML[aba])}" placeholder="0,00" ${dis}></label><small style="flex:2 1 260px;color:var(--suave)">A comissão geral só é paga se o total vendido da unidade alcançar esta meta.</small></div>
${lista.length ? `<div class="card ll-box"><div class="ll-cab"><div>Vendedor</div><div class="r">Meta do mês</div><div class="r">Total vendido</div><div class="r">Comissão</div><div class="c">%</div></div>${linhas}</div>` : `<div class="card vazio">Nenhum vendedor ativo em ${curtoUnid(aba)}. Cadastre em <a href="#/pessoas">Pessoas e permissões</a>.</div>`}
<div class="acoes" style="justify-content:space-between;margin-top:18px"><span id="tot" style="font-weight:600;color:var(--g900)"></span>${fechado ? '' : '<button class="btn" id="salvar">' + ic('check', 18) + ' Salvar lançamentos</button>'}</div>`);
  ligaMes();
  $app.querySelectorAll('[data-aba]').forEach((b) => (b.onclick = () => { S._aba = b.dataset.aba; render(); }));
  const recalc = () => { let tv = 0, tc = 0, tm = 0, tmAll = 0;
    $app.querySelectorAll('.ll').forEach((r) => { const g = (f) => { const i = r.querySelector(`[data-f="${f}"]`); return i ? parseNum(i.value) : null; }; const m = g('meta'), v = g('vendido'), c = g('comissao');
      if (!r.hasAttribute('data-sc')) r.querySelector('[data-pc]').innerHTML = chipPct(m && v != null && !isNaN(v) && !isNaN(m) ? pctN(v, m) : null);
      if (v && !isNaN(v)) { tv += v; tm += (m && !isNaN(m)) ? m : 0; } if (c && !isNaN(c)) tc += c; if (m && !isNaN(m)) tmAll += m; });
    const ml = parseNum((document.getElementById('meta-loja') || {}).value);
    const dif = ml && !isNaN(ml) && tmAll ? Math.round((tmAll - ml) * 100) / 100 : 0;
    const t = document.getElementById('tot'); if (t) t.innerHTML = `Total ${curtoUnid(aba)}: vendido ${brl(tv)} · comissões ${brl(tc)} ${tm ? chipPct(pctN(tv, tm)) : ''}`
      + (dif ? `<br><small style="color:var(--alerta-fg);font-weight:600">A soma das metas (${brl(tmAll)}) ${dif > 0 ? 'passa' : 'fica abaixo'} da meta da loja em ${brl(Math.abs(dif))}. Ajuste em <a href="#/metas">Metas do ano</a>.</small>` : ''); };  $app.querySelectorAll('.ll input, #meta-loja').forEach((i) => (i.oninput = recalc)); recalc();
  const bt = document.getElementById('salvar');
  if (bt) bt.onclick = async () => {
    const ups = []; let ruim = false;
    $app.querySelectorAll('.ll').forEach((r) => { const o = { pessoa: r.dataset.p, mes: S.mes }; let algum = false;
      ['meta', 'vendido', 'comissao'].forEach((f) => { const inp = r.querySelector(`[data-f="${f}"]`); if (!inp) { o[f] = null; return; } const v = parseNum(inp.value); if (Number.isNaN(v)) { ruim = true; inp.style.borderColor = '#C0392B'; } else { inp.style.borderColor = ''; o[f] = v; if (v != null) algum = true; } });
      if (algum || d.L[r.dataset.p]) ups.push(o); });
    if (ruim) { toast('Confira os valores marcados em vermelho.'); return; }
    // comissão diferente da Tabela = ajuste manual: fica guardado mesmo importando de novo
    for (const o of ups) { const l = d.L[o.pessoa]; if (!l || l.comissao_calc == null || o.comissao == null) continue;
      if (Math.abs(Number(o.comissao) - Number(l.comissao || 0)) < 0.005) continue;
      const base = (naoBateu(l) ? 0 : Number(l.comissao_calc)) + (Number(l.comissao_especial) || 0); const dif = Math.round((o.comissao - base) * 100) / 100; if (!dif) continue;
      const nome = (d.pessoas.find((p) => p.id === o.pessoa) || {}).nome || '';
      const mot = window.prompt(`Ajuste na comissão de ${nome}: ${dif > 0 ? '+' : '−'}${brl(Math.abs(dif))} em relação ao calculado (${brl(base)}${naoBateu(l) ? ', zerado porque não bateu a meta' : ''}).\n\nEsse ajuste fica guardado mesmo se você importar os liquidados de novo.\nMotivo (opcional):`, l.ajuste_motivo || '');
      if (mot === null) return; o.ajuste_motivo = mot.trim() || null; }
    bt.disabled = true;
    try {
      if (ups.length) await q(sb.from('lancamentos').upsert(ups, { onConflict: 'pessoa,mes' }));
      const ml = parseNum(document.getElementById('meta-loja').value);
      if (ml != null && !Number.isNaN(ml)) await q(sb.from('metas_loja').upsert({ unidade: aba, mes: S.mes, valor: ml }, { onConflict: 'unidade,mes' }));
      toast('Lançamentos salvos!'); render();
    } catch (e) { erro(e); bt.disabled = false; }
  };
}

function tabelaUnidade(u, lista, d) {
  const T = d.tot(lista);
  const rows = lista.map((p) => { const l = d.L[p.id] || {}; const md = d.med[p.id]; return `<tr><td><b>${esc(p.nome)}</b>${comissionado(p) ? '' : ' ' + chipSemCom}</td><td class="r">${l.meta != null ? brl(l.meta) : '—'}</td><td class="r"><b>${l.vendido != null ? brl(l.vendido) : '—'}</b></td><td class="c">${chipPct(pctN(l.vendido, l.meta))}</td><td class="r" style="color:var(--suave)">${md ? brl(md.media) + (md.meses < 3 ? '*' : '') : '—'}</td><td class="r verde">${l.comissao != null ? brl(l.comissao) : '—'}</td></tr>`; }).join('');
  const mrows = lista.map((p) => { const l = d.L[p.id] || {}; return `<div class="lin"><div class="t"><b>${esc(p.nome)}</b><small>${comissionado(p) ? '' : 'sem comissão · '}Meta ${l.meta != null ? brl(l.meta) : '—'} · vendido ${l.vendido != null ? brl(l.vendido) : '—'}</small></div><div class="v"><b>${l.comissao != null ? brl(l.comissao) : '—'}</b>${chipPct(pctN(l.vendido, l.meta))}</div></div>`; }).join('');
  return `<div class="card" style="margin-bottom:16px"><div class="cab-unid">${ic('shop')}<h3>${esc(u.nome)}</h3></div>
<div class="desk tab-wrap"><table><thead><tr><th>Vendedor</th><th class="r">Meta</th><th class="r">Vendido</th><th class="c">%</th><th class="r">Média 3 meses</th><th class="r">Comissão</th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="vazio">Sem vendedores</td></tr>'}</tbody>
<tfoot><tr><td>Total dos vendedores</td><td class="r">${brl(T.meta)}</td><td class="r">${brl(T.vend)}</td><td class="c">${chipPct(pctN(T.vend, T.meta))}</td><td></td><td class="r">${brl(T.com)}</td></tr>${d.IMP && d.IMP[u.id] ? `<tr><td>Vendido na loja (Órix)</td><td class="r">${d.ML[u.id] != null ? brl(d.ML[u.id]) : '—'}</td><td class="r">${brl(d.vendLoja(u.id))}</td><td class="c">${chipPct(pctN(d.vendLoja(u.id), d.ML[u.id]))}</td><td colspan="2" style="font-weight:400;font-size:13px">inclui balcão e vendedores de outra loja</td></tr>` : ''}</tfoot></table></div>
<div class="mob">${mrows}<div class="lin" style="background:#F3F7EF;font-weight:700;color:var(--g900)"><div class="t">Total</div><div class="v">${brl(T.vend)} · ${brl(T.com)}</div></div></div></div>`;
}
function tabelaGeral(geral) {
  if (!geral.length) return '';
  const rows = geral.map((g) => `<tr><td><b>${esc(g.nome)}</b></td><td>${curtoUnid(g.base)}</td><td class="r">${g.meta_loja != null ? brl(g.meta_loja) : 'não definida'}</td><td class="r">${brl(g.vendido_base)}</td><td class="r">${g.liquidado_base != null ? brl(g.liquidado_base) : '<small style="color:var(--alerta-fg)">não importado</small>'}</td><td class="r">${String(g.pct).replace('.', ',')}%</td><td class="r ${Number(g.valor) ? 'verde' : ''}">${brl(g.valor)}${g.bateu ? '' : '<br><small style="color:var(--alerta-fg)">meta da loja não batida</small>'}</td></tr>`).join('');
  const mrows = geral.map((g) => `<div class="lin"><div class="t"><b>${esc(g.nome)}</b><small>${curtoUnid(g.base)} · ${String(g.pct).replace('.', ',')}% · ${g.bateu ? 'meta batida' : 'meta não batida'}</small></div><div class="v"><b>${brl(g.valor)}</b></div></div>`).join('');
  return `<div class="card" style="margin-bottom:16px"><div class="cab-unid">${ic('users')}<h3>Comissão geral</h3></div>
<div class="desk tab-wrap"><table><thead><tr><th>Colaborador</th><th>Unidade-base</th><th class="r">Meta da loja</th><th class="r">Vendido</th><th class="r">Liquidado</th><th class="r">Percentual</th><th class="r">Comissão</th></tr></thead><tbody>${rows}</tbody></table></div><div class="mob">${mrows}</div></div>`;
}

/* ---------------- Modelo de e-mail com a cara do sistema (HTML compatível com Gmail/Outlook) ---------------- */
function emailHTML(o) {
  const logo = new URL('logo.png', location.href).href, site = SITE();
  const F = "font-family:Barlow,Arial,Helvetica,sans-serif", FC = "font-family:'Barlow Condensed','Arial Narrow',Arial,sans-serif";
  const linhas = (o.linhas || []).map(([r, v, cor]) => `<tr><td style="${F};padding:10px 0;border-bottom:1px solid #F0ECE2;color:#6B6358;font-size:15px">${esc(r)}</td><td align="right" style="${F};padding:10px 0;border-bottom:1px solid #F0ECE2;font-size:16px;font-weight:700;color:${cor || '#3B2616'}">${esc(v)}</td></tr>`).join('');
  const barra = o.barra != null ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0 4px"><tr><td style="background:#ECE8DC;border-radius:999px;height:12px;line-height:12px;font-size:0"><table role="presentation" width="${Math.max(2, Math.min(100, Math.round(o.barra)))}%" cellpadding="0" cellspacing="0"><tr><td style="background:${o.barra >= 100 ? '#2E9E3E' : '#B9C82C'};border-radius:999px;height:12px;line-height:12px;font-size:0">&nbsp;</td></tr></table></td></tr></table><div style="${F};font-size:13px;color:#6B6358;text-align:right">${Math.round(o.barra)}% da meta</div>` : '';
  const dest = o.destaque ? `<div style="${F};margin:18px 0 0;padding:14px 16px;border-radius:12px;background:${o.destaque.ok ? '#E2F0E1' : '#FCF3C4'};color:${o.destaque.ok ? '#0B5A2B' : '#5C4A00'};font-size:17px;font-weight:700">${esc(o.destaque.texto)}</div>` : '';
  const secoes = (o.secoes || []).map((sc) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;border:1px solid #E7E2D6;border-radius:12px;border-collapse:separate;overflow:hidden">
<tr><td colspan="2" style="${FC};background:#0B3D22;color:#ffffff;padding:10px 14px;font-size:17px;font-weight:700;letter-spacing:.5px">${esc(sc.titulo)}</td></tr>
${sc.linhas.map(([n, v, sub]) => `<tr><td style="${F};padding:9px 14px;border-top:1px solid #F0ECE2;color:#2B2620;font-size:15px">${esc(n)}${sub ? `<br><span style="color:#8A8176;font-size:12px">${esc(sub)}</span>` : ''}</td><td align="right" style="${F};padding:9px 14px;border-top:1px solid #F0ECE2;color:#3B2616;font-size:15px;font-weight:700;white-space:nowrap">${esc(v)}</td></tr>`).join('')}
<tr><td style="${F};padding:10px 14px;background:#F3F7EF;color:#0B3D22;font-size:15px;font-weight:700">Total ${esc(sc.curto || '')}</td><td align="right" style="${F};padding:10px 14px;background:#F3F7EF;color:#0E6B34;font-size:17px;font-weight:700;white-space:nowrap">${esc(sc.total)}</td></tr></table>`).join('');
  const pars = (o.paragrafos || []).map((t) => `<p style="${F};margin:14px 0 0;font-size:15px;line-height:1.55;color:#2B2620">${esc(t).replace(/\n/g, '<br>')}</p>`).join('');
  const frase = o.frase ? `<p style="${F};margin:16px 0 0;font-size:16px;line-height:1.5;color:#0E6B34;font-weight:600;font-style:italic">${esc(o.frase)}</p>` : '';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.titulo)}</title></head>
<body style="margin:0;padding:0;background:#F6F4EE">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F4EE"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td style="background:#0B3D22;border-radius:18px 18px 0 0;padding:22px 24px" align="center"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#ffffff;border-radius:14px;padding:10px 18px"><img src="${logo}" width="170" alt="Rede do Campo · Trato Bom" style="display:block;width:170px;height:auto;border:0"></td></tr></table>
<div style="${FC};margin-top:14px;color:#B9C82C;font-size:13px;letter-spacing:2px;text-transform:uppercase;font-weight:600">${esc(o.etiqueta || 'Comissões')}</div></td></tr>
<tr><td style="background:#ffffff;border:1px solid #E7E2D6;border-top:0;border-radius:0 0 18px 18px;padding:26px 24px">
<h1 style="${FC};margin:0;color:#3B2616;font-size:28px;line-height:1.15">${esc(o.titulo)}</h1>
${o.saudacao ? `<p style="${F};margin:12px 0 0;font-size:16px;color:#2B2620">${esc(o.saudacao)}</p>` : ''}
${o.intro ? `<p style="${F};margin:8px 0 0;font-size:15px;color:#6B6358">${esc(o.intro)}</p>` : ''}
${linhas ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px">${linhas}</table>` : ''}
${barra}${dest}${secoes}${pars}${frase}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:22px"><tr><td style="background:#0E6B34;border-radius:10px"><a href="${site}" style="${F};display:inline-block;padding:12px 22px;color:#ffffff;font-weight:700;font-size:15px;text-decoration:none">Abrir o sistema de comissões</a></td></tr></table>
</td></tr>
<tr><td align="center" style="${F};padding:16px 8px;color:#6B6358;font-size:13px"><b style="color:#0B3D22">Rede do Campo - Trato Bom</b><br>Matriz Itanhandu · Filial Pouso Alto</td></tr>
</table></td></tr></table></body></html>`;
}
// Envio direto pelo Brevo (função "enviar-email" no Supabase). Devolve o resultado ou null se não deu.
async function enviarDireto(msgs) {
  try {
    const { data, error } = await sb.functions.invoke('enviar-email', { body: { mensagens: msgs } });
    if (error) { let j = null; try { j = await error.context.json(); } catch (e) {}
      const c = String((j && j.erro) || error.message || '');
      toast(/NAO_CONFIGURADO/.test(c) ? 'O envio direto ainda não foi configurado (falta a chave do Brevo no Supabase). Por enquanto use o botão Gmail.'
        : /SO_ADMIN/.test(c) ? 'Só o administrador pode enviar.'
        : /Failed to send|not found|404|fetch/i.test(c) ? 'O envio direto ainda não foi instalado no Supabase. Por enquanto use o botão Gmail.'
        : 'Não foi possível enviar: ' + c, 8000); return null; }
    const falhas = (data.resultados || []).filter((r) => !r.ok);
    if (falhas.length) toast(`${data.enviados} enviado(s) e ${falhas.length} com erro: ${falhas.map((f) => (f.para || []).join(', ') + ' (' + String(f.erro || '').slice(0, 80) + ')').join('; ')}`, 10000);
    return data;
  } catch (e) { erro(e); return null; }
}

/* ---------------- E-mail (versão simples: abre o Gmail com o e-mail já escrito) ----------------
   Nada é enviado sozinho: o Gmail abre numa aba nova e você confere e clica em Enviar. */
function gmail({ to, bcc, su, body }) {
  const ps = new URLSearchParams({ view: 'cm', fs: '1' });
  if (to) ps.set('to', to); if (bcc) ps.set('bcc', bcc); if (su) ps.set('su', su); if (body) ps.set('body', body);
  window.open('https://mail.google.com/mail/?' + ps.toString(), '_blank', 'noopener');
}
const assinatura = () => `\n\n${S.me.nome}\nRede do Campo · Trato Bom`;
const pctTxt = (v) => String(v).replace('.', ',');
// Quem recebe e-mail de comissão no mês: vendedores comissionados com lançamento + quem tem comissão geral
function destinatariosComissao(d) {
  const G = {}; d.geral.forEach((g) => (G[g.pessoa] = g));
  return d.pessoas.filter((p) => p.ativo && ((comissionado(p) && ativoNoMes(p, S.mes) && d.L[p.id] && d.L[p.id].vendido != null) || G[p.id]))
    .map((p) => { const l = comissionado(p) ? d.L[p.id] : null; const g = G[p.id];
      return { p, l, g, total: (l ? Number(l.comissao) || 0 : 0) + (g ? Number(g.valor) || 0 : 0) }; })
    .sort((a, b) => a.p.nome.localeCompare(b.p.nome));
}
function emailComissao(x, m) {
  const { p, l, g } = x; const prazo = m.prazo || quintoDiaUtil(S.mes); const linhas = [];
  if (l) { const pc = pctN(l.vendido, l.meta);
    linhas.push(`Meta do mês: ${l.meta != null ? brl(l.meta) : '—'}`, `Total vendido: ${brl(l.vendido)}${pc != null ? ` (${Math.round(pc)}% da meta)` : ''}`, `Comissão de vendas: ${l.comissao != null ? brl(l.comissao) : 'ainda não lançada'}`); }
  if (g) linhas.push(`Comissão geral (${pctTxt(g.pct)}% sobre o liquidado de ${curtoUnid(g.base)}): ${brl(g.valor)}${g.bateu ? '' : ' — a unidade não bateu a meta da loja neste mês'}`);
  if (l && g) linhas.push(`Total a receber: ${brl(x.total)}`);
  const aviso = m.status === 'fechado' ? `Pagamento até ${dataBR(prazo)}.` : 'Atenção: o mês ainda está em conferência e os valores podem mudar até o fechamento.';
  const lin = []; if (l) { lin.push(['Meta do mês', l.meta != null ? brl(l.meta) : '—'], ['Total vendido', brl(l.vendido)], ['Comissão de vendas', l.comissao != null ? brl(l.comissao) : 'ainda não lançada', '#0E6B34']); }
  if (g) lin.push([`Comissão geral (${pctTxt(g.pct)}% sobre o liquidado de ${curtoUnid(g.base)})`, brl(g.valor), '#0E6B34']);
  const html = emailHTML({ titulo: `Sua comissão de ${mesLabel(S.mes)}`, saudacao: `Olá, ${p.nome.split(' ')[0]}!`, linhas: lin, barra: l ? pctN(l.vendido, l.meta) : null,
    destaque: { ok: m.status === 'fechado', texto: (l && g ? `Total a receber: ${brl(x.total)} · ` : '') + aviso }, paragrafos: g && !g.bateu ? ['A unidade não bateu a meta da loja neste mês, por isso a comissão geral ficou zerada.'] : [] });
  return { html, to: p.email, su: `Sua comissão de ${mesLabel(S.mes)}${m.versao > 1 && m.status === 'fechado' ? ' (versão corrigida)' : ''} · Rede do Campo`,
    body: `Olá, ${p.nome.split(' ')[0]}!\n\nSeu fechamento de comissões de ${mesLabel(S.mes)}:\n\n${linhas.join('\n')}\n\n${aviso}\n\nVeja os detalhes no sistema: ${SITE()}${assinatura()}` };
}
function emailFinanceiro(d, lista) {
  const prazo = d.m.prazo || quintoDiaUtil(S.mes); const fin = d.pessoas.filter((p) => p.ativo && p.is_financeiro && p.id !== S.me.id);
  const blocos = S.unidades.map((u) => { const li = [];
    lista.forEach((x) => { if (x.l && Number(x.l.comissao) > 0 && x.p.unidade === u.id) li.push([x.p.nome + ' (vendas)', Number(x.l.comissao)]);
      if (x.g && Number(x.g.valor) > 0 && x.g.base === u.id) li.push([x.p.nome + ' (comissão geral)', Number(x.g.valor)]); });
    if (!li.length) return ''; const t = li.reduce((a, v) => a + v[1], 0);
    return `${u.nome.toUpperCase()}\n${li.map(([n, v]) => `  ${n}: ${brl(v)}`).join('\n')}\n  Total ${curtoUnid(u.id)}: ${brl(t)}`; }).filter(Boolean);
  const total = lista.reduce((a, x) => a + (x.l ? Number(x.l.comissao) || 0 : 0) + (x.g ? Number(x.g.valor) || 0 : 0), 0);
  const linF = []; S.unidades.forEach((u) => { let t = 0; lista.forEach((x) => { if (x.l && x.p.unidade === u.id) t += Number(x.l.comissao) || 0; if (x.g && x.g.base === u.id) t += Number(x.g.valor) || 0; }); if (t) linF.push([u.nome, brl(t)]); });
  const secoes = S.unidades.map((u) => { const li = [];
    lista.forEach((x) => { if (x.l && Number(x.l.comissao) > 0 && x.p.unidade === u.id) li.push([x.p.nome, brl(x.l.comissao), Number(x.l.comissao_especial) ? `comissão de vendas + combinado especial (${brl(x.l.comissao_especial)})` : 'comissão de vendas']);
      if (x.g && Number(x.g.valor) > 0 && x.g.base === u.id) li.push([x.p.nome, brl(x.g.valor), `comissão geral (${pctTxt(x.g.pct)}%)`]); });
    if (!li.length) return null; const t = lista.reduce((a, x) => a + (x.l && x.p.unidade === u.id ? Number(x.l.comissao) || 0 : 0) + (x.g && x.g.base === u.id ? Number(x.g.valor) || 0 : 0), 0);
    return { titulo: u.nome, curto: curtoUnid(u.id), linhas: li.sort((a, b) => a[0].localeCompare(b[0])), total: brl(t) }; }).filter(Boolean);
  const semMeta = lista.filter((x) => naoBateu(x.l) && !(Number(x.l.comissao) > 0)).map((x) => x.p.nome);
  const html = emailHTML({ titulo: `Comissões a pagar · ${mesLabel(S.mes)}`, etiqueta: 'Financeiro', saudacao: `Olá${fin.length === 1 ? ', ' + fin[0].nome.split(' ')[0] : ''}!`, intro: `O fechamento de comissões de ${mesLabel(S.mes)} foi conferido e está liberado para pagamento.`,
    linhas: [...linF, ['Total a pagar', brl(total), '#0E6B34']], destaque: { ok: true, texto: `Prazo de pagamento: ${dataBR(prazo)}` }, secoes,
    paragrafos: [...(semMeta.length ? [`Sem comissão neste mês (não bateram a meta): ${semMeta.join(', ')}.`] : []), 'No sistema, em "Comissões a pagar", você vê o relatório completo, imprime ou salva em PDF e marca cada pagamento como pago.'] });
  return { html, fin, to: fin.map((p) => p.email).join(','), su: `Comissões a pagar · ${mesLabel(S.mes)}${d.m.versao > 1 ? ' (versão corrigida)' : ''}`,
    body: `Olá${fin.length === 1 ? ', ' + fin[0].nome.split(' ')[0] : ''}!\n\nO fechamento de comissões de ${mesLabel(S.mes)} está liberado.\n\n${blocos.join('\n\n')}\n\nTOTAL A PAGAR: ${brl(total)}\nPrazo de pagamento: ${dataBR(prazo)}\n\nNo sistema você vê o relatório completo, imprime ou salva em PDF e marca cada pagamento como pago: ${SITE()}#/pagar${assinatura()}` };
}

/* "Quanto falta para a meta": mensagem para cada vendedor com meta, com frase motivacional (varia por pessoa) */
const FRASES_FALTA = [
  'Cada cliente bem atendido hoje é um passo a mais. Você consegue!',
  'Último dia é dia de virada: foco, sorriso no rosto e bora fechar!',
  'A meta está ao seu alcance. Um atendimento de cada vez.',
  'Quem planta com dedicação colhe resultado. Bora pra cima!',
  'Você já fez muito este mês. Falta pouco para coroar o esforço!',
  'Hoje é dia de mostrar do que você é capaz. Contamos com você!',
  'Persistência encurta qualquer distância até a meta. Força!',
  'Cada oportunidade conta. Aproveite cada cliente que entrar hoje!',
];
const FRASES_BATIDA = [
  'Meta batida é resultado de trabalho bem feito. Parabéns!',
  'Você mostrou que dá! Agora é aproveitar e ir além.',
  'Que mês! Obrigado pela dedicação, você faz a diferença no time.',
  'Bater a meta é ótimo. Superar é melhor ainda. Bora!',
];
const celZap = (p) => { const c = String(p.celular || '').replace(/\D/g, ''); return c.length === 10 || c.length === 11 ? c : ''; };
function listaFalta(d) {
  return d.pessoas.filter((p) => comissionado(p) && ativoNoMes(p, S.mes) && d.L[p.id] && Number(d.L[p.id].meta) > 0)
    .map((p) => ({ p, l: d.L[p.id] })).sort((a, b) => a.p.nome.localeCompare(b.p.nome));
}
// Mensagem de WhatsApp: negrito (*texto*), itálico (_texto_), emojis e barrinha de progresso
function zapFalta(o) {
  const pc = pctN(o.v, o.meta) || 0; const cheios = Math.max(0, Math.min(10, Math.floor(pc / 10)));
  const barra = '🟩'.repeat(cheios) + '⬜'.repeat(10 - cheios);
  const status = o.batida
    ? `✅ *Meta batida!* Você já passou *${brl(-o.falta)}* da meta. 🏆`
    : pc >= 90 ? `🔥 *Falta só ${brl(o.falta)} para bater a meta!*` : `🎯 *Falta ${brl(o.falta)} para bater a meta.*`;
  return [
    `Olá, *${o.nome}*! 👋`,
    '',
    `📊 *Seus números de ${mesLabel(S.mes)}*`,
    o.ate ? `_Vendas até ${o.ate}_` : '',
    '',
    `🎯 Meta do mês: *${brl(o.meta)}*`,
    `💰 Vendido até agora: *${brl(o.v)}*`,
    `📈 ${barra} *${Math.round(pc)}%*`,
    '',
    status,
    '',
    o.quando ? `⏰ ${o.quando.trim()}` : '',
    `💪 _${o.frase}_`,
    '',
    '━━━━━━━━━━━━━━━',
    '🌱 *Rede do Campo - Trato Bom*',
  ].filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n').replace(/\n{3,}/g, '\n\n');
}
/* "Meta do mês": mensagem de começo de mês (mês novo, meta nova, incentivo) com o que já vendeu e o que falta */
const FRASES_INICIO = [
  'Mês novo, página em branco: cada atendimento conta desde o primeiro dia!',
  'Quem começa forte chega na frente. Bora fazer deste o melhor mês do ano!',
  'A meta é grande, mas o time é maior. Um cliente de cada vez e a gente chega lá!',
  'Começo de mês é hora de plantar. Dedicação agora é colheita no fim do mês!',
  'Você já mostrou do que é capaz. Agora é repetir e ir além!',
  'Foco, sorriso no rosto e bom atendimento: a receita de um grande mês.',
  'Cada venda de hoje deixa a meta mais perto. Bora pra cima!',
  'Novo mês, nova chance de superar o seu melhor. Contamos com você!',
];
function textoInicio(x, d, i) {
  const { p, l } = x; const meta = Number(l.meta), v = Number(l.vendido) || 0, falta = Math.round((meta - v) * 100) / 100, batida = falta <= 0;
  const imp = d.IMP[p.unidade] || Object.values(d.IMP)[0]; const ate = imp && imp.periodo ? imp.periodo.split(' a ')[1] || '' : '';
  const hoje = hojeISO(); const dias = hoje.slice(0, 7) === S.mes.slice(0, 7) ? Math.round((Date.parse(fimMes(S.mes)) - Date.parse(hoje)) / 86400000) + 1 : null;
  const porDia = dias > 0 && !batida ? Math.ceil(falta / dias) : null;
  const mes = mesLabel(S.mes), mesNome = mes.split('/')[0], nome = p.nome.split(' ')[0];
  const frase = FRASES_INICIO[i % FRASES_INICIO.length];
  const destaque = batida ? `Você já bateu a meta de ${mes}! Agora é ir além.` : `Faltam ${brl(falta)}${dias ? ` e você tem ${dias} dia${dias > 1 ? 's' : ''} pela frente` : ''}. O mês está só começando!`;
  const ritmo = porDia ? `Para chegar lá, a média é de cerca de ${brl(porDia)} por dia até o fim do mês.` : '';
  const intro = `${mesNome} começou e, com ele, uma nova chance de fazer um grande mês. Esta é a sua meta${ate ? ` e o que você já vendeu (vendas até ${ate})` : ''}:`;
  const html = emailHTML({ etiqueta: 'Meta do mês', titulo: `Um novo mês começa!`, saudacao: `Olá, ${nome}!`, intro,
    linhas: [['Sua meta de ' + mesNome, brl(meta)], ['Já vendido', brl(v), '#0E6B34'], ['Falta para a meta', batida ? 'meta batida!' : brl(falta)]], barra: pctN(v, meta),
    destaque: { ok: true, texto: destaque }, paragrafos: [ritmo, 'Conte com o time e acompanhe seus números a qualquer momento no sistema.'].filter(Boolean), frase });
  const corpo = `Olá, ${nome}!\n\n${intro}\n\nSua meta de ${mesNome}: ${brl(meta)}\nJá vendido: ${brl(v)} (${Math.round(pctN(v, meta) || 0)}% da meta)\nFalta para a meta: ${batida ? 'meta batida!' : brl(falta)}\n\n${destaque}${ritmo ? '\n' + ritmo : ''}\n\n${frase}`;
  const pc = pctN(v, meta) || 0, cheios = Math.max(0, Math.min(10, Math.floor(pc / 10)));
  const whats = [`Olá, *${nome}*! 👋`, '', `🌱 *${mesNome} começou!* Mês novo, meta nova e muita oportunidade pela frente.`, '', `🎯 Sua meta de ${mesNome}: *${brl(meta)}*`, `💰 Já vendido${ate ? ` (até ${ate})` : ''}: *${brl(v)}*`,
    `📈 ${'🟩'.repeat(cheios) + '⬜'.repeat(10 - cheios)} *${Math.round(pc)}%*`, '', batida ? `✅ *${destaque}*` : `🚀 *${destaque}*`, ritmo ? `📅 ${ritmo}` : '', '', `💪 _${frase}_`, '', '━━━━━━━━━━━━━━━', '🌱 *Rede do Campo - Trato Bom*']
    .filter((l, k, arr) => !(l === '' && arr[k - 1] === '')).join('\n');
  return { html, to: p.email, su: `🌱 Novo mês, nova meta: sua meta de ${mes}`, body: `${corpo}\n\nRede do Campo - Trato Bom`, whats };
}
function textoFalta(x, d, i) {
  if (S._emTipo === 'inicio') return textoInicio(x, d, i);
  const { p, l } = x; const meta = Number(l.meta), v = Number(l.vendido) || 0, falta = Math.round((meta - v) * 100) / 100, batida = falta <= 0;
  const imp = d.IMP[p.unidade] || Object.values(d.IMP)[0]; const ate = imp && imp.periodo ? imp.periodo.split(' a ')[1] || '' : '';
  const hoje = hojeISO(); const dias = hoje.slice(0, 7) === S.mes.slice(0, 7) ? Math.round((Date.parse(fimMes(S.mes)) - Date.parse(hoje)) / 86400000) : null;
  const quando = dias === 0 ? 'Hoje é o último dia do mês. ' : dias === 1 ? 'Amanhã é o último dia do mês. ' : dias > 1 ? `Faltam ${dias} dias para o fim do mês. ` : '';
  const frase = (batida ? FRASES_BATIDA : FRASES_FALTA)[i % (batida ? FRASES_BATIDA : FRASES_FALTA).length];
  const corpo = `Olá, ${p.nome.split(' ')[0]}!\n\nSeus números de ${mesLabel(S.mes)}${ate ? ` (vendas até ${ate})` : ''}:\n\nMeta do mês: ${brl(meta)}\nVendido até agora: ${brl(v)} (${Math.round(pctN(v, meta))}% da meta)\n${batida ? `Meta batida! Você já passou ${brl(-falta)} da meta.` : `Falta para bater a meta: ${brl(falta)}`}\n\n${quando}${frase}`;
  const html = emailHTML({ titulo: batida ? `Meta batida em ${mesLabel(S.mes)}!` : `Falta pouco para a sua meta`, saudacao: `Olá, ${p.nome.split(' ')[0]}!`, intro: `Seus números de ${mesLabel(S.mes)}${ate ? ` (vendas até ${ate})` : ''}:`,
    linhas: [['Meta do mês', brl(meta)], ['Vendido até agora', brl(v), '#0E6B34']], barra: pctN(v, meta),
    destaque: { ok: batida, texto: batida ? `Meta batida! Você já passou ${brl(-falta)} da meta.` : `Falta para bater a meta: ${brl(falta)}` }, paragrafos: quando ? [quando.trim()] : [], frase });
  return { html, to: p.email, su: batida ? `Meta batida em ${mesLabel(S.mes)}! · Rede do Campo` : `Faltam ${brl(falta)} para a sua meta de ${mesLabel(S.mes)}`, body: `${corpo}\n\nRede do Campo - Trato Bom`, whats: zapFalta({ nome: p.nome.split(' ')[0], meta, v, falta, batida, ate, quando, frase }) };
}

async function vFechamento() {
  const d = await carregarMes(S.mes); const alt = await D.alteracoes().catch(() => []);
  const T = d.tot(d.vend); const G = d.geral.reduce((a, g) => a + Number(g.valor), 0);
  const falta = d.vend.filter((p) => !d.L[p.id] || d.L[p.id].vendido == null || (comissionado(p) && d.L[p.id].comissao == null));
  const prazo = d.m.prazo || quintoDiaUtil(S.mes); const fechado = d.m.status === 'fechado';
  shell('fechamento', `${topo('Relatórios e fechamento', 'O quadro do mês, calculado automaticamente', `<button class="btn sec" id="imprimir">${ic('print', 18)} Imprimir / PDF</button>`)}
<div class="so-print"><img src="logo.png" alt="" style="width:180px"><h2>Fechamento de comissões — ${mesLabel(S.mes)}${d.m.versao > 1 ? ' (versão corrigida ' + d.m.versao + ')' : ''}</h2><p>Pagamento até ${dataBR(prazo)}</p></div>
<div class="grid nao-print" style="grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr))">
<div class="card pad" style="display:flex;flex-direction:column;gap:12px"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${statusChip(d.m)}<span style="color:var(--suave)">${mesLabel(S.mes)}${d.m.versao > 1 ? ' · versão ' + d.m.versao : ''}</span></div>
<h2 style="font-size:28px">Fechamento do mês</h2>
<p style="margin:0;color:var(--suave);font-size:14px;line-height:1.5">${fechado ? 'Mês fechado e travado. O financeiro já vê o relatório para pagamento. Para corrigir algo, reabra o mês.' : 'Confira os valores. Ao fechar, o mês fica travado e o relatório fica liberado para o financeiro.'}</p>
${!fechado && falta.length ? `<div class="aviso laranja" style="margin:0">${ic('info')}<div>Faltam dados de: ${falta.map((p) => esc(p.nome)).join(', ')}</div></div>` : ''}
<label class="campo">Prazo de pagamento (5º dia útil — ajuste se houver feriado)<input class="inp" type="date" id="prazo" value="${prazo}"></label>
<label style="display:flex;gap:10px;align-items:flex-start;padding:12px;border-radius:12px;background:${d.m.visivel === false ? 'var(--alerta-bg)' : '#F3F7EF'}"><input type="checkbox" class="check" id="visivel" ${d.m.visivel === false ? '' : 'checked'}><span><b>Visível para a equipe</b><br><small style="color:var(--suave)">${d.m.visivel === false ? 'Oculto: só você vê os números deste mês. Ligue quando estiver conferido.' : 'Liberado: cada vendedor vê só a própria comissão; quem tem comissão geral vê a dele e o total da loja; o financeiro vê o relatório de pagamento.'}</small></span></label>
<div class="acoes">${fechado ? `<button class="btn perigo" id="reabrir">${ic('edit', 18)} Reabrir para correção</button><button class="btn sec" id="salvar-prazo">Salvar prazo</button>` : `<button class="btn" id="fechar">${ic('lock', 18)} Fechar e liberar ao financeiro</button>`}</div></div>
<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><h2 style="font-size:22px">Total do mês</h2>
<div><small style="color:var(--suave);font-weight:700">VENDIDO</small><div style="font-size:22px;font-weight:700;color:var(--g700)">${brl(T.vend)} ${chipPct(pctN(T.vend, T.meta))}</div></div>
<div><small style="color:var(--suave);font-weight:700">COMISSÕES DE VENDA</small><div style="font-size:20px;font-weight:700">${brl(T.com)}</div></div>
<div><small style="color:var(--suave);font-weight:700">COMISSÃO GERAL</small><div style="font-size:20px;font-weight:700">${brl(G)}</div></div>
<div style="border-top:1px solid var(--linha);padding-top:10px"><small style="color:var(--suave);font-weight:700">TOTAL A PAGAR</small><div style="font-family:'Barlow Condensed';font-size:32px;font-weight:700;color:var(--g700)">${brl(T.com + G)}</div></div></div></div>
${S.unidades.map((u) => tabelaUnidade(u, d.porUnid[u.id], d)).join('')}
${tabelaGeral(d.geral)}
${(() => { const tipoEm = S._emTipo || 'fecha', falta = tipoEm === 'falta' || tipoEm === 'inicio'; const lista = falta ? listaFalta(d) : destinatariosComissao(d); const semCel = falta ? lista.filter((x) => !celZap(x.p)).length : 0;
  return `<div class="card nao-print" style="margin-bottom:16px"><div class="pad" style="display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:center"><div style="flex:1 1 280px"><h2 style="font-size:23px">Enviar mensagens</h2>
<div class="abas" role="tablist" style="margin:8px 0"><button role="tab" data-emt="fecha" class="${falta ? '' : 'on'}">Fechamento da comissão</button><button role="tab" data-emt="inicio" class="${tipoEm === 'inicio' ? 'on' : ''}">Meta do mês</button><button role="tab" data-emt="falta" class="${tipoEm === 'falta' ? 'on' : ''}">Quanto falta para a meta</button></div>
<small style="color:var(--suave)">${tipoEm === 'inicio' ? 'Para o começo do mês: apresenta a meta do mês com incentivo (mês novo, nova chance), mostrando o que a pessoa já vendeu, quanto falta e a média por dia. Use <b>Copiar</b> ou <b>WhatsApp</b>, ou envie por e-mail.' : falta ? 'Para cada vendedor com meta: quanto já vendeu (último relatório importado), quanto falta e uma frase motivacional. Clique em <b>Copiar</b> e cole no WhatsApp da pessoa (ou use o e-mail). A mensagem é montada na hora, com os números da última importação.' : 'Cada botão abre o Gmail com o e-mail já escrito. Você confere e clica em Enviar.' + (fechado ? '' : ' <b style="color:var(--alerta-fg)">O mês ainda está aberto: o e-mail avisa que os valores podem mudar.</b>')}</small></div>
<div class="acoes">${lista.length ? `<button class="btn" id="em-dir">${ic('check', 18)} Enviar e-mail para todos (${lista.length})</button>` : ''}<button class="btn sec" id="em-todos">Gmail, um por um · <span id="em-cont">${lista.length ? '1 de ' + lista.length : 'ninguém'}</span></button>${falta ? '' : `<button class="btn sec" id="em-fin">${ic('coin', 18)} Enviar ao financeiro</button>`}</div></div>
${lista.map((x, i) => `<div class="lin" style="flex-wrap:wrap"><div class="t"><b>${esc(x.p.nome)}</b><small>${falta ? `meta ${brl(x.l.meta)} · vendido ${brl(x.l.vendido || 0)} · ${Number(x.l.vendido || 0) >= Number(x.l.meta) ? '<b style="color:var(--ok-fg)">meta batida</b>' : 'falta ' + brl(Number(x.l.meta) - Number(x.l.vendido || 0))}` : `${x.l ? 'vendas ' + (x.l.comissao != null ? brl(x.l.comissao) : '—') : ''}${x.l && x.g ? ' · ' : ''}${x.g ? 'comissão geral ' + brl(x.g.valor) : ''}`}</small></div><span class="chip ok" data-em-ok="${i}" style="display:none">${ic('check', 12)} aberto</span><div style="display:flex;gap:8px;flex-wrap:wrap">${falta ? `<button class="btn" data-copia="${i}" style="min-height:38px" aria-label="Copiar a mensagem de ${esc(x.p.nome)}">Copiar</button>` : ''}${falta && celZap(x.p) ? `<button class="btn sec" data-zap="${i}" style="min-height:38px" aria-label="WhatsApp para ${esc(x.p.nome)}">WhatsApp</button>` : ''}<button class="btn sec" data-env="${i}" style="min-height:38px" aria-label="Enviar e-mail agora para ${esc(x.p.nome)}">${ic('check', 16)} Enviar e-mail</button><button class="btn sec" data-em="${i}" style="min-height:38px" title="Abrir no Gmail para conferir antes de enviar" aria-label="Abrir no Gmail para ${esc(x.p.nome)}">Gmail</button></div></div>`).join('') || '<div class="vazio">Nenhum vendedor com meta neste mês.</div>'}</div>`; })()}
<div class="so-print"><p><b>Total a pagar: ${brl(T.com + G)}</b> (vendas ${brl(T.com)} + comissão geral ${brl(G)})</p></div>
<p style="font-size:13px;color:var(--suave)">* média com menos de 3 meses (vendedor novo).</p>
${alt.length ? `<div class="card pad nao-print"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px"><h2 style="font-size:22px">Registro de alterações</h2><a class="btn sec" href="#/historico">${ic('clock', 18)} Histórico completo</a></div>${alt.map((a) => `<div style="padding:8px 0;border-bottom:1px solid #F0ECE2;font-size:14px"><small style="color:var(--suave)">${new Date(a.em).toLocaleString('pt-BR')}</small><div>${esc(a.descricao)}</div></div>`).join('')}</div>` : ''}`);
  ligaMes();
  document.getElementById('imprimir').onclick = () => window.print();
  const modoFalta = S._emTipo === 'falta' || S._emTipo === 'inicio'; const lista = modoFalta ? listaFalta(d) : destinatariosComissao(d); const abertos = new Set();
  $app.querySelectorAll('[data-emt]').forEach((b) => (b.onclick = () => { S._emTipo = b.dataset.emt; render(); }));
  const marca = (i, txt) => { abertos.add(i); const ok = $app.querySelector(`[data-em-ok="${i}"]`); if (ok) { ok.style.display = ''; if (txt) ok.innerHTML = ic('check', 12) + ' ' + txt; }
    const prox = lista.findIndex((_, k) => !abertos.has(k)); const c = document.getElementById('em-cont'); if (c) c.textContent = prox < 0 ? 'todos abertos' : `${prox + 1} de ${lista.length}`; };
  const abre = (i) => { gmail(modoFalta ? textoFalta(lista[i], d, i) : emailComissao(lista[i], d.m)); marca(i); };
  $app.querySelectorAll('[data-em]').forEach((b) => (b.onclick = () => abre(Number(b.dataset.em))));
  const msgDe = (i) => { const e = modoFalta ? textoFalta(lista[i], d, i) : emailComissao(lista[i], d.m); return { para: e.to, assunto: e.su, texto: e.body, html: e.html, tipo: S._emTipo === 'inicio' ? 'meta' : modoFalta ? 'falta' : 'comissao' }; };
  $app.querySelectorAll('[data-env]').forEach((b) => (b.onclick = async () => { const i = Number(b.dataset.env);
    if (!confirm(`Enviar agora o e-mail para ${lista[i].p.nome} (${lista[i].p.email})?`)) return;
    b.disabled = true; b.textContent = 'Enviando…'; const r = await enviarDireto([msgDe(i)]); b.disabled = false;
    if (r && r.enviados) { marca(i, 'enviado'); b.textContent = 'Enviado ✓'; toast(`E-mail enviado para ${lista[i].p.nome.split(' ')[0]}.`); } else b.innerHTML = `${ic('check', 16)} Enviar e-mail`; }));
  const edir = document.getElementById('em-dir');
  if (edir) edir.onclick = async () => {
    if (!confirm(`Enviar ${lista.length} e-mails agora?\n\nCada pessoa recebe um e-mail separado, só com os próprios valores.`)) return;
    edir.disabled = true; edir.textContent = 'Enviando…'; const r = await enviarDireto(lista.map((_, i) => msgDe(i))); edir.disabled = false;
    if (r) { (r.resultados || []).forEach((x, i) => x.ok && marca(i, 'enviado')); edir.innerHTML = `${ic('check', 18)} Enviados ${r.enviados} de ${lista.length}`; if (r.enviados === lista.length) toast(`Pronto! ${r.enviados} e-mails enviados.`, 5000); }
    else edir.innerHTML = `${ic('check', 18)} Enviar e-mail para todos (${lista.length})`; };
  $app.querySelectorAll('[data-zap]').forEach((b) => (b.onclick = () => { const i = Number(b.dataset.zap);
    window.open(`https://wa.me/55${celZap(lista[i].p)}?text=${encodeURIComponent(textoFalta(lista[i], d, i).whats)}`, '_blank', 'noopener'); marca(i); }));
  $app.querySelectorAll('[data-copia]').forEach((b) => (b.onclick = async () => { const i = Number(b.dataset.copia); const t = textoFalta(lista[i], d, i).whats;
    try { await navigator.clipboard.writeText(t); toast(`Mensagem de ${lista[i].p.nome.split(' ')[0]} copiada. Cole no WhatsApp.`); } catch (e) { window.prompt('Copie a mensagem:', t); }
    marca(i); b.textContent = 'Copiada ✓'; }));
  const et = document.getElementById('em-todos');
  if (et) et.onclick = () => { const prox = lista.findIndex((_, k) => !abertos.has(k));
    if (prox < 0) { toast(lista.length ? 'Todas as mensagens já foram abertas.' : 'Ninguém para enviar.'); return; }
    if (!abertos.size) toast('Abre um e-mail por vez. Envie no Gmail e volte aqui para abrir o próximo.', 5000);
    abre(prox); };
  const ef = document.getElementById('em-fin');
  if (ef) ef.onclick = async () => { const e = emailFinanceiro(d, lista);
    if (!e.fin.length) { toast('Ninguém com perfil Financeiro cadastrado.'); return; }
    if (!fechado && !confirm(`${mesLabel(S.mes)} ainda não foi fechado. Mandar o relatório ao financeiro mesmo assim?`)) return;
    if (!confirm(`Enviar agora o relatório para ${e.fin.map((p) => p.nome).join(', ')}?`)) return;
    const r = await enviarDireto(e.fin.map((p) => ({ para: p.email, assunto: e.su, texto: e.body, html: e.html, tipo: 'financeiro' })));
    if (r && r.enviados) toast('Relatório enviado ao financeiro.', 4000); else if (confirm('Não deu para enviar direto. Abrir no Gmail?')) gmail(e); };
  const vis = document.getElementById('visivel');
  if (vis) vis.onchange = async () => { const v = vis.checked;
    if (!confirm(v ? `Liberar ${mesLabel(S.mes)} para a equipe ver?` : `Ocultar ${mesLabel(S.mes)} da equipe? Só você vai ver os números.`)) { vis.checked = !v; return; }
    try { await q(sb.from('meses').upsert({ mes: S.mes, visivel: v }, { onConflict: 'mes' })); toast(v ? 'Mês liberado para a equipe.' : 'Mês oculto da equipe.'); render(); } catch (e) { erro(e); vis.checked = !v; } };
  const salvaMes = async (status) => q(sb.from('meses').upsert({ mes: S.mes, status, prazo: document.getElementById('prazo').value || null }, { onConflict: 'mes' }));
  const f = document.getElementById('fechar');
  if (f) f.onclick = async () => {
    if (!confirm(`Fechar ${mesLabel(S.mes)}?${falta.length ? '\n\nAtenção: ainda faltam dados de ' + falta.length + ' vendedor(es).' : ''}\n\nO mês fica travado e o relatório é liberado para o financeiro.`)) return;
    try { await salvaMes('fechado'); } catch (e) { erro(e); return; }
    const dd = { ...d, m: { ...d.m, status: 'fechado', prazo: document.getElementById('prazo').value || d.m.prazo } }; const e = emailFinanceiro(dd, destinatariosComissao(d));
    if (e.fin.length && confirm(`Mês fechado e liberado ao financeiro.\n\nEnviar agora o relatório por e-mail para ${e.fin.map((p) => p.nome).join(', ')}?`)) {
      const r = await enviarDireto(e.fin.map((p) => ({ para: p.email, assunto: e.su, texto: e.body, html: e.html, tipo: 'financeiro' })));
      if (r && r.enviados) toast('Mês fechado e relatório enviado ao financeiro.', 4000); else if (confirm('Não deu para enviar direto. Abrir no Gmail?')) gmail(e);
    } else toast('Mês fechado e liberado ao financeiro.');
    render(); };
  const r = document.getElementById('reabrir');
  if (r) r.onclick = async () => { if (!confirm('Reabrir o mês para correção? Ao fechar de novo, o relatório vira uma versão corrigida.')) return; try { await salvaMes('aberto'); toast('Mês reaberto.'); render(); } catch (e) { erro(e); } };
  const sp = document.getElementById('salvar-prazo');
  if (sp) sp.onclick = async () => { try { await q(sb.from('meses').update({ prazo: document.getElementById('prazo').value || null }).eq('mes', S.mes)); toast('Prazo salvo.'); } catch (e) { erro(e); } };
}

async function vGeral() {
  await D.unidades();
  const [res, geral] = await Promise.all([D.resumo(S.mes), D.geral(S.mes)]);
  const cards = res.map((u) => { const p = u.meta_loja ? pctN(u.vendido, u.meta_loja) : null; return `<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><div style="display:flex;justify-content:space-between"><h2 style="font-size:23px">${esc(u.nome)}</h2>${chipPct(p)}</div>
<div style="font-family:'Barlow Condensed';font-size:32px;font-weight:700;color:var(--madeira)">${brl(u.vendido)}</div><small style="color:var(--suave)">${u.meta_loja != null ? 'vendido de ' + brl(u.meta_loja) + ' (meta da loja)' : 'Meta da loja não definida — defina em Lançar comissões'}</small>${barra(p)}
${u.meta_loja != null ? (u.bateu ? '<div class="aviso amarelo" style="margin:0"><b>Meta batida — comissão geral liberada</b></div>' : '<div class="aviso laranja" style="margin:0"><b>Meta não batida — comissão geral fica zerada</b></div>') : ''}</div>`; }).join('');
  shell('geral', `${topo('Comissão geral', 'Percentual sobre o vendido da unidade, só se a unidade bater a meta da loja')}
<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr))">${cards}</div>
<div class="aviso">${ic('info')}<div>Cada colaborador é configurado em <a href="#/pessoas">Pessoas e permissões</a> com a <b>unidade-base</b> e o <b>percentual</b>. O cálculo é automático.</div></div>
${tabelaGeral(geral) || '<div class="card vazio">Nenhum colaborador com comissão geral cadastrado.</div>'}`);
  ligaMes();
}

async function vPagar() {
  await D.unidades();
  // só nome, loja e valor a pagar (o financeiro não lê cadastro nem metas da equipe)
  const [pg, m, pags, fa] = await Promise.all([q(sb.rpc('pagar_mes', { p_mes: S.mes })), D.mes(S.mes), D.pagamentos(S.mes), S.me.is_admin ? { html: '', ligar() {} } : faixaAvisos(S.me)]);
  const PG = {}; pags.forEach((x) => (PG[x.pessoa + ':' + x.tipo] = x));
  const itens = pg.map((x) => ({ pessoa: x.pessoa, nome: x.nome, unid: x.unidade, tipo: x.tipo, desc: x.descricao, valor: Number(x.valor) }));
  // financeiro: no começo do mês abre direto no último mês fechado (o que tem para pagar)
  if (!S.me.is_admin && m.status !== 'fechado' && !S._pagarAuto) { S._pagarAuto = true;
    const ant = await D.mes(addMes(S.mes, -1)); if (ant.status === 'fechado') { S.mes = addMes(S.mes, -1); return vPagar(); } }
  const fechado = m.status === 'fechado'; const total = itens.reduce((a, x) => a + x.valor, 0);
  const pagos = itens.filter((x) => PG[x.pessoa + ':' + x.tipo] && PG[x.pessoa + ':' + x.tipo].pago).length;
  const podeVer = fechado || S.me.is_admin;
  const blocos = S.unidades.map((u) => { const li = itens.filter((x) => x.unid === u.id).sort((a, b) => a.nome.localeCompare(b.nome)); if (!li.length) return '';
    const st = li.reduce((a, x) => a + x.valor, 0);
    const linhas = li.map((x) => { const pg = PG[x.pessoa + ':' + x.tipo]; const ok = pg && pg.pago;
      return `<div class="lin"><input type="checkbox" class="check nao-print" data-pg="${x.pessoa}|${x.tipo}" ${ok ? 'checked' : ''} ${fechado ? '' : 'disabled'} aria-label="Marcar ${esc(x.nome)} como pago"><div class="t"><b>${esc(x.nome)}</b><small>${esc(x.desc)}</small></div><div class="v"><b>${brl(x.valor)}</b><span class="chip ${ok ? 'ok' : 'sol'}">${ok ? 'Pago' : 'A pagar'}</span></div></div>`; }).join('');
    return `<div class="card" style="margin-bottom:16px"><div class="cab-unid">${ic('shop')}<h3>${esc(u.nome)}</h3></div>${linhas}<div class="lin" style="background:#F3F7EF;font-weight:700;color:var(--g900)"><div class="t">Total ${curtoUnid(u.id)}</div><div class="v">${brl(st)}</div></div></div>`; }).join('');
  shell('pagar', `${topo('Comissões a pagar', 'Relatório liberado no fechamento do mês', podeVer ? `<button class="btn sec" id="imprimir">${ic('print', 18)} Imprimir / PDF</button>` : '')}${fa.html}
${!podeVer ? `<div class="card vazio">${ic('clock', 28)}<p><b>${mesLabel(S.mes)} ainda não foi fechado.</b><br>O relatório aparece aqui assim que o administrador fechar o mês.</p></div>` : `
${!fechado ? `<div class="aviso laranja">${ic('info')}<div>Este mês ainda está <b>em aberto</b>: os valores podem mudar até o fechamento.</div></div>` : ''}
<div class="hero"><div style="display:flex;flex-wrap:wrap;gap:16px;justify-content:space-between;align-items:center"><div><small>Total a pagar · ${mesLabel(S.mes)}${m.versao > 1 ? ' · versão corrigida' : ''}</small><div class="big">${brl(total)}</div><div style="color:#CFE3CF;font-size:14px">${itens.length} pagamentos · ${pagos} marcados como pagos</div></div>
<div style="background:var(--sol);color:#2B2010;border-radius:14px;padding:12px 16px"><b style="font-size:17px">Pagar até ${dataBR(m.prazo || quintoDiaUtil(S.mes))}</b><div style="font-size:13px">5º dia útil (ajustável no fechamento)</div></div></div></div>
${blocos || '<div class="card vazio">Nenhuma comissão neste mês.</div>'}`}`);
  ligaMes();
  const im = document.getElementById('imprimir'); if (im) im.onclick = () => window.print(); fa.ligar();
  $app.querySelectorAll('[data-pg]').forEach((c) => (c.onchange = async () => { const [pessoa, tipo] = c.dataset.pg.split('|');
    try { await q(sb.from('pagamentos').upsert({ pessoa, mes: S.mes, tipo, pago: c.checked, pago_em: c.checked ? new Date().toISOString() : null, pago_por: S.me.id }, { onConflict: 'pessoa,mes,tipo' })); toast(c.checked ? 'Marcado como pago.' : 'Desmarcado.'); render(); } catch (e) { erro(e); c.checked = !c.checked; } }));
}

// "Ver como o vendedor vê": o admin abre #/ver?p=<id> e enxerga exatamente o painel da pessoa (só leitura)
async function vVer() {
  const id = param('p'); await D.unidades();
  const ps = await D.pessoas(); const alvo = ps.find((x) => x.id === id);
  if (!alvo) {
    const op = ps.filter((x) => x.ativo && x.id !== S.me.id);
    shell('ver', `${topo('Ver como a pessoa vê', 'Escolha a pessoa: o sistema inteiro fica como ela vê (menu e telas), sem poder alterar nada', '', false)}<div class="card">${op.map((x) => `<a class="lin" href="#/ver?p=${x.id}" style="text-decoration:none">${ic('eye')}<div class="t"><b>${esc(x.nome)}</b><small>${curtoUnid(x.unidade)}</small></div></a>`).join('') || '<div class="vazio">Ninguém para mostrar.</div>'}</div>`);
    return;
  }
  verComo(alvo);
}
/* "Ver como": o sistema inteiro (menu, telas, celular) fica como a pessoa vê, em somente leitura. O acesso continua sendo o do admin. */
const papelDe = (m) => (m.is_admin && m.soLeitura ? 'Administrador · leitura' : m.is_admin ? 'Administrador' : m.is_financeiro ? 'Financeiro' : m.is_vendedor ? 'Vendedor' : 'Colaborador');
function verComo(alvo) {
  const sim = { ...alvo }; if (sim.is_leitura && !sim.is_admin) { sim.is_admin = true; sim.soLeitura = true; }
  sim._papel = papelDe(sim); sim.soLeitura = true; sim._sim = true;
  S.eu = S.eu || S.me; S.me = sim; S._prd = null;
  const r = rotaPadrao(); if (location.hash === '#/' + r) render(); else location.hash = '#/' + r;
}
function sairVerComo() { if (!S.eu) return; S.me = S.eu; S.eu = null; S._prd = null; location.hash = '#/pessoas'; render(); }
/* Até quando vão as vendas importadas (faturamento) da loja da pessoa — para saber se está atualizado */
async function faixaAtualizacao(me) {
  const ua = await q(sb.rpc('ultima_atualizacao', { p_mes: S.mes })).catch(() => []);
  if (!ua.length) return `<div class="atualiz nao-print">${ic('clock', 18)}<div>As vendas de ${mesLabel(S.mes)} ainda não foram importadas.</div></div>`;
  const doMeu = ua.filter((u) => u.unidade === me.unidade); const lista = doMeu.length ? doMeu : ua;
  const hoje = hojeISO(), mesAtual = hoje.slice(0, 7) === S.mes.slice(0, 7);
  const txt = lista.map((u) => { const quando = new Date(u.em); const d = quando.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), h = quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return `${lista.length > 1 || !doMeu.length ? `<b>${curtoUnid(u.unidade)}:</b> ` : ''}Vendas até <b>${u.ate ? dataBR(u.ate).slice(0, 5) : '—'}</b> · atualizado em ${d} às ${h}`; }).join('<br>');
  const sc = me.unidade ? (await buscarSinc([me.unidade]))[0] : null;
  if (sc) { const u = doMeu[0]; return `<div class="atualiz nao-print${sc.parou ? ' velho' : ''}">${ic('clock', 18)}<div>${u && u.ate ? `Vendas até <b>${dataBR(u.ate).slice(0, 5)}</b> · ` : ''}${sc.parou ? 'sem atualizar desde' : 'atualizado em'} <b>${quandoSinc(sc.em)}</b>${sc.parou ? '<br><small>Vendas feitas depois disso ainda não aparecem aqui.</small>' : ''}</div></div>`; }
  const ate = lista.map((u) => u.ate).filter(Boolean).sort()[0];
  const velho = mesAtual && ate && Math.round((Date.parse(hoje) - Date.parse(ate)) / 86400000) >= 2;
  return `<div class="atualiz nao-print${velho ? ' velho' : ''}">${ic('clock', 18)}<div>${txt}${velho ? '<br><small>Os números podem estar desatualizados: as vendas dos últimos dias ainda não foram importadas.</small>' : ''}</div></div>`;
}
/* Ranking para a equipe: posição, nome, loja e vendido (meta, % e comissão dos outros não aparecem) */
async function cardRankingEquipe(me, vendo) {
  const rk = await q(sb.rpc('ranking_equipe', { p_mes: S.mes })).catch(() => []);
  if (!rk.length) return '';
  const ehEu = (r) => (vendo ? r.nome === me.nome : r.eu);
  const eu = rk.find(ehEu); const med = ['🥇', '🥈', '🥉'];
  const linhas = rk.map((r) => `<div class="rk-lin${ehEu(r) ? ' eu' : ''}"><span class="rk-pos${r.pos <= 3 ? ' top' : ''}">${r.pos <= 3 ? med[r.pos - 1] : r.pos + 'º'}</span><b class="rk-nome">${esc(r.nome)}${ehEu(r) ? ' <span class="chip sol">você</span>' : ''}</b><span class="rk-dir"><b class="rk-val">${r.vendido != null ? brl(r.vendido) : ''}</b><span class="rk-loja">${curtoUnid(r.unidade)}</span></span></div>`).join('');
  return `<div class="card pad" style="margin-top:16px"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap"><h2 style="font-size:23px">Ranking do mês</h2><small style="color:var(--suave)">Quem mais vendeu em ${mesLabel(S.mes)} · as duas lojas</small></div>
${eu ? `<div class="rk-voce">Você está em <b>${eu.pos}º lugar</b> de ${rk.length}${eu.pos === 1 ? '. Parabéns, você lidera o mês! 🏆' : eu.pos <= 3 ? '. Você está no pódio, continue assim!' : '. Cada venda pode te fazer subir!'}</div>` : ''}
<div class="rk-lista">${linhas}</div><small style="display:block;margin-top:10px;color:var(--suave)">Valor vendido (faturado) no mês. Atualiza a cada importação de vendas.</small></div>`;
}
// Meu painel: atalhos do que é da pessoa hoje (tarefas, mensagens, preços)
/* Meta do dia de cada loja e resultado do dia (Início de todo mundo). A conta é feita no banco: (meta do mês − vendido até ontem) ÷ dias de
   trabalho que faltam. O resultado do dia muda ao vivo, desde a primeira venda; antes dela, mostra o último dia com venda. Top 3: nome, loja e valor vendido no dia. */
async function cardLojasDia() {
  const r = await q(sb.rpc('lojas_dia')).catch(() => null); if (!r || !r.lojas || !r.lojas.length) return ''; S._ldEm = Date.now();
  const at = r.atualizado_em ? new Date(r.atualizado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '', R = r.resultado;
  const loja = (l) => { const md = Number(l.meta_dia), hj = Number(l.hoje), pc = md > 0 ? Math.round((hj / md) * 100) : 0, ok = l.batida || (md > 0 && hj >= md);
    return `<div class="vd-l ld-l${ok ? ' ld-ok' : ''}"><div class="vd-cab"><b>${esc(curtoUnid(l.unidade))}</b>${l.batida ? '<span class="chip ok">Meta do mês batida 🏆</span>' : r.trabalha ? `<span class="chip ${ok ? 'ok' : 'sol'}">${ok ? 'Meta do dia batida 🎉' : pc + '%'}</span>` : ''}</div>
${l.batida ? `<small>Vendido hoje</small><div class="vd-v">${brl(hj)}</div>` : `<small>${r.trabalha ? 'Meta de hoje' : 'Meta por dia, a partir do próximo dia de trabalho'}</small><div class="vd-v">${brl(md)}</div>${r.trabalha ? `<div class="barra ld-b"><i style="width:${Math.max(0, Math.min(100, pc))}%"></i></div><small>Vendido hoje: <b>${brl(hj)}</b>${ok ? '' : ` · faltam <b>${brl(md - hj)}</b>`}</small>` : ''}`}</div>`; };
  const quando = R && (R.dia === hojeISO() ? 'de hoje' : R.dia === addDiaISO(hojeISO(), -1) ? 'de ontem' : `de ${new Date(R.dia + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long' })}, ${pcDia(R.dia)}`);
  const empate = R && R.lojas.length > 1 && Number(R.lojas[0].valor) === Number(R.lojas[1].valor);
  return `<div class="card pad" id="ld-card" style="margin-bottom:18px"><div class="at-cab"><h2>🎯 Meta do dia das lojas</h2><small>${at ? `vendas até ${at}` : ''}</small></div><div class="vd-grid">${r.lojas.map(loja).join('')}</div>
<small class="ld-pe">É quanto cada loja precisa vender por dia para bater a meta do mês${r.dias ? `, contando ${r.dias} dia${r.dias > 1 ? 's' : ''} de trabalho (o sábado pesa menos, porque a loja fecha mais cedo)` : ''}.</small>
${R ? `<div class="ld-res"><h3>${R.parcial ? 'Resultado de hoje, até agora' : `Resultado ${quando}`}</h3><div class="ld-g"><div><span class="ld-e" aria-hidden="true">🏆</span><div><small>${empate ? 'Empate' : R.parcial ? 'Loja que mais vendeu até agora' : 'Loja que mais vendeu'}</small><b>${empate ? 'As duas lojas' : esc(curtoUnid(R.lojas[0].unidade))}</b><small>${R.lojas.map((l) => `${esc(curtoUnid(l.unidade))} ${brl(l.valor)}${l.pc != null ? ` (${l.pc}% da meta do dia)` : ''}`).join('<br>')}</small></div></div>
${R.top && R.top.length ? `<div><span class="ld-e" aria-hidden="true">⭐</span><div class="ld-top"><small>${R.top.length > 1 ? `Top ${R.top.length} do dia` : 'Destaque do dia'}</small>${R.top.map((x, i) => `<div><span aria-label="${i + 1}º lugar">${['🥇', '🥈', '🥉'][i]}</span><b>${esc(x.nome)}</b><small style="text-align:right">${x.valor != null ? `<b style="display:block;font:600 16px Barlow,sans-serif;color:var(--g900);white-space:nowrap">${brl(x.valor)}</b>` : ''}${esc(curtoUnid(x.unidade))}</small></div>`).join('')}</div></div>` : ''}</div>${R.parcial ? '<small class="ld-pe">Muda durante o dia, junto com as vendas, a cada 15 minutos.</small>' : ''}</div>` : ''}</div>`;
}
// com o Início aberto, o cartão se renova sozinho (sem recarregar a tela)
async function atualizaLojasDia() {
  if (document.hidden || !document.getElementById('ld-card') || Date.now() - (S._ldEm || 0) < 120000) return;
  const h = await cardLojasDia(), c = document.getElementById('ld-card'); if (h && c) c.outerHTML = h;
}
function cardSeuMes(me, hist, ocultos) {
  let mesH = '';
  const l = !ocultos.some((x) => x.mes === S.mes) && hist.find((x) => x.mes === S.mes);
  if (l && l.vendido != null) { const p = me.sem_comissao ? null : pctN(Number(l.vendido) || 0, l.meta);
    mesH = `<div class="card pad" style="margin-bottom:18px"><div class="at-cab"><h2 style="font-size:23px">Seu mês · ${mesLabel(S.mes)}</h2><a href="#/meu" class="at-mais">Ver meu painel →</a></div>
<div style="display:flex;align-items:baseline;gap:12px;flex-wrap:wrap"><div class="vd-v">${brl(l.vendido)}</div>${p != null ? `<small style="color:var(--suave)">de ${brl(l.meta)} da meta</small>${chipPct(p)}` : '<small style="color:var(--suave)">vendido no mês</small>'}</div>${p != null ? barra(p) : ''}</div>`; }
  return mesH;
}
/* Inicio de quem e do financeiro e tambem vende: os mesmos cartoes dos outros vendedores */
async function blocoVendedor(me, sim) {
  const [md, hist, ocultos, rk] = await Promise.all([cardMetaDia(me, sim), D.meus(me.id).catch(() => []), q(sb.from('meses').select('mes').eq('visivel', false)).catch(() => []), cardRankingEquipe(me, sim)]);
  return md + cardSeuMes(me, hist, ocultos) + (rk ? rk.replace('style="margin-top:16px"', 'style="margin-bottom:18px"') : '');
}
async function vInicioEquipe() {
  const me = S.me, sim = !!me._sim, hoje = hojeISO();
  let [ld, fa, tf, ch, hist, ocultos, fg] = await Promise.all([cardLojasDia(), faixaAvisos(me, sim),
    q(sb.from('tarefas').select('id,data,titulo').eq('responsavel', me.id).eq('excluida', false).eq('aprovacao', 'aprovada').eq('status', 'aberta').lte('data', addDiaISO(hoje, 7)).gte('data', addDiaISO(hoje, -14)).order('data')).catch(() => []),
    sim ? 0 : q(sb.rpc('chat_nao_lidas')).catch(() => 0), me.is_vendedor ? D.meus(me.id).catch(() => []) : [], q(sb.from('meses').select('mes').eq('visivel', false)).catch(() => []),
    q(sb.from('tarefa_folgas').select('data,obs').eq('pessoa', me.id).gte('data', hoje).lte('data', addDiaISO(hoje, 7)).order('data')).catch(() => [])]);
  const fut = tf.filter((x) => x.data > hoje); tf = tf.filter((x) => x.data <= hoje);
  const atr = tf.filter((x) => x.data < hoje).length, C = [];
  const fgHoje = fg.find((x) => x.data === hoje), fgProx = fg.find((x) => x.data > hoje);
  if (fgHoje) C.push(cartaoAt({ e: '🌴', tit: 'Hoje é sua folga!', val: '', sub: fgHoje.obs ? esc(fgHoje.obs) : 'Bom descanso.', href: '#/tarefas', nivel: 'sol', lbl: 'Ver' }));
  if (tf.length) C.push(cartaoAt({ e: '📋', tit: 'Suas tarefas', val: `${tf.length} pendente${tf.length > 1 ? 's' : ''}`, sub: atr ? `${atr} de dias anteriores` : 'para hoje', href: '#/tarefas', nivel: atr ? 'al' : 'sol', lbl: 'Fazer' }));
  if (fut.length) C.push(cartaoProximas(fut, hoje));
  if (fgProx) C.push(cartaoAt({ e: '🌴', tit: 'Sua próxima folga', val: fgProx.data === addDiaISO(hoje, 1) ? 'amanhã' : dataCurta(fgProx.data), sub: fgProx.obs ? esc(fgProx.obs) : '', href: '#/tarefas', nivel: 'leve', lbl: 'Ver' }));
  if (Number(ch)) C.push(cartaoAt({ e: '💬', tit: 'Mensagens', val: `${ch} não lida${ch > 1 ? 's' : ''}`, href: '#/chat', nivel: 'sol', lbl: 'Abrir' }));
  const hojeAniv = (S.aniv || []).filter((a) => a.hoje);
  if (hojeAniv.length) C.push(cartaoAt({ e: '🎂', tit: 'Aniversário hoje', val: hojeAniv.map((a) => esc(a.nome.split(' ')[0])).join(', '), sub: 'Mande os parabéns!', href: '#/chat', nivel: 'sol', lbl: 'Mensagem' }));
  const atencao = `<div class="card pad at-box"><div class="at-cab"><h2>⚠️ Precisa de atenção</h2><small>${new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }).replace(/^./, (c) => c.toUpperCase())}</small></div>
${C.length ? `<div class="at-lista">${C.join('')}</div>` : '<div class="at-ok">✅ <b>Tudo em dia!</b> Nenhuma tarefa pendente.</div>'}</div>`;
  // seu mês (só se os números já foram liberados)
  const mesH = cardSeuMes(me, hist, ocultos);
  const vend = me.is_vendedor && !me.sem_comissao;
  const [md, rk] = vend ? await Promise.all([cardMetaDia(me, sim), cardRankingEquipe(me, sim)]) : ['', ''];
  shell('inicio', `${topo('Olá, ' + esc(me.nome.split(' ')[0]), 'O que tem para você hoje')}${caixaOnline()}${saudacaoEsp(me, { avisos: fa.n })}${fa.html}${ld}${atencao}${md}${mesH}${rk ? rk.replace('style="margin-top:16px"', 'style="margin-bottom:18px"') : ''}${cardProxAniversarios()}`);
  ligaMes(); fa.ligar();
}
async function vMeu(alvo) {
  const me = alvo || S.me; const vendo = !!alvo; await D.unidades();
  let [hist, m, geral, fa, ocultos] = await Promise.all([me.is_vendedor ? D.meus(me.id) : [], D.mes(S.mes), Number(me.pct_geral) > 0 ? D.geral(S.mes) : [], faixaAvisos(me, vendo), q(sb.from('meses').select('mes').eq('visivel', false)).catch(() => [])]);
  // meses ocultos pelo admin não aparecem para a equipe (o banco já bloqueia; aqui vale também para o "ver como")
  const OC = new Set(ocultos.map((x) => x.mes)); const mesOculto = OC.has(S.mes);
  hist = hist.filter((x) => !OC.has(x.mes)); if (mesOculto) geral = [];
  const l = hist.find((x) => x.mes === S.mes); const fechado = m.status === 'fechado';
  const med = medias(hist, S.mes)[me.id];
  let html = (vendo && !S.me._sim ? `<div class="aviso amarelo nao-print">${ic('eye')}<div style="flex:1"><b>Você está vendo o painel de ${esc(me.nome)}</b>, exatamente como ${esc(me.nome.split(' ')[0])} vê. Somente leitura.</div><a class="btn sec" href="#/ver" style="min-height:38px">${ic('back', 16)} Outra pessoa</a></div>` : '')
    + topo('Olá, ' + esc(me.nome), 'Seus números de ' + mesLabel(S.mes)) + saudacaoEsp(me, { avisos: fa.n }) + fa.html + (me.is_vendedor ? await faixaAtualizacao(me) : '');
  if (me.is_vendedor && (!vendo || S.me._sim) && !mesOculto) html += `<a class="card pad mv-link nao-print" href="#/minhasvendas">${ic('trend')}<span>Ver minhas vendas, nota por nota</span></a>`;
  if (me.is_vendedor && me.sem_comissao) {
    html += l && l.vendido != null ? `<div class="hero"><small>Vendido no mês</small><div class="big">${brl(l.vendido)}</div><div style="color:#CFE3CF;font-size:14px;margin-top:6px">Suas vendas entram no total da loja ${curtoUnid(me.unidade)}.</div></div>`
      : `<div class="card vazio" style="margin-bottom:16px">Os números de ${mesLabel(S.mes)} ${mesOculto ? 'ainda estão em conferência e serão liberados em breve' : 'ainda não foram lançados'}.</div>`;
  } else if (me.is_vendedor) {
    const p = l ? pctN(Number(l.vendido) || 0, l.meta) : null;
    html += l && (l.vendido != null || l.meta != null) ? `<div class="hero"><small>${l.vendido == null ? 'Sua meta de ' + mesLabel(S.mes) + ' · as vendas aparecem conforme forem importadas' : 'Vendido no mês'}</small><div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:10px"><span class="big">${brl(Number(l.vendido) || 0)}</span><span style="color:#CFE3CF">de ${l.meta != null ? brl(l.meta) : '—'}</span></div><div class="barra"><i style="width:${Math.min(100, p || 0)}%"></i></div>
<div style="display:flex;justify-content:space-between;margin-top:8px;color:#CFE3CF;font-size:14px"><span>${p != null && p >= 100 ? 'Meta batida!' : p != null ? 'Faltam ' + brl(Math.max(0, l.meta - (Number(l.vendido) || 0))) : ''}</span><b style="color:var(--sol)">${p != null ? Math.round(p) + '%' : ''}</b></div></div>`
      : `<div class="card vazio" style="margin-bottom:16px">Os números de ${mesLabel(S.mes)} ${mesOculto ? 'ainda estão em conferência e serão liberados em breve' : 'ainda não foram lançados'}.</div>`;
    html += await cardMetaDia(me, vendo);
    html += `<div class="grid"><div class="card pad kpi"><div class="rot"><span class="ico">${ic('coin')}</span>Minha comissão</div><div class="val" style="color:var(--g700)">${l && l.comissao != null ? brl(l.comissao) : '—'}</div><small>${naoBateu(l) ? `<b style="color:var(--alerta-fg)">Meta não batida: sem comissão da Tabela neste mês.</b> ` : ''}${l && Number(l.comissao_especial) ? `Inclui combinado especial de ${brl(l.comissao_especial)}. ` : ''}${l && l.liquidado != null ? 'Sobre ' + brl(l.liquidado) + ' recebidos no mês · ' : ''}${fechado ? 'Mês fechado · pagamento até ' + dataBR(m.prazo || quintoDiaUtil(S.mes)) : 'Em conferência: pode mudar até o fechamento'}</small></div>
<div class="card pad kpi"><div class="rot"><span class="ico">${ic('trend')}</span>Média dos últimos meses</div><div class="val">${med ? brl(med.media) : '—'}</div><small>${med ? (med.meses < 3 ? (med.meses === 1 ? 'com 1 mês de histórico' : 'com ' + med.meses + ' meses de histórico') : 'últimos 3 meses') : 'ainda sem histórico'}</small></div></div>`;
    html += await cardRankingEquipe(me, vendo);
    const rows = hist.map((x) => `<tr><td><b>${mesCurto(x.mes)}</b></td><td class="r">${x.meta != null ? brl(x.meta) : '—'}</td><td class="r">${x.vendido != null ? brl(x.vendido) : '—'}</td><td class="c">${chipPct(pctN(x.vendido, x.meta))}</td><td class="r verde">${x.comissao != null ? brl(x.comissao) : '—'}</td></tr>`).join('');
    const mrows = hist.map((x) => `<div class="lin"><div class="t"><b>${mesCurto(x.mes)}</b><small>Vendido ${x.vendido != null ? brl(x.vendido) : '—'}</small></div><div class="v"><b>${x.comissao != null ? brl(x.comissao) : '—'}</b>${chipPct(pctN(x.vendido, x.meta))}</div></div>`).join('');
    html += `<div class="card"><div class="pad"><h2 style="font-size:23px">Meu histórico</h2></div>${hist.length ? `<div class="desk tab-wrap"><table><thead><tr><th>Mês</th><th class="r">Meta</th><th class="r">Vendido</th><th class="c">%</th><th class="r">Comissão</th></tr></thead><tbody>${rows}</tbody></table></div><div class="mob">${mrows}</div>` : '<div class="vazio">Sem lançamentos ainda.</div>'}</div>`;
  }
  if (Number(me.pct_geral) > 0) {
    const g = geral.find((x) => x.pessoa === me.id);
    html += `<div class="card pad" style="margin-top:16px"><h2 style="font-size:23px">Comissão geral · ${curtoUnid(me.base_geral)}</h2>${g ? `<p style="margin:8px 0;color:var(--suave)">Vendido na unidade: <b style="color:var(--madeira)">${brl(g.vendido_base)}</b> de ${g.meta_loja != null ? brl(g.meta_loja) : 'meta não definida'} ${g.meta_loja ? chipPct(pctN(g.vendido_base, g.meta_loja)) : ''}</p>
<div style="font-family:'Barlow Condensed';font-size:36px;font-weight:700;color:${Number(g.valor) ? 'var(--g700)' : 'var(--alerta-fg)'}">${brl(g.valor)}</div><small style="color:var(--suave)">${g.bateu ? (g.liquidado_base != null ? String(g.pct).replace('.', ',') + '% sobre o liquidado da unidade (' + brl(g.liquidado_base) + ' recebidos)' : 'Aguardando os liquidados do mês') : 'A unidade não bateu a meta da loja neste mês'} · ${fechado ? 'mês fechado' : 'em conferência'}</small>` : '<p class="vazio">Ainda não calculada para este mês.</p>'}</div>`;
  }
  shell(vendo && !S.me._sim ? 'ver' : 'meu', html); ligaMes(); fa.ligar();
}

/* ---------------- Minhas vendas: cada vendedor confere as próprias notas (o banco só devolve as dele: minhas_vendas) ---------------- */
async function vMinhasVendas() {
  const me = S.me, vendo = !!me._sim; await D.unidades();
  const [r, faixa] = await Promise.all([q(sb.rpc('minhas_vendas', vendo ? { p_mes: S.mes, p_pessoa: me.id } : { p_mes: S.mes })), faixaAtualizacao(me)]);
  const notas = (r.notas || []).map((n) => ({ ...n, v: Number(n.v) || 0, num: semZeros(n.n) }));
  const soma = (l) => l.reduce((a, n) => a + n.v, 0), qt = (n, s, p) => `${n} ${n === 1 ? s : p}`;
  const dev = notas.filter((n) => n.dev), ven = notas.filter((n) => !n.dev), total = soma(notas), meta = Number(r.meta) || 0;
  const duas = new Set(notas.map((n) => n.u)).size > 1, p = pctN(total, meta);
  const SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const diaTxt = (d) => (d ? `${dataBR(d).slice(0, 5)} · ${SEM[new Date(d + 'T12:00:00').getDay()]}` : 'Sem data');
  const linha = (n, comData) => `<div class="lin mv-nota"><div class="t"><b>Nota ${esc(n.num)}${n.dev ? ' <span class="chip al">Devolução</span>' : ''}</b><small>${esc(n.c || 'Sem nome do cliente')}${comData ? ' · ' + dataBR(n.d) : ''}${duas ? ' · ' + curtoUnid(n.u) : ''}</small></div><div class="v"><b${n.dev ? ' style="color:var(--alerta-fg)"' : ''}>${brl(n.v)}</b></div></div>`;
  let html = topo('Minhas vendas', 'Confira nota por nota o que conta para você em ' + mesLabel(S.mes)) + faixa;
  if (r.oculto) html += `<div class="card vazio">Os números de ${mesLabel(S.mes)} ainda estão em conferência e serão liberados em breve.</div>`;
  else if (!notas.length) html += `<div class="card vazio">Nenhuma venda sua em ${mesLabel(S.mes)} até agora.</div>`;
  else {
    const porDia = new Map(); notas.forEach((n) => { const k = n.d || ''; porDia.has(k) ? porDia.get(k).push(n) : porDia.set(k, [n]); });
    html += `<div class="hero"><small>Vendido no mês</small><div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:10px"><span class="big">${brl(total)}</span>${meta ? `<span style="color:#CFE3CF">de ${brl(meta)}</span>` : ''}</div>${meta ? `<div class="barra"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></div><div style="display:flex;justify-content:space-between;margin-top:8px;color:#CFE3CF;font-size:14px"><span>${total >= meta ? 'Meta batida!' : 'Faltam ' + brl(meta - total)}</span><b style="color:var(--sol)">${Math.floor(p)}%</b></div>` : ''}</div>
<div class="grid"><div class="card pad kpi"><div class="rot"><span class="ico">${ic('trend')}</span>Vendas</div><div class="val">${brl(soma(ven))}</div><small>${qt(ven.length, 'nota', 'notas')}</small></div>
<div class="card pad kpi"><div class="rot"><span class="ico">${ic('back')}</span>Devoluções</div><div class="val">${brl(soma(dev))}</div><small>${dev.length ? qt(dev.length, 'nota', 'notas') + (dev.length === 1 ? ' · já descontada do total' : ' · já descontadas do total') : 'nenhuma neste mês'}</small></div></div>
<div class="card" style="margin-top:16px"><div class="pad"><h2 style="font-size:23px;margin-bottom:8px">Nota por nota</h2><input class="inp" id="mv-busca" type="search" inputmode="search" autocomplete="off" placeholder="Número da nota ou cliente" aria-label="Procurar pelo número da nota ou cliente"></div>
<div id="mv-achados" aria-live="polite" hidden></div>
<div id="mv-dias">${[...porDia].map(([d, l]) => `<details class="mv-dia"><summary class="lin"><div class="t"><b>${diaTxt(d)}</b><small>${qt(l.length, 'nota', 'notas')}</small></div><div class="v"><b>${brl(soma(l))}</b></div><span class="mv-seta">${ic('down', 18)}</span></summary>${l.map((n) => linha(n)).join('')}</details>`).join('')}</div></div>`;
  }
  if (!vendo && !r.oculto && r.avisar && r.avisar !== me.id) html += `<div class="card pad mv-falta nao-print"><div><b>Não achou uma venda sua?</b><small>Vendas de agora há pouco entram na próxima atualização. Se já passou disso, avise.</small></div><button class="btn sec" id="mv-falta">Falta uma venda minha</button></div>`;
  shell('minhasvendas', html); ligaMes();
  const b = document.getElementById('mv-busca');
  if (b) b.oninput = () => {
    const t = b.value.trim().toLowerCase(), box = document.getElementById('mv-achados'), dias = document.getElementById('mv-dias');
    box.hidden = !t; dias.hidden = !!t; if (!t) { box.innerHTML = ''; return; }
    const num = semZeros(t), l = notas.filter((n) => n.num.includes(num) || String(n.c || '').toLowerCase().includes(t));
    box.innerHTML = l.length ? `<p class="mv-res">${qt(l.length, 'nota encontrada', 'notas encontradas')}${l.length > 100 ? ' · mostrando as 100 mais recentes' : ''}</p>${l.slice(0, 100).map((n) => linha(n, true)).join('')}` : `<div class="vazio">Nenhuma nota sua com “${esc(b.value.trim())}” em ${mesLabel(S.mes)}.</div>`;
  };
  const f = document.getElementById('mv-falta'); if (f) f.onclick = () => avisaVendaFaltando(r.avisar);
}
function avisaVendaFaltando(para) {
  const w = document.createElement('div'); w.className = 'modal-fundo';
  w.innerHTML = `<form class="modal" role="dialog" aria-modal="true" aria-labelledby="mvf-t"><h2 id="mvf-t" style="font-size:24px;margin-bottom:6px">Falta uma venda minha</h2><p style="color:var(--suave);margin-bottom:12px">O aviso vai pelas Mensagens para o administrador conferir no Órix.</p>
<label style="display:block;margin-bottom:12px"><b>Número da nota</b><input class="inp" name="nota" inputmode="numeric" maxlength="20" required></label>
<label style="display:block"><b>Detalhes</b> <small style="color:var(--suave)">(opcional: dia, cliente, valor)</small><textarea class="inp" name="obs" maxlength="500"></textarea></label>
<div class="acoes" style="justify-content:flex-end;margin-top:14px"><button type="button" class="btn sec" data-x>Cancelar</button><button class="btn" data-ok>Enviar aviso</button></div></form>`;
  document.body.appendChild(w); const fm = w.querySelector('form'), ok = w.querySelector('[data-ok]'); fm.nota.focus();
  w.onclick = (ev) => { if (ev.target === w || ev.target.closest('[data-x]')) w.remove(); };
  fm.onsubmit = async (ev) => {
    ev.preventDefault(); const nota = fm.nota.value.trim(), obs = fm.obs.value.trim(); if (!nota) return; ok.disabled = true;
    try {
      const c = await q(sb.rpc('chat_abrir_dm', { p_pessoa: para }));
      await q(sb.rpc('chat_enviar', { p_conv: c, p_texto: `Falta uma venda minha em ${mesLabel(S.mes)}: nota ${nota}.${obs ? '\n' + obs : ''}`, p_anexos: [], p_resposta: null }));
      w.remove(); toast('Aviso enviado. A resposta chega em Mensagens.', 4000);
    } catch (e) { ok.disabled = false; toast(chMsgErro(e), 5000); }
  };
}

/* Meta do dia: (meta do mês − vendido até ontem) ÷ dias de trabalho que faltam (seg a sáb, sem feriados, contando hoje).
   Fica fixa durante o dia; o "vendido hoje" sobe conforme o faturamento é importado. */
async function cardMetaDia(me, vendo) {
  if (S.mes.slice(0, 7) !== hojeISO().slice(0, 7)) return '';
  let r; try { r = (await q(sb.rpc('meta_do_dia', vendo ? { p_pessoa: me.id } : {})))[0]; } catch (e) { return ''; }
  if (!r) return '';
  const meta = Number(r.meta), ant = Number(r.ate_ontem), hj = Number(r.hoje_vendido), md = Number(r.meta_dia), dias = r.dias_restantes;
  const faltaMes = meta - ant, nome = esc(me.nome.split(' ')[0]);
  const sc = me.unidade ? (await buscarSinc([me.unidade]))[0] : null;
  const at = sc ? sc.em : r.atualizado_em ? new Date(r.atualizado_em) : null;
  const atHoje = at && hojeISO() === `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
  const quando = at ? (atHoje ? `Vendas de hoje atualizadas às ${at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.` : `As vendas de hoje ainda não foram atualizadas (última atualização em ${at.toLocaleDateString('pt-BR')}).`) : '';
  const domingo = new Date().getDay() === 0;
  if (faltaMes <= 0) return `<div class="card pad md-card md-ok"><div class="md-top"><span class="md-ico">🏆</span><div><b class="md-tit">Meta do mês batida!</b><small>Parabéns, ${nome}! Tudo o que vender agora é extra. Hoje você já vendeu <b>${brl(hj)}</b>.</small></div></div></div>`;
  const pc = md > 0 ? Math.round((hj / md) * 100) : 0, bateu = hj >= md && md > 0, falta = Math.max(0, md - hj);
  return `<div class="card pad md-card ${bateu ? 'md-ok' : ''}"><div class="md-top"><span class="md-ico">${bateu ? '🎉' : '🎯'}</span><div><b class="md-tit">${domingo ? 'Sua meta para os próximos dias' : 'Sua meta de hoje'}</b><small>${domingo ? 'Hoje é domingo. A partir de amanhã, venda por dia' : `Para bater a meta do mês, venda hoje`}:</small></div><div class="md-val">${brl(md)}</div></div>
${domingo ? '' : `<div class="md-linha"><span>Vendido hoje: <b>${brl(hj)}</b></span><b class="md-pc">${pc}%</b></div><div class="barra md-barra"><i style="width:${Math.min(100, pc)}%"></i></div>
<div class="md-msg">${bateu ? `<b>Meta do dia batida!</b> Cada venda a mais deixa os próximos dias mais leves.` : `Faltam <b>${brl(falta)}</b> para bater a meta de hoje.${pc >= 70 ? ' Falta pouco!' : ''}`}</div>`}
<small class="md-pe">Faltam ${brl(faltaMes)} para a meta do mês (${brl(meta)}), divididos por ${dias} dia${dias === 1 ? '' : 's'} de trabalho (seg a sáb, contando hoje; o sábado pesa menos, porque a loja fecha mais cedo). ${quando}</small></div>`;
}

/* ---------------- Espantalho: bom dia no painel ----------------
   Muda conforme a hora e o dia (uma frase por dia, igual para todos). */
const ESP_FRASES = [
  'Bora fazer deste um dia de boas vendas!', 'Cada cliente bem atendido é uma semente plantada.', 'Hoje é dia de colheita: capricha no atendimento!',
  'Um sorriso no balcão vende mais do que parece.', 'Quem conhece o produto vende com confiança. Use a Consulta de preços!',
  'Pequenos passos todo dia levam longe.', 'O time unido carrega qualquer peso.', 'Ofereça um produto a mais: o cliente agradece a dica.',
  'Devagar e sempre, a meta chega.', 'Chame o cliente pelo nome. Faz diferença!', 'Organização hoje é tranquilidade amanhã.',
  'Depois da chuva vem o sol, e depois do sol, a colheita.', 'Tem uma ideia? Me conta em "Pergunte ao Espantalho"!', 'Faça o simples bem feito. É isso que encanta.',
];
/* Novo nome do sistema: de 27/12 a 03/01 o Espantalho anuncia o SILO no Início de todos. Depois some sozinho. */
const novoNomeEsp = () => { const h = hojeISO(); return h < '2026-12-27' || h > '2027-01-03' ? '' : `<div class="esp-silo"><small>Nosso sistema agora tem nome</small><b>SILO</b><i>Sistema Integrado das Lojas e Operação</i><p>Foi a equipe que escolheu, no voto! No silo a gente guarda o que colheu. Aqui a gente guarda as vendas, as metas, os pedidos e o trabalho de cada dia. Obrigado a quem votou! 🌾</p></div>`; };
function saudacaoEsp(me, o = {}) {
  const h = new Date().getHours(), dia = new Date().getDay();
  const ola = h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const emoji = h >= 5 && h < 12 ? '☀️' : h < 18 && h >= 12 ? '🌤️' : '🌙';
  const n = Math.floor(Date.now() / 864e5), fr = ESP_FRASES[(n + dia) % ESP_FRASES.length];
  const extra = dia === 1 && h < 12 ? 'Começo de semana! ' : dia === 6 ? 'Sábado animado! ' : dia === 0 ? 'Hoje é domingo, descansa! ' : '';
  const nome = esc(String(me.nome || '').trim().split(' ')[0] || '');
  const av = o.avisos ? ` <b>Tenho ${o.avisos} aviso${o.avisos > 1 ? 's' : ''} para você aqui embaixo. 👇</b>` : '';
  return `<div class="esp-ola nao-print ${o.fechar ? 'fecha' : ''}"><img src="espantalho.png" alt="" class="esp-mini" width="286" height="400"><div class="esp-bal"><b class="esp-tit">${ola}${nome ? ', ' + nome : ''}! ${emoji}</b><span>${extra}${esc(fr)}${av}</span>${o.fechar ? '' : novoNomeEsp()}<span class="esp-tf" hidden></span>${o.fechar ? '<button class="esp-x" data-esp-x aria-label="Fechar" title="Fechar">×</button>' : ''}</div></div>`;
}

/* Aviso de tarefas: o Espantalho conta quantas tarefas a pessoa tem hoje (e, para Matheus/Ismael, quantas esperam aprovação).
   Aparece no balão dele; se o balão não estiver na tela, vira uma faixa. Também põe o número no menu. */
async function avisoTarefas(rota) {
  const me = S.me; if (!me || !me.ativo) return;
  const hoje = hojeISO();
  if (!S._tfAv || S._tfAv.de !== me.id || S._tfAv.dia !== hoje || Date.now() - S._tfAv.em > 120000) {
    try {
      const [mi, gs] = await Promise.all([q(sb.from('tarefas').select('id,data').eq('responsavel', me.id).eq('excluida', false).lte('data', hoje).gte('data', addDiaISO(hoje, -14)).eq('aprovacao', 'aprovada').eq('status', 'aberta')),
        q(sb.from('tarefa_gestores').select('*').eq('pessoa', me.id))]);
      let ap = 0;
      if (gs[0] && gs[0].aprova) { const [pt, pm] = await Promise.all([q(sb.from('tarefas').select('id,responsavel,criado_por').eq('aprovacao', 'pendente').eq('excluida', false).gte('data', hoje)), q(sb.from('tarefa_modelos').select('id').eq('aprovacao', 'pendente').eq('excluida', false))]); ap = pt.length + pm.length; }
      S._tfAv = { de: me.id, dia: hoje, em: Date.now(), n: mi.length, atr: mi.filter((t) => t.data < hoje).length, ap };
    } catch (e) { return; }
  }
  const { n, atr, ap } = S._tfAv; const tot = n + ap;
  $app.querySelectorAll('a[href="#/tarefas"]:not(.at-r), [data-area="eqp"], [data-grp="eqp"] > span:first-of-type').forEach((a) => { const b = a.querySelector('.tf-bdg'); if (b) b.remove(); if (tot) a.insertAdjacentHTML('beforeend', `<span class="tf-bdg">${tot}</span>`); });
  if (!tot || rota === 'tarefas' || rota === 'chat') return;
  const txt = [n ? `📋 Você tem <b>${n} tarefa${n > 1 ? 's' : ''} pendente${n > 1 ? 's' : ''}</b>${atr ? ` (${atr} de dias anteriores)` : ' para hoje'}.` : '', ap ? `✅ <b>${ap}</b> esperando sua aprovação.` : ''].filter(Boolean).join(' ') + ' <a href="#/tarefas">Ver tarefas</a>';
  const tf = $app.querySelector('.esp-tf');
  if (tf) { tf.innerHTML = txt; tf.hidden = false; return; }
  const slot = $app.querySelector('#tf-aviso'); if (slot) slot.innerHTML = `<div class="aviso amarelo nao-print" style="margin-bottom:14px">${ic('check')}<div>${txt}</div></div>`;
}

/* ---------------- Avisos ----------------
   Aparecem no topo do painel de quem é destinatário. Os não lidos ficam até a pessoa clicar em
   "Entendi"; os fixados ficam até a data marcada (mesmo depois de lidos). A regra de quem recebe
   é a mesma do banco (função eh_para), repetida aqui para o modo "ver como". */
const addDiaISO = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const DESTINOS = [['todos', 'Todos'], ['perfil:vendedor', 'Vendedores'], ['perfil:geral', 'Comissão geral'], ['perfil:financeiro', 'Financeiro'], ['unidade:ita', 'Itanhandu'], ['unidade:pa', 'Pouso Alto']];
const destKey = (a) => (a.destino === 'todos' ? 'todos' : a.destino + ':' + a.alvo);
const destNome = (a) => (DESTINOS.find((d) => d[0] === destKey(a)) || [0, a.alvo || '—'])[1];
function ehPara(a, p) {
  if (!p || !p.ativo) return false;
  if (a.destino === 'todos') return true;
  if (a.destino === 'unidade') return p.unidade === a.alvo;
  if (a.destino === 'perfil') return a.alvo === 'vendedor' ? !!p.is_vendedor : a.alvo === 'financeiro' ? !!p.is_financeiro : a.alvo === 'geral' ? Number(p.pct_geral) > 0 : false;
  return false;
}
const fixado = (a) => a.fixado_ate && a.fixado_ate >= hojeISO();
const msgHTML = (t) => esc(t).replace(/\n/g, '<br>');
// Monta a faixa de avisos de uma pessoa. "soLeitura" = modo "ver como" (não marca como lido).
async function faixaAvisos(pessoa, soLeitura) {
  if (!pessoa || !pessoa.id) return { html: '', ligar() {} };
  let avs = [], lidos = [];
  try { [avs, lidos] = await Promise.all([D.avisos(), D.lidos(pessoa.id)]); } catch (e) { console.warn('avisos', e); return { html: '', ligar() {} }; }
  const L = new Set(lidos.map((l) => l.aviso)); const limite = addMes(mesAtual(), -2);
  const lista = avs.filter((a) => a.ativo && a.autor !== pessoa.id && ehPara(a, pessoa) && !L.has(a.id) && (fixado(a) || a.criado_em.slice(0, 10) >= limite))
    .sort((a, b) => (fixado(b) - fixado(a)) || (a.criado_em < b.criado_em ? 1 : -1));
  if (!lista.length) return { html: '', ligar() {} };
  const html = `<div class="avisos-faixa nao-print">${lista.map((a) => { const lido = L.has(a.id);
    return `<div class="aviso-card ${fixado(a) ? 'fix' : ''} ${lido ? 'lido' : ''}" data-av="${a.id}"><span class="ai">${ic(fixado(a) ? 'pin' : 'bell')}</span><div style="flex:1;min-width:0"><b>${esc(a.titulo)}</b><div class="msg">${msgHTML(a.mensagem)}</div>
<small>${new Date(a.criado_em).toLocaleDateString('pt-BR')}${fixado(a) ? ' · fixado até ' + dataBR(a.fixado_ate) : ''}${lido ? ' · lido' : ''}</small></div>
${!lido && !soLeitura ? `<button class="btn sec" data-lido="${a.id}" style="min-height:38px">${ic('check', 16)} Entendi</button>` : ''}</div>`; }).join('')}</div>`;
  return { html, n: lista.filter((a) => !L.has(a.id)).length, ligar() {
    $app.querySelectorAll('[data-lido]').forEach((b) => (b.onclick = async () => { b.disabled = true;
      try { await q(sb.from('avisos_lidos').upsert({ aviso: Number(b.dataset.lido), pessoa: pessoa.id }, { onConflict: 'aviso,pessoa', ignoreDuplicates: true }));
        b.closest('.aviso-card').remove(); toast('Pronto! Ele fica guardado em Avisos.', 3500); }
      catch (e) { erro(e); b.disabled = false; } }));
  } };
}

/* Avisos para a equipe: todos os recados que a pessoa recebeu, lidos ou não (o Início mostra só os que faltam ler). */
async function vRecados() {
  const me = S.me, sim = !!me._sim; const [avs, lidos] = await Promise.all([D.avisos(), D.lidos(me.id)]); const L = new Set(lidos.map((l) => l.aviso));
  const lista = avs.filter((a) => a.ativo && a.autor !== me.id && ehPara(a, me)).sort((a, b) => (L.has(a.id) - L.has(b.id)) || (a.criado_em < b.criado_em ? 1 : -1));
  shell('recados', `${topo('Avisos', 'Os recados da loja para você.', '', false)}${lista.length ? `<div class="avisos-faixa">${lista.map((a) => { const lido = L.has(a.id);
    return `<div class="aviso-card ${lido ? '' : 'fix'}"><span class="ai">${ic(lido ? 'check' : 'bell')}</span><div style="flex:1;min-width:0"><b>${esc(a.titulo)}</b>${lido ? '' : ' <span class="chip sol">Novo</span>'}<div class="msg">${msgHTML(a.mensagem)}</div><small>${new Date(a.criado_em).toLocaleDateString('pt-BR')}${lido ? ' · lido' : ''}</small></div>${!lido && !sim ? `<button class="btn sec" data-lido="${a.id}" style="min-height:38px">${ic('check', 16)} Entendi</button>` : ''}</div>`; }).join('')}</div>` : '<div class="card vazio">Nenhum aviso por enquanto.</div>'}`);
  $app.querySelectorAll('[data-lido]').forEach((b) => (b.onclick = async () => { b.disabled = true;
    try { await q(sb.from('avisos_lidos').upsert({ aviso: Number(b.dataset.lido), pessoa: me.id }, { onConflict: 'aviso,pessoa', ignoreDuplicates: true })); toast('Marcado como lido.'); render(); } catch (e) { erro(e); b.disabled = false; } }));
}async function vAvisos() {
  await D.unidades();
  const [avs, ps, leit, lidosTodos] = await Promise.all([D.avisos(), D.pessoas(), q(sb.rpc('avisos_leitura')), q(sb.from('avisos_lidos').select('*'))]);
  const LT = {}; leit.forEach((x) => (LT[x.aviso] = x));
  const qtd = (k) => { const [d, al] = k === 'todos' ? ['todos', null] : k.split(':'); return ps.filter((p) => p.id !== S.me.id && ehPara({ destino: d, alvo: al }, p)).length; };
  const ativos = avs.filter((a) => a.ativo), arq = avs.filter((a) => !a.ativo);
  // e-mail motivacional de segunda
  const [segCfg, segEnv] = await Promise.all([Promise.resolve(sb.from('email_segunda_cfg').select('ativo').eq('id', 1).limit(1)).then((r) => (r.data || [])[0] || null, () => null), Promise.resolve(sb.from('envios').select('em,ok').eq('tipo', 'segunda').order('em', { ascending: false }).limit(200)).then((r) => r.data || [], () => [])]);
  const segDest = ps.filter((p) => p.ativo !== false && p.email && !p.is_admin && !(p.is_leitura && !p.is_vendedor));
  const segUlt = segEnv[0] ? new Date(segEnv[0].em) : null, segUltN = segUlt ? segEnv.filter((e) => e.ok && Math.abs(new Date(e.em) - segUlt) < 36e5).length : 0;
  const proxSeg = (() => { const agora = new Date(), d = new Date(); d.setHours(7, 0, 0, 0); while (d.getDay() !== 1 || d <= agora) d.setDate(d.getDate() + 1); return d; })();
  const segAntes7 = new Date().getDay() === 1 && new Date().getHours() < 7;
  const segOn = !!(segCfg && segCfg.ativo);
  const segHtml = `<div class="card pad" style="margin-top:16px"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-start">
<div><h2 style="font-size:24px">☀️ E-mail motivacional de segunda</h2><small style="color:var(--suave)">Toda segunda às 7h, com uma frase diferente por semana e uma dica. Vai para ${segDest.length} pessoa(s): vendedores e colaboradores (você e quem só visualiza ficam de fora).</small>
<div style="margin-top:8px;font-size:14px">${segOn ? `<span class="chip ok">Ligado</span> Próximo envio: <b>${proxSeg.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })} às 7h</b>` : '<span class="chip al">Pausado</span> Ninguém recebe enquanto estiver pausado.'}${segUlt ? ` · Último: ${segUlt.toLocaleDateString('pt-BR')} (${segUltN} enviado(s))` : ''}</div></div>
<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sec" id="seg-ver">Ver prévia</button><button class="btn sec" id="seg-teste">Mandar teste para mim</button><button class="btn ${segOn ? 'sec' : ''}" id="seg-liga">${segOn ? 'Pausar' : 'Ligar'}</button></div></div>
<div id="seg-prev"></div></div>`;
  const card = (a) => { const t = LT[a.id] || { lidos: 0, total: 0 };
    return `<div class="lin" style="align-items:flex-start;flex-wrap:wrap;${a.ativo ? '' : 'opacity:.6'}"><div class="t"><b>${esc(a.titulo)}</b>${fixado(a) ? ' <span class="chip sol">' + ic('pin', 12) + ' Fixado até ' + dataBR(a.fixado_ate) + '</span>' : ''}${a.ativo ? '' : ' <span class="chip cinza">Arquivado</span>'}
<div style="margin:6px 0;color:var(--texto);font-size:14px;line-height:1.5;white-space:normal">${msgHTML(a.mensagem)}</div><small>${destNome(a)} · ${t.total} pessoa(s) · ${new Date(a.criado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</small></div>
<div style="display:flex;flex-direction:column;gap:8px;align-items:flex-end"><button class="chip ${Number(t.lidos) >= Number(t.total) && t.total > 0 ? 'ok' : 'al'}" data-quem="${a.id}" style="border:0;cursor:pointer" title="Ver quem já leu">Lido por ${t.lidos} de ${t.total}</button>
<button class="btn sec" data-arq="${a.id}" data-v="${a.ativo ? 0 : 1}" style="min-height:36px;font-size:14px">${a.ativo ? 'Arquivar' : 'Reativar'}</button></div></div>`; };
  shell('avisos', `${topo('Avisos', 'Mande um recado para a equipe. Aparece no topo do painel de cada pessoa.', '', false)}
<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(360px,100%),1fr));align-items:start">
<form class="card pad" id="f-av" style="display:flex;flex-direction:column;gap:14px"><h2 style="font-size:24px">Novo aviso</h2>
<label class="campo">Título<input class="inp" name="titulo" maxlength="120" required placeholder="ex.: Pagamento das comissões de novembro"></label>
<label class="campo">Mensagem<textarea class="inp" name="mensagem" maxlength="4000" required rows="4"></textarea></label>
<fieldset style="border:0;padding:0;margin:0"><legend style="font-size:14px;font-weight:600;color:var(--madeira);margin-bottom:8px">Para quem</legend><div class="dest">${DESTINOS.map(([k, n], i) => `<label><input type="radio" name="dest" value="${k}" ${i === 0 ? 'checked' : ''}><span>${n} · ${qtd(k)}</span></label>`).join('')}</div></fieldset>
<label class="campo">Fixar no topo do painel até (opcional)<input class="inp" type="date" name="fixado_ate" min="${hojeISO()}"><small style="font-weight:400;color:var(--suave)">Com data, ele fica em destaque no topo. Quando a pessoa clicar em "Entendi", sai do Início dela e fica guardado em Avisos.</small></label>
<label style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" class="check" name="email"><span><b>Enviar também por e-mail</b><br><small style="color:var(--suave)">Depois de publicar, abre o Gmail com os destinatários em cópia oculta.</small></span></label>
<div class="acoes" style="justify-content:flex-end"><button class="btn" type="submit">${ic('bell', 18)} Publicar aviso</button></div></form>
<div class="card"><div class="pad"><h2 style="font-size:24px">Avisos enviados</h2><small style="color:var(--suave)">Clique em "Lido por" para ver quem já leu.</small></div>
${ativos.map(card).join('') || '<div class="vazio">Nenhum aviso publicado ainda.</div>'}
${arq.length ? `<details style="padding:8px 16px 14px"><summary style="cursor:pointer;color:var(--suave);font-weight:600">Arquivados (${arq.length})</summary>${arq.map(card).join('')}</details>` : ''}</div></div>${segHtml}`);
  const segFn = async (body) => { const { data, error } = await sb.functions.invoke('segunda-motivacional', { body }); if (error) throw error; if (data && data.erro) throw new Error(data.erro); return data; };
  document.getElementById('seg-ver').onclick = async (ev) => { const b = ev.currentTarget; b.disabled = true;
    try { const r = await segFn({ previa: true, proxima: !segAntes7, nome: 'Fulano' }); const box = document.getElementById('seg-prev');
      box.innerHTML = `<p style="margin:14px 0 8px"><b>Assunto:</b> ${esc(r.assunto.replace('Fulano', '(nome da pessoa)'))}</p><iframe style="width:100%;height:640px;border:1px solid #E7E2D6;border-radius:12px;background:#F6F4EE"></iframe>`;
      box.querySelector('iframe').srcdoc = r.html; } catch (e) { erro(e); } b.disabled = false; };
  document.getElementById('seg-teste').onclick = async (ev) => { const b = ev.currentTarget; b.disabled = true; b.textContent = 'Enviando…';
    try { const r = await segFn({ teste: true }); toast(r.enviados ? 'Teste enviado para o seu e-mail.' : 'Não consegui enviar o teste.', 4000); } catch (e) { erro(e); } b.disabled = false; b.textContent = 'Mandar teste para mim'; };
  document.getElementById('seg-liga').onclick = async () => { if (segOn && !confirm('Pausar o e-mail de segunda? Ninguém recebe até você ligar de novo.')) return;
    try { await q(sb.from('email_segunda_cfg').update({ ativo: !segOn, alterado_em: new Date().toISOString() }).eq('id', 1)); toast(segOn ? 'E-mail de segunda pausado.' : 'E-mail de segunda ligado.'); render(); } catch (e) { erro(e); } };
  document.getElementById('f-av').onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(e.target); const [d, al] = f.get('dest') === 'todos' ? ['todos', null] : String(f.get('dest')).split(':');
    const n = qtd(f.get('dest')); if (!n) { toast('Ninguém recebe este aviso. Escolha outro "Para quem".'); return; }
    if (!confirm(`Publicar o aviso para ${destNome({ destino: d, alvo: al })} (${n} pessoa(s))?`)) return;
    const bt = e.target.querySelector('[type=submit]'); bt.disabled = true;
    const titulo = String(f.get('titulo')).trim(), mensagem = String(f.get('mensagem')).trim();
    try { await q(sb.from('avisos').insert({ titulo, mensagem, destino: d, alvo: al, fixado_ate: f.get('fixado_ate') || null, autor: S.me.id }));
      toast('Aviso publicado!'); await render();
      if (f.get('email')) {  // o Gmail só pode abrir com um clique, por isso a janelinha
        const dest = ps.filter((p) => p.id !== S.me.id && ehPara({ destino: d, alvo: al }, p) && p.email);
        const w = document.createElement('div'); w.className = 'modal-fundo';
        w.innerHTML = `<div class="modal"><h2 style="font-size:24px">Aviso publicado</h2><p style="color:var(--suave)">Enviar agora por e-mail para ${dest.length} pessoa(s)? Cada uma recebe um e-mail separado. (Ou abra no Gmail, com todos em cópia oculta.)</p><div class="acoes" style="justify-content:flex-end"><button class="btn sec" data-x>Agora não</button><button class="btn sec" data-g>Abrir no Gmail</button><button class="btn" data-dir>${ic('check', 18)} Enviar agora</button></div></div>`;
        document.body.appendChild(w); w.onclick = (ev) => { if (ev.target === w || ev.target.closest('[data-x]')) w.remove(); };
        w.querySelector('[data-dir]').onclick = async (ev) => { ev.currentTarget.disabled = true; ev.currentTarget.textContent = 'Enviando…';
          const html = emailHTML({ titulo, etiqueta: 'Aviso', paragrafos: [mensagem] });
          const r = await enviarDireto(dest.map((p) => ({ para: p.email, assunto: titulo + ' · Rede do Campo', texto: mensagem + `\n\nVeja também no sistema: ${SITE()}\n\nRede do Campo - Trato Bom`, html, tipo: 'aviso' })));
          w.remove(); if (r && r.enviados) toast(`Aviso enviado por e-mail para ${r.enviados} pessoa(s).`, 4000); };
        w.querySelector('[data-g]').onclick = () => { gmail({ to: S.me.email, bcc: dest.map((p) => p.email).join(','), su: titulo + ' · Rede do Campo', body: mensagem + `\n\nVeja também no sistema: ${SITE()}` + assinatura() }); w.remove(); };
      } } catch (err) { erro(err); bt.disabled = false; }
  };
  $app.querySelectorAll('[data-arq]').forEach((b) => (b.onclick = async () => {
    const v = b.dataset.v === '1'; if (!v && !confirm('Arquivar este aviso? Ele some do painel de todos (dá para reativar depois).')) return;
    try { await q(sb.from('avisos').update({ ativo: v }).eq('id', Number(b.dataset.arq))); toast(v ? 'Aviso reativado.' : 'Aviso arquivado.'); render(); } catch (e) { erro(e); } }));
  $app.querySelectorAll('[data-quem]').forEach((b) => (b.onclick = () => {
    const a = avs.find((x) => x.id === Number(b.dataset.quem)); const dest = ps.filter((p) => p.id !== a.autor && ehPara(a, p));
    const lid = {}; lidosTodos.filter((l) => l.aviso === a.id).forEach((l) => (lid[l.pessoa] = l.lido_em));
    const ok = dest.filter((p) => lid[p.id]), nao = dest.filter((p) => !lid[p.id]);
    const w = document.createElement('div'); w.className = 'modal-fundo';
    w.innerHTML = `<div class="modal"><h2 style="font-size:24px">${esc(a.titulo)}</h2><p style="color:var(--suave);margin:4px 0 12px">Lido por ${ok.length} de ${dest.length}</p>
${ok.map((p) => `<div class="lin"><span class="chip ok">${ic('check', 12)} Leu</span><div class="t"><b>${esc(p.nome)}</b><small>${new Date(lid[p.id]).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</small></div></div>`).join('')}
${nao.map((p) => `<div class="lin"><span class="chip al">Ainda não</span><div class="t"><b>${esc(p.nome)}</b><small>${p.auth_id ? curtoUnid(p.unidade) : 'ainda não criou a conta'}</small></div></div>`).join('')}
<div class="acoes" style="justify-content:flex-end;margin-top:12px"><button class="btn sec" data-x>Fechar</button></div></div>`;
    document.body.appendChild(w); w.onclick = (ev) => { if (ev.target === w || ev.target.closest('[data-x]')) w.remove(); }; }));
}

/* ---------------- Leitor de planilha .xlsx (sem biblioteca externa) ----------------
   Um .xlsx é um .zip com arquivos XML. Lê a primeira planilha e devolve linhas {A:'..', B:'..'}. */
async function lerXlsx(file) {
  const buf = new Uint8Array(await file.arrayBuffer()); const dv = new DataView(buf.buffer);
  let eocd = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('O arquivo não parece ser uma planilha .xlsx.');
  const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true); const ent = {};
  const td = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const met = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    ent[td.decode(buf.subarray(p + 46, p + 46 + nl))] = { met, csz, off }; p += 46 + nl + el + cl;
  }
  const txt = async (nome) => { const e = ent[nome]; if (!e) return null;
    const ini = e.off + 30 + dv.getUint16(e.off + 26, true) + dv.getUint16(e.off + 28, true); const dados = buf.subarray(ini, ini + e.csz);
    if (e.met === 0) return td.decode(dados);
    return new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(); };
  const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
  const ssTxt = await txt('xl/sharedStrings.xml'); const ss = [];
  if (ssTxt) for (const si of xml(ssTxt).getElementsByTagName('si')) { let t = ''; for (const x of si.getElementsByTagName('t')) t += x.textContent; ss.push(t); }
  const folha = await txt('xl/worksheets/sheet1.xml'); if (!folha) throw new Error('Não achei a planilha dentro do arquivo.');
  const linhas = [];
  for (const r of xml(folha).getElementsByTagName('row')) { const o = {};
    for (const c of r.getElementsByTagName('c')) { const col = (c.getAttribute('r') || '').replace(/\d+/g, ''); const t = c.getAttribute('t');
      if (t === 'inlineStr') { o[col] = c.textContent; continue; }
      const v = c.getElementsByTagName('v')[0]; if (!v) continue;
      o[col] = t === 's' ? ss[+v.textContent] : v.textContent; }
    linhas.push(o); }
  return linhas;
}
/* Sem meta batida (faturado < meta do mês), sem comissão — a regra vale no banco; aqui só para explicar nas telas */
const naoBateu = (l) => !!l && l.comissao_calc != null && l.meta != null && Number(l.vendido || 0) < Number(l.meta);
/* Comissão pela TABELA do sistema: % da faixa do grupo do produto conforme o desconto do item.
   Regra específica do produto vale primeiro; grupo sem regra própria usa a REGRA GERAL (00000).
   Desconto negativo (vendido acima da tabela) conta como "sem desconto". Desconto acima da última faixa = sem comissão
   (regra). Grupo sem nenhuma faixa = 0% e a importação avisa. */
function regraComissao(faixas) {
  const porG = {}, porP = {};
  (faixas || []).forEach((f) => { if (+f.desconto_de > +f.desconto_ate || f.tipo === 'M' || f.subgrupo) return;
    if (f.produto) (porP[String(f.produto).split(' ')[0]] = porP[String(f.produto).split(' ')[0]] || []).push(f); else (porG[f.grupo] = porG[f.grupo] || []).push(f); });
  const acha = (L, d) => { const m = (L || []).filter((f) => d >= +f.desconto_de - 1e-9 && d <= +f.desconto_ate + 1e-9); if (!m.length) return null;
    m.sort((a, b) => (+a.desconto_ate - +a.desconto_de) - (+b.desconto_ate - +b.desconto_de)); return +m[0].pct; };
  const f = (grupo, produto, desconto) => { const d = Math.max(0, Number(desconto) || 0);
    const pp = acha(porP[String(produto || '').trim()], d); if (pp != null) return pp;
    return acha(porG[grupo] || porG['00000'], d); };
  f.temRegra = (grupo) => !!(porG[grupo] || porG['00000']); // grupo sem nenhuma faixa = falta regra; com faixa = desconto acima do limite
  return f;
}
/* Relatório do Órix ("Cálculo e Apuração de Comissões" → "Gerar Planilha"): uma linha por item.
   Junta os itens em notas (por vendedor) e calcula os totais. Devolução = operação de entrada / valor negativo. */
function lerOrix(linhas, liq = false, faixas = null) {
  const iH = linhas.findIndex((l) => Object.values(l).includes('Nota') && Object.values(l).includes('Vendedor /RTV'));
  if (iH < 0) throw new Error('Não reconheci o relatório do Órix. Use "Cálculo e Apuração de Comissões" → "Gerar Planilha".');
  const H = {}; for (const [col, nome] of Object.entries(linhas[iH])) if (!(nome in H)) H[nome] = col; // 1ª coluna com o nome (comissão do vendedor)
  const precisa = ['Nota', 'Data', 'Cliente', 'Total Item', 'Vendedor /RTV', 'Nome Vendedor /RTV', 'Vlr.Comissão', 'Operação', 'Data Inicial', 'Data Final'];
  const falta = precisa.filter((h) => !H[h]); if (falta.length) throw new Error('Faltam colunas no relatório: ' + falta.join(', '));
  const COL_REC = 'Vlr.Recebido Item no Período';
  if (liq && (!H['Grp.Produto'] || !H['% Faixa'])) throw new Error('Para calcular a comissão pela Tabela, o relatório de liquidados precisa das colunas "Grp.Produto" e "% Faixa".');
  const pctDe = liq ? regraComissao(faixas) : null; let semRegra = 0, semRegraValor = 0, acimaLimite = 0; const gruposSemRegra = new Set();
  if (liq && !H[COL_REC]) throw new Error('Este não parece o relatório de LIQUIDADOS (falta a coluna "' + COL_REC + '"). Gere o relatório filtrando pela liquidação, ou escolha "Faturamento".');
  const g = (l, h) => (H[h] ? l[H[h]] : undefined); const num = (v) => { const x = parseFloat(v); return isFinite(x) ? x : 0; };
  const data = (v) => { if (v == null || v === '') return null; const s = String(v).trim(); let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    if (/^\d+(\.\d+)?$/.test(s)) { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(+s) * 86400000); return d.toISOString().slice(0, 10); } m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[0] : null; };
  const itens = linhas.slice(iH + 1).filter((l) => g(l, 'Nota') && g(l, 'Vendedor /RTV'));
  if (!itens.length) throw new Error('O relatório não tem nenhuma venda.');
  const ini = data(g(itens[0], 'Data Inicial')), fim = data(g(itens[0], 'Data Final'));
  if (!ini || !fim) throw new Error('Não achei o período (Data Inicial / Data Final) no relatório.');
  if (ini.slice(0, 7) !== fim.slice(0, 7)) throw new Error(`O período do relatório (${dataBR(ini)} a ${dataBR(fim)}) pega mais de um mês. Gere um relatório de um mês só.`);
  const notas = {}, vend = {};
  for (const l of itens) {
    const cod = String(g(l, 'Vendedor /RTV')).trim(), valor = num(g(l, liq ? COL_REC : 'Total Item')), dev = /^E/i.test(String(g(l, 'Operação') || '')) || valor < 0;
    const k = [cod, g(l, 'Esp.') || '', g(l, 'Ser.') || '', g(l, 'Nota'), dev ? 'D' : 'V'].join('|');
    const n = notas[k] || (notas[k] = { codigo: cod, especie: g(l, 'Esp.') || null, serie: g(l, 'Ser.') || null, nota: String(g(l, 'Nota')).trim(), data: data(g(l, 'Data')), vencimento: data(g(l, 'Vencimento')), cliente: String(g(l, 'Cliente') || '').trim() || null, valor: 0, devolucao: dev, comissao: 0, comissao_orix: 0, itens: 0, ...(liq ? { det: [] } : {}) });
    const cOrix = num(g(l, 'Vlr.Comissão')); let cItem = cOrix;
    if (liq) { const pc = pctDe(String(g(l, 'Grp.Produto') || '').trim(), g(l, 'Cód. Prod.'), num(g(l, '% Faixa')));
      if (pc == null) { const gr = String(g(l, 'Grp.Produto') || '').trim(); if (pctDe.temRegra(gr)) acimaLimite++; else { semRegra++; semRegraValor += valor; gruposSemRegra.add(gr + (g(l, 'Descrição Grupo de Produtos') ? ' ' + g(l, 'Descrição Grupo de Produtos') : '')); } } cItem = (dev ? -Math.abs(valor) : valor) * (pc || 0) / 100; }
    n.valor += dev ? -Math.abs(valor) : valor; n.comissao += cItem; n.comissao_orix += cOrix; n.itens++;
    if (liq) n.det.push([String(g(l, 'Grp.Produto') || '').trim(), String(g(l, 'Cód. Prod.') || '').trim(), Math.round(num(g(l, '% Faixa')) * 10000) / 10000, Math.round((dev ? -Math.abs(valor) : valor) * 100) / 100, (dev ? -1 : 1) * Math.abs(num(g(l, 'Qtde.')))]);
    const v = vend[cod] || (vend[cod] = { codigo: cod, nome: String(g(l, 'Nome Vendedor /RTV') || cod).trim(), vendas: 0, devol: 0, comissao: 0, comissao_orix: 0, notas: new Set() });
    if (dev) v.devol += -Math.abs(valor); else { v.vendas += valor; v.notas.add(k); } v.comissao += cItem; v.comissao_orix += cOrix;
  }
  const lista = Object.values(notas).map((n) => ({ ...n, valor: Math.round(n.valor * 100) / 100, comissao: Math.round(n.comissao * 100) / 100, comissao_orix: Math.round(n.comissao_orix * 100) / 100 }));
  const vs = Object.values(vend).map((v) => ({ ...v, notas: v.notas.size, liquido: Math.round((v.vendas + v.devol) * 100) / 100 })).sort((a, b) => b.liquido - a.liquido);
  return { mes: ini.slice(0, 8) + '01', periodo: `${dataBR(ini)} a ${dataBR(fim)}`, notas: lista, vendedores: vs, total: Math.round(lista.reduce((a, n) => a + n.valor, 0) * 100) / 100, semRegra, semRegraValor: Math.round(semRegraValor * 100) / 100, acimaLimite, gruposSemRegra: [...gruposSemRegra] };
}

/* Relatório do Órix com CONDICAOPAGAMENTO (uma linha por item). Junta por nota: forma + valor da nota. */
const FORMAS = [['Dinheiro', '#2E6B33'], ['Pix', '#5E9C52'], ['Crédito', '#94BD7E'], ['Débito', '#C5DCB3'], ['A prazo', '#D08A36'], ['Boleto', '#B5652A'], ['Cheque', '#7A5A9E']];
const FORMAS_PRAZO = ['A prazo', 'Boleto', 'Cheque']; const ePrazo = (f) => FORMAS_PRAZO.includes(f); const somaPrazo = (o) => FORMAS_PRAZO.reduce((a, f) => a + (o[f] || 0), 0);
const corForma = (f) => (FORMAS.find(([n]) => n === f) || [0, '#8A8176'])[1];
const formaDe = (t) => { const x = String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  return /PIX/.test(x) ? 'Pix' : /BOLETO|BOLET|DUPLICATA/.test(x) ? 'Boleto' : /CHEQUE|\bCHQ\b/.test(x) ? 'Cheque' : /DEBITO/.test(x) ? 'Débito' : /CREDITO/.test(x) ? 'Crédito' : /PRAZO/.test(x) ? 'A prazo' : /VISTA|DINHEIRO/.test(x) ? 'Dinheiro'
    : String(t || 'Outras').replace(/-\d+$/, '').trim().toLowerCase().replace(/^./, (c) => c.toUpperCase()); };
const semCod = (v) => String(v || '').replace(/\s*-\s*\d+\s*$/, '').trim() || null; // "CONSUMIDOR FINAL - 02083" → "CONSUMIDOR FINAL"
function lerCondPgto(linhas) {
  const iH = linhas.findIndex((l) => Object.values(l).includes('CONDICAOPAGAMENTO') && Object.values(l).includes('NOTA'));
  if (iH < 0) throw new Error('Não reconheci o relatório de formas de pagamento (precisa das colunas NOTA e CONDICAOPAGAMENTO).');
  const H = {}; for (const [col, nome] of Object.entries(linhas[iH])) if (!(nome in H)) H[nome] = col;
  const falta = ['NOTA', 'DATA', 'VALOR_NOTA', 'CONDICAOPAGAMENTO'].filter((h) => !H[h]); if (falta.length) throw new Error('Faltam colunas no relatório: ' + falta.join(', '));
  const g = (l, h) => (H[h] ? l[H[h]] : undefined);
  const data = (v) => { const m = String(v || '').match(/^(\d{2})\/(\d{2})\/(\d{4})/); if (m) return `${m[3]}-${m[2]}-${m[1]}`; if (/^\d+(\.\d+)?$/.test(String(v))) return new Date(Date.UTC(1899, 11, 30) + Math.floor(+v) * 86400000).toISOString().slice(0, 10); return null; };
  const N = {};
  for (const l of linhas.slice(iH + 1)) { if (!g(l, 'NOTA') || (H.SELE && !/SAIDA/i.test(String(g(l, 'SELE'))))) continue;
    const k = [g(l, 'ESPECIE') || '', g(l, 'SERIE') || '', String(g(l, 'NOTA')).trim()].join('|');
    if (!N[k]) N[k] = { especie: String(g(l, 'ESPECIE') || '').trim(), serie: String(g(l, 'SERIE') || '').trim(), nota: String(g(l, 'NOTA')).trim(), data: data(g(l, 'DATA')),
      codigo: String(g(l, 'VENDEDOR') || '').trim() || null, condicao: String(g(l, 'CONDICAOPAGAMENTO') || '').trim(), forma: formaDe(g(l, 'CONDICAOPAGAMENTO')), valor: Math.round((parseFloat(g(l, 'VALOR_NOTA')) || 0) * 100) / 100,
      cliente: semCod(g(l, 'CLIENTE_FORNECEDOR')), _nat: new Set() };
    const n = N[k], cf = String(g(l, 'NOMECODFISCAL') || '').trim(), nat = String(g(l, 'NATUREZA_NOTA') || '').trim();
    if (cf || nat) n._nat.add(cf ? cf.replace(/\s*-\s*(\d\.\d{3})$/, ' ($1)') : nat);
    if (n.forma === SEM_FIN && g(l, 'NOMEPRODUTO')) (n.itens = n.itens || []).push({ p: semCod(g(l, 'NOMEPRODUTO')), q: Number(g(l, 'QTD_REAL')) || null, v: Math.round((parseFloat(g(l, 'VALOR_OPER')) || 0) * 100) / 100 }); }
  Object.values(N).forEach((n) => { n.natureza = [...n._nat].join(' · ') || null; delete n._nat; });
  const notas = Object.values(N).filter((n) => n.data); if (!notas.length) throw new Error('O relatório não tem nenhuma venda.');
  const ds = notas.map((n) => n.data).sort(); const T = {}; notas.forEach((n) => (T[n.forma] = (T[n.forma] || 0) + n.valor));
  // loja escrita no próprio relatório (coluna FILIAL): MATRIZ = Itanhandu, FILIAL = Pouso Alto
  const fil = H.FILIAL ? String(g(linhas[iH + 1], 'FILIAL') || '').toUpperCase() : '';
  const loja = /MATRIZ|ITANHANDU/.test(fil) ? 'ita' : /FILIAL|POUSO/.test(fil) ? 'pa' : null;
  return { notas, de: ds[0], ate: ds[ds.length - 1], totais: T, total: notas.reduce((a, n) => a + n.valor, 0), loja, filial: fil };
}
/* ---------------- Importar do Órix (só admin) ---------------- */
const tokens = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !['DE', 'DA', 'DO', 'DOS', 'DAS'].includes(w));
function sugerePessoa(nomeOrix, ps) { // sugestão pelo nome; o admin sempre confirma
  const ot = new Set(tokens(nomeOrix)); if (ot.has('PROPRIA') || ot.has('BALCAO')) return 'loja';
  let melhor = null, pts = 0, empate = false;
  for (const p of ps) { const pt = tokens(p.nome); if (!pt.length || !ot.has(pt[0])) continue;
    const s = new Set([...pt, ...tokens(p.nome_completo)]); let c = 0; s.forEach((w) => ot.has(w) && c++);
    if (c > pts) { melhor = p.id; pts = c; empate = false; } else if (c === pts) empate = true; }
  return melhor && !empate ? melhor : '';
}
async function vImportar() {
  await D.unidades(); const ps = (await D.pessoas()).filter((p) => p.ativo);
  shell('importar', `${topo('Importação Órix', 'Relatório de cada loja: "Cálculo e Apuração de Comissões" → "Gerar Planilha"', `<a class="btn sec" href="#/faturamento">${ic('back', 16)} Ver faturamento</a>`, false)}
<div class="card pad" style="display:flex;flex-direction:column;gap:14px;margin-bottom:16px">
<div class="aviso" style="margin:0">${ic('info')}<div>A planilha é lida aqui no seu computador. Para o sistema vão só as notas resumidas (número, data, cliente, valor e comissão de cada nota). Pode importar por partes (um dia, uma semana) ou repetir um arquivo: notas novas são <b>somadas</b>, notas repetidas são <b>atualizadas</b> (sem duplicar) e as que já estavam <b>continuam</b>.</div></div>
<label class="campo">Que relatório é este?<select class="inp" id="im-tipo"><option value="faturado" ${S._imT !== 'liquidado' ? 'selected' : ''}>Faturamento: tudo o que foi vendido no mês (metas e ranking)</option><option value="liquidado" ${S._imT === 'liquidado' ? 'selected' : ''}>Liquidados: o que foi recebido no mês (base da comissão)</option><option value="pagto" ${S._imT === 'pagto' ? 'selected' : ''}>Formas de pagamento: Pix, dinheiro, débito, crédito e prazo (só conferência)</option></select></label>
<div class="aviso amarelo" id="im-dica-liq" style="margin:0;${S._imT === 'liquidado' ? '' : 'display:none'}">${ic('info')}<div><b>Liquidados: importe sempre o mês inteiro (dia 1 ao último dia).</b> Se a mesma nota for paga em parcelas e você importar por partes, a parte importada depois substitui a anterior.</div></div>
<label class="campo">De qual loja é este relatório?<select class="inp" id="im-unid"><option value="">Escolha…</option>${S.unidades.map((u) => `<option value="${u.id}">${esc(u.nome)}</option>`).join('')}</select></label>
<label class="campo">Arquivo do Órix (.xlsx)<input class="inp" type="file" id="im-arq" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" style="padding-top:10px"></label>
<p id="im-msg" style="margin:0;color:var(--alerta-fg);font-size:14px"></p></div><div id="im-res"></div>`);
  const msg = document.getElementById('im-msg'), res = document.getElementById('im-res');
  const lojaPeloNome = (n) => { const l = /filial|pouso|\bpa\b/i.test(n) ? 'pa' : /matriz|itanhandu|\bita\b/i.test(n) ? 'ita' : ''; return S.unidades.some((u) => u.id === l) ? l : ''; };
  document.getElementById('im-tipo').onchange = (e) => { S._imT = e.target.value; document.getElementById('im-dica-liq').style.display = S._imT === 'liquidado' ? '' : 'none'; const f = document.getElementById('im-arq'); if (f.files[0]) f.onchange({ target: f }); };
  document.getElementById('im-arq').onchange = async (e) => {
    const file = e.target.files[0]; res.innerHTML = ''; msg.textContent = ''; if (!file) return;
    const ljNome = lojaPeloNome(file.name); if (ljNome) document.getElementById('im-unid').value = ljNome; // escolhe a loja pelo nome do arquivo (o admin confere no resumo e na confirmação)
    msg.style.color = 'var(--suave)'; msg.textContent = 'Lendo a planilha…';
    const tipo = document.getElementById('im-tipo').value, LQ = tipo === 'liquidado'; S._imT = tipo;
    if (tipo === 'pagto') { // relatório de condição de pagamento: fluxo próprio
      let C; try { C = lerCondPgto(await lerXlsx(file)); } catch (err) { msg.style.color = 'var(--alerta-fg)'; msg.textContent = err.message || String(err); return; }
      msg.textContent = `${file.name} · ${dataBR(C.de)}${C.ate !== C.de ? ' a ' + dataBR(C.ate) : ''} · ${C.notas.length} notas${C.loja ? ' · loja do relatório: ' + curtoUnid(C.loja) : ''}`;
      if (C.loja) document.getElementById('im-unid').value = C.loja; // já escolhe a loja certa
      const ord = Object.keys(C.totais).sort((a, b) => C.totais[b] - C.totais[a]);
      res.innerHTML = `<div class="grid">${ord.map((f) => `<div class="card pad kpi"><div class="rot">${esc(f)}</div><div class="val">${brl(C.totais[f])}</div><small>${Math.round((C.totais[f] / (C.total || 1)) * 1000) / 10}% · ${C.notas.filter((n) => n.forma === f).length} notas</small></div>`).join('')}</div>
<div class="aviso" style="margin-bottom:16px">${ic('info')}<div>Total do arquivo: <b>${brl(C.total)}</b>. Serve só para ver as formas de pagamento: <b>não muda vendido, meta nem comissão</b>. Importar de novo o mesmo período substitui as mesmas notas.</div></div>
<div class="acoes" style="justify-content:flex-end"><button class="btn" id="im-ok-pg">${ic('check', 18)} Importar formas de pagamento</button></div>`;
      document.getElementById('im-ok-pg').onclick = async (ev) => { const u = document.getElementById('im-unid').value; if (!u) { toast('Escolha de qual loja é o relatório.'); document.getElementById('im-unid').focus(); return; }
        if (C.loja && C.loja !== u) { toast(`Este relatório é de ${curtoUnid(C.loja)} (${C.filial.trim()}), mas a loja escolhida é ${curtoUnid(u)}. Confira o arquivo.`, 7000); return; }
        if (!confirm(`Importar as formas de pagamento de ${C.notas.length} notas de ${curtoUnid(u)}?`)) return;
        const bt = ev.currentTarget; bt.disabled = true; bt.textContent = 'Importando…';
        try { const n = await q(sb.rpc('importar_pagamentos', { p_unidade: u, p_notas: C.notas })); toast(`${n} notas importadas.`, 4000); setMes(C.ate.slice(0, 8) + '01'); location.hash = '#/formas'; }
        catch (err) { bt.disabled = false; bt.innerHTML = `${ic('check', 18)} Importar formas de pagamento`; toast('Erro: ' + (err.message || err), 6000); } };
      return;
    }
    let R; try { const fxs = LQ ? await q(sb.from('comissao_faixas').select('*')) : null; R = lerOrix(await lerXlsx(file), LQ, fxs); } catch (err) { msg.style.color = 'var(--alerta-fg)'; msg.textContent = err.message || String(err); return; }
    const [vinc, mm, imps] = await Promise.all([q(sb.from('orix_vendedores').select('*')), D.mes(R.mes), q(sb.from('importacoes').select('*').eq('mes', R.mes).eq('tipo', tipo).order('em', { ascending: false }))]);
    const V = {}; vinc.forEach((v) => (V[v.codigo] = v));
    const ljSel = document.getElementById('im-unid').value;
    msg.style.color = 'var(--suave)'; msg.textContent = `${file.name} · ${R.periodo} · ${R.notas.length} notas${ljSel ? ' · loja: ' + curtoUnid(ljSel) : ''}`;
    const temCom = LQ || R.vendedores.some((v) => Math.abs(v.comissao) > 0.004);
    const opcoes = (cod, nome) => { const v = V[cod]; const sel = v ? (v.tipo === 'pessoa' ? v.pessoa : v.tipo) : sugerePessoa(nome, ps);
      return `<option value="">— escolha —</option><optgroup label="Pessoa do sistema">${ps.map((p) => `<option value="${p.id}" ${sel === p.id ? 'selected' : ''}>${esc(p.nome)} · ${curtoUnid(p.unidade)}</option>`).join('')}</optgroup><optgroup label="Outros"><option value="loja" ${sel === 'loja' ? 'selected' : ''}>Conta só no total da loja (ex.: balcão)</option><option value="ignorar" ${sel === 'ignorar' ? 'selected' : ''}>Não conta em nada</option></optgroup>`; };
    const linhas = R.vendedores.map((v) => `<tr><td><b>${esc(v.nome)}</b><br><small style="color:var(--suave)">código ${esc(v.codigo)}${V[v.codigo] ? ' · já vinculado' : ' · <b style="color:var(--alerta-fg)">confira</b>'}</small></td><td class="r">${v.notas}</td><td class="r">${brl(v.vendas)}</td><td class="r" style="color:var(--alerta-fg)">${v.devol ? brl(v.devol) : '—'}</td><td class="r"><b>${brl(v.liquido)}</b></td><td class="r">${temCom ? brl(v.comissao) : '—'}${LQ ? `<br><small style="color:var(--suave)">Órix ${brl(v.comissao_orix)}</small>` : ''}</td><td style="min-width:220px"><select class="inp" data-cod="${esc(v.codigo)}" aria-label="Quem é ${esc(v.nome)} no sistema">${opcoes(v.codigo, v.nome)}</select></td></tr>`).join('');
    const unidSel = () => document.getElementById('im-unid').value;
    const mesInteiro = R.periodo === `${dataBR(R.mes)} a ${dataBR(fimMes(R.mes))}`;
    const avisoRegra = LQ && R.semRegra ? `<div class="aviso amarelo">${ic('info')}<div><b>${R.semRegra} itens (${brl(R.semRegraValor)}) são de grupo sem nenhuma regra na Tabela</b> (${esc(R.gruposSemRegra.join(', '))}) e ficaram com comissão zero. Se esses grupos devem ter comissão, cadastre em <a href="#/tabela">Tabela de comissão</a> e importe de novo.</div></div>` : '';
    res.innerHTML = `${avisoRegra}${LQ && !mesInteiro ? `<div class="aviso laranja">${ic('info')}<div><b>Atenção: este arquivo de liquidados não é do mês inteiro (${esc(R.periodo)}).</b> O certo é gerar de ${dataBR(R.mes)} a ${dataBR(fimMes(R.mes))}. Se continuar, notas pagas em parcelas podem ficar com valor errado.</div></div>` : ''}${mm.status === 'fechado' ? `<div class="aviso laranja">${ic('lock')}<div><b>${mesLabel(R.mes)} está fechado no sistema.</b> Para importar, reabra o mês em Relatórios e fechamento.</div></div>` : ''}
${imps.length ? `<div class="aviso amarelo">${ic('info')}<div>${LQ ? 'Liquidados já importados' : 'Faturamento já importado'} em ${mesLabel(R.mes)}: ${imps.map((i) => `${curtoUnid(i.unidade)} em ${new Date(i.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} (${esc(i.periodo || '')})`).join(' · ')}. As notas deste arquivo serão somadas às que já estão; as repetidas são atualizadas, sem duplicar.</div></div>` : ''}
<div class="grid"><div class="card pad kpi"><div class="rot"><span class="ico">${ic('cal')}</span>Mês</div><div class="val" style="font-size:26px">${mesLabel(R.mes)}</div><small>${esc(R.periodo)}</small></div>
<div class="card pad kpi"><div class="rot"><span class="ico">${ic('trend')}</span>${LQ ? 'Recebido pela loja' : 'Total da loja'}</div><div class="val">${brl(R.total)}</div><small>${LQ ? 'liquidado no período' : 'vendas − devoluções'}, ${R.notas.length} notas</small></div>
<div class="card pad kpi"><div class="rot"><span class="ico">${ic('coin')}</span>${LQ ? 'Comissão (Tabela)' : 'Comissão'}</div><div class="val">${LQ ? brl(R.vendedores.reduce((a, v) => a + v.comissao, 0)) : temCom ? brl(R.vendedores.reduce((a, v) => a + v.comissao, 0)) : 'zerada'}</div><small>${LQ ? `pela Tabela de comissão · Órix calculou ${brl(R.vendedores.reduce((a, v) => a + v.comissao_orix, 0))}` : 'informativo: a comissão é calculada só sobre os liquidados'}</small></div></div>
<div class="card" style="margin-bottom:16px"><div class="pad"><h2 style="font-size:23px">Quem é quem</h2><small style="color:var(--suave)">Confira a pessoa de cada código do Órix. Fica salvo para as próximas importações.</small></div>
<div class="tab-wrap"><table><thead><tr><th>Vendedor no Órix</th><th class="r">Notas</th><th class="r">Vendas</th><th class="r">Devoluções</th><th class="r">${LQ ? 'Recebido' : 'Vendido'}</th><th class="r">Comissão</th><th>No sistema</th></tr></thead><tbody>${linhas}</tbody>
<tfoot><tr><td>Total</td><td class="r">${R.vendedores.reduce((a, v) => a + v.notas, 0)}</td><td class="r">${brl(R.vendedores.reduce((a, v) => a + v.vendas, 0))}</td><td class="r">${brl(R.vendedores.reduce((a, v) => a + v.devol, 0))}</td><td class="r">${brl(R.total)}</td><td></td><td></td></tr></tfoot></table></div></div>
<div class="acoes" style="justify-content:flex-end"><button class="btn" id="im-ok" ${mm.status === 'fechado' ? 'disabled' : ''}>${ic('check', 18)} ${LQ ? 'Importar liquidados e atualizar a comissão' : 'Importar e atualizar o vendido'}</button></div>`;
    document.getElementById('im-ok').onclick = async (ev) => {
      const u = unidSel(); if (!u) { toast('Escolha de qual loja é o relatório.'); document.getElementById('im-unid').focus(); return; }
      const sels = Array.from(res.querySelectorAll('[data-cod]')); const semEsc = sels.filter((s) => !s.value);
      if (semEsc.length) { semEsc.forEach((s) => (s.style.borderColor = '#C0392B')); toast('Escolha quem é cada vendedor (marcados em vermelho).'); return; }
      const P = {}; ps.forEach((p) => (P[p.id] = p));
      const doutra = sels.filter((s) => P[s.value] && P[s.value].unidade && P[s.value].unidade !== u).map((s) => P[s.value]);
      const outraImportada = imps.some((i) => i.unidade !== u);
      if (!confirm(`Importar ${R.notas.length} notas ${LQ ? 'LIQUIDADAS ' : ''}de ${curtoUnid(u)} em ${mesLabel(R.mes)}?\n\n${LQ ? 'Recebido pela loja' : 'Total da loja'}: ${brl(R.total)}\n${LQ ? 'O liquidado e a comissão de cada vendedor serão atualizados.' : 'O vendido de cada vendedor será atualizado.'}${doutra.length && !outraImportada ? `\n\nAtenção: ${doutra.map((p) => p.nome).join(', ')} também ${doutra.length > 1 ? 'são' : 'é'} da outra loja. Até importar o relatório da outra loja, ${LQ ? 'a comissão' : 'o vendido'} ${doutra.length > 1 ? 'deles' : 'dele'} fica só com o que vendeu aqui.` : ''}`)) return;
      const bt = ev.currentTarget; bt.disabled = true; bt.textContent = 'Importando…';
      try {
        const vincs = R.vendedores.map((v) => { const s = res.querySelector(`[data-cod="${CSS.escape(v.codigo)}"]`).value;
          return { codigo: v.codigo, nome: v.nome, tipo: s === 'loja' || s === 'ignorar' ? s : 'pessoa', pessoa: s === 'loja' || s === 'ignorar' ? null : s }; });
        await q(sb.from('orix_vendedores').upsert(vincs, { onConflict: 'codigo' }));
        const n = await q(sb.rpc(LQ ? 'importar_liquidados' : 'importar_vendas', { p_unidade: u, p_mes: R.mes, p_arquivo: file.name, p_periodo: R.periodo, p_notas: R.notas }));
        toast(`${n} notas importadas. ${LQ ? 'Liquidado e comissão atualizados.' : 'Vendido atualizado.'}`, 4000); setMes(R.mes); location.hash = LQ ? '#/liquidado' : '#/faturamento';
      } catch (err) { bt.disabled = false; bt.innerHTML = `${ic('check', 18)} ${LQ ? 'Importar liquidados e atualizar a comissão' : 'Importar e atualizar o vendido'}`;
        const m = String(err.message || ''); toast(/MES_FECHADO/.test(m) ? 'O mês está fechado. Reabra para importar.' : /VENDEDOR_SEM_VINCULO/.test(m) ? 'Há vendedor sem vínculo.' : 'Erro: ' + m, 6000); }
    };
  };
}

const carregaScript = (src) => new Promise((ok, falha) => { if (document.querySelector(`script[src="${src}"]`) && window.XLSX) return ok();
  const s = document.createElement('script'); s.src = src; s.onload = () => ok(); s.onerror = () => falha(new Error('sem internet para baixar o gerador de Excel')); document.head.appendChild(s); });
/* ---------------- Aba Vendas (só admin): notas importadas, com filtros ---------------- */
async function vVendas() {
  await D.unidades();
  const vt = S._vt === 'liquidado' ? 'liquidado' : 'faturado', LQ = vt === 'liquidado';
  const [res, imps, ps] = await Promise.all([q(sb.rpc('vendas_resumo', { p_mes: S.mes, p_tipo: vt })), q(sb.from('importacoes').select('*').eq('mes', S.mes).eq('tipo', vt).order('em', { ascending: false })), D.pessoas()]);
  const P = {}; ps.forEach((p) => (P[p.id] = p));
  const fu = S._vu || '', fc = S._vc || '', fg = S._vt === 'liquidado' && S._vc ? S._vg || '' : '';
  const nomeV = (r) => (r.tipo === 'pessoa' && P[r.pessoa] ? P[r.pessoa].nome : r.nome);
  const chipT = (r) => (r.tipo === 'loja' ? ' <span class="chip sol">só loja</span>' : r.tipo === 'ignorar' ? ' <span class="chip cinza">não conta</span>' : '');
  const lin = res.filter((r) => (!fu || r.unidade === fu) && (!fc || r.codigo === fc));
  const T = lin.reduce((a, r) => ({ n: a.n + Number(r.notas), v: a.v + Number(r.vendas), d: a.d + Number(r.devolucoes), l: a.l + Number(r.liquido), c: a.c + Number(r.comissao) }), { n: 0, v: 0, d: 0, l: 0, c: 0 });
  const totLoja = (u) => res.filter((r) => r.unidade === u).reduce((a, r) => a + Number(r.liquido), 0);
  const impsDe = (u) => imps.filter((i) => i.unidade === u);
  const codigos = [...new Map(res.map((r) => [r.codigo, nomeV(r)])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  let notas = [];
  if (fc) { for (let de = 0; ; de += 1000) { let qq = sb.from('vendas_notas').select('*').eq('mes', S.mes).eq('tipo', vt).eq('codigo', fc).order('data').order('nota').range(de, de + 999); if (fu) qq = qq.eq('unidade', fu);
      const pg = await q(qq); notas = notas.concat(pg); if (pg.length < 1000) break; } }
  let prev = '', grupoOpts = [], expoItens = null, expoGrupos = null, GNx = {};
  if (LQ && fc && notas.some((n) => n.itens_det)) {
    const [fxs, grs] = await Promise.all([q(sb.from('comissao_faixas').select('*')), q(sb.from('comissao_grupos').select('codigo,nome'))]);
    const pct = regraComissao(fxs), GN = GNx; grs.forEach((g) => (GN[g.codigo] = g.nome));
    const G = {}; let tot = 0, acima = { n: 0, v: 0 }, semR = { n: 0, v: 0 };
    notas.forEach((n) => { n._it = (n.itens_det || []).map(([g, pr, d, v]) => { const pc = pct(g, pr, d); const c = v * (pc || 0) / 100;
        if (pc == null) { if (pct.temRegra(g)) { acima.n++; acima.v += v; } else { semR.n++; semR.v += v; } }
        const x = (G[g] = G[g] || { n: 0, v: 0, c: 0, pcs: new Set() }); x.n++; x.v += v; x.c += c; x.pcs.add(pc == null ? 0 : pc);
        return { g, pr, d, v, pc, c }; });
      n._prev = Math.round(n._it.reduce((a, x) => a + x.c, 0) * 100) / 100; tot += n._prev; });
    const rp = res.find((r) => r.codigo === fc && r.tipo === 'pessoa' && r.pessoa);
    const lc = rp ? (await q(sb.from('lancamentos').select('meta,vendido,comissao,comissao_calc,ajuste_comissao,ajuste_motivo').eq('mes', S.mes).eq('pessoa', rp.pessoa)))[0] : null;
    const pcTxt = (set) => { const a = [...set].sort((x, y) => x - y); return a.length === 1 ? pctTxt(a[0]) + '%' : `${pctTxt(a[0])}% a ${pctTxt(a[a.length - 1])}%`; };
    const ordem = Object.entries(G).sort((a, b) => b[1].c - a[1].c); // quem dá mais comissão em R$ primeiro
    grupoOpts = ordem.map(([g]) => [g, GN[g] || 'Grupo ' + g]);
    expoGrupos = ordem.map(([g, x]) => [GN[g] || 'Grupo ' + g, g, x.n, Math.round(x.v * 100) / 100, pcTxt(x.pcs), Math.round(x.c * 100) / 100]);
    const grows = ordem.map(([g, x]) => `<tr data-vg="${esc(g)}" class="${fg === g ? 'grp-sel' : ''}" style="cursor:pointer" title="Ver só ${esc(GN[g] || g)}"><td><b>${esc(GN[g] || 'Grupo ' + g)}</b><br><small style="color:var(--suave)">${esc(g)}</small></td><td class="r">${x.n}</td><td class="r">${brl(x.v)}</td><td class="r">${pcTxt(x.pcs)}</td><td class="r verde"><b>${brl(x.c)}</b></td></tr>`).join('');
    const totR = Math.round(tot * 100) / 100;
    const conf = lc && lc.comissao_calc != null ? `<div class="aviso ${fu ? '' : Math.abs(totR - Number(lc.comissao_calc)) < 0.05 ? 'ok' : 'amarelo'}" style="margin:12px 0 0">${ic('check')}<div>
${fu ? `Esta é só a parte de ${curtoUnid(fu)}. Para comparar com o Lançar, escolha <b>Todas</b> as lojas.` : `Soma dos itens: <b>${brl(totR)}</b> · em <b>Lançar comissões</b> a Tabela dá <b>${brl(lc.comissao_calc)}</b>${Math.abs(totR - Number(lc.comissao_calc)) < 0.05 ? ' ✓ confere' : ' — diferente: importe os liquidados de novo'}.`}
${naoBateu(lc) ? ` <b style="color:var(--alerta-fg)">Meta não batida: a comissão paga é zero.</b>` : ''}${Number(lc.ajuste_comissao) ? ` Ajuste manual de ${brl(lc.ajuste_comissao)}${lc.ajuste_motivo ? ' (' + esc(lc.ajuste_motivo) + ')' : ''}.` : ''} Valor a pagar: <b>${brl(lc.comissao)}</b>.</div></div>` : '';
    prev = `<div class="card" style="margin-bottom:16px"><div class="pad"><div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center"><h2 style="font-size:23px">Comissão prevista pela Tabela · ${esc((codigos.find((x) => x[0] === fc) || [0, fc])[1])}</h2><button class="btn sec" data-excel>${ic('print', 18)} Baixar Excel</button></div><small style="color:var(--suave)">Cada item recebido × % da faixa do grupo conforme o desconto. Clique num grupo para ver só ele; em "itens" numa nota para ver item por item.</small>${conf}
${acima.n || semR.n ? `<div class="aviso amarelo" style="margin:10px 0 0">${ic('info')}<div>${acima.n ? `<b>${acima.n} itens (${brl(acima.v)})</b> sem comissão por desconto acima do limite da faixa. ` : ''}${semR.n ? `<b>${semR.n} itens (${brl(semR.v)})</b> de grupo sem regra na Tabela.` : ''}</div></div>` : ''}</div>
<div class="tab-wrap"><table><thead><tr><th>Grupo</th><th class="r">Itens</th><th class="r">Recebido</th><th class="r">% aplicado</th><th class="r">Comissão prevista</th></tr></thead><tbody>${grows}</tbody>
<tfoot><tr><td>Total</td><td class="r">${Object.values(G).reduce((a, x) => a + x.n, 0)}</td><td class="r">${brl(Object.values(G).reduce((a, x) => a + x.v, 0))}</td><td></td><td class="r">${brl(totR)}</td></tr></tfoot></table></div></div>`;
  }
  if (fg) notas = notas.filter((n) => n._it && n._it.some((x) => x.g === fg)).map((n) => ({ ...n, _it: n._it.filter((x) => x.g === fg) }));
  if (notas.some((n) => n._it)) expoItens = notas.flatMap((n) => n._it.map((x) => [curtoUnid(n.unidade), dataBR(n.data), [n.especie, n.serie, n.nota].filter(Boolean).join(' '), n.cliente || '', x.g, GNx[x.g] || '', x.pr || '', Math.round(x.d * 100) / 100, x.v, x.pc == null ? '' : x.pc, Math.round(x.c * 100) / 100, x.pc == null ? 'sem faixa (desconto acima do limite ou grupo sem regra)' : '']));
  const itensNota = (n) => `<table class="itens-nota"><thead><tr><th>Produto</th><th>Grupo</th><th class="r">Desconto</th><th class="r">Recebido</th><th class="r">%</th><th class="r">Comissão</th></tr></thead><tbody>${n._it.map((x) => `<tr><td>${esc(x.pr || '—')}</td><td>${esc(x.g)}</td><td class="r">${pctTxt(Math.round(x.d * 100) / 100)}%</td><td class="r">${brl(x.v)}</td><td class="r">${x.pc == null ? '<span class="chip al">sem faixa</span>' : pctTxt(x.pc) + '%'}</td><td class="r">${brl(x.c)}</td></tr>`).join('')}</tbody></table>`;
  const rows = lin.map((r) => `<tr data-vc="${esc(r.codigo)}" style="cursor:pointer"><td><b>${esc(nomeV(r))}</b>${chipT(r)}<br><small style="color:var(--suave)">${esc(r.codigo)} · ${esc(r.nome)}</small></td><td>${curtoUnid(r.unidade)}</td><td class="r">${r.notas}</td><td class="r">${brl(r.vendas)}</td><td class="r" style="color:var(--alerta-fg)">${Number(r.devolucoes) ? brl(r.devolucoes) : '—'}</td><td class="r"><b>${brl(r.liquido)}</b></td>${LQ ? `<td class="r verde">${Number(r.comissao) ? brl(r.comissao) : '—'}` : ''}${LQ && r.comissao_orix != null ? `<br><small style="color:var(--suave)">Órix ${brl(r.comissao_orix)}</small>` : ''}${LQ ? '</td>' : ''}</tr>`).join('');
  const mrows = lin.map((r) => `<a class="lin" data-vc="${esc(r.codigo)}" href="#/${LQ ? 'liquidado' : 'faturamento'}" style="text-decoration:none"><div class="t"><b>${esc(nomeV(r))}</b><small>${curtoUnid(r.unidade)} · ${r.notas} notas${Number(r.devolucoes) ? ' · devol. ' + brl(r.devolucoes) : ''}</small></div><div class="v"><b>${brl(r.liquido)}</b><small>${LQ && Number(r.comissao) ? 'com. ' + brl(r.comissao) : ''}</small></div></a>`).join('');
  const nrows = notas.map((n, i) => `<tr><td>${dataBR(n.data)}</td><td>${esc([n.especie, n.serie].filter(Boolean).join(' '))} ${esc(n.nota)}${n.devolucao ? ' <span class="chip al">devolução</span>' : ''}</td><td style="white-space:normal;min-width:180px">${esc(n.cliente || '')}</td><td>${dataBR(n.vencimento)}</td>${fu ? '' : `<td>${curtoUnid(n.unidade)}</td>`}<td class="r" style="${n.devolucao ? 'color:var(--alerta-fg)' : ''}">${brl(n.valor)}</td>${LQ ? `<td class="r">${fg && n._it ? brl(n._it.reduce((a, x) => a + x.c, 0)) : Number(n.comissao) ? brl(n.comissao) : '—'}</td>` : ''}${n._it ? `<td><button class="btn sec" style="min-height:32px;padding:4px 10px" data-itn="${i}">${n._it.length} itens ▾</button></td>` : ''}</tr>${n._it ? `<tr id="itn-${i}" hidden><td colspan="${fu ? 7 : 8}" style="background:#FAF8F2">${itensNota(n)}</td></tr>` : ''}`).join('');
  const nmrows = notas.map((n) => `<div class="lin"><div class="t"><b>${esc(n.cliente || '—')}</b><small>${dataBR(n.data)} · nota ${esc(n.nota)}${n.devolucao ? ' · devolução' : ''}</small></div><div class="v"><b style="${n.devolucao ? 'color:var(--alerta-fg)' : ''}">${brl(n.valor)}</b></div></div>`).join('');
  shell(LQ ? 'liquidado' : 'faturamento', `${topo(LQ ? 'Liquidado' : 'Faturamento', LQ ? 'Vendas · o que foi recebido no mês (base da comissão). Só administradores veem esta tela.' : 'Vendas · tudo o que foi vendido no mês. Só administradores veem esta tela.', `<a class="btn" href="#/importar">${ic('plus', 18)} Importar do Órix</a>`)}
<div class="grid">${S.unidades.map((u) => { const ii = impsDe(u.id), i = ii[0]; return `<div class="card pad kpi"><div class="rot"><span class="ico">${ic('shop')}</span>${esc(u.nome)}</div><div class="val">${i ? brl(totLoja(u.id)) : '—'}</div><small>${i ? `${ii.length > 1 ? ii.length + ' importações: ' : 'importado: '}${ii.slice().reverse().map((x) => esc(x.periodo || '')).join(' · ')} · última em ${new Date(i.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : (LQ ? 'liquidados ainda não importados neste mês' : 'ainda não importado neste mês')}</small></div>`; }).join('')}</div>
<div class="card pad filtro-box${fu || fc ? ' ativo' : ''}" style="margin-bottom:16px">
${fu || fc ? `<div class="filtro-ativo">${ic('check', 16)} Mostrando: <b>${fu ? curtoUnid(fu) : 'todas as lojas'}</b> · <b>${fc ? esc((codigos.find((x) => x[0] === fc) || [0, fc])[1]) : 'todos os vendedores'}</b>${fg ? ` · <b>${esc(GNx[fg] || fg)}</b>` : ''}</div>` : ''}
<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end">
<label class="campo" style="flex:1 1 180px">Loja<select class="inp" id="v-u"><option value="">Todas</option>${S.unidades.map((u) => `<option value="${u.id}" ${fu === u.id ? 'selected' : ''}>${curtoUnid(u.id)}</option>`).join('')}</select></label>
<label class="campo" style="flex:2 1 240px">Vendedor<select class="inp" id="v-c"><option value="">Todos</option>${codigos.map(([c, n]) => `<option value="${esc(c)}" ${fc === c ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
${grupoOpts.length ? `<label class="campo" style="flex:2 1 220px">Grupo de produto<select class="inp" id="v-g"><option value="">Todos os grupos</option>${grupoOpts.map(([g, n]) => `<option value="${esc(g)}" ${fg === g ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` : ''}<button class="btn" id="v-ok">${ic('check', 18)} Aplicar filtro</button>${fu || fc ? '<button class="btn sec" id="v-limpa">Limpar filtros</button>' : ''}</div></div>
${res.length ? `<div class="card" style="margin-bottom:16px"><div class="pad" style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center"><div><h2 style="font-size:23px">Por vendedor</h2><small style="color:var(--suave)">Clique num vendedor para ver as notas.</small></div>${fc ? '' : `<button class="btn sec" data-excel>${ic('print', 18)} Baixar Excel</button>`}</div>
<div class="desk tab-wrap"><table><thead><tr><th>Vendedor</th><th>Loja</th><th class="r">Notas</th><th class="r">Vendas</th><th class="r">Devoluções</th><th class="r">${LQ ? 'Recebido' : 'Vendido'}</th>${LQ ? '<th class="r">Comissão</th>' : ''}</tr></thead><tbody>${rows}</tbody>
<tfoot><tr><td>Total</td><td></td><td class="r">${T.n}</td><td class="r">${brl(T.v)}</td><td class="r">${brl(T.d)}</td><td class="r">${brl(T.l)}</td>${LQ ? `<td class="r">${brl(T.c)}</td>` : ''}</tr></tfoot></table></div>
<div class="mob">${mrows}<div class="lin" style="background:#F3F7EF;font-weight:700;color:var(--g900)"><div class="t">Total · ${T.n} notas</div><div class="v">${brl(T.l)}</div></div></div></div>` : `<div class="card vazio">${LQ ? 'Nenhum liquidado importado' : 'Nada importado'} em ${mesLabel(S.mes)}. Clique em <b>Importar do Órix</b>.</div>`}
${prev}${fc ? `<div class="card"><div class="pad"><h2 style="font-size:23px">Notas · ${esc((codigos.find((x) => x[0] === fc) || [0, fc])[1])}${fg ? ' · ' + esc(GNx[fg] || fg) : ''}</h2><small style="color:var(--suave)">${notas.length} notas${fg ? ' com itens deste grupo (a comissão mostrada é só a deste grupo)' : ''}</small></div>
<div class="desk tab-wrap"><table><thead><tr><th>Data</th><th>Nota</th><th>Cliente</th><th>Vencimento</th>${fu ? '' : '<th>Loja</th>'}<th class="r">Valor</th>${LQ ? `<th class="r">${fg ? 'Comissão (grupo)' : 'Comissão'}</th>` : ''}${notas.some((n) => n._it) ? '<th></th>' : ''}</tr></thead><tbody>${nrows}</tbody></table></div><div class="mob">${nmrows}</div></div>` : ''}`);
  ligaMes();
  // filtro só muda a tela ao clicar em "Aplicar filtro"; o botão avisa quando há escolha ainda não aplicada
  const vu = document.getElementById('v-u'), vc = document.getElementById('v-c'), vok = document.getElementById('v-ok');
  const vg = document.getElementById('v-g');
  const pend = () => vok.classList.toggle('pendente', vu.value !== fu || vc.value !== fc || (vg && vg.value !== fg));
  vu.onchange = pend; vc.onchange = pend; if (vg) vg.onchange = pend;
  vok.onclick = () => { S._vg = vc.value === fc && vg ? vg.value : ''; S._vu = vu.value; S._vc = vc.value; render(); };
  $app.querySelectorAll('[data-vg]').forEach((tr) => (tr.onclick = () => { S._vg = S._vg === tr.dataset.vg ? '' : tr.dataset.vg; render(); }));
  $app.querySelectorAll('[data-excel]').forEach((b) => (b.onclick = async () => {
    b.disabled = true; const t0 = b.innerHTML; b.textContent = 'Gerando…';
    try {
      await carregaScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
      const X = window.XLSX, wb = X.utils.book_new(), quem = fc ? (codigos.find((x) => x[0] === fc) || [0, fc])[1] : 'todos';
      const cab = [[`Rede do Campo · ${LQ ? 'Liquidados' : 'Faturamento'} · ${mesLabel(S.mes)}`], [`Loja: ${fu ? curtoUnid(fu) : 'todas'} · Vendedor: ${quem}${fg ? ' · Grupo: ' + (GNx[fg] || fg) : ''}`], []];
      const ws = (linhas, larg) => { const w = X.utils.aoa_to_sheet(linhas); w['!cols'] = larg.map((wch) => ({ wch })); return w; };
      if (fc && expoGrupos) {
        X.utils.book_append_sheet(wb, ws(cab.concat([['Grupo', 'Código', 'Itens', 'Recebido', '% aplicado', 'Comissão prevista']], expoGrupos), [28, 8, 7, 14, 14, 16]), 'Resumo por grupo');
        X.utils.book_append_sheet(wb, ws(cab.concat([['Loja', 'Data', 'Nota', 'Cliente', 'Grupo', 'Nome do grupo', 'Produto', 'Desconto %', 'Recebido', '% Tabela', 'Comissão prevista', 'Observação']], expoItens || []), [11, 11, 18, 34, 7, 22, 9, 10, 12, 9, 15, 40]), 'Itens');
      } else {
        X.utils.book_append_sheet(wb, ws(cab.concat([['Vendedor', 'Código Órix', 'Loja', 'Notas', 'Vendas', 'Devoluções', LQ ? 'Recebido' : 'Vendido'].concat(LQ ? ['Comissão (Tabela)', 'Comissão Órix'] : [])],
          lin.map((r) => [nomeV(r), r.codigo, curtoUnid(r.unidade), Number(r.notas), Number(r.vendas), Number(r.devolucoes), Number(r.liquido)].concat(LQ ? [Number(r.comissao), r.comissao_orix != null ? Number(r.comissao_orix) : ''] : []))), [24, 11, 11, 7, 14, 12, 14, 14, 13]), 'Por vendedor');
      }
      const slug = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
      X.writeFile(wb, `${LQ ? 'liquidados' : 'faturamento'}-${S.mes.slice(0, 7)}-${slug(quem)}${fg ? '-' + slug(GNx[fg] || fg) : ''}.xlsx`);
    } catch (err) { toast('Não foi possível gerar o Excel: ' + (err.message || err), 5000); }
    b.disabled = false; b.innerHTML = t0; }));
  const lp = document.getElementById('v-limpa'); if (lp) lp.onclick = () => { S._vu = ''; S._vc = ''; S._vg = ''; render(); };
  $app.querySelectorAll('[data-vc]').forEach((el) => (el.onclick = (e) => { e.preventDefault(); S._vc = el.dataset.vc; S._vg = ''; render(); }));
  $app.querySelectorAll('[data-itn]').forEach((b) => (b.onclick = () => { const tr = document.getElementById('itn-' + b.dataset.itn); tr.hidden = !tr.hidden; b.textContent = b.textContent.replace(/[▾▴]/, tr.hidden ? '▾' : '▴'); }));
  $app.querySelectorAll('[data-vt]').forEach((b) => (b.onclick = () => { S._vt = b.dataset.vt; S._vc = ''; render(); }));
}

/* ---------------- Tabela de comissão (só admin): revisar e planejar as faixas do Órix ---------------- */
const nfx = (v) => Number(v) || 0;
const fxRot = (f) => (nfx(f.desconto_de) === 0 && nfx(f.desconto_ate) === 0 ? 'sem desconto' : nfx(f.desconto_de) === 0 ? `desconto até ${pctTxt(nfx(f.desconto_ate))}%` : `desconto de ${pctTxt(nfx(f.desconto_de))} a ${pctTxt(nfx(f.desconto_ate))}%`) + (f.tipo === 'M' ? ' (por margem)' : '');
function alertasFaixas(fx) { // só as faixas gerais do grupo (sem produto/subgrupo específico)
  const a = []; const L = fx.slice().sort((x, y) => nfx(x.desconto_de) - nfx(y.desconto_de) || nfx(x.desconto_ate) - nfx(y.desconto_ate));
  L.forEach((f) => { if (nfx(f.desconto_de) > nfx(f.desconto_ate)) a.push(`faixa invertida: de ${pctTxt(nfx(f.desconto_de))}% a ${pctTxt(nfx(f.desconto_ate))}%`); });
  const iguais = {}; L.forEach((f) => { const k = [nfx(f.desconto_de), nfx(f.desconto_ate), f.tipo].join('|'); (iguais[k] = iguais[k] || []).push(nfx(f.pct)); });
  Object.entries(iguais).forEach(([k, v]) => { if (new Set(v).size > 1) { const [d, t, tp] = k.split('|'); a.push(`a faixa "${fxRot({ desconto_de: d, desconto_ate: t, tipo: tp })}" aparece com percentuais diferentes (${v.map(pctTxt).join('%, ')}%)`); } });
  let fim = 0;
  for (const f of L.filter((f) => nfx(f.desconto_de) <= nfx(f.desconto_ate) && f.tipo !== 'M')) {
    const d = nfx(f.desconto_de), t = nfx(f.desconto_ate);
    if (d > fim + 0.0001) a.push(`buraco: desconto entre ${pctTxt(fim)}% e ${pctTxt(d)}% não tem regra`);
    else if (d < fim - 0.0001 && t > d) a.push(`faixas se sobrepõem: "${fxRot(f)}" cruza com a anterior`);
    fim = Math.max(fim, t);
  }
  return a;
}
async function vTabela() {
  await D.unidades();
  const [grupos, faixas, especiais, pss] = await Promise.all([q(sb.from('comissao_grupos').select('*').order('nome')), q(sb.from('comissao_faixas').select('*').order('desconto_de').order('desconto_ate')),
    q(sb.from('comissao_especial').select('*').eq('ativo', true).order('pessoa')).catch(() => []), D.pessoas()]);
  const PN = {}; pss.forEach((p) => (PN[p.id] = p.nome));
  const cardEspeciais = especiais.length ? `<div class="card" style="margin-bottom:16px"><div class="pad"><h2 style="font-size:23px">Combinados especiais</h2><small style="color:var(--suave)">Valem por cima da Tabela, sobre os liquidados do mês, para o item vendido por qualquer vendedor (quem vendeu continua com a comissão normal). Não dependem da meta. Ainda não há tela para editar: novos combinados são cadastrados por pedido.</small></div>
${especiais.map((e) => `<div class="lin"><div class="t"><b>${esc(PN[e.pessoa] || '—')}</b><small>${esc(e.descricao || ('produto ' + e.produto))}</small></div><div class="v"><b>${e.tipo === 'por_unidade' ? brl(e.valor) + ' / un.' : pctTxt(Number(e.valor)) + '%'}</b><small>${e.unidade ? curtoUnid(e.unidade) : 'as duas lojas'} · cód. ${esc(e.produto)}</small></div></div>`).join('')}</div>` : '';
  const porG = {}; faixas.forEach((f) => (porG[f.grupo] = porG[f.grupo] || []).push(f));
  const geral = (g) => (porG[g] || []).filter((f) => !f.produto && !f.subgrupo);
  const espec = (g) => (porG[g] || []).filter((f) => f.produto || f.subgrupo);
  const maxG = (g) => Math.max(0, ...geral(g).filter((f) => f.tipo !== 'M').map((f) => nfx(f.pct)));
  const comRegra = grupos.filter((g) => g.codigo !== '00000' && geral(g.codigo).length);
  const semRegra = grupos.filter((g) => g.codigo !== '00000' && !geral(g.codigo).length);
  const AL = []; grupos.forEach((g) => { alertasFaixas(geral(g.codigo)).forEach((t) => AL.push([g, t])); espec(g.codigo).forEach((f) => AL.push([g, `regra especial ${f.produto ? 'do produto ' + f.produto : 'do subgrupo ' + f.subgrupo}: ${fxRot(f)} → ${pctTxt(nfx(f.pct))}%`, 'info'])); });
  semRegra.forEach((g) => AL.push([g, 'sem regra própria: usa a regra geral']));
  const maxTot = Math.max(1, ...comRegra.map((g) => maxG(g.codigo)));
  // resumo: comissão máxima por grupo
  const niveis = {}; comRegra.forEach((g) => { const m = maxG(g.codigo); (niveis[m] = niveis[m] || []).push(g); });
  const resumo = Object.keys(niveis).map(Number).sort((a, b) => b - a).map((m) => `<tr><td class="r" style="width:110px"><span class="chip ${m >= 1 ? 'ok' : m >= 0.4 ? 'sol' : 'cinza'}" style="font-size:15px">${pctTxt(m)}%</span></td><td style="white-space:normal">${niveis[m].map((g) => `<a href="#tc-${g.codigo}" data-ir="${g.codigo}" style="color:var(--madeira);text-decoration:none;font-weight:600">${esc(g.nome)}</a>`).join(', ')}</td></tr>`).join('');
  const card = (g) => { const fx = geral(g.codigo), ex = espec(g.codigo); const m = maxG(g.codigo); const al = AL.filter((x) => x[0].codigo === g.codigo && x[2] !== 'info');
    return `<div class="card tc-card" id="tc-${g.codigo}" data-g="${g.codigo}"><div class="tc-cab"><div><h3>${esc(g.nome)}</h3><small>código ${esc(g.codigo)}${al.length ? ` · <b style="color:var(--alerta-fg)">${al.length} alerta(s)</b>` : ''}</small></div>${fx.length ? `<span class="chip ${m >= 1 ? 'ok' : m >= 0.4 ? 'sol' : 'cinza'}">máx. ${pctTxt(m)}%</span>` : '<span class="chip al">sem regra</span>'}</div>
<div class="tc-corpo">${fx.map((f) => `<div class="fx"><span>${fxRot(f)}</span><span class="fxb"><i style="width:${Math.max(3, (nfx(f.pct) / maxTot) * 100)}%"></i></span><b>${pctTxt(nfx(f.pct))}%</b></div>`).join('') || '<p style="margin:6px 0;color:var(--suave);font-size:14px">Sem faixas próprias: usa a regra geral.</p>'}
${ex.map((f) => `<div class="fx esp"><span>${f.produto ? 'só ' + esc(f.produto) : 'só subgrupo ' + esc(f.subgrupo)} · ${fxRot(f)}</span><b>${pctTxt(nfx(f.pct))}%</b></div>`).join('')}
${al.length ? `<div class="tc-al">${al.map((x) => `<div>⚠ ${esc(x[1])}</div>`).join('')}</div>` : ''}
${g.obs ? `<div class="tc-obs">📝 ${esc(g.obs)}</div>` : ''}
<div style="display:flex;justify-content:flex-end;margin-top:10px"><button class="btn sec" data-ed-g="${g.codigo}" style="min-height:38px">${ic('edit', 16)} Editar</button></div></div></div>`; };
  const ordem = grupos.slice().sort((a, b) => (a.codigo === '00000') - (b.codigo === '00000') || maxG(b.codigo) - maxG(a.codigo) || a.nome.localeCompare(b.nome));
  shell('tabela', `${topo('Tabela de comissão', 'Percentual do vendedor por grupo de produto, conforme o desconto dado. É esta tabela que calcula a comissão: ao salvar uma mudança, a comissão dos meses em aberto é recalculada na hora (mês fechado não muda).', `<label class="btn sec" style="cursor:pointer">${ic('plus', 18)} Importar tabela do Órix<input type="file" id="tc-arq" accept=".xlsx" hidden></label>`, false)}
${!faixas.length ? `<div class="card vazio">A tabela ainda está vazia. Clique em <b>Importar tabela do Órix</b> e escolha a planilha da tabela de comissão.</div>` : `
<div class="grid"><div class="card pad kpi"><div class="rot"><span class="ico">${ic('shop')}</span>Grupos com regra</div><div class="val">${comRegra.length}</div><small>${semRegra.length} sem regra própria</small></div>
<div class="card pad kpi"><div class="rot"><span class="ico">${ic('chart')}</span>Faixas</div><div class="val">${faixas.length}</div><small>regras de desconto cadastradas</small></div>
<div class="card pad kpi"><div class="rot"><span class="ico">${ic('info')}</span>Pontos para revisar</div><div class="val" style="color:${AL.filter((x) => x[2] !== 'info').length ? 'var(--alerta-fg)' : 'var(--g700)'}">${AL.filter((x) => x[2] !== 'info').length}</div><small>buracos, conflitos e grupos sem regra</small></div></div>
<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(420px,100%),1fr));align-items:start">
<div class="card"><div class="pad"><h2 style="font-size:23px">Comissão máxima por grupo</h2><small style="color:var(--suave)">Vendendo sem desconto. Clique no grupo para ver as faixas.</small></div><div class="tab-wrap"><table><tbody>${resumo}</tbody></table></div></div>
${cardEspeciais}<div class="card"><div class="pad"><h2 style="font-size:23px">Pontos para revisar</h2><small style="color:var(--suave)">O sistema confere sozinho a cada mudança.</small></div>${AL.map(([g, t, tipo]) => `<div class="lin" style="align-items:flex-start"><span class="chip ${tipo === 'info' ? 'sol' : 'al'}">${tipo === 'info' ? 'atenção' : 'revisar'}</span><div class="t"><a href="#tc-${g.codigo}" data-ir="${g.codigo}" style="color:var(--madeira);font-weight:700;text-decoration:none">${esc(g.nome)}</a><small style="display:block;white-space:normal">${esc(t)}</small></div></div>`).join('') || '<div class="vazio">Nada para revisar. 👍</div>'}</div></div>
<div class="tc-grid">${ordem.map(card).join('')}</div>`}`);
  $app.querySelectorAll('[data-ir]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); const el = document.getElementById('tc-' + a.dataset.ir); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); el.classList.add('pisca'); setTimeout(() => el.classList.remove('pisca'), 1600); } }));
  $app.querySelectorAll('[data-ed-g]').forEach((b) => (b.onclick = () => editarGrupoTabela(grupos.find((g) => g.codigo === b.dataset.edG), porG[b.dataset.edG] || [])));
  const arq = document.getElementById('tc-arq');
  if (arq) arq.onchange = async () => { const file = arq.files[0]; if (!file) return;
    try { const L = await lerXlsx(file); const iH = L.findIndex((l) => Object.values(l).includes('Inicio da Faixa') && Object.values(l).includes('% Vendedor RTV'));
      if (iH < 0) throw new Error('Não reconheci a tabela de comissão do Órix (precisa das colunas "Inicio da Faixa" e "% Vendedor RTV").');
      const H = {}; for (const [c, n] of Object.entries(L[iH])) if (!(n in H)) H[n] = c;
      const sp = (v) => { v = String(v || '').trim(); return /^\d{5}/.test(v) ? [v.slice(0, 5), v.slice(8).trim()] : ['', '']; };
      const gs = { '00000': 'REGRA GERAL (grupos sem regra própria)' }, fs = [];
      L.slice(iH + 1).forEach((l) => { if (l[H['% Vendedor RTV']] == null) return; const [c, n] = sp(l[H['Grupo Produto']]); if (c && c !== '00000') gs[c] = n;
        const sub = String(l[H['Sub-Grupos de Produtos']] || ''), prod = String(l[H['Produto']] || '');
        fs.push({ grupo: c || '00000', subgrupo: sub.startsWith('00000') ? '' : sub, produto: prod.startsWith('00000') ? '' : prod, tipo: l[H['Margem /Desconto']] === 'M' ? 'M' : 'D', de: parseFloat(l[H['Inicio da Faixa']]) || 0, ate: parseFloat(l[H['Final da Faixa']]) || 0, pct: parseFloat(l[H['% Vendedor RTV']]) || 0 }); });
      if (!confirm(`Importar ${fs.length} faixas de ${Object.keys(gs).length} grupos?\n\nIsso SUBSTITUI todas as faixas da tabela atual (as anotações dos grupos ficam).`)) return;
      const n = await q(sb.rpc('importar_tabela_comissao', { p_grupos: Object.entries(gs).map(([codigo, nome]) => ({ codigo, nome })), p_faixas: fs }));
      const m = await q(sb.rpc('recalcular_comissoes')).catch(() => 0);
      toast(`${n} faixas importadas.${m ? ' Comissões dos meses em aberto recalculadas.' : ''}`, 4000); render();
    } catch (e) { toast(e.message || String(e), 6000); } };
}
function editarGrupoTabela(g, fxs) {
  const w = document.createElement('div'); w.className = 'modal-fundo';
  const linha = (f) => `<div class="fxe" data-id="${f.id || ''}" data-prod="${esc(f.produto || '')}" data-sub="${esc(f.subgrupo || '')}" data-tipo="${f.tipo || 'D'}">
<label>De<input class="inp num" inputmode="decimal" data-k="de" value="${f.id ? pctTxt(nfx(f.desconto_de)) : ''}" aria-label="Desconto de (%)"></label><label>Até<input class="inp num" inputmode="decimal" data-k="ate" value="${f.id ? pctTxt(nfx(f.desconto_ate)) : ''}" aria-label="Desconto até (%)"></label><label>Comissão<input class="inp num" inputmode="decimal" data-k="pct" value="${f.id ? pctTxt(nfx(f.pct)) : ''}" aria-label="Comissão (%)"></label>
<button type="button" class="icon-btn" data-rm aria-label="Remover faixa" title="Remover faixa">✕</button>${f.produto || f.subgrupo ? `<small style="grid-column:1/-1;color:var(--sol-fg)">só ${esc(f.produto || 'subgrupo ' + f.subgrupo)}</small>` : ''}</div>`;
  w.innerHTML = `<form class="modal" style="display:flex;flex-direction:column;gap:12px"><h2 style="font-size:24px">${esc(g.nome)}</h2>
<p style="margin:0;color:var(--suave);font-size:14px">Valores em %. "De 0 até 0" = venda sem desconto. Ex.: de 0 até 3 → 0,75 quer dizer: com desconto de até 3%, a comissão é 0,75%.</p>
<div class="fxe cab"><span>Desconto de</span><span>até</span><span>Comissão</span><span></span></div><div id="fx-lista">${fxs.slice().sort((a, b) => nfx(a.desconto_de) - nfx(b.desconto_de) || nfx(a.desconto_ate) - nfx(b.desconto_ate)).map(linha).join('')}</div>
<button type="button" class="btn sec" id="fx-add">${ic('plus', 16)} Adicionar faixa</button>
<div id="fx-al" style="font-size:13px;color:var(--alerta-fg)"></div>
<label class="campo">Anotações da revisão<textarea class="inp" name="obs" rows="2" placeholder="ex.: rever em janeiro; campanha até 31/12">${esc(g.obs || '')}</textarea></label>
<div class="acoes" style="justify-content:flex-end"><button type="button" class="btn sec" data-x>Cancelar</button><button class="btn" type="submit">${ic('check', 18)} Salvar</button></div></form>`;
  document.body.appendChild(w);
  const lista = w.querySelector('#fx-lista');
  const ler = () => Array.from(lista.querySelectorAll('.fxe')).map((r) => { const v = (k) => parseNum(r.querySelector(`[data-k="${k}"]`).value); return { el: r, id: r.dataset.id ? Number(r.dataset.id) : null, produto: r.dataset.prod || null, subgrupo: r.dataset.sub || null, tipo: r.dataset.tipo || 'D', desconto_de: v('de'), desconto_ate: v('ate'), pct: v('pct') }; });
  const confere = () => { const fx = ler().filter((f) => !f.produto && !f.subgrupo && f.desconto_de != null && f.desconto_ate != null && !isNaN(f.desconto_de) && !isNaN(f.desconto_ate));
    const al = alertasFaixas(fx); w.querySelector('#fx-al').innerHTML = al.map((t) => '⚠ ' + esc(t)).join('<br>'); };
  const liga = () => { lista.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { b.closest('.fxe').remove(); confere(); })); lista.querySelectorAll('input').forEach((i) => (i.oninput = confere)); };
  liga(); confere();
  w.querySelector('#fx-add').onclick = () => { lista.insertAdjacentHTML('beforeend', linha({})); liga(); lista.lastElementChild.querySelector('input').focus(); };
  w.querySelector('[data-x]').onclick = () => w.remove();
  w.onclick = (e) => { if (e.target === w) w.remove(); };
  w.querySelector('form').onsubmit = async (e) => {
    e.preventDefault(); const novas = ler(); let ruim = false;
    novas.forEach((f) => { ['de', 'ate', 'pct'].forEach((k) => { const i = f.el.querySelector(`[data-k="${k}"]`); const v = parseNum(i.value); const bad = v == null || isNaN(v) || (k === 'pct' && v > 100); i.style.borderColor = bad ? '#C0392B' : ''; if (bad) ruim = true; }); });
    if (ruim) { toast('Preencha todos os campos (marcados em vermelho).'); return; }
    const orig = {}; fxs.forEach((f) => (orig[f.id] = f));
    const del = fxs.filter((f) => !novas.some((n) => n.id === f.id)).map((f) => f.id);
    const ins = novas.filter((n) => !n.id).map((n) => ({ grupo: g.codigo, produto: n.produto, subgrupo: n.subgrupo, tipo: n.tipo, desconto_de: n.desconto_de, desconto_ate: n.desconto_ate, pct: n.pct }));
    const upd = novas.filter((n) => n.id && orig[n.id] && (nfx(orig[n.id].desconto_de) !== n.desconto_de || nfx(orig[n.id].desconto_ate) !== n.desconto_ate || nfx(orig[n.id].pct) !== n.pct));
    const obs = String(new FormData(e.target).get('obs') || '').trim() || null;
    const bt = e.target.querySelector('[type=submit]'); bt.disabled = true;
    try {
      if (del.length) await q(sb.from('comissao_faixas').delete().in('id', del));
      for (const n of upd) await q(sb.from('comissao_faixas').update({ desconto_de: n.desconto_de, desconto_ate: n.desconto_ate, pct: n.pct }).eq('id', n.id));
      if (ins.length) await q(sb.from('comissao_faixas').insert(ins));
      if ((g.obs || null) !== obs) await q(sb.from('comissao_grupos').update({ obs }).eq('codigo', g.codigo));
      const mudouFaixa = del.length + upd.length + ins.length > 0;
      const m = mudouFaixa ? await q(sb.rpc('recalcular_comissoes')).catch(() => 0) : 0;
      w.remove(); toast(mudouFaixa || obs !== (g.obs || null) ? `Tabela atualizada.${m ? ' Comissões dos meses em aberto recalculadas.' : ''}` : 'Nada mudou.', 4000); render();
    } catch (err) { erro(err); bt.disabled = false; }
  };
}

/* ---------------- Metas do ano ----------------
   O admin planeja a meta da loja (por unidade) e a meta de cada vendedor comissionado nos 12 meses.
   Grava em metas_loja.valor e lancamentos.meta. Meses fechados ficam travados.
   "Distribuir proporcional": em cada mês aberto com meta da loja, divide a meta da loja entre os
   vendedores na proporção da média recente de cada um (até 3 últimos meses com venda lançada antes
   daquele mês). Vendedor ainda sem histórico fica com a meta que você digitou, e o restante é
   distribuído entre os outros. A soma sempre fecha exatamente na meta da loja. */
const fmtMeta = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const numMeta = (n) => (n == null || n === '' ? '' : fmtMeta.format(Number(n)));
function mediaAntes(lanc, pid, mes) {
  const v = lanc.filter((l) => l.pessoa === pid && l.vendido != null && l.mes < mes).sort((a, b) => (a.mes < b.mes ? 1 : -1)).slice(0, 3);
  return v.length ? { media: v.reduce((a, l) => a + Number(l.vendido), 0) / v.length, meses: v.length } : null;
}
// divide "total" na proporção dos pesos, em reais inteiros; a sobra (inclusive centavos) vai para o maior peso
function distribuir(total, pesos) {
  const sw = pesos.reduce((a, b) => a + b, 0); if (!(sw > 0)) return null;
  const out = pesos.map((w) => Math.floor((total * w) / sw));
  const iMax = pesos.indexOf(Math.max(...pesos));
  out[iMax] = Math.round((total - out.reduce((a, b, i) => a + (i === iMax ? 0 : b), 0)) * 100) / 100;
  return out;
}
async function vMetas() {
  await D.unidades();
  if (!S.ano) { const h = new Date(); S.ano = h.getMonth() >= 10 ? h.getFullYear() + 1 : h.getFullYear(); }
  const ano = S.ano; const sem = S._sem || 1;
  const MS = Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, '0')}-01`);
  const [pessoas, lanc, mls, meses] = await Promise.all([D.pessoas(), D.lancPeriodo(`${ano - 1}-01-01`, MS[11]), D.metasLojaPeriodo(`${ano - 1}-01-01`, MS[11]), D.mesesPeriodo(MS[0], MS[11])]);
  const fech = {}; meses.forEach((m) => (fech[m.mes] = m.status === 'fechado'));
  const vend = pessoas.filter((p) => comissionado(p) && p.ativo && (!p.inicio || p.inicio <= `${ano}-12-31`));
  const porU = {}; S.unidades.forEach((u) => (porU[u.id] = vend.filter((p) => p.unidade === u.id)));
  const LM = {}; lanc.forEach((l) => (LM[l.pessoa + '|' + l.mes] = l));
  const ML = {}; mls.forEach((x) => (ML[x.unidade + '|' + x.mes] = Number(x.valor)));
  const noMes = (p, m) => !p.inicio || p.inicio <= fimMes(m);
  const ref = mesAtual() > MS[0] && mesAtual() <= MS[11] ? mesAtual() : MS[0]; // mês de referência da coluna "Média recente"
  const anos = []; for (let a = 2026; a <= new Date().getFullYear() + 2; a++) anos.push(a);
  const semCls = (i) => (i < 6 ? 's1' : 's2');
  const cabMes = MS.map((m, i) => `<th class="r ${semCls(i)}">${MESES[i].slice(0, 3).replace(/^./, (c) => c.toUpperCase())}${fech[m] ? ' ' + ic('lock', 12) : ''}</th>`).join('');
  const celLoja = (u) => MS.map((m, i) => `<td class="${semCls(i)}"><input class="inp num" inputmode="decimal" data-loja="${u.id}" data-m="${m}" value="${numMeta(ML[u.id + '|' + m])}" ${fech[m] ? 'disabled title="Mês fechado"' : ''} aria-label="Meta da loja ${curtoUnid(u.id)} em ${MESES[i]}"></td>`).join('');
  const celVend = (p) => MS.map((m, i) => noMes(p, m)
    ? `<td class="${semCls(i)}"><input class="inp num" inputmode="decimal" data-p="${p.id}" data-u="${p.unidade}" data-m="${m}" value="${numMeta((LM[p.id + '|' + m] || {}).meta)}" ${fech[m] ? 'disabled title="Mês fechado"' : ''} aria-label="Meta de ${esc(p.nome)} em ${MESES[i]}"></td>`
    : `<td class="r ${semCls(i)}" style="color:var(--suave)">—</td>`).join('');
  const linhasVend = S.unidades.map((u) => {
    const ls = porU[u.id].map((p) => { const md = mediaAntes(lanc, p.id, ref);
      const novo = p.inicio && p.inicio.slice(0, 7) >= addMes(ref, -3).slice(0, 7) ? `<small>entrou em ${mesCurto(p.inicio.slice(0, 7) + '-01')}</small>` : '';
      return `<tr><td class="fixa"><b>${esc(p.nome)}</b>${novo}</td><td class="r" style="color:var(--suave)">${md ? fmtMeta.format(Math.round(md.media)) + (md.meses < 3 ? '*' : '') : '—*'}</td>${celVend(p)}<td class="r" data-tot-p="${p.id}"><b></b></td></tr>`; }).join('');
    return `<tr class="grupo"><td class="fixa">${esc(u.nome)}</td><td colspan="8"></td></tr>${ls || `<tr><td class="fixa" style="color:var(--suave)">Nenhum vendedor comissionado</td><td colspan="8"></td></tr>`}
<tr class="soma"><td class="fixa">Soma ${curtoUnid(u.id)}</td><td></td>${MS.map((m, i) => `<td class="r ${semCls(i)}" data-soma="${u.id}|${m}"></td>`).join('')}<td class="r" data-soma-ano="${u.id}"></td></tr>`; }).join('');
  shell('metas', `${topo('Metas do ano', 'Planeje a meta da loja e a de cada vendedor para os 12 meses. O lançamento do mês já vem com a meta preenchida.', `<label class="campo" style="flex-direction:row;align-items:center;gap:8px"><span class="desk" style="font-weight:600;color:var(--suave)">Ano</span><select class="inp" id="sel-ano" style="width:auto">${anos.map((a) => `<option ${a === ano ? 'selected' : ''}>${a}</option>`).join('')}</select></label>`, false)}
<div class="grid">
<div class="card pad kpi"><div class="rot"><span class="ico">${ic('target')}</span>Meta anual das lojas</div><div class="val" id="k-loja">—</div><small>Itanhandu + Pouso Alto, soma dos 12 meses</small></div>
<div class="card pad kpi"><div class="rot"><span class="ico">${ic('users')}</span>Meta anual dos vendedores</div><div class="val" id="k-vend">—</div><small id="k-vend-s">soma das metas individuais</small></div>
<div class="card pad kpi"><div class="rot"><span class="ico">${ic('trend')}</span>Média recente (referência)</div><div class="val">${brl(vend.reduce((a, p) => a + ((mediaAntes(lanc, p.id, ref) || {}).media || 0), 0))}</div><small>soma das médias dos vendedores por mês</small></div></div>
<div class="card pad" style="margin-bottom:16px;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between">
<div style="flex:1 1 300px"><b style="color:var(--madeira)">Preencher mais rápido</b><div style="font-size:14px;color:var(--suave);margin-top:4px">Digite a meta da loja de cada mês e clique em <b>Distribuir</b>: o sistema divide entre os vendedores na proporção da média recente de cada um, e a soma fecha exatamente na meta da loja.</div></div>
<div class="acoes"><button class="btn sol" id="m-dist">${ic('target', 18)} Distribuir proporcional à meta da loja</button><button class="btn sec" id="m-copiar">Copiar de ${ano - 1}</button><button class="btn sec" id="m-ajuste">Aplicar ajuste %</button></div></div>
<div class="abas" role="tablist"><button role="tab" data-sem="1" class="${sem === 1 ? 'on' : ''}">Janeiro a junho</button><button role="tab" data-sem="2" class="${sem === 2 ? 'on' : ''}">Julho a dezembro</button></div>
<div class="card metas ver-s${sem}" style="margin-bottom:16px"><div class="cab-unid">${ic('shop')}<h3>Meta da loja</h3></div>
<div class="tab-wrap"><table><thead><tr><th class="fixa">Unidade</th><th></th>${cabMes}<th class="r">Total ano</th></tr></thead><tbody>
${S.unidades.map((u) => `<tr><td class="fixa"><b>${esc(u.nome)}</b></td><td></td>${celLoja(u)}<td class="r" data-tot-loja="${u.id}"><b></b></td></tr>`).join('')}</tbody></table></div>
<div style="padding:10px 20px;font-size:13px;color:var(--suave)">Usada para a comissão geral (só é paga se a unidade bater esta meta) e como base da distribuição.</div></div>
<div class="card metas ver-s${sem}"><div class="cab-unid">${ic('users')}<h3>Meta dos vendedores</h3></div>
<div class="tab-wrap"><table><thead><tr><th class="fixa">Vendedor</th><th class="r">Média recente</th>${cabMes}<th class="r">Total ano</th></tr></thead><tbody>${linhasVend}</tbody></table></div></div>
<p style="font-size:13px;color:var(--suave);line-height:1.5">* Vendedor com menos de 3 meses: a média usa só os meses que ele já tem. Sem nenhum mês ainda, a meta é a que você digitar, e na distribuição o restante da meta da loja vai para os outros.<br>Quem está marcado como "vende, mas não é comissionado" não aparece aqui. ${ic('lock', 12)} = mês fechado (não muda).</p>
<p class="mob" style="font-size:13px;color:var(--suave)">No celular, arraste a tabela para o lado para ver todos os meses.</p>
<div class="acoes" style="justify-content:flex-end;margin-top:8px"><span id="m-sujo" style="color:var(--alerta-fg);font-weight:600;font-size:14px"></span><button class="btn" id="m-salvar">${ic('check', 18)} Salvar metas de ${ano}</button></div>`);

  const inp = (sel) => Array.from($app.querySelectorAll(sel));
  const val = (i) => { const v = parseNum(i.value); return Number.isNaN(v) ? NaN : v; };
  let sujo = false;
  const recalc = () => {
    let kl = 0, kv = 0;
    S.unidades.forEach((u) => { let tl = 0, tsa = 0;
      inp(`[data-loja="${u.id}"]`).forEach((i) => { const v = val(i); if (v > 0) tl += v; });
      $app.querySelector(`[data-tot-loja="${u.id}"] b`).textContent = fmtMeta.format(tl); kl += tl;
      MS.forEach((m) => { let s = 0; inp(`[data-u="${u.id}"][data-m="${m}"]`).forEach((i) => { const v = val(i); if (v > 0) s += v; }); tsa += s;
        const lj = val($app.querySelector(`[data-loja="${u.id}"][data-m="${m}"]`)); const dif = lj > 0 ? Math.round((s - lj) * 100) / 100 : null;
        $app.querySelector(`[data-soma="${u.id}|${m}"]`).innerHTML = `${fmtMeta.format(s)}${dif == null || !s ? '' : dif === 0 ? '<small class="dif ok">✓ fecha</small>' : `<small class="dif al">${dif > 0 ? '+' : '−'}${fmtMeta.format(Math.abs(dif))}</small>`}`; });
      $app.querySelector(`[data-soma-ano="${u.id}"]`).textContent = fmtMeta.format(tsa); kv += tsa; });
    vend.forEach((p) => { let t = 0; inp(`[data-p="${p.id}"]`).forEach((i) => { const v = val(i); if (v > 0) t += v; }); const c = $app.querySelector(`[data-tot-p="${p.id}"] b`); if (c) c.textContent = fmtMeta.format(t); });
    document.getElementById('k-loja').textContent = brl(kl); document.getElementById('k-vend').textContent = brl(kv);
    document.getElementById('k-vend-s').textContent = kl && Math.round(kv * 100) !== Math.round(kl * 100) ? `diferença de ${brl(Math.abs(kv - kl))} para a meta das lojas` : 'soma das metas individuais';
    document.getElementById('m-sujo').textContent = sujo ? 'Há alterações não salvas' : '';
  };
  const marca = () => { sujo = true; recalc(); };
  inp('.metas input').forEach((i) => { i.oninput = marca; i.onblur = () => { const v = val(i); if (v != null && !Number.isNaN(v)) i.value = numMeta(v); i.style.borderColor = Number.isNaN(v) ? '#C0392B' : ''; }; });
  recalc();

  document.getElementById('sel-ano').onchange = (e) => { if (sujo && !confirm('Há metas não salvas. Trocar de ano e perder as alterações?')) { e.target.value = ano; return; } S.ano = Number(e.target.value); render(); };
  $app.querySelectorAll('[data-sem]').forEach((b) => (b.onclick = () => { S._sem = Number(b.dataset.sem);
    $app.querySelectorAll('[data-sem]').forEach((x) => x.classList.toggle('on', x === b));
    $app.querySelectorAll('.metas').forEach((c) => { c.classList.remove('ver-s1', 'ver-s2'); c.classList.add('ver-s' + S._sem); }); }));

  document.getElementById('m-dist').onclick = () => {
    if (!confirm('Distribuir a meta da loja entre os vendedores?\n\nVale para todos os meses em aberto que têm meta da loja. As metas dos vendedores com histórico serão substituídas; quem ainda não tem histórico fica com a meta que você digitou.')) return;
    let feitos = 0; const probl = [];
    S.unidades.forEach((u) => MS.forEach((m) => {
      if (fech[m]) return; const lj = val($app.querySelector(`[data-loja="${u.id}"][data-m="${m}"]`)); if (!(lj > 0)) return;
      const cel = inp(`[data-u="${u.id}"][data-m="${m}"]`); if (!cel.length) return;
      const comMedia = [], pesos = []; let fixo = 0;
      cel.forEach((i) => { const md = mediaAntes(lanc, i.dataset.p, m); if (md && md.media > 0) { comMedia.push(i); pesos.push(md.media); } else { const v = val(i); fixo += v > 0 ? v : 0; } });
      const resto = Math.round((lj - fixo) * 100) / 100; const nomeMes = `${MESES[+m.slice(5, 7) - 1]} (${curtoUnid(u.id)})`;
      if (resto < 0) { probl.push(`${nomeMes}: as metas dos vendedores novos já passam da meta da loja`); return; }
      const r = distribuir(resto, pesos); if (!r) { probl.push(`${nomeMes}: nenhum vendedor com histórico para dividir`); return; }
      comMedia.forEach((i, k) => (i.value = numMeta(r[k]))); feitos++; }));
    marca();
    if (probl.length) alert(`Distribuído em ${feitos} mês(es). Não deu para distribuir:\n\n• ${probl.join('\n• ')}`);
    else toast(feitos ? `Distribuído em ${feitos} mês(es). Confira e clique em Salvar.` : 'Nenhum mês aberto com meta da loja preenchida.', 4000);
  };
  document.getElementById('m-copiar').onclick = () => {
    if (!confirm(`Copiar as metas de ${ano - 1} para os meses em aberto de ${ano}? Os valores atuais da tela serão substituídos onde houver valor em ${ano - 1}.`)) return;
    let n = 0; const ant = (m) => `${ano - 1}${m.slice(4)}`;
    inp('[data-loja]').forEach((i) => { if (i.disabled) return; const v = ML[i.dataset.loja + '|' + ant(i.dataset.m)]; if (v != null) { i.value = numMeta(v); n++; } });
    inp('[data-p]').forEach((i) => { if (i.disabled) return; const l = LM[i.dataset.p + '|' + ant(i.dataset.m)]; if (l && l.meta != null) { i.value = numMeta(l.meta); n++; } });
    marca(); toast(n ? `${n} valores copiados de ${ano - 1}. Confira e clique em Salvar.` : `Não há metas de ${ano - 1} para copiar.`, 4000);
  };
  document.getElementById('m-ajuste').onclick = () => {
    const t = prompt('Ajuste em % para todas as metas dos meses em aberto (loja e vendedores).\nEx.: 5 para +5%, -3 para −3%'); if (t == null) return;
    const pc = Number(String(t).replace(',', '.').replace('%', '').trim()); if (!isFinite(pc) || pc <= -100) { toast('Percentual inválido.'); return; }
    inp('.metas input').forEach((i) => { if (i.disabled) return; const v = val(i); if (v > 0) i.value = numMeta(Math.round(v * (1 + pc / 100))); });
    marca(); toast(`Ajuste de ${String(pc).replace('.', ',')}% aplicado. Confira e clique em Salvar.`, 4000);
  };
  document.getElementById('m-salvar').onclick = async (e) => {
    const bt = e.currentTarget; const ups = [], lojas = []; let ruim = false, apagarLoja = 0;
    inp('[data-p]').forEach((i) => { if (i.disabled) return; const v = val(i); if (Number.isNaN(v)) { ruim = true; i.style.borderColor = '#C0392B'; return; }
      const o = LM[i.dataset.p + '|' + i.dataset.m]; const antes = o && o.meta != null ? Number(o.meta) : null;
      if (v !== antes && !(v == null && !o)) ups.push({ pessoa: i.dataset.p, mes: i.dataset.m, meta: v }); });
    inp('[data-loja]').forEach((i) => { if (i.disabled) return; const v = val(i); if (Number.isNaN(v)) { ruim = true; i.style.borderColor = '#C0392B'; return; }
      const antes = ML[i.dataset.loja + '|' + i.dataset.m]; if (v == null) { if (antes != null) apagarLoja++; return; }
      if (v !== antes) lojas.push({ unidade: i.dataset.loja, mes: i.dataset.m, valor: v }); });
    if (ruim) { toast('Confira os valores marcados em vermelho.'); return; }
    if (!ups.length && !lojas.length) { toast(apagarLoja ? 'Para tirar uma meta da loja já gravada, digite o novo valor (não dá para deixar em branco).' : 'Nada mudou.', 4500); return; }
    bt.disabled = true;
    try {
      if (ups.length) await q(sb.from('lancamentos').upsert(ups, { onConflict: 'pessoa,mes' }));
      if (lojas.length) await q(sb.from('metas_loja').upsert(lojas, { onConflict: 'unidade,mes' }));
      toast(`Metas de ${ano} salvas (${ups.length + lojas.length} valores).`); render();
    } catch (err) { erro(err); bt.disabled = false; }
  };
}

const SITE = () => location.origin + location.pathname;
const codFmt = (c) => (c && c.length === 8 ? c.slice(0, 4) + '-' + c.slice(4) : c || '');
function convite(p, cod) { return `Olá, ${p.nome}! Seu acesso ao sistema de comissões da Rede do Campo está liberado.\n\n1. Abra: ${SITE()}\n2. Toque em "Primeiro acesso? Criar minha senha"\n3. Use este e-mail: ${p.email}\n4. Código de convite: ${codFmt(cod)}\n\nO código é pessoal e vale uma vez só. Não repasse. Qualquer dúvida, fale comigo.`; }
async function vPessoas() {
  await D.unidades(); const ps = await D.pessoas();
  const papeis = (p) => [p.is_admin && '<span class="chip cinza">Administrador</span>', !p.is_admin && p.is_leitura && '<span class="chip cinza">Administrador · leitura</span>', p.is_vendedor && (p.sem_comissao ? '<span class="chip cinza">Vende · sem comissão</span>' : '<span class="chip ok">Vendedor</span>'), p.is_financeiro && '<span class="chip" style="background:#E3EEF8;color:#1F4E79">Financeiro</span>', Number(p.pct_geral) > 0 && `<span class="chip sol">Comissão geral ${String(p.pct_geral).replace('.', ',')}%</span>`].filter(Boolean).join(' ') || '<span class="chip al">Sem permissão</span>';
  const conta = (p) => (!p.ativo ? '<span class="chip cinza">Inativo</span>' : p.auth_id ? ('cadastro_ok_em' in p && !p.cadastro_ok_em ? '<span class="chip sol">Conta criada · dados pendentes</span>' : '<span class="chip ok">Conta criada</span>') : '<span class="chip sol">Aguardando cadastro</span>');
  const conv = (p) => (!p.auth_id && p.ativo ? `<button class="btn sec" data-conv="${p.id}">Copiar convite</button>` : '')
    + (p.ativo && p.id !== S.me.id ? `<a class="btn sec" href="#/ver?p=${p.id}" title="Ver o sistema como ${esc(p.nome)} vê" aria-label="Ver o sistema como ${esc(p.nome)}">${ic('eye', 16)}</a>` : '');
  const rows = ps.map((p) => `<tr style="${p.ativo ? '' : 'opacity:.5'}"><td><b>${esc(p.nome)}</b>${p.nome_completo ? ` <small style="color:var(--suave)">· ${esc(p.nome_completo)}</small>` : ''}<br><small style="color:var(--suave)">${esc(p.email)}${p.celular ? ' · ' + esc(celFmt(p.celular)) : ''}</small></td><td>${papeis(p)}</td><td>${curtoUnid(p.unidade)}</td><td>${conta(p)}</td><td class="r"><div style="display:flex;gap:8px;justify-content:flex-end">${conv(p)}<button class="btn sec" data-ed="${p.id}">${ic('edit', 16)} Editar</button></div></td></tr>`).join('');
  const mrows = ps.map((p) => `<div class="lin" style="${p.ativo ? '' : 'opacity:.5'};flex-wrap:wrap"><div class="t"><b>${esc(p.nome)}</b><small>${curtoUnid(p.unidade)} · ${esc(p.email)}</small><div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:4px">${papeis(p)} ${conta(p)}</div></div><div style="display:flex;gap:8px">${conv(p)}<button class="btn sec" data-ed="${p.id}" aria-label="Editar ${esc(p.nome)}">${ic('edit', 16)}</button></div></div>`).join('');
  shell('pessoas', `${topo('Pessoas e permissões', 'Cadastre a equipe e escolha o que cada um pode ver', `<button class="btn" id="nova">${ic('plus', 18)} Cadastrar pessoa</button>`, false)}
<div class="aviso">${ic('info')}<div><b>Como funciona:</b> cadastre a pessoa com o e-mail dela e marque as permissões. Ela já aparece nos lançamentos. Depois clique em <b>Copiar convite</b> e mande por WhatsApp ou e-mail: a própria pessoa cria a senha em "Primeiro acesso". Para criar a conta é preciso o e-mail cadastrado aqui <b>e</b> o código do convite, que vale uma vez só.</div></div>
<div class="card"><div class="desk tab-wrap"><table><thead><tr><th>Nome</th><th>Permissões</th><th>Unidade</th><th>Conta</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="vazio">Ninguém cadastrado ainda.</td></tr>'}</tbody></table></div><div class="mob">${mrows}</div></div>`);
  document.getElementById('nova').onclick = () => editarPessoa(null);
  $app.querySelectorAll('[data-ed]').forEach((b) => (b.onclick = () => editarPessoa(ps.find((p) => p.id === b.dataset.ed))));
  $app.querySelectorAll('[data-conv]').forEach((b) => (b.onclick = async () => { const p = ps.find((x) => x.id === b.dataset.conv); let cod;
    try { const r = await q(sb.from('convites').select('codigo').eq('pessoa', p.id)); cod = r[0] ? r[0].codigo : await q(sb.rpc('novo_convite', { p_pessoa: p.id })); } catch (e) { erro(e); return; }
    const t = convite(p, cod);
    try { await navigator.clipboard.writeText(t); toast('Convite copiado! Cole no WhatsApp ou e-mail.'); } catch (e) { window.prompt('Copie o convite:', t); } }));
}
function editarPessoa(p0) {
  const novo = !p0; const p = p0 || { nome: '', email: '', unidade: null, inicio: null, is_vendedor: true, sem_comissao: false, is_financeiro: false, is_admin: false, pct_geral: null, base_geral: null, ativo: true };
  const opt = (v) => `<option value="">—</option>` + S.unidades.map((u) => `<option value="${u.id}" ${u.id === v ? 'selected' : ''}>${esc(u.nome)}</option>`).join('');
  const eu = !novo && p.id === S.me.id;
  const w = document.createElement('div'); w.className = 'modal-fundo';
  w.innerHTML = `<form class="modal" style="display:flex;flex-direction:column;gap:14px"><h2 style="font-size:26px">${novo ? 'Cadastrar pessoa' : 'Editar pessoa'}</h2>
<label class="campo">Nome<input class="inp" name="nome" value="${esc(p.nome)}" required></label>
<label class="campo">E-mail<input class="inp" type="email" name="email" value="${esc(p.email)}" required>${p.auth_id ? '<small style="font-weight:400;color:var(--suave)">Já tem conta criada com este e-mail. Se trocar, muda também o e-mail de entrar no sistema (a senha continua a mesma).</small>' : ''}</label>
<label class="campo">Unidade<select class="inp" name="unidade">${opt(p.unidade)}</select></label>
${novo ? '' : `<fieldset style="border:1px solid var(--linha);border-radius:12px;padding:12px;display:flex;flex-wrap:wrap;gap:10px"><legend style="font-weight:700;color:var(--madeira)">Dados pessoais</legend><small style="flex:1 1 100%;color:var(--suave)">${p.cadastro_ok_em ? 'Informados pela pessoa em ' + new Date(p.cadastro_ok_em).toLocaleDateString('pt-BR') + '.' : 'A pessoa preenche ao entrar no sistema pela primeira vez.'}</small>
<label class="campo" style="flex:1 1 100%">Nome completo<input class="inp" name="nome_completo" maxlength="120" value="${esc(p.nome_completo || '')}"></label>
<label class="campo" style="flex:1 1 150px">Nascimento<input class="inp" type="date" name="nascimento" value="${p.nascimento || ''}"></label>
<label class="campo" style="flex:1 1 150px">Celular<input class="inp" type="tel" name="celular" value="${esc(celFmt(p.celular))}"></label></fieldset>`}
<label class="campo">Começou em<input class="inp" type="date" name="inicio" value="${p.inicio || ''}"><small style="font-weight:400;color:var(--suave)">Opcional. A partir deste mês entra nos lançamentos e na média.</small></label>
<fieldset style="border:1px solid var(--linha);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:12px"><legend style="font-weight:700;color:var(--madeira)">Permissões</legend>
<label style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" class="check" name="is_vendedor" ${p.is_vendedor ? 'checked' : ''}><span><b>Vendedor</b><br><small style="color:var(--suave)">Comissão lançada todo mês. Vê só os próprios números.</small></span></label>
<label style="display:flex;gap:10px;align-items:flex-start;margin-left:32px"><input type="checkbox" class="check" name="sem_comissao" ${p.sem_comissao ? 'checked' : ''}><span><b>Vende, mas não é comissionado</b><br><small style="color:var(--suave)">As vendas contam só para o total da loja. Sem meta, sem comissão e fora do ranking.</small></span></label>
<label style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" class="check" name="is_financeiro" ${p.is_financeiro ? 'checked' : ''}><span><b>Financeiro</b><br><small style="color:var(--suave)">Vê todas as comissões a pagar e marca os pagamentos.</small></span></label>
<label style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" class="check" name="is_admin" ${p.is_admin ? 'checked' : ''} ${eu ? 'disabled' : ''}><span><b>Administrador</b><br><small style="color:var(--suave)">Acesso completo: lança, fecha o mês e gerencia pessoas.</small></span></label>
<label style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" class="check" name="is_leitura" ${p.is_leitura ? 'checked' : ''} ${eu ? 'disabled' : ''}><span><b>Administrador · somente leitura</b><br><small style="color:var(--suave)">Vê tudo o que o administrador vê, mas não altera nada. Para liberar a edição, marque "Administrador".</small></span></label></fieldset>
<fieldset style="border:1px solid #EBD77A;background:var(--sol-bg);border-radius:12px;padding:12px;display:flex;flex-wrap:wrap;gap:10px"><legend style="font-weight:700;color:var(--madeira)">Comissão geral (opcional)</legend>
<small style="flex:1 1 100%;color:#5C4A00">Para quem não é de vendas: percentual sobre o vendido da unidade, só se ela bater a meta da loja. A pessoa vê só a própria comissão.</small>
<label class="campo" style="flex:1 1 120px">Percentual (%)<input class="inp num" name="pct_geral" inputmode="decimal" value="${p.pct_geral != null ? String(p.pct_geral).replace('.', ',') : ''}" placeholder="ex.: 0,03"></label>
<label class="campo" style="flex:2 1 200px">Calculado sobre<select class="inp" name="base_geral">${opt(p.base_geral)}</select></label></fieldset>
${novo ? '' : `<label style="display:flex;gap:10px;align-items:center"><input type="checkbox" class="check" name="ativo" ${p.ativo ? 'checked' : ''} ${eu ? 'disabled' : ''}> Acesso ativo</label>`}
<div class="acoes" style="justify-content:flex-end"><button type="button" class="btn sec" data-x>Cancelar</button><button class="btn" type="submit">${novo ? 'Cadastrar' : 'Salvar'}</button></div></form>`;
  document.body.appendChild(w);
  w.querySelector('[data-x]').onclick = () => w.remove();
  w.onclick = (e) => { if (e.target === w) w.remove(); };
  w.querySelector('form').onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    const pctTxt = String(f.get('pct_geral') || '').trim(); const pct = pctTxt ? Number(pctTxt.replace(',', '.')) : null;
    if (pctTxt && (!isFinite(pct) || pct < 0 || pct > 100)) { toast('Percentual inválido.'); return; }
    if (pct && !f.get('base_geral')) { toast('Escolha a unidade da comissão geral.'); return; }
    const up = { nome: String(f.get('nome')).trim(), unidade: f.get('unidade') || null, inicio: f.get('inicio') || null, is_vendedor: !!f.get('is_vendedor'), sem_comissao: !!f.get('is_vendedor') && !!f.get('sem_comissao'), is_financeiro: !!f.get('is_financeiro'), pct_geral: pct || null, base_geral: pct ? f.get('base_geral') : null };
    const emailNovo = String(f.get('email')).trim().toLowerCase(); const trocaLogin = !novo && p.auth_id && emailNovo !== String(p.email || '').toLowerCase();
    if (!p.auth_id) up.email = emailNovo;
    if (trocaLogin && !confirm(`Trocar o e-mail de ${p.nome}?\n\nDe: ${p.email}\nPara: ${emailNovo}\n\nA partir de agora, ${p.nome.split(' ')[0]} entra no sistema com o e-mail novo (a senha continua a mesma).`)) return;
    if (!novo && 'cadastro_ok_em' in p) { up.nome_completo = String(f.get('nome_completo') || '').trim() || null; up.nascimento = f.get('nascimento') || null; up.celular = String(f.get('celular') || '').replace(/\D/g, '') || null; }
    if (!eu) { up.is_admin = !!f.get('is_admin'); up.is_leitura = !up.is_admin && !!f.get('is_leitura'); if (!novo) up.ativo = !!f.get('ativo'); }
    if (up.is_vendedor && !up.unidade) { toast('Vendedor precisa de uma unidade.'); return; }
    try {
      if (trocaLogin) await q(sb.rpc('trocar_email', { p_pessoa: p.id, p_email: emailNovo }));
      if (novo) await q(sb.from('pessoas').insert(up)); else await q(sb.from('pessoas').update(up).eq('id', p.id));
      w.remove(); toast(novo ? 'Pessoa cadastrada! Agora copie o convite.' : trocaLogin ? `Salvo! ${p.nome.split(' ')[0]} agora entra com ${emailNovo}.` : 'Salvo!', 4500); render();
    } catch (err) { const m = err.message || ''; if (/duplicate|unique|EMAIL_JA_USADO/i.test(m)) toast('Já existe alguém com este e-mail.', 4000); else if (/EMAIL_INVALIDO/.test(m)) toast('E-mail inválido. Confira e tente de novo.', 4000); else erro(err); }
  };
}

/* ---------------- Cadastro completo (obrigatório depois de entrar) ---------------- */
const celFmt = (c) => { const d = String(c || '').replace(/\D/g, ''); return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d; };
// só cobra se o banco já tiver a coluna (migração 04); antes disso, segue normal
const precisaCadastro = () => S.me && S.me.ativo && 'cadastro_ok_em' in S.me && !S.me.cadastro_ok_em;
function vCompletar() {
  const me = S.me; const hoje = new Date(); const max = `${hoje.getFullYear() - 14}-12-31`;
  $app.innerHTML = `<div class="login-form" style="min-height:100vh"><div class="box" style="max-width:460px"><img src="logo.png" alt="Rede do Campo · Trato Bom">
<form class="card pad" id="fc" style="display:flex;flex-direction:column;gap:14px;padding:28px">
<h1 style="font-size:28px">Complete seu cadastro</h1>
<p style="margin:0;color:var(--suave);font-size:14px;line-height:1.5">Antes de continuar, confira e complete seus dados. Leva menos de um minuto e só precisa fazer uma vez.</p>
<label class="campo">Nome completo<input class="inp" name="nome" autocomplete="name" required minlength="5" maxlength="120" value="${esc(me.nome_completo || '')}" placeholder="Seu nome e sobrenome"></label>
<label class="campo">Data de nascimento<input class="inp" type="date" name="nasc" autocomplete="bday" required min="1930-01-01" max="${max}" value="${me.nascimento || ''}"></label>
<label class="campo">Celular (com DDD)<input class="inp" type="tel" name="cel" autocomplete="tel-national" inputmode="tel" required placeholder="(35) 99999-9999" value="${esc(celFmt(me.celular))}"></label>
<label class="campo">E-mail<input class="inp" value="${esc(me.email || '')}" readonly style="background:#F6F4EE"><small style="font-weight:400;color:var(--suave)">É o seu login. Se estiver errado, fale com o administrador.</small></label>
<button class="btn" type="submit" style="min-height:50px;font-size:17px">${ic('check', 18)} Salvar e continuar</button>
<button class="btn sec" type="button" id="sair">Sair</button>
<p id="msg" style="margin:0;font-size:14px;color:var(--alerta-fg)"></p></form></div></div>`;
  const f = document.getElementById('fc'), msg = document.getElementById('msg');
  f.cel.oninput = () => { const d = f.cel.value.replace(/\D/g, '').slice(0, 11); f.cel.value = d.length > 2 ? `(${d.slice(0, 2)}) ${d.length > 10 ? d.slice(2, 7) + '-' + d.slice(7) : d.length > 6 ? d.slice(2, 6) + '-' + d.slice(6) : d.slice(2)}` : d; };
  document.getElementById('sair').onclick = () => sb.auth.signOut();
  f.onsubmit = async (e) => {
    e.preventDefault(); msg.textContent = '';
    const nome = f.nome.value.trim().replace(/\s+/g, ' '), cel = f.cel.value.replace(/\D/g, '');
    if (!nome.includes(' ')) { msg.textContent = 'Digite o nome completo (nome e sobrenome).'; return; }
    if (cel.length < 10 || cel.length > 11) { msg.textContent = 'Confira o celular: DDD + número.'; return; }
    const bt = f.querySelector('[type=submit]'); bt.disabled = true;
    try { await q(sb.rpc('completar_cadastro', { p_nome: nome, p_nascimento: f.nasc.value, p_celular: cel }));
      await carregarMe(); toast('Cadastro completo. Obrigado!'); render(); }
    catch (err) { bt.disabled = false; const m = String(err.message || '');
      msg.textContent = /NOME/.test(m) ? 'Digite o nome completo.' : /NASCIMENTO/.test(m) ? 'Confira a data de nascimento.' : /CELULAR/.test(m) ? 'Confira o celular: DDD + número.' : 'Não foi possível salvar: ' + m; }
  };
}

/* ---------------- roteador ---------------- */
/* ---------------- Backup (só admin): baixa uma cópia de todos os dados ---------------- */
const TABELAS_BACKUP = ['unidades', 'pessoas', 'meses', 'metas_loja', 'lancamentos', 'pagamentos', 'importacoes', 'vendas_notas', 'orix_vendedores', 'comissao_grupos', 'comissao_faixas', 'avisos', 'avisos_lidos', 'convites', 'envios', 'alteracoes', 'comissao_especial', 'vendas_pagto', 'receber_titulos', 'receber_importacoes', 'receber_baixas', 'clientes_contato', 'pagar_titulos', 'pagar_importacoes', 'pagar_baixas', 'fornecedores_pagto', 'estoque_itens', 'estoque_importacoes'];
const ultimoBackup = () => { try { return localStorage.getItem('backup-em'); } catch (e) { return null; } };
const diasDesde = (iso) => (iso ? Math.floor((Date.now() - Date.parse(iso)) / 86400000) : null);
function avisoBackup() { // aviso no painel do admin quando faz mais de 7 dias (ou nunca)
  const d = diasDesde(ultimoBackup()); if (d != null && d < 7) return '';
  return `<div class="aviso amarelo">${ic('lock')}<div style="flex:1"><b>${d == null ? 'Nenhum backup baixado neste computador.' : `Último backup há ${d} dias.`}</b> O plano gratuito do Supabase não guarda cópias: baixe um backup toda semana.</div><a class="btn sec" href="#/backup" style="min-height:38px">Fazer backup</a></div>`;
}
async function vBackup() {
  const ult = ultimoBackup(), d = diasDesde(ult);
  shell('backup', `${topo('Backup dos dados', 'Uma cópia de tudo o que está no sistema, salva no seu computador.', '', false)}
<div class="card pad" style="display:flex;flex-direction:column;gap:14px;max-width:760px">
<div class="aviso" style="margin:0">${ic('info')}<div>O Supabase gratuito <b>não guarda cópias</b> dos dados. Este botão baixa um arquivo com <b>tudo</b>: pessoas, metas, lançamentos, comissões, pagamentos, notas importadas, tabela de comissão, avisos e histórico. Guarde num lugar seguro (Google Drive, OneDrive, pendrive), <b>uma vez por semana</b> e sempre antes de fechar um mês.</div></div>
<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between">
<div><small style="color:var(--suave)">Último backup neste computador</small><div style="font-size:20px;font-weight:700;color:${d == null || d >= 7 ? 'var(--alerta-fg)' : 'var(--g700)'}">${ult ? new Date(ult).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) + (d ? ` · há ${d} dia${d > 1 ? 's' : ''}` : ' · hoje') : 'nunca'}</div></div>
<button class="btn" id="bk-ok">${ic('lock', 18)} Baixar backup agora</button></div>
<p id="bk-msg" style="margin:0;color:var(--suave);font-size:14px"></p>
<small style="color:var(--suave)">O arquivo tem dados pessoais da equipe (e-mail, celular, nascimento) e valores de comissão: não envie para ninguém de fora. Se um dia precisar restaurar, é com este arquivo.</small></div>`);
  document.getElementById('bk-ok').onclick = async (ev) => {
    const bt = ev.currentTarget, msg = document.getElementById('bk-msg'); bt.disabled = true;
    const out = { sistema: 'Rede do Campo · Comissões', gerado_em: new Date().toISOString(), gerado_por: S.me.nome, tabelas: {}, contagem: {} };
    try {
      for (const t of TABELAS_BACKUP) {
        msg.textContent = `Copiando ${t}…`; let linhas = [];
        for (let de = 0; ; de += 1000) { const pg = await q(sb.from(t).select('*').range(de, de + 999)); linhas = linhas.concat(pg); if (pg.length < 1000) break; }
        out.tabelas[t] = linhas; out.contagem[t] = linhas.length;
      }
      const blob = new Blob([JSON.stringify(out)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `backup-rede-do-campo-${hojeISO()}.json`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      try { localStorage.setItem('backup-em', out.gerado_em); } catch (e) {}
      const tot = Object.values(out.contagem).reduce((x, y) => x + y, 0);
      toast(`Backup baixado: ${tot} registros.`, 4000); render();
    } catch (err) { bt.disabled = false; msg.style.color = 'var(--alerta-fg)'; msg.textContent = 'Não foi possível fazer o backup: ' + (err.message || err); }
  };
}

/* ---------------- Vendas → Formas de pagamento ----------------
   Hoje: à vista × a prazo, pelo vencimento das notas de FATURAMENTO (o relatório do Órix não traz Pix/cartão).
   Quando houver o relatório de formas de pagamento, as formas entram aqui como novas séries. */
const FX_PRAZO = [['vista', 'À vista', '#2E6B33'], ['p30', 'Até 30 dias', '#E2A65C'], ['p60', '31 a 60 dias', '#D08A36'], ['p99', 'Mais de 60 dias', '#9A5F1C']];
const faixaPrazo = (n) => { if (!n.data || !n.vencimento) return 'vista'; const d = Math.round((Date.parse(n.vencimento) - Date.parse(n.data)) / 86400000); return d <= 0 ? 'vista' : d <= 30 ? 'p30' : d <= 60 ? 'p60' : 'p99'; };
function barrasEmpilhadas(linhas, { alt = 240, rot, series = FX_PRAZO }) { // linhas: [{rotulo, data, valores:{k:v}, total}]
  const max = Math.max(1, ...linhas.map((l) => l.total));
  if (linhas.length <= 10) { // poucos dias: uma linha por dia (mais fácil de ler que colunas soltas)
    const sem = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
    return linhas.map((l) => `<div class="bv" data-tip="${esc(rot(l))}"${l.data ? ` data-d="${l.data}" style="cursor:pointer"` : ''}><div class="bv-n">${l.data ? dataBR(l.data).slice(0, 5) + ' <small style="color:var(--suave);font-weight:400">' + sem[new Date(l.data + 'T12:00:00').getDay()] + '</small>' : esc(l.rotulo)}</div><div class="bv-b"><div style="width:${Math.max(1, (l.total / max) * 100)}%;display:flex;gap:2px">${series.map(([k, , cor]) => ((l.valores[k] || 0) > 0 ? `<i style="flex:${l.valores[k]};background:${cor}"></i>` : '')).join('')}</div></div><div class="bv-v">${brl(l.total)}</div></div>`).join('');
  }
  const W = 760, H = alt, pe = 52, pb = 28, pt = 8;
  const bw = Math.max(6, Math.min(40, (W - pe - 8) / Math.max(1, linhas.length) - 6)), passo = (W - pe - 8) / Math.max(1, linhas.length);
  const y = (v) => pt + (H - pt - pb) * (1 - v / max);
  const ticks = [0, 0.5, 1].map((f) => max * f);
  const grade = ticks.map((t) => `<line x1="${pe}" x2="${W}" y1="${y(t)}" y2="${y(t)}" stroke="#E7E2D6" stroke-width="1"/><text x="${pe - 8}" y="${y(t) + 4}" text-anchor="end" font-size="13" fill="#6B6358">${t >= 1000 ? Math.round(t / 1000) + ' mil' : Math.round(t)}</text>`).join('');
  const barras = linhas.map((l, i) => { const x = pe + i * passo + (passo - bw) / 2; let acc = 0;
    const segs = series.map(([k, , cor]) => { const v = Math.max(0, l.valores[k] || 0); if (!v) return ''; const y1 = y(acc + v), y0 = y(acc); acc += v;
      return `<rect x="${x}" y="${y1}" width="${bw}" height="${Math.max(0, y0 - y1 - 2)}" rx="2" fill="${cor}"/>`; }).join('');
    return `<g class="gb" data-tip="${esc(rot(l))}"${l.data ? ` data-d="${l.data}" style="cursor:pointer"` : ''}><rect x="${pe + i * passo}" y="${pt}" width="${passo}" height="${H - pt - pb}" fill="transparent"/>${segs}${linhas.length <= 31 && (linhas.length <= 12 || i % 2 === 0) ? `<text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle" font-size="13" fill="#6B6358">${esc(l.rotulo)}</text>` : ''}</g>`; }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Gráfico de barras empilhadas" style="display:block">${grade}${barras}</svg>`;
}
async function vFormas() {
  await D.unidades();
  const fu = S._vu || '', fc = S._vc || '';
  const [res, ps] = await Promise.all([q(sb.rpc('vendas_resumo', { p_mes: S.mes, p_tipo: 'faturado' })), D.pessoas()]);
  const P = {}; ps.forEach((p) => (P[p.id] = p));
  const nomeCod = {}; res.forEach((r) => (nomeCod[r.codigo] = r.tipo === 'pessoa' && P[r.pessoa] ? P[r.pessoa].nome : r.nome));
  const codigos = [...new Map(res.map((r) => [r.codigo, nomeCod[r.codigo]])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  let pgs = [];
  for (let de = 0; ; de += 1000) { let qq = sb.from('vendas_pagto').select('unidade,codigo,data,forma,valor').eq('mes', S.mes).range(de, de + 999);
    if (fu) qq = qq.eq('unidade', fu); if (fc) qq = qq.eq('codigo', fc); const pg = await q(qq).catch(() => []); pgs = pgs.concat(pg); if (pg.length < 1000) break; }
  pgs = pgs.filter((x) => x.forma !== SEM_FIN); // não entra no caixa: tem tela própria de conferência
  if (pgs.length) return vFormasPagto({ pgs, fu, fc, codigos, nomeCod });
  // sem o relatório de formas para este filtro: cai na estimativa pelo vencimento (avisa na tela)
  const outrasTem = (fu || fc) ? ((await sb.from('vendas_pagto').select('id', { count: 'exact', head: true }).eq('mes', S.mes)).count || 0) > 0 : false;
  const quemSem = fu && fc ? `${esc(nomeCod[fc] || fc)} em ${curtoUnid(fu)}` : fu ? curtoUnid(fu) : fc ? esc(nomeCod[fc] || fc) : 'Este mês';
  const avisoSem = `<div class="aviso laranja" style="margin-bottom:16px">${ic('info')}<div><b>${quemSem} ainda não tem o relatório de formas de pagamento de ${mesLabel(S.mes)}.</b>${outrasTem ? ' Por isso esta tela está diferente da outra loja.' : ''} Abaixo vai uma <b>estimativa pelo vencimento das notas</b> do faturamento (à vista × 30, 60 e 90+ dias). Para ver Pix, dinheiro, crédito, débito e a prazo, importe o relatório do Órix com a coluna <b>CONDICAOPAGAMENTO</b>${fu ? ` de ${curtoUnid(fu)}` : ''} em <a href="#/importar">Importação Órix</a>.</div></div>`;
  let notas = [];
  for (let de = 0; ; de += 1000) { let qq = sb.from('vendas_notas').select('unidade,codigo,data,vencimento,valor').eq('mes', S.mes).eq('tipo', 'faturado').range(de, de + 999);
    if (fu) qq = qq.eq('unidade', fu); if (fc) qq = qq.eq('codigo', fc); const pg = await q(qq); notas = notas.concat(pg); if (pg.length < 1000) break; }
  const soma = () => ({ vista: 0, p30: 0, p60: 0, p99: 0 }); const T = soma(); const porDia = {}, porV = {}; let diasPond = 0, valPrazo = 0;
  notas.forEach((n) => { const k = faixaPrazo(n), v = Number(n.valor); T[k] += v;
    (porDia[n.data] = porDia[n.data] || soma())[k] += v; (porV[n.codigo] = porV[n.codigo] || soma())[k] += v;
    if (k !== 'vista' && v > 0) { diasPond += v * Math.round((Date.parse(n.vencimento) - Date.parse(n.data)) / 86400000); valPrazo += v; } });
  const tot = Object.values(T).reduce((a, x) => a + x, 0), prazo = tot - T.vista, pc = (v) => (tot ? Math.round((v / tot) * 1000) / 10 : 0);
  const dias = Object.keys(porDia).sort().map((d) => ({ rotulo: d.slice(8, 10), data: d, valores: porDia[d], total: Object.values(porDia[d]).reduce((a, x) => a + x, 0) }));
  const vends = Object.entries(porV).map(([c, x]) => ({ c, nome: nomeCod[c] || c, x, total: Object.values(x).reduce((a, y) => a + y, 0) })).filter((v) => Math.abs(v.total) > 0.005).sort((a, b) => b.total - a.total);
  const tip = (l) => `${dataBR(l.data)} · ${FX_PRAZO.map(([k, n]) => `${n}: ${brl(l.valores[k] || 0)}`).join(' · ')} · Total ${brl(l.total)}`;
  const legenda = `<div class="leg">${FX_PRAZO.map(([k, n, cor]) => `<span><i style="background:${cor}"></i>${n}</span>`).join('')}</div>`;
  const maxV = Math.max(1, ...vends.map((v) => v.total));
  const barrasV = vends.map((v) => `<div class="bv" data-tip="${esc(v.nome + ' · ' + FX_PRAZO.map(([k, n]) => `${n}: ${brl(v.x[k])}`).join(' · '))}"><div class="bv-n">${esc(v.nome)}</div><div class="bv-b"><div style="width:${Math.max(1, (v.total / maxV) * 100)}%;display:flex;gap:2px">${FX_PRAZO.map(([k, , cor]) => v.x[k] > 0 ? `<i style="flex:${v.x[k]};background:${cor}"></i>` : '').join('')}</div></div><div class="bv-v">${brl(v.total)}<small>${pc(v.x.vista) && v.total ? Math.round((v.x.vista / v.total) * 100) : 0}% à vista</small></div></div>`).join('');
  const linhasT = vends.map((v) => `<tr><td><b>${esc(v.nome)}</b></td>${FX_PRAZO.map(([k]) => `<td class="r">${brl(v.x[k])}</td>`).join('')}<td class="r"><b>${brl(v.total)}</b></td><td class="r">${v.total ? Math.round((v.x.vista / v.total) * 100) : 0}%</td></tr>`).join('');
  const nomeF = fc ? nomeCod[fc] || fc : '';
  shell('formas', `${topo('Formas de pagamento', 'Vendas · Pix, dinheiro, cartão e a prazo, do relatório do Órix', `<a class="btn" href="#/importar">${ic('plus', 18)} Importar do Órix</a>`)}
${avisoSem}<div class="card pad filtro-box${fu || fc ? ' ativo' : ''}" style="margin-bottom:16px">
${fu || fc ? `<div class="filtro-ativo">${ic('check', 16)} Mostrando: <b>${fu ? curtoUnid(fu) : 'todas as lojas'}</b> · <b>${fc ? esc(nomeF) : 'todos os vendedores'}</b></div>` : ''}
<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end">
<label class="campo" style="flex:1 1 180px">Loja<select class="inp" id="v-u"><option value="">Todas</option>${S.unidades.map((u) => `<option value="${u.id}" ${fu === u.id ? 'selected' : ''}>${curtoUnid(u.id)}</option>`).join('')}</select></label>
<label class="campo" style="flex:2 1 240px">Vendedor<select class="inp" id="v-c"><option value="">Todos</option>${codigos.map(([c, n]) => `<option value="${esc(c)}" ${fc === c ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
<button class="btn" id="v-ok">${ic('check', 18)} Aplicar filtro</button>${fu || fc ? '<button class="btn sec" id="v-limpa">Limpar filtros</button>' : ''}</div></div>
${notas.length ? `<div class="grid">
<div class="card pad kpi"><div class="rot"><span class="ico">${ic('trend')}</span>Vendido no mês</div><div class="val">${brl(tot)}</div><small>${notas.length} notas de faturamento</small></div>
<div class="card pad kpi"><div class="rot"><span class="ico" style="color:#2a78d6">${ic('coin')}</span>À vista</div><div class="val">${brl(T.vista)}</div><small>${pc(T.vista)}% do vendido</small></div>
<div class="card pad kpi"><div class="rot"><span class="ico" style="color:#eb6834">${ic('cal')}</span>A prazo</div><div class="val">${brl(prazo)}</div><small>${pc(prazo)}% do vendido</small></div>
<div class="card pad kpi"><div class="rot"><span class="ico">${ic('clock')}</span>Prazo médio</div><div class="val">${valPrazo ? Math.round(diasPond / valPrazo) + ' dias' : '—'}</div><small>das vendas a prazo</small></div></div>
<div class="aviso" style="margin-bottom:16px">${ic('info')}<div>Hoje o relatório do Órix só mostra o <b>vencimento</b> de cada nota, por isso a divisão é <b>à vista × a prazo</b> (vencimento no mesmo dia = à vista). <b>Pix, dinheiro, débito e crédito</b> entram aqui quando importarmos o relatório de formas de pagamento.</div></div>
<div class="card pad" style="margin-bottom:16px"><div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center"><h2 style="font-size:23px">Dia a dia${nomeF ? ' · ' + esc(nomeF) : ''}</h2>${legenda}</div>
<div class="graf" style="margin-top:10px">${barrasEmpilhadas(dias, { rot: tip })}</div></div>
<div class="card pad" style="margin-bottom:16px"><div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center"><h2 style="font-size:23px">Por vendedor</h2><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">${legenda}<button class="btn sec" id="fp-excel">${ic('print', 18)} Baixar Excel</button></div></div>
<div class="graf" style="margin-top:12px">${barrasV}</div>
<div class="tab-wrap" style="margin-top:14px"><table><thead><tr><th>Vendedor</th>${FX_PRAZO.map(([, n]) => `<th class="r">${n}</th>`).join('')}<th class="r">Total</th><th class="r">% à vista</th></tr></thead><tbody>${linhasT}</tbody>
<tfoot><tr><td>Total</td>${FX_PRAZO.map(([k]) => `<td class="r">${brl(T[k])}</td>`).join('')}<td class="r">${brl(tot)}</td><td class="r">${pc(T.vista)}%</td></tr></tfoot></table></div></div>` : `<div class="card vazio">Nenhum faturamento importado em ${mesLabel(S.mes)}${fu || fc ? ' com esse filtro' : ''}.</div>`}
<div id="fp-tip" class="fp-tip" hidden></div>`);
  ligaMes();
  const vu = document.getElementById('v-u'), vc = document.getElementById('v-c'), vok = document.getElementById('v-ok');
  const pend = () => vok.classList.toggle('pendente', vu.value !== fu || vc.value !== fc); vu.onchange = pend; vc.onchange = pend;
  vok.onclick = () => { S._vu = vu.value; S._vc = vc.value; render(); };
  const lp = document.getElementById('v-limpa'); if (lp) lp.onclick = () => { S._vu = ''; S._vc = ''; render(); };
  $app.querySelectorAll('[data-vt]').forEach((b) => (b.onclick = () => { S._vt = b.dataset.vt; S._vc = ''; S._vg = ''; render(); }));
  // dica ao passar o mouse (barras do dia e de cada vendedor)
  const tp = document.getElementById('fp-tip');
  $app.querySelectorAll('[data-tip]').forEach((el) => { el.onmousemove = (e) => { tp.hidden = false; tp.textContent = el.dataset.tip; tp.style.left = Math.min(e.clientX + 14, innerWidth - 340) + 'px'; tp.style.top = e.clientY + 14 + 'px'; }; el.onmouseleave = () => (tp.hidden = true); });
  const xb = document.getElementById('fp-excel');
  if (xb) xb.onclick = async () => { xb.disabled = true; try { await carregaScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'); const X = window.XLSX, wb = X.utils.book_new();
      const cab = [[`Rede do Campo · Formas de pagamento (à vista × a prazo) · ${mesLabel(S.mes)}`], [`Loja: ${fu ? curtoUnid(fu) : 'todas'} · Vendedor: ${nomeF || 'todos'}`], []];
      const tit = FX_PRAZO.map(([, n]) => n);
      X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(cab.concat([['Vendedor', ...tit, 'Total', '% à vista']], vends.map((v) => [v.nome, ...FX_PRAZO.map(([k]) => Math.round(v.x[k] * 100) / 100), Math.round(v.total * 100) / 100, v.total ? Math.round((v.x.vista / v.total) * 1000) / 10 : 0]))), 'Por vendedor');
      X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(cab.concat([['Dia', ...tit, 'Total']], dias.map((d) => [dataBR(d.data), ...FX_PRAZO.map(([k]) => Math.round((d.valores[k] || 0) * 100) / 100), Math.round(d.total * 100) / 100]))), 'Dia a dia');
      X.writeFile(wb, `formas-pagamento-${S.mes.slice(0, 7)}${fu ? '-' + fu : ''}.xlsx`);
    } catch (err) { toast('Não foi possível gerar o Excel: ' + (err.message || err), 5000); } xb.disabled = false; };
}

// Mês a mês: para cada forma, uma barra por mês (do mais antigo ao atual), mesma escala para todos
function cardMesAMes(hist, SER) {
  const meses = [...new Set(hist.map((x) => x.mes))].sort(); if (!meses.length) return '';
  const V = {}; hist.forEach((x) => { const k = x.forma + '|' + x.mes; V[k] = (V[k] || 0) + Number(x.valor); });
  const max = Math.max(1, ...Object.values(V)); const tom = (i) => 0.35 + 0.65 * ((i + 1) / meses.length); // mês atual mais forte
  const linhas = SER.filter(([k]) => meses.some((m) => V[k + '|' + m])).map(([k, n, cor]) => `<div class="mm-f"><div class="fp-n"><i style="background:${cor}"></i>${esc(n)}</div><div class="mm-bs">${meses.map((m, i) => { const v = V[k + '|' + m] || 0;
      return `<div class="mm-b" data-tip="${esc(n + ' · ' + mesLabel(m) + ': ' + brl(v))}"><span class="mm-m">${mesCurto(m)}</span><span class="fp-b"><i style="width:${v ? Math.max(1, (v / max) * 100) : 0}%;background:${cor};opacity:${tom(i)}"></i></span><b>${v ? brl(v) : '—'}</b></div>`; }).join('')}</div></div>`).join('');
  return `<div class="card pad" style="margin-bottom:16px"><div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:baseline"><h2 style="font-size:23px">Mês a mês</h2><small style="color:var(--suave)">${meses.length === 1 ? 'Só ' + mesLabel(meses[0]) + ' importado até agora: os outros meses aparecem aqui quando forem importados.' : 'Uma barra por mês para cada forma de pagamento'}</small></div><div class="mm">${linhas}</div></div>`;
}
async function vFormasPagto({ pgs: todos, fu, fc, codigos, nomeCod }) {
  const sfAv = await avisoSemFin();
  let hist = []; const ini = addMes(S.mes, -5);
  for (let de = 0; ; de += 1000) { let qq = sb.from('vendas_pagto').select('mes,forma,valor').gte('mes', ini).lte('mes', S.mes).neq('forma', SEM_FIN).range(de, de + 999);
    if (fu) qq = qq.eq('unidade', fu); if (fc) qq = qq.eq('codigo', fc); const pg = await q(qq).catch(() => []); hist = hist.concat(pg); if (pg.length < 1000) break; }
  const diasDisp = [...new Set(todos.map((x) => x.data))].sort(), hoje = hojeISO(), ontem = addDiaISO(hoje, -1);
  const fd = diasDisp.includes(S._vd) ? S._vd : '';
  const formasDisp = [...new Set(todos.map((x) => x.forma))]; const ff = formasDisp.includes(S._vf) ? S._vf : '';
  const pgs = todos.filter((x) => (!fd || x.data === fd) && (!ff || x.forma === ff));
  if (ff) hist = hist.filter((x) => x.forma === ff);
  const semana = (d) => ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(d + 'T12:00:00').getDay()];
  const extras = formasDisp.filter((f) => !FORMAS.some(([n]) => n === f));
  const SER_TODAS = FORMAS.map(([n, cor]) => [n, n, cor]).concat(extras.map((f) => [f, f, '#8A8176']));
  const SER = ff ? SER_TODAS.filter(([k]) => k === ff) : SER_TODAS;
  const vazio = () => Object.fromEntries(SER.map(([k]) => [k, 0]));
  const T = vazio(), porDia = {}, porV = {}, qtd = vazio();
  pgs.forEach((x) => { const v = Number(x.valor); T[x.forma] += v; qtd[x.forma]++; (porDia[x.data] = porDia[x.data] || vazio())[x.forma] += v; (porV[x.codigo || '—'] = porV[x.codigo || '—'] || vazio())[x.forma] += v; });
  const tot = Object.values(T).reduce((a, x) => a + x, 0), pc = (v) => (tot ? Math.round((v / tot) * 1000) / 10 : 0);
  const dias = Object.keys(porDia).sort().map((d) => ({ rotulo: d.slice(8, 10), data: d, valores: porDia[d], total: Object.values(porDia[d]).reduce((a, x) => a + x, 0) }));
  const vends = Object.entries(porV).map(([c, x]) => ({ c, nome: nomeCod[c] || c, x, total: Object.values(x).reduce((a, y) => a + y, 0) })).sort((a, b) => b.total - a.total);
  const lojas = [...new Set(pgs.map((x) => x.unidade))].map(curtoUnid).join(' e ');
  // devoluções: notas de devolução do faturamento importado, nos mesmos dias do relatório de formas
  let devs = []; if (!ff || ff === 'Devoluções') { const dIni = fd || diasDisp[0], dFim = fd || diasDisp[diasDisp.length - 1];
    for (let de = 0; ; de += 1000) { let qq = sb.from('vendas_notas').select('unidade,codigo,data,valor').eq('mes', S.mes).eq('tipo', 'faturado').eq('devolucao', true).gte('data', dIni).lte('data', dFim).range(de, de + 999);
      if (fu) qq = qq.eq('unidade', fu); if (fc) qq = qq.eq('codigo', fc); const pg = await q(qq).catch(() => []); devs = devs.concat(pg); if (pg.length < 1000) break; }
    devs = devs.filter((d) => todos.some((x) => x.unidade === d.unidade)); }
  const DEV = { v: devs.reduce((a, d) => a + Number(d.valor), 0), n: devs.length }; const devV = {}; devs.forEach((d) => (devV[d.codigo || '—'] = (devV[d.codigo || '—'] || 0) + Number(d.valor)));
  const ds = Object.keys(porDia).sort(); const nomeF = fc ? nomeCod[fc] || fc : '';
  const leg = `<div class="leg">${SER.map(([, n, cor]) => `<span><i style="background:${cor}"></i>${esc(n)}</span>`).join('')}</div>`;
  const VM = {}; hist.forEach((x) => { const m = (VM[x.mes] = VM[x.mes] || {}); m[x.forma] = (m[x.forma] || 0) + Number(x.valor); }); const mesesH = Object.keys(VM).sort();
  const linhaVP = (rot, sub, vals, total, attrs, on) => { const pr = somaPrazo(vals), vi = total - pr; // uma barra à vista × a prazo
    return `<div class="dm-l${on ? ' on' : ''}" ${attrs} style="cursor:pointer"><span class="dm-r">${rot}${sub ? ` <small>${sub}</small>` : ''}</span><span class="dm-b">${vi > 0 ? `<i style="flex:${vi};background:${COR_VISTA}"></i>` : ''}${pr > 0 ? `<i style="flex:${pr};background:${COR_PRAZO}"></i>` : ''}</span><b class="r">${brl(total)}</b></div>`; };
  const maxV = Math.max(1, ...vends.map((v) => v.total));
  const barrasV = vends.map((v) => `<div class="bv" data-tip="${esc(v.nome + ' · ' + SER.filter(([k]) => v.x[k]).map(([k, n]) => `${n}: ${brl(v.x[k])}`).join(' · '))}"><div class="bv-n">${esc(v.nome)}</div><div class="bv-b"><div style="width:${Math.max(1, (v.total / maxV) * 100)}%;display:flex;gap:2px">${SER.map(([k, , cor]) => (v.x[k] > 0 ? `<i style="flex:${v.x[k]};background:${cor}"></i>` : '')).join('')}</div></div><div class="bv-v">${brl(v.total)}<small>${ff ? esc(ff) : (v.total ? Math.round(((v.x['Pix'] || 0) / v.total) * 100) : 0) + '% no Pix'}</small></div></div>`).join('');
  const tip = (l) => `${dataBR(l.data)} · ${SER.filter(([k]) => l.valores[k]).map(([k, n]) => `${n}: ${brl(l.valores[k])}`).join(' · ')} · Total ${brl(l.total)}`;
  const rows = vends.map((v) => `<tr><td><b>${esc(v.nome)}</b></td>${SER.map(([k]) => `<td class="r">${v.x[k] ? brl(v.x[k]) : '—'}</td>`).join('')}<td class="r"><b>${brl(v.total)}</b></td>${DEV.n ? `<td class="r">${devV[v.c] ? brl(devV[v.c]) : '—'}</td><td class="r">${brl(v.total + (devV[v.c] || 0))}</td>` : ''}<td class="r">${v.total ? Math.round((somaPrazo(v.x) / v.total) * 100) : 0}%</td></tr>`).join('');
  shell('formas', `${topo('Formas de pagamento', 'Vendas · Pix, dinheiro, cartão e a prazo, do relatório do Órix', `<a class="btn" href="#/importar">${ic('plus', 18)} Importar do Órix</a>`)}${sfAv}
<div class="card pad filtro-box${fu || fc ? ' ativo' : ''}" style="margin-bottom:16px">
${fu || fc || fd || ff ? `<div class="filtro-ativo">${ic('check', 16)} Mostrando: <b>${fu ? curtoUnid(fu) : 'todas as lojas'}</b> · <b>${fc ? esc(nomeF) : 'todos os vendedores'}</b> · <b>${fd ? dataBR(fd) : 'todos os dias'}</b>${ff ? ` · <b>só ${esc(ff)}</b>` : ''}</div>` : ''}
<div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end">
<label class="campo" style="flex:1 1 180px">Loja<select class="inp" id="v-u"><option value="">Todas</option>${S.unidades.map((u) => `<option value="${u.id}" ${fu === u.id ? 'selected' : ''}>${curtoUnid(u.id)}</option>`).join('')}</select></label>
<label class="campo" style="flex:2 1 240px">Vendedor<select class="inp" id="v-c"><option value="">Todos</option>${codigos.map(([c, n]) => `<option value="${esc(c)}" ${fc === c ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
<label class="campo" style="flex:1 1 170px">Dia<select class="inp" id="v-d"><option value="">Todos os dias</option>${diasDisp.slice().reverse().map((d) => `<option value="${d}" ${fd === d ? 'selected' : ''}>${dataBR(d).slice(0, 5)} · ${semana(d)}${d === hoje ? ' (hoje)' : d === ontem ? ' (ontem)' : ''}</option>`).join('')}</select></label>
<button class="btn" id="v-ok">${ic('check', 18)} Aplicar filtro</button>${fu || fc || fd || ff ? '<button class="btn sec" id="v-limpa">Limpar filtros</button>' : ''}</div>
<div class="fp-atalhos"><span>Ver rápido:</span><button class="chip-btn ${fd === hoje ? 'on' : ''}" data-dia="${hoje}" ${diasDisp.includes(hoje) ? '' : 'disabled title="Ainda não importado"'}>Hoje</button><button class="chip-btn ${fd === ontem ? 'on' : ''}" data-dia="${ontem}" ${diasDisp.includes(ontem) ? '' : 'disabled title="Não importado"'}>Ontem</button><button class="chip-btn ${!fd ? 'on' : ''}" data-dia="">Todos os dias</button></div></div>
<div class="aviso" style="margin-bottom:16px">${ic('info')}<div>Do relatório de formas de pagamento importado: <b>${lojas}</b>, ${ds.length === 1 ? 'dia ' + dataBR(ds[0]) : `de ${dataBR(ds[0])} a ${dataBR(ds[ds.length - 1])} (${ds.length} dias)`}, ${pgs.length} notas. Para ter o mês inteiro, importe o relatório do mês (ou dia a dia) de cada loja.</div></div>
<div class="card pad vh" style="margin-bottom:16px">
<div class="vh-cab"><h2 style="font-size:26px">${fd ? (fd === hoje ? 'Hoje' : fd === ontem ? 'Ontem' : 'Dia ' + dataBR(fd).slice(0, 5)) + ' · ' + semana(fd) : mesLabel(S.mes) + ' · até ' + dataBR(ds[ds.length - 1]).slice(0, 5)}${ff ? ' · só ' + esc(ff) : ''}</h2><small>${fu ? curtoUnid(fu) : 'Todas as lojas'} · ${nomeF ? esc(nomeF) : 'todos os vendedores'} · ${fd ? dataBR(fd) : 'todos os dias'}</small></div>
<div class="fp-formas" role="tablist" aria-label="Forma de pagamento"><button class="chip-btn ${!ff ? 'on' : ''}" data-forma="">Todas as formas</button>${SER_TODAS.filter(([k]) => formasDisp.includes(k)).map(([k, n, cor]) => `<button class="chip-btn ${ff === k ? 'on' : ''}" data-forma="${esc(k)}"><i style="background:${cor}"></i>${esc(n)}</button>`).join('')}</div>
${blocoFormas({ T, Q: qtd, rotulo: fd ? 'Vendido no dia' : 'Vendido no mês', dev: DEV })}</div>
<div class="dm-grid">
<div class="card pad"><div class="vh-cab"><h2 style="font-size:22px">Dia a dia</h2><small>${dias.length} dia${dias.length > 1 ? 's' : ''} importado${dias.length > 1 ? 's' : ''}${fd ? ' · clique em outro dia ou em "Todos os dias"' : ''}</small></div>
${dias.slice().reverse().map((l) => linhaVP(l.data === fd ? `<b>${dataBR(l.data).slice(0, 5)}</b>` : dataBR(l.data).slice(0, 5), semana(l.data), l.valores, l.total, `data-d="${l.data}" data-tip="${esc(tip(l))}"`, l.data === fd)).join('')}
<small class="dm-leg">Verde = à vista · laranja = a prazo · clique num dia para ver só ele</small></div>
<div class="card pad"><div class="vh-cab"><h2 style="font-size:22px">Mês a mês</h2><small>${mesesH.length === 1 ? 'só ' + mesCurto(mesesH[0]).replace(/^./, (c) => c.toUpperCase()) + ' importado' : mesesH.length + ' meses'}</small></div>
${mesesH.slice().reverse().map((m) => linhaVP(mesCurto(m).replace(/^./, (c) => c.toUpperCase()), '', VM[m], Object.values(VM[m]).reduce((a, x) => a + x, 0), `data-tip="${esc(mesLabel(m) + ' · ' + Object.entries(VM[m]).filter(([, v]) => v).map(([k, v]) => k + ': ' + brl(v)).join(' · '))}"`, m === S.mes)).join('')}
<small class="dm-leg">${mesesH.length === 1 ? 'Os outros meses aparecem aqui quando forem importados.' : 'Verde = à vista · laranja = a prazo'}</small></div></div>
<div class="card pad" style="margin-bottom:16px"><div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center"><h2 style="font-size:23px">Por vendedor${fd ? ' · ' + dataBR(fd).slice(0, 5) : ''}</h2><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">${leg}<button class="btn sec" id="fp-excel">${ic('print', 18)} Baixar Excel</button></div></div>
<div class="pv-h"><span>Vendedor</span><span></span><span class="r">Total</span><span class="r">% a prazo</span></div>
${vends.map((v) => `<div class="pv-l" data-tip="${esc(v.nome + ' · ' + SER.filter(([k]) => v.x[k]).map(([k, n]) => `${n}: ${brl(v.x[k])}`).join(' · '))}"><b>${esc(v.nome)}</b><span class="pv-b"><span style="width:${Math.max(1, (v.total / maxV) * 100)}%">${SER.map(([k, , cor]) => (v.x[k] > 0 ? `<i style="flex:${v.x[k]};background:${cor}"></i>` : '')).join('')}</span></span><b class="r">${brl(v.total)}</b><span class="r pv-p">${v.total ? Math.round((somaPrazo(v.x) / v.total) * 100) : 0}%</span></div>`).join('')}
<details class="pv-det"><summary>Ver tabela com os valores de cada forma</summary>
<div class="tab-wrap" style="margin-top:10px"><table><thead><tr><th>Vendedor</th>${SER.map(([, n]) => `<th class="r">${esc(n)}</th>`).join('')}<th class="r">Total</th>${DEV.n ? '<th class="r">Devoluções</th><th class="r">Líquido</th>' : ''}<th class="r">% a prazo</th></tr></thead><tbody>${rows}</tbody>
<tfoot><tr><td>Total</td>${SER.map(([k]) => `<td class="r">${brl(T[k])}</td>`).join('')}<td class="r">${brl(tot)}</td>${DEV.n ? `<td class="r">${brl(DEV.v)}</td><td class="r">${brl(tot + DEV.v)}</td>` : ''}<td class="r">${tot ? Math.round((somaPrazo(T) / tot) * 100) : 0}%</td></tr></tfoot></table></div></details></div>
<div id="fp-tip" class="fp-tip" hidden></div>`);
  ligaMes();
  const vu = document.getElementById('v-u'), vc = document.getElementById('v-c'), vok = document.getElementById('v-ok');
  const vd = document.getElementById('v-d');
  const pend = () => vok.classList.toggle('pendente', vu.value !== fu || vc.value !== fc || vd.value !== fd); vu.onchange = pend; vc.onchange = pend; vd.onchange = pend;
  vok.onclick = () => { S._vu = vu.value; S._vc = vc.value; S._vd = vd.value; render(); };
  const lp = document.getElementById('v-limpa'); if (lp) lp.onclick = () => { S._vu = ''; S._vc = ''; S._vd = ''; S._vf = ''; render(); };
  $app.querySelectorAll('[data-dia]').forEach((b) => (b.onclick = () => { S._vd = b.dataset.dia; render(); }));
  $app.querySelectorAll('[data-forma]').forEach((b) => (b.onclick = () => { S._vf = S._vf === b.dataset.forma && b.dataset.forma ? '' : b.dataset.forma; render(); }));
  const det = $app.querySelector('.dd-det'); if (det) det.ontoggle = () => (S._ddAberto = det.open);
  $app.querySelectorAll('.gb[data-d], .bv[data-d], .dm-l[data-d]').forEach((el) => (el.onclick = () => { S._vd = S._vd === el.dataset.d ? '' : el.dataset.d; render(); }));
  $app.querySelectorAll('[data-vt]').forEach((b) => (b.onclick = () => { S._vt = b.dataset.vt; S._vc = ''; S._vg = ''; render(); }));
  const tp = document.getElementById('fp-tip');
  $app.querySelectorAll('[data-tip]').forEach((el) => { el.onmousemove = (e) => { tp.hidden = false; tp.textContent = el.dataset.tip; tp.style.left = Math.min(e.clientX + 14, innerWidth - 340) + 'px'; tp.style.top = e.clientY + 14 + 'px'; }; el.onmouseleave = () => (tp.hidden = true); });
  const xb = document.getElementById('fp-excel');
  if (xb) xb.onclick = async () => { xb.disabled = true; try { await carregaScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'); const X = window.XLSX, wb = X.utils.book_new();
      const cab = [[`Rede do Campo · Formas de pagamento · ${mesLabel(S.mes)}${fd ? ' · dia ' + dataBR(fd) : ''}`], [`Loja: ${fu ? curtoUnid(fu) : 'todas'} · Vendedor: ${nomeF || 'todos'}`], []]; const tit = SER.map(([, n]) => n);
      X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(cab.concat([['Vendedor', ...tit, 'Total', 'Devoluções', 'Líquido', '% a prazo']], vends.map((v) => [v.nome, ...SER.map(([k]) => Math.round(v.x[k] * 100) / 100), Math.round(v.total * 100) / 100, Math.round((devV[v.c] || 0) * 100) / 100, Math.round((v.total + (devV[v.c] || 0)) * 100) / 100, v.total ? Math.round((somaPrazo(v.x) / v.total) * 1000) / 10 : 0]))), 'Por vendedor');
      X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(cab.concat([['Dia', ...tit, 'Total']], dias.map((d) => [dataBR(d.data), ...SER.map(([k]) => Math.round((d.valores[k] || 0) * 100) / 100), Math.round(d.total * 100) / 100]))), 'Dia a dia');
      X.writeFile(wb, `formas-pagamento-${S.mes.slice(0, 7)}${fu ? '-' + fu : ''}.xlsx`);
    } catch (err) { toast('Não foi possível gerar o Excel: ' + (err.message || err), 5000); } xb.disabled = false; };
}
/* ---------------- Notas "Sem financeiro": conferir o que cada uma é ---------------- */
const SEM_FIN = 'Sem financeiro';
const SF_TIPOS = [['bonificacao', 'Bonificação', '🎁'], ['transferencia', 'Transferência entre lojas', '🔁'], ['remessa', 'Remessa', '📦'], ['ja_pago', 'Já paga em outra nota', '🧾'], ['venda_errada', 'Venda com a forma errada', '⚠️'], ['outro', 'Outro', '✏️']];
const sfTipo = (k) => SF_TIPOS.find((x) => x[0] === k);
// palpite pelo CFOP / natureza do Órix (só pré-seleciona; quem confere é que salva)
const sfPalpite = (nat) => { const x = String(nat || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  return /BONIFIC|BRINDE|AMOSTRA|DOAC/.test(x) ? 'bonificacao' : /TRANSFER/.test(x) ? 'transferencia' : /REMESSA|COMODATO|DEMONSTRA|CONSERTO|CONSIGNA|ARMAZENA/.test(x) ? 'remessa' : /VENDA/.test(x) ? 'venda_errada' : ''; };
const podeSF = (u) => !S.me._sim && ((S.me.is_admin && !S.me.soLeitura) || (!!S.me.soLeitura && !!S.me.unidade)); // Ismael: as duas lojas
// aviso (Painel e Formas de pagamento): notas Sem financeiro que ninguém conferiu ainda
async function avisoSemFin() {
  let qq = sb.from('vendas_pagto').select('unidade,valor').eq('forma', SEM_FIN).eq('mes', S.mes).is('sf_tipo', null).limit(1000);
  const rs = await q(qq).catch(() => []); if (!rs.length) return '';
  const v = rs.reduce((a, x) => a + Number(x.valor), 0); const lojas = [...new Set(rs.map((x) => x.unidade))].map(curtoUnid).join(' e ');
  return `<div class="aviso laranja" style="margin-bottom:16px">${ic('info')}<div><b>⚠️ ${rs.length} nota${rs.length > 1 ? 's' : ''} "Sem financeiro" para conferir · ${brl(v)}</b> (${lojas}). Elas não geram nada a receber e não entram no faturado. Marque o que é cada uma (bonificação, transferência, remessa…) ou corrija a forma de pagamento no Órix. <a href="#/semfin"><b>Conferir notas →</b></a></div></div>`;
}
async function vSemFin() {
  await D.unidades();
  const F = S._sf || (S._sf = { u: '', st: 'pend', t: '' });
  let rs = [];
  for (let de = 0; ; de += 1000) { const pg = await q(sb.from('vendas_pagto').select('id,unidade,mes,data,serie,nota,codigo,valor,cliente,natureza,itens,sf_tipo,sf_obs,sf_por,sf_em').eq('forma', SEM_FIN).eq('mes', S.mes).order('data', { ascending: false }).range(de, de + 999)); rs = rs.concat(pg); if (pg.length < 1000) break; }
  const [ov, ps, hist] = await Promise.all([q(sb.from('orix_vendedores').select('codigo,nome,pessoa')).catch(() => []), D.pessoas(),
    q(sb.from('vendas_pagto').select('id,cliente,sf_tipo,data').eq('forma', SEM_FIN).not('sf_tipo', 'is', null).not('cliente', 'is', null).order('data', { ascending: false }).limit(2000)).catch(() => [])]);
  // aprende com o que já foi marcado: para cada cliente, o tipo mais marcado (empate: o mais recente)
  // aprende com o que já foi marcado: o tipo mais marcado para o mesmo cliente (empate: o mais recente)
  const cli = (c) => String(c || '').trim().toUpperCase();
  const aprendido = (x) => { if (!x.cliente) return null; const outros = hist.filter((h) => h.sf_tipo && h.cliente && h.id !== x.id && cli(h.cliente) === cli(x.cliente));
    if (!outros.length) return null; const T = {}; outros.forEach((h) => (T[h.sf_tipo] = (T[h.sf_tipo] || 0) + 1)); const best = Object.entries(T).sort((p, q2) => q2[1] - p[1] || (p[0] === outros[0].sf_tipo ? -1 : q2[0] === outros[0].sf_tipo ? 1 : 0))[0];
    return { tipo: best[0], n: best[1], total: outros.length }; };
  const P = {}; ps.forEach((p) => (P[p.id] = p)); const NV = {}; ov.forEach((o) => (NV[o.codigo] = (o.pessoa && P[o.pessoa] && P[o.pessoa].nome) || o.nome));
  const vend = (c) => (c && NV[c] ? esc(NV[c]) : `Código ${esc(c || '—')} <span class="chip al" title="Esse código de vendedor não está cadastrado no Órix">sem cadastro</span>`);
  const daLoja = rs.filter((x) => !F.u || x.unidade === F.u);
  const lista = daLoja.filter((x) => (F.st === 'pend' ? !x.sf_tipo : F.st === 'ok' ? !!x.sf_tipo : true) && (!F.t || x.sf_tipo === F.t));
  const soma = (a) => a.reduce((s, x) => s + Number(x.valor), 0);
  const pend = daLoja.filter((x) => !x.sf_tipo), ok = daLoja.filter((x) => x.sf_tipo);
  const porLoja = S.unidades.map((u) => { const a = rs.filter((x) => x.unidade === u.id); if (!a.length) return ''; const p = a.filter((x) => !x.sf_tipo);
    return `<div class="card pad kpi"><div class="rot"><span class="ico">${ic('shop')}</span>${esc(curtoUnid(u.id))}</div><div class="val">${brl(soma(a))}</div><small>${a.length} nota${a.length > 1 ? 's' : ''} · ${p.length ? `<b style="color:var(--alerta-fg)">${p.length} para conferir</b>` : '<b style="color:var(--g700)">tudo conferido ✅</b>'}</small></div>`; }).join('');
  const porTipo = SF_TIPOS.map(([k, n, e]) => { const a = ok.filter((x) => x.sf_tipo === k); return a.length ? `<button class="chip-btn ${F.t === k ? 'on' : ''}" data-sf-f="t" data-v="${k}">${e} ${esc(n)} · ${a.length} · ${brl(soma(a))}</button>` : ''; }).join('');
  const linha = (x) => { const t = sfTipo(x.sf_tipo), pode = podeSF(x.unidade), apr = !x.sf_tipo ? aprendido(x) : null, palp = !x.sf_tipo ? (apr ? apr.tipo : sfPalpite(x.natureza)) : '', sel = x.sf_tipo || palp;
    const its = Array.isArray(x.itens) ? x.itens : [];
    const desc = x.cliente || x.natureza || its.length ? `<div class="sf-desc">${x.cliente ? `<div><span>Cliente</span><b>${esc(x.cliente)}</b></div>` : ''}${x.natureza ? `<div><span>Natureza no Órix</span><b>${esc(x.natureza)}</b></div>` : ''}${its.length ? `<details${its.length <= 3 ? ' open' : ''}><summary>${its.length} produto${its.length > 1 ? 's' : ''}</summary><ul>${its.map((i) => `<li>${i.q ? `<b>${String(i.q).replace('.', ',')}×</b> ` : ''}${esc(i.p)}${i.v ? ` <small>${brl(i.v)}</small>` : ''}</li>`).join('')}</ul></details>` : ''}</div>`
      : '<div class="sf-desc sf-sem"><small>Sem descrição ainda: importe de novo o relatório de formas de pagamento deste mês para aparecer o cliente, a natureza e os produtos.</small></div>';
    const quem = x.sf_tipo ? `<small style="color:var(--suave)">Marcada por ${esc(x.sf_por || '—')}${x.sf_em ? ' em ' + new Date(x.sf_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''}</small>` : '';
    const form = pode ? `<div class="sf-form"><select class="inp" data-sf-t="${x.id}"><option value="">O que é essa nota?</option>${SF_TIPOS.map(([k, n, e]) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${e} ${esc(n)}</option>`).join('')}</select><input class="inp" data-sf-o="${x.id}" maxlength="500" placeholder="Observação (opcional): cliente, nota de origem…" value="${esc(x.sf_obs || '')}"><button class="btn" data-sf-ok="${x.id}">${ic('check', 16)} Salvar</button>${x.sf_tipo ? `<button class="btn sec" data-sf-x="${x.id}" title="Voltar para 'a conferir'">Desmarcar</button>` : ''}</div>`
      : `<div>${t ? `<span class="chip ${x.sf_tipo === 'venda_errada' ? 'al' : 'ok'}">${t[2]} ${esc(t[1])}</span>` : '<span class="chip al">A conferir</span>'}${x.sf_obs ? ` <small>${esc(x.sf_obs)}</small>` : ''}</div>`;
    return `<div class="card pad sf-l${x.sf_tipo ? ' feito' : ''}"><div class="sf-cab"><div><b>Nota ${esc(String(x.nota).replace(/^0+/, ''))}</b>${x.serie ? ` <small>série ${esc(x.serie)}</small>` : ''} · ${dataBR(x.data)} · ${esc(curtoUnid(x.unidade))}<br><small style="color:var(--suave)">Vendedor: ${vend(x.codigo)}</small></div><b class="sf-v">${brl(x.valor)}</b></div>
${desc}${pode && palp ? `<small class="sf-palp">💡 ${apr ? `${apr.n === apr.total ? (apr.total === 1 ? 'A última nota' : `As últimas ${apr.total} notas`) : `${apr.n} de ${apr.total} notas`} deste cliente ${apr.n === 1 ? 'foi marcada' : 'foram marcadas'} como "${esc(sfTipo(palp)[1])}". Já deixei escolhido` : `Pré-selecionei "${esc(sfTipo(palp)[1])}" pela natureza da nota no Órix`}: confira e clique em Salvar.</small>` : ''}
${pode && t ? `<div style="margin:6px 0"><span class="chip ${x.sf_tipo === 'venda_errada' ? 'al' : 'ok'}">${t[2]} ${esc(t[1])}</span></div>` : ''}${form}${quem}</div>`; };
  shell('semfin', `${topo('Notas "Sem financeiro"', 'Vendas · notas sem nada a receber, para conferir o que é cada uma', `<button class="btn sec" id="sf-xls">${ic('print', 18)} Baixar Excel</button>`)}
<div class="aviso" style="margin-bottom:16px">${ic('info')}<div><b>O que é isso?</b> "Sem financeiro" é uma condição de pagamento do Órix para notas que <b>não geram nada a receber</b> (não criam boleto nem parcela). Normalmente é bonificação, transferência entre lojas, remessa ou mercadoria já paga em outra nota.<br><b>Hoje essas notas não entram no faturado, na meta nem na comissão</b>, e também não somam no caixa da tela Formas de pagamento.<br>Se alguma for <b>venda de verdade</b>, marque "Venda com a forma errada", corrija a condição de pagamento no Órix e importe de novo o faturamento e as formas de pagamento.</div></div>
<div class="grid" style="margin-bottom:16px">${porLoja}<div class="card pad kpi"><div class="rot"><span class="ico">${ic('check')}</span>Conferidas</div><div class="val">${ok.length} de ${daLoja.length}</div><small>${pend.length ? `faltam ${brl(soma(pend))}` : 'nada pendente'}</small></div></div>
<div class="card pad filtro-box" style="margin-bottom:16px"><div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end">
<label class="campo" style="flex:1 1 160px">Loja<select class="inp" data-sf-f="u"><option value="">Todas</option>${S.unidades.map((u) => `<option value="${u.id}" ${F.u === u.id ? 'selected' : ''}>${esc(curtoUnid(u.id))}</option>`).join('')}</select></label>
<label class="campo" style="flex:1 1 180px">Situação<select class="inp" data-sf-f="st"><option value="pend" ${F.st === 'pend' ? 'selected' : ''}>A conferir (${pend.length})</option><option value="ok" ${F.st === 'ok' ? 'selected' : ''}>Já conferidas (${ok.length})</option><option value="" ${!F.st ? 'selected' : ''}>Todas (${daLoja.length})</option></select></label></div>
${porTipo ? `<div class="fp-atalhos" style="margin-top:10px"><span>Já conferidas:</span><button class="chip-btn ${!F.t ? 'on' : ''}" data-sf-f="t" data-v="">Todos os tipos</button>${porTipo}</div>` : ''}</div>
${lista.length ? `<div class="sf-lista">${lista.map(linha).join('')}</div><p style="text-align:right;color:var(--suave)">${lista.length} nota${lista.length > 1 ? 's' : ''} · <b>${brl(soma(lista))}</b></p>` : `<div class="card vazio">${F.st === 'pend' && daLoja.length ? 'Tudo conferido por aqui! ✅' : 'Nenhuma nota "Sem financeiro" em ${mesLabel(S.mes)} com esse filtro.'}</div>`}`);
  ligaMes();
  $app.querySelectorAll('select[data-sf-f]').forEach((s) => (s.onchange = () => { F[s.dataset.sfF] = s.value; if (s.dataset.sfF === 'st' && s.value === 'pend') F.t = ''; render(); }));
  $app.querySelectorAll('button[data-sf-f]').forEach((b) => (b.onclick = () => { F.t = b.dataset.v; if (F.t) F.st = 'ok'; render(); }));
  const salvar = async (id, tipo, obs, btn) => { btn.disabled = true; try { await q(sb.rpc('classificar_sem_fin', { p_id: Number(id), p_tipo: tipo, p_obs: obs })); toast(tipo ? 'Nota marcada: ' + sfTipo(tipo)[1] + '.' : 'Nota voltou para "a conferir".'); render(); } catch (e) { erro(e); btn.disabled = false; } };
  $app.querySelectorAll('[data-sf-ok]').forEach((b) => (b.onclick = () => { const id = b.dataset.sfOk, t = $app.querySelector(`[data-sf-t="${id}"]`).value; if (!t) return toast('Escolha o que é essa nota.');
    salvar(id, t, $app.querySelector(`[data-sf-o="${id}"]`).value, b); }));
  $app.querySelectorAll('[data-sf-x]').forEach((b) => (b.onclick = () => salvar(b.dataset.sfX, null, '', b)));
  document.getElementById('sf-xls').onclick = async (ev) => { const b = ev.currentTarget; b.disabled = true; try { await carregaScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'); const X = window.XLSX, wb = X.utils.book_new();
      const lin = lista.map((x) => [dataBR(x.data), curtoUnid(x.unidade), String(x.nota).replace(/^0+/, ''), x.serie || '', x.codigo && NV[x.codigo] ? NV[x.codigo] : 'Código ' + (x.codigo || '—') + ' (sem cadastro)', Math.round(Number(x.valor) * 100) / 100, x.cliente || '', x.natureza || '', (Array.isArray(x.itens) ? x.itens : []).map((i) => (i.q ? i.q + 'x ' : '') + i.p).join('; '), x.sf_tipo ? sfTipo(x.sf_tipo)[1] : 'A conferir', x.sf_obs || '', x.sf_por || '']);
      X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['Rede do Campo · Notas "Sem financeiro"'], [`Loja: ${F.u ? curtoUnid(F.u) : 'todas'}`], [], ['Data', 'Loja', 'Nota', 'Série', 'Vendedor', 'Valor', 'Cliente', 'Natureza no Órix', 'Produtos', 'O que é', 'Observação', 'Marcada por']].concat(lin)), 'Sem financeiro');
      X.writeFile(wb, `sem-financeiro${F.u ? '-' + F.u : ''}.xlsx`); } catch (err) { toast('Não foi possível gerar o Excel: ' + (err.message || err), 5000); } b.disabled = false; };
}
/* ---------------- Mensagens: chat interno ----------------
   Conversas particulares e grupos. Quem participa vê; o administrador vê todas (aba "Todas").
   Editar: só quem escreveu (aparece "editada"). Apagar: quem escreveu ou o administrador
   (aparece "mensagem apagada"; o texto antigo fica guardado e só o administrador vê).
   Anexos no Storage (bucket "chat", pasta = conversa). Mensagens novas chegam em tempo real. */
const CH_EMOJIS = '😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 😉 😍 🥰 😘 😋 😜 🤪 🤗 🤔 🤐 😐 😏 😒 🙄 😬 😌 😴 😷 🤒 🤠 🥳 😎 🤓 😕 😟 😮 😲 😳 🥺 😢 😭 😱 😤 😡 🤬 👍 👎 👌 ✌️ 🤞 🤝 👏 🙌 🙏 💪 👋 👀 ❤️ 🧡 💛 💚 💙 💜 🖤 💔 💯 ✅ ❌ ⚠️ ❓ ❗ 🔥 ⭐ 🎉 🎁 🎂 ☕ 🍕 🌱 🌾 🌽 🐄 🐔 🐎 🐖 🐕 🐈 🚚 🛒 💰 💵 📦 📋 📎 📷 📞 📅 ⏰ 🏪'.split(' ');
const CH_RAPIDAS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const CH_MAX = 20 * 1024 * 1024;
const chHora = (iso) => { const d = new Date(iso), h = hojeISO(), dia = iso.slice(0, 10) === h ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ';
  return dia + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
const chDia = (iso) => { const d = new Date(iso), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, h = hojeISO();
  return k === h ? 'Hoje' : k === addDiaISO(h, -1) ? 'Ontem' : d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }); };
const chTexto = (t) => esc(t || '').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/\n/g, '<br>');
const chTam = (b) => (b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
const chIni = (n) => esc(String(n || '?').trim().slice(0, 1).toUpperCase());
const chMsgErro = (e) => { const m = String((e && e.message) || e); return /SEM_PERMISSAO/.test(m) ? 'Você não tem permissão para isso.' : /MSG_VAZIA/.test(m) ? 'Escreva algo ou anexe um arquivo.' : /NOME_VAZIO/.test(m) ? 'Dê um nome ao grupo.' : /exceeded|too large|maximum/i.test(m) ? 'Arquivo grande demais (máximo 20 MB).' : m; };
function chNomeConv(c) { if (c.tipo === 'grupo') return c.nome || 'Grupo';
  const outros = (c.membros || []).filter((m) => m.id !== S.me.id); return outros.length ? outros.map((m) => m.nome).join(' e ') : 'Conversa'; }

// número de mensagens não lidas no menu (e aviso quando chega mensagem nova)
async function avisoChat(forcar) {
  const me = S.me; if (!me || !me.ativo || me._sim) return;
  if (forcar || !S._chAv || S._chAv.de !== me.id || Date.now() - S._chAv.em > 60000) {
    try { S._chAv = { de: me.id, em: Date.now(), n: (await q(sb.rpc('chat_nao_lidas'))) || 0 }; } catch (e) { return; }
  }
  const n = S._chAv.n;
  $app.querySelectorAll('a[href="#/chat"]:not(.at-r), [data-grp="msg"] > span:first-of-type').forEach((a) => { const b = a.querySelector('.tf-bdg'); if (b) b.remove(); if (n) a.insertAdjacentHTML('beforeend', `<span class="tf-bdg">${n > 99 ? '99+' : n}</span>`); });
  const fab = $app.querySelector('.ch-fab'); if (fab) { fab.classList.toggle('novo', n > 0); fab.title = n ? `${n} mensage${n > 1 ? 'ns' : 'm'} nova${n > 1 ? 's' : ''}` : 'Mensagens'; }
  if (!S._chGlobal && sb.channel) { // um canal só, para o sistema todo
    S._chGlobal = sb.channel('chat-global').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_msgs' }, (ev) => {
      const m = ev.new || {}; if (!m.autor || m.autor === S.me.id) return;
      const antes = S._chAv ? S._chAv.n : 0;
      avisoChat(true).then(() => { if (S._chAv && S._chAv.n > antes && !(location.hash.startsWith('#/chat') && S._ch && S._ch.c === m.conversa)) {
        const p = (S._chP || {})[m.autor]; toast(`💬 Nova mensagem${p ? ' de ' + p.nome.split(' ')[0] : ''}`, 4000); } });
      if (location.hash.startsWith('#/chat') && S._chAtualiza) S._chAtualiza(m.conversa);
    }).subscribe();
  }
}

async function vChat() {
  const me = S.me;
  if (me._sim) { shell('chat', `${topo('Mensagens', 'Chat interno')}<div class="card vazio">As mensagens não aparecem no modo "ver como": cada pessoa só vê as próprias conversas.</div>`); return; }
  const E = S._ch || (S._ch = { c: param('c') ? Number(param('c')) : null, aba: 'minhas', busca: '', resp: null, ed: null, anexos: [] });
  const adm = me.is_admin && !me.soLeitura;
  const pessoas = S._chPs || (S._chPs = await q(sb.rpc('chat_pessoas')));
  S._chP = {}; pessoas.forEach((p) => (S._chP[p.id] = p));
  shell('chat', `<div class="chat${E.c ? ' com-conv' : ''}" id="chat">
<section class="ch-lista"><div class="ch-lcab"><h1>Mensagens</h1><div class="ch-novos"><button class="btn" id="ch-nova">${ic('plus', 16)} Conversa</button><button class="btn sec" id="ch-grupo">${ic('users', 16)} Grupo</button></div>
${adm ? `<div class="ch-abas" role="tablist"><button role="tab" class="chip-btn ${E.aba === 'minhas' ? 'on' : ''}" data-ch-aba="minhas">Minhas</button><button role="tab" class="chip-btn ${E.aba === 'todas' ? 'on' : ''}" data-ch-aba="todas">👁 Todas as conversas</button></div>` : ''}
<input class="inp" id="ch-busca" placeholder="Procurar conversa…" value="${esc(E.busca)}"></div><div class="ch-itens" id="ch-itens"><p class="ch-vazio">Carregando…</p></div></section>
<section class="ch-conv" id="ch-conv"></section></div>`);
  let lista = [], msgs = [], reac = [], conv = null, carregando = false;
  const $l = document.getElementById('ch-itens'), $c = document.getElementById('ch-conv'), $chat = document.getElementById('chat');
  // ocupa a tela até em cima da barra de baixo (celular) ou do fim da janela
  const altura = () => { if (!document.body.contains($chat)) return removeEventListener('resize', altura); const nav = document.querySelector('.mnav'), nh = nav && getComputedStyle(nav).display !== 'none' ? nav.offsetHeight : 0;
    $chat.style.height = Math.max(420, innerHeight - $chat.getBoundingClientRect().top - window.scrollY - nh - 14) + 'px'; };
  removeEventListener('resize', S._chAlt || (() => {})); S._chAlt = altura; addEventListener('resize', altura); altura();

  async function carregaLista() { lista = await q(sb.rpc('chat_lista', { p_todas: E.aba === 'todas' })); desenhaLista(); }
  function desenhaLista() {
    const b = E.busca.trim().toLowerCase();
    const it = lista.filter((c) => !b || chNomeConv(c).toLowerCase().includes(b) || (c.membros || []).some((m) => m.nome.toLowerCase().includes(b)));
    $l.innerHTML = it.length ? it.map((c) => { const nome = chNomeConv(c);
      return `<button class="ch-it${c.id === E.c ? ' on' : ''}${c.nao_lidas ? ' novo' : ''}" data-ch-c="${c.id}"><span class="ch-av${c.tipo === 'grupo' ? ' g' : ''}">${c.tipo === 'grupo' ? '👥' : chIni(nome)}</span>
<span class="ch-itx"><span class="ch-itn"><b>${esc(nome)}</b><small>${c.ultima_em ? chHora(c.ultima_em) : ''}</small></span>
<span class="ch-itu">${!c.sou_membro ? '<i>👁</i> ' : ''}${c.ultima_txt ? `${c.tipo === 'grupo' && c.ultima_autor ? esc(c.ultima_autor.split(' ')[0]) + ': ' : ''}${esc(c.ultima_txt)}` : '<i>Sem mensagens ainda</i>'}</span></span>${c.nao_lidas ? `<span class="ch-n">${c.nao_lidas}</span>` : ''}</button>`; }).join('')
      : `<p class="ch-vazio">${b ? 'Nenhuma conversa com esse nome.' : E.aba === 'todas' ? 'Ninguém conversou ainda.' : 'Você ainda não tem conversas. Clique em <b>+ Conversa</b> para falar com alguém ou em <b>Grupo</b> para criar um grupo.'}</p>`;
    $l.querySelectorAll('[data-ch-c]').forEach((x) => (x.onclick = () => abre(Number(x.dataset.chC))));
  }
  async function abre(id) { E.c = id; E.resp = null; E.ed = null; history.replaceState(null, '', '#/chat?c=' + id); $chat.classList.add('com-conv'); desenhaLista(); await carregaConv(true); }
  async function carregaConv(rolar) {
    if (!E.c) { $c.innerHTML = `<div class="ch-nada"><div style="font-size:54px">💬</div><b>Escolha uma conversa</b><small>ou comece uma nova pelo botão <b>+ Conversa</b>.</small></div>`; return; }
    if (carregando) return; carregando = true;
    try {
      conv = lista.find((c) => c.id === E.c) || null;
      if (!conv) { await carregaLista(); conv = lista.find((c) => c.id === E.c) || null; }
      if (!conv && adm && E.aba !== 'todas') { const t = await q(sb.rpc('chat_lista', { p_todas: true })); conv = t.find((c) => c.id === E.c) || null; }
      if (!conv) { E.c = null; $chat.classList.remove('com-conv'); carregando = false; return carregaConv(); }
      msgs = (await q(sb.from('chat_msgs').select('*').eq('conversa', E.c).order('id', { ascending: false }).limit(300))).sort((a, b) => a.id - b.id);
      reac = msgs.length ? await q(sb.from('chat_reacoes').select('*').in('msg', msgs.map((m) => m.id))) : [];
      const paths = msgs.flatMap((m) => (m.anexos || []).map((a) => a.path)).filter((p) => !(S._chUrl || {})[p]);
      if (paths.length) { S._chUrl = S._chUrl || {}; const { data } = await sb.storage.from('chat').createSignedUrls(paths, 3600 * 6); (data || []).forEach((d) => { if (d.signedUrl) S._chUrl[d.path] = d.signedUrl; }); }
      if (conv.sou_membro && conv.nao_lidas) { sb.rpc('chat_lido', { p_conv: E.c }).then(() => { conv.nao_lidas = 0; desenhaLista(); avisoChat(true); }); }
      desenhaConv(rolar);
    } catch (e) { erro(e); }
    carregando = false;
  }
  function bolha(m, ant) {
    const P = S._chP, eu = m.autor === me.id, mesmo = ant && ant.autor === m.autor && ant.autor && new Date(m.criado_em) - new Date(ant.criado_em) < 300000 && chDia(ant.criado_em) === chDia(m.criado_em);
    const sep = !ant || chDia(ant.criado_em) !== chDia(m.criado_em) ? `<div class="ch-dia"><span>${chDia(m.criado_em)}</span></div>` : '';
    if (!m.autor) return `${sep}<div class="ch-sis"><span>${esc(m.texto)}</span></div>`;
    const autor = P[m.autor] ? P[m.autor].nome : 'Alguém';
    const rs = {}; reac.filter((r) => r.msg === m.id).forEach((r) => { (rs[r.emoji] = rs[r.emoji] || []).push(r.pessoa); });
    const resp = m.resposta_a ? msgs.find((x) => x.id === m.resposta_a) : null;
    const anex = (m.anexos || []).map((a) => { const u = (S._chUrl || {})[a.path];
      return /^image\//.test(a.tipo) && u ? `<a class="ch-img" href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="${esc(a.nome)}" loading="lazy"></a>`
        : `<a class="ch-arq" ${u ? `href="${esc(u)}" target="_blank" rel="noopener" download="${esc(a.nome)}"` : ''}>${ic('doc', 22)}<span><b>${esc(a.nome)}</b><small>${chTam(a.tam || 0)}</small></span></a>`; }).join('');
    const corpo = m.apagado_em ? `<i class="ch-apag">🚫 Mensagem apagada</i>${adm ? ` <button class="ch-link" data-ch-orig="${m.id}">ver original</button>` : ''}`
      : `${resp ? `<button class="ch-cita" data-ch-ir="${resp.id}"><b>${esc(resp.autor && P[resp.autor] ? P[resp.autor].nome.split(' ')[0] : '')}</b>${resp.apagado_em ? '<i>Mensagem apagada</i>' : esc((resp.texto || (resp.anexos ? '📎 ' + resp.anexos[0].nome : '')).slice(0, 140))}</button>` : ''}${anex}${m.texto ? `<div class="ch-txt">${chTexto(m.texto)}</div>` : ''}`;
    return `${sep}<div class="ch-m${eu ? ' eu' : ''}${mesmo ? ' seg' : ''}${E.ed === m.id ? ' editando' : ''}" id="chm-${m.id}">
${!eu && !mesmo ? `<span class="ch-av p">${chIni(autor)}</span>` : '<span class="ch-av vaz"></span>'}<div class="ch-b">${!eu && !mesmo && conv.tipo === 'grupo' ? `<b class="ch-aut">${esc(autor)}</b>` : ''}${!eu && !mesmo && conv.tipo === 'dm' && !conv.sou_membro ? `<b class="ch-aut">${esc(autor)}</b>` : ''}
${corpo}<span class="ch-hora">${m.editado_em && !m.apagado_em ? 'editada · ' : ''}${chHora(m.criado_em).slice(-5)}</span>
${!m.apagado_em ? `<button class="ch-mais" data-ch-menu="${m.id}" aria-label="Opções da mensagem">${ic('down', 16)}</button>` : ''}</div>
${Object.keys(rs).length ? `<div class="ch-reac">${Object.entries(rs).map(([e, ps]) => `<button class="${ps.includes(me.id) ? 'on' : ''}" data-ch-re="${m.id}" data-e="${esc(e)}" title="${esc(ps.map((p) => (P[p] ? P[p].nome.split(' ')[0] : '')).join(', '))}">${e} ${ps.length}</button>`).join('')}</div>` : ''}</div>`;
  }
  function desenhaConv(rolar) {
    const nome = chNomeConv(conv), mem = conv.membros || [];
    const sub = conv.tipo === 'grupo' ? mem.map((m) => (m.id === me.id ? 'Você' : m.nome.split(' ')[0])).join(', ') : (mem.find((m) => m.id !== me.id) || {}).id && S._chP[(mem.find((m) => m.id !== me.id) || {}).id] ? curtoUnid(S._chP[mem.find((m) => m.id !== me.id).id].unidade) : '';
    const area = document.getElementById('ch-msgs'); const noFim = !area || area.scrollHeight - area.scrollTop - area.clientHeight < 80; const topo0 = area ? area.scrollTop : 0;
    const comp = document.getElementById('ch-txt'); const rascunho = comp ? comp.value : '';
    if (!document.getElementById('ch-cab') || $c.dataset.c !== String(conv.id)) {
      $c.dataset.c = conv.id;
      $c.innerHTML = `<header class="ch-cab" id="ch-cab"><button class="icon-btn ch-volta" id="ch-volta" aria-label="Voltar">${ic('back', 22)}</button><span class="ch-av${conv.tipo === 'grupo' ? ' g' : ''}">${conv.tipo === 'grupo' ? '👥' : chIni(nome)}</span>
<div class="ch-ct"><b id="ch-nome"></b><small id="ch-sub"></small></div>${conv.tipo === 'grupo' ? `<button class="btn sec" id="ch-ger">${ic('users', 16)} Grupo</button>` : ''}</header>
<div class="ch-msgs" id="ch-msgs"></div>
${conv.sou_membro ? `<div class="ch-comp" id="ch-comp"><div id="ch-extra"></div><div class="ch-linha"><button class="icon-btn" id="ch-emo" aria-label="Emojis" title="Emojis">😊</button><label class="icon-btn" title="Anexar arquivo ou foto" aria-label="Anexar">${ic('clip', 20)}<input type="file" id="ch-arq" multiple hidden></label>
<textarea class="inp" id="ch-txt" rows="1" maxlength="5000" placeholder="Mensagem…"></textarea><button class="btn ch-env" id="ch-env" aria-label="Enviar">➤</button></div><div class="ch-emos" id="ch-emos" hidden>${CH_EMOJIS.map((e) => `<button data-ch-emo="${e}">${e}</button>`).join('')}</div></div>`
        : `<div class="ch-so">👁 Você está vendo esta conversa como administrador. Só quem participa pode escrever.</div>`}`;
      ligaComposer();
      document.getElementById('ch-volta').onclick = () => { E.c = null; history.replaceState(null, '', '#/chat'); $chat.classList.remove('com-conv'); desenhaLista(); carregaConv(); };
      const ger = document.getElementById('ch-ger'); if (ger) ger.onclick = () => grupoModal(conv);
      rolar = true;
    }
    document.getElementById('ch-nome').textContent = nome; document.getElementById('ch-sub').textContent = sub;
    const a2 = document.getElementById('ch-msgs');
    a2.innerHTML = msgs.length ? (msgs.length >= 300 ? '<p class="ch-vazio">Mostrando as últimas 300 mensagens.</p>' : '') + msgs.map((m, i) => bolha(m, msgs[i - 1])).join('') : `<div class="ch-nada"><div style="font-size:44px">👋</div><small>Nenhuma mensagem ainda. Diga oi!</small></div>`;
    if (rolar || noFim) { a2.scrollTop = a2.scrollHeight; a2.querySelectorAll('img').forEach((im) => (im.onload = () => (a2.scrollTop = a2.scrollHeight))); } else a2.scrollTop = topo0;
    const t2 = document.getElementById('ch-txt'); if (t2 && rascunho && !t2.value) t2.value = rascunho;
    desenhaExtra(); ligaMsgs();
  }
  function desenhaExtra() {
    const x = document.getElementById('ch-extra'); if (!x) return; const P = S._chP;
    const r = E.resp ? msgs.find((m) => m.id === E.resp) : null, ed = E.ed ? msgs.find((m) => m.id === E.ed) : null;
    x.innerHTML = (ed ? `<div class="ch-ex">${ic('edit', 16)}<span><b>Editando mensagem</b><small>${esc((ed.texto || '').slice(0, 120))}</small></span><button class="icon-btn" data-ch-xex>✕</button></div>` : '')
      + (r && !ed ? `<div class="ch-ex">↩️<span><b>Respondendo ${esc(r.autor && P[r.autor] ? P[r.autor].nome.split(' ')[0] : '')}</b><small>${esc((r.texto || (r.anexos ? '📎 ' + r.anexos[0].nome : '')).slice(0, 120))}</small></span><button class="icon-btn" data-ch-xex>✕</button></div>` : '')
      + (E.anexos.length ? `<div class="ch-anx">${E.anexos.map((f, i) => `<span>${/^image\//.test(f.type) ? '🖼️' : '📄'} ${esc(f.name)} <small>${chTam(f.size)}</small><button data-ch-xan="${i}" aria-label="Tirar">✕</button></span>`).join('')}</div>` : '');
    x.querySelectorAll('[data-ch-xex]').forEach((b) => (b.onclick = () => { if (E.ed) { E.ed = null; document.getElementById('ch-txt').value = ''; desenhaConv(); } E.resp = null; desenhaExtra(); }));
    x.querySelectorAll('[data-ch-xan]').forEach((b) => (b.onclick = () => { E.anexos.splice(Number(b.dataset.chXan), 1); desenhaExtra(); }));
  }
  function ligaComposer() {
    const t = document.getElementById('ch-txt'); if (!t) return;
    const ajusta = () => { t.style.height = 'auto'; t.style.height = Math.min(160, t.scrollHeight) + 'px'; }; t.oninput = ajusta;
    t.onkeydown = (ev) => { if (ev.key === 'Enter' && !ev.shiftKey && !('ontouchstart' in window)) { ev.preventDefault(); envia(); } if (ev.key === 'Escape' && (E.ed || E.resp)) { E.ed = null; E.resp = null; t.value = ''; desenhaConv(); } };
    document.getElementById('ch-env').onclick = envia;
    const emos = document.getElementById('ch-emos'); document.getElementById('ch-emo').onclick = () => (emos.hidden = !emos.hidden);
    document.getElementById('ch-msgs').addEventListener('click', () => (emos.hidden = true));
    emos.querySelectorAll('[data-ch-emo]').forEach((b) => (b.onclick = () => { const s = t.selectionStart ?? t.value.length; t.value = t.value.slice(0, s) + b.dataset.chEmo + t.value.slice(t.selectionEnd ?? s); t.focus(); t.selectionStart = t.selectionEnd = s + b.dataset.chEmo.length; ajusta(); }));
    document.getElementById('ch-arq').onchange = (ev) => { const fs = [...ev.target.files]; const grandes = fs.filter((f) => f.size > CH_MAX);
      if (grandes.length) toast(`${grandes.map((f) => f.name).join(', ')}: maior que 20 MB, não dá para enviar.`, 5000);
      E.anexos = E.anexos.concat(fs.filter((f) => f.size <= CH_MAX)).slice(0, 10); ev.target.value = ''; desenhaExtra(); t.focus(); };
    // colar imagem (print) direto na caixa de texto
    t.onpaste = (ev) => { const fs = [...((ev.clipboardData && ev.clipboardData.files) || [])].filter((f) => f.size <= CH_MAX); if (fs.length) { ev.preventDefault(); E.anexos = E.anexos.concat(fs).slice(0, 10); desenhaExtra(); } };
  }
  async function envia() {
    const t = document.getElementById('ch-txt'), b = document.getElementById('ch-env'); const texto = t.value.replace(/\s+$/, '');
    if (b.disabled) return;
    if (E.ed) { b.disabled = true; try { await q(sb.rpc('chat_editar', { p_msg: E.ed, p_texto: texto })); E.ed = null; t.value = ''; t.style.height = ''; await carregaConv(); } catch (e) { toast(chMsgErro(e), 5000); } b.disabled = false; return; }
    if (!texto.trim() && !E.anexos.length) return;
    b.disabled = true; const eraTexto = t.value; t.value = ''; t.style.height = '';
    try {
      const anexos = [];
      for (const f of E.anexos) { const nome = f.name || 'imagem.png'; const path = `${E.c}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${nome.normalize('NFD').replace(/[^\w.\-]+/g, '_').slice(-80)}`;
        toast(`Enviando ${nome}…`, 2000); const { error } = await sb.storage.from('chat').upload(path, f, { contentType: f.type || 'application/octet-stream', upsert: false }); if (error) throw error;
        anexos.push({ path, nome, tipo: f.type || '', tam: f.size }); }
      await q(sb.rpc('chat_enviar', { p_conv: E.c, p_texto: texto, p_anexos: anexos, p_resposta: E.resp }));
      E.anexos = []; E.resp = null; document.getElementById('ch-emos').hidden = true; await carregaConv(true); carregaLista();
    } catch (e) { t.value = eraTexto; toast(chMsgErro(e), 6000); }
    b.disabled = false; t.focus();
  }
  function menuMsg(id, alvo) {
    const m = msgs.find((x) => x.id === id); if (!m) return; document.querySelectorAll('.ch-pop').forEach((x) => x.remove());
    const eu = m.autor === me.id, membro = conv.sou_membro;
    const pop = document.createElement('div'); pop.className = 'ch-pop';
    pop.innerHTML = `${membro ? `<div class="ch-pr">${CH_RAPIDAS.map((e) => `<button data-e="${e}">${e}</button>`).join('')}</div><button data-a="resp">↩️ Responder</button>` : ''}
${m.texto ? '<button data-a="copiar">📋 Copiar texto</button>' : ''}${eu && m.texto !== null ? '<button data-a="editar">✏️ Editar</button>' : ''}${eu || adm ? '<button data-a="apagar" class="perigo">🗑️ Apagar</button>' : ''}`;
    document.body.appendChild(pop); const r = alvo.getBoundingClientRect();
    pop.style.top = Math.min(innerHeight - pop.offsetHeight - 8, r.bottom + 4) + 'px'; pop.style.left = Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, m.autor === me.id ? r.right - pop.offsetWidth : r.left)) + 'px';
    const fecha = () => { pop.remove(); document.removeEventListener('click', fora, true); }; const fora = (ev) => { if (!pop.contains(ev.target)) fecha(); };
    setTimeout(() => document.addEventListener('click', fora, true));
    pop.querySelectorAll('[data-e]').forEach((b) => (b.onclick = async () => { fecha(); try { await q(sb.rpc('chat_reagir', { p_msg: id, p_emoji: b.dataset.e })); await carregaConv(); } catch (e) { toast(chMsgErro(e)); } }));
    pop.querySelectorAll('[data-a]').forEach((b) => (b.onclick = async () => { fecha(); const t = document.getElementById('ch-txt');
      if (b.dataset.a === 'resp') { E.resp = id; E.ed = null; desenhaExtra(); t && t.focus(); }
      if (b.dataset.a === 'copiar') { try { await navigator.clipboard.writeText(m.texto); toast('Texto copiado.'); } catch (e) { toast('Não foi possível copiar.'); } }
      if (b.dataset.a === 'editar') { E.ed = id; E.resp = null; t.value = m.texto || ''; t.oninput && t.oninput(); desenhaConv(); t.focus(); }
      if (b.dataset.a === 'apagar') { if (!confirm(eu ? 'Apagar esta mensagem? Para todos vai aparecer "Mensagem apagada".' : 'Apagar a mensagem de outra pessoa? Para todos vai aparecer "Mensagem apagada".')) return;
        try { await q(sb.rpc('chat_apagar', { p_msg: id })); toast('Mensagem apagada.'); await carregaConv(); carregaLista(); } catch (e) { toast(chMsgErro(e)); } } }));
  }
  function ligaMsgs() {
    $c.querySelectorAll('[data-ch-menu]').forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); menuMsg(Number(b.dataset.chMenu), b); }));
    $c.querySelectorAll('[data-ch-re]').forEach((b) => (b.onclick = async () => { if (!conv.sou_membro) return; try { await q(sb.rpc('chat_reagir', { p_msg: Number(b.dataset.chRe), p_emoji: b.dataset.e })); await carregaConv(); } catch (e) { toast(chMsgErro(e)); } }));
    $c.querySelectorAll('[data-ch-ir]').forEach((b) => (b.onclick = () => { const el = document.getElementById('chm-' + b.dataset.chIr); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('pisca'); setTimeout(() => el.classList.remove('pisca'), 1600); } }));
    $c.querySelectorAll('[data-ch-orig]').forEach((b) => (b.onclick = async () => { try { const h = await q(sb.from('chat_msg_hist').select('*').eq('msg', Number(b.dataset.chOrig)).order('em'));
        const P = S._chP; alert(h.length ? h.map((x) => `${x.acao === 'apagada' ? 'Apagada' : 'Antes de editar'} em ${new Date(x.em).toLocaleString('pt-BR')}${x.por && P[x.por] ? ' por ' + P[x.por].nome : ''}:\n${x.texto || ''}${x.anexos ? '\n📎 ' + x.anexos.map((a) => a.nome).join(', ') : ''}`).join('\n\n') : 'Sem histórico.'); } catch (e) { erro(e); } }));
    // tocar e segurar no celular abre o menu da mensagem
    $c.querySelectorAll('.ch-b').forEach((bb) => { let tm; bb.ontouchstart = () => { tm = setTimeout(() => { const btn = bb.querySelector('[data-ch-menu]'); if (btn) menuMsg(Number(btn.dataset.chMenu), bb); }, 500); }; bb.ontouchend = bb.ontouchmove = () => clearTimeout(tm); });
  }
  function escolhePessoas(titulo, { grupo, jaTem = [], nomeIni = '', ok }) {
    const w = document.createElement('div'); w.className = 'modal-fundo';
    const ps = pessoas.filter((p) => p.id !== me.id && !jaTem.includes(p.id));
    w.innerHTML = `<div class="modal ch-modal"><h2 style="font-size:24px;margin-bottom:10px">${esc(titulo)}</h2>${grupo && !jaTem.length ? `<label class="campo">Nome do grupo<input class="inp" id="chm-nome" maxlength="80" value="${esc(nomeIni)}" placeholder="Ex.: Equipe Pouso Alto"></label>` : ''}
<input class="inp" id="chm-busca" placeholder="Procurar pessoa…" style="margin:8px 0">
<div class="ch-pess">${ps.map((p) => `<label class="ch-pp" data-n="${esc(p.nome.toLowerCase())}">${grupo ? `<input type="checkbox" class="check" value="${p.id}">` : ''}<span class="ch-av">${chIni(p.nome)}</span><span><b>${esc(p.nome)}</b><small>${esc(curtoUnid(p.unidade) || '')}</small></span>${grupo ? '' : `<button class="btn sec" data-p="${p.id}">Conversar</button>`}</label>`).join('') || '<p class="ch-vazio">Ninguém para adicionar.</p>'}</div>
<div class="acoes" style="justify-content:flex-end;margin-top:12px"><button class="btn sec" data-x>Cancelar</button>${grupo ? `<button class="btn" id="chm-ok">${ic('check', 16)} ${jaTem.length ? 'Adicionar' : 'Criar grupo'}</button>` : ''}</div></div>`;
    document.body.appendChild(w); const fecha = () => w.remove();
    w.onclick = (ev) => { if (ev.target === w || ev.target.closest('[data-x]')) fecha(); };
    w.querySelector('#chm-busca').oninput = (ev) => { const v = ev.target.value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); w.querySelectorAll('.ch-pp').forEach((l) => (l.hidden = v && !l.dataset.n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(v))); };
    w.querySelectorAll('[data-p]').forEach((b) => (b.onclick = (ev) => { ev.preventDefault(); fecha(); ok([b.dataset.p]); }));
    const bok = w.querySelector('#chm-ok'); if (bok) bok.onclick = () => { const sel = [...w.querySelectorAll('input[type=checkbox]:checked')].map((x) => x.value); const nm = w.querySelector('#chm-nome');
      if (nm && !nm.value.trim()) return toast('Dê um nome ao grupo.'); if (!sel.length) return toast('Escolha pelo menos uma pessoa.'); fecha(); ok(sel, nm ? nm.value.trim() : ''); };
    setTimeout(() => (w.querySelector('#chm-nome') || w.querySelector('#chm-busca')).focus(), 50);
  }
  function grupoModal(c) {
    const pode = adm || c.sou_dono, mem = c.membros || [];
    const w = document.createElement('div'); w.className = 'modal-fundo';
    w.innerHTML = `<div class="modal ch-modal"><h2 style="font-size:24px;margin-bottom:10px">👥 ${esc(c.nome || 'Grupo')}</h2>
${pode ? `<label class="campo">Nome do grupo<div style="display:flex;gap:8px"><input class="inp" id="chg-nome" maxlength="80" value="${esc(c.nome || '')}"><button class="btn sec" id="chg-ren">Salvar</button></div></label>` : ''}
<h3 style="margin:14px 0 6px;font-size:18px">${mem.length} participante${mem.length > 1 ? 's' : ''}</h3><div class="ch-pess">${mem.map((m) => `<div class="ch-pp"><span class="ch-av">${chIni(m.nome)}</span><span><b>${esc(m.nome)}${m.id === me.id ? ' (você)' : ''}</b><small>${m.dono ? 'criou o grupo' : ''}</small></span>${pode && m.id !== me.id ? `<button class="btn sec" data-tira="${m.id}">Remover</button>` : ''}</div>`).join('')}</div>
<div class="acoes" style="justify-content:space-between;margin-top:12px;flex-wrap:wrap;gap:8px">${c.sou_membro ? '<button class="btn sec perigo" id="chg-sair">Sair do grupo</button>' : '<span></span>'}<span style="display:flex;gap:8px">${pode ? `<button class="btn sec" id="chg-add">${ic('plus', 16)} Adicionar pessoas</button>` : ''}<button class="btn" data-x>Fechar</button></span></div></div>`;
    document.body.appendChild(w); const fecha = () => w.remove();
    w.onclick = (ev) => { if (ev.target === w || ev.target.closest('[data-x]')) fecha(); };
    const muda = async (nome, add, tirar, msg) => { try { await q(sb.rpc('chat_grupo', { p_conv: c.id, p_nome: nome, p_add: add, p_tirar: tirar })); toast(msg); fecha(); await carregaLista(); await carregaConv(); } catch (e) { toast(chMsgErro(e)); } };
    const ren = w.querySelector('#chg-ren'); if (ren) ren.onclick = () => muda(w.querySelector('#chg-nome').value, null, null, 'Nome do grupo mudado.');
    w.querySelectorAll('[data-tira]').forEach((b) => (b.onclick = () => { const p = mem.find((m) => m.id === b.dataset.tira); if (confirm(`Remover ${p ? p.nome : 'esta pessoa'} do grupo?`)) muda(null, null, [b.dataset.tira], 'Pessoa removida do grupo.'); }));
    const add = w.querySelector('#chg-add'); if (add) add.onclick = () => { fecha(); escolhePessoas('Adicionar ao grupo', { grupo: true, jaTem: mem.map((m) => m.id), ok: (sel) => muda(null, sel, null, 'Pessoas adicionadas.') }); };
    const sair = w.querySelector('#chg-sair'); if (sair) sair.onclick = async () => { if (!confirm('Sair deste grupo? Você deixa de ver as mensagens.')) return;
      try { await q(sb.rpc('chat_grupo', { p_conv: c.id, p_nome: null, p_add: null, p_tirar: [me.id] })); fecha(); E.c = null; history.replaceState(null, '', '#/chat'); $chat.classList.remove('com-conv'); await carregaLista(); carregaConv(); toast('Você saiu do grupo.'); } catch (e) { toast(chMsgErro(e)); } };
  }
  document.getElementById('ch-nova').onclick = () => escolhePessoas('Nova conversa', { ok: async ([p]) => { try { const id = await q(sb.rpc('chat_abrir_dm', { p_pessoa: p })); E.aba = 'minhas'; await carregaLista(); abre(id); } catch (e) { toast(chMsgErro(e)); } } });
  document.getElementById('ch-grupo').onclick = () => escolhePessoas('Novo grupo', { grupo: true, ok: async (sel, nome) => { try { const id = await q(sb.rpc('chat_criar_grupo', { p_nome: nome, p_pessoas: sel })); E.aba = 'minhas'; await carregaLista(); abre(id); } catch (e) { toast(chMsgErro(e)); } } });
  document.getElementById('ch-busca').oninput = (ev) => { E.busca = ev.target.value; desenhaLista(); };
  $app.querySelectorAll('[data-ch-aba]').forEach((b) => (b.onclick = () => { E.aba = b.dataset.chAba; $app.querySelectorAll('[data-ch-aba]').forEach((x) => x.classList.toggle('on', x === b)); carregaLista(); }));
  // tempo real: o canal global chama aqui quando chega mensagem; reações e edições por um canal desta tela
  let espera; S._chAtualiza = (conversa) => { clearTimeout(espera); espera = setTimeout(() => { if (!document.getElementById('chat')) return; carregaLista(); if (conversa === E.c || conversa == null) carregaConv(); }, 250); };
  if (S._chCanal) { try { sb.removeChannel(S._chCanal); } catch (e) {} }
  if (sb.channel) S._chCanal = sb.channel('chat-tela').on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_msgs' }, (ev) => S._chAtualiza(ev.new && ev.new.conversa))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_reacoes' }, (ev) => { const id = (ev.new && ev.new.msg) || (ev.old && ev.old.msg); if (!id || msgs.some((m) => m.id === id)) S._chAtualiza(E.c); }).subscribe();
  // sem tempo real (ou se cair): confere a cada 20 segundos enquanto a tela estiver aberta
  clearInterval(S._chTimer); S._chTimer = setInterval(() => { if (!document.getElementById('chat')) return clearInterval(S._chTimer); if (!document.hidden) S._chAtualiza(E.c); }, 20000);
  await carregaLista(); await carregaConv(true);
}
const ROTAS_ESCRITA = new Set(['importar']);
/* ---------------- Histórico: tudo o que foi feito no sistema, por quem e quando ---------------- */
const AREAS_HIST = ['Pagamentos', 'Contas a receber', 'Contas a pagar', 'Estoque', 'Preços', 'Lançamentos', 'Metas', 'Fechamento', 'Tabela de comissão', 'Importação', 'Pessoas', 'Avisos', 'E-mails', 'Acesso', 'Outros'];
const COR_AREA = { Pagamentos: 'ok', 'Lançamentos': 'sol', Metas: 'sol', Fechamento: 'al', 'Tabela de comissão': 'cinza', 'Importação': 'cinza', Pessoas: 'ok', Avisos: 'cinza', 'E-mails': 'cinza', Acesso: 'cinza', Outros: 'cinza' };
const POR_PAG_HIST = 100;
function filtroHist(qb, F) {
  const hoje = new Date(); const ini = (d) => { const x = new Date(hoje); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - d); return x.toISOString(); };
  if (F.per === 'hoje') qb = qb.gte('em', ini(0)); else if (F.per === '7') qb = qb.gte('em', ini(6)); else if (F.per === '30') qb = qb.gte('em', ini(29));
  else if (F.per === 'mes') { qb = qb.gte('em', new Date(S.mes + 'T00:00:00').toISOString()).lt('em', new Date(addMes(S.mes, 1) + 'T00:00:00').toISOString()); }
  if (F.area) qb = qb.eq('area', F.area);
  if (F.quem === 'sistema') qb = qb.is('autor', null); else if (F.quem) qb = qb.eq('autor', F.quem);
  if (F.busca) qb = qb.ilike('descricao', '%' + F.busca.replace(/[%_,()]/g, ' ') + '%');
  if (F.semAcesso && F.area !== 'Acesso') qb = qb.neq('area', 'Acesso');
  return qb;
}
async function vHistorico() {
  const F = S._hf || (S._hf = { per: '7', area: '', quem: '', busca: '', pag: 0, semAcesso: true });
  const pessoas = await D.pessoas();
  const NOME = {}; pessoas.forEach((p) => { if (p.auth_id) NOME[p.auth_id] = p.nome; });
  if (F.modo === 'acessos') return vAcessos(F, pessoas, NOME);
  const { data, count, error } = await filtroHist(sb.from('alteracoes').select('*', { count: 'exact' }), F).order('em', { ascending: false }).range(F.pag * POR_PAG_HIST, F.pag * POR_PAG_HIST + POR_PAG_HIST - 1);
  if (error) throw error;
  const quem = (a) => (a.autor ? NOME[a.autor] || 'Usuário removido' : 'Sistema (automático)');
  const diaDe = (em) => new Date(em).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase());
  let ultDia = '', linhas = '';
  (data || []).forEach((a) => { const dia = diaDe(a.em);
    if (dia !== ultDia) { linhas += `<div class="hs-dia">${esc(dia)}</div>`; ultDia = dia; }
    linhas += `<div class="hs-lin"><div class="hs-hora">${new Date(a.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div><div class="hs-txt"><div class="hs-top"><b>${esc(quem(a))}</b><span class="chip ${COR_AREA[a.area] || 'cinza'}">${esc(a.area || 'Outros')}</span></div><div>${esc(a.descricao)}</div></div></div>`; });
  const total = count || 0, pags = Math.max(1, Math.ceil(total / POR_PAG_HIST));
  const PER = [['hoje', 'Hoje'], ['7', '7 dias'], ['30', '30 dias'], ['mes', mesLabel(S.mes)], ['tudo', 'Tudo']];
  const ativos = pessoas.filter((p) => p.auth_id).sort((a, b) => a.nome.localeCompare(b.nome));
  shell('historico', `${topo('Histórico do sistema', 'Tudo o que é feito no sistema: quem fez, o quê e quando. Fica registrado automaticamente e ninguém consegue apagar.', `<button class="btn sec" id="hs-xls">${ic('print', 18)} Baixar Excel</button>`, false)}
<div class="card pad" style="margin-bottom:16px;display:flex;flex-direction:column;gap:12px">
${hsModos(F)}
<div style="display:flex;flex-wrap:wrap;gap:8px">${PER.map(([k, l]) => `<button class="chip-btn ${F.per === k ? 'on' : ''}" data-per="${k}">${esc(l)}</button>`).join('')}</div>
<div class="hs-filtros">
<label class="campo">Quem fez<select class="inp" id="hs-quem"><option value="">Todos</option>${ativos.map((p) => `<option value="${p.auth_id}" ${F.quem === p.auth_id ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}<option value="sistema" ${F.quem === 'sistema' ? 'selected' : ''}>Sistema (automático)</option></select></label>
<label class="campo">Área<select class="inp" id="hs-area"><option value="">Todas</option>${AREAS_HIST.map((a) => `<option ${F.area === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></label>
<label class="campo">Procurar<input class="inp" id="hs-busca" placeholder="Nome, valor, palavra…" value="${esc(F.busca)}"></label>
</div>
<label style="display:flex;gap:8px;align-items:center;font-size:14px;color:var(--suave)"><input type="checkbox" id="hs-acesso" ${F.semAcesso ? 'checked' : ''}> Esconder as entradas no sistema (logins)</label>
</div>
<div class="card pad">
<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:4px"><small style="color:var(--suave)">${total.toLocaleString('pt-BR')} registro${total === 1 ? '' : 's'}${pags > 1 ? ` · página ${F.pag + 1} de ${pags}` : ''}</small></div>
${linhas || '<div class="vazio" style="padding:30px 0;text-align:center;color:var(--suave)">Nada registrado com estes filtros.</div>'}
${pags > 1 ? `<div style="display:flex;gap:8px;justify-content:center;margin-top:14px"><button class="btn sec" id="hs-ant" ${F.pag ? '' : 'disabled'}>‹ Mais novos</button><button class="btn sec" id="hs-prox" ${F.pag + 1 < pags ? '' : 'disabled'}>Mais antigos ›</button></div>` : ''}
</div>`);
  const ir = (m) => { Object.assign(F, m); render(); };
  $app.querySelectorAll('[data-hs-modo]').forEach((b) => (b.onclick = () => ir({ modo: b.dataset.hsModo, pag: 0 })));
  $app.querySelectorAll('[data-per]').forEach((b) => (b.onclick = () => ir({ per: b.dataset.per, pag: 0 })));
  document.getElementById('hs-quem').onchange = (e) => ir({ quem: e.target.value, pag: 0 });
  document.getElementById('hs-area').onchange = (e) => ir({ area: e.target.value, pag: 0 });
  document.getElementById('hs-acesso').onchange = (e) => ir({ semAcesso: e.target.checked, pag: 0 });
  const bu = document.getElementById('hs-busca'); let tm; bu.oninput = () => { clearTimeout(tm); tm = setTimeout(() => ir({ busca: bu.value.trim(), pag: 0 }), 450); };
  if (F.busca) { bu.focus(); bu.setSelectionRange(bu.value.length, bu.value.length); }
  const an = document.getElementById('hs-ant'), pr = document.getElementById('hs-prox');
  if (an) an.onclick = () => { window.scrollTo(0, 0); ir({ pag: F.pag - 1 }); }; if (pr) pr.onclick = () => { window.scrollTo(0, 0); ir({ pag: F.pag + 1 }); };
  const xb = document.getElementById('hs-xls');
  xb.onclick = async () => { xb.disabled = true; try {
    const { data: tudo, error: e2 } = await filtroHist(sb.from('alteracoes').select('*'), F).order('em', { ascending: false }).limit(10000); if (e2) throw e2;
    await carregaScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'); const X = window.XLSX, wb = X.utils.book_new();
    const ws = X.utils.aoa_to_sheet([['Data', 'Hora', 'Quem fez', 'Área', 'O que foi feito'], ...tudo.map((a) => { const d = new Date(a.em); return [d.toLocaleDateString('pt-BR'), d.toLocaleTimeString('pt-BR'), quem(a), a.area || 'Outros', a.descricao]; })]);
    ws['!cols'] = [{ wch: 11 }, { wch: 9 }, { wch: 22 }, { wch: 18 }, { wch: 110 }]; X.utils.book_append_sheet(wb, ws, 'Histórico');
    X.writeFile(wb, `historico-${new Date().toISOString().slice(0, 10)}.xlsx`);
  } catch (e) { erro(e); } xb.disabled = false; };
}
const hsModos = (F) => `<div class="hs-modos">${[['acoes', 'O que foi feito'], ['acessos', 'Acessos: quem entrou e quando']].map(([k, l]) => `<button class="chip-btn ${(F.modo || 'acoes') === k ? 'on' : ''}" data-hs-modo="${k}">${esc(l)}</button>`).join('')}</div>`;
/* Acessos: cada abertura do sistema fica registrada (no máximo 1 por pessoa a cada 30 min, para não encher). */
async function vAcessos(F, pessoas, NOME) {
  const { data, error } = await filtroHist(sb.from('alteracoes').select('autor,em'), { ...F, area: 'Acesso', busca: '', semAcesso: false }).order('em', { ascending: false }).limit(10000);
  if (error) throw error;
  const contas = pessoas.filter((p) => p.auth_id && p.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome));
  const hora = (em) => new Date(em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const chaveDia = (em) => { const d = new Date(em); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const diaDe = (k) => new Date(k + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase());
  const DIAS = new Map(); // dia -> autor -> [em...]
  (data || []).forEach((a) => { const k = chaveDia(a.em); if (!DIAS.has(k)) DIAS.set(k, new Map()); const m = DIAS.get(k); if (!m.has(a.autor)) m.set(a.autor, []); m.get(a.autor).push(a.em); });
  if (F.per === 'hoje' && !DIAS.has(hojeISO())) DIAS.set(hojeISO(), new Map());
  const ULT = {}; (data || []).forEach((a) => { if (!ULT[a.autor]) ULT[a.autor] = a.em; });
  const nomeDe = (id) => NOME[id] || 'Usuário removido';
  let corpo = '';
  DIAS.forEach((m, k) => {
    const lista = [...m.entries()].map(([id, ems]) => ({ id, ems: ems.slice().sort() })).sort((a, b) => a.ems[0].localeCompare(b.ems[0]));
    const faltam = F.quem ? [] : contas.filter((p) => !m.has(p.auth_id));
    corpo += `<div class="hs-dia">${esc(diaDe(k))} <small style="font-family:inherit;font-weight:500;color:var(--suave);font-size:14px">· ${lista.length} pessoa${lista.length === 1 ? '' : 's'} entr${lista.length === 1 ? 'ou' : 'aram'}</small></div>`;
    corpo += lista.map((x) => `<div class="hs-lin ac-lin"><div class="hs-hora">${hora(x.ems[0])}</div><div class="hs-txt"><div class="hs-top"><b>${esc(nomeDe(x.id))}</b><span class="chip cinza">${x.ems.length} vez${x.ems.length === 1 ? '' : 'es'}</span></div><div style="color:var(--suave)">${x.ems.length === 1 ? 'Entrou às ' + hora(x.ems[0]) : 'Horários: ' + x.ems.map(hora).join(' · ')}</div></div></div>`).join('') || '<div style="padding:10px 0;color:var(--suave);font-size:14px">Ninguém entrou neste dia.</div>';
    if (faltam.length) corpo += `<details class="ac-falta"><summary>Não entraram neste dia (${faltam.length})</summary><div>${faltam.map((p) => esc(p.nome)).join(' · ')}</div></details>`;
  });
  const PER = [['hoje', 'Hoje'], ['7', '7 dias'], ['30', '30 dias'], ['mes', mesLabel(S.mes)], ['tudo', 'Tudo']];
  // ranking: quem mais usa (dias em que entrou e entradas no período)
  const RK = {}; (data || []).forEach((a) => { const r = RK[a.autor] || (RK[a.autor] = { id: a.autor, n: 0, dias: new Set(), ult: a.em }); r.n++; r.dias.add(chaveDia(a.em)); if (a.em > r.ult) r.ult = a.em; });
  (F.quem ? [] : contas).forEach((p) => { if (!RK[p.auth_id]) RK[p.auth_id] = { id: p.auth_id, n: 0, dias: new Set(), ult: null }; });
  const rank = Object.values(RK).filter((r) => !F.quem || r.id === F.quem).sort((a, b) => b.dias.size - a.dias.size || b.n - a.n || nomeDe(a.id).localeCompare(nomeDe(b.id)));
  const maxN = Math.max(1, ...rank.map((r) => r.n));
  const totDias = F.per === '7' ? 7 : F.per === '30' ? 30 : F.per === 'mes' ? (hojeISO().slice(0, 7) === S.mes.slice(0, 7) ? Number(hojeISO().slice(8, 10)) : new Date(Number(S.mes.slice(0, 4)), Number(S.mes.slice(5, 7)), 0).getDate()) : 0;
  const quando = (em) => { if (!em) return 'nunca no período'; const k = chaveDia(em); return (k === hojeISO() ? 'hoje' : k === addDiaISO(hojeISO(), -1) ? 'ontem' : new Date(em).toLocaleDateString('pt-BR')) + ' às ' + hora(em); };
  let pos = 0, antes = null;
  const rankHtml = rank.map((r, i) => { const chave = r.dias.size + '|' + r.n; if (chave !== antes) { pos = i + 1; antes = chave; }
    return `<div class="ac-rk ${r.n ? '' : 'zero'}"><div class="ac-pos ${r.n && pos <= 3 ? 'p' + pos : ''}">${r.n ? pos + 'º' : '—'}</div>
<div class="ac-quem"><b>${esc(nomeDe(r.id))}</b><small>Último acesso: ${quando(r.ult)}</small><div class="ac-barra"><i style="width:${Math.round((r.n / maxN) * 100)}%"></i></div></div>
<div class="ac-num"><b>${r.dias.size}</b><small>dia${r.dias.size === 1 ? '' : 's'}${totDias ? ` de ${totDias}` : ''}</small></div><div class="ac-num"><b>${r.n}</b><small>entrada${r.n === 1 ? '' : 's'}</small></div></div>`; }).join('');
  const vis = F.acVis || 'ranking';
  const semAcessoNoPeriodo = F.quem ? [] : contas.filter((p) => !ULT[p.auth_id]);
  shell('historico', `${topo('Histórico do sistema', 'Quem entrou no sistema, em que dia e a que horas. Vale para todo mundo: vendedores, administração e quem só visualiza.', `<button class="btn sec" id="hs-xls">${ic('print', 18)} Baixar Excel</button>`, false)}
<div class="card pad" style="margin-bottom:16px;display:flex;flex-direction:column;gap:12px">
${hsModos(F)}
<div style="display:flex;flex-wrap:wrap;gap:8px">${PER.map(([k, l]) => `<button class="chip-btn ${F.per === k ? 'on' : ''}" data-per="${k}">${esc(l)}</button>`).join('')}</div>
<div class="hs-filtros"><label class="campo">Pessoa<select class="inp" id="hs-quem"><option value="">Todas</option>${contas.map((p) => `<option value="${p.auth_id}" ${F.quem === p.auth_id ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></label></div>
<div style="display:flex;flex-wrap:wrap;gap:8px">${[['ranking', 'Ranking: quem mais usa'], ['dias', 'Dia por dia']].map(([k, l]) => `<button class="chip-btn ${vis === k ? 'on' : ''}" data-ac-vis="${k}">${esc(l)}</button>`).join('')}</div>
<small style="color:var(--suave)">Cada vez que a pessoa abre o sistema conta como uma entrada. Se ela abrir várias vezes em menos de 30 minutos, conta uma só.${vis === 'ranking' ? ' O ranking ordena por dias em que a pessoa entrou e, no empate, por número de entradas.' : ''}</small>
</div>
${vis === 'dias' && semAcessoNoPeriodo.length && F.per !== 'hoje' ? `<div class="card pad ac-aviso" style="margin-bottom:16px"><b>Não entraram nenhuma vez ${F.per === 'tudo' ? 'desde que o sistema começou' : 'neste período'} (${semAcessoNoPeriodo.length}):</b> ${semAcessoNoPeriodo.map((p) => esc(p.nome)).join(' · ')}</div>` : ''}
<div class="card pad">${vis === 'ranking' ? rankHtml || '<div class="vazio" style="padding:30px 0;text-align:center;color:var(--suave)">Ninguém para mostrar.</div>' : corpo || '<div class="vazio" style="padding:30px 0;text-align:center;color:var(--suave)">Nenhum acesso neste período.</div>'}</div>`);
  $app.querySelectorAll('[data-ac-vis]').forEach((b) => (b.onclick = () => { F.acVis = b.dataset.acVis; render(); }));
  const ir = (m) => { Object.assign(F, m); render(); };
  $app.querySelectorAll('[data-hs-modo]').forEach((b) => (b.onclick = () => ir({ modo: b.dataset.hsModo, pag: 0 })));
  $app.querySelectorAll('[data-per]').forEach((b) => (b.onclick = () => ir({ per: b.dataset.per })));
  document.getElementById('hs-quem').onchange = (e) => ir({ quem: e.target.value });
  const xb = document.getElementById('hs-xls');
  xb.onclick = async () => { xb.disabled = true; try {
    await carregaScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'); const X = window.XLSX, wb = X.utils.book_new();
    const rows = [['Data', 'Pessoa', 'Primeira entrada', 'Última entrada', 'Vezes', 'Horários']];
    DIAS.forEach((m, k) => [...m.entries()].map(([id, ems]) => [id, ems.slice().sort()]).sort((a, b) => a[1][0].localeCompare(b[1][0])).forEach(([id, ems]) => rows.push([k.split('-').reverse().join('/'), nomeDe(id), hora(ems[0]), hora(ems[ems.length - 1]), ems.length, ems.map(hora).join(' · ')])));
    const ws = X.utils.aoa_to_sheet(rows); ws['!cols'] = [{ wch: 11 }, { wch: 22 }, { wch: 15 }, { wch: 15 }, { wch: 7 }, { wch: 60 }]; X.utils.book_append_sheet(wb, ws, 'Acessos');
    const wr = X.utils.aoa_to_sheet([['Posição', 'Pessoa', 'Dias em que entrou', 'Entradas', 'Último acesso'], ...rank.map((r, i) => [r.n ? i + 1 : '', nomeDe(r.id), r.dias.size, r.n, r.ult ? new Date(r.ult).toLocaleString('pt-BR') : 'nunca no período'])]);
    wr['!cols'] = [{ wch: 8 }, { wch: 22 }, { wch: 18 }, { wch: 10 }, { wch: 20 }]; X.utils.book_append_sheet(wb, wr, 'Ranking');
    X.writeFile(wb, `acessos-${new Date().toISOString().slice(0, 10)}.xlsx`);
  } catch (e) { erro(e); } xb.disabled = false; };
}
/* ---------------- Contas a receber ----------------
   Relatório "contas a receber" do Órix (títulos em aberto), uma loja por arquivo. Guardamos vencimentos
   de 2023 em diante. Importar de novo substitui a lista da loja: o que sumiu = recebido (o banco dá a baixa).
   Mensagem pronta por cliente (Copiar / WhatsApp). Celular digitado aqui, uma vez por cliente. */
const RC_DESDE = '2023-01-01';
const xlsData = (v) => { const n = Number(v); return v !== '' && v != null && isFinite(n) && n > 20000 ? new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000).toISOString().slice(0, 10) : null; };
const semZeros = (s) => String(s || '').replace(/^0+(?=\d)/, '');
const tituloCase = (s) => String(s || '').toLowerCase().replace(/(^|[\s/.-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (w) => w.toLowerCase());
const EMPRESA_RX = /\b(LTDA|ME|EIRELI|S\/?A|EPP|AGRO|AGROPECUARIA|DISTRIBUIDORA|COMERCIO|COMÉRCIO|FAZENDA|GRANJA|SITIO|SÍTIO|LATICINIO|LATICÍNIO|PREFEITURA|ASSOCIACAO|ASSOCIAÇÃO|COOPERATIVA|MERCADO|SUPERMERCADO|IGREJA|CONDOMINIO|INDUSTRIA|INDÚSTRIA|PET|CLINICA|CLÍNICA|HARAS|TRANSPORTES?)\b/i;
const nomeSaudacao = (c) => (EMPRESA_RX.test(c) ? tituloCase(c) : tituloCase(String(c).trim().split(/\s+/)[0]));
const celFmtRc = (c) => (c && c.length === 11 ? `(${c.slice(0, 2)}) ${c.slice(2, 7)}-${c.slice(7)}` : c && c.length === 10 ? `(${c.slice(0, 2)}) ${c.slice(2, 6)}-${c.slice(6)}` : c || '');
const podeEditarRc = () => (S.me.is_admin && !S.me.soLeitura) || !!S.me.is_financeiro;

function receberDoArquivo(linhas) {
  const ih = linhas.findIndex((r) => String(r.L || '').trim() === 'Nome' && String(r.I || '').trim() === 'Vencimento' && String(r.K || '').trim() === 'Saldo');
  if (ih < 0) throw new Error('Este arquivo não parece o relatório de contas a receber do Órix (não achei as colunas Nome, Vencimento e Saldo).');
  const out = [], vistos = new Set(); let antigos = 0, zerados = 0;
  for (const r of linhas.slice(ih + 1)) {
    const venc = xlsData(r.I); if (!venc) continue;
    if (venc < RC_DESDE) { antigos++; continue; }
    const saldo = Math.round(Number(r.K || 0) * 100) / 100; if (!saldo) { zerados++; continue; }
    const base = [r.D, r.E, r.F, r.G, r.M].map((x) => String(x || '').trim()).join('|'); let chave = base; for (let k = 2; vistos.has(chave); k++) chave = base + '#' + k; vistos.add(chave); // adiantamentos repetem o número
    let cliente = String(r.L || '').trim(); if (/^\d+$/.test(cliente) && r.AA) cliente = String(r.AA).trim();
    const vend = String(r.Z || '').match(/^\s*(\d+)\s*-\s*(.*)$/);
    out.push({ chave, especie: String(r.D || '').trim(), serie: String(r.E || '').trim(), numero: semZeros(r.F), parcela: String(r.G || '').trim(),
      nota: semZeros(r.Q) !== '0' && r.Q ? semZeros(r.Q) : semZeros(r.F), cliente_cod: String(r.M || '').trim() || cliente, cliente: cliente || 'Sem nome',
      emissao: xlsData(r.H), vencimento: venc, saldo, saldo_juros: r.AO !== undefined && r.AO !== '' ? Math.round(Number(r.AO) * 100) / 100 : null,
      valor_original: r.Y !== undefined && r.Y !== '' ? Math.round(Number(r.Y) * 100) / 100 : null,
      vendedor: vend ? vend[1] : null, vendedor_nome: vend ? tituloCase(vend[2].trim()) : null,
      carteira: String(r.R || '').replace(/\s*-\s*[A-Z]{3}$/, '').trim() || null, historico: String(r.AA || '').trim() || null });
  }
  return { titulos: out, antigos, zerados };
}

/* mensagem para o cliente (WhatsApp: *negrito*) */
function msgCobranca(g) {
  const hoje = hojeISO(), amanha = addDiaISO(hoje, 1); const ts = g.ts.slice().sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const ontem = addDiaISO(hoje, -1), soOntem = ts.every((t) => t.vencimento === ontem); const atraso = ts.every((t) => t.vencimento < hoje), soHoje = ts.every((t) => t.vencimento === hoje), soAmanha = ts.every((t) => t.vencimento === amanha);
  const umaData = ts.every((t) => t.vencimento === ts[0].vencimento);
  const doc = (t) => `${/^(TM|NF)$/.test(t.especie || '') ? 'Nota' : 'Título'} ${t.nota || t.numero}${t.parcela && !/^0*1$/.test(t.parcela) ? ' (parc. ' + semZeros(t.parcela) + ')' : ''}`;
  const dCurta = (d) => (d.slice(0, 4) === hoje.slice(0, 4) ? dataBR(d).slice(0, 5) : dataBR(d));
  const vt = (t) => (t.v != null ? t.v : Number(t.saldo)); const comJuros = ts.some((t) => vt(t) > Number(t.saldo) + 0.005);
  const linhas = ts.map((t) => `• ${doc(t)}${umaData && !atraso ? '' : ' · venc. ' + dCurta(t.vencimento)} · *${brl(vt(t))}*`);
  const total = ts.reduce((a, t) => a + vt(t), 0);
  const extra = linhas.length > 12 ? linhas.splice(12).length : 0; if (extra) linhas.push(`• e mais ${extra} título${extra > 1 ? 's' : ''}`);
  const abre = soOntem ? `Passando para lembrar que ${ts.length > 1 ? 'venceram' : 'venceu'} *ontem (${dataBR(ontem).slice(0, 5)})*:` : atraso ? `Passando para lembrar que ${ts.length > 1 ? 'constam em aberto' : 'consta em aberto'} em nosso sistema:`
    : soHoje ? `Passando para lembrar que *hoje (${dataBR(hoje).slice(0, 5)})* é dia de pagamento:`
    : soAmanha ? `Passando para lembrar que *amanhã (${dataBR(amanha).slice(0, 5)})* é dia de pagamento:`
    : umaData ? `Passando para lembrar que no dia *${dataBR(ts[0].vencimento).slice(0, 5)}* é dia de pagamento:` : 'Passando para lembrar dos seus próximos vencimentos:';
  return [`Olá, *${nomeSaudacao(g.cliente)}*! Tudo bem? 😊`, 'Aqui é da *Rede do Campo - Trato Bom*.', '', abre, ...linhas, ts.length > 1 ? `*Total: ${brl(total)}*` : '', comJuros ? '_Valores já com juros._' : '', '',
    atraso ? 'Se você já fez o pagamento, por favor desconsidere esta mensagem 🙏. Se precisar, podemos combinar a melhor forma de pagamento.' : 'Qualquer dúvida, estamos à disposição. Obrigado pela preferência!', '🌱 Rede do Campo - Trato Bom']
    .filter((l, i, a) => !(l === '' && (a[i - 1] === '' || i === 0))).join('\n');
}

/* ---- conta do cliente com os produtos de cada nota (receber_itens, buscado no Órix pela sincronização) ---- */
const ccNota = (t) => String(t.nota || t.numero || '').replace(/^0+/, ''), ccQt = (i) => orQt({ qtd: i.q, un: i.u });
function ccMonta(ts, IT) { // junta as parcelas da mesma nota
  const hoje = hojeISO(), M = new Map();
  ts.slice().sort((a, b) => a.vencimento.localeCompare(b.vencimento)).forEach((t) => { const k = ccNota(t) + '|' + t.emissao;
    if (!M.has(k)) M.set(k, { nota: t.nota || t.numero, nf: /^(TM|NF)$/.test(t.especie || '') || !!IT[k], emissao: t.emissao, itens: IT[k] || [], ps: [] });
    M.get(k).ps.push({ v: t.v, venc: t.vencimento, atraso: t.vencimento < hoje, hoje: t.vencimento === hoje, parc: t.parcela && !/^0*1$/.test(t.parcela) ? semZeros(t.parcela) : '', juros: t.v > Number(t.saldo) + 0.005 }); });
  const ns = [...M.values()].map((n) => ({ ...n, total: n.itens.reduce((a, i) => a + Number(i.v), 0), aberto: n.ps.reduce((a, p) => a + p.v, 0) }));
  return { ns, rot: ns.every((n) => n.ps.every((p) => p.atraso)) ? 'Total vencido' : 'Total em aberto', total:ns.reduce((a, n) => a + n.aberto, 0), vencido: ns.reduce((a, n) => a + n.ps.reduce((b, p) => b + (p.atraso ? p.v : 0), 0), 0), juros: ns.some((n) => n.ps.some((p) => p.juros)), sem: ns.filter((n) => !n.itens.length).length };
}
const ccVenc = (p) => `${p.parc ? `Parcela ${p.parc} · ` : ''}${p.atraso ? 'venceu em' : p.hoje ? 'vence hoje,' : 'vence em'} ${dataBR(p.venc)}`;
const ccTit = (n) => `${n.nf ? 'Nota' : 'Título'} ${n.nota}${n.emissao && n.emissao > '2015' ? ` · compra em ${dataBR(n.emissao)}` : ''}`;
function ccTexto(cliente, unidade, c) {
  return [`Olá, *${nomeSaudacao(cliente)}*! Tudo bem?`, `Segue a sua conta na *Rede do Campo - Trato Bom* (${curtoUnid(unidade)}):`, '',
    ...c.ns.flatMap((n) => [`🧾 *${ccTit(n)}*`, ...n.itens.map((i) => `▪️ ${ccQt(i)} ${i.n} · ${brl(i.v)}`), n.itens.length > 1 ? `Total da nota: ${brl(n.total)}` : null, pesoTx(n.itens) ? `Peso: ${pesoTx(n.itens)}` : null, ...n.ps.map((p) => `➡️ ${ccVenc(p)}: *${brl(p.v)}*`), '']),
    c.vencido > 0.004 && c.vencido < c.total - 0.004 ? `Vencido: ${brl(c.vencido)}\nA vencer: ${brl(c.total - c.vencido)}` : null, `*${c.rot.toUpperCase()}: ${brl(c.total)}*`, c.juros ? '_Valores vencidos já com juros._' : null, '', 'Se já fez o pagamento, por favor desconsidere. Qualquer dúvida, estamos à disposição. 🙏', '🌱 Rede do Campo - Trato Bom'].filter((x) => x !== null).join('\n');
}
/* desenhada aqui mesmo, nada sai do aparelho até a pessoa enviar. Conta comprida vira mais de uma imagem. */
async function ccImagens(cliente, unidade, c) {
  const L = 1080, M = 64, BC = '"Barlow Condensed"', FN = '600 28px Barlow', FT = '400 26px Barlow', FC = `700 44px ${BC}`;
  try { await Promise.all([`700 40px ${BC}`, '400 28px Barlow', '600 28px Barlow'].map((f) => document.fonts.load(f))); } catch (e) {}
  const logo = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'logo.png'; }), med = document.createElement('canvas').getContext('2d');
  const quebra = (t, f, w) => { med.font = f; const out = []; let l = ''; String(t).split(' ').forEach((s) => { if (l && med.measureText(l + ' ' + s).width > w) { out.push(l); l = s; } else l = l ? l + ' ' + s : s; }); out.push(l); return out; };
  // cada linha sabe a própria altura; as imagens são cortadas entre as linhas
  const B = []; c.ns.forEach((n) => {
    B.push({ h: 66, nota: 1, f: (x, y, T) => { x.fillStyle = '#EAF3E6'; x.fillRect(M, y, L - 2 * M, 50); T(ccTit(n), M + 16, y + 34, FN, '#0B3D22'); } });
    n.itens.forEach((i) => { const nm = quebra(i.n, FN, L - 2 * M - 220); B.push({ h: nm.length * 34 + 48, f: (x, y, T) => { T(brl(i.v), L - M, y + 26, FN, '#3B2A12', 'right'); nm.forEach((l, k) => T(l, M, y + 26 + k * 34, FN, '#3B2A12')); T(`${ccQt(i)}${Number(i.q) !== 1 && Number(i.q) > 0 ? ` x ${brl(i.v / i.q)}` : ''}`, M, y + 24 + nm.length * 34, FT, '#6B6358'); } }); });
    if (n.itens.length > 1) B.push({ h: 44, f: (x, y, T) => { T('Total da nota', M, y + 26, FT, '#6B6358'); T(brl(n.total), L - M, y + 26, FT, '#6B6358', 'right'); } });
    if (pesoTx(n.itens)) B.push({ h: 44, f: (x, y, T) => T(`Peso: ${pesoTx(n.itens)}`, M, y + 26, FT, '#6B6358') });
    n.ps.forEach((p, k) => B.push({ h: k === n.ps.length - 1 ? 74 : 44, f: (x, y, T) => { const cor = p.atraso ? '#B3261E' : '#0E6B34', t = ccVenc(p); T(t[0].toUpperCase() + t.slice(1), M, y + 26, FN, cor); T(brl(p.v), L - M, y + 26, '600 32px Barlow', cor, 'right'); } })); });
  const cl = quebra(cliente, FC, L - 2 * M), CAB = 330 + cl.length * 50, PE = 300, MAX = 5200, pgs = [[]]; let h = CAB + PE;
  const inteira = (k) => { let s = B[k].h, j = k + 1; while (B[j] && !B[j].nota) s += B[j++].h; return s <= MAX - CAB - PE ? s : B[k].h + (B[k + 1] ? B[k + 1].h : 0); }; // a nota só é partida se não couber sozinha
  B.forEach((b, k) => { const junto = b.nota ? inteira(k) : b.h; if (h + junto > MAX && pgs[pgs.length - 1].length) { pgs.push([]); h = CAB + PE; } pgs[pgs.length - 1].push(b); h += b.h; });
  const out = []; for (let pg = 0; pg < pgs.length; pg++) {
    const cv = document.createElement('canvas'), x = cv.getContext('2d'), fim = pg === pgs.length - 1, parcial = c.vencido > 0.004 && c.vencido < c.total - 0.004;
    cv.width = L; cv.height = CAB + pgs[pg].reduce((a, b) => a + b.h, 0) + (fim ? 220 + (parcial ? 90 : 0) + (c.juros ? 40 : 0) : 70);
    const T = (t, px, py, f, cor, al) => { x.font = f; x.fillStyle = cor; x.textAlign = al || 'left'; x.fillText(t, px, py); };
    x.fillStyle = '#fff'; x.fillRect(0, 0, L, cv.height); if (logo) x.drawImage(logo, M, 40, 380, (380 * logo.height) / logo.width);
    T('SUA CONTA', L - M, 96, `700 58px ${BC}`, '#0B3D22', 'right'); T(`Loja ${curtoUnid(unidade)} · ${dataBR(hojeISO())}`, L - M, 138, FT, '#6B6358', 'right'); if (pgs.length > 1) T(`Página ${pg + 1} de ${pgs.length}`, L - M, 176, FN, '#0E6B34', 'right');
    x.fillStyle = '#0E6B34'; x.fillRect(0, 240, L, 8); T('Cliente', M, 296, FT, '#6B6358'); cl.forEach((l, k) => T(l, M, 344 + k * 50, FC, '#3B2A12'));
    let y = CAB; pgs[pg].forEach((b) => { b.f(x, y, T); y += b.h; });
    if (fim) { y += 10; const lt = (a, v, cor) => { T(a, M, y + 26, FN, cor); T(brl(v), L - M, y + 26, FN, cor, 'right'); y += 42; }; if (parcial) { lt('Vencido', c.vencido, '#B3261E'); lt('A vencer', c.total - c.vencido, '#0E6B34'); y += 6; }
      x.fillStyle = '#0B3D22'; x.beginPath(); if (x.roundRect) x.roundRect(M, y, L - 2 * M, 96, 18); else x.rect(M, y, L - 2 * M, 96); x.fill(); T(c.rot.toUpperCase(), M + 30, y + 62, `700 42px ${BC}`, '#fff'); T(brl(c.total), L - M - 30, y + 66, `700 54px ${BC}`, '#F1D016', 'right'); y += 136;
      if (c.juros) { T('Valores vencidos já com juros.', M, y, FT, '#6B6358'); y += 40; } T('Qualquer dúvida, estamos à disposição.', M, y, FT, '#6B6358'); } else T('Continua na próxima imagem', M, y + 26, FN, '#6B6358');
    out.push(await new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('Não consegui montar a imagem.'))), 'image/png')));
  } return out;
}
async function abreContaCliente(g, ts, cel, soVenc, marca, itens) {
  const hoje = hojeISO(), vencidos = ts.filter((t) => t.vencimento < hoje), temOs2 = vencidos.length && vencidos.length < ts.length; let qual = temOs2 && soVenc ? 'v' : 't', IT = {}, vez = 0;
  const w = document.createElement('div'); w.className = 'modal-fundo'; w.innerHTML = `<div class="modal pc-form" role="dialog" aria-modal="true" aria-labelledby="cc-t"><div><h2 id="cc-t" style="font-size:24px">Conta com produtos</h2><p style="color:var(--suave)">${esc(tituloCase(g.cliente))} · ${esc(curtoUnid(g.unidade))}</p></div><div id="cc-c"><p>Carregando…</p></div><button type="button" class="btn sec" id="cc-x">Fechar</button></div>`;
  document.body.appendChild(w); const cx = w.querySelector('#cc-c'), tecla = (e) => { if (e.key === 'Escape') fecha(); }, fecha = () => { w.remove(); document.removeEventListener('keydown', tecla); window.removeEventListener('hashchange', fecha); };
  w.querySelector('#cc-x').onclick = fecha; w.onclick = (e) => { if (e.target === w) fecha(); }; document.addEventListener('keydown', tecla); window.addEventListener('hashchange', fecha); w.querySelector('#cc-x').focus();
  try { (itens || await lerTudo(() => sb.from('receber_itens').select('nota,emissao,itens').eq('unidade', g.unidade).eq('cliente_cod', String(g.cod).replace(/^0+/, '')).order('emissao').order('nota'))).forEach((r) => { if (r.itens.length) IT[r.nota + '|' + r.emissao] = r.itens; }); }
  catch (e) { erro(e); fecha(); return; }
  const pinta = () => {
    const c = ccMonta(qual === 'v' ? vencidos : ts, IT), nome = tituloCase(g.cliente), texto = ccTexto(g.cliente, g.unidade, c), eu = ++vez, longo = encodeURIComponent(texto).length > 6000;
    cx.innerHTML = `${temOs2 ? `<div class="pc-chips" style="margin-bottom:10px"><button type="button" class="chip-btn ${qual === 'v' ? 'on' : ''}" data-q="v">Só o vencido</button><button type="button" class="chip-btn ${qual === 't' ? 'on' : ''}" data-q="t">Tudo em aberto</button></div>` : ''}
${c.sem ? `<div class="aviso laranja" style="margin:0 0 10px">${ic('info')}<div>${c.sem > 1 ? `${c.sem} notas vão` : '1 nota vai'} sem os produtos, porque o Órix não informou.</div></div>` : ''}
<div class="cc-lista">${c.ns.map((n) => `<div class="cc-n"><b>${esc(ccTit(n))}</b>${n.itens.map((i) => `<div><span>${esc(ccQt(i))} · ${esc(i.n)}</span><span>${brl(i.v)}</span></div>`).join('')}${pesoTx(n.itens) ? `<div><span>Peso: ${pesoTx(n.itens)}</span></div>` : ''}${n.ps.map((p) => `<div class="${p.atraso ? 'cc-at' : 'cc-ok'}"><span>${esc(ccVenc(p))}</span><b>${brl(p.v)}</b></div>`).join('')}</div>`).join('')}</div>
<div class="cc-tot"><span>${c.rot}</span><b>${brl(c.total)}</b></div>
<div class="or-env" style="display:flex;flex-direction:column;gap:8px"><button type="button" class="btn or-zap" id="cc-img" disabled>${ic('chat', 20)} <span>Preparando a imagem…</span></button><small id="cc-dica"></small><button type="button" class="btn sec" id="cc-tx">${ic('chat', 20)} Enviar em texto no WhatsApp</button><button type="button" class="btn sec" id="cc-cp">Copiar texto</button><small>${cel ? 'O texto abre direto na conversa do cliente.' : 'Cliente sem celular salvo: você escolhe o contato.'}</small></div>`;
    cx.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => { qual = b.dataset.q; pinta(); }));
    const zap = cel ? 'https://wa.me/55' + cel : 'https://web.whatsapp.com/', copiaT = async () => { try { await navigator.clipboard.writeText(texto); return true; } catch (e) { window.prompt('Copie o texto:', texto); return false; } };
    cx.querySelector('#cc-cp').onclick = async () => { if (await copiaT()) toast('Texto copiado. Cole no WhatsApp.'); marca(); };
    // texto comprido demais não cabe no link: copia e abre a conversa
    cx.querySelector('#cc-tx').onclick = async () => { if (longo) { const ok = await copiaT(); if (cel) window.open(zap, '_blank', 'noopener'); if (ok) toast(`A conta é comprida, então copiei o texto. ${cel ? 'Cole na conversa.' : 'Abra o WhatsApp do cliente e cole.'}`, 5000); } else window.open(`https://wa.me/${cel ? '55' + cel : ''}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener'); marca(); };
    const im = cx.querySelector('#cc-img'); ccImagens(nome, g.unidade, c).then((bl) => {
      if (eu !== vez || !im.isConnected) return; const arqs = bl.map((b, k) => new File([b], `conta-${semAcento(nome).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}${bl.length > 1 ? '-' + (k + 1) : ''}.png`, { type: 'image/png' })), fone = matchMedia('(pointer: coarse)').matches, varias = arqs.length > 1;
      const envia = fone && !!(navigator.canShare && navigator.canShare({ files: arqs })), copia = !varias && !fone && !!(navigator.clipboard && window.ClipboardItem);
      im.disabled = false; im.querySelector('span').textContent = envia || copia ? `Enviar ${varias ? arqs.length + ' imagens' : 'imagem'} no WhatsApp` : varias ? `Baixar as ${arqs.length} imagens` : 'Baixar a imagem';
      cx.querySelector('#cc-dica').textContent = envia ? 'Toque, escolha o WhatsApp e depois o cliente.' : copia ? 'A imagem é copiada e a conversa abre. Lá, é só colar (Ctrl + V) e enviar.' : 'Baixe e anexe na conversa do cliente.';
      const baixa = () => arqs.forEach((f, k) => setTimeout(() => { const l = document.createElement('a'); l.href = URL.createObjectURL(f); l.download = f.name; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5000); }, k * 400));
      im.onclick = async () => {
        if (envia) { try { await navigator.share({ files: arqs }); marca(); } catch (e) { if (e.name !== 'AbortError') { baixa(); toast('Não consegui abrir o WhatsApp. Baixei a imagem para você anexar.', 4500); } } return; }
        if (copia) { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': arqs[0] })]); toast('Imagem copiada. Cole na conversa com Ctrl + V.', 5000); window.open(zap, '_blank', 'noopener'); marca(); return; } catch (e) {} }
        baixa(); marca(); };
    }).catch(() => { if (eu === vez && im.isConnected) { im.hidden = true; cx.querySelector('#cc-dica').textContent = 'Não consegui montar a imagem. Envie em texto.'; } });
  };
  pinta();
}

/* tela de quem foi liberado (conta_pode): a pessoa procura um cliente e vê só a conta dele */
async function vContaCliente() {
  await D.unidades();
  shell('conta', `${topo('Conta do cliente', 'Procure o cliente e mande a conta com os produtos pelo WhatsApp', '', false)}
<div class="card pad"><label class="campo">Cliente<input class="inp" id="ct-b" type="search" autocomplete="off" maxlength="80" placeholder="Nome, código ou número da nota"></label><div class="pc-res" id="ct-r" aria-live="polite"></div>
<small style="color:var(--suave)">Aparecem os clientes com conta em aberto. O contas a receber atualiza algumas vezes por dia: se o cliente pagou hoje, confira no Órix antes de mandar.</small></div>`);
  const bu = document.getElementById('ct-b'), r = document.getElementById('ct-r'); let tm, vez = 0;
  const abre = async (x, b) => { b.disabled = true; try {
    const d = await q(sb.rpc('conta_cliente', { p_unidade: x.unidade, p_cod: x.cod })), hoje = hojeISO(); if (!b.isConnected) return;
    if (!d.titulos.length) { toast('Este cliente não tem mais nada em aberto.', 3500); return; }
    d.titulos.forEach((t) => (t.v = t.saldo_juros != null && t.vencimento < hoje ? Math.max(Number(t.saldo), Number(t.saldo_juros)) : Number(t.saldo)));
    abreContaCliente(x, d.titulos, d.celular, true, () => {}, d.itens);
  } catch (e) { erro(e); } finally { b.disabled = false; } };
  bu.oninput = () => { clearTimeout(tm); tm = setTimeout(async () => {
    const t = bu.value.trim(), eu = ++vez; if (t.length < 3) { r.innerHTML = ''; return; }
    try { const l = await q(sb.rpc('conta_clientes', { p_busca: t })); if (eu !== vez || !r.isConnected) return;
      r.innerHTML = l.map((x, i) => `<button type="button" data-i="${i}"><b>${esc(tituloCase(x.cliente))}</b><small>${esc(curtoUnid(x.unidade))} · Cód. ${esc(x.cod)}</small></button>`).join('') || '<small class="pc-nada">Nenhum cliente com conta em aberto.</small>';
      r.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => abre(l[b.dataset.i], b)));
    } catch (e) { erro(e); } }, 300); };
}

const RC_PER = [['vencidos', 'Vencidos'], ['ontem', 'Ontem'], ['hoje', 'Hoje'], ['amanha', 'Amanhã'], ['semana', 'Próx. 7 dias'], ['mes', 'Até o fim do mês'], ['proximo', 'Próximo mês'], ['todos', 'Todos em aberto']];
function rcFaixa(per) {
  const h = hojeISO(); const pm = addMes(h.slice(0, 8) + '01', 1);
  return per === 'vencidos' ? [null, addDiaISO(h, -1)] : per === 'ontem' ? [addDiaISO(h, -1), addDiaISO(h, -1)] : per === 'hoje' ? [h, h] : per === 'amanha' ? [addDiaISO(h, 1), addDiaISO(h, 1)] : per === 'semana' ? [h, addDiaISO(h, 6)]
    : per === 'mes' ? [h, fimMes(h)] : per === 'proximo' ? [pm, fimMes(pm)] : [null, null];
}
async function lerTudo(qb) { let out = []; for (let de = 0; ; de += 1000) { const pg = await q(qb().range(de, de + 999)); out = out.concat(pg); if (pg.length < 1000) break; } return out; }

async function vReceber() {
  await D.unidades();
  const F = S._rf || (S._rf = { u: '', per: 'hoje', vend: '', busca: '', aba: 'abertos', mais: 0 });
  const [tit, cont, imps] = await Promise.all([
    lerTudo(() => { let qb = sb.from('receber_titulos').select('id,unidade,especie,serie,numero,parcela,nota,cliente_cod,cliente,emissao,vencimento,saldo,saldo_juros,vendedor,vendedor_nome,carteira').eq('aberto', true).order('vencimento'); return F.u ? qb.eq('unidade', F.u) : qb; }),
    lerTudo(() => sb.from('clientes_contato').select('unidade,codigo,celular')),
    q(sb.from('receber_importacoes').select('unidade,em,titulos,total,recebidos,valor_recebido,parciais,valor_parcial,novos').order('em', { ascending: false }).limit(40))]);
  const CEL = {}; cont.forEach((c) => { if (c.celular) CEL[c.unidade + '|' + c.codigo] = c.celular; });
  const ultImp = {}; imps.forEach((i) => { if (!ultImp[i.unidade]) ultImp[i.unidade] = i; });
  const hoje = hojeISO(), amanha = addDiaISO(hoje, 1);
  const pos = tit.filter((t) => Number(t.saldo) > 0), creditos = tit.filter((t) => Number(t.saldo) < 0);
  const juros = F.juros !== false; // com juros: vencidos pelo "Saldo atual" do Órix (juros calculados na data do relatório)
  pos.forEach((t) => (t.v = juros && t.saldo_juros != null && t.vencimento < hoje ? Math.max(Number(t.saldo), Number(t.saldo_juros)) : Number(t.saldo)));
  const soma = (l) => l.reduce((a, t) => a + (t.v != null ? t.v : Number(t.saldo)), 0);
  const dentro = (t, [de, ate]) => (!de || t.vencimento >= de) && (!ate || t.vencimento <= ate);
  const kpi = (per) => { const l = pos.filter((t) => dentro(t, rcFaixa(per))); return { n: l.length, v: soma(l), cli: new Set(l.map((t) => t.unidade + '|' + t.cliente_cod)).size }; };
  const vends = [...new Map(pos.filter((t) => t.vendedor).map((t) => [t.vendedor, t.vendedor_nome || t.vendedor])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const busca = F.busca.trim().toLowerCase();
  const lista = pos.filter((t) => dentro(t, rcFaixa(F.per)) && (!F.vend || t.vendedor === F.vend) && (!busca || t.cliente.toLowerCase().includes(busca) || String(t.nota).includes(busca) || String(t.numero).includes(busca)));
  // agrupa por cliente (e por dia, nos períodos futuros)
  const porDia = ['semana', 'mes', 'proximo'].includes(F.per);
  const G = new Map(); lista.forEach((t) => { const k = (porDia ? t.vencimento + '#' : '') + t.unidade + '|' + t.cliente_cod;
    if (!G.has(k)) G.set(k, { k, ck: t.unidade + '|' + t.cliente_cod, unidade: t.unidade, cod: t.cliente_cod, cliente: t.cliente, dia: porDia ? t.vencimento : null, ts: [] }); G.get(k).ts.push(t); });
  const grupos = [...G.values()].map((g) => ({ ...g, total: soma(g.ts), maisAntigo: g.ts.reduce((a, t) => (t.vencimento < a ? t.vencimento : a), '9999') }));
  if (porDia) grupos.sort((a, b) => a.dia.localeCompare(b.dia) || b.total - a.total); else grupos.sort((a, b) => b.total - a.total);
  const enviadosKey = 'rc-env-' + hoje; let ENV = {}; try { ENV = JSON.parse(localStorage.getItem(enviadosKey) || '{}'); } catch (e) {}
  const LIM = 120 + F.mais * 120; const vis = grupos.slice(0, LIM);
  const atrasoDias = (d) => Math.round((Date.parse(hoje) - Date.parse(d)) / 86400000);
  const linhaT = (t) => { const venc = t.vencimento < hoje ? `<span class="rc-atr">venc. ${dataBR(t.vencimento)} · ${atrasoDias(t.vencimento)} dia${atrasoDias(t.vencimento) > 1 ? 's' : ''}</span>` : t.vencimento === hoje ? '<b class="rc-hoje">vence hoje</b>' : t.vencimento === amanha ? '<b>vence amanhã</b>' : `venc. ${dataBR(t.vencimento)}`;
    return `<div class="rc-t"><span>${/^(TM|NF)$/.test(t.especie || '') ? 'Nota' : 'Título'} <b>${esc(t.nota || t.numero)}</b>${t.parcela && !/^0*1$/.test(t.parcela) ? ` · parc. ${esc(semZeros(t.parcela))}` : ''} · ${venc}${t.vendedor_nome ? ` · <small>${esc(t.vendedor_nome.split(' ')[0])}</small>` : ''}</span><b class="rc-v">${brl(t.v)}${t.v > Number(t.saldo) + 0.005 ? `<small>${brl(t.saldo)} + juros</small>` : ''}</b></div>`; };
  let ultDia = '';
  const cards = vis.map((g, i) => { const cel = CEL[g.ck]; let cab = '';
    if (porDia && g.dia !== ultDia) { ultDia = g.dia; const doDia = grupos.filter((x) => x.dia === g.dia); cab = `<div class="rc-dia"><span>${g.dia === hoje ? 'Hoje · ' : g.dia === amanha ? 'Amanhã · ' : ''}${new Date(g.dia + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }).replace(/^./, (c) => c.toUpperCase())}</span><b>${brl(doDia.reduce((a, x) => a + x.total, 0))}</b></div>`; }
    return `${cab}<div class="rc-cli${ENV[g.k] ? ' env' : ''}"><div class="rc-cab"><div class="rc-nome"><b>${esc(tituloCase(g.cliente))}</b><span class="rc-info">${F.u ? '' : curtoUnid(g.unidade) + ' · '}${cel ? `<a href="tel:${cel}">${celFmtRc(cel)}</a>` : 'sem celular'}${podeEditarRc() ? ` · <button class="lnk" data-cel="${i}">${cel ? 'trocar' : '+ celular'}</button>` : ''}</span></div>
<div class="rc-tot"><b>${brl(g.total)}</b><small>${g.ts.length} título${g.ts.length > 1 ? 's' : ''}</small></div></div>
${g.ts.slice(0, 4).map(linhaT).join('')}${g.ts.length > 4 ? `<details class="rc-mais"><summary>ver os outros ${g.ts.length - 4} títulos</summary>${g.ts.slice(4).map(linhaT).join('')}</details>` : ''}
<div class="rc-acoes">${ENV[g.k] ? `<span class="chip ok">${ic('check', 12)} mensagem enviada hoje</span>` : ''}<button class="btn" data-cp="${i}" style="min-height:36px">Copiar mensagem</button>${cel ? `<button class="btn sec" data-zap="${i}" style="min-height:36px">WhatsApp</button>` : ''}<button class="btn sec" data-conta="${i}" style="min-height:36px">${ic('box', 16)} Conta com produtos</button></div></div>`; }).join('');
  const K = { vencidos: kpi('vencidos'), ontem: kpi('ontem'), hoje: kpi('hoje'), amanha: kpi('amanha'), semana: kpi('semana'), mes: kpi('mes') };
  const cardK = (per, rot, cls) => `<button class="rc-k ${cls}${F.per === per ? ' on' : ''}" data-per="${per}"><small>${rot}</small><b>${brl(K[per].v)}</b><span>${K[per].cli} cliente${K[per].cli === 1 ? '' : 's'} · ${K[per].n} título${K[per].n === 1 ? '' : 's'}</span></button>`;
  const infoImp = S.unidades.map((u) => { const i = ultImp[u.id]; return `<span><b>${curtoUnid(u.id)}:</b> ${i ? `atualizado em ${new Date(i.em).toLocaleDateString('pt-BR')} às ${new Date(i.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : 'ainda não importado'}</span>`; }).join(' · ');
  // aba Recebidos
  let recebHTML = '';
  if (F.aba === 'recebidos') {
    const desde = addDiaISO(hoje, -60);
    const bx = await lerTudo(() => { let qb = sb.from('receber_baixas').select('em,valor,tipo,unidade,receber_titulos(cliente,nota,numero,parcela,vencimento,especie)').gte('em', desde).order('em', { ascending: false }); return F.u ? qb.eq('unidade', F.u) : qb; });
    const dias = {}; bx.forEach((b) => (dias[b.em] = dias[b.em] || []).push(b));
    recebHTML = Object.keys(dias).sort().reverse().map((d) => `<div class="rc-dia"><span>${new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' }).replace(/^./, (c) => c.toUpperCase())} · ${dias[d].length} baixa${dias[d].length > 1 ? 's' : ''}</span><b>${brl(dias[d].reduce((a, b) => a + Number(b.valor), 0))}</b></div>
${dias[d].map((b) => { const t = b.receber_titulos || {}; return `<div class="rc-t" style="padding:8px 4px"><span><b>${esc(tituloCase(t.cliente || ''))}</b> · ${/^(TM|NF)$/.test(t.especie || '') ? 'nota' : 'título'} ${esc(t.nota || t.numero || '')}${t.parcela && !/^0*1$/.test(t.parcela) ? ' · parc. ' + esc(semZeros(t.parcela)) : ''} · venc. ${dataBR(t.vencimento)}${F.u ? '' : ' · ' + curtoUnid(b.unidade)} ${b.tipo === 'parcial' ? '<span class="chip sol">parcial</span>' : ''}</span><b style="color:var(--ok-fg)">${brl(b.valor)}</b></div>`; }).join('')}`).join('')
      || '<div class="vazio" style="padding:24px 0;text-align:center;color:var(--suave)">Nenhuma baixa nos últimos 60 dias. As baixas aparecem quando você importa o relatório de novo e um título sumiu da lista (foi recebido) ou o saldo diminuiu.</div>';
  }
  shell('receber', `${topo('Contas a receber', 'Títulos em aberto do Órix (vencimentos de 2023 em diante) e mensagem pronta para cada cliente', `${podeEditarRc() ? `<button class="btn" id="rc-imp">${ic('plus', 18)} Importar relatório</button>` : ''}<button class="btn sec" id="rc-xls">${ic('print', 18)} Baixar Excel</button>`, false)}
<div id="rc-imp-box"></div>
<div class="rc-upd">${ic('clock', 16)}<div>${infoImp}</div></div>
<div class="abas" role="tablist" style="margin:0 0 14px"><button role="tab" data-aba="abertos" class="${F.aba === 'abertos' ? 'on' : ''}">Em aberto</button><button role="tab" data-aba="recebidos" class="${F.aba === 'recebidos' ? 'on' : ''}">Recebidos</button></div>
<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px"><button class="chip-btn ${!F.u ? 'on' : ''}" data-u="">Todas as lojas</button>${S.unidades.map((u) => `<button class="chip-btn ${F.u === u.id ? 'on' : ''}" data-u="${u.id}">${curtoUnid(u.id)}</button>`).join('')}</div>
${F.aba === 'recebidos' ? `<div class="card pad">${recebHTML}</div>` : !tit.length ? `<div class="card vazio" style="padding:30px;text-align:center">${ic('info', 28)}<p><b>Nenhum título importado${F.u ? ' de ' + curtoUnid(F.u) : ''} ainda.</b><br>Tire no Órix o relatório de <b>contas a receber</b> (títulos em aberto) de uma loja e clique em <b>Importar relatório</b>.</p></div>` : `
<div class="rc-ks">${cardK('vencidos', 'Vencido', 'al')}${cardK('ontem', 'Venceu ontem', 'al')}${cardK('hoje', 'Hoje', 'hj')}${cardK('amanha', 'Amanhã', '')}${cardK('semana', 'Próximos 7 dias', '')}${cardK('mes', 'Até o fim do mês', '')}</div>
<div class="card pad" style="margin-bottom:14px;display:flex;flex-direction:column;gap:12px">
<div style="display:flex;flex-wrap:wrap;gap:8px">${RC_PER.map(([k, l]) => `<button class="chip-btn ${F.per === k ? 'on' : ''}" data-per="${k}">${l}</button>`).join('')}</div>
<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><small style="color:var(--suave);font-weight:700">VENCIDOS:</small><button class="chip-btn ${juros ? 'on' : ''}" data-juros="1">Com juros</button><button class="chip-btn ${juros ? '' : 'on'}" data-juros="0">Sem juros</button><small style="color:var(--suave)">${juros ? 'juros do Órix (3% ao mês), calculados na data do relatório importado' : 'só o saldo do título'}</small></div>
<div class="hs-filtros"><label class="campo">Vendedor<select class="inp" id="rc-vend"><option value="">Todos</option>${vends.map(([c, n]) => `<option value="${esc(c)}" ${F.vend === c ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
<label class="campo">Procurar cliente ou nota<input class="inp" id="rc-busca" placeholder="Nome do cliente ou número da nota" value="${esc(F.busca)}"></label></div></div>
<div class="card pad">
<div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:6px"><h2 style="font-size:22px">${esc((RC_PER.find((p) => p[0] === F.per) || [0, ''])[1])}</h2><b style="font-family:'Barlow Condensed';font-size:22px;color:var(--g700)">${brl(soma(lista))}</b></div>
<small style="color:var(--suave)">${grupos.length} cliente${grupos.length === 1 ? '' : 's'} · ${lista.length} título${lista.length === 1 ? '' : 's'}${F.per === 'vencidos' ? ' · do maior valor para o menor' : ''}. Clique em <b>Copiar mensagem</b> e cole no WhatsApp do cliente.</small>
${cards || '<div class="vazio" style="padding:24px 0;text-align:center;color:var(--suave)">Nada neste período.</div>'}
${grupos.length > LIM ? `<div style="text-align:center;margin-top:14px"><button class="btn sec" id="rc-mais">Mostrar mais (${grupos.length - LIM} clientes)</button></div>` : ''}
</div>
${creditos.length ? `<details class="card pad" style="margin-top:14px"><summary style="cursor:pointer"><b>Créditos de clientes (adiantamentos)</b> · ${creditos.length} · ${brl(-soma(creditos))} <small style="color:var(--suave)">não entram no total a receber</small></summary>${creditos.map((t) => `<div class="rc-t"><span><b>${esc(tituloCase(t.cliente))}</b> · ${dataBR(t.vencimento)}${F.u ? '' : ' · ' + curtoUnid(t.unidade)}</span><b>${brl(-t.saldo)}</b></div>`).join('')}</details>` : ''}`}`);
  const ir = (m) => { Object.assign(F, m); render(); };
  $app.querySelectorAll('[data-per]').forEach((b) => (b.onclick = () => ir({ per: b.dataset.per, mais: 0 })));
  $app.querySelectorAll('[data-u]').forEach((b) => (b.onclick = () => ir({ u: b.dataset.u, vend: '', mais: 0 })));
  $app.querySelectorAll('[data-juros]').forEach((b) => (b.onclick = () => ir({ juros: b.dataset.juros === '1' })));
  $app.querySelectorAll('[data-aba]').forEach((b) => (b.onclick = () => ir({ aba: b.dataset.aba })));
  const vs = document.getElementById('rc-vend'); if (vs) vs.onchange = () => ir({ vend: vs.value, mais: 0 });
  const bu = document.getElementById('rc-busca'); if (bu) { let tm; bu.oninput = () => { clearTimeout(tm); tm = setTimeout(() => ir({ busca: bu.value, mais: 0 }), 400); }; if (F.busca) { bu.focus(); bu.setSelectionRange(bu.value.length, bu.value.length); } }
  const mm = document.getElementById('rc-mais'); if (mm) mm.onclick = () => ir({ mais: F.mais + 1 });
  const marca = (g) => { ENV[g.k] = 1; try { localStorage.setItem(enviadosKey, JSON.stringify(ENV)); Object.keys(localStorage).filter((k) => k.startsWith('rc-env-') && k !== enviadosKey).forEach((k) => localStorage.removeItem(k)); } catch (e) {} };
  $app.querySelectorAll('[data-cp]').forEach((b) => (b.onclick = async () => { const g = vis[+b.dataset.cp]; const t = msgCobranca(g);
    try { await navigator.clipboard.writeText(t); toast(`Mensagem de ${nomeSaudacao(g.cliente)} copiada. Cole no WhatsApp.`); } catch (e) { window.prompt('Copie a mensagem:', t); }
    marca(g); const c = b.closest('.rc-cli'); c.classList.add('env'); if (!c.querySelector('.chip.ok')) b.insertAdjacentHTML('beforebegin', `<span class="chip ok">${ic('check', 12)} mensagem enviada hoje</span>`); }));
  $app.querySelectorAll('[data-zap]').forEach((b) => (b.onclick = () => { const g = vis[+b.dataset.zap];
    window.open(`https://wa.me/55${CEL[g.ck]}?text=${encodeURIComponent(msgCobranca(g))}`, '_blank', 'noopener'); marca(g); b.closest('.rc-cli').classList.add('env'); }));
  $app.querySelectorAll('[data-conta]').forEach((b) => (b.onclick = () => { const g = vis[+b.dataset.conta]; abreContaCliente(g, pos.filter((t) => t.unidade === g.unidade && t.cliente_cod === g.cod), CEL[g.ck], ['vencidos', 'ontem'].includes(F.per), () => { marca(g); b.closest('.rc-cli').classList.add('env'); }); }));
  $app.querySelectorAll('[data-cel]').forEach((b) => (b.onclick = async () => { const g = vis[+b.dataset.cel];
    const v = window.prompt(`Celular de ${tituloCase(g.cliente)} (com DDD). Deixe vazio para apagar.`, CEL[g.ck] ? celFmtRc(CEL[g.ck]) : ''); if (v === null) return;
    try { await q(sb.rpc('salvar_celular_cliente', { p_unidade: g.unidade, p_codigo: g.cod, p_nome: g.cliente, p_celular: v })); toast(v.trim() ? 'Celular salvo.' : 'Celular apagado.'); render(); }
    catch (e) { /CELULAR_INVALIDO/.test(e.message || '') ? toast('Celular inválido: use DDD + número (10 ou 11 dígitos).', 4000) : erro(e); } }));
  document.getElementById('rc-xls').onclick = async (ev) => { const bt = ev.currentTarget; bt.disabled = true; try {
    await carregaScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'); const X = window.XLSX, wb = X.utils.book_new();
    const fonte = F.aba === 'abertos' ? lista : pos;
    const ws = X.utils.aoa_to_sheet([['Loja', 'Cliente', 'Código', 'Celular', 'Nota/Título', 'Parcela', 'Emissão', 'Vencimento', 'Dias de atraso', 'Saldo', 'Saldo com juros (Órix)', 'Vendedor', 'Carteira'],
      ...fonte.map((t) => [curtoUnid(t.unidade), tituloCase(t.cliente), t.cliente_cod, celFmtRc(CEL[t.unidade + '|' + t.cliente_cod] || ''), t.nota || t.numero, semZeros(t.parcela), t.emissao ? dataBR(t.emissao) : '', dataBR(t.vencimento),
        t.vencimento < hoje ? atrasoDias(t.vencimento) : 0, Number(t.saldo), t.saldo_juros != null ? Number(t.saldo_juros) : '', t.vendedor_nome || '', t.carteira || ''])]);
    ws['!cols'] = [{ wch: 11 }, { wch: 36 }, { wch: 8 }, { wch: 16 }, { wch: 12 }, { wch: 8 }, { wch: 11 }, { wch: 11 }, { wch: 8 }, { wch: 12 }, { wch: 14 }, { wch: 22 }, { wch: 22 }];
    X.utils.book_append_sheet(wb, ws, 'Contas a receber'); X.writeFile(wb, `contas-a-receber-${F.per}-${hoje}${F.u ? '-' + F.u : ''}.xlsx`);
  } catch (e) { erro(e); } bt.disabled = false; };
  const bi = document.getElementById('rc-imp'); if (bi) bi.onclick = () => abrirImportReceber();
}

function abrirImportReceber() {
  const box = document.getElementById('rc-imp-box'); if (!box) return;
  box.innerHTML = `<div class="card pad" style="margin-bottom:14px;display:flex;flex-direction:column;gap:12px;border:2px solid var(--g700)"><h2 style="font-size:22px">Importar contas a receber</h2>
<small style="color:var(--suave)">Relatório do Órix com os títulos <b>em aberto</b> de <b>uma loja</b>. Entram só os vencimentos de 2023 em diante. A lista da loja é substituída: o que sumiu do relatório é dado como <b>recebido</b>. Antes de gravar, o sistema mostra o que vai mudar.</small>
<div class="hs-filtros"><label class="campo">De qual loja é este relatório?<select class="inp" id="rci-u"><option value="">Escolha…</option>${S.unidades.map((u) => `<option value="${u.id}">${esc(u.nome)}</option>`).join('')}</select></label>
<label class="campo">Arquivo (.xlsx)<input class="inp" type="file" id="rci-arq" accept=".xlsx" style="padding-top:10px"></label></div>
<div id="rci-res"></div><div class="acoes"><button class="btn sec" id="rci-x">Cancelar</button></div></div>`;
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const res = document.getElementById('rci-res'); document.getElementById('rci-x').onclick = () => (box.innerHTML = '');
  const go = async () => { const u = document.getElementById('rci-u').value, f = document.getElementById('rci-arq').files[0]; if (!u || !f) return;
    res.innerHTML = '<p style="color:var(--suave)">Lendo o arquivo…</p>';
    try { const L = await lerXlsx(f); if (L.some((r) => /Pagamento de Forn?cedores/i.test(String(r.AR || '')))) throw new Error('Este arquivo parece o contas a PAGAR (títulos de fornecedores). Para ele, use a tela Contas a pagar.'); const R = receberDoArquivo(L); if (!R.titulos.length) throw new Error('Não encontrei títulos com vencimento de 2023 em diante neste arquivo.');
      const sim = await q(sb.rpc('importar_receber', { p_unidade: u, p_arquivo: f.name, p_titulos: R.titulos, p_simular: true }));
      const muito = sim.abertos_antes > 20 && sim.recebidos > sim.abertos_antes * 0.4;
      res.innerHTML = `<div class="aviso ${muito ? 'laranja' : ''}" style="margin:0">${ic('info')}<div><b>${curtoUnid(u)}: ${sim.titulos.toLocaleString('pt-BR')} títulos em aberto · ${brl(sim.total)}</b><br>
${sim.abertos_antes ? `O que muda desde a última importação: <b>${sim.novos}</b> novos · <b>${sim.recebidos}</b> recebidos (${brl(sim.valor_recebido)}) · <b>${sim.parciais}</b> pagos em parte (${brl(sim.valor_parcial)})${sim.reabertos ? ` · <b>${sim.reabertos}</b> reabertos` : ''}.` : 'Primeira importação desta loja.'}
<br><small>Ignorados: ${R.antigos.toLocaleString('pt-BR')} com vencimento antes de 2023 e ${R.zerados} com saldo zero.</small>
${muito ? `<br><b>Atenção: muitos títulos sumiram (${sim.recebidos} de ${sim.abertos_antes}). Confira se escolheu a loja certa antes de gravar.</b>` : ''}</div></div>
<div class="acoes" style="margin-top:10px"><button class="btn" id="rci-ok">${ic('check', 18)} Gravar importação</button></div>`;
      document.getElementById('rci-ok').onclick = async (ev) => { ev.currentTarget.disabled = true;
        try { const r = await q(sb.rpc('importar_receber', { p_unidade: u, p_arquivo: f.name, p_titulos: R.titulos, p_simular: false }));
          toast(`Importado! ${r.titulos} títulos em aberto${r.recebidos ? ` · ${r.recebidos} recebidos` : ''}.`, 4500); S._rf.u = u; render(); } catch (e) { erro(e); ev.currentTarget.disabled = false; } };
    } catch (e) { res.innerHTML = `<div class="aviso laranja" style="margin:0">${ic('info')}<div>${esc(e.message || String(e))}</div></div>`; } };
  const lojaPeloNome = (n) => { const l = /filial|pouso|\bpa\b/i.test(n) ? 'pa' : /matriz|itanhandu|\bita\b/i.test(n) ? 'ita' : ''; return S.unidades.some((u) => u.id === l) ? l : ''; };
  document.getElementById('rci-u').onchange = go;
  document.getElementById('rci-arq').onchange = () => { const f = document.getElementById('rci-arq').files[0], l = f && lojaPeloNome(f.name); if (l) document.getElementById('rci-u').value = l; go(); };
}
const ROTAS = { historico: vHistorico, recados: vRecados, orcamentos: vOrcamentos, conta: vContaCliente, receber: vReceber, contas: vContasPagar, estoque: () => vEstoque(false), precos: vPrecos, uso: vUso, tarefas: vTarefas, sugestoes: vSugestoes, projecao: () => vEstoque(true), pedidos: vPedidos, transf: vTransf, nfs: vNfs, entregas: vEntregas, correcoes: vCorrecoes, painel: vPainel, lancar: vLancar, fechamento: vFechamento, metas: vMetas, avisos: vAvisos, vendas: () => { location.hash = '#/faturamento'; }, faturamento: () => { S._vt = 'faturado'; return vVendas(); }, liquidado: () => { S._vt = 'liquidado'; return vVendas(); }, formas: () => vFormas(), semfin: vSemFin, chat: vChat, inicio: vInicio, importar: vImportar, tabela: vTabela, geral: vGeral, pagar: vPagar, pessoas: vPessoas, backup: vBackup, minhasvendas: vMinhasVendas, meu: () => vMeu(S.me._sim ? S.me : undefined), ver: vVer };
/* Uso para o ranking: uma vez por tela por dia, e cada busca de preço diferente. Só a quantidade; o texto pesquisado não sai daqui.
   Administrador e "ver como" não contam. Nunca atrapalha a tela se falhar. */
const USO = { feito: new Set(), tm: 0 };
function contaUso(r) {
  const me = S.me; clearTimeout(USO.tm);
  if (!me || !me.ativo || me._sim || S.eu || (me.is_admin && !me.soLeitura) || r === 'uso' || r === 'inicio') return;
  const manda = (tipo, chave, marca) => { const k = [me.id, hojeISO(), tipo, marca].join('|'); if (USO.feito.has(k)) return; USO.feito.add(k); sb.rpc('registrar_uso', { p_tipo: tipo, p_chave: chave }).then(() => {}, () => {}); };
  manda('tela', r, r);
  const b = r === 'precos' && S._pr ? semAcento(S._pr.busca).trim() : '';
  if (b.length >= 3) USO.tm = setTimeout(() => manda('preco', '', b), 1500); // espera terminar de digitar
}
async function render() {
  if (S.recuperando) return vLogin('recuperar');
  if (!S.session) return vLogin();
  if (!S.me) { $app.innerHTML = '<div class="carregando">Carregando…</div>'; return; }
  if (precisaCadastro()) return vCompletar();
  let r = (location.hash.replace(/^#\/?/, '') || '').split('?')[0];
  const ok = menu().map((x) => x[0]); if (S.me.is_admin) ok.push('ver', 'importar', 'semfin'); if (S.me.soLeitura) ROTAS_ESCRITA.forEach((x) => ok.splice(ok.indexOf(x) >>> 0, ok.includes(x) ? 1 : 0));
  if (!ok.includes(r)) { r = rotaPadrao(); if (r !== 'sem-acesso' && location.hash !== '#/' + r) { history.replaceState(null, '', '#/' + r); } }
  if (r === 'sem-acesso') { $app.innerHTML = `<div class="login-form" style="min-height:100vh"><div class="box card pad" style="text-align:center"><img src="logo.png" alt=""><h1 style="font-size:26px">Acesso ainda não liberado</h1><p style="color:var(--suave)">Seu login existe, mas o administrador ainda não definiu o seu perfil. Fale com ele.</p><button class="btn sec" id="sair">Sair</button></div></div>`; document.getElementById('sair').onclick = () => sb.auth.signOut(); return; }
  try { await ROTAS[r](); } catch (e) { erro(e); $app.querySelector('.wrap') || ($app.innerHTML = `<div class="carregando">Não foi possível carregar. ${esc(e.message || e)}<br><br><button class="btn" onclick="location.reload()">Tentar de novo</button></div>`); }
  contaUso(r);
}
async function carregarMe() {
  const { data, error } = await sb.from('pessoas').select('*').eq('auth_id', S.session.user.id).maybeSingle();
  if (error) { erro(error); return; }
  if (!data || !data.ativo) { S.me = { id: S.session.user.id, nome: '', ativo: false }; } else S.me = data;
  if (S.me.is_leitura && !S.me.is_admin) { S.me.is_admin = true; S.me.soLeitura = true; }
  if (S.me.ativo) [S.me._ent, S.me._cta, S.me._cor, S.me._nf] = await Promise.all([q(sb.rpc('entrega_papel')).catch(() => null), q(sb.rpc('conta_pode')).catch(() => false), q(sb.rpc('correcoes_pode')).catch(() => false), q(sb.rpc('nf_papel')).catch(() => null)]); // telas Correções e NFs para precificar
  if (S.me.ativo) sb.rpc('registrar_acesso').then(() => {}, () => {}); // histórico: entrou no sistema
  S.aniv = S.me.ativo ? await q(sb.rpc('aniversariantes', { p_dias: 7 })).catch(() => []) : [];
}
/* Aniversários: faixa no topo de qualquer tela no dia (fecha com X e não volta no mesmo dia) */
const dataCurta = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
function faixaAniversario() {
  const hoje = (S.aniv || []).filter((a) => a.hoje); if (!hoje.length) return '';
  const chave = 'aniv-' + hoje[0].dia + '-' + hoje.map((a) => a.pessoa).join(','); try { if (localStorage.getItem('aniv-visto') === chave) return ''; } catch (e) {}
  const eu = hoje.find((a) => a.pessoa === S.me.id), outros = hoje.filter((a) => a.pessoa !== S.me.id);
  const nomes = outros.map((a) => `<b>${esc(a.nome)}</b>${a.unidade ? ` (${curtoUnid(a.unidade)})` : ''}`);
  const lista = nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] : nomes[0];
  const txt = eu ? `<b>Feliz aniversário, ${esc(S.me.nome.split(' ')[0])}!</b> Toda a equipe da Rede do Campo deseja um dia incrível pra você.${outros.length ? ` Hoje também é aniversário de ${lista}.` : ''}`
    : `Hoje é aniversário de ${lista}! Não esqueça de dar os parabéns.`;
  return `<div class="aniv-faixa nao-print" data-aniv="${esc(chave)}"><span class="aniv-ico" aria-hidden="true">${eu ? '🎉' : '🎂'}</span><div style="flex:1">${txt}</div><button class="icon-btn" data-aniv-x aria-label="Fechar aviso de aniversário">✕</button></div>`;
}
function cardProxAniversarios() {
  const prox = (S.aniv || []).filter((a) => !a.hoje); if (!prox.length) return '';
  return `<div class="card pad" style="margin-bottom:18px"><h2 style="font-size:21px;margin-bottom:6px">🎂 Próximos aniversários</h2><small style="color:var(--suave)">Nos próximos 7 dias. No dia, a pessoa recebe um e-mail de parabéns às 8h e todo mundo vê o aviso no sistema.</small>
<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">${prox.map((a) => `<span class="chip sol">${dataCurta(a.dia)} · ${esc(a.nome)}${a.unidade ? ' · ' + curtoUnid(a.unidade) : ''}</span>`).join('')}</div></div>`;
}
/* ---------------- Sininho: cada um recebe só o que é da sua área (calculado no banco: minhas_notificacoes) ---------------- */
async function buscaSino(forca) {
  if (!S.session || !S.me || !S.me.ativo) return;
  if (!forca && S._sinoEm && Date.now() - S._sinoEm < 60000) return;
  S._sinoEm = Date.now(); const de = S.me.id;
  try { const r = await q(sb.rpc('minhas_notificacoes')); if (!S.me || S.me.id !== de || !r || !r.itens) return; S.sino = r; S._sinoDe = de; pintaSino(); } catch (e) { console.warn('sininho', e); }
}
function pintaSino() {
  const n = S.sino && S.me && S._sinoDe === S.me.id ? S.sino.novas : 0;
  $app.querySelectorAll('.sino-n').forEach((i) => { i.hidden = !n; i.textContent = n > 9 ? '9+' : n; });
  $app.querySelectorAll('[data-sino]').forEach((b) => b.setAttribute('aria-label', n ? `Notificações: ${n} nova${n > 1 ? 's' : ''}` : 'Notificações'));
}
function ligaSino() { $app.querySelectorAll('[data-sino]').forEach((b) => (b.onclick = abreSino)); pintaSino(); buscaSino(); }
function quandoSino(em) { const d = new Date(em), dia = d.toLocaleDateString('sv-SE'), h = hojeISO();
  return dia === h ? 'hoje' : dia === addDiaISO(h, -1) ? 'ontem' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); }
async function abreSino() {
  const velho = document.querySelector('.sino-fundo'); if (velho) { velho.remove(); return; }
  const w = document.createElement('div'); w.className = 'sino-fundo nao-print';
  const fecha = () => { w.remove(); document.removeEventListener('keydown', tecla); window.removeEventListener('hashchange', fecha); }; const tecla = (e) => { if (e.key === 'Escape') fecha(); };
  w.innerHTML = '<div class="sino-cx" role="dialog" aria-label="Notificações"><div class="sino-cab"><h2>Notificações</h2><button class="icon-btn" data-x aria-label="Fechar">✕</button></div><div class="sino-l"><p class="vazio">Carregando…</p></div></div>';
  document.body.appendChild(w); document.addEventListener('keydown', tecla); window.addEventListener('hashchange', fecha);
  w.onclick = (e) => { if (e.target === w) fecha(); }; w.querySelector('[data-x]').onclick = fecha;
  await buscaSino(true); if (!w.isConnected) return;
  const its = (S.sino && S._sinoDe === S.me.id && S.sino.itens) || [];
  const rotas = menu().map((x) => x[0]);
  const lin = (n, i) => { const vai = n.rota && rotas.includes(n.rota);
    return `<${vai ? 'button type="button"' : 'div'} class="sino-i${n.nova ? ' nova' : ''}${n.alerta ? ' al' : ''}" ${vai ? `data-n="${i}"` : ''}><span class="si">${ic(n.ico || 'bell', 18)}</span><span class="st"><b>${esc(n.t)}</b>${n.d ? `<span>${msgHTML(n.d)}</span>` : ''}<small>${quandoSino(n.em)}</small></span></${vai ? 'button' : 'div'}>${sinoPedido(n)}`; };
  const idx = its.map((n, i) => [n, i]), nov = idx.filter(([n]) => n.nova), ant = idx.filter(([n]) => !n.nova);
  w.querySelector('.sino-l').innerHTML = its.length ? (nov.length ? `<div class="sino-g">Novas</div>${nov.map(([n, i]) => lin(n, i)).join('')}` : '') + (ant.length ? `<div class="sino-g">Anteriores</div>${ant.map(([n, i]) => lin(n, i)).join('')}` : '')
    : '<p class="vazio">Nenhuma notificação por enquanto.</p>';
  ligaSinoPedido(w);
  w.querySelectorAll('[data-n]').forEach((b) => (b.onclick = () => { const n = its[+b.dataset.n]; fecha();
    if (n.mes) { S.mes = n.mes; try { localStorage.setItem('mes', n.mes); } catch (e) {} }
    if (n.per && n.rota === 'contas') S._cpf = { u: '', per: n.per, cat: '', busca: '', aba: 'abertos', mais: 0 };
    if (n.per && n.rota === 'receber') S._rf = { u: '', per: n.per, vend: '', busca: '', aba: 'abertos', mais: 0 };
    if (n.rota === 'estoque' && n.per) S._es = { u: '', meses: 4, base: 'ano', ver: n.per, por: 'fabricante', grupo: '', fab: '', busca: '', mais: 0, fora: new Set(), ab: new Set() };
    if (location.hash === '#/' + n.rota) render(); else location.hash = '#/' + n.rota; }));
  if (nov.length) { try { await q(sb.rpc('marcar_notificacoes_vistas')); if (S.sino) S.sino.novas = 0; pintaSino(); } catch (e) { console.warn('sininho', e); } }
}
setInterval(() => { if (!document.hidden) buscaSino(); }, 300000);
setInterval(atualizaLojasDia, 180000); document.addEventListener('visibilitychange', atualizaLojasDia);
document.addEventListener('visibilitychange', () => { if (!document.hidden) buscaSino(); });

/* ---------------- Quem está online ----------------
   Com o sistema aberto na frente, manda um sinal por minuto; o banco devolve quem deu sinal nos últimos 2 minutos e meio.
   Guarda só o último sinal de cada pessoa, sem histórico. */
const caixaOnline = () => `<div class="onl nao-print" id="onl">${listaOnline()}</div>`;
function listaOnline() {
  const l = S._onl || []; if (!l.length) return '';
  const pri = (n) => String(n || '').trim().split(' ')[0], cont = {}; l.forEach((p) => { cont[pri(p.nome)] = (cont[pri(p.nome)] || 0) + 1; });
  return `<small>Online agora</small>${l.map((p) => `<span title="${esc(p.nome)}${p.unidade ? ' · ' + esc(curtoUnid(p.unidade)) : ''}"><i aria-hidden="true"></i>${esc(cont[pri(p.nome)] > 1 ? p.nome : pri(p.nome))}${p.eu ? ' (você)' : ''}</span>`).join('')}`;
}
async function sinalOnline() {
  if (document.hidden || !S.session || !S.me || !S.me.ativo || Date.now() - (S._onlEm || 0) < 20000) return;
  S._onlEm = Date.now();
  try { S._onl = await q(sb.rpc('presenca_online')) || []; } catch (e) { S._onl = []; }
  const c = document.getElementById('onl'); if (c) c.innerHTML = listaOnline();
}
setInterval(sinalOnline, 60000); document.addEventListener('visibilitychange', sinalOnline);

async function boot() {
  const { data } = await sb.auth.getSession(); S.session = data.session;
  if (S.session) await carregarMe();
  render();
}
sb.auth.onAuthStateChange(async (ev, session) => {
  if (ev === 'PASSWORD_RECOVERY') { S.session = session; S.recuperando = true; render(); return; }
  if (ev === 'USER_UPDATED') S.recuperando = false;
  const mudou = (session && session.user.id) !== (S.session && S.session.user.id);
  S.session = session;
  if (!session) { S.me = null; render(); return; }
  if (mudou || !S.me) { await carregarMe(); render(); }
});
window.addEventListener('hashchange', () => { window.scrollTo(0, 0); if (S.session && S.me) render(); });
boot();
})();
