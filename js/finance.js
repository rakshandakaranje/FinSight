/* =====================================================================
   FinSight — Financial Management modules
   ---------------------------------------------------------------------
   Adds three sections to the existing TVM application:
     B. Estimation of Cost of Capital  (ke, kp, kdb, kda, wacc)
     C. Capital Budgeting              (pbp, arr, dpp, npv, pi, irr)
     D. Working Capital Estimation     (ihp, dcp, cpp, oc, wcr)
   Everything lives inside this IIFE so nothing collides with the TVM
   script's globals. Every element ID starts with its calculator prefix.
   ===================================================================== */
(function(){
'use strict';

const L = String.raw;                        // LaTeX-friendly template tag
const $ = id => document.getElementById(id);

/* =====================================================================
   1. FORMATTING HELPERS
   ===================================================================== */
const NF = {};
const nf  = d => NF[d] || (NF[d] = new Intl.NumberFormat('en-IN', {minimumFractionDigits:d, maximumFractionDigits:d}));
const nfg = new Intl.NumberFormat('en-IN', {maximumFractionDigits:4});

/** Round half away from zero; never returns -0. */
function rnd(n, d){
  const f = Math.pow(10, d);
  const r = Math.round(Math.abs(n) * f + 1e-7) / f;
  return r === 0 ? 0 : (n < 0 ? -r : r);
}
const num = (n, d=2) => nf(d).format(rnd(n, d));
const gen = n => nfg.format(rnd(n, 4));
function rs(n, d=2){ const r = rnd(n, d); return (r < 0 ? '−₹ ' : '₹ ') + nf(d).format(Math.abs(r)); }
const pct = (n, d=2) => num(n, d) + '%';
function esc(s){ return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
const lc = s => s.charAt(0).toLowerCase() + s.slice(1);

/** LaTeX number for substitutions: negatives wrapped in brackets. d omitted = up to 4 dp, trimmed. */
function T(n, d){
  const dd = d === undefined ? 4 : d;
  const r = rnd(n, dd);
  const s = (d === undefined ? nfg : nf(d)).format(Math.abs(r)).replace(/,/g, '{,}');
  return r < 0 ? '(-' + s + ')' : s;
}
/** LaTeX number for results (after "="): plain leading minus. */
function R(n, d){
  const dd = d === undefined ? 4 : d;
  const r = rnd(n, dd);
  const s = (d === undefined ? nfg : nf(d)).format(Math.abs(r)).replace(/,/g, '{,}');
  return r < 0 ? '-' + s : s;
}
function tex(s, display){
  if(typeof katex === 'undefined') return '<code>' + esc(s) + '</code>';
  try { return katex.renderToString(s, {throwOnError:false, displayMode:!!display, strict:'ignore'}); }
  catch(e){ return '<code>' + esc(s) + '</code>'; }
}

/** Years → "3 years 4.8 months" */
function ym(p){
  let y = Math.floor(p + 1e-9);
  let m = rnd((p - y) * 12, 2);
  if(m >= 12){ y += 1; m = 0; }
  const ys = y + (y === 1 ? ' year' : ' years');
  if(m === 0) return ys;
  return ys + ' ' + nfg.format(m) + (m === 1 ? ' month' : ' months');
}

/* =====================================================================
   2. VALIDATION
   ===================================================================== */
function setErr(id, msg){
  const e = $(id + '-err'); if(e) e.textContent = msg || '';
  const i = $(id);          if(i) i.classList.toggle('invalid', !!msg);
}
/**
 * Validator. In "show" mode errors are written below the fields; in silent
 * mode (live preview while the user is still typing) they are not, but valid
 * fields still clear stale errors.
 */
class V {
  constructor(show){ this.show = show; this.ok = true; }
  fail(id, msg){ this.ok = false; if(this.show) setErr(id, msg); return NaN; }
  num(id, o = {}){
    const {label='This field', min=null, minEx=false, max=null, maxEx=false, optional=false, int=false} = o;
    const el = $(id);
    if(!el) return this.fail(id, '');
    const raw = el.value.trim();
    if(raw === ''){
      if(optional){ setErr(id, ''); return null; }
      return this.fail(id, label + ' is required.');
    }
    const v = Number(raw);
    if(!Number.isFinite(v)) return this.fail(id, 'Enter a valid number.');
    if(int && !Number.isInteger(v)) return this.fail(id, label + ' must be a whole number.');
    if(min !== null && (minEx ? v <= min : v < min))
      return this.fail(id, label + ' must be ' + (minEx ? 'greater than ' : 'at least ') + min + '.');
    if(max !== null && (maxEx ? v >= max : v > max))
      return this.fail(id, label + ' must be ' + (maxEx ? 'less than ' : 'at most ') + max + '.');
    setErr(id, '');
    return v;
  }
}
const bad = (...xs) => xs.some(x => typeof x === 'number' && Number.isNaN(x));

/* =====================================================================
   3. HTML BUILDERS
   ===================================================================== */
const ICON = {
  book:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  edit:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  list:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="9" y1="6" x2="20" y2="6"/><line x1="9" y1="12" x2="20" y2="12"/><line x1="9" y1="18" x2="20" y2="18"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/></svg>',
  table:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/></svg>',
  calc:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="11" x2="8" y2="11"/><line x1="12" y1="11" x2="12" y2="11"/><line x1="16" y1="11" x2="16" y2="11"/><line x1="8" y1="15" x2="8" y2="15"/><line x1="12" y1="15" x2="12" y2="15"/><line x1="16" y1="15" x2="16" y2="18"/><line x1="8" y1="18" x2="12" y2="18"/></svg>'
};

/** Numeric input field. unit: '₹' | '%' | other suffix text (e.g. 'days'). */
function fld(id, label, o = {}){
  const {unit=null, help='', ph='', hidden=false, val=''} = o;
  let cls = '', pre = '', suf = '';
  if(unit === '₹'){ cls = 'money'; pre = '<span class="adorn">₹</span>'; }
  else if(unit === '%'){ cls = 'percent'; suf = '<span class="adorn suffix">%</span>'; }
  else if(unit){ cls = 'fm-unit'; suf = `<span class="adorn suffix">${unit}</span>`; }
  return `<div class="field${hidden ? ' hidden' : ''}" id="${id}-field">
    <label for="${id}">${label}</label>
    <div class="input-wrap ${cls}">${pre}<input type="number" id="${id}" step="any" placeholder="${ph}" value="${val}">${suf}</div>
    ${help ? `<small class="fm-help">${help}</small>` : ''}
    <span class="err" id="${id}-err"></span>
  </div>`;
}
function sel(id, label, opts, o = {}){
  return `<div class="field${o.hidden ? ' hidden' : ''}" id="${id}-field">
    <label for="${id}">${label}</label>
    <select id="${id}">${opts.map(([v, t]) => `<option value="${v}"${v === o.value ? ' selected' : ''}>${t}</option>`).join('')}</select>
    ${o.help ? `<small class="fm-help">${o.help}</small>` : ''}
  </div>`;
}
function seg(name, label, opts, checked){
  return `<div class="field fm-seg-field" id="${name}-field">
    <label>${label}</label>
    <div class="segmented fm-segmented">${opts.map(([v, t]) =>
      `<label class="segmented-option"><input type="radio" name="${name}" value="${v}"${v === checked ? ' checked' : ''}><span>${t}</span></label>`).join('')}
    </div>
  </div>`;
}
const radio = name => { const c = document.querySelector(`input[name="${name}"]:checked`); return c ? c.value : null; };
function show(id, on){ const e = $(id); if(e) e.classList.toggle('hidden', !on); }
function setLabel(id, text){ const l = document.querySelector(`label[for="${id}"]`); if(l) l.textContent = text; }
function setv(id, val){ const e = $(id); if(e) e.value = (val === null || val === undefined) ? '' : val; }
function setRadio(name, val){ const r = document.querySelector(`input[name="${name}"][value="${val}"]`); if(r) r.checked = true; }
const sub = (title, body, id) => `<div class="fm-subcard"${id ? ` id="${id}"` : ''}><div class="fm-subcard-title">${title}</div>${body}</div>`;
const dfPrecField = px => sel(px + '-dfprec', 'Discount factor precision',
  [['3','3 decimals (as in PV tables, e.g. 0.909)'], ['4','4 decimals (e.g. 0.9091)'], ['x','Exact (no rounding)']],
  {value:'3', help:'Textbook answers use DFs rounded to 3 decimals.'});
const daysField = px => sel(px + '-days', 'Days in a year', [['365','365 days'], ['360','360 days']],
  {value:'365', help:'Use whichever convention your question / professor follows.'});

/* =====================================================================
   4. RESULT RENDERING
   ===================================================================== */
function stepHTML(s){
  if(s.h) return `<li class="fm-step-h">${s.h}</li>`;
  return `<li><div>
    <div class="fm-step-label">${s.t || ''}</div>
    ${s.tex ? `<div class="fm-step-math">${tex(s.tex, true)}</div>` : ''}
    ${s.html ? `<div class="fm-step-text">${s.html}</div>` : ''}
  </div></li>`;
}
function tableHTML(t){
  const rows = t.rows.map(row => {
    if(row.sec) return `<tr class="fm-sec-row"><td colspan="${t.head.length}">${row.sec}</td></tr>`;
    const cells = Array.isArray(row) ? row : row.cells;
    const cls = Array.isArray(row) ? '' : (row.cls || '');
    return `<tr class="${cls}">${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
  }).join('');
  return `<div class="panel fm-block">
    <div class="panel-title"><span class="icon-badge">${ICON.table}</span>${t.title}</div>
    ${t.note ? `<p class="fm-table-note">${t.note}</p>` : ''}
    <div class="table-wrap fm-table${t.leftFirst ? ' fm-left-first' : ''}${t.leftCols ? ' fm-left-' + t.leftCols : ''}">
      <table><thead><tr>${t.head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    </div>
  </div>`;
}
function decisionHTML(d){
  const tag = d.tag || {accept:'Accept', reject:'Reject', indiff:'Indifferent', info:'Note'}[d.kind];
  return `<div class="fm-decision ${d.kind}"><span class="tag">${tag}</span><span>${d.text}</span></div>`;
}
function renderResult(r){
  const alerts = (r.alerts || []).map(a => `<div class="fm-alert ${a.kind}">${a.html}</div>`).join('');
  const tiles = (r.tiles && r.tiles.length) ? `<div class="summary-row">${r.tiles.map(t =>
      `<div class="result-tile${t.hl ? ' highlight' : ''}"><div class="label">${t.label}</div><div class="value">${t.value}</div>${t.sub ? `<div class="fm-tile-sub">${t.sub}</div>` : ''}</div>`).join('')}</div>` : '';
  const dec = r.decision ? decisionHTML(r.decision) : '';
  const results = `<div class="panel fm-block fm-results"><div class="panel-title"><span class="icon-badge">${ICON.check}</span>${r.resultsTitle || 'Results'}</div>${alerts}${tiles}${dec}</div>`;
  const tables = (r.tables || []).map(tableHTML).join('');
  const steps = (r.steps && r.steps.length) ? `<div class="panel fm-block"><div class="panel-title"><span class="icon-badge">${ICON.list}</span>Step-by-step working</div><ol class="fm-steps">${r.steps.map(stepHTML).join('')}</ol></div>` : '';
  const meaning = r.meaning ? `<div class="panel fm-block explain-panel"><div class="panel-title">💡 What this result means</div><div class="explain-simple fm-meaning">${r.meaning}</div></div>` : '';
  return r.tablesFirst ? tables + results + steps + meaning : results + tables + steps + meaning;
}
const EMPTY_MSG = 'Enter the values above and click <strong>Calculate</strong> — or click <strong>Load example</strong> to see a worked problem.';
const emptyOut = msg => `<div class="panel fm-block"><div class="empty-state fm-empty">${ICON.calc}<p>${msg}</p></div></div>`;

/** Formula header + "formula guide" table. rows: [symbolTeX, meaning, whatToEnter] */
function setFormula(id, latex, note, rows){
  const f = $(id + '-formula'); if(f) f.innerHTML = tex(latex, true);
  const n = $(id + '-formula-note'); if(n) n.innerHTML = note || '';
  const g = $(id + '-guide');
  if(g) g.innerHTML = `<div class="table-wrap fm-table fm-guide-table"><table>
    <thead><tr><th>Symbol</th><th>Meaning</th><th>What to enter</th></tr></thead>
    <tbody>${rows.map(([s, m, e]) => `<tr><td>${tex(s, false)}</td><td>${m}</td><td>${e}</td></tr>`).join('')}</tbody>
  </table></div>`;
}

/* =====================================================================
   5. DISCOUNTING HELPERS
   ===================================================================== */
const precDigits = p => p === 'x' ? 6 : +p;
function dfAt(r, t, prec){ const x = 1 / Math.pow(1 + r / 100, t); return prec === 'x' ? x : rnd(x, +prec); }
function pvafAt(r, n, prec){ const i = r / 100; const x = i === 0 ? n : (1 - Math.pow(1 + i, -n)) / i; return prec === 'x' ? x : rnd(x, +prec); }
/** Rows of a discounting table. cf = CashFlows.read() result. */
function discountRows(cf, r, prec, dfs){
  const rows = cf.flows.map((c, i) => {
    const t = i + 1, df = dfs ? dfs[i] : dfAt(r, t, prec);
    return {t, label:String(t), cf:c, df, pv:c * df};
  });
  if(cf.term){
    const t = cf.n, df = dfs ? dfs[t - 1] : dfAt(r, t, prec);
    rows.push({t, label:t + ' (Scrap)', cf:cf.term, df, pv:cf.term * df, scrap:true});
  }
  return rows;
}
function npvExact(flows, term, inv, rPct){
  const r = rPct / 100; let s = -inv;
  flows.forEach((c, i) => { s += c / Math.pow(1 + r, i + 1); });
  if(term) s += term / Math.pow(1 + r, flows.length);
  return s;
}
/** Exact IRR (%) by scanning for a sign change then bisecting. null if none found. */
function exactIRR(flows, term, inv){
  const f = r => npvExact(flows, term, inv, r);
  const grid = [];
  for(let r = 0; r <= 1000; r += 0.5) grid.push(r);
  for(let r = -0.5; r >= -95; r -= 0.5) grid.push(r);
  let lo = null, hi = null, prev = 0, fprev = f(0);
  if(Math.abs(fprev) < 1e-9) return 0;
  for(let k = 1; k < grid.length; k++){
    const r = grid[k];
    if(r === -0.5){ prev = 0; fprev = f(0); }
    const fr = f(r);
    if(fprev * fr <= 0){ lo = prev; hi = r; break; }
    prev = r; fprev = fr;
  }
  if(lo === null) return null;
  let a = Math.min(lo, hi), b = Math.max(lo, hi), fa = f(a);
  for(let k = 0; k < 200; k++){
    const m = (a + b) / 2, fm = f(m);
    if(fa * fm <= 0) b = m; else { a = m; fa = fm; }
  }
  return (a + b) / 2;
}
const sum = a => a.reduce((s, x) => s + x, 0);
/** Accept / reject / indifferent on a value compared with a benchmark. */
function judge(x, bench, dp){ const a = rnd(x, dp), b = rnd(bench, dp); return a > b ? 'accept' : a < b ? 'reject' : 'indiff'; }

/* =====================================================================
   6. DYNAMIC CASH-FLOW WIDGET (even / uneven, year count, add/remove)
   ===================================================================== */
const YEAR_CHOICES = [3, 4, 5, 6, 7, 8, 10];
class CashFlows {
  /**
   * opts.flow       label for the amounts ("Cash inflow", "Profit after tax")
   * opts.fixed      'uneven' to hide the even/uneven choice
   * opts.evenYears  false: even mode needs no year count (Payback even method)
   * opts.terminal   show an optional scrap / salvage value at end of the final year
   * opts.defType    default cash-flow type
   * opts.evenPos    annual amount in even mode must be > 0
   */
  constructor(p, o){
    this.p = p;
    this.o = Object.assign({flow:'Cash inflow', fixed:null, evenYears:true, terminal:false, defType:'uneven', evenPos:false, def:5}, o);
  }
  html(){
    const p = this.p, o = this.o;
    const yearOpts = YEAR_CHOICES.map(y => `<option value="${y}"${y === o.def ? ' selected' : ''}>${y} years</option>`).join('')
      + '<option value="custom">Custom…</option>';
    return `<div class="fm-cfw" id="${p}-cfw">
      <div class="field-grid">
        ${o.fixed ? '' : seg(p + '-cftype', 'Step 1 · Cash-flow type', [['even','Even cash flows'], ['uneven','Uneven cash flows']], o.defType)}
        <div class="field" id="${p}-years-field">
          <label for="${p}-years">${o.fixed ? 'Number of years' : 'Step 2 · Number of years'}</label>
          <select id="${p}-years">${yearOpts}</select>
          <small class="fm-help">Input rows are generated for the selected duration.</small>
        </div>
        ${fld(p + '-ycustom', 'Custom number of years', {hidden:true, ph:'e.g. 12', help:'Whole number from 1 to 50.'})}
        ${fld(p + '-even', 'Annual ' + lc(o.flow) + ' (same every year)', {unit:'₹', hidden:true, ph:'30000'})}
        ${o.terminal ? fld(p + '-term', 'Scrap / salvage value at end (optional)', {unit:'₹', ph:'0',
            help:'Received at the end of the final year in addition to that year’s cash flow (include working-capital release here if given). Leave blank if none.'}) : ''}
      </div>
      <div class="fm-cf-note" id="${p}-note"></div>
      <div class="fm-cf-gridwrap hidden" id="${p}-gridwrap">
        <div class="fm-cf-head">
          <span id="${p}-gridtitle">Year-wise ${lc(o.flow)}s</span>
          <div class="fm-cf-btns">
            <button type="button" class="secondary fm-mini" data-cf="add">+ Add year</button>
            <button type="button" class="secondary fm-mini" data-cf="remove">− Remove year</button>
          </div>
        </div>
        <div id="${p}-rows"></div>
      </div>
    </div>`;
  }
  mount(onChange){
    this.cf = []; this.df = []; this.manual = false; this.evenOnly = false; this.onChange = onChange;
    const p = this.p, root = $(p + '-cfw');
    root.addEventListener('change', e => {
      if(e.target.id === p + '-years' || e.target.name === p + '-cftype') this.sync();
    });
    root.addEventListener('input', e => { if(e.target.id === p + '-ycustom') this.sync(); });
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-cf]'); if(!b) return;
      this.step(b.dataset.cf === 'add' ? 1 : -1);
      this.onChange();
    });
    this.sync();
  }
  get type(){ return this.o.fixed || radio(this.p + '-cftype') || 'uneven'; }
  get needYears(){ return !(this.type === 'even' && !this.o.evenYears); }
  years(){
    const s = $(this.p + '-years').value;
    if(s !== 'custom') return +s;
    const n = Number($(this.p + '-ycustom').value);
    return (Number.isInteger(n) && n >= 1 && n <= 50) ? n : null;
  }
  setYears(n){
    const s = $(this.p + '-years');
    if(YEAR_CHOICES.includes(n)){ s.value = String(n); }
    else { s.value = 'custom'; $(this.p + '-ycustom').value = n; }
  }
  step(d){
    const n = this.years() || this.o.def;
    this.setYears(Math.min(50, Math.max(1, n + d)));
    this.sync();
  }
  setManual(on){ if(this.manual !== on){ this.manual = on; this.sync(); } }
  setEvenOnly(on){
    if(this.evenOnly === on) return;
    this.evenOnly = on;
    const u = document.querySelector(`input[name="${this.p}-cftype"][value="uneven"]`);
    if(u){ u.disabled = on; if(on) setRadio(this.p + '-cftype', 'even'); }
    this.sync();
  }
  capture(){
    const n = this.rendered || 0;
    for(let i = 1; i <= n; i++){
      const c = $(`${this.p}-cf-${i}`), d = $(`${this.p}-df-${i}`);
      if(c) this.cf[i - 1] = c.value;
      if(d) this.df[i - 1] = d.value;
    }
  }
  sync(){
    this.capture();
    const p = this.p, even = this.type === 'even';
    const custom = $(p + '-years').value === 'custom';
    const need = this.needYears;
    show(p + '-years-field', need);
    show(p + '-ycustom-field', need && custom);
    show(p + '-even-field', even);
    const n = need ? this.years() : null;
    const grid = need && n && (!even || this.manual);
    show(p + '-gridwrap', !!grid);
    const note = $(p + '-note');
    if(need && custom && !n) note.textContent = 'Enter a custom number of years (1 – 50) to generate the input rows.';
    else if(even && need && n) note.textContent = `The annual amount will be applied automatically to each of Years 1 – ${n}.`;
    else note.textContent = '';
    if(!grid){ $(p + '-rows').innerHTML = ''; this.rendered = 0; return; }
    $(p + '-gridtitle').textContent = !even && this.manual ? `Year-wise ${lc(this.o.flow)}s and discount factors`
      : even ? 'Discount factors for each year' : `Year-wise ${lc(this.o.flow)}s`;
    const cols = (even ? 0 : 1) + (this.manual ? 1 : 0);
    const gtc = `grid-template-columns:84px repeat(${cols},minmax(0,1fr))`;
    let h = `<div class="fm-cf-tr fm-cf-th" style="${gtc}"><span>Year</span>${even ? '' : `<span>${this.o.flow} (₹)</span>`}${this.manual ? '<span>Discount factor (from table)</span>' : ''}</div>`;
    for(let i = 1; i <= n; i++){
      h += `<div class="fm-cf-tr" style="${gtc}"><span class="fm-cf-year">Year ${i}</span>`;
      if(!even) h += `<div class="fm-cf-cell"><div class="input-wrap money"><span class="adorn">₹</span><input type="number" step="any" id="${p}-cf-${i}" value="${esc(this.cf[i - 1] ?? '')}" placeholder="0" aria-label="Year ${i} ${this.o.flow}"></div><span class="err" id="${p}-cf-${i}-err"></span></div>`;
      if(this.manual) h += `<div class="fm-cf-cell"><div class="input-wrap"><input type="number" step="any" id="${p}-df-${i}" value="${esc(this.df[i - 1] ?? '')}" placeholder="e.g. 0.909" aria-label="Year ${i} discount factor"></div><span class="err" id="${p}-df-${i}-err"></span></div>`;
      h += '</div>';
    }
    $(p + '-rows').innerHTML = h;
    this.rendered = n;
  }
  /** Validate and return {type, n, flows[], amt, term, dfs[]|null} or null. */
  read(v){
    const p = this.p, o = this.o, even = this.type === 'even';
    let n = null;
    if(this.needYears){
      n = this.years();
      if(!n){ v.fail(p + '-ycustom', 'Enter a whole number of years from 1 to 50.'); return null; }
    }
    let amt = null, flows = null, ok = true;
    if(even){
      amt = v.num(p + '-even', {label:'Annual ' + lc(o.flow), min:o.evenPos ? 0 : null, minEx:true});
      if(bad(amt)) ok = false; else if(n) flows = Array(n).fill(amt);
    } else {
      flows = [];
      for(let i = 1; i <= n; i++){
        const x = v.num(`${p}-cf-${i}`, {label:`Year ${i} ${lc(o.flow)}`});
        if(bad(x)) ok = false;
        flows.push(x);
      }
    }
    let dfs = null;
    if(this.manual && n){
      dfs = [];
      for(let i = 1; i <= n; i++){
        const x = v.num(`${p}-df-${i}`, {label:`Year ${i} discount factor`, min:0, minEx:true, max:1});
        if(bad(x)) ok = false;
        dfs.push(x);
      }
    }
    let term = 0;
    if(o.terminal){ const t = v.num(p + '-term', {label:'Scrap value', optional:true}); if(bad(t)) ok = false; else term = t || 0; }
    return ok ? {type:this.type, n, flows, amt, term, dfs} : null;
  }
  /** Fill values (used by "Load example"). */
  set(s){
    if(s.type && !this.o.fixed) setRadio(this.p + '-cftype', s.type);
    if(s.n) this.setYears(s.n);
    this.cf = (s.flows || []).map(String); this.df = (s.dfs || []).map(String);
    this.rendered = 0;
    if(s.even !== undefined) setv(this.p + '-even', s.even);
    if(this.o.terminal) setv(this.p + '-term', s.term ?? '');
    this.sync();
  }
}

/* =====================================================================
   7. CALCULATOR REGISTRY & WIRING
   ===================================================================== */
const CALCS = {};
const ORDER = [];
function def(c){ CALCS[c.id] = c; ORDER.push(c.id); c.widgets = c.widgets || []; }

function run(c, showErr){
  const v = new V(showErr);
  let res;
  try { res = c.calc(v); }
  catch(e){ console.error(e); res = {alerts:[{kind:'error', html:'Unexpected error: ' + esc(e.message)}]}; }
  const out = $(c.id + '-out');
  if(!v.ok || !res){
    out.innerHTML = emptyOut(showErr ? 'Please correct the fields marked in red above, then click <strong>Calculate</strong>.' : EMPTY_MSG);
    return false;
  }
  out.innerHTML = renderResult(res);
  return true;
}
function refreshC(c){
  c.refresh();
  const sec = $('tab-' + c.id);
  sec.querySelectorAll('.hidden').forEach(h => {
    h.querySelectorAll('.err').forEach(e => { e.textContent = ''; });
    h.querySelectorAll('input.invalid').forEach(i => i.classList.remove('invalid'));
  });
}
function live(c){ run(c, $('tab-' + c.id).dataset.attempted === '1'); }

function frame(c){
  return `<div class="section-head">
      <div class="eyebrow">${c.group} · Calculator ${c.no}</div>
      <h2>${c.title}</h2>
      <p class="fm-intro">${c.intro}</p>
      <div class="formula" id="${c.id}-formula"></div>
      <span class="formula-note" id="${c.id}-formula-note"></span>
    </div>
    <div class="panel fm-guide-panel">
      <div class="panel-title"><span class="icon-badge">${ICON.book}</span>Formula guide — what each symbol means and what to enter</div>
      <div id="${c.id}-guide"></div>
      ${c.convention ? `<div class="fm-alert info fm-convention">${c.convention}</div>` : ''}
    </div>
    <div class="panel fm-block">
      <div class="panel-title"><span class="icon-badge">${ICON.edit}</span>Inputs</div>
      ${c.inputs()}
      <div class="actions">
        <button type="button" class="primary" data-action="calc">Calculate</button>
        <button type="button" class="secondary" data-action="reset">Reset</button>
        <button type="button" class="secondary" data-action="example">Load example</button>
      </div>
    </div>
    <div class="fm-output" id="${c.id}-out"></div>`;
}
function build(c){
  const sec = $('tab-' + c.id);
  sec.innerHTML = frame(c);
  sec.dataset.attempted = '';
  c.widgets.forEach(w => w.mount(() => live(c)));
  refreshC(c);
  $(c.id + '-out').innerHTML = emptyOut(EMPTY_MSG);
}
function wire(c){
  const sec = $('tab-' + c.id);
  sec.addEventListener('click', e => {
    const b = e.target.closest('[data-action]'); if(!b) return;
    const a = b.dataset.action;
    if(a === 'calc'){ sec.dataset.attempted = '1'; run(c, true); }
    else if(a === 'reset'){ build(c); }
    else if(a === 'example'){ const keep = c.exampleKey ? radio(c.exampleKey) : undefined; build(c); c.example(keep); refreshC(c); sec.dataset.attempted = '1'; run(c, true); }
  });
  sec.addEventListener('input', e => { if(e.target.matches('input[type="number"]')) live(c); });
  sec.addEventListener('change', e => {
    if(e.target.matches('select, input[type="radio"]')){ refreshC(c); live(c); }
  });
}

/* =====================================================================
   8. COST OF CAPITAL — shared input blocks and cores
   ===================================================================== */

/* ---------- Equity ---------- */
function equityInputs(px, known){
  const m = [['growth','Growth rate given'], ['nogrowth','Growth rate not given']];
  if(known) m.unshift(['known','Ke given in the question']);
  return `<div class="field-grid">
      ${seg(px + '-method', known ? 'Cost of equity' : 'Method', known ? m.map(([k, t]) => [k, k === 'known' ? t : 'Calculate — ' + lc(t)]) : m, known ? 'known' : 'growth')}
      ${sel(px + '-basis', 'Dividend given in the question is', [['d1','Expected / next year’s dividend (D1)'], ['d0','Current / just-paid dividend (D0)']],
          {value:'d1', help:'If D0 is given, D1 = D0 × (1 + g) is calculated for you.'})}
    </div>
    <div class="field-grid">
      ${fld(px + '-div', 'Expected dividend per share (D1)', {unit:'₹', ph:'2.50', help:'Dividend per share in rupees.'})}
      ${fld(px + '-price', 'Current market price per share (P0)', {unit:'₹', ph:'50', help:'If flotation cost is given, enter net proceeds per share (price − flotation cost).'})}
      ${fld(px + '-g', 'Growth rate (g)', {unit:'%', ph:'5', help:'Expected constant annual growth rate of dividends.'})}
      ${known ? fld(px + '-known', 'Cost of equity (Ke)', {unit:'%', ph:'15', hidden:true, help:'Use when the question states Ke directly.'}) : ''}
    </div>`;
}
function equityRefresh(px){
  const m = radio(px + '-method');
  const calc = m !== 'known';
  show(px + '-basis-field', m === 'growth');
  show(px + '-g-field', m === 'growth');
  show(px + '-div-field', calc);
  show(px + '-price-field', calc);
  show(px + '-known-field', !calc);
  const d0 = m === 'growth' && $(px + '-basis').value === 'd0';
  setLabel(px + '-div', m === 'nogrowth' ? 'Annual dividend per share (D)' : d0 ? 'Current dividend per share (D0)' : 'Expected dividend per share (D1)');
  return {m, d0};
}
function equityRead(v, px){
  const m = radio(px + '-method');
  if(m === 'known'){
    const k = v.num(px + '-known', {label:'Cost of equity', min:0, max:1000});
    if(bad(k)) return null;
    return {ke:k, known:true, steps:[{t:'Cost of equity is given in the question', tex:L`K_e=${R(k)}\%`}]};
  }
  const D = v.num(px + '-div', {label:'Dividend per share', min:0, minEx:true});
  const P = v.num(px + '-price', {label:'Market price', min:0, minEx:true});
  let g = 0;
  if(m === 'growth') g = v.num(px + '-g', {label:'Growth rate', min:-100, minEx:true, max:100, maxEx:true});
  if(bad(D, P, g)) return null;
  return keCore(m, $(px + '-basis').value, D, P, g);
}
function keCore(m, basis, D, P, g){
  const steps = [];
  if(m === 'nogrowth'){
    const ke = D / P * 100;
    steps.push({t:'Write the formula', tex:L`K_e=\dfrac{D}{P_0}\times100`});
    steps.push({t:'Substitute D = ' + rs(D) + ' and P₀ = ' + rs(P), tex:L`K_e=\dfrac{${T(D)}}{${T(P)}}\times100`});
    steps.push({t:'Simplify', tex:L`K_e=${R(D / P, 6)}\times100=${R(ke, 4)}\%`});
    return {ke, d1:D, P, g:0, yld:ke, m, steps};
  }
  let d1 = D;
  if(basis === 'd0'){
    d1 = D * (1 + g / 100);
    steps.push({t:'Convert the current dividend D₀ into the expected dividend D₁', tex:L`D_1=D_0(1+g)=${T(D)}\times(1+${T(g / 100)})=${R(d1, 4)}`});
  }
  const y = d1 / P * 100, ke = y + g;
  steps.push({t:'Write the formula', tex:L`K_e=\left(\dfrac{D_1}{P_0}\right)\times100+g`});
  steps.push({t:'Substitute D₁ = ₹ ' + gen(d1) + ', P₀ = ₹ ' + gen(P) + ', g = ' + gen(g) + '%', tex:L`K_e=\left(\dfrac{${T(d1)}}{${T(P)}}\right)\times100+${T(g)}`});
  steps.push({t:'Dividend yield', tex:L`\dfrac{${T(d1)}}{${T(P)}}\times100=${R(y, 4)}\%`});
  steps.push({t:'Add the growth rate', tex:L`K_e=${R(y, 4)}\%+${T(g)}\%=${R(ke, 4)}\%`});
  return {ke, d1, P, g, yld:y, m, d0:basis === 'd0' ? D : null, steps};
}

/* ---------- Preference ---------- */
function prefInputs(px, known){
  const m = [['calc','Calculate dividend from face value × rate'], ['direct','Annual dividend given directly']];
  if(known) m.unshift(['known','Kp given in the question']);
  return `<div class="field-grid">${seg(px + '-mode', known ? 'Cost of preference capital' : 'Annual preference dividend', known ? [m[0], ['calc','Calculate — dividend = face value × rate'], ['direct','Calculate — dividend given directly']] : m, known ? 'known' : 'calc')}</div>
    <div class="field-grid">
      ${fld(px + '-fv', 'Face value per share', {unit:'₹', ph:'100', help:'Nominal / par value of one preference share.'})}
      ${fld(px + '-rate', 'Preference dividend rate', {unit:'%', ph:'12', help:'Fixed dividend rate stated on the share, e.g. “12% preference shares”.'})}
      ${fld(px + '-dp', 'Annual preference dividend per share (Dp)', {unit:'₹', ph:'12', hidden:true, help:'Use when the question gives the dividend amount directly.'})}
      ${fld(px + '-np', 'Net proceeds per share (NP)', {unit:'₹', ph:'96', help:'Issue price − flotation / issue costs, per share.'})}
      ${known ? fld(px + '-known', 'Cost of preference capital (Kp)', {unit:'%', ph:'12', hidden:true}) : ''}
    </div>`;
}
function prefRefresh(px){
  const m = radio(px + '-mode');
  show(px + '-fv-field', m === 'calc');
  show(px + '-rate-field', m === 'calc');
  show(px + '-dp-field', m === 'direct');
  show(px + '-np-field', m !== 'known');
  show(px + '-known-field', m === 'known');
  return m;
}
function prefRead(v, px){
  const m = radio(px + '-mode');
  if(m === 'known'){
    const k = v.num(px + '-known', {label:'Cost of preference capital', min:0, max:1000});
    if(bad(k)) return null;
    return {kp:k, known:true, steps:[{t:'Cost of preference capital is given in the question', tex:L`K_p=${R(k)}\%`}]};
  }
  let FV = null, rate = null, Dp = null;
  if(m === 'calc'){
    FV = v.num(px + '-fv', {label:'Face value', min:0, minEx:true});
    rate = v.num(px + '-rate', {label:'Dividend rate', min:0, minEx:true, max:100});
  } else {
    Dp = v.num(px + '-dp', {label:'Annual preference dividend', min:0, minEx:true});
  }
  const NP = v.num(px + '-np', {label:'Net proceeds', min:0, minEx:true});
  if(bad(FV, rate, Dp, NP)) return null;
  return kpCore(m, FV, rate, Dp, NP);
}
function kpCore(m, FV, rate, Dp, NP){
  const steps = [];
  if(m === 'calc'){
    Dp = FV * rate / 100;
    steps.push({t:'Annual preference dividend from face value and dividend rate', tex:L`D_p=\dfrac{FV\times\text{Rate}}{100}=\dfrac{${T(FV)}\times${T(rate)}}{100}=${R(Dp, 4)}`});
  } else {
    steps.push({t:'Annual preference dividend is given', tex:L`D_p=${R(Dp)}`});
  }
  const kp = Dp / NP * 100;
  steps.push({t:'Write the formula', tex:L`K_p=\dfrac{D_p}{NP}\times100`});
  steps.push({t:'Substitute and simplify', tex:L`K_p=\dfrac{${T(Dp)}}{${T(NP)}}\times100=${R(Dp / NP, 6)}\times100=${R(kp, 4)}\%`});
  return {kp, Dp, NP, FV, rate, m, steps};
}

/* ---------- Debt ---------- */
function debtInputs(px, o = {}){
  const m = [['direct','Annual interest given'], ['fv','Face value × coupon rate']];
  if(o.known) m.push(['known','Kd (before tax) given directly']);
  return `<div class="field-grid">${seg(px + '-imode', 'Annual interest', m, 'direct')}</div>
    <div class="field-grid">
      ${fld(px + '-int', 'Annual interest (I)', {unit:'₹', ph:'10', help:'Interest per debenture (or total interest — but then enter total net proceeds too).'})}
      ${fld(px + '-fv', 'Face value per debenture', {unit:'₹', ph:'100', hidden:true})}
      ${fld(px + '-coupon', 'Coupon / interest rate', {unit:'%', ph:'10', hidden:true, help:'e.g. “10% debentures” → 10.'})}
      ${fld(px + '-np', 'Net proceeds (NP)', {unit:'₹', ph:'95', help:'Issue price − flotation costs, on the same basis as the interest.'})}
      ${o.known ? fld(px + '-known', 'Before-tax cost of debt (Kd)', {unit:'%', ph:'10', hidden:true}) : ''}
      ${o.tax ? fld(px + '-tax', 'Corporate tax rate (T)', {unit:'%', ph:'30', help:'Between 0% and 100%.'}) : ''}
    </div>`;
}
function debtRefresh(px){
  const m = radio(px + '-imode');
  show(px + '-int-field', m === 'direct');
  show(px + '-fv-field', m === 'fv');
  show(px + '-coupon-field', m === 'fv');
  show(px + '-np-field', m !== 'known');
  show(px + '-known-field', m === 'known');
  return m;
}
function debtRead(v, px, tax){
  const m = radio(px + '-imode');
  if(m === 'known'){
    const k = v.num(px + '-known', {label:'Before-tax cost of debt', min:0, max:1000});
    if(bad(k)) return null;
    return kdCore('known', null, null, null, null, tax, k);
  }
  let I = null, FV = null, cp = null;
  if(m === 'direct') I = v.num(px + '-int', {label:'Annual interest', min:0, minEx:true});
  else {
    FV = v.num(px + '-fv', {label:'Face value', min:0, minEx:true});
    cp = v.num(px + '-coupon', {label:'Coupon rate', min:0, minEx:true, max:100});
  }
  const NP = v.num(px + '-np', {label:'Net proceeds', min:0, minEx:true});
  if(bad(I, FV, cp, NP)) return null;
  return kdCore(m, I, FV, cp, NP, tax);
}
function kdCore(m, I, FV, cp, NP, tax, known){
  const steps = [];
  let kdb;
  if(m === 'known'){
    kdb = known;
    steps.push({t:'Before-tax cost of debt is given in the question', tex:L`K_d\ (\text{before tax})=${R(kdb)}\%`});
  } else {
    if(m === 'fv'){
      I = FV * cp / 100;
      steps.push({t:'Annual interest from face value and coupon rate', tex:L`I=\dfrac{FV\times\text{Coupon rate}}{100}=\dfrac{${T(FV)}\times${T(cp)}}{100}=${R(I, 4)}`});
    }
    kdb = I / NP * 100;
    steps.push({t:'Before-tax cost of debt', tex:L`K_d=\dfrac{I}{NP}\times100=\dfrac{${T(I)}}{${T(NP)}}\times100=${R(kdb, 4)}\%`});
  }
  let kda = null, adj = null;
  if(tax !== null && tax !== undefined){
    adj = kdb * tax / 100;
    kda = kdb * (1 - tax / 100);
    if(m === 'known'){
      steps.push({t:'Apply the tax shield', tex:L`K_d\ (\text{after tax})=K_d\times(1-T)=${T(kdb)}\%\times(1-${T(tax / 100)})=${R(kda, 4)}\%`});
    } else {
      steps.push({t:'After-tax cost of debt: K_d = (I / NP) × (1 − T) × 100', tex:L`K_d=\dfrac{${T(I)}}{${T(NP)}}\times(1-${T(tax / 100)})\times100=${R(kdb, 4)}\%\times${T(1 - tax / 100)}=${R(kda, 4)}\%`});
    }
    steps.push({t:'Tax adjustment (saving because interest is tax-deductible)', tex:L`K_d\times T=${T(kdb, 4)}\%\times${T(tax / 100)}=${R(adj, 4)}\%`});
  }
  return {kdb, kda, adj, I, NP, FV, cp, tax, m, steps};
}

/* =====================================================================
   9. COST OF CAPITAL CALCULATORS
   ===================================================================== */
const G_COC = 'Cost of Capital';

/* ---------- B1. Cost of Equity ---------- */
def({
  id:'ke', group:G_COC, no:1, title:'Cost of Equity (Ke)',
  intro:'The minimum rate of return equity shareholders expect, estimated with the dividend approach. Choose the method that matches the question.',
  inputs:() => equityInputs('ke', false),
  refresh(){
    const {m, d0} = equityRefresh('ke');
    if(m === 'growth'){
      setFormula('ke', L`K_e=\left(\dfrac{D_1}{P_0}\right)\times100+g`, 'Method 1 — when the growth rate is given (dividend growth model)', [
        ['K_e','Cost of equity (the result, %)','—'],
        ['D_1', 'Expected dividend per share next year', d0 ? 'Enter D₀; D₁ = D₀(1+g) is computed automatically' : 'Dividend per share in ₹'],
        ['P_0','Current market price per share','Price in ₹ (or net proceeds if flotation cost is given)'],
        ['g','Constant growth rate of dividends','Percentage, e.g. 5 for 5%']]);
    } else {
      setFormula('ke', L`K_e=\dfrac{D}{P_0}\times100`, 'Method 2 — when no growth rate is given', [
        ['K_e','Cost of equity (the result, %)','—'],
        ['D','Annual dividend per share','Dividend per share in ₹'],
        ['P_0','Current market price per share','Price in ₹']]);
    }
  },
  calc(v){
    const r = equityRead(v, 'ke'); if(!r) return null;
    const tiles = [{label:'Cost of Equity (Ke)', value:pct(r.ke), hl:true}];
    if(r.m === 'growth'){
      tiles.push({label:'Expected dividend (D1)', value:rs(r.d1)});
      tiles.push({label:'Dividend yield (D1 / P0)', value:pct(r.yld)});
      tiles.push({label:'Growth rate (g)', value:pct(r.g)});
    } else {
      tiles.push({label:'Annual dividend (D)', value:rs(r.d1)});
      tiles.push({label:'Market price (P0)', value:rs(r.P)});
    }
    return {tiles, steps:r.steps,
      meaning:`Equity shareholders expect a return of <strong>${pct(r.ke)}</strong> per year${r.m === 'growth' ? ` — a dividend yield of ${pct(r.yld)} plus ${pct(r.g)} expected growth` : ''}. Projects financed by equity must earn at least this rate to keep the share price from falling.`};
  },
  example(){ setRadio('ke-method', 'growth'); setv('ke-div', 2.5); setv('ke-price', 50); setv('ke-g', 5); }
});

/* ---------- B2. Cost of Preference Share Capital ---------- */
def({
  id:'kp', group:G_COC, no:2, title:'Cost of Preference Share Capital (Kp)',
  intro:'The cost of raising funds through irredeemable preference shares: the fixed annual preference dividend as a percentage of the net proceeds received.',
  inputs:() => prefInputs('kp', false),
  refresh(){
    const m = prefRefresh('kp');
    const rows = [['K_p','Cost of preference share capital (the result, %)','—'],
      ['D_p','Annual preference dividend per share', m === 'calc' ? 'Calculated as Face value × Rate ÷ 100' : 'Enter the dividend in ₹'],
      ['NP','Net proceeds per share','Issue price − flotation costs, in ₹']];
    if(m === 'calc') rows.splice(2, 0, ['FV','Face value per share','Par value in ₹, e.g. 100'], [L`\text{Rate}`,'Preference dividend rate','Percentage, e.g. 12']);
    setFormula('kp', m === 'calc' ? L`K_p=\dfrac{D_p}{NP}\times100\qquad\text{where}\quad D_p=\dfrac{FV\times\text{Rate}}{100}` : L`K_p=\dfrac{D_p}{NP}\times100`,
      m === 'calc' ? 'Option 1 — annual dividend calculated from face value and dividend rate' : 'Option 2 — annual preference dividend entered directly', rows);
  },
  calc(v){
    const r = prefRead(v, 'kp'); if(!r) return null;
    const tiles = [{label:'Cost of Preference Capital (Kp)', value:pct(r.kp), hl:true}];
    if(r.m === 'calc'){ tiles.push({label:'Face value', value:rs(r.FV)}, {label:'Dividend rate', value:pct(r.rate)}); }
    tiles.push({label:(r.m === 'calc' ? 'Calculated ' : '') + 'annual dividend (Dp)', value:rs(r.Dp)}, {label:'Net proceeds (NP)', value:rs(r.NP)});
    return {tiles, steps:r.steps,
      meaning:`For every ${rs(r.NP)} actually raised per preference share the company pays ${rs(r.Dp)} a year as dividend, so preference capital costs <strong>${pct(r.kp)}</strong> per year. Preference dividend is not tax-deductible, so no tax adjustment is made.`};
  },
  example(){ setRadio('kp-mode', 'calc'); setv('kp-fv', 100); setv('kp-rate', 12); setv('kp-np', 96); }
});

/* ---------- B3. Cost of Debt — Before Tax ---------- */
def({
  id:'kdb', group:G_COC, no:3, title:'Cost of Debt — Before Tax',
  intro:'The pre-tax cost of borrowing through debentures / bonds: annual interest as a percentage of the net proceeds received.',
  inputs:() => debtInputs('kdb'),
  refresh(){
    const m = debtRefresh('kdb');
    const rows = [['K_d','Before-tax cost of debt (the result, %)','—'],
      ['I','Annual interest', m === 'fv' ? 'Calculated as Face value × Coupon rate ÷ 100' : 'Interest in ₹'],
      ['NP','Net proceeds from the debt','Issue price − flotation costs, in ₹']];
    if(m === 'fv') rows.splice(2, 0, ['FV','Face value per debenture','Par value in ₹'], [L`\text{Coupon}`,'Coupon / interest rate','Percentage']);
    setFormula('kdb', L`K_d=\dfrac{I}{NP}\times100`, 'Irredeemable debt — before tax', rows);
  },
  calc(v){
    const r = debtRead(v, 'kdb', null); if(!r) return null;
    const tiles = [{label:'Before-tax Cost of Debt (Kd)', value:pct(r.kdb), hl:true}, {label:'Annual interest (I)', value:rs(r.I)}, {label:'Net proceeds (NP)', value:rs(r.NP)}];
    return {tiles, steps:r.steps,
      meaning:`Before considering tax, the company pays <strong>${pct(r.kdb)}</strong> a year on the funds actually raised through debt. Use the After-Tax calculator if the question gives a tax rate.`};
  },
  example(){ setRadio('kdb-imode', 'direct'); setv('kdb-int', 10); setv('kdb-np', 95); }
});

/* ---------- B4. Cost of Debt — After Tax ---------- */
def({
  id:'kda', group:G_COC, no:4, title:'Cost of Debt — After Tax',
  intro:'Interest is a tax-deductible expense, so the effective cost of debt is lower than the interest rate. This calculator applies the tax shield.',
  inputs:() => debtInputs('kda', {tax:true}),
  refresh(){
    const m = debtRefresh('kda');
    const rows = [['K_d','After-tax cost of debt (the result, %)','—'],
      ['I','Annual interest', m === 'fv' ? 'Calculated as Face value × Coupon rate ÷ 100' : 'Interest in ₹'],
      ['NP','Net proceeds from the debt','Issue price − flotation costs, in ₹'],
      ['T','Corporate tax rate','Percentage, e.g. 30 (used as 0.30)']];
    if(m === 'fv') rows.splice(2, 0, ['FV','Face value per debenture','Par value in ₹'], [L`\text{Coupon}`,'Coupon / interest rate','Percentage']);
    setFormula('kda', L`K_d=\dfrac{I}{NP}\times(1-T)\times100`, 'Irredeemable debt — after tax', rows);
  },
  calc(v){
    const T_ = v.num('kda-tax', {label:'Tax rate', min:0, max:100, maxEx:true});
    const r = debtRead(v, 'kda', bad(T_) ? 0 : T_);
    if(!r || bad(T_)) return null;
    const tiles = [{label:'After-tax Cost of Debt', value:pct(r.kda), hl:true},
      {label:'Before-tax Cost of Debt', value:pct(r.kdb)},
      {label:'Tax adjustment (Kd × T)', value:'− ' + pct(r.adj)},
      {label:'Tax rate (T)', value:pct(r.tax)}];
    return {tiles, steps:r.steps,
      meaning:`Debt costs ${pct(r.kdb)} before tax, but because interest reduces taxable profit at ${pct(r.tax)}, the effective (after-tax) cost is only <strong>${pct(r.kda)}</strong>. The after-tax figure is the one used in WACC.`};
  },
  example(){ setRadio('kda-imode', 'direct'); setv('kda-int', 10); setv('kda-np', 95); setv('kda-tax', 30); }
});

/* ---------- B5. WACC ---------- */
/** Capital source types. sym = subscript used in W·K; debt = Kd is calculated / tax-adjusted. */
const SRC_TYPES = {
  equity:  {label:'Equity Share Capital',         sym:'e', cost:'Cost of equity (Ke)'},
  pref:    {label:'Preference Share Capital',     sym:'p', cost:'Cost of preference capital (Kp)'},
  retained:{label:'Retained Earnings',            sym:'r', cost:'Cost of retained earnings (Kr)'},
  debt:    {label:'Debt / Term Loan',             sym:'d', debt:true},
  bond:    {label:'Debentures / Corporate Bonds', sym:'d', debt:true},
  other:   {label:'Other Source',                 sym:'o', cost:'Cost of this source (K)'}
};
const OPTIONAL_TYPES = Object.entries(SRC_TYPES).filter(([k]) => k !== 'equity').map(([k, o]) => [k, o.label]);
function txt(id, label, val, o = {}){
  return `<div class="field" id="${id}-field">
    <label for="${id}">${label}</label>
    <div class="input-wrap"><input type="text" id="${id}" value="${esc(val)}" placeholder="${o.ph || ''}" maxlength="60"></div>
    ${o.help ? `<small class="fm-help">${o.help}</small>` : ''}
    <span class="err" id="${id}-err"></span>
  </div>`;
}
function debtSrcInputs(px){
  return `<div class="field-grid">${seg(px + '-dmode', 'Cost of debt', [
      ['interest','Interest given — calculate Kd'], ['given','Kd given in the question']], 'interest')}</div>
    <div class="field-grid">
      ${sel(px + '-ibasis', 'Interest is given as', [['rate','Interest rate (%)'], ['amount','Annual interest amount (₹)']], {value:'rate'})}
      ${fld(px + '-irate', 'Interest rate', {unit:'%', ph:'e.g. 10', help:'Annual interest = (Debt amount × Interest rate) ÷ 100.'})}
      ${fld(px + '-int', 'Annual interest (I)', {unit:'₹', ph:'e.g. 60000', hidden:true})}
      ${fld(px + '-np', 'Net proceeds (optional)', {unit:'₹', help:'Leave blank if there are no issue costs or discounts — the debt amount is then used as net proceeds.'})}
      ${fld(px + '-kd', 'After-tax cost of debt (Kd)', {unit:'%', ph:'e.g. 8', hidden:true, help:'Used directly as given.'})}
    </div>`;
}
function srcBody(type, px){
  if(SRC_TYPES[type].debt) return debtSrcInputs(px);
  return `<div class="field-grid">${fld(px + '-known', SRC_TYPES[type].cost, {unit:'%', ph:'e.g. 12', help:'Enter the cost as given in the question.'})}</div>`;
}

/** Dynamic list of capital sources for the WACC calculator. Source 1 (equity) is compulsory. */
class Sources {
  constructor(p){ this.p = p; }
  html(){
    this.ids = []; this.next = 1;
    return `<div id="${this.p}-srcs">${this.card('equity')}</div>
      <div class="fm-src-add">
        ${sel(this.p + '-addtype', 'Add an optional capital source (only if given in the question)', OPTIONAL_TYPES, {value:'debt'})}
        <button type="button" class="secondary fm-mini" data-src="add">+ Add source</button>
      </div>
      ${sub('Cost of debt settings', `<div class="field-grid">
          ${sel(this.p + '-kdbasis', 'Cost of debt used in WACC', [['after','After-tax Kd (default)'], ['before','Before-tax Kd (only if the question asks for it)']],
              {value:'after', help:'WACC normally uses the after-tax cost of debt.'})}
          ${fld(this.p + '-tax', 'Corporate tax rate (T)', {unit:'%', ph:'e.g. 30', help:'Needed to calculate the after-tax cost of debt.'})}
        </div>`, this.p + '-debtcard')}`;
  }
  card(type){
    const id = this.next++; this.ids.push(id);
    const px = `${this.p}-s${id}`, eq = type === 'equity';
    return `<div class="fm-subcard fm-src" id="${px}" data-type="${type}">
      <div class="fm-src-head"><div class="fm-subcard-title" id="${px}-title"></div>
        ${eq ? '<span class="fm-dim">Compulsory</span>' : `<button type="button" class="secondary fm-mini" data-src="remove" data-sid="${id}">Remove</button>`}</div>
      <div class="field-grid">
        ${eq ? '' : sel(px + '-type', 'Source type', OPTIONAL_TYPES, {value:type})}
        ${txt(px + '-name', 'Source name', SRC_TYPES[type].label, {help:'Shown in the WACC table.'})}
        ${fld(px + '-amt', 'Capital amount', {unit:'₹', ph:'e.g. 400000', help:eq ? 'Required.' : 'Leave blank if this source is not used.'})}
      </div>
      <div id="${px}-body">${srcBody(type, px)}</div>
    </div>`;
  }
  mount(onChange){
    const root = $(this.p + '-srcs').parentNode;
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-src]'); if(!b) return;
      if(b.dataset.src === 'add'){
        $(this.p + '-srcs').insertAdjacentHTML('beforeend', this.card($(this.p + '-addtype').value));
      } else {
        const id = +b.dataset.sid;
        this.ids = this.ids.filter(x => x !== id);
        $(`${this.p}-s${id}`).remove();
      }
      refreshC(CALCS[this.p]); onChange();
    });
    root.addEventListener('input', e => { if(e.target.type === 'text') onChange(); });
  }
  typeOf(px){ const s = $(px + '-type'); return s ? s.value : 'equity'; }
  /** Re-render a card's body if its type changed; toggle field visibility. */
  refresh(){
    const after = $(this.p + '-kdbasis').value === 'after';
    let anyDebt = false, needTax = false;
    this.ids.forEach((id, i) => {
      const px = `${this.p}-s${id}`, card = $(px), t = this.typeOf(px);
      if(card.dataset.type !== t){
        const nm = $(px + '-name');
        if(nm.value.trim() === '' || nm.value === SRC_TYPES[card.dataset.type].label) nm.value = SRC_TYPES[t].label;
        card.dataset.type = t; $(px + '-body').innerHTML = srcBody(t, px);
      }
      $(px + '-title').textContent = `Source ${i + 1} · ${SRC_TYPES[t].label}`;
      if(SRC_TYPES[t].debt){
        anyDebt = true;
        const it = radio(px + '-dmode') === 'interest', byRate = $(px + '-ibasis').value === 'rate';
        show(px + '-ibasis-field', it); show(px + '-irate-field', it && byRate); show(px + '-int-field', it && !byRate); show(px + '-np-field', it);
        show(px + '-kd-field', !it);
        setLabel(px + '-kd', (after ? 'After-tax' : 'Before-tax') + ' cost of debt (Kd)');
        if(it && after) needTax = true;
      }
    });
    show(this.p + '-debtcard', anyDebt);
    show(this.p + '-tax-field', needTax);
  }
  /** True when an optional card has nothing typed into it (it is then simply ignored). */
  blank(px){
    return [...$(px).querySelectorAll('input[type="number"]')].every(i => i.value.trim() === '');
  }
  read(v){
    const list = [];
    let ok = true;
    const after = $(this.p + '-kdbasis').value === 'after';
    this.ids.forEach((id, i) => {
      const px = `${this.p}-s${id}`, type = this.typeOf(px);
      if(type !== 'equity' && this.blank(px)){ setErr(px + '-amt', ''); return; }
      const info = SRC_TYPES[type];
      const amt = v.num(px + '-amt', {label:'Capital amount', min:0, minEx:true});
      const name = $(px + '-name').value.trim() || info.label;
      list.push({px, type, info, amt, name, no:i + 1});
      if(bad(amt)) ok = false;
    });
    const taxNeeded = after && list.some(s => s.info.debt && radio(s.px + '-dmode') === 'interest');
    const tax = taxNeeded ? v.num(this.p + '-tax', {label:'Corporate tax rate', min:0, max:100, maxEx:true}) : null;
    list.forEach(s => {
      const r = this.cost(v, s, bad(tax) ? 0 : tax, after);
      if(!r) ok = false; else Object.assign(s, r);
    });
    if(!ok || bad(tax)) return null;
    // Unique symbols: e, d … or d1, d2 when a symbol repeats
    const cnt = {}, seen = {};
    list.forEach(s => { cnt[s.info.sym] = (cnt[s.info.sym] || 0) + 1; });
    list.forEach(s => { const k = s.info.sym; seen[k] = (seen[k] || 0) + 1; s.sym = cnt[k] > 1 ? k + seen[k] : k; });
    return {list, tax, after};
  }
  cost(v, s, tax, after){
    const {px, info, amt} = s;
    if(!info.debt){
      const k = v.num(px + '-known', {label:info.cost.replace(/ \(.*\)$/, ''), min:0, max:1000});
      if(bad(k)) return null;
      return {k, steps:[]};
    }
    const basis = after ? 'after-tax' : 'before-tax';
    if(radio(px + '-dmode') === 'given'){
      const k = v.num(px + '-kd', {label:'Cost of debt', min:0, max:1000});
      if(bad(k)) return null;
      return {k, steps:[{t:`${after ? 'After' : 'Before'}-tax cost of debt is given in the question — used directly`, tex:L`K_d=${R(k)}\%`}]};
    }
    const byRate = $(px + '-ibasis').value === 'rate';
    const rate = byRate ? v.num(px + '-irate', {label:'Interest rate', min:0, minEx:true, max:100}) : null;
    const Ig = byRate ? null : v.num(px + '-int', {label:'Annual interest', min:0, minEx:true});
    const npIn = v.num(px + '-np', {label:'Net proceeds', min:0, minEx:true, optional:true});
    if(bad(rate, Ig, npIn) || bad(amt)) return null;
    const I = byRate ? amt * rate / 100 : Ig;
    const NP = npIn === null ? amt : npIn;
    const steps = [];
    if(byRate) steps.push({t:'Annual interest = (Debt amount × Interest rate) ÷ 100', tex:L`I=\dfrac{${T(amt)}\times${T(rate)}}{100}=${R(I, 2)}`});
    else steps.push({t:'Annual interest is given', tex:L`I=${R(I, 2)}`});
    if(npIn === null) steps.push({t:'Net proceeds not given (no issue costs or discount) — the debt amount is used', tex:L`NP=${R(NP, 2)}`});
    const kdb = I / NP * 100;
    if(!after){
      steps.push({t:'Before-tax cost of debt (selected because the question asks for it)', tex:L`K_d=\dfrac{I}{NP}\times100=\dfrac{${T(I)}}{${T(NP)}}\times100=${R(kdb, 4)}\%`});
      return {k:kdb, debt:{basis, I, NP, npGiven:npIn !== null, kdb}, steps};
    }
    const kda = kdb * (1 - tax / 100);
    steps.push({t:'After-tax cost of debt = (I ÷ NP) × (1 − T) × 100', tex:L`K_d=\dfrac{${T(I)}}{${T(NP)}}\times(1-${T(tax / 100)})\times100=${R(kda, 4)}\%`});
    return {k:kda, debt:{basis, I, NP, npGiven:npIn !== null, kdb, kda, tax}, steps};
  }
  /** Fill the list from an example: [{type, name?, amt, set(px)}]; the first row must be equity. */
  set(rows){
    this.ids.slice(1).forEach(id => $(`${this.p}-s${id}`).remove()); this.ids = this.ids.slice(0, 1);
    rows.forEach((r, i) => {
      if(i > 0) $(this.p + '-srcs').insertAdjacentHTML('beforeend', this.card(r.type));
      const px = `${this.p}-s${this.ids[i]}`;
      setv(px + '-amt', r.amt); if(r.name) setv(px + '-name', r.name);
      this.refresh(); r.set(px);
    });
  }
}

const wSRC = new Sources('wacc');
def({
  id:'wacc', group:G_COC, no:5, title:'Weighted Average Cost of Capital (WACC)', widgets:[wSRC],
  intro:'Equity share capital is compulsory; add only the other sources mentioned in the question. Enter Ke, Kp and other costs as given — the cost of debt is calculated here (after tax by default). The calculation follows the four-step method: total capital → weights → cost of debt → WACC.',
  inputs:() => wSRC.html(),
  refresh(){
    wSRC.refresh();
    const after = $('wacc-kdbasis').value === 'after';
    setFormula('wacc', L`WACC=W_eK_e+W_pK_p+W_dK_d+\dots`, 'Step 1 Total capital · Step 2 Weights · Step 3 Cost of debt · Step 4 WACC. ' + (after ? 'K<sub>d</sub> is the after-tax cost of debt.' : 'K<sub>d</sub> is the before-tax cost of debt (as asked in the question).'), [
      [L`\text{Total Capital}`,'Sum of the amounts of all sources used','Calculated automatically'],
      [L`W`,'Weight of a source = Source amount ÷ Total capital','Calculated automatically'],
      ['K_e','Cost of equity share capital (compulsory)','Enter as given, in %'],
      ['K_p,\\ K_r','Cost of preference capital / retained earnings (optional)','Enter as given, in %'],
      ['I','Annual interest = (Debt amount × Interest rate) ÷ 100','Interest rate %, or the interest amount if given'],
      ['NP','Net proceeds of the debt','Optional — the debt amount is used if blank'],
      ['T','Corporate tax rate','Percentage, e.g. 30'],
      ['K_d', after ? 'After-tax cost of debt = (I ÷ NP) × (1 − T) × 100' : 'Before-tax cost of debt = (I ÷ NP) × 100','Calculated, or enter Kd if the question gives it']]);
  },
  calc(v){
    const r = wSRC.read(v); if(!r) return null;
    const {list, after} = r;
    const total = sum(list.map(s => s.amt));
    list.forEach(s => { s.w = s.amt / total; s.wk = s.w * s.k; });
    const wacc = sum(list.map(s => s.wk));
    const sumW = sum(list.map(s => s.w));
    const kdTag = after ? '(after tax)' : '(before tax)';
    const nm = s => esc(s.name) + (s.info.debt ? ` <span class="fm-dim">${kdTag}</span>` : '');
    const tables = [{title:'WACC table', leftFirst:true,
      head:['Source', 'Capital Amount', 'Weight', 'Cost (%)', 'Weighted Cost (%)'],
      rows:list.map(s => [nm(s), rs(s.amt), num(s.w, 4), pct(s.k), pct(s.wk)])
        .concat([{cls:'total-row', cells:['Total', rs(total), num(sumW, 4), '', pct(wacc) + ' = WACC']}])}];
    const debts = list.filter(s => s.debt);
    if(debts.length){
      tables.push({title:'Cost of debt calculation', leftFirst:true,
        head:after ? ['Source', 'Annual interest', 'Net proceeds', 'Before-tax Kd', 'Tax rate', 'After-tax Kd'] : ['Source', 'Annual interest', 'Net proceeds', 'Before-tax Kd'],
        rows:debts.map(s => [esc(s.name), rs(s.debt.I), rs(s.debt.NP) + (s.debt.npGiven ? '' : ' <span class="fm-dim">(= amount)</span>'), pct(s.debt.kdb)]
          .concat(after ? [pct(s.debt.tax), pct(s.debt.kda)] : []))});
    }
    const W = s => `W_{${s.sym}}`, K = s => `K_{${s.sym}}`;
    const steps = [{h:'Step 1 — Total capital'},
      {t:'Total capital = sum of all selected sources', tex:L`\text{Total}=${list.map(s => T(s.amt)).join('+')}=${R(total, 2)}`},
      {h:'Step 2 — Weights (source amount ÷ total capital)'}];
    list.forEach(s => steps.push({t:`Weight of ${esc(s.name)}`, tex:L`${W(s)}=\dfrac{${T(s.amt)}}{${T(total)}}=${R(s.w, 4)}`}));
    steps.push({t:'Check: the weights add up to 1', tex:L`${list.map(s => R(s.w, 4)).join('+')}=${R(sumW, 4)}`});
    steps.push({h:`Step 3 — Cost of debt (${after ? 'after tax' : 'before tax'}) and the given costs`});
    list.forEach(s => {
      if(s.info.debt){ steps.push({t:`<strong>${esc(s.name)}</strong>`}); steps.push(...s.steps); }
      else steps.push({t:`<strong>${esc(s.name)}</strong> — cost given in the question`, tex:L`${K(s)}=${R(s.k, 4)}\%`});
    });
    steps.push({h:'Step 4 — WACC'});
    steps.push({t:'Formula', tex:L`WACC=${list.map(s => W(s) + K(s)).join('+')}`});
    steps.push({t:'Substitute', tex:L`WACC=${list.map(s => `(${R(s.w, 4)}\times${T(s.k, 4)})`).join('+')}`});
    steps.push({t:'Simplify', tex:L`WACC=${list.map(s => R(s.wk, 4)).join('+')}=${R(wacc, 4)}\%`});
    const tiles = [{label:'WACC', value:pct(wacc), hl:true}, {label:'Total capital', value:rs(total)}, {label:'Total of weights', value:num(sumW, 4)}];
    return {tablesFirst:true, tables, tiles, steps, resultsTitle:'Summary',
      meaning:`On average the company pays <strong>${pct(wacc)}</strong> for every rupee of capital it uses. This is the minimum return a new project of similar risk must earn — use it as the discount rate for NPV, or the cut-off rate to compare against IRR.`};
  },
  example(){
    wSRC.set([
      {type:'equity', amt:500000, set:px => setv(px + '-known', 15)},
      {type:'pref', amt:200000, set:px => setv(px + '-known', 12.5)},
      {type:'bond', name:'10% Debentures', amt:300000, set:px => { setRadio(px + '-dmode', 'interest'); setv(px + '-irate', 10); setv(px + '-np', 285000); }}]);
    setv('wacc-tax', 30);
  }
});

/* =====================================================================
   10. CAPITAL BUDGETING CALCULATORS
   ===================================================================== */
const G_CB = 'Capital Budgeting';
const invField = px => fld(px + '-inv', 'Initial investment (cash outflow at Year 0)', {unit:'₹', ph:'100000', help:'Cost of the project, including installation and any initial working capital.'});

const targetField = px => fld(px + '-target', 'Maximum acceptable payback period (optional)', {unit:'years',
  help:'Leave blank if the question does not give one — the payback period is still calculated, just without an accept / reject decision.'});
/** Accept if payback ≤ maximum, reject if greater. null when no target is entered. */
function paybackDecision(p, target, what){
  if(target === null) return null;
  if(p === null) return {kind:'reject', text:`The investment is not recovered within the project life, so it cannot meet the maximum of ${gen(target)} years.`};
  return rnd(p, 4) <= rnd(target, 4)
    ? {kind:'accept', text:`${what} of ${num(p, 2)} years is within the maximum acceptable period of ${gen(target)} years (${num(p, 2)} ≤ ${gen(target)}).`}
    : {kind:'reject', text:`${what} of ${num(p, 2)} years exceeds the maximum acceptable period of ${gen(target)} years (${num(p, 2)} > ${gen(target)}).`};
}

/* ---------- C1. Payback Period ---------- */
const wPBP = new CashFlows('pbp', {evenYears:false, defType:'even', evenPos:true});
def({
  id:'pbp', group:G_CB, no:1, title:'Payback Period (PBP)', widgets:[wPBP],
  intro:'The time a project takes to recover its initial investment from its cash inflows (undiscounted). A shorter payback is preferred.',
  inputs:() => `<div class="field-grid">${invField('pbp')}${targetField('pbp')}</div>${wPBP.html()}`,
  refresh(){
    if(wPBP.type === 'even'){
      setFormula('pbp', L`PBP=\dfrac{\text{Initial Investment}}{\text{Annual Cash Inflow}}`, 'Method 1 — even cash flows (no table needed)', [
        [L`\text{Initial Investment}`,'Total cash outflow at the start','Amount in ₹'],
        [L`\text{Annual Cash Inflow}`,'Equal cash inflow received every year (CFAT)','Amount in ₹ — must be positive']]);
    } else {
      setFormula('pbp', L`PBP=\text{Completed Years}+\dfrac{\text{Unrecovered Investment}}{\text{Next Year's Cash Inflow}}`, 'Method 2 — uneven cash flows (cumulative cash-inflow table)', [
        [L`\text{Completed Years}`,'Full years before the investment is recovered','Found from the cumulative table'],
        [L`\text{Unrecovered Investment}`,'Investment − cumulative inflow at the end of the completed years','Found from the cumulative table'],
        [L`\text{Next Year's Cash Inflow}`,'Cash inflow of the year in which recovery is completed','Found from the cumulative table'],
        [L`CF_1 \dots CF_n`,'Cash inflow of each year','Enter each year’s inflow in ₹ (zero / negative allowed)']]);
    }
  },
  calc(v){
    const inv = v.num('pbp-inv', {label:'Initial investment', min:0, minEx:true});
    const target = v.num('pbp-target', {label:'Target payback', min:0, minEx:true, optional:true});
    const cf = wPBP.read(v);
    if(!cf || bad(inv, target)) return null;
    const dec = p => paybackDecision(p, target, 'Payback period');
    if(cf.type === 'even'){
      const p = inv / cf.amt;
      return {
        tiles:[{label:'Payback Period', value:num(p, 2) + ' years', hl:true, sub:ym(p)}, {label:'Initial investment', value:rs(inv)}, {label:'Annual cash inflow', value:rs(cf.amt)}],
        decision:dec(p),
        steps:[
          {t:'Write the formula', tex:L`PBP=\dfrac{\text{Initial Investment}}{\text{Annual Cash Inflow}}`},
          {t:'Substitute', tex:L`PBP=\dfrac{${T(inv)}}{${T(cf.amt)}}=${R(p, 4)}\text{ years}`},
          {t:'Convert the fractional year into months', html:`${num(p - Math.floor(p + 1e-9), 4)} year × 12 = ${num((p - Math.floor(p + 1e-9)) * 12, 2)} months → <strong>${ym(p)}</strong>`}],
        meaning:`The project returns its ${rs(inv)} cost in <strong>${ym(p)}</strong> (${num(p, 2)} years). Cash flows after this point are not considered by the payback method.`};
    }
    let cum = 0, k = -1, prevCum = 0;
    const rows = cf.flows.map((c, i) => {
      const before = cum; cum += c;
      if(k < 0 && cum >= inv - 1e-9){ k = i; prevCum = before; }
      return {y:i + 1, c, cum};
    });
    const table = {title:'Cumulative cash-inflow table', head:['Year', 'Cash inflow', 'Cumulative cash inflow'],
      rows:[{cells:['0', rs(-inv), rs(-inv) + ' <span class="fm-dim">(outflow)</span>']}].concat(rows.map((r, i) => ({cls:i === k ? 'fm-hl' : '', cells:[r.y, rs(r.c), rs(r.cum)]})))};
    if(k < 0){
      return {alerts:[{kind:'error', html:`<strong>Investment not recovered.</strong> Total cash inflows over ${cf.n} years are ${rs(cum)}, which is less than the investment of ${rs(inv)}. The payback period is longer than the project life.`}],
        tiles:[{label:'Payback Period', value:'Beyond ' + cf.n + ' years', hl:true}, {label:'Total inflows', value:rs(cum)}, {label:'Shortfall', value:rs(inv - cum)}],
        decision:dec(null), tables:[table]};
    }
    const full = Math.abs(rows[k].cum - inv) < 1e-9;
    const completed = full ? k + 1 : k;
    const unrec = inv - prevCum;
    const frac = full ? 0 : unrec / rows[k].c;
    const p = completed + frac;
    const steps = [
      {t:'Build the cumulative table (above) and find the year in which the cumulative inflow first reaches the investment of ' + rs(inv), html:`This happens in <strong>Year ${k + 1}</strong> (cumulative ${rs(rows[k].cum)}).`}];
    if(full){
      steps.push({t:'Investment is recovered exactly at the end of Year ' + (k + 1), tex:L`PBP=${k + 1}\text{ years}`});
    } else {
      steps.push({t:'Completed years and investment recovered so far', html:`Completed years = <strong>${completed}</strong>; investment recovered by end of Year ${completed} = <strong>${rs(prevCum)}</strong>`});
      steps.push({t:'Unrecovered investment', tex:L`${T(inv)}-${T(prevCum)}=${R(unrec, 2)}`});
      steps.push({t:'Fraction of the next year', tex:L`\dfrac{\text{Unrecovered}}{\text{Year ${k + 1} inflow}}=\dfrac{${T(unrec)}}{${T(rows[k].c)}}=${R(frac, 4)}`});
      steps.push({t:'Payback period', tex:L`PBP=${completed}+${R(frac, 4)}=${R(p, 4)}\text{ years}`});
      steps.push({t:'In years and months', html:`${num(frac, 4)} × 12 = ${num(frac * 12, 2)} months → <strong>${ym(p)}</strong>`});
    }
    return {
      tiles:[{label:'Payback Period', value:num(p, 2) + ' years', hl:true, sub:ym(p)}, {label:'Completed years', value:String(completed)},
        {label:'Unrecovered investment', value:rs(full ? 0 : unrec)}, {label:'Fraction of next year', value:num(frac, 4)}],
      decision:dec(p), tables:[table], steps,
      meaning:`The project recovers its initial investment of ${rs(inv)} in <strong>${ym(p)}</strong>. Cash inflows after the payback year are ignored by this method.`};
  },
  example(){ setv('pbp-inv', 100000); wPBP.set({type:'uneven', n:5, flows:[30000, 40000, 20000, 25000, 15000]}); setv('pbp-target', 4); }
});

/* ---------- C2. Accounting Rate of Return ---------- */
const wARR = new CashFlows('arr', {fixed:'uneven', flow:'Profit after tax'});
const ARR_AI = L`\text{Average Investment}=\dfrac{\text{Initial Investment}+\text{Scrap Value}}{2}`;
def({
  id:'arr', group:G_CB, no:2, title:'Accounting Rate of Return (ARR)', widgets:[wARR],
  intro:'Average annual accounting profit (after depreciation and tax) expressed as a percentage of the average investment. Choose the mode that matches what the question gives you — each mode shows only its own inputs.',
  inputs:() => `<div class="field-grid">${seg('arr-method', 'What does the question give?', [
      ['direct','1 · Average annual profit given — find ARR'],
      ['yearwise','2 · Yearly profits given — find ARR'],
      ['target','3 · Target ARR given — find required profit']], 'direct')}</div>
    <div class="field-grid">
      ${fld('arr-inv', 'Initial investment', {unit:'₹', ph:'e.g. 300000'})}
      ${fld('arr-scrap', 'Scrap / salvage value (optional)', {unit:'₹', help:'Leave blank if there is no scrap value (taken as ₹ 0).'})}
      ${fld('arr-avg', 'Average annual profit (after tax & depreciation)', {unit:'₹', ph:'e.g. 12000'})}
      ${fld('arr-target', 'Target ARR', {unit:'%', ph:'e.g. 20', hidden:true})}
      ${fld('arr-req', 'Required / minimum ARR (optional)', {unit:'%', help:'Only if the question gives a cut-off rate — used for an accept / reject decision.'})}
    </div>
    <div id="arr-yw" class="hidden">${wARR.html()}</div>`,
  refresh(){
    const m = radio('arr-method');
    show('arr-avg-field', m === 'direct'); show('arr-yw', m === 'yearwise');
    show('arr-target-field', m === 'target'); show('arr-req-field', m !== 'target');
    const base = [[L`\text{Initial Investment}`,'Cost of the project','Amount in ₹'],
      [L`\text{Scrap Value}`,'Salvage value at the end of the project','Amount in ₹ (blank = 0)'],
      [L`\text{Average Investment}`,'(Initial investment + Scrap value) ÷ 2','Calculated automatically']];
    if(m === 'target'){
      setFormula('arr', L`\text{Required Average Annual Profit}=\dfrac{\text{Target ARR}\times\text{Average Investment}}{100}\qquad ${ARR_AI}`,
        'Mode 3 — target ARR given: find the average annual profit needed to earn it', base.concat([[L`\text{Target ARR}`,'Rate of return the project must earn','Percentage, e.g. 20']]));
    } else if(m === 'yearwise'){
      setFormula('arr', L`ARR=\dfrac{\text{Average Annual Profit}}{\text{Average Investment}}\times100\qquad\text{Average Annual Profit}=\dfrac{\text{Total Annual Profit}}{\text{Number of Years}}`,
        'Mode 2 — individual yearly profits given. ' + 'Average Investment = (Initial Investment + Scrap Value) ÷ 2',
        base.concat([[L`\text{Total Annual Profit}`,'Sum of the profits of all years','Enter each year’s profit after tax below (may be negative)']]));
    } else {
      setFormula('arr', L`ARR=\dfrac{\text{Average Annual Profit}}{\text{Average Investment}}\times100\qquad ${ARR_AI}`,
        'Mode 1 — average annual profit given directly', base.concat([[L`\text{Average Annual Profit}`,'Average profit after depreciation and tax','Amount in ₹ (may be negative)']]));
    }
  },
  calc(v){
    const m = radio('arr-method');
    const inv = v.num('arr-inv', {label:'Initial investment', min:0, minEx:true});
    const Sin = v.num('arr-scrap', {label:'Scrap value', min:0, optional:true});
    let avg = null, cf = null, target = null, req = null;
    if(m === 'target') target = v.num('arr-target', {label:'Target ARR', min:0, minEx:true, max:1000});
    else {
      req = v.num('arr-req', {label:'Required ARR', optional:true, min:-100, max:1000});
      if(m === 'yearwise'){ cf = wARR.read(v); if(cf) avg = sum(cf.flows) / cf.n; }
      else avg = v.num('arr-avg', {label:'Average annual profit'});
    }
    if(bad(inv, Sin, req, avg, target) || (m === 'yearwise' && !cf)) return null;
    const S = Sin || 0;
    const ai = (inv + S) / 2;
    const steps = [{t:'Average investment = (Initial investment + Scrap value) ÷ 2' + (Sin === null ? ' — no scrap value given, so scrap = ₹ 0' : ''),
      tex:L`\text{Average Investment}=\dfrac{${T(inv)}+${T(S)}}{2}=${R(ai, 2)}`}];

    if(m === 'target'){
      const need = target * ai / 100;
      steps.push({t:'Required average annual profit = (Target ARR × Average investment) ÷ 100', tex:L`\dfrac{${T(target)}\times${T(ai)}}{100}=${R(need, 2)}`});
      steps.push({t:'Check', tex:L`ARR=\dfrac{${T(need)}}{${T(ai)}}\times100=${R(need / ai * 100, 2)}\%`});
      return {tiles:[{label:'Required average annual profit', value:rs(need), hl:true}, {label:'Initial investment', value:rs(inv)}, {label:'Scrap value', value:rs(S)},
          {label:'Average investment', value:rs(ai)}, {label:'Target ARR', value:pct(target)}], steps,
        meaning:`To earn an accounting rate of return of ${pct(target)} on an average investment of ${rs(ai)}, the project must generate an average annual profit (after depreciation and tax) of at least <strong>${rs(need)}</strong>.`};
    }

    const arr = avg / ai * 100;
    const tables = [];
    if(m === 'yearwise'){
      tables.push({title:'Year-wise profit table', head:['Year', 'Profit after tax'],
        rows:cf.flows.map((p, i) => [i + 1, rs(p)]).concat([{cls:'total-row', cells:['Total', rs(sum(cf.flows))]}, {cls:'total-row', cells:['Average (÷ ' + cf.n + ')', rs(avg)]}])});
      steps.unshift({t:'Average annual profit = Total annual profit ÷ Number of years', tex:L`\dfrac{${T(sum(cf.flows))}}{${cf.n}}=${R(avg, 2)}`});
      steps.unshift({t:'Total annual profit', tex:L`${cf.flows.map(x => T(x)).join('+')}=${R(sum(cf.flows), 2)}`});
    }
    steps.push({t:'Accounting rate of return', tex:L`ARR=\dfrac{\text{Average Annual Profit}}{\text{Average Investment}}\times100=\dfrac{${T(avg)}}{${T(ai)}}\times100=${R(arr, 2)}\%`});
    let decision = null;
    if(req !== null){
      const k = judge(arr, req, 2);
      decision = {kind:k, text:k === 'accept' ? `ARR of ${pct(arr)} is higher than the required ${pct(req)}.` : k === 'reject' ? `ARR of ${pct(arr)} is lower than the required ${pct(req)}.` : `ARR equals the required rate of ${pct(req)}.`};
    }
    const tiles = [{label:'ARR', value:pct(arr), hl:true}, {label:'Average annual profit', value:rs(avg)}, {label:'Average investment', value:rs(ai)}];
    if(m === 'yearwise') tiles.splice(1, 0, {label:'Total profit', value:rs(sum(cf.flows))});
    return {tiles, decision, tables, steps,
      meaning:`On average the project earns an accounting profit of <strong>${pct(arr)}</strong> a year on the average amount invested in it. ARR uses accounting profit and ignores the time value of money.`};
  },
  exampleKey:'arr-method',
  example(m){
    setRadio('arr-method', m || 'direct');
    if(m === 'target'){ setv('arr-inv', 300000); setv('arr-scrap', 30000); setv('arr-target', 20); return; }
    setv('arr-inv', 100000); setv('arr-scrap', 20000); setv('arr-req', 15);
    if(m === 'yearwise') wARR.set({n:5, flows:[10000, 12000, 14000, 11000, 13000]});
    else setv('arr-avg', 12000);
  }
});

/* ---------- C3. Discounted Payback Period ---------- */
const wDPP = new CashFlows('dpp', {defType:'even'});
def({
  id:'dpp', group:G_CB, no:3, title:'Discounted Payback Period', widgets:[wDPP],
  intro:'Like the payback period, but each year’s cash inflow is first discounted to present value, so it respects the time value of money. A table is produced for both even and uneven cash flows because the discount factor changes each year.',
  inputs:() => `<div class="field-grid">${invField('dpp')}${fld('dpp-rate', 'Discount rate / cost of capital (r)', {unit:'%', ph:'10'})}
      ${sel('dpp-dfsrc', 'Discount factors', [['calc','Calculate from the discount rate'], ['manual','Enter manually (given in the question)']], {value:'calc'})}
      ${dfPrecField('dpp')}
      ${targetField('dpp')}</div>${wDPP.html()}`,
  refresh(){
    const man = $('dpp-dfsrc').value === 'manual';
    wDPP.setManual(man); show('dpp-rate-field', !man); show('dpp-dfprec-field', !man);
    setFormula('dpp', L`DF=\dfrac{1}{(1+r)^n}\qquad PV=CF\times DF\qquad DPB=\text{Completed Years}+\dfrac{\text{Unrecovered Investment}}{\text{PV of Next Year}}`,
      'Recovery is measured on cumulative present values', [
        ['DF','Discount factor for year n', man ? 'Enter from the PV table given in the question' : 'Calculated from r'],
        ['r','Discount rate / cost of capital','Percentage, e.g. 10'],
        ['n','Year number (1, 2, 3 …)','Generated automatically'],
        ['CF','Cash inflow of the year','Annual amount (even) or each year’s amount (uneven)'],
        ['PV','Present value of the year’s cash inflow','Calculated automatically']]);
  },
  calc(v){
    const man = $('dpp-dfsrc').value === 'manual';
    const inv = v.num('dpp-inv', {label:'Initial investment', min:0, minEx:true});
    const r = man ? 0 : v.num('dpp-rate', {label:'Discount rate', min:0, max:1000});
    const target = v.num('dpp-target', {label:'Target payback', min:0, minEx:true, optional:true});
    const cf = wDPP.read(v);
    if(!cf || bad(inv, r, target)) return null;
    const prec = $('dpp-dfprec').value, dd = man ? 4 : precDigits(prec);
    const rows = discountRows(cf, r, prec, cf.dfs);
    let cum = 0, k = -1, prevCum = 0;
    rows.forEach((x, i) => { const b = cum; cum += x.pv; x.cum = cum; if(k < 0 && cum >= inv - 1e-9){ k = i; prevCum = b; } });
    const table = {title:'Discounting table', head:['Year', 'Cash inflow', 'Discount factor' + (man ? '' : ` @ ${gen(r)}%`), 'Present value', 'Cumulative PV'],
      rows:[{cells:['0', rs(-inv), '1' + (dd ? '.' + '0'.repeat(Math.min(dd, 4)) : ''), rs(-inv), '—']}]
        .concat(rows.map((x, i) => ({cls:i === k ? 'fm-hl' : '', cells:[x.label, rs(x.cf), num(x.df, dd), rs(x.pv), rs(x.cum)]})))
        .concat([{cls:'total-row', cells:['Total', rs(sum(cf.flows)), '', rs(cum), '']}])};
    const steps = [{t:'Discount factor for each year', tex: man ? L`DF_n\ \text{taken from the table given in the question}` : L`DF_1=\dfrac{1}{(1+${T(r / 100)})^1}=${R(rows[0].df, dd)},\quad DF_2=\dfrac{1}{(1+${T(r / 100)})^2}=${R(rows[1] ? rows[1].df : 0, dd)},\ \dots`},
      {t:'Present value of each year', tex:L`PV_1=${T(rows[0].cf)}\times${T(rows[0].df, dd)}=${R(rows[0].pv, 2)},\ \dots\ (\text{see table})`}];
    const unit = cf.type === 'even' ? 'even' : 'uneven';
    const decide = p => paybackDecision(p, target, 'Discounted payback period');
    if(k < 0){
      return {alerts:[{kind:'error', html:`<strong>Investment not recovered in present-value terms.</strong> The cumulative PV of inflows is ${rs(cum)}, less than the investment of ${rs(inv)}. The discounted payback period exceeds the project life of ${cf.n} years (the NPV is negative).`}],
        tiles:[{label:'Discounted Payback', value:'Beyond ' + cf.n + ' years', hl:true}, {label:'Total PV of inflows', value:rs(cum)}, {label:'Shortfall', value:rs(inv - cum)}],
        decision:decide(null), tables:[table], steps};
    }
    const full = Math.abs(rows[k].cum - inv) < 1e-9;
    const completed = full ? rows[k].t : rows[k].t - 1;
    const unrec = inv - prevCum;
    const frac = full ? 0 : unrec / rows[k].pv;
    const p = completed + frac;
    steps.push({t:'Find where cumulative PV first reaches the investment of ' + rs(inv), html:`This happens in <strong>Year ${rows[k].label}</strong> (cumulative PV ${rs(rows[k].cum)}). Completed years = <strong>${completed}</strong>, PV recovered by then = <strong>${rs(prevCum)}</strong>.`});
    if(!full){
      steps.push({t:'Unrecovered investment', tex:L`${T(inv)}-${T(prevCum)}=${R(unrec, 2)}`});
      steps.push({t:'Fraction of the next year', tex:L`\dfrac{${T(unrec)}}{${T(rows[k].pv)}}=${R(frac, 4)}`});
    }
    steps.push({t:'Discounted payback period', tex:L`DPB=${completed}+${R(frac, 4)}=${R(p, 4)}\text{ years}`});
    return {
      tiles:[{label:'Discounted Payback Period', value:num(p, 2) + ' years', hl:true, sub:ym(p)}, {label:'Completed years', value:String(completed)},
        {label:'Unrecovered investment', value:rs(full ? 0 : unrec)}, {label:'Total PV of inflows', value:rs(cum)}],
      decision:decide(p), tables:[table], steps,
      meaning:`Measured in today’s money (discounted at ${man ? 'the given factors' : pct(r)}), the ${unit} cash inflows recover the investment of ${rs(inv)} in <strong>${ym(p)}</strong>. This is always longer than the simple payback period.`};
  },
  example(){ setv('dpp-inv', 100000); setv('dpp-rate', 10); wDPP.set({type:'even', n:5, even:30000}); }
});

/* ---------- C4. Net Present Value ---------- */
const wNPV = new CashFlows('npv', {terminal:true});
def({
  id:'npv', group:G_CB, no:4, title:'Net Present Value (NPV)', widgets:[wNPV],
  intro:'Present value of all future cash inflows minus the initial investment. Choose the individual discount-factor method (works for even and uneven flows) or the annuity-factor method (equal annual inflows only).',
  inputs:() => `<div class="field-grid">${seg('npv-method', 'Discounting method', [['individual','Individual discount factor method'], ['annuity','Annuity factor (PVAF) method']], 'individual')}</div>
    <div class="field-grid">${invField('npv')}
      ${sel('npv-dfsrc', 'Discount factors', [['calc','Calculate from the discount rate'], ['manual','Enter manually (given in the question)']], {value:'calc'})}
      ${fld('npv-rate', 'Discount rate / cost of capital (r)', {unit:'%', ph:'10'})}
      ${dfPrecField('npv')}
      ${fld('npv-pvaf', 'Annuity factor (PVAF) from table', {hidden:true, ph:'e.g. 3.791'})}
      ${fld('npv-dfn', 'Discount factor of final year (only for scrap value)', {hidden:true, ph:'e.g. 0.621'})}
    </div>${wNPV.html()}`,
  refresh(){
    const ann = radio('npv-method') === 'annuity', man = $('npv-dfsrc').value === 'manual';
    wNPV.setEvenOnly(ann);
    wNPV.setManual(!ann && man);
    show('npv-rate-field', !man); show('npv-dfprec-field', !man);
    show('npv-pvaf-field', ann && man); show('npv-dfn-field', ann && man);
    if(ann){
      setFormula('npv', L`PVAF=\dfrac{1-(1+r)^{-n}}{r}\qquad PV=\text{Annual Cash Inflow}\times PVAF\qquad NPV=PV-\text{Initial Investment}`,
        'Method 2 — annuity factor (equal annual cash inflows only)', [
          ['PVAF','Present value annuity factor for n years at r', man ? 'Enter from the annuity table given in the question' : 'Calculated automatically'],
          ['r','Discount rate / cost of capital','Percentage, e.g. 10'],
          ['n','Life of the project in years','Select the number of years'],
          [L`\text{Annual Cash Inflow}`,'Equal cash inflow every year','Amount in ₹'],
          [L`\text{Scrap}`,'Optional salvage value at end, discounted with DF of year n','Amount in ₹ (optional)']]);
    } else {
      setFormula('npv', L`DF=\dfrac{1}{(1+r)^n}\qquad PV=CF\times DF\qquad NPV=\sum PV\text{ of inflows}-\text{Initial Investment}`,
        'Method 1 — individual discount factor for each year', [
          ['DF','Discount factor for year n', man ? 'Enter each year’s DF from the table given in the question' : 'Calculated from r'],
          ['r','Discount rate / cost of capital','Percentage, e.g. 10'],
          ['n','Year number','Generated automatically'],
          ['CF','Cash inflow of the year','Annual amount (even) or each year’s amount (uneven)'],
          [L`\sum PV`,'Total present value of inflows','Calculated automatically']]);
    }
  },
  calc(v){
    const ann = radio('npv-method') === 'annuity', man = $('npv-dfsrc').value === 'manual';
    const inv = v.num('npv-inv', {label:'Initial investment', min:0, minEx:true});
    const r = man ? 0 : v.num('npv-rate', {label:'Discount rate', min:0, max:1000});
    const cf = wNPV.read(v);
    let pvafM = null, dfnM = null;
    if(ann && man){
      pvafM = v.num('npv-pvaf', {label:'PVAF', min:0, minEx:true});
      if(cf && cf.term) dfnM = v.num('npv-dfn', {label:'Final-year discount factor', min:0, minEx:true, max:1});
    }
    if(!cf || bad(inv, r, pvafM, dfnM)) return null;
    const prec = $('npv-dfprec').value, dd = man ? 4 : precDigits(prec);
    let pvIn, table, steps = [];
    if(ann){
      const pvaf = man ? pvafM : pvafAt(r, cf.n, prec);
      const pvA = cf.amt * pvaf;
      const dfn = cf.term ? (man ? dfnM : dfAt(r, cf.n, prec)) : null;
      const pvS = cf.term ? cf.term * dfn : 0;
      pvIn = pvA + pvS;
      const rowsA = [['1 – ' + cf.n, rs(cf.amt), num(pvaf, dd) + ' <span class="fm-dim">(PVAF)</span>', rs(pvA)]];
      if(cf.term) rowsA.push([cf.n + ' (Scrap)', rs(cf.term), num(dfn, dd) + ' <span class="fm-dim">(DF)</span>', rs(pvS)]);
      rowsA.push({cls:'total-row', cells:['Total PV of inflows', '', '', rs(pvIn)]}, ['Less: Initial investment', '', '', rs(-inv)], {cls:'total-row', cells:['NPV', '', '', rs(pvIn - inv)]});
      table = {title:'Present value using the annuity factor', head:['Year', 'Cash inflow', 'Factor' + (man ? '' : ` @ ${gen(r)}%`), 'Present value'], rows:rowsA};
      steps.push(man ? {t:'Annuity factor taken from the table given', tex:L`PVAF=${R(pvaf, dd)}`}
        : {t:'Present value annuity factor', tex:L`PVAF=\dfrac{1-(1+${T(r / 100)})^{-${cf.n}}}{${T(r / 100)}}=${R(pvaf, dd)}`});
      steps.push({t:'PV of the equal annual inflows', tex:L`PV=${T(cf.amt)}\times${T(pvaf, dd)}=${R(pvA, 2)}`});
      if(cf.term) steps.push({t:'PV of scrap value (discounted with the Year ' + cf.n + ' factor)', tex:L`${T(cf.term)}\times${T(dfn, dd)}=${R(pvS, 2)}`});
    } else {
      const rows = discountRows(cf, r, prec, cf.dfs);
      pvIn = sum(rows.map(x => x.pv));
      table = {title:'Discounting table', head:['Year', 'Cash flow', 'Discount factor' + (man ? '' : ` @ ${gen(r)}%`), 'Present value'],
        rows:rows.map(x => [x.label, rs(x.cf), num(x.df, dd), rs(x.pv)]).concat([
          {cls:'total-row', cells:['Total PV of inflows', '', '', rs(pvIn)]}, ['Less: Initial investment', '', '', rs(-inv)], {cls:'total-row', cells:['NPV', '', '', rs(pvIn - inv)]}])};
      if(!man) steps.push({t:'Discount factor for each year', tex:L`DF_n=\dfrac{1}{(1+${T(r / 100)})^n}:\quad DF_1=${R(rows[0].df, dd)}${rows[1] ? `,\\ DF_2=${R(rows[1].df, dd)}` : ''},\ \dots`});
      else steps.push({t:'Discount factors taken from the table given in the question', html:'See the discounting table.'});
      steps.push({t:'Present value of each cash flow (PV = CF × DF)', tex:L`${rows.slice(0, 3).map(x => `${T(x.cf)}\\times${T(x.df, dd)}=${R(x.pv, 2)}`).join(',\\quad ')}${rows.length > 3 ? ',\\ \\dots' : ''}`});
      steps.push({t:'Total PV of inflows', tex:L`\sum PV=${rows.map(x => T(x.pv, 2)).join('+')}=${R(pvIn, 2)}`});
    }
    const npv = pvIn - inv;
    steps.push({t:'Net present value', tex:L`NPV=${T(pvIn, 2)}-${T(inv)}=${R(npv, 2)}`});
    const k = judge(npv, 0, 2);
    return {
      tiles:[{label:'Net Present Value', value:rs(npv), hl:true}, {label:'Total PV of inflows', value:rs(pvIn)}, {label:'Initial investment', value:rs(inv)}],
      decision:{kind:k, text:k === 'accept' ? 'NPV is positive — the project earns more than the cost of capital and adds value.' : k === 'reject' ? 'NPV is negative — the project earns less than the cost of capital.' : 'NPV is zero — the project earns exactly the cost of capital.'},
      tables:[table], steps,
      meaning:`After discounting every inflow at ${man ? 'the given factors' : pct(r)}, the project is worth ${rs(pvIn)} today against a cost of ${rs(inv)}. It ${npv >= 0 ? 'adds' : 'destroys'} <strong>${rs(Math.abs(npv))}</strong> of value in today’s money.`};
  },
  example(){ setRadio('npv-method', 'individual'); setv('npv-inv', 100000); setv('npv-rate', 10); wNPV.set({type:'uneven', n:5, flows:[30000, 40000, 35000, 25000, 20000]}); }
});

/* ---------- C5. Profitability Index ---------- */
const wPI = new CashFlows('pi', {terminal:true});
def({
  id:'pi', group:G_CB, no:5, title:'Profitability Index (PI)', widgets:[wPI],
  intro:'Present value of inflows per rupee of investment. Use either formula; enter the PV (or NPV) directly if the question gives it, or calculate it from the cash flows.',
  inputs:() => `<div class="field-grid">
      ${seg('pi-formula', 'Formula', [['m1','PI = PV of inflows ÷ Investment'], ['m2','PI = 1 + NPV ÷ Investment']], 'm1')}
      ${sel('pi-src', 'Available information', [['pv','PV of cash inflows is given'], ['npv','NPV is given'], ['cf','Calculate PV from cash flows']], {value:'pv'})}
    </div>
    <div class="field-grid">${invField('pi')}
      ${fld('pi-pv', 'PV of cash inflows', {unit:'₹', ph:'120000'})}
      ${fld('pi-npv', 'Net present value (NPV)', {unit:'₹', ph:'20000', hidden:true, help:'May be negative.'})}
    </div>
    <div id="pi-cfbox" class="hidden">
      <div class="field-grid">
        ${sel('pi-dfsrc', 'Discount factors', [['calc','Calculate from the discount rate'], ['manual','Enter manually (given in the question)']], {value:'calc'})}
        ${fld('pi-rate', 'Discount rate / cost of capital (r)', {unit:'%', ph:'10'})}
        ${dfPrecField('pi')}
      </div>
      ${wPI.html()}
    </div>`,
  refresh(){
    const f = radio('pi-formula'), src = $('pi-src').value, man = $('pi-dfsrc').value === 'manual';
    show('pi-pv-field', src === 'pv'); show('pi-npv-field', src === 'npv'); show('pi-cfbox', src === 'cf');
    wPI.setManual(src === 'cf' && man);
    show('pi-rate-field', !man); show('pi-dfprec-field', !man);
    const rows = [[L`PV`,'Present value of all cash inflows', src === 'pv' ? 'Enter the PV given' : src === 'npv' ? 'Derived: PV = NPV + Investment' : 'Calculated from the cash flows'],
      [L`\text{Investment}`,'Initial investment (PV of outflows)','Amount in ₹'],
      ['NPV','Net present value = PV − Investment', src === 'npv' ? 'Enter the NPV given' : 'Calculated automatically']];
    setFormula('pi', f === 'm1' ? L`PI=\dfrac{\text{PV of Cash Inflows}}{\text{Initial Investment}}` : L`PI=1+\dfrac{NPV}{\text{Initial Investment}}`,
      f === 'm1' ? 'Formula 1 — benefit-cost ratio' : 'Formula 2 — using NPV', rows);
  },
  calc(v){
    const f = radio('pi-formula'), src = $('pi-src').value, man = $('pi-dfsrc').value === 'manual';
    const inv = v.num('pi-inv', {label:'Initial investment', min:0, minEx:true});
    let pv, npv, tables = [], steps = [];
    if(src === 'pv'){ pv = v.num('pi-pv', {label:'PV of cash inflows', min:0}); if(bad(inv, pv)) return null; npv = pv - inv; }
    else if(src === 'npv'){ npv = v.num('pi-npv', {label:'NPV'}); if(bad(inv, npv)) return null; pv = npv + inv;
      if(f === 'm1') steps.push({t:'PV of inflows from the NPV given', tex:L`PV=NPV+\text{Investment}=${T(npv)}+${T(inv)}=${R(pv, 2)}`}); }
    else {
      const r = man ? 0 : v.num('pi-rate', {label:'Discount rate', min:0, max:1000});
      const cf = wPI.read(v);
      if(!cf || bad(inv, r)) return null;
      const prec = $('pi-dfprec').value, dd = man ? 4 : precDigits(prec);
      const rows = discountRows(cf, r, prec, cf.dfs);
      pv = sum(rows.map(x => x.pv)); npv = pv - inv;
      tables.push({title:'Discounting table', head:['Year', 'Cash flow', 'Discount factor' + (man ? '' : ` @ ${gen(r)}%`), 'Present value'],
        rows:rows.map(x => [x.label, rs(x.cf), num(x.df, dd), rs(x.pv)]).concat([{cls:'total-row', cells:['Total PV of inflows', '', '', rs(pv)]}])});
      steps.push({t:'Total PV of inflows (from the discounting table)', tex:L`\sum PV=${rows.map(x => T(x.pv, 2)).join('+')}=${R(pv, 2)}`});
    }
    if(src !== 'npv' && f === 'm2') steps.push({t:'Net present value', tex:L`NPV=${T(pv, 2)}-${T(inv)}=${R(npv, 2)}`});
    const pi = f === 'm1' ? pv / inv : 1 + npv / inv;
    if(f === 'm1') steps.push({t:'Profitability index', tex:L`PI=\dfrac{${T(pv, 2)}}{${T(inv)}}=${R(pi, 4)}`});
    else steps.push({t:'Profitability index', tex:L`PI=1+\dfrac{${T(npv, 2)}}{${T(inv)}}=1+${T(npv / inv, 4)}=${R(pi, 4)}`});
    const k = judge(pi, 1, 4);
    return {
      tiles:[{label:'Profitability Index', value:num(pi, 4), hl:true}, {label:'PV of inflows', value:rs(pv)}, {label:'Initial investment', value:rs(inv)}, {label:'NPV', value:rs(npv)}],
      decision:{kind:k, text:k === 'accept' ? 'PI is greater than 1 — PV of inflows exceeds the investment.' : k === 'reject' ? 'PI is less than 1 — PV of inflows is below the investment.' : 'PI equals 1 — PV of inflows just equals the investment.'},
      tables, steps,
      meaning:`Every ₹ 1 invested returns <strong>₹ ${num(pi, 4)}</strong> in present-value terms. ${f === 'm1' ? 'Formula 2 (1 + NPV ÷ Investment)' : 'Formula 1 (PV ÷ Investment)'} gives the same answer.`};
  },
  example(){ setRadio('pi-formula', 'm1'); $('pi-src').value = 'cf'; refreshC(CALCS.pi); setv('pi-inv', 100000); setv('pi-rate', 10); wPI.set({type:'even', n:5, even:30000}); }
});

/* ---------- C6. Internal Rate of Return ---------- */
const wIRR = new CashFlows('irr', {terminal:true});
def({
  id:'irr', group:G_CB, no:6, title:'Internal Rate of Return (IRR)', widgets:[wIRR],
  intro:'The discount rate at which NPV becomes zero. NPV is computed at two trial rates — a lower rate giving a positive NPV and a higher rate giving a negative NPV — and the IRR is found by interpolation.',
  inputs:() => `<div class="field-grid">${invField('irr')}
      ${fld('irr-lo', 'Lower trial rate (L)', {unit:'%', ph:'15', help:'Should give a positive NPV.'})}
      ${fld('irr-hi', 'Higher trial rate (H)', {unit:'%', ph:'16', help:'Should give a negative NPV.'})}
      ${dfPrecField('irr')}
      ${fld('irr-coc', 'Cost of capital (optional)', {unit:'%', ph:'12', help:'For the accept / reject decision.'})}
    </div>${wIRR.html()}`,
  refresh(){
    setFormula('irr', L`IRR=L+\dfrac{NPV_L}{NPV_L-NPV_H}\times(H-L)`, 'Interpolation between two trial rates', [
      ['L','Lower discount rate, giving a positive NPV','Percentage, e.g. 15'],
      ['H','Higher discount rate, giving a negative NPV','Percentage, e.g. 16'],
      ['NPV_L','NPV at the lower rate','Calculated from the first table'],
      ['NPV_H','NPV at the higher rate','Calculated from the second table'],
      ['CF','Cash inflow of each year','Annual amount (even) or each year’s amount (uneven)']]);
  },
  calc(v){
    const inv = v.num('irr-inv', {label:'Initial investment', min:0, minEx:true});
    const lo = v.num('irr-lo', {label:'Lower rate', min:0, max:1000});
    let hi = v.num('irr-hi', {label:'Higher rate', min:0, max:1000});
    const coc = v.num('irr-coc', {label:'Cost of capital', min:0, max:1000, optional:true});
    const cf = wIRR.read(v);
    if(!bad(lo, hi) && hi <= lo){ hi = v.fail('irr-hi', 'Higher rate must be greater than the lower rate.'); }
    if(!cf || bad(inv, lo, hi, coc)) return null;
    const prec = $('irr-dfprec').value, dd = precDigits(prec);
    const mk = rate => {
      const rows = discountRows(cf, rate, prec, null);
      const pv = sum(rows.map(x => x.pv));
      return {rows, pv, npv:pv - inv, rate};
    };
    const A = mk(lo), B = mk(hi);
    const tbl = (X, name) => ({title:`${name} trial rate table — ${gen(X.rate)}%`, head:['Year', 'Cash flow', `Discount factor @ ${gen(X.rate)}%`, 'Present value'],
      rows:X.rows.map(x => [x.label, rs(x.cf), num(x.df, dd), rs(x.pv)]).concat([
        {cls:'total-row', cells:['Total PV of inflows', '', '', rs(X.pv)]}, ['Less: Initial investment', '', '', rs(-inv)], {cls:'total-row', cells:[`NPV @ ${gen(X.rate)}%`, '', '', rs(X.npv)]}])});
    const tables = [tbl(A, 'Lower'), tbl(B, 'Higher')];
    const steps = [
      {h:`NPV at the lower rate (${gen(lo)}%)`},
      {t:'Total PV of inflows', tex:L`\sum PV=${A.rows.map(x => T(x.pv, 2)).join('+')}=${R(A.pv, 2)}`},
      {t:'NPV at L', tex:L`NPV_L=${T(A.pv, 2)}-${T(inv)}=${R(A.npv, 2)}`},
      {h:`NPV at the higher rate (${gen(hi)}%)`},
      {t:'Total PV of inflows', tex:L`\sum PV=${B.rows.map(x => T(x.pv, 2)).join('+')}=${R(B.pv, 2)}`},
      {t:'NPV at H', tex:L`NPV_H=${T(B.pv, 2)}-${T(inv)}=${R(B.npv, 2)}`}];
    const exact = exactIRR(cf.flows, cf.term, inv);
    const sugg = exact === null ? '' : (() => { const a = Math.floor(exact); return ` For these cash flows the IRR is about ${num(exact, 2)}%, so try <strong>L = ${a}%</strong> and <strong>H = ${a + 1}%</strong>.`; })();
    const nl = rnd(A.npv, 2), nh = rnd(B.npv, 2);
    const baseTiles = [{label:`NPV at L (${gen(lo)}%)`, value:rs(A.npv)}, {label:`NPV at H (${gen(hi)}%)`, value:rs(B.npv)}];
    const decide = irr => {
      if(coc === null) return null;
      const k = judge(irr, coc, 2);
      return {kind:k, text:k === 'accept' ? `IRR of ${pct(irr)} is higher than the cost of capital of ${pct(coc)}.` : k === 'reject' ? `IRR of ${pct(irr)} is lower than the cost of capital of ${pct(coc)}.` : `IRR equals the cost of capital of ${pct(coc)}.`};
    };
    if(cf.type === 'even') steps.unshift({t:'Tip for choosing trial rates (even cash flows): payback factor', tex:L`\dfrac{\text{Investment}}{\text{Annual CF}}=\dfrac{${T(inv)}}{${T(cf.amt)}}=${R(inv / cf.amt, 4)}\ \Rightarrow\ \text{find the PVAF closest to this for } n=${cf.n}`});
    if(nl === 0 || nh === 0){
      const irr = nl === 0 ? lo : hi;
      steps.push({t:'NPV is exactly zero at one trial rate, so that rate is the IRR', tex:L`IRR=${R(irr)}\%`});
      return {tiles:[{label:'IRR', value:pct(irr), hl:true}, ...baseTiles], decision:decide(irr), tables, steps,
        meaning:`At ${pct(irr)} the present value of inflows exactly equals the investment.`};
    }
    if(A.npv > 0 && B.npv > 0 || A.npv < 0 && B.npv < 0){
      const both = A.npv > 0 ? 'positive' : 'negative';
      const fix = A.npv > 0 ? `the IRR is <strong>higher than ${gen(hi)}%</strong>. Increase the trial rates.` : `the IRR is <strong>lower than ${gen(lo)}%</strong>. Decrease the trial rates.`;
      return {alerts:[{kind:'error', html:`<strong>Trial rates must be adjusted.</strong> Both NPVs are ${both} (NPV<sub>L</sub> = ${rs(A.npv)}, NPV<sub>H</sub> = ${rs(B.npv)}), so the IRR does not lie between ${gen(lo)}% and ${gen(hi)}% — ${fix} Interpolation is not performed because it would give a misleading answer.${sugg}`}],
        tiles:baseTiles, tables, steps};
    }
    const alerts = [];
    if(A.npv < 0 && B.npv > 0){
      alerts.push({kind:'warn', html:`NPV is negative at the lower rate and positive at the higher rate. This happens with non-conventional cash flows (e.g. later outflows). The interpolation below still locates the rate where NPV crosses zero, but interpret it with care.`});
    }
    const diff = A.npv - B.npv;
    const irr = lo + A.npv / diff * (hi - lo);
    steps.push({h:'Interpolation'});
    steps.push({t:'Write the formula', tex:L`IRR=L+\dfrac{NPV_L}{NPV_L-NPV_H}\times(H-L)`});
    steps.push({t:'Substitute', tex:L`IRR=${T(lo)}+\dfrac{${T(A.npv, 2)}}{${T(A.npv, 2)}-${T(B.npv, 2)}}\times(${T(hi)}-${T(lo)})`});
    steps.push({t:'Simplify', tex:L`IRR=${T(lo)}+\dfrac{${T(A.npv, 2)}}{${T(diff, 2)}}\times${T(hi - lo)}=${T(lo)}+${T(A.npv / diff * (hi - lo), 4)}=${R(irr, 4)}\%`});
    if(hi - lo > 5) alerts.push({kind:'warn', html:`The trial rates are ${gen(hi - lo)} percentage points apart. Linear interpolation is most accurate when they are close (1–2 points apart).${sugg}`});
    const tiles = [{label:'IRR (interpolated)', value:pct(irr), hl:true}, ...baseTiles];
    if(exact !== null) tiles.push({label:'Exact IRR (iteration, for reference)', value:pct(exact)});
    return {alerts, tiles, decision:decide(irr), tables, steps,
      meaning:`The project earns an internal return of <strong>${pct(irr)}</strong> a year — the rate at which the present value of its inflows equals the investment of ${rs(inv)}.${coc !== null ? ` Compared with a cost of capital of ${pct(coc)}, the project ${irr >= coc ? 'meets' : 'does not meet'} the required return.` : ''}`};
  },
  example(){ setv('irr-inv', 100000); setv('irr-lo', 15); setv('irr-hi', 16); setv('irr-coc', 12); wIRR.set({type:'even', n:5, even:30000}); }
});

/* =====================================================================
   11. WORKING CAPITAL CALCULATORS
   ===================================================================== */
const G_WC = 'Working Capital';
const WC_NOTE = '<strong>Convention check:</strong> standard textbook formulas are used. Choose 360 or 365 days, and average or opening/closing balances, to match your professor’s method.';

/** Balance (average or opening/closing) + annual base. px e.g. 'dcp-deb'. */
function periodFields(px, lab){
  return `<div class="field-grid">
    ${sel(px + '-am', lab.avg + ' given as', [['avg','Average balance'], ['oc','Opening & closing balances']], {value:'avg'})}
    ${fld(px + '-avg', 'Average ' + lc(lab.avg), {unit:'₹', ph:lab.ph1 || ''})}
    ${fld(px + '-op', 'Opening ' + lc(lab.avg), {unit:'₹', hidden:true})}
    ${fld(px + '-cl', 'Closing ' + lc(lab.avg), {unit:'₹', hidden:true})}
    ${fld(px + '-base', lab.base, {unit:'₹', ph:lab.ph2 || '', help:lab.baseHelp || ''})}
  </div>`;
}
function periodRefresh(px){
  const oc = $(px + '-am').value === 'oc';
  show(px + '-avg-field', !oc); show(px + '-op-field', oc); show(px + '-cl-field', oc);
}
function periodRead(v, px, lab, days){
  const oc = $(px + '-am').value === 'oc';
  let avg, o = null, c = null;
  if(oc){
    o = v.num(px + '-op', {label:'Opening balance', min:0});
    c = v.num(px + '-cl', {label:'Closing balance', min:0});
    avg = (o + c) / 2;
  } else avg = v.num(px + '-avg', {label:'Average balance', min:0});
  const base = v.num(px + '-base', {label:lab.base, min:0, minEx:true});
  if(bad(avg, base, o, c)) return null;
  const period = avg / base * days;
  const turnover = avg > 0 ? base / avg : null;
  const steps = [];
  if(oc) steps.push({t:'Average ' + lc(lab.avg), tex:L`\dfrac{\text{Opening}+\text{Closing}}{2}=\dfrac{${T(o)}+${T(c)}}{2}=${R(avg, 2)}`});
  if(turnover !== null) steps.push({t:lab.ratio + ' (turnover ratio)', tex:L`\dfrac{${T(base)}}{${T(avg, 2)}}=${R(turnover, 4)}\text{ times}`});
  steps.push({t:lab.name, tex:L`\dfrac{${T(avg, 2)}}{${T(base)}}\times${days}=${R(period, 2)}\text{ days}`});
  return {avg, base, period, turnover, steps, o, c, oc};
}
const PERIODS = {
  rm:  {name:'Raw material storage period', short:'R', avg:'Raw material stock', base:'Annual raw material consumed', ratio:'Raw material turnover', baseHelp:'Opening RM + Purchases − Closing RM.', ph1:'40000', ph2:'480000'},
  wip: {name:'Work-in-progress (conversion) period', short:'W', avg:'Work-in-progress stock', base:'Annual cost of production', ratio:'WIP turnover', ph1:'25000', ph2:'750000'},
  fg:  {name:'Finished goods storage period', short:'F', avg:'Finished goods stock', base:'Annual cost of goods sold', ratio:'Finished goods turnover', ph1:'50000', ph2:'800000'},
  deb: {name:'Debtors collection period', short:'D', avg:'Debtors (receivables)', base:'Annual credit sales', ratio:'Debtors turnover', baseHelp:'If all sales are on credit, enter total sales.', ph1:'100000', ph2:'1200000'},
  cred:{name:'Creditors payment period', short:'C', avg:'Creditors (payables)', base:'Annual credit purchases', ratio:'Creditors turnover', baseHelp:'If all purchases are on credit, enter total purchases.', ph1:'60000', ph2:'480000'}
};

/* ---------- D1. Inventory Holding Period ---------- */
def({
  id:'ihp', group:G_WC, no:1, title:'Inventory Holding Period', convention:WC_NOTE,
  intro:'How many days inventory is held before it is used or sold. Calculate it for total inventory, or separately for raw materials, work-in-progress and finished goods.',
  inputs:() => `<div class="field-grid">${seg('ihp-method', 'Calculate for', [['overall','Total inventory'], ['comp','Raw material, WIP & finished goods separately']], 'overall')}${daysField('ihp')}</div>
    <div id="ihp-overall">${periodFields('ihp-inv', {avg:'Inventory', base:'Annual cost of goods sold', baseHelp:'Use cost of goods sold (or sales, if that is what your question specifies).', ph1:'80000', ph2:'960000'})}</div>
    <div id="ihp-comp" class="hidden">
      ${sub('Raw materials', periodFields('ihp-rm', PERIODS.rm))}
      ${sub('Work-in-progress', periodFields('ihp-wip', PERIODS.wip))}
      ${sub('Finished goods', periodFields('ihp-fg', PERIODS.fg))}
    </div>`,
  refresh(){
    const comp = radio('ihp-method') === 'comp';
    show('ihp-overall', !comp); show('ihp-comp', comp);
    ['inv', 'rm', 'wip', 'fg'].forEach(k => periodRefresh('ihp-' + k));
    if(!comp){
      setFormula('ihp', L`\text{Inventory Holding Period}=\dfrac{\text{Average Inventory}}{\text{Cost of Goods Sold}}\times\text{Days in year}`, 'Equivalent to Days ÷ Inventory turnover ratio', [
        [L`\text{Average Inventory}`,'(Opening + Closing) ÷ 2','Average, or opening and closing stock'],
        [L`\text{Cost of Goods Sold}`,'Annual cost of goods sold','Amount in ₹'],
        [L`\text{Days}`,'Days in the year','365 or 360']]);
    } else {
      setFormula('ihp', L`R=\dfrac{\text{Avg RM}}{\text{RM consumed}}\times365\qquad W=\dfrac{\text{Avg WIP}}{\text{Cost of production}}\times365\qquad F=\dfrac{\text{Avg FG}}{\text{COGS}}\times365`, 'Total inventory holding period = R + W + F', [
        ['R','Raw material storage period (days)','RM stock and annual RM consumed'],
        ['W','Work-in-progress (conversion) period (days)','WIP stock and annual cost of production'],
        ['F','Finished goods storage period (days)','FG stock and annual cost of goods sold']]);
    }
  },
  calc(v){
    const days = +$('ihp-days').value;
    if(radio('ihp-method') === 'overall'){
      const r = periodRead(v, 'ihp-inv', {name:'Inventory holding period', avg:'Inventory', base:'Annual cost of goods sold', ratio:'Inventory turnover'}, days);
      if(!r) return null;
      return {tiles:[{label:'Inventory Holding Period', value:num(r.period, 2) + ' days', hl:true}, {label:'Inventory turnover ratio', value:r.turnover === null ? '—' : num(r.turnover, 2) + ' times'}, {label:'Average inventory', value:rs(r.avg)}, {label:'Cost of goods sold', value:rs(r.base)}],
        steps:r.steps, meaning:`Inventory stays in stock for about <strong>${num(r.period, 0)} days</strong> on average before it is sold. A shorter period means less money tied up in stock.`};
    }
    const res = {};
    ['rm', 'wip', 'fg'].forEach(k => { res[k] = periodRead(v, 'ihp-' + k, PERIODS[k], days); });
    if(!res.rm || !res.wip || !res.fg) return null;
    const total = res.rm.period + res.wip.period + res.fg.period;
    const steps = [];
    ['rm', 'wip', 'fg'].forEach(k => { steps.push({h:PERIODS[k].name}); steps.push(...res[k].steps); });
    steps.push({h:'Total'}, {t:'Total inventory holding period', tex:L`R+W+F=${T(res.rm.period, 2)}+${T(res.wip.period, 2)}+${T(res.fg.period, 2)}=${R(total, 2)}\text{ days}`});
    return {
      tiles:[{label:'Total Inventory Holding Period', value:num(total, 2) + ' days', hl:true}, {label:'Raw material period', value:num(res.rm.period, 2) + ' days'}, {label:'WIP period', value:num(res.wip.period, 2) + ' days'}, {label:'Finished goods period', value:num(res.fg.period, 2) + ' days'}],
      tables:[{title:'Component-wise inventory holding period', head:['Component', 'Average stock', 'Annual base', 'Per-day base', 'Period (days)'], leftFirst:true,
        rows:['rm', 'wip', 'fg'].map(k => [PERIODS[k].name, rs(res[k].avg), rs(res[k].base) + ` <span class="fm-dim">(${lc(PERIODS[k].base.replace('Annual ', ''))})</span>`, rs(res[k].base / days), num(res[k].period, 2)])
          .concat([{cls:'total-row', cells:['Total inventory holding period', '', '', '', num(total, 2)]}])}],
      steps, meaning:`Materials spend about ${num(res.rm.period, 0)} days in store, ${num(res.wip.period, 0)} days in production and ${num(res.fg.period, 0)} days as finished goods — <strong>${num(total, 0)} days</strong> in total.`};
  },
  example(){ setRadio('ihp-method', 'comp'); refreshC(CALCS.ihp);
    setv('ihp-rm-avg', 40000); setv('ihp-rm-base', 480000); setv('ihp-wip-avg', 25000); setv('ihp-wip-base', 750000); setv('ihp-fg-avg', 50000); setv('ihp-fg-base', 800000); }
});

/* ---------- D2 / D3. Debtors & Creditors ---------- */
function simplePeriodCalc(id, no, key, title, intro, formulaTex, rows, meaningFn, ex){
  def({
    id, group:G_WC, no, title, intro, convention:WC_NOTE,
    inputs:() => `<div class="field-grid">${daysField(id)}</div>${periodFields(id + '-' + key, PERIODS[key])}`,
    refresh(){ periodRefresh(id + '-' + key); setFormula(id, formulaTex, 'Equivalent to Days ÷ turnover ratio', rows); },
    calc(v){
      const days = +$(id + '-days').value;
      const r = periodRead(v, id + '-' + key, PERIODS[key], days); if(!r) return null;
      return {tiles:[{label:PERIODS[key].name, value:num(r.period, 2) + ' days', hl:true}, {label:PERIODS[key].ratio + ' ratio', value:r.turnover === null ? '—' : num(r.turnover, 2) + ' times'},
        {label:'Average ' + lc(PERIODS[key].avg), value:rs(r.avg)}, {label:PERIODS[key].base, value:rs(r.base)}],
        steps:r.steps, meaning:meaningFn(r)};
    },
    example(){ ex(); }
  });
}
simplePeriodCalc('dcp', 2, 'deb', 'Debtors Collection Period',
  'The average number of days customers take to pay for credit sales. Include bills receivable in debtors if the question gives them.',
  L`\text{Debtors Collection Period}=\dfrac{\text{Average Debtors}}{\text{Credit Sales}}\times\text{Days in year}`,
  [[L`\text{Average Debtors}`,'(Opening + Closing debtors & bills receivable) ÷ 2','Average, or opening and closing balances'],
   [L`\text{Credit Sales}`,'Annual credit sales','Amount in ₹ (total sales if all sales are on credit)'],
   [L`\text{Days}`,'Days in the year','365 or 360']],
  r => `Customers take about <strong>${num(r.period, 0)} days</strong> on average to pay. Cash from sales is tied up in receivables for this long.`,
  () => { setv('dcp-deb-avg', 100000); setv('dcp-deb-base', 1200000); });
simplePeriodCalc('cpp', 3, 'cred', 'Creditors Payment Period',
  'The average number of days the business takes to pay its suppliers for credit purchases. Include bills payable in creditors if given.',
  L`\text{Creditors Payment Period}=\dfrac{\text{Average Creditors}}{\text{Credit Purchases}}\times\text{Days in year}`,
  [[L`\text{Average Creditors}`,'(Opening + Closing creditors & bills payable) ÷ 2','Average, or opening and closing balances'],
   [L`\text{Credit Purchases}`,'Annual credit purchases','Amount in ₹ (total purchases if all are on credit)'],
   [L`\text{Days}`,'Days in the year','365 or 360']],
  r => `The business takes about <strong>${num(r.period, 0)} days</strong> on average to pay suppliers. This credit reduces the working capital the business needs to finance itself.`,
  () => { setv('cpp-cred-avg', 60000); setv('cpp-cred-base', 480000); });

/* ---------- D4. Operating Cycle ---------- */
const OC_KEYS = ['rm', 'wip', 'fg', 'deb', 'cred'];
def({
  id:'oc', group:G_WC, no:4, title:'Operating Cycle', convention:WC_NOTE,
  intro:'The time from buying raw materials to collecting cash from customers. For each component, enter the days directly or calculate them from balances. Mark a component “Not applicable” if it does not apply (e.g. RM and WIP for a trading firm).',
  inputs:() => `<div class="field-grid">${daysField('oc')}</div>` + OC_KEYS.map(k => sub(PERIODS[k].name + ` (${PERIODS[k].short})`,
      `<div class="field-grid">${sel('oc-' + k + '-mode', 'How is this given?', [['direct','Period in days given'], ['calc','Calculate from balances'], ['na','Not applicable (0 days)']], {value:'direct'})}
       ${fld('oc-' + k + '-dval', PERIODS[k].name, {unit:'days', ph:'30'})}</div>
       <div id="oc-${k}-calcbox" class="hidden">${periodFields('oc-' + k, PERIODS[k])}</div>`)).join(''),
  refresh(){
    OC_KEYS.forEach(k => { const m = $('oc-' + k + '-mode').value; show('oc-' + k + '-dval-field', m === 'direct'); show('oc-' + k + '-calcbox', m === 'calc'); periodRefresh('oc-' + k); });
    setFormula('oc', L`\text{Gross Operating Cycle}=R+W+F+D\qquad\text{Net Operating Cycle}=R+W+F+D-C`, 'All periods in days', [
      ['R','Raw material storage period','Days, or RM stock ÷ RM consumed × Days'],
      ['W','Work-in-progress (conversion) period','Days, or WIP ÷ cost of production × Days'],
      ['F','Finished goods storage period','Days, or FG ÷ cost of goods sold × Days'],
      ['D','Debtors collection period','Days, or Debtors ÷ credit sales × Days'],
      ['C','Creditors payment period (deferral)','Days, or Creditors ÷ credit purchases × Days']]);
  },
  calc(v){
    const days = +$('oc-days').value;
    const res = {}, steps = [];
    let ok = true;
    OC_KEYS.forEach(k => {
      const m = $('oc-' + k + '-mode').value;
      if(m === 'na'){ res[k] = {period:0, how:'Not applicable'}; return; }
      if(m === 'direct'){
        const d = v.num('oc-' + k + '-dval', {label:PERIODS[k].name, min:0});
        if(bad(d)){ ok = false; return; }
        res[k] = {period:d, how:'Given'};
        return;
      }
      const r = periodRead(v, 'oc-' + k, PERIODS[k], days);
      if(!r){ ok = false; return; }
      res[k] = {period:r.period, how:`${rs(r.avg)} ÷ ${rs(r.base)} × ${days}`};
      steps.push({h:PERIODS[k].name}); steps.push(...r.steps);
    });
    if(!ok) return null;
    const gross = res.rm.period + res.wip.period + res.fg.period + res.deb.period;
    const net = gross - res.cred.period;
    steps.push({h:'Operating cycle'});
    steps.push({t:'Gross operating cycle', tex:L`R+W+F+D=${T(res.rm.period, 2)}+${T(res.wip.period, 2)}+${T(res.fg.period, 2)}+${T(res.deb.period, 2)}=${R(gross, 2)}\text{ days}`});
    steps.push({t:'Net operating cycle (cash conversion cycle)', tex:L`\text{Gross}-C=${T(gross, 2)}-${T(res.cred.period, 2)}=${R(net, 2)}\text{ days}`});
    const tiles = [{label:'Net Operating Cycle', value:num(net, 2) + ' days', hl:true}, {label:'Gross Operating Cycle', value:num(gross, 2) + ' days'}];
    if(net > 0) tiles.push({label:'Operating cycles per year', value:num(days / net, 2), sub:`${days} ÷ ${num(net, 2)}`});
    const alerts = net < 0 ? [{kind:'info', html:'The net operating cycle is negative: suppliers are paid after cash is collected from customers, so suppliers finance the operations.'}] : [];
    if(net > 0) steps.push({t:'Number of operating cycles in a year', tex:L`\dfrac{${days}}{${T(net, 2)}}=${R(days / net, 2)}`});
    return {alerts, tiles,
      tables:[{title:'Operating cycle computation', head:['Component', 'Basis', 'Days'], leftCols:2,
        rows:OC_KEYS.slice(0, 4).map(k => [PERIODS[k].name + ` (${PERIODS[k].short})`, res[k].how, num(res[k].period, 2)])
          .concat([{cls:'total-row', cells:['Gross operating cycle', 'R + W + F + D', num(gross, 2)]},
            ['Less: ' + PERIODS.cred.name + ' (C)', res.cred.how, '(' + num(res.cred.period, 2) + ')'],
            {cls:'total-row', cells:['Net operating cycle', 'Gross − C', num(net, 2)]}])}],
      steps, meaning:`It takes <strong>${num(gross, 0)} days</strong> to turn cash spent on materials back into cash from customers. Supplier credit covers ${num(res.cred.period, 0)} of those days, so the business must finance <strong>${num(net, 0)} days</strong> of operations from its own working capital.`};
  },
  example(){ $('oc-rm-mode').value = 'calc'; refreshC(CALCS.oc); setv('oc-rm-avg', 40000); setv('oc-rm-base', 480000);
    setv('oc-wip-dval', 15); setv('oc-fg-dval', 25); setv('oc-deb-dval', 30); setv('oc-cred-dval', 20); }
});

/* ---------- D5. Working Capital Requirement ---------- */
const WCR_DIRECT = {
  ca:[['rm','Raw material stock'], ['wip','Work-in-progress'], ['fg','Finished goods stock'], ['deb','Debtors / receivables'], ['cash','Cash & bank balance'], ['oca','Other current assets (prepaid etc.)']],
  cl:[['cred','Creditors for materials'], ['wages','Outstanding wages'], ['oh','Outstanding overheads / expenses'], ['ocl','Other current liabilities']]
};
def({
  id:'wcr', group:G_WC, no:5, title:'Working Capital Requirement',
  convention:'<strong>Convention check:</strong> standard textbook estimation statement. Confirm with your professor: (1) whether debtors are valued at cost or at selling price, (2) the WIP completion assumption (commonly 100% materials and 50% labour & overheads), and (3) whether the contingency margin is applied to net working capital (used here).',
  intro:'Estimate the net working capital a business needs, item by item: current assets minus current liabilities, plus a safety margin. Use the detailed cost-per-unit statement, or enter component amounts directly.',
  inputs:() => `<div class="field-grid">${seg('wcr-mode', 'Method', [['stmt','Estimation statement (cost per unit)'], ['direct','Component amounts given directly']], 'stmt')}</div>
    <div id="wcr-stmt">
      ${sub('Activity and cost per unit', `<div class="field-grid">
        ${fld('wcr-units', 'Annual production / sales (units)', {ph:'60000', help:'Assumes production = sales.'})}
        ${fld('wcr-rm', 'Raw material cost per unit', {unit:'₹', ph:'40'})}
        ${fld('wcr-lab', 'Direct labour (wages) per unit', {unit:'₹', ph:'15'})}
        ${fld('wcr-oh', 'Overheads per unit', {unit:'₹', ph:'25', help:'Exclude depreciation (non-cash).'})}
        ${fld('wcr-sp', 'Selling price per unit', {unit:'₹', ph:'100', help:'Needed only when debtors are valued at selling price.'})}</div>`)}
      ${sub('Holding / credit periods', `<div class="field-grid">
        ${sel('wcr-punit', 'Periods are given in', [['12','Months'], ['52','Weeks'], ['365','Days (365-day year)'], ['360','Days (360-day year)']], {value:'12'})}
        ${fld('wcr-p-rm', 'Raw materials held in stock', {unit:'mths', ph:'1'})}
        ${fld('wcr-p-wip', 'Work-in-progress period', {unit:'mths', ph:'0.5'})}
        ${fld('wcr-wip-rm', 'WIP: material completion', {unit:'%', val:'100', help:'Usually 100%.'})}
        ${fld('wcr-wip-conv', 'WIP: labour & overhead completion', {unit:'%', val:'50', help:'Usually 50%.'})}
        ${fld('wcr-p-fg', 'Finished goods held in stock', {unit:'mths', ph:'1'})}
        ${fld('wcr-p-deb', 'Credit allowed to debtors', {unit:'mths', ph:'2'})}
        ${sel('wcr-deb-basis', 'Value debtors at', [['cost','Total cost'], ['sales','Selling price']], {value:'cost'})}
        ${fld('wcr-p-cred', 'Credit allowed by suppliers', {unit:'mths', ph:'1'})}
        ${fld('wcr-p-lab', 'Lag in payment of wages', {unit:'mths', ph:'0.5'})}
        ${fld('wcr-p-oh', 'Lag in payment of overheads', {unit:'mths', ph:'1'})}</div>
        <small class="fm-help">Leave a period blank (or 0) if the question does not mention it.</small>`)}
      ${sub('Cash and safety margin', `<div class="field-grid">
        ${fld('wcr-cash', 'Cash balance to be maintained', {unit:'₹', ph:'20000'})}
        ${fld('wcr-cont', 'Contingency / safety margin', {unit:'%', ph:'10', help:'Percentage added to net working capital.'})}</div>`)}
    </div>
    <div id="wcr-direct" class="hidden">
      ${sub('Current assets', `<div class="field-grid">${WCR_DIRECT.ca.map(([k, t]) => fld('wcr-d-' + k, t, {unit:'₹'})).join('')}</div>`)}
      ${sub('Current liabilities', `<div class="field-grid">${WCR_DIRECT.cl.map(([k, t]) => fld('wcr-d-' + k, t, {unit:'₹'})).join('')}</div>`)}
      ${sub('Safety margin', `<div class="field-grid">${fld('wcr-d-cont', 'Contingency / safety margin', {unit:'%', ph:'10'})}</div>`)}
      <small class="fm-help">Leave any item blank if it is not given.</small>
    </div>`,
  refresh(){
    const st = radio('wcr-mode') === 'stmt';
    show('wcr-stmt', st); show('wcr-direct', !st);
    const pu = $('wcr-punit').value, u = pu === '12' ? 'mths' : pu === '52' ? 'wks' : 'days';
    document.querySelectorAll('#wcr-stmt .fm-unit .adorn.suffix').forEach(s => { s.textContent = u; });
    if(st){
      setFormula('wcr', L`\text{Item}=\text{Annual units}\times\text{Cost per unit}\times\dfrac{\text{Period}}{${pu === '12' ? '12' : pu === '52' ? '52' : pu}}\qquad \text{WCR}=(CA-CL)+\text{Contingency}`,
        'Each current asset / liability is the annual amount for the relevant element, multiplied by the fraction of the year it is held / outstanding', [
          [L`\text{RM stock}`,'Units × RM cost × RM holding period','RM cost per unit and holding period'],
          [L`\text{WIP}`,'Units × (RM × RM% + (Labour + OH) × conversion%) × WIP period','Costs, completion % and WIP period'],
          [L`\text{FG stock}`,'Units × total cost × FG holding period','Holding period'],
          [L`\text{Debtors}`,'Units × total cost (or selling price) × credit period','Credit period and valuation basis'],
          [L`\text{Creditors}`,'Units × RM cost × supplier credit period','Supplier credit period'],
          [L`\text{O/s wages, OH}`,'Units × cost per unit × lag in payment','Lag periods'],
          [L`\text{Contingency}`,'Safety margin % × net working capital','Percentage']]);
    } else {
      setFormula('wcr', L`\text{Net Working Capital}=\text{Current Assets}-\text{Current Liabilities}\qquad\text{WCR}=\text{NWC}+\text{Contingency}`, 'Enter the amount of each component given in the question', [
        [L`CA`,'Total current assets (stock, debtors, cash …)','Each amount in ₹'],
        [L`CL`,'Total current liabilities (creditors, outstanding expenses …)','Each amount in ₹'],
        [L`\text{Contingency}`,'Safety margin % × net working capital','Percentage (optional)']]);
    }
  },
  calc(v){
    if(radio('wcr-mode') === 'direct'){
      const val = {};
      [...WCR_DIRECT.ca, ...WCR_DIRECT.cl].forEach(([k, t]) => { val[k] = v.num('wcr-d-' + k, {label:t, min:0, optional:true}); });
      const cont = v.num('wcr-d-cont', {label:'Contingency', min:0, max:100, optional:true});
      if(!v.ok) return null;
      const ca = sum(WCR_DIRECT.ca.map(([k]) => val[k] || 0)), cl = sum(WCR_DIRECT.cl.map(([k]) => val[k] || 0));
      if(ca === 0){ v.fail('wcr-d-rm', 'Enter at least one current asset.'); return null; }
      return wcrResult(WCR_DIRECT.ca.filter(([k]) => val[k]).map(([k, t]) => [t, '', val[k]]), WCR_DIRECT.cl.filter(([k]) => val[k]).map(([k, t]) => [t, '', val[k]]), ca, cl, cont || 0, null);
    }
    const units = v.num('wcr-units', {label:'Annual units', min:0, minEx:true});
    const rm = v.num('wcr-rm', {label:'Raw material cost', min:0});
    const lab = v.num('wcr-lab', {label:'Labour cost', min:0});
    const oh = v.num('wcr-oh', {label:'Overheads', min:0});
    const basis = $('wcr-deb-basis').value;
    const sp = v.num('wcr-sp', {label:'Selling price', min:0, minEx:true, optional:basis !== 'sales'});
    const P = {};
    ['rm', 'wip', 'fg', 'deb', 'cred', 'lab', 'oh'].forEach(k => { P[k] = v.num('wcr-p-' + k, {label:'Period', min:0, optional:true}); });
    const wr = v.num('wcr-wip-rm', {label:'Material completion', min:0, max:100});
    const wc = v.num('wcr-wip-conv', {label:'Conversion completion', min:0, max:100});
    const cash = v.num('wcr-cash', {label:'Cash balance', min:0, optional:true});
    const cont = v.num('wcr-cont', {label:'Contingency', min:0, max:100, optional:true});
    if(!v.ok) return null;
    if(rm + lab + oh <= 0){ v.fail('wcr-rm', 'Enter at least one element of cost per unit.'); return null; }
    const ppy = +$('wcr-punit').value, ul = ppy === 12 ? 'months' : ppy === 52 ? 'weeks' : 'days';
    const cost = rm + lab + oh;
    const fr = p => (p || 0) / ppy;
    const per = p => `${gen(p || 0)}/${ppy}`;
    const U = num(units, 0);
    const wipUnit = rm * wr / 100 + (lab + oh) * wc / 100;
    const debUnit = basis === 'sales' ? sp : cost;
    const CA = [], CL = [];
    if(P.rm)  CA.push(['Raw material stock', `${U} × ₹${gen(rm)} × ${per(P.rm)}`, units * rm * fr(P.rm)]);
    if(P.wip) CA.push(['Work-in-progress', `${U} × ₹${gen(rnd(wipUnit, 4))} × ${per(P.wip)}  <span class="fm-dim">(RM ${gen(wr)}%, labour & OH ${gen(wc)}%)</span>`, units * wipUnit * fr(P.wip)]);
    if(P.fg)  CA.push(['Finished goods stock', `${U} × ₹${gen(cost)} × ${per(P.fg)}`, units * cost * fr(P.fg)]);
    if(P.deb) CA.push([`Debtors (at ${basis === 'sales' ? 'selling price' : 'cost'})`, `${U} × ₹${gen(debUnit)} × ${per(P.deb)}`, units * debUnit * fr(P.deb)]);
    if(cash)  CA.push(['Cash balance', 'Given', cash]);
    if(P.cred) CL.push(['Creditors for raw materials', `${U} × ₹${gen(rm)} × ${per(P.cred)}`, units * rm * fr(P.cred)]);
    if(P.lab)  CL.push(['Outstanding wages', `${U} × ₹${gen(lab)} × ${per(P.lab)}`, units * lab * fr(P.lab)]);
    if(P.oh)   CL.push(['Outstanding overheads', `${U} × ₹${gen(oh)} × ${per(P.oh)}`, units * oh * fr(P.oh)]);
    if(!CA.length){ v.fail('wcr-p-rm', 'Enter at least one holding / credit period or a cash balance.'); return null; }
    const ca = sum(CA.map(x => x[2])), cl = sum(CL.map(x => x[2]));
    const costSheet = {title:'Cost per unit (cost sheet)', head:['Element', 'Per unit', `Annual (× ${U} units)`], leftFirst:true,
      rows:[['Raw materials', rs(rm), rs(units * rm)], ['Direct labour', rs(lab), rs(units * lab)], ['Overheads', rs(oh), rs(units * oh)],
        {cls:'total-row', cells:['Total cost', rs(cost), rs(units * cost)]}]
        .concat(sp ? [['Profit', rs(sp - cost), rs(units * (sp - cost))], {cls:'total-row', cells:['Selling price', rs(sp), rs(units * sp)]}] : [])};
    const extra = [{t:'Total cost per unit', tex:L`${T(rm)}+${T(lab)}+${T(oh)}=${R(cost)}`}];
    if(P.wip) extra.push({t:'WIP cost per unit', tex:L`${T(rm)}\times${T(wr / 100)}+(${T(lab)}+${T(oh)})\times${T(wc / 100)}=${R(wipUnit)}`});
    extra.push({t:`Each item = annual units × cost per unit × period ÷ ${ppy} (periods in ${ul})`, html:'See the statement for every item’s calculation.'});
    return wcrResult(CA, CL, ca, cl, cont || 0, costSheet, extra);
  },
  example(){ setRadio('wcr-mode', 'stmt'); refreshC(CALCS.wcr);
    setv('wcr-units', 60000); setv('wcr-rm', 40); setv('wcr-lab', 15); setv('wcr-oh', 25); setv('wcr-sp', 100);
    setv('wcr-p-rm', 1); setv('wcr-p-wip', 0.5); setv('wcr-p-fg', 1); setv('wcr-p-deb', 2); setv('wcr-p-cred', 1); setv('wcr-p-lab', 0.5); setv('wcr-p-oh', 1);
    setv('wcr-cash', 20000); setv('wcr-cont', 10); }
});
function wcrResult(CA, CL, ca, cl, contPct, costSheet, extraSteps){
  const nwc = ca - cl, cont = nwc * contPct / 100, wcr = nwc + cont;
  const rows = [{sec:'A. Current Assets'}, ...CA.map(([a, b, c]) => [a, b, rs(c)]), {cls:'total-row', cells:['Total current assets (A)', '', rs(ca)]},
    {sec:'B. Current Liabilities'}, ...(CL.length ? CL.map(([a, b, c]) => [a, b, rs(c)]) : [['None', '', rs(0)]]), {cls:'total-row', cells:['Total current liabilities (B)', '', rs(cl)]},
    {cls:'total-row', cells:['Net working capital (A − B)', '', rs(nwc)]}];
  if(contPct) rows.push(['Add: Contingency / safety margin', `${gen(contPct)}% of ${rs(nwc)}`, rs(cont)]);
  rows.push({cls:'total-row fm-grand', cells:['Working capital requirement', '', rs(wcr)]});
  const tables = [];
  if(costSheet) tables.push(costSheet);
  tables.push({title:'Statement of working capital requirement', head:['Particulars', 'Calculation', 'Amount (₹)'], leftCols:2, rows});
  const steps = (extraSteps || []).slice();
  steps.push({t:'Total current assets', tex:L`${CA.map(x => T(x[2], 2)).join('+')}=${R(ca, 2)}`});
  if(CL.length) steps.push({t:'Total current liabilities', tex:L`${CL.map(x => T(x[2], 2)).join('+')}=${R(cl, 2)}`});
  steps.push({t:'Net working capital', tex:L`CA-CL=${T(ca, 2)}-${T(cl, 2)}=${R(nwc, 2)}`});
  if(contPct) steps.push({t:'Contingency', tex:L`${T(nwc, 2)}\times${T(contPct / 100)}=${R(cont, 2)}`});
  steps.push({t:'Working capital requirement', tex:L`${T(nwc, 2)}${contPct ? '+' + T(cont, 2) : ''}=${R(wcr, 2)}`});
  return {tiles:[{label:'Working Capital Requirement', value:rs(wcr), hl:true}, {label:'Total current assets', value:rs(ca)}, {label:'Total current liabilities', value:rs(cl)}, {label:'Net working capital', value:rs(nwc)}].concat(contPct ? [{label:`Contingency (${gen(contPct)}%)`, value:rs(cont)}] : []),
    tables, steps, meaning:`The business needs about <strong>${rs(wcr)}</strong> of working capital to run its operating cycle smoothly${contPct ? `, including a ${gen(contPct)}% safety margin` : ''}. This amount must be financed from long-term or short-term sources.`};
}

/* =====================================================================
   12. MOUNT
   ===================================================================== */
const main = document.querySelector('main.content');
ORDER.forEach(id => {
  const s = document.createElement('section');
  s.className = 'tab-panel hidden fm-section';
  s.id = 'tab-' + id;
  main.appendChild(s);
  build(CALCS[id]);
  wire(CALCS[id]);
});

/* Sidebar: collapsible groups, top-bar title, scroll to top on navigation */
const nav = $('tabs');
if(window.matchMedia && window.matchMedia('(max-width:800px)').matches){
  // On small screens keep only the active group expanded so content stays near the top.
  nav.querySelectorAll('.nav-group').forEach(g => {
    if(!g.querySelector('button.active')){ g.classList.remove('open'); g.querySelector('[data-group-toggle]').setAttribute('aria-expanded', 'false'); }
  });
}
nav.addEventListener('click', e => {
  const t = e.target.closest('[data-group-toggle]');
  if(t){
    const g = t.closest('.nav-group');
    g.classList.toggle('open');
    t.setAttribute('aria-expanded', g.classList.contains('open'));
    return;
  }
  const b = e.target.closest('button[data-tab]');
  if(!b) return;
  const g = b.closest('.nav-group');
  const sub = $('topbar-sub');
  if(sub && g) sub.textContent = '/ ' + g.dataset.title + ' — ' + b.textContent.trim();
  window.scrollTo(0, 0);
});

/* Expose for testing / debugging only */
window.FinSightFM = {CALCS, run, keCore, kpCore, kdCore, dfAt, pvafAt, exactIRR};
})();
