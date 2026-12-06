/* ShapeField — mô hình hóa trường vô hướng bằng hàm dạng thực nghiệm (theo luận văn "Mô hình hóa trường nhiệt độ … bằng hàm dạng").
   Toàn bộ tính toán chạy trong trình duyệt. */
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let toastT; function toast(m, ms = 4000) { const e = $('#toast'); e.textContent = m; e.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('show'), ms); }
function parseNum(v) {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').trim().replace(/[−–]/g, '-').replace(/\s/g, ''); if (!s) return NaN;
  if (s.includes(',') && !s.includes('.')) s = s.replace(',', '.'); else s = s.replace(/,/g, '');
  const n = Number(s); return Number.isFinite(n) ? n : NaN;
}
const isNum = v => Number.isFinite(parseNum(v));
const sig = (v, p = 4) => !Number.isFinite(v) ? '—' : Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(p - 1).replace('e', 'E') : String(+v.toPrecision(p));
const fx = (v, d = 2) => Number.isFinite(v) ? v.toFixed(d) : '—';

/* ================= STATE ================= */
const TERMS = [['1', '1'], ['x', 'x'], ['y', 'y'], ['z', 'z'], ['xy', 'x·y'], ['xz', 'x·z'], ['yz', 'y·z'], ['xyz', 'x·y·z'], ['x2', 'x²'], ['y2', 'y²'], ['z2', 'z²'], ['x3', 'x³'], ['y3', 'y³'], ['z3', 'z³']];
const TERM_LABEL = Object.fromEntries(TERMS);
const PRESETS = { matlab: ['1', 'x', 'y', 'z', 'x2', 'y2', 'z2', 'xz'], thesis: ['1', 'x', 'y', 'z', 'xy', 'yz', 'xz', 'xyz'], linear: ['1', 'x', 'y', 'z'], quad: ['1', 'x', 'y', 'z', 'xy', 'xz', 'yz', 'x2', 'y2', 'z2'] };
function termVal(id, x, y, z) {
  switch (id) { case '1': return 1; case 'x': return x; case 'y': return y; case 'z': return z; case 'xy': return x * y; case 'xz': return x * z; case 'yz': return y * z; case 'xyz': return x * y * z;
    case 'x2': return x * x; case 'y2': return y * y; case 'z2': return z * z; case 'x3': return x * x * x; case 'y3': return y * y * y; case 'z3': return z * z * z; }
  return NaN;
}
const newState = () => ({
  name: 'Dự án mới', param: 'Nhiệt độ', unit: '°C', lunit: 'mm', n: 8,
  sources: Array.from({ length: 8 }, () => ['', '', '']),
  bounds: { xmin: '', xmax: '', ymin: '', ymax: '', zmin: '', zmax: '' },
  mode: 'direct', raw: [], direct: [], incSrc: false,
  terms: [...PRESETS.matlab],
  intens: Array(8).fill(''), fModel: 'exp', cmap: 'jet', grid: 14, lo: '', hi: '',
  val: [], vSame: true, plane: 'xy', pos: 50, iso: true, view: { az: -37.5, el: 30 }, clang: 'vi'
});
let S = newState();
let R = {}; // kết quả tính (không lưu)
const save = () => { try { localStorage.setItem('sf_state', JSON.stringify(S)); } catch {} };
function load() { try { const s = JSON.parse(localStorage.getItem('sf_state') || 'null'); if (s) S = Object.assign(newState(), s); } catch {} }

/* ================= GRID EDITOR (dán từ Excel) ================= */
function gridEditor(el, cols, rows, opts = {}) {
  const render = () => {
    el.innerHTML = `<table class="grid"><tr><th>#</th>${cols.map(c => `<th>${esc(c)}</th>`).join('')}${opts.fixed ? '' : '<th></th>'}</tr>` +
      rows.map((r, i) => `<tr><td class="rn">${opts.rowLabel ? esc(opts.rowLabel(i)) : i + 1}</td>${cols.map((_, j) => `<td><input data-r="${i}" data-c="${j}" value="${esc(r[j] ?? '')}"></td>`).join('')}${opts.fixed ? '' : `<td><button class="sm danger" data-del="${i}" title="Xóa dòng">×</button></td>`}</tr>`).join('') + '</table>' +
      (opts.fixed ? '' : `<div class="row tight" style="padding:4px 6px"><button class="sm" data-add>+ Dòng</button><button class="sm danger" data-clear>Xóa hết</button><span class="muted small">${rows.length} dòng</span></div>`);
  };
  el.oninput = e => { const t = e.target; if (t.dataset.r == null) return; rows[+t.dataset.r][+t.dataset.c] = t.value; save(); opts.onChange && opts.onChange(); };
  el.onclick = e => {
    if (e.target.dataset.del != null) { rows.splice(+e.target.dataset.del, 1); render(); save(); }
    else if (e.target.hasAttribute('data-add')) { rows.push(cols.map(() => '')); render(); save(); }
    else if (e.target.hasAttribute('data-clear')) { if (confirm('Xóa hết dữ liệu trong bảng này?')) { rows.length = 0; render(); save(); } }
  };
  el.onpaste = e => {
    const t = e.target; if (t.dataset.r == null) return;
    const txt = e.clipboardData.getData('text/plain'); if (!/[\t\n]/.test(txt.trim())) return;
    e.preventDefault();
    const lines = txt.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map(l => l.split('\t'));
    const r0 = +t.dataset.r, c0 = +t.dataset.c;
    lines.forEach((l, i) => { if (opts.fixed && r0 + i >= rows.length) return; while (rows.length <= r0 + i) rows.push(cols.map(() => '')); l.forEach((v, j) => { if (c0 + j < cols.length) rows[r0 + i][c0 + j] = v.trim(); }); });
    render(); save(); toast(`Đã dán ${lines.length} dòng.`); opts.onChange && opts.onChange();
  };
  render(); return { render };
}
function fitRows(rows, ncol) { rows.forEach(r => { while (r.length < ncol) r.push(''); r.length = ncol; }); }

/* ================= LINEAR ALGEBRA & STATS ================= */
// Bình phương tối thiểu bằng Gram–Schmidt cải tiến (trực giao hóa 2 lần), chuẩn hóa cột, tự loại cột đa cộng tuyến.
function lstsq(A, y) {
  const m = A.length, p = A[0].length, norms = [], cols = [];
  for (let j = 0; j < p; j++) { const c = A.map(r => r[j]); const nr = Math.hypot(...c); norms.push(nr); cols.push(nr > 0 ? c.map(v => v / nr) : c); }
  const Q = [], keep = [], Rm = [];
  for (let j = 0; j < p; j++) {
    if (!(norms[j] > 0)) continue;
    const v = cols[j].slice(), rcol = Array(Q.length).fill(0);
    for (let pass = 0; pass < 2; pass++) for (let l = 0; l < Q.length; l++) { let d = 0; for (let i = 0; i < m; i++) d += Q[l][i] * v[i]; rcol[l] += d; for (let i = 0; i < m; i++) v[i] -= d * Q[l][i]; }
    const nv = Math.hypot(...v);
    if (nv < 1e-9 || Q.length >= m) continue; // đa cộng tuyến hoặc hết bậc tự do
    Q.push(v.map(x => x / nv)); keep.push(j); rcol.push(nv); Rm.push(rcol);
  }
  const k = Q.length, R = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => j >= i ? Rm[j][i] : 0));
  const qty = Q.map(q => q.reduce((s, qi, i) => s + qi * y[i], 0)), bs = Array(k).fill(0);
  for (let i = k - 1; i >= 0; i--) { let s = qty[i]; for (let j = i + 1; j < k; j++) s -= R[i][j] * bs[j]; bs[i] = s / R[i][i]; }
  const Ri = Array.from({ length: k }, () => Array(k).fill(0)); // R^-1 (tam giác trên)
  for (let i = k - 1; i >= 0; i--) { Ri[i][i] = 1 / R[i][i]; for (let j = i + 1; j < k; j++) { let s = 0; for (let l = i + 1; l <= j; l++) s += R[i][l] * Ri[l][j]; Ri[i][j] = -s / R[i][i]; } }
  const beta = Array(p).fill(0), covDiagScaled = Array(p).fill(NaN), aliased = Array(p).fill(true);
  keep.forEach((j, a) => { beta[j] = bs[a] / norms[j]; aliased[j] = false; let s = 0; for (let l = 0; l < k; l++) s += Ri[a][l] * Ri[a][l]; covDiagScaled[j] = s / (norms[j] * norms[j]); });
  return { beta, aliased, rank: k, covDiag: covDiagScaled };
}
function lgamma(x) { const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x); x -= 1; let a = c[0]; const t = x + g + 0.5; for (let i = 1; i < 9; i++) a += c[i] / (x + i); return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a); }
function betacf(a, b, x) { let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < 1e-300) d = 1e-300; d = 1 / d; let h = d;
  for (let m = 1; m <= 300; m++) { const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2)); d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2)); d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-14) break; } return h; }
function ibeta(a, b, x) { if (x <= 0) return 0; if (x >= 1) return 1; const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x)); return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b; }
const pT = (t, df) => df > 0 && Number.isFinite(t) ? ibeta(df / 2, 0.5, df / (df + t * t)) : NaN;
const pF = (F, d1, d2) => d1 > 0 && d2 > 0 && Number.isFinite(F) ? ibeta(d2 / 2, d1 / 2, d2 / (d2 + d1 * F)) : NaN;
const fmtP = p => !Number.isFinite(p) ? '—' : p < 0.001 ? '<0.001' : p.toFixed(3);

/* ================= STEP 2: HỆ SỐ ẢNH HƯỞNG ================= */
const nCols = () => S.n;
function sourcesXYZ() { return S.sources.map(r => r.map(parseNum)); }
function computeN() {
  const n = S.n, pts = [], diag = [];
  if (S.mode === 'raw') {
    const groups = new Map();
    for (const r of S.raw) { const vals = r.slice(1).map(parseNum); if (!String(r[0] ?? '').trim() || vals.some(v => !Number.isFinite(v))) continue; const k = String(r[0]).trim(); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(vals); }
    for (const [id, rows] of groups) {
      const [x, y, z] = rows[0];
      if (rows.length < n) { diag.push({ id, err: `chỉ có ${rows.length} lần đo, cần ≥ ${n}` }); continue; }
      const A = rows.map(r => r.slice(3, 3 + n)), t = rows.map(r => r[3 + n]);
      const sol = lstsq(A, t);
      if (sol.rank < n) { diag.push({ id, err: 'các lần đo không độc lập (ma trận suy biến) — cần thay đổi cường độ các nguồn khác nhau hơn' }); continue; }
      const res = t.map((ti, i) => ti - A[i].reduce((s, a, j) => s + a * sol.beta[j], 0));
      pts.push({ id, x, y, z, N: sol.beta, src: false });
      diag.push({ id, rows: rows.length, rmse: Math.sqrt(res.reduce((s, e) => s + e * e, 0) / res.length) });
    }
  } else {
    S.direct.forEach((r, i) => { const v = r.map(parseNum); if (v.slice(0, 3 + n).some(q => !Number.isFinite(q))) return; pts.push({ id: 'P' + (i + 1), x: v[0], y: v[1], z: v[2], N: v.slice(3, 3 + n), src: false }); });
  }
  if (S.incSrc) sourcesXYZ().forEach((c, i) => { if (c.every(Number.isFinite)) pts.push({ id: 'Nguồn ' + (i + 1), x: c[0], y: c[1], z: c[2], N: Array.from({ length: n }, (_, j) => +(i === j)), src: true }); });
  R.points = pts; R.ndiag = diag;
  return pts;
}
function renderN() {
  const pts = R.points || [], n = S.n;
  const sums = pts.map(p => p.N.reduce((a, b) => a + b, 0));
  const bad = R.ndiag.filter(d => d.err);
  let h = bad.length ? `<div class="badbox">${bad.map(d => `Điểm <b>${esc(d.id)}</b>: ${esc(d.err)}`).join('<br>')}</div>` : '';
  if (pts.length) {
    const dev = Math.max(...sums.filter((_, i) => !pts[i].src).map(s => Math.abs(s - 1)), 0);
    h += dev > 0.2 ? `<div class="warnbox">Tổng ΣNᵢ tại một số điểm lệch xa 1 (lệch lớn nhất ${fx(dev, 3)}). Với trường xếp chồng thuần (không có nguồn ngoài), ΣNᵢ ≈ 1. Lệch lớn thường do sai số đo, ảnh hưởng của môi trường ngoài, hoặc số lần đo vừa đủ n (nhạy với nhiễu) — nên đo nhiều hơn n lần tại mỗi điểm.</div>`
      : `<div class="okbox">Tổng ΣNᵢ tại các điểm khảo sát gần 1 (lệch lớn nhất ${fx(dev, 3)}) — phù hợp nguyên lý xếp chồng.</div>`;
  }
  h += `<div class="gridwrap"><table><tr><th class="l">Điểm</th><th>x</th><th>y</th><th>z</th>${Array.from({ length: n }, (_, i) => `<th>N${i + 1}</th>`).join('')}<th>ΣN</th>${S.mode === 'raw' ? '<th>RMSE giải hệ</th>' : ''}</tr>` +
    pts.map((p, k) => `<tr><td class="l">${esc(p.id)}</td><td>${sig(p.x, 6)}</td><td>${sig(p.y, 6)}</td><td>${sig(p.z, 6)}</td>${p.N.map(v => `<td>${sig(v, 4)}</td>`).join('')}<td><b>${sig(sums[k], 4)}</b></td>${S.mode === 'raw' ? `<td>${p.src ? '' : sig(R.ndiag.find(d => d.id === p.id)?.rmse, 3)}</td>` : ''}</tr>`).join('') + '</table></div>';
  $('#n-out').innerHTML = h;
  $('#n-status').textContent = `✓ ${pts.filter(p => !p.src).length} điểm khảo sát${S.incSrc ? ` + ${pts.filter(p => p.src).length} nguồn` : ''}.`;
}

/* ================= STEP 3: HỒI QUY ================= */
function regress() {
  const pts = R.points || computeN(); const terms = S.terms;
  if (!terms.length) throw new Error('Chọn ít nhất một số hạng.');
  const m = pts.length, p = terms.length;
  if (m < 2) throw new Error('Chưa có điểm khảo sát.');
  const A = pts.map(q => terms.map(t => termVal(t, q.x, q.y, q.z)));
  const hasInt = terms.includes('1');
  R.models = Array.from({ length: S.n }, (_, i) => {
    const y = pts.map(q => q.N[i]), f = lstsq(A, y);
    const pred = A.map(r => r.reduce((s, a, j) => s + a * f.beta[j], 0)), res = y.map((v, k) => v - pred[k]);
    const SSE = res.reduce((s, e) => s + e * e, 0), ym = y.reduce((a, b) => a + b, 0) / m;
    const SST = hasInt ? y.reduce((s, v) => s + (v - ym) ** 2, 0) : y.reduce((s, v) => s + v * v, 0);
    const k = f.rank, dfE = m - k, dfR = hasInt ? k - 1 : k, MSE = dfE > 0 ? SSE / dfE : NaN, SSR = SST - SSE;
    const R2 = SST > 0 ? 1 - SSE / SST : NaN, adj = dfE > 0 ? 1 - (1 - R2) * (m - (hasInt ? 1 : 0)) / dfE : NaN;
    const F = dfE > 0 && dfR > 0 ? (SSR / dfR) / MSE : NaN, pFv = pF(F, dfR, dfE);
    const coefs = terms.map((t, j) => { const se = dfE > 0 && !f.aliased[j] ? Math.sqrt(MSE * f.covDiag[j]) : NaN, tv = f.beta[j] / se; return { term: t, b: f.beta[j], se, t: tv, p: pT(tv, dfE), aliased: f.aliased[j] }; });
    return { i, coefs, pred, y, SSE, SST, SSR, dfE, dfR, MSE, R2, adj, F, p: pFv, S: Math.sqrt(MSE), rank: k };
  });
  R.m = m; R.p = p; R.regTerms = [...terms];
  return R.models;
}
function Nexp(i, x, y, z) { const md = R.models[i]; let s = 0; for (const c of md.coefs) s += c.b * termVal(c.term, x, y, z); return s; }
function eqHTML(md, i) {
  let s = `N<sub>${i + 1}</sub> = `, first = true;
  for (const c of md.coefs) { if (c.aliased) continue; const v = c.b, a = Math.abs(v); if (v === 0) continue;
    const num = a >= 1e4 || a < 1e-3 ? (() => { const e = Math.floor(Math.log10(a)); return `${+(a / 10 ** e).toPrecision(5)}·10<sup>${e}</sup>`; })() : String(+a.toPrecision(6));
    s += `${first ? (v < 0 ? '−' : '') : (v < 0 ? ' − ' : ' + ')}${num}${c.term === '1' ? '' : '·' + TERM_LABEL[c.term].replace(/²/g, '<sup>2</sup>').replace(/³/g, '<sup>3</sup>').replace(/·/g, '')}`; first = false; }
  return first ? s + '0' : s;
}
function eqText(md, i, matlab = false) {
  const mt = { '1': '', x: 'X', y: 'Y', z: 'Z', xy: 'X.*Y', xz: 'X.*Z', yz: 'Y.*Z', xyz: 'X.*Y.*Z', x2: 'X.^2', y2: 'Y.^2', z2: 'Z.^2', x3: 'X.^3', y3: 'Y.^3', z3: 'Z.^3' };
  const pt = { '1': '', x: 'x', y: 'y', z: 'z', xy: 'x*y', xz: 'x*z', yz: 'y*z', xyz: 'x*y*z', x2: 'x^2', y2: 'y^2', z2: 'z^2', x3: 'x^3', y3: 'y^3', z3: 'z^3' };
  const parts = md.coefs.filter(c => !c.aliased && c.b !== 0).map(c => { const v = c.b.toPrecision(10).replace(/\.?0+(e|$)/, '$1'); const t = (matlab ? mt : pt)[c.term]; return (c.b < 0 ? ' - ' : ' + ') + v.replace('-', '') + (t ? (matlab ? '.*' : '*') + t : ''); });
  let s = parts.join('').replace(/^ \+ /, '').replace(/^ - /, '-'); return `N${i + 1} = ${s || '0'}`;
}
function renderReg() {
  const md = R.models; if (!md) return;
  const R2s = md.map(q => q.R2), dfE = md[0].dfE, alias = R.regTerms.filter((t, j) => md.some(q => q.coefs[j].aliased));
  let h = `<div class="kpis"><div class="kpi"><b>${R.m}</b><span>điểm hồi quy</span></div><div class="kpi"><b>${R.p}</b><span>số hạng / hàm</span></div><div class="kpi"><b>${dfE}</b><span>bậc tự do sai số</span></div>
    <div class="kpi"><b>${fx(Math.min(...R2s), 3)} – ${fx(Math.max(...R2s), 3)}</b><span>R² các hàm Nᵢ</span></div><div class="kpi"><b>${md.filter(q => q.p < 0.05).length}/${md.length}</b><span>hàm có ý nghĩa (ANOVA, p &lt; 0,05)</span></div></div>`;
  if (dfE <= 0) h += `<div class="warnbox">Số điểm (${R.m}) ≤ số hệ số hữu hiệu — hồi quy trở thành nội suy chính xác (đi qua mọi điểm), không còn bậc tự do để kiểm định thống kê. Nên thêm điểm khảo sát, bật "Đưa chính các nguồn vào hồi quy", hoặc chọn dạng hàm ít số hạng hơn.</div>`;
  else if (dfE <= 2) h += `<div class="warnbox">Chỉ còn ${dfE} bậc tự do sai số — các p-value và R² rất kém tin cậy. Nên có ít nhất 3–5 điểm khảo sát nhiều hơn số hệ số.</div>`;
  if (alias.length) h += `<div class="warnbox">Số hạng bị loại do đa cộng tuyến (dữ liệu không đủ phân biệt): <b>${alias.map(t => TERM_LABEL[t]).join(', ')}</b>. Nguyên nhân thường gặp: các điểm khảo sát nằm gần trên một đường/mặt (vd. y tỉ lệ với x).</div>`;
  $('#reg-summary').innerHTML = h;
  $('#reg-out').innerHTML = md.map((q, i) => `<details ${i === 0 ? 'open' : ''}><summary><b>N${i + 1}</b> — R² = ${fx(q.R2, 4)}, R² hiệu chỉnh = ${fx(q.adj, 4)}, S = ${sig(q.S, 3)}, F = ${sig(q.F, 4)}, p = <span class="${q.p < 0.05 ? 'sig' : 'nsig'}">${fmtP(q.p)}</span></summary>
    <div class="eq">${eqHTML(q, i)}</div>
    <div class="two"><div><table><tr><th class="l">Số hạng</th><th>Hệ số</th><th>SE</th><th>t</th><th>p</th></tr>${q.coefs.map(c => `<tr><td class="l">${TERM_LABEL[c.term]}</td>${c.aliased ? '<td colspan="4" class="muted">bị loại (đa cộng tuyến)</td>' : `<td>${sig(c.b, 6)}</td><td>${sig(c.se, 3)}</td><td>${sig(c.t, 3)}</td><td class="${c.p < 0.05 ? 'sig' : ''}">${fmtP(c.p)}</td>`}</tr>`).join('')}</table></div>
    <div><table><tr><th class="l">Nguồn biến thiên</th><th>DF</th><th>SS</th><th>MS</th><th>F</th><th>p</th></tr>
      <tr><td class="l">Hồi quy</td><td>${q.dfR}</td><td>${sig(q.SSR, 4)}</td><td>${sig(q.SSR / q.dfR, 4)}</td><td>${sig(q.F, 4)}</td><td>${fmtP(q.p)}</td></tr>
      <tr><td class="l">Sai số</td><td>${q.dfE}</td><td>${sig(q.SSE, 4)}</td><td>${sig(q.MSE, 4)}</td><td></td><td></td></tr>
      <tr><td class="l">Tổng</td><td>${q.dfR + q.dfE}</td><td>${sig(q.SST, 4)}</td><td></td><td></td><td></td></tr></table></div></div></details>`).join('');
  // biểu đồ
  const pal = palette(S.n);
  $('#ch-parity').innerHTML = svgChart({ xLabel: 'Nᵢ thực nghiệm', yLabel: 'Nᵢ hồi quy', diag: true, legendCols: 2,
    series: md.map((q, i) => ({ name: 'N' + (i + 1), color: pal[i], marker: true, line: false, pts: q.y.map((v, k) => [v, q.pred[k]]) })) });
  const pts = R.points, sums = pts.map(p => [p.N.reduce((a, b) => a + b, 0), md.reduce((s, q) => s + q.pred[pts.indexOf(p)], 0)]);
  $('#ch-sum').innerHTML = svgChart({ xLabel: 'Điểm khảo sát', yLabel: 'ΣNᵢ', cats: pts.map(p => p.id), refY: 1,
    series: [{ name: 'Từ số liệu', color: '#0072B2', marker: true, line: true, pts: sums.map((s, k) => [k, s[0]]) }, { name: 'Từ hàm hồi quy', color: '#D55E00', marker: true, line: true, dash: true, pts: sums.map((s, k) => [k, s[1]]) }] });
}

/* ================= HÀM DẠNG LÝ THUYẾT (8 nút) ================= */
function bounds() { const b = S.bounds, v = k => parseNum(b[k]); return { x0: v('xmin'), x1: v('xmax'), y0: v('ymin'), y1: v('ymax'), z0: v('zmin'), z1: v('zmax') }; }
function theoInfo() {
  if (S.n !== 8) return null; const B = bounds(); if (Object.values(B).some(v => !Number.isFinite(v))) return null;
  const xc = (B.x0 + B.x1) / 2, yc = (B.y0 + B.y1) / 2, zc = (B.z0 + B.z1) / 2, a = (B.x1 - B.x0) / 2, b = (B.y1 - B.y0) / 2, c = (B.z1 - B.z0) / 2;
  const sg = sourcesXYZ().map(([x, y, z]) => [(x - xc) / a, (y - yc) / b, (z - zc) / c]);
  if (sg.some(v => v.some(q => !Number.isFinite(q) || Math.abs(Math.abs(q) - 1) > 0.03))) return null;
  const sgn = sg.map(v => v.map(Math.sign)); if (new Set(sgn.map(v => v.join())).size !== 8) return null;
  return { xc, yc, zc, a, b, c, sgn };
}
function Ntheo(i, x, y, z) { const T = R.theo; const r = (x - T.xc) / T.a, s = (y - T.yc) / T.b, t = (z - T.zc) / T.c, g = T.sgn[i]; return (1 + r * g[0]) * (1 + s * g[1]) * (1 + t * g[2]) / 8; }
function theoFormula(i) { const T = R.theo, g = T.sgn[i], f = (sgn, v, c, h) => `(1 ${sgn > 0 ? '+' : '−'} (${v} ${c >= 0 ? '−' : '+'} ${Math.abs(c)})/${h})`; return `N${i + 1} = ⅛·${f(g[0], 'x', T.xc, T.a)}·${f(g[1], 'y', T.yc, T.b)}·${f(g[2], 'z', T.zc, T.c)}`; }

/* ================= STEP 4: TRƯỜNG ================= */
const intens = () => S.intens.map(parseNum);
function fieldFn(model = S.fModel, th = intens()) {
  if (model === 'theo') { if (!R.theo) throw new Error('Hàm dạng lý thuyết cần đúng 8 nguồn đặt tại 8 đỉnh của miền hộp.'); return (x, y, z) => { let s = 0; for (let i = 0; i < S.n; i++) s += th[i] * Ntheo(i, x, y, z); return s; }; }
  if (!R.models) throw new Error('Chưa hồi quy hàm dạng (tab 3).');
  return (x, y, z) => { let s = 0; for (let i = 0; i < S.n; i++) s += th[i] * Nexp(i, x, y, z); return s; };
}
function checkReady() {
  const B = bounds(); if (Object.values(B).some(v => !Number.isFinite(v))) throw new Error('Chưa nhập đủ biên miền khảo sát (tab 1).');
  if (B.x1 <= B.x0 || B.y1 <= B.y0 || B.z1 <= B.z0) throw new Error('Biên miền không hợp lệ (min phải nhỏ hơn max).');
  if (intens().some(v => !Number.isFinite(v))) throw new Error('Chưa nhập đủ cường độ tại các nguồn (tab 4).');
  return B;
}
function fieldStats(model = S.fModel) {
  const B = checkReady(), f = fieldFn(model), N = 26, vals = [];
  let mn = { v: Infinity }, mx = { v: -Infinity };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) {
    const x = B.x0 + (B.x1 - B.x0) * i / (N - 1), y = B.y0 + (B.y1 - B.y0) * j / (N - 1), z = B.z0 + (B.z1 - B.z0) * k / (N - 1), v = f(x, y, z); vals.push(v);
    if (v < mn.v) mn = { v, x, y, z }; if (v > mx.v) mx = { v, x, y, z };
  }
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length, sd = Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length);
  const th = intens(), tmin = Math.min(...th), tmax = Math.max(...th), out = vals.filter(v => v < tmin - 1e-9 || v > tmax + 1e-9).length / vals.length;
  const lo = parseNum(S.lo), hi = parseNum(S.hi), inT = Number.isFinite(lo) && Number.isFinite(hi) ? vals.filter(v => v >= lo && v <= hi).length / vals.length : NaN;
  // tinh chỉnh cực trị
  const ex = extremes(f, B);
  return { mean, sd, cv: sd / Math.abs(mean) * 100, min: ex.min, max: ex.max, outFrac: out, tmin, tmax, inT, lo, hi, model, vals };
}
function nelderMead(fn, x0, step = 0.08, iters = 300) {
  const n = x0.length; let pts = [x0.slice()]; for (let i = 0; i < n; i++) { const p = x0.slice(); p[i] = p[i] + (p[i] > 0.5 ? -step : step); pts.push(p); }
  let fv = pts.map(fn);
  for (let it = 0; it < iters; it++) {
    const idx = fv.map((v, i) => i).sort((a, b) => fv[a] - fv[b]); pts = idx.map(i => pts[i]); fv = idx.map(i => fv[i]);
    if (Math.abs(fv[n] - fv[0]) < 1e-14 * (1 + Math.abs(fv[0])) && it > 20) break;
    const c = Array(n).fill(0); for (let i = 0; i < n; i++) for (let d = 0; d < n; d++) c[d] += pts[i][d] / n;
    const xr = c.map((v, d) => v + (v - pts[n][d])), fr = fn(xr);
    if (fr < fv[0]) { const xe = c.map((v, d) => v + 2 * (v - pts[n][d])), fe = fn(xe); if (fe < fr) { pts[n] = xe; fv[n] = fe; } else { pts[n] = xr; fv[n] = fr; } }
    else if (fr < fv[n - 1]) { pts[n] = xr; fv[n] = fr; }
    else { const xc = c.map((v, d) => v + 0.5 * (pts[n][d] - v)), fc = fn(xc); if (fc < fv[n]) { pts[n] = xc; fv[n] = fc; } else { for (let i = 1; i <= n; i++) { pts[i] = pts[i].map((v, d) => pts[0][d] + 0.5 * (v - pts[0][d])); fv[i] = fn(pts[i]); } } }
  }
  const b = fv.indexOf(Math.min(...fv)); return { x: pts[b], f: fv[b] };
}
const clamp01 = u => u.map(v => Math.min(1, Math.max(0, v)));
function unitToXYZ(u, B) { const c = clamp01(u); return [B.x0 + c[0] * (B.x1 - B.x0), B.y0 + c[1] * (B.y1 - B.y0), B.z0 + c[2] * (B.z1 - B.z0)]; }
function extremes(f, B) {
  const N = 9, grid = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) { const u = [i / (N - 1), j / (N - 1), k / (N - 1)]; grid.push({ u, v: f(...unitToXYZ(u, B)) }); }
  const pen = u => u.reduce((s, v) => s + (v < 0 ? v * v : v > 1 ? (v - 1) ** 2 : 0), 0) * 1e6;
  const opt = sgn => { const starts = grid.slice().sort((a, b) => sgn * (b.v - a.v)).slice(0, 6); let best = null;
    for (const s of starts) { const r = nelderMead(u => -sgn * f(...unitToXYZ(u, B)) + pen(u), s.u); const xyz = unitToXYZ(r.x, B), v = f(...xyz); if (!best || sgn * (v - best.v) > 0) best = { v, x: xyz[0], y: xyz[1], z: xyz[2] }; } return best; };
  return { max: opt(1), min: opt(-1) };
}
function inverse(k, nWant) {
  const B = checkReady(), f = fieldFn(), st = R.stats || fieldStats();
  if (k < st.min.v || k > st.max.v) return { none: true, min: st.min.v, max: st.max.v };
  const N = 12, grid = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let l = 0; l < N; l++) { const u = [i / (N - 1), j / (N - 1), l / (N - 1)]; grid.push({ u, d: Math.abs(f(...unitToXYZ(u, B)) - k) }); }
  grid.sort((a, b) => a.d - b.d);
  const starts = []; for (const g of grid) { if (starts.every(s => Math.hypot(...s.u.map((v, i) => v - g.u[i])) > 0.22)) starts.push(g); if (starts.length >= nWant * 3) break; }
  const pen = u => u.reduce((s, v) => s + (v < 0 ? v * v : v > 1 ? (v - 1) ** 2 : 0), 0) * 1e6, scale = Math.max(1e-9, st.max.v - st.min.v), sols = [];
  for (const s of starts) {
    const r = nelderMead(u => ((f(...unitToXYZ(u, B)) - k) / scale) ** 2 + pen(u), s.u, 0.05, 400);
    const u = clamp01(r.x), xyz = unitToXYZ(u, B), v = f(...xyz);
    if (Math.abs(v - k) / scale < 1e-5 && sols.every(q => Math.hypot(...q.u.map((a, i) => a - u[i])) > 0.06)) sols.push({ u, x: xyz[0], y: xyz[1], z: xyz[2], v, obj: (v - k) ** 2 });
    if (sols.length >= nWant) break;
  }
  return { sols };
}

/* ================= COLORMAPS ================= */
const CMAPS = {
  jet: [[0, [0, 0, 0.5]], [0.11, [0, 0, 1]], [0.36, [0, 1, 1]], [0.5, [0.5, 1, 0.5]], [0.64, [1, 1, 0]], [0.89, [1, 0, 0]], [1, [0.5, 0, 0]]],
  parula: [[0, [0.208, 0.166, 0.529]], [0.25, [0.017, 0.427, 0.874]], [0.5, [0.087, 0.692, 0.711]], [0.75, [0.646, 0.749, 0.235]], [1, [0.976, 0.984, 0.055]]],
  turbo: [[0, [0.19, 0.072, 0.232]], [0.15, [0.275, 0.408, 0.906]], [0.3, [0.153, 0.733, 0.906]], [0.45, [0.169, 0.957, 0.565]], [0.6, [0.639, 0.988, 0.235]], [0.75, [0.976, 0.733, 0.137]], [0.9, [0.886, 0.29, 0.039]], [1, [0.479, 0.016, 0.011]]],
  viridis: [[0, [0.267, 0.005, 0.329]], [0.25, [0.229, 0.322, 0.546]], [0.5, [0.128, 0.567, 0.551]], [0.75, [0.369, 0.789, 0.383]], [1, [0.993, 0.906, 0.144]]]
};
function cmap(t, name = S.cmap) { const st = CMAPS[name]; t = Math.min(1, Math.max(0, t)); for (let i = 1; i < st.length; i++) if (t <= st[i][0]) { const [a, ca] = st[i - 1], [b, cb] = st[i], u = (t - a) / (b - a); return ca.map((v, k) => Math.round(255 * (v + (cb[k] - v) * u))); } return st[st.length - 1][1].map(v => Math.round(255 * v)); }
const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
function palette(n) { const b = ['#0072B2', '#D55E00', '#009E73', '#CC79A7', '#E69F00', '#56B4E9', '#000000', '#F0E442', '#882255', '#44AA99', '#999933', '#AA4499']; return Array.from({ length: n }, (_, i) => b[i % b.length]); }
function niceStep(range, n) { const raw = range / n, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p; return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p; }
function ticks(a, b, n = 5) { if (!(b > a)) return [a]; const st = niceStep(b - a, n), o = []; for (let v = Math.ceil(a / st - 1e-9) * st; v <= b + st * 1e-9; v += st) o.push(+v.toPrecision(12)); return o; }
const tl = v => String(+v.toPrecision(6)).replace('-', '−');

/* ================= 3D VIEW (canvas) ================= */
function draw3D(cv, scale = 1) {
  const st = R.stats; if (!st) return; const B = checkReady(), f = fieldFn();
  const W = cv.width = (cv.clientWidth || 700) * scale * (scale === 1 ? (window.devicePixelRatio || 1) : 1), H = cv.height = W * 0.78, ctx = cv.getContext('2d'), k0 = W / 700;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  const ext = [B.x1 - B.x0, B.y1 - B.y0, B.z1 - B.z0], E = Math.max(...ext), c = [(B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2, (B.z0 + B.z1) / 2];
  const az = S.view.az * Math.PI / 180, el = S.view.el * Math.PI / 180, ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
  const plotW = W * 0.78, cx = plotW * 0.52, cy = H * 0.5, sc = plotW * 0.62;
  const P = (x, y, z) => { const ux = (x - c[0]) / E, uy = (y - c[1]) / E, uz = (z - c[2]) / E; const X1 = ca * ux + sa * uy, Y1 = -sa * ux + ca * uy; return { sx: cx + sc * X1, sy: cy - sc * (uz * ce + Y1 * se), d: Y1 * ce - uz * se }; };
  // hộp
  const corners = []; for (const x of [B.x0, B.x1]) for (const y of [B.y0, B.y1]) for (const z of [B.z0, B.z1]) corners.push([x, y, z]);
  const edges = []; for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) { const d = corners[i].filter((v, k) => v !== corners[j][k]).length; if (d === 1) edges.push([corners[i], corners[j]]); }
  const lw = 1 * k0; ctx.lineWidth = lw; ctx.strokeStyle = '#98a2b3';
  // điểm lưới
  const step = E / (Math.max(4, S.grid) - 1), pts = [];
  for (let x = B.x0; x <= B.x1 + 1e-9; x += step) for (let y = B.y0; y <= B.y1 + 1e-9; y += step) for (let z = B.z0; z <= B.z1 + 1e-9; z += step) { const p = P(x, y, z); p.v = f(x, y, z); pts.push(p); }
  const vmin = st.min.v, vmax = st.max.v, r = Math.max(1.6 * k0, 0.33 * sc * step / E);
  for (const e of edges) { const a = P(...e[0]), b = P(...e[1]); ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke(); }
  pts.sort((a, b) => b.d - a.d);
  for (const p of pts) { ctx.fillStyle = rgb(cmap((p.v - vmin) / (vmax - vmin || 1))); ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, 7); ctx.fill(); }
  // nguồn
  ctx.font = `${11 * k0}px Arial`; ctx.fillStyle = '#000';
  sourcesXYZ().forEach((s, i) => { if (!s.every(Number.isFinite)) return; const p = P(...s); ctx.beginPath(); ctx.moveTo(p.sx, p.sy - 5 * k0); ctx.lineTo(p.sx + 5 * k0, p.sy); ctx.lineTo(p.sx, p.sy + 5 * k0); ctx.lineTo(p.sx - 5 * k0, p.sy); ctx.closePath(); ctx.fill(); ctx.fillText('P' + (i + 1), p.sx + 6 * k0, p.sy - 4 * k0); });
  // max/min
  for (const [m, lab, col] of [[st.max, 'max', '#c62828'], [st.min, 'min', '#1f5eff']]) { const p = P(m.x, m.y, m.z); ctx.strokeStyle = col; ctx.lineWidth = 2 * k0; ctx.beginPath(); ctx.arc(p.sx, p.sy, 7 * k0, 0, 7); ctx.stroke(); ctx.fillStyle = col; ctx.fillText(`${lab} ${fx(m.v, 2)}`, p.sx + 9 * k0, p.sy + 4 * k0); }
  // trục: nhãn
  ctx.fillStyle = '#344054'; ctx.font = `${10.5 * k0}px Arial`;
  const axis = (from, to, name, vals) => { const a = P(...from), b = P(...to); ctx.strokeStyle = '#344054'; ctx.lineWidth = 1.2 * k0; ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
    const mid = P(...from.map((v, i) => (v + to[i]) / 2)); const nx = mid.sx - cx, ny = mid.sy - cy, nl = Math.hypot(nx, ny) || 1;
    for (const t of vals) { const q = P(...from.map((v, i) => from[i] === to[i] ? v : t)); ctx.fillText(tl(t), q.sx + nx / nl * 14 * k0 - 10 * k0, q.sy + ny / nl * 14 * k0 + 4 * k0); }
    ctx.font = `bold ${12 * k0}px Arial`; ctx.fillText(name, mid.sx + nx / nl * 34 * k0 - 4 * k0, mid.sy + ny / nl * 34 * k0 + 4 * k0); ctx.font = `${10.5 * k0}px Arial`; };
  // chọn cạnh trục gần người xem
  const pickEdge = cands => cands.map(e => ({ e, d: P(...e[0]).d + P(...e[1]).d, y: P(...e[0]).sy + P(...e[1]).sy })).sort((a, b) => a.d - b.d || b.y - a.y)[0].e;
  const ex = pickEdge([[[B.x0, B.y0, B.z0], [B.x1, B.y0, B.z0]], [[B.x0, B.y1, B.z0], [B.x1, B.y1, B.z0]]]);
  const ey = pickEdge([[[B.x0, B.y0, B.z0], [B.x0, B.y1, B.z0]], [[B.x1, B.y0, B.z0], [B.x1, B.y1, B.z0]]]);
  const vEdges = [[B.x0, B.y0], [B.x1, B.y0], [B.x0, B.y1], [B.x1, B.y1]].map(([x, y]) => [[x, y, B.z0], [x, y, B.z1]]);
  const ez = vEdges.sort((a, b) => P(...a[0]).sx - P(...b[0]).sx)[0]; // cạnh đứng ngoài cùng bên trái
  const lu = S.lunit ? ` (${S.lunit})` : '';
  axis(ex[0], ex[1], 'x' + lu, ticks(B.x0, B.x1, 4)); axis(ey[0], ey[1], 'y' + lu, ticks(B.y0, B.y1, 3)); axis(ez[0], ez[1], 'z' + lu, ticks(B.z0, B.z1, 3));
  colorbar(ctx, W * 0.86, H * 0.1, W * 0.035, H * 0.78, vmin, vmax, k0);
  ctx.fillStyle = '#101828'; ctx.font = `bold ${13 * k0}px Arial`; ctx.fillText(`${S.param} — ${st.model === 'theo' ? 'hàm dạng lý thuyết' : 'hàm dạng thực nghiệm'}`, 12 * k0, 20 * k0);
}
function colorbar(ctx, x, y, w, h, vmin, vmax, k0) {
  for (let i = 0; i < h; i++) { ctx.fillStyle = rgb(cmap(1 - i / h)); ctx.fillRect(x, y + i, w, 1.5); }
  ctx.strokeStyle = '#000'; ctx.lineWidth = 0.8 * k0; ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#000'; ctx.font = `${10.5 * k0}px Arial`;
  for (const t of ticks(vmin, vmax, 6)) { const yy = y + h - (t - vmin) / (vmax - vmin || 1) * h; ctx.beginPath(); ctx.moveTo(x + w, yy); ctx.lineTo(x + w + 4 * k0, yy); ctx.stroke(); ctx.fillText(tl(t), x + w + 6 * k0, yy + 4 * k0); }
  ctx.save(); ctx.translate(x - 8 * k0, y + h / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText(`${S.param} (${S.unit})`, 0, 0); ctx.restore();
}
/* ================= MẶT CẮT ================= */
function drawSlice(cv, scale = 1) {
  const st = R.stats; if (!st) return; const B = checkReady(), f = fieldFn();
  const W = cv.width = (cv.clientWidth || 700) * scale * (scale === 1 ? (window.devicePixelRatio || 1) : 1), k0 = W / 700;
  const pl = S.plane, ax = pl === 'xy' ? ['x', 'y', 'z'] : pl === 'xz' ? ['x', 'z', 'y'] : ['y', 'z', 'x'];
  const rng = { x: [B.x0, B.x1], y: [B.y0, B.y1], z: [B.z0, B.z1] }, [u0, u1] = rng[ax[0]], [v0, v1] = rng[ax[1]], [w0, w1] = rng[ax[2]];
  const wv = w0 + (w1 - w0) * S.pos / 100;
  const ml = 62 * k0, mr = 110 * k0, mt = 34 * k0, mb = 50 * k0, pw = W - ml - mr, ph = Math.max(120 * k0, Math.min(pw * (v1 - v0) / (u1 - u0), 520 * k0));
  const H = cv.height = ph + mt + mb, ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  const gw = 220, gh = Math.max(20, Math.round(gw * ph / pw)), vals = new Float64Array(gw * gh);
  const at = (u, v) => { const o = {}; o[ax[0]] = u; o[ax[1]] = v; o[ax[2]] = wv; return f(o.x, o.y, o.z); };
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) vals[j * gw + i] = at(u0 + (u1 - u0) * i / (gw - 1), v1 - (v1 - v0) * j / (gh - 1));
  const vmin = st.min.v, vmax = st.max.v, off = document.createElement('canvas'); off.width = gw; off.height = gh; const oc = off.getContext('2d'), im = oc.createImageData(gw, gh);
  for (let q = 0; q < gw * gh; q++) { const c = cmap((vals[q] - vmin) / (vmax - vmin || 1)); im.data.set([c[0], c[1], c[2], 255], q * 4); }
  oc.putImageData(im, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(off, ml, mt, pw, ph);
  if (S.iso) { // đường đồng mức (marching squares)
    const lv = ticks(Math.min(...vals), Math.max(...vals), 8); ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 0.9 * k0; ctx.fillStyle = '#000'; ctx.font = `${9.5 * k0}px Arial`;
    const X = i => ml + pw * i / (gw - 1), Y = j => mt + ph * j / (gh - 1);
    for (const L of lv) { let labeled = false; ctx.beginPath();
      for (let j = 0; j < gh - 1; j += 2) for (let i = 0; i < gw - 1; i += 2) {
        const i2 = Math.min(i + 2, gw - 1), j2 = Math.min(j + 2, gh - 1), a = vals[j * gw + i], b = vals[j * gw + i2], c = vals[j2 * gw + i2], d = vals[j2 * gw + i], P = [];
        const e = (p, q, xp, yp, xq, yq) => { if ((p - L) * (q - L) < 0) { const t = (L - p) / (q - p); P.push([xp + (xq - xp) * t, yp + (yq - yp) * t]); } };
        e(a, b, X(i), Y(j), X(i2), Y(j)); e(b, c, X(i2), Y(j), X(i2), Y(j2)); e(d, c, X(i), Y(j2), X(i2), Y(j2)); e(a, d, X(i), Y(j), X(i), Y(j2));
        if (P.length >= 2) { ctx.moveTo(...P[0]); ctx.lineTo(...P[1]); if (P.length === 4) { ctx.moveTo(...P[2]); ctx.lineTo(...P[3]); } if (!labeled && i > gw * 0.3 && i < gw * 0.7) { ctx.fillText(tl(L), P[0][0] + 2, P[0][1] - 2); labeled = true; } }
      } ctx.stroke(); }
  }
  ctx.strokeStyle = '#000'; ctx.lineWidth = 1 * k0; ctx.strokeRect(ml, mt, pw, ph); ctx.fillStyle = '#000'; ctx.font = `${10.5 * k0}px Arial`;
  for (const t of ticks(u0, u1, 6)) { const x = ml + (t - u0) / (u1 - u0) * pw; ctx.beginPath(); ctx.moveTo(x, mt + ph); ctx.lineTo(x, mt + ph + 4 * k0); ctx.stroke(); ctx.textAlign = 'center'; ctx.fillText(tl(t), x, mt + ph + 16 * k0); }
  for (const t of ticks(v0, v1, 5)) { const y = mt + ph - (t - v0) / (v1 - v0) * ph; ctx.beginPath(); ctx.moveTo(ml - 4 * k0, y); ctx.lineTo(ml, y); ctx.stroke(); ctx.textAlign = 'right'; ctx.fillText(tl(t), ml - 6 * k0, y + 4 * k0); }
  ctx.textAlign = 'center'; const lu = S.lunit ? ` (${S.lunit})` : ''; ctx.font = `bold ${11.5 * k0}px Arial`; ctx.fillText(ax[0] + lu, ml + pw / 2, H - 12 * k0);
  ctx.save(); ctx.translate(16 * k0, mt + ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(ax[1] + lu, 0, 0); ctx.restore();
  ctx.textAlign = 'left'; ctx.font = `bold ${12.5 * k0}px Arial`; ctx.fillText(`Mặt cắt ${ax[2]} = ${tl(+wv.toPrecision(5))}${S.lunit ? ' ' + S.lunit : ''}`, ml, 20 * k0);
  colorbar(ctx, ml + pw + 34 * k0, mt, 16 * k0, ph, vmin, vmax, k0);
  $('#s-pos-lbl').textContent = `${ax[2]} = ${tl(+wv.toPrecision(5))}`;
}

/* ================= SVG CHART ================= */
function svgChart({ series, xLabel = '', yLabel = '', cats = null, diag = false, refY = null, W = 520, H = 360, legendCols = 1 }) {
  const all = series.flatMap(s => s.pts.concat((s.errs || []).flatMap((e, i) => e ? [[s.pts[i][0], e[0]], [s.pts[i][0], e[1]]] : [])));
  if (!all.length) return '<p class="muted">Chưa có dữ liệu.</p>';
  let xs = all.map(p => p[0]), ys = all.map(p => p[1]).filter(Number.isFinite); if (refY != null) ys.push(refY);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (diag) { x0 = y0 = Math.min(x0, y0); x1 = y1 = Math.max(x1, y1); }
  const pad = (a, b) => { const d = (b - a) || Math.abs(a) || 1; return [a - d * 0.06, b + d * 0.06]; };
  if (cats) { x0 = -0.5; x1 = cats.length - 0.5; } else [x0, x1] = pad(x0, x1); [y0, y1] = pad(y0, y1);
  const ml = 58, mr = 12, mt = 14, legH = Math.ceil(series.length / legendCols) * 16 + 6, mb = 46 + legH, pw = W - ml - mr, ph = H - mt - mb;
  const X = v => ml + (v - x0) / (x1 - x0) * pw, Y = v => mt + ph - (v - y0) / (y1 - y0) * ph, F = v => v.toFixed(1);
  let g = `<rect x="${ml}" y="${mt}" width="${pw}" height="${ph}" fill="none" stroke="#000" stroke-width="1"/>`;
  for (const t of ticks(y0, y1, 6)) g += `<line x1="${ml}" x2="${ml + pw}" y1="${F(Y(t))}" y2="${F(Y(t))}" stroke="#eaecf0"/><text x="${ml - 5}" y="${F(Y(t) + 4)}" text-anchor="end">${tl(t)}</text>`;
  if (cats) cats.forEach((c, i) => { g += `<text x="${F(X(i))}" y="${mt + ph + 14}" text-anchor="middle">${esc(c)}</text>`; });
  else for (const t of ticks(x0, x1, 6)) g += `<text x="${F(X(t))}" y="${mt + ph + 14}" text-anchor="middle">${tl(t)}</text>`;
  if (diag) g += `<line x1="${F(X(x0))}" y1="${F(Y(x0))}" x2="${F(X(x1))}" y2="${F(Y(x1))}" stroke="#98a2b3" stroke-dasharray="4 3"/>`;
  if (refY != null) g += `<line x1="${ml}" x2="${ml + pw}" y1="${F(Y(refY))}" y2="${F(Y(refY))}" stroke="#98a2b3" stroke-dasharray="4 3"/>`;
  series.forEach(s => {
    if (s.errs) s.errs.forEach((e, i) => { if (!e) return; const x = X(s.pts[i][0]); g += `<path d="M${F(x)},${F(Y(e[0]))}V${F(Y(e[1]))}M${F(x - 4)},${F(Y(e[0]))}h8M${F(x - 4)},${F(Y(e[1]))}h8" stroke="${s.color}" fill="none"/>`; });
    const pts = s.pts.filter(p => Number.isFinite(p[1]));
    if (s.line && pts.length > 1) g += `<path d="${pts.map((p, i) => (i ? 'L' : 'M') + F(X(p[0])) + ',' + F(Y(p[1]))).join('')}" fill="none" stroke="${s.color}" stroke-width="1.6"${s.dash ? ' stroke-dasharray="5 3"' : ''}/>`;
    if (s.marker) pts.forEach(p => { g += s.square ? `<rect x="${F(X(p[0]) - 3.2)}" y="${F(Y(p[1]) - 3.2)}" width="6.4" height="6.4" fill="${s.color}"/>` : `<circle cx="${F(X(p[0]))}" cy="${F(Y(p[1]))}" r="3.3" fill="${s.color}"/>`; });
  });
  g += `<text x="${ml + pw / 2}" y="${mt + ph + 32}" text-anchor="middle" font-weight="bold">${esc(xLabel)}</text><text transform="rotate(-90 14 ${mt + ph / 2})" x="14" y="${mt + ph / 2}" text-anchor="middle" font-weight="bold">${esc(yLabel)}</text>`;
  const cw = pw / legendCols; series.forEach((s, i) => { const lx = ml + (i % legendCols) * cw, ly = mt + ph + 44 + Math.floor(i / legendCols) * 16; g += `<line x1="${lx}" x2="${lx + 18}" y1="${ly}" y2="${ly}" stroke="${s.color}" stroke-width="2"${s.dash ? ' stroke-dasharray="5 3"' : ''}/><circle cx="${lx + 9}" cy="${ly}" r="3" fill="${s.color}"/><text x="${lx + 24}" y="${ly + 4}">${esc(s.name)}</text>`; });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial" font-size="11"><rect width="100%" height="100%" fill="#fff"/>${g}</svg>`;
}

/* ================= STEP 6: KIỂM CHỨNG ================= */
function valCols() { return ['x', 'y', 'z', 'Giá trị đo', 'Đo min (tùy chọn)', 'Đo max (tùy chọn)', ...(S.vSame ? [] : Array.from({ length: S.n }, (_, i) => `θ${i + 1}`))]; }
function validate() {
  const rows = S.val.map(r => r.map(parseNum)).filter(r => r.slice(0, 3).every(Number.isFinite) && (Number.isFinite(r[3]) || (Number.isFinite(r[4]) && Number.isFinite(r[5]))));
  if (!rows.length) throw new Error('Chưa có điểm đối chứng hợp lệ.');
  const fe = th => fieldFn('exp', th), ft = th => R.theo ? fieldFn('theo', th) : null;
  const out = rows.map((r, i) => { const th = S.vSame ? intens() : r.slice(6, 6 + S.n); if (th.some(v => !Number.isFinite(v))) throw new Error(`Điểm đối chứng ${i + 1}: thiếu cường độ nguồn.`);
    const meas = Number.isFinite(r[3]) ? r[3] : (r[4] + r[5]) / 2, e = fe(th)(r[0], r[1], r[2]), tf = ft(th), t = tf ? tf(r[0], r[1], r[2]) : NaN;
    return { i, x: r[0], y: r[1], z: r[2], meas, lo: r[4], hi: r[5], exp: e, theo: t }; });
  const met = key => { const e = out.map(o => o[key] - o.meas).filter(Number.isFinite); if (!e.length) return null; return { mae: e.reduce((s, v) => s + Math.abs(v), 0) / e.length, rmse: Math.sqrt(e.reduce((s, v) => s + v * v, 0) / e.length), max: Math.max(...e.map(Math.abs)), mape: out.reduce((s, o) => s + Math.abs((o[key] - o.meas) / o.meas), 0) / out.length * 100, within: out.filter(o => Number.isFinite(o.lo) && Number.isFinite(o.hi)).length ? out.filter(o => o[key] >= o.lo && o[key] <= o.hi).length / out.filter(o => Number.isFinite(o.lo)).length : NaN }; };
  R.val = { out, exp: met('exp'), theo: R.theo ? met('theo') : null };
  return R.val;
}
function renderVal() {
  const V = R.val; if (!V) return; const u = S.unit;
  $('#val-out').innerHTML = `<div class="gridwrap"><table><tr><th>#</th><th>x</th><th>y</th><th>z</th><th>Đo</th><th>Khoảng đo</th><th>Thực nghiệm</th><th>Sai số</th>${V.theo ? '<th>Lý thuyết</th><th>Sai số</th>' : ''}</tr>${V.out.map(o => `<tr><td>${o.i + 1}</td><td>${sig(o.x, 6)}</td><td>${sig(o.y, 6)}</td><td>${sig(o.z, 6)}</td><td>${sig(o.meas, 5)}</td><td>${Number.isFinite(o.lo) ? sig(o.lo, 4) + ' – ' + sig(o.hi, 4) : ''}</td><td>${sig(o.exp, 5)}</td><td>${sig(o.exp - o.meas, 3)}</td>${V.theo ? `<td>${sig(o.theo, 5)}</td><td>${sig(o.theo - o.meas, 3)}</td>` : ''}</tr>`).join('')}</table></div>
  <div class="kpis">${[['Thực nghiệm', V.exp], ['Lý thuyết', V.theo]].filter(q => q[1]).map(([n, m]) => `<div class="kpi"><b>${fx(m.mae, 3)} ${esc(u)}</b><span>${n}: MAE · RMSE ${fx(m.rmse, 3)} · max ${fx(m.max, 3)} · MAPE ${fx(m.mape, 2)}%${Number.isFinite(m.within) ? ` · ${fx(m.within * 100, 0)}% nằm trong khoảng đo` : ''}</span></div>`).join('')}</div>`;
  $('#ch-val').innerHTML = svgChart({ W: 760, H: 380, xLabel: 'Điểm đối chứng', yLabel: `${S.param} (${u})`, cats: V.out.map(o => 'p' + (o.i + 1)),
    series: [{ name: 'Đo thực tế', color: '#000', marker: true, square: true, line: false, pts: V.out.map((o, k) => [k, o.meas]), errs: V.out.map(o => Number.isFinite(o.lo) ? [o.lo, o.hi] : null) },
      { name: 'Hàm dạng thực nghiệm', color: '#D55E00', marker: true, line: true, pts: V.out.map((o, k) => [k, o.exp]) },
      ...(V.theo ? [{ name: 'Hàm dạng lý thuyết', color: '#0072B2', marker: true, line: true, dash: true, pts: V.out.map((o, k) => [k, o.theo]) }] : [])] });
}

/* ================= KẾT LUẬN ================= */
function conclusions(lang = S.clang) {
  const vi = lang === 'vi', P = []; const u = S.unit, pn = S.param, lu = S.lunit;
  const L = (a, b) => vi ? a : b;
  if (R.points) { const m = R.points.filter(p => !p.src).length;
    P.push(L(`Bộ dữ liệu gồm ${m} điểm khảo sát trong trường ${S.n} nguồn${S.incSrc ? ` (bổ sung ${S.n} điểm tại chính các nguồn với Nᵢ = δᵢⱼ)` : ''}.`, `The data set comprises ${m} survey points in a field of ${S.n} sources${S.incSrc ? ` (plus the ${S.n} source locations with Nᵢ = δᵢⱼ)` : ''}.`) + ' ' +
      (S.mode === 'raw' ? L(`Hệ số ảnh hưởng tại mỗi điểm được xác định bằng cách giải hệ Θ·N = τ từ các lần thay đổi cường độ nguồn.`, `At each point the influence coefficients were obtained by solving Θ·N = τ from repeated changes of the source intensities.`) : '')); }
  if (R.models) { const md = R.models, r2 = md.map(q => q.R2), dfE = md[0].dfE, sigN = md.filter(q => q.p < 0.05).length, form = R.regTerms.map(t => TERM_LABEL[t]).join(', ');
    let s = L(`Mỗi hàm dạng Nᵢ(x, y, z) được hồi quy theo dạng {${form}} (${R.p} hệ số, ${dfE} bậc tự do sai số). R² nằm trong khoảng ${fx(Math.min(...r2), 3)}–${fx(Math.max(...r2), 3)}`, `Each shape function Nᵢ(x, y, z) was regressed on {${form}} (${R.p} coefficients, ${dfE} residual degrees of freedom). R² ranged from ${fx(Math.min(...r2), 3)} to ${fx(Math.max(...r2), 3)}`);
    s += dfE > 0 ? L(`; phân tích phương sai cho thấy ${sigN}/${md.length} hàm có ý nghĩa thống kê ở mức 5% (kiểm định F).`, `; ANOVA showed ${sigN}/${md.length} functions significant at the 5% level (F-test).`) : L('; vì số điểm bằng số hệ số nên hồi quy là nội suy chính xác, không đánh giá được ý nghĩa thống kê.', '; because the number of points equals the number of coefficients the fit is an exact interpolation and significance cannot be assessed.');
    if (dfE > 0 && dfE <= 2) s += L(` Lưu ý: bậc tự do sai số rất nhỏ (${dfE}), kết quả thống kê chỉ mang tính tham khảo.`, ` Note: with only ${dfE} residual degree(s) of freedom the statistics are indicative only.`);
    const weak = md.filter(q => Number.isFinite(q.p) && q.p >= 0.05).map(q => 'N' + (q.i + 1)); if (weak.length) s += L(` Các hàm ${weak.join(', ')} chưa có ý nghĩa thống kê — cần thêm điểm khảo sát hoặc giản lược dạng hàm.`, ` Functions ${weak.join(', ')} were not significant — more survey points or a simpler form are needed.`);
    P.push(s); }
  if (R.stats) { const st = R.stats, pos = m => `(${tl(+m.x.toPrecision(5))}; ${tl(+m.y.toPrecision(5))}; ${tl(+m.z.toPrecision(5))})${lu ? ' ' + lu : ''}`;
    let s = L(`Với cường độ các nguồn ${intens().map(v => tl(v)).join('; ')} ${u}, ${pn.toLowerCase()} trong miền khảo sát biến thiên từ ${fx(st.min.v)} ${u} tại ${pos(st.min)} đến ${fx(st.max.v)} ${u} tại ${pos(st.max)}; giá trị trung bình ${fx(st.mean)} ± ${fx(st.sd)} ${u} (hệ số biến thiên ${fx(st.cv, 1)}%, chênh lệch cực đại ${fx(st.max.v - st.min.v)} ${u}).`,
      `For source intensities of ${intens().map(v => tl(v)).join('; ')} ${u}, the ${pn.toLowerCase()} in the domain ranges from ${fx(st.min.v)} ${u} at ${pos(st.min)} to ${fx(st.max.v)} ${u} at ${pos(st.max)}; mean ${fx(st.mean)} ± ${fx(st.sd)} ${u} (CV ${fx(st.cv, 1)}%, maximum difference ${fx(st.max.v - st.min.v)} ${u}).`);
    if (Number.isFinite(st.inT)) s += L(` Khoảng ${fx(st.inT * 100, 1)}% thể tích miền nằm trong khoảng mục tiêu ${tl(st.lo)}–${tl(st.hi)} ${u}.`, ` About ${fx(st.inT * 100, 1)}% of the volume lies within the target range ${tl(st.lo)}–${tl(st.hi)} ${u}.`);
    if (isUnstable(st)) s = L(`Với cường độ các nguồn ${intens().map(v => tl(v)).join('; ')} ${u}, trường ${pn.toLowerCase()} dự báo bằng hàm dạng thực nghiệm mất ổn định khi ngoại suy (giá trị từ ${fx(st.min.v)} đến ${fx(st.max.v)} ${u}, ${fx(st.outFrac * 100, 1)}% thể tích nằm ngoài khoảng cường độ nguồn ${tl(st.tmin)}–${tl(st.tmax)} ${u}). Nguyên nhân là ${R.m} điểm khảo sát chưa đủ để xác định ${R.p} hệ số một cách ổn định: các số hạng bậc cao khớp dữ liệu tại điểm đo nhưng dao động mạnh giữa các điểm. Do đó mô hình này chỉ dùng được để dự báo tại lân cận các điểm khảo sát, chưa đủ tin cậy để đánh giá phân bố ${pn.toLowerCase()} trên toàn miền.`,
      `For source intensities of ${intens().map(v => tl(v)).join('; ')} ${u}, the ${pn.toLowerCase()} field predicted by the experimental shape functions is unstable under extrapolation (values from ${fx(st.min.v)} to ${fx(st.max.v)} ${u}; ${fx(st.outFrac * 100, 1)}% of the volume lies outside the source range ${tl(st.tmin)}–${tl(st.tmax)} ${u}). With ${R.m} survey points the ${R.p} coefficients are not determined robustly: higher-order terms fit the data at the survey points but oscillate strongly between them. The model is therefore usable only near the survey points and not for assessing the field over the whole domain.`);
    else if (st.outFrac > 0.02) s += L(` Cảnh báo: ${fx(st.outFrac * 100, 1)}% thể tích có giá trị dự báo nằm ngoài khoảng cường độ các nguồn (${tl(st.tmin)}–${tl(st.tmax)} ${u}); với trường khuếch tán thuần điều này khó xảy ra về mặt vật lý, cho thấy hàm hồi quy ngoại suy kém ở vùng xa điểm khảo sát.`, ` Warning: ${fx(st.outFrac * 100, 1)}% of the volume is predicted outside the range of source intensities (${tl(st.tmin)}–${tl(st.tmax)} ${u}); for a purely diffusive field this is physically unlikely and indicates poor extrapolation away from the survey points.`);
    P.push(s); }
  if (R.inv && R.inv.sols?.length) P.push(L(`Bài toán nghịch: tìm được ${R.inv.sols.length} điểm có ${pn.toLowerCase()} bằng ${tl(R.inv.k)} ${u}, ví dụ ${R.inv.sols.slice(0, 3).map(s => `(${tl(+s.x.toPrecision(5))}; ${tl(+s.y.toPrecision(5))}; ${tl(+s.z.toPrecision(5))})`).join(', ')}; các điểm này nằm trên mặt đẳng trị T = ${tl(R.inv.k)} ${u}.`, `Inverse problem: ${R.inv.sols.length} points with ${pn.toLowerCase()} equal to ${tl(R.inv.k)} ${u} were found, e.g. ${R.inv.sols.slice(0, 3).map(s => `(${tl(+s.x.toPrecision(5))}; ${tl(+s.y.toPrecision(5))}; ${tl(+s.z.toPrecision(5))})`).join(', ')}; they lie on the iso-surface T = ${tl(R.inv.k)} ${u}.`));
  if (R.val) { const V = R.val, e = V.exp, t = V.theo;
    let s = L(`Kiểm chứng tại ${V.out.length} điểm đo độc lập: hàm dạng thực nghiệm có sai số tuyệt đối trung bình ${fx(e.mae, 3)} ${u} (RMSE ${fx(e.rmse, 3)}, lớn nhất ${fx(e.max, 3)} ${u})`, `Validation at ${V.out.length} independent points: the experimental shape functions gave a mean absolute error of ${fx(e.mae, 3)} ${u} (RMSE ${fx(e.rmse, 3)}, max ${fx(e.max, 3)} ${u})`);
    if (t) s += L(`, so với ${fx(t.mae, 3)} ${u} (RMSE ${fx(t.rmse, 3)}) của hàm dạng lý thuyết 8 nút — ${e.rmse < t.rmse ? `hàm thực nghiệm chính xác hơn ${fx((1 - e.rmse / t.rmse) * 100, 0)}% theo RMSE, phù hợp nhận định trường thực không đối xứng lý tưởng` : 'hàm lý thuyết cho kết quả tương đương hoặc tốt hơn, cần xem lại dữ liệu khảo sát'}`, `, compared with ${fx(t.mae, 3)} ${u} (RMSE ${fx(t.rmse, 3)}) for the theoretical 8-node shape functions — ${e.rmse < t.rmse ? `the experimental functions are ${fx((1 - e.rmse / t.rmse) * 100, 0)}% more accurate in RMSE, consistent with a field that is not ideally symmetric` : 'the theoretical functions perform equally well or better; the survey data should be reviewed'}`);
    if (Number.isFinite(e.within)) s += L(`; ${fx(e.within * 100, 0)}% giá trị dự báo nằm trong khoảng đo thực tế.`, `; ${fx(e.within * 100, 0)}% of predictions fall within the measured ranges.`); else s += '.';
    P.push(s); }
  const rec = [];
  if (R.models) { const dfE = R.models[0].dfE; if (dfE <= 2) rec.push(L('tăng số điểm khảo sát (≥ số hệ số + 5) và phân bố đều theo cả ba phương', 'increase the number of survey points (≥ coefficients + 5) spread evenly in all three directions'));
    if (R.models.some(q => q.coefs.some(c => c.aliased))) rec.push(L('bố trí lại điểm khảo sát để tránh đa cộng tuyến giữa các tọa độ', 'rearrange the survey points to avoid collinearity between coordinates'));
    if (!S.incSrc) rec.push(L('bổ sung chính các nguồn vào tập hồi quy để hàm dạng thỏa điều kiện Nᵢ(nguồn j) = δᵢⱼ', 'add the source locations to the regression set so that Nᵢ(source j) = δᵢⱼ')); }
  if (R.stats && isUnstable(R.stats)) rec.push(L('khi chưa có thêm số liệu, dùng dạng hàm {1, x, y, z, xy, yz, xz, xyz} kết hợp đưa các nguồn vào hồi quy, hoặc dùng hàm dạng lý thuyết 8 nút, để đánh giá trường trên toàn miền', 'until more data are available, use the form {1, x, y, z, xy, yz, xz, xyz} with the sources included in the regression, or the theoretical 8-node shape functions, to assess the field over the whole domain'));
  if (!R.val) rec.push(L('đo kiểm chứng tại các điểm độc lập để định lượng sai số của mô hình', 'take independent validation measurements to quantify the model error'));
  if (rec.length) P.push(L('Khuyến nghị: ', 'Recommendations: ') + rec.join('; ') + '.');
  return P;
}
function renderConcl() { const P = conclusions(); $('#concl').innerHTML = P.length ? `<h2>${S.clang === 'vi' ? 'Kết luận' : 'Conclusions'}</h2>` + P.map(p => `<p>${esc(p)}</p>`).join('') : '<p class="muted">Chưa có kết quả — bấm "▶ Giải toàn bộ".</p>'; }

/* ================= EXPORTS ================= */
function download(data, name, type) { const b = data instanceof Blob ? data : new Blob([data], { type }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const fname = s => (S.name || 'shapefield').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^\w\-]+/g, '_').replace(/^_+|_+$/g, '') + s;
async function canvasPNG(id) { const off = document.createElement('canvas'); off.style.width = $('#' + id).clientWidth + 'px'; document.body.appendChild(off); off.style.position = 'absolute'; off.style.left = '-9999px';
  Object.defineProperty(off, 'clientWidth', { value: $('#' + id).clientWidth }); (id === 'cv3d' ? draw3D : drawSlice)(off, 4); const b = await new Promise(r => off.toBlob(r, 'image/png')); off.remove(); return b; }
function xlsx() {
  const wb = XLSX.utils.book_new(), add = (n, a) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a), n);
  add('Nguon', [['Nguồn', 'x', 'y', 'z', 'Cường độ'], ...S.sources.map((s, i) => ['P' + (i + 1), ...s.map(parseNum), parseNum(S.intens[i])])]);
  if (R.points) add('He so anh huong', [['Điểm', 'x', 'y', 'z', ...Array.from({ length: S.n }, (_, i) => 'N' + (i + 1)), 'ΣN'], ...R.points.map(p => [p.id, p.x, p.y, p.z, ...p.N, p.N.reduce((a, b) => a + b, 0)])]);
  if (R.models) {
    add('He so hoi quy', [['Hàm', 'Số hạng', 'Hệ số', 'SE', 't', 'p', 'Ghi chú'], ...R.models.flatMap((q, i) => q.coefs.map(c => ['N' + (i + 1), TERM_LABEL[c.term], c.b, c.se, c.t, c.p, c.aliased ? 'loại (đa cộng tuyến)' : '']))]);
    add('ANOVA', [['Hàm', 'R2', 'R2 hiệu chỉnh', 'S', 'DF hồi quy', 'SS hồi quy', 'DF sai số', 'SS sai số', 'F', 'p'], ...R.models.map((q, i) => ['N' + (i + 1), q.R2, q.adj, q.S, q.dfR, q.SSR, q.dfE, q.SSE, q.F, q.p])]);
    add('Phuong trinh', [['Phương trình (độ chính xác đầy đủ)'], ...R.models.map((q, i) => [eqText(q, i)])]);
  }
  if (R.stats) { const st = R.stats; add('Thong ke truong', [['Chỉ tiêu', 'Giá trị'], ['Min', st.min.v], ['x,y,z tại min', `${st.min.x}; ${st.min.y}; ${st.min.z}`], ['Max', st.max.v], ['x,y,z tại max', `${st.max.x}; ${st.max.y}; ${st.max.z}`], ['Trung bình', st.mean], ['Độ lệch chuẩn', st.sd], ['CV (%)', st.cv], ['% thể tích trong khoảng mục tiêu', st.inT * 100], ['% thể tích ngoài khoảng cường độ nguồn', st.outFrac * 100]]); }
  if (R.inv?.sols) add('Bai toan nghich', [['k', 'x', 'y', 'z', 'Giá trị', 'Hàm mục tiêu'], ...R.inv.sols.map(s => [R.inv.k, s.x, s.y, s.z, s.v, s.obj])]);
  if (R.val) add('Kiem chung', [['#', 'x', 'y', 'z', 'Đo', 'Đo min', 'Đo max', 'Thực nghiệm', 'Lý thuyết'], ...R.val.out.map(o => [o.i + 1, o.x, o.y, o.z, o.meas, o.lo, o.hi, o.exp, o.theo])]);
  add('Ket luan', conclusions().map(p => [p]));
  XLSX.writeFile(wb, fname('_ketqua.xlsx'));
}
function matlab() {
  const B = checkReady(), st = R.stats, step = Math.max(B.x1 - B.x0, B.y1 - B.y0, B.z1 - B.z0) / (S.grid - 1);
  const lines = [`%% ShapeField — trường ${S.param} bằng hàm dạng thực nghiệm (${new Date().toISOString().slice(0, 10)})`, `% Dạng hồi quy: ${R.regTerms.map(t => TERM_LABEL[t]).join(', ')}`, `step = ${+step.toPrecision(4)}; % độ phân giải lưới`,
    `[X,Y,Z] = meshgrid(${B.x0}:step:${B.x1}, ${B.y0}:step:${B.y1}, ${B.z0}:step:${B.z1});`, ...R.models.map((q, i) => eqText(q, i, true) + ';'),
    `t = [${intens().join(' ')}]; % cường độ tại các nguồn`, `T = ${Array.from({ length: S.n }, (_, i) => `t(${i + 1})*N${i + 1}`).join(' + ')};`,
    `figure; scatter3(X(:),Y(:),Z(:),30,T(:),'filled'); colormap(${S.cmap === 'turbo' ? 'turbo' : S.cmap}); c = colorbar; c.Label.String = '${S.param} (${S.unit})';`,
    `xlabel('x (${S.lunit})'); ylabel('y (${S.lunit})'); zlabel('z (${S.lunit})'); axis equal; grid on; view(-37.5,30);`,
    `figure; slice(X,Y,Z,T,[${B.x0} ${(B.x0 + B.x1) / 2} ${B.x1}],[${(B.y0 + B.y1) / 2}],[${B.z0} ${(B.z0 + B.z1) / 2}]); shading interp; colorbar; axis equal; xlabel('x'); ylabel('y'); zlabel('z');`,
    st ? `fprintf('Min = %.3f, Max = %.3f, Mean = %.3f\\n', min(T(:)), max(T(:)), mean(T(:)));` : ''];
  download(lines.join('\n'), fname('_truong.m'), 'text/plain;charset=utf-8');
}
function csvGrid() {
  const B = checkReady(), f = fieldFn(), N = Math.max(4, S.grid), rows = ['x,y,z,' + S.param];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) { const x = B.x0 + (B.x1 - B.x0) * i / (N - 1), y = B.y0 + (B.y1 - B.y0) * j / (N - 1), z = B.z0 + (B.z1 - B.z0) * k / (N - 1); rows.push([x, y, z, f(x, y, z)].map(v => +v.toPrecision(8)).join(',')); }
  download('\ufeff' + rows.join('\r\n'), fname('_luoi.csv'), 'text/csv;charset=utf-8');
}
async function report() {
  const imgs = []; const addImg = async (blob) => { const b64 = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result.split(',')[1]); fr.readAsDataURL(blob); }); imgs.push(b64); return `file:///C:/sf_img${imgs.length}.png`; };
  const svgPng = async svg => { const im = new Image(), url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); await new Promise(r => { im.onload = r; im.src = url; }); const c = document.createElement('canvas'); c.width = im.width * 3; c.height = im.height * 3; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, 'image/png')); };
  const T = (head, rows) => `<table border="1" cellspacing="0" cellpadding="3" style="border-collapse:collapse;font-size:9.5pt">${'<tr>' + head.map(h => `<th style="background:#eee">${h}</th>`).join('') + '</tr>'}${rows.map(r => '<tr>' + r.map(c => `<td>${c}</td>`).join('') + '</tr>').join('')}</table>`;
  let h = `<h1>${esc(S.name)}</h1><p><i>Báo cáo tạo bởi ShapeField — ${new Date().toLocaleString('vi-VN')}</i></p><h2>1. Kết luận</h2>${conclusions().map(p => `<p>${esc(p)}</p>`).join('')}`;
  if (R.points) h += `<h2>2. Hệ số ảnh hưởng tại các điểm khảo sát</h2>` + T(['Điểm', 'x', 'y', 'z', ...Array.from({ length: S.n }, (_, i) => 'N' + (i + 1)), 'ΣN'], R.points.map(p => [esc(p.id), sig(p.x, 6), sig(p.y, 6), sig(p.z, 6), ...p.N.map(v => sig(v, 4)), sig(p.N.reduce((a, b) => a + b, 0), 4)]));
  if (R.models) { h += `<h2>3. Hàm dạng hồi quy</h2>` + R.models.map((q, i) => `<p style="font-family:Cambria">${eqHTML(q, i)}</p>`).join('');
    h += `<h3>Phân tích phương sai (ANOVA)</h3>` + T(['Hàm', 'R²', 'R² hiệu chỉnh', 'DF hồi quy', 'DF sai số', 'F', 'p'], R.models.map((q, i) => ['N' + (i + 1), fx(q.R2, 4), fx(q.adj, 4), q.dfR, q.dfE, sig(q.F, 4), fmtP(q.p)]));
    h += `<p><img width="520" src="${await addImg(await svgPng($('#ch-parity svg')?.outerHTML || svgChart({ series: [] })))}"></p>`; }
  if (R.theo) h += `<h3>Hàm dạng lý thuyết (phần tử 8 nút)</h3>` + R.theo.sgn.map((_, i) => `<p style="font-family:Cambria">${esc(theoFormula(i))}</p>`).join('');
  if (R.stats) { const st = R.stats; h += `<h2>4. Trường ${esc(S.param.toLowerCase())}</h2><p>Min ${fx(st.min.v)} ${esc(S.unit)} tại (${sig(st.min.x, 5)}; ${sig(st.min.y, 5)}; ${sig(st.min.z, 5)}); Max ${fx(st.max.v)} ${esc(S.unit)} tại (${sig(st.max.x, 5)}; ${sig(st.max.y, 5)}; ${sig(st.max.z, 5)}); trung bình ${fx(st.mean)} ± ${fx(st.sd)} ${esc(S.unit)}.</p>`;
    h += `<p><img width="600" src="${await addImg(await canvasPNG('cv3d'))}"></p><p><img width="600" src="${await addImg(await canvasPNG('cvslice'))}"></p>`; }
  if (R.inv?.sols?.length) h += `<h2>5. Bài toán nghịch (k = ${tl(R.inv.k)} ${esc(S.unit)})</h2>` + T(['#', 'x', 'y', 'z', 'Giá trị', 'Hàm mục tiêu'], R.inv.sols.map((s, i) => [i + 1, sig(s.x, 6), sig(s.y, 6), sig(s.z, 6), sig(s.v, 6), sig(s.obj, 3)]));
  if (R.val) { h += `<h2>6. Kiểm chứng</h2>` + T(['#', 'x', 'y', 'z', 'Đo', 'Thực nghiệm', 'Lý thuyết'], R.val.out.map(o => [o.i + 1, sig(o.x, 6), sig(o.y, 6), sig(o.z, 6), sig(o.meas, 5), sig(o.exp, 5), sig(o.theo, 5)]));
    h += `<p><img width="600" src="${await addImg(await svgPng($('#ch-val svg').outerHTML))}"></p>`; }
  const html = `<html><head><meta charset="utf-8"><style>body{font-family:'Times New Roman';font-size:12pt}h1{font-size:16pt}h2{font-size:14pt}</style></head><body>${h}</body></html>`;
  const B = '----=_ShapeField_Boundary', b64u = s => btoa(unescape(encodeURIComponent(s))).replace(/.{76}/g, '$&\r\n');
  let mht = `MIME-Version: 1.0\r\nContent-Type: multipart/related; boundary="${B}"; type="text/html"\r\n\r\n--${B}\r\nContent-Type: text/html; charset="utf-8"\r\nContent-Transfer-Encoding: base64\r\nContent-Location: file:///C:/sf_report.htm\r\n\r\n${b64u(html)}\r\n`;
  imgs.forEach((d, i) => { mht += `--${B}\r\nContent-Type: image/png\r\nContent-Transfer-Encoding: base64\r\nContent-Location: file:///C:/sf_img${i + 1}.png\r\n\r\n${d.replace(/.{76}/g, '$&\r\n')}\r\n`; });
  mht += `--${B}--\r\n`;
  download(mht, fname('_baocao.doc'), 'application/msword');
}

/* ================= UI ================= */
let grids = {};
function setupGrids() {
  const n = S.n;
  while (S.sources.length < n) S.sources.push(['', '', '']); S.sources.length = n;
  while (S.intens.length < n) S.intens.push(''); S.intens.length = n;
  fitRows(S.raw, 5 + n); fitRows(S.direct, 3 + n); fitRows(S.val, valCols().length);
  grids.src = gridEditor($('#g-sources'), ['x', 'y', 'z'], S.sources, { fixed: true, rowLabel: i => 'P' + (i + 1) });
  grids.raw = gridEditor($('#g-raw'), ['Mã điểm', 'x', 'y', 'z', ...Array.from({ length: n }, (_, i) => `θ${i + 1}`), 'τ (đo tại điểm)'], S.raw);
  grids.direct = gridEditor($('#g-direct'), ['x', 'y', 'z', ...Array.from({ length: n }, (_, i) => `N${i + 1}`)], S.direct);
  const ir = [S.intens]; grids.int = gridEditor($('#g-intens'), Array.from({ length: n }, (_, i) => `θ${i + 1} (P${i + 1})`), ir, { fixed: true, rowLabel: () => S.unit || '' });
  grids.val = gridEditor($('#g-val'), valCols(), S.val);
}
function renderTerms() { $('#terms').innerHTML = TERMS.map(([id, lb]) => `<label><input type="checkbox" value="${id}" ${S.terms.includes(id) ? 'checked' : ''}> ${lb}</label>`).join(''); }
function renderInputs() {
  $('#p-name').value = S.name; $('#p-param').value = S.param; $('#p-unit').value = S.unit; $('#p-lunit').value = S.lunit; $('#p-n').value = S.n;
  for (const k of Object.keys(S.bounds)) $('#b-' + k).value = S.bounds[k];
  $$('[name=mode]').forEach(r => r.checked = r.value === S.mode); $('#box-raw').hidden = S.mode !== 'raw'; $('#box-direct').hidden = S.mode !== 'direct';
  $('#d-incsrc').checked = S.incSrc; $('#f-model').value = S.fModel; $('#f-cmap').value = S.cmap; $('#f-grid').value = S.grid; $('#f-lo').value = S.lo; $('#f-hi').value = S.hi;
  $('#s-plane').value = S.plane; $('#s-pos').value = S.pos; $('#s-iso').checked = S.iso; $('#v-same').checked = S.vSame; $('#c-lang').value = S.clang;
  renderTerms();
}
function guard(fn, statusEl) { return async (...a) => { try { await fn(...a); } catch (e) { console.error(e); if (statusEl) $(statusEl).textContent = '✗ ' + e.message; toast('✗ ' + e.message, 6000); } }; }
function doN() { computeN(); renderN(); if (!R.points.length) throw new Error('Không có điểm khảo sát hợp lệ — kiểm tra dữ liệu.'); }
function doReg() { if (!R.points) doN(); regress(); renderReg(); $('#reg-status').textContent = `✓ Đã hồi quy ${S.n} hàm dạng.`; }
function doField() { if (!R.models) doReg(); R.theo = theoInfo(); R.stats = fieldStats(); renderFieldStats(); draw3D($('#cv3d')); drawSlice($('#cvslice')); }
function renderFieldStats() {
  const st = R.stats, u = esc(S.unit), pos = m => `(${sig(m.x, 5)}; ${sig(m.y, 5)}; ${sig(m.z, 5)})`;
  $('#field-stats').innerHTML = `<div class="kpis"><div class="kpi"><b>${fx(st.min.v)} ${u}</b><span>Min tại ${pos(st.min)}</span></div><div class="kpi"><b>${fx(st.max.v)} ${u}</b><span>Max tại ${pos(st.max)}</span></div><div class="kpi"><b>${fx(st.mean)} ± ${fx(st.sd)} ${u}</b><span>Trung bình ± độ lệch chuẩn (CV ${fx(st.cv, 1)}%)</span></div>${Number.isFinite(st.inT) ? `<div class="kpi"><b>${fx(st.inT * 100, 1)}%</b><span>thể tích trong ${tl(st.lo)}–${tl(st.hi)} ${u}</span></div>` : ''}</div>` +
    (isUnstable(st) ? `<div class="badbox"><b>Mô hình thực nghiệm mất ổn định khi ngoại suy</b>: giá trị dự báo đạt ${fx(st.min.v)} … ${fx(st.max.v)} ${u}, vượt xa khoảng cường độ nguồn ${tl(st.tmin)}–${tl(st.tmax)} ${u}. Nguyên nhân: số điểm khảo sát (${R.m}) quá ít so với số hệ số (${R.p}), các hệ số bậc hai triệt tiêu nhau tại điểm đo nhưng bùng nổ ở nơi khác. Hệ số hồi quy vẫn đúng (tab 3) nhưng <u>không nên dùng trường này để kết luận</u>.<div class="row tight"><button class="sm primary" id="fix-stable">Dùng cấu hình ổn định: dạng {1,x,y,z,xy,yz,xz,xyz} + đưa nguồn vào hồi quy</button>${R.theo && S.fModel !== 'theo' ? '<button class="sm" id="fix-theo">Dùng hàm dạng lý thuyết 8 nút</button>' : ''}</div></div>` : '') +
    (st.outFrac > 0.02 && !isUnstable(st) ? `<div class="warnbox">${fx(st.outFrac * 100, 1)}% thể tích có giá trị ngoài khoảng cường độ các nguồn (${tl(st.tmin)}–${tl(st.tmax)} ${u}) — hàm hồi quy đang ngoại suy kém ở vùng xa điểm khảo sát. Nên thêm điểm khảo sát ở các vùng này hoặc bật "Đưa chính các nguồn vào hồi quy".</div>` : '') +
    (S.fModel === 'exp' && !R.theo && S.n === 8 ? '<p class="muted small">Hàm dạng lý thuyết chưa dùng được: cần 8 nguồn nằm đúng tại 8 đỉnh của miền hộp (tab 1).</p>' : '');
  const fs = $('#fix-stable'); if (fs) fs.onclick = guard(async () => { S.incSrc = true; S.terms = [...PRESETS.thesis]; S.fModel = 'exp'; save(); renderInputs(); await solveAll(); toast('✓ Đã giải lại với cấu hình ổn định.'); });
  const ft = $('#fix-theo'); if (ft) ft.onclick = guard(async () => { S.fModel = 'theo'; save(); renderInputs(); await solveAll(); toast('✓ Đã giải lại với hàm dạng lý thuyết.'); });
}
function isUnstable(st) { const span = Math.max(1e-9, st.tmax - st.tmin, Math.abs(st.tmax) * 0.05); return st.model !== 'theo' && (st.max.v > st.tmax + 5 * span || st.min.v < st.tmin - 5 * span || st.outFrac > 0.5); }
function doInv() { if (!R.stats) doField(); const k = parseNum($('#iv-k').value); if (!Number.isFinite(k)) throw new Error('Nhập giá trị k.'); const r = inverse(k, +$('#iv-n').value || 6); r.k = k; R.inv = r;
  $('#iv-out').innerHTML = r.none ? `<div class="warnbox">Không có điểm nào: giá trị ${tl(k)} nằm ngoài khoảng của trường (${fx(r.min)} – ${fx(r.max)} ${esc(S.unit)}).</div>` :
    `<table><tr><th>#</th><th>x</th><th>y</th><th>z</th><th>Giá trị</th><th>(T − k)²</th></tr>${r.sols.map((s, i) => `<tr><td>${i + 1}</td><td>${sig(s.x, 6)}</td><td>${sig(s.y, 6)}</td><td>${sig(s.z, 6)}</td><td>${sig(s.v, 6)}</td><td>${sig(s.obj, 3)}</td></tr>`).join('')}</table><p class="muted small">Các nghiệm nằm trên mặt đẳng trị T = k; mỗi lần giải xuất phát từ điểm lưới gần nhất (tương tự Solver GRG của Excel).</p>`; }
function doFw() { const x = parseNum($('#fw-x').value), y = parseNum($('#fw-y').value), z = parseNum($('#fw-z').value); if (![x, y, z].every(Number.isFinite)) throw new Error('Nhập đủ x, y, z.'); if (!R.models) doReg(); R.theo = theoInfo(); checkReady();
  const th = intens(), Ne = R.models.map((_, i) => Nexp(i, x, y, z)), Te = Ne.reduce((s, v, i) => s + v * th[i], 0), Nt = R.theo ? R.theo.sgn.map((_, i) => Ntheo(i, x, y, z)) : null, Tt = Nt ? Nt.reduce((s, v, i) => s + v * th[i], 0) : NaN;
  const B = bounds(), outside = x < B.x0 || x > B.x1 || y < B.y0 || y > B.y1 || z < B.z0 || z > B.z1;
  $('#fw-out').innerHTML = `${outside ? '<div class="warnbox">Điểm nằm ngoài miền khảo sát — kết quả là ngoại suy.</div>' : ''}<div class="kpis"><div class="kpi"><b>${fx(Te, 3)} ${esc(S.unit)}</b><span>Hàm dạng thực nghiệm</span></div>${Nt ? `<div class="kpi"><b>${fx(Tt, 3)} ${esc(S.unit)}</b><span>Hàm dạng lý thuyết</span></div>` : ''}</div>
    <table><tr><th></th>${Ne.map((_, i) => `<th>N${i + 1}</th>`).join('')}<th>ΣN</th></tr><tr><td class="l">Thực nghiệm</td>${Ne.map(v => `<td>${sig(v, 4)}</td>`).join('')}<td>${sig(Ne.reduce((a, b) => a + b, 0), 4)}</td></tr>${Nt ? `<tr><td class="l">Lý thuyết</td>${Nt.map(v => `<td>${sig(v, 4)}</td>`).join('')}<td>${sig(Nt.reduce((a, b) => a + b, 0), 4)}</td></tr>` : ''}</table>`; }
function doExt() { if (!R.stats) doField(); const st = R.stats; $('#ext-out').innerHTML = `<table><tr><th class="l"></th><th>Giá trị (${esc(S.unit)})</th><th>x</th><th>y</th><th>z</th></tr>${[['Max', st.max], ['Min', st.min]].map(([n, m]) => `<tr><td class="l"><b>${n}</b></td><td>${fx(m.v, 4)}</td><td>${sig(m.x, 6)}</td><td>${sig(m.y, 6)}</td><td>${sig(m.z, 6)}</td></tr>`).join('')}</table><p class="muted small">Tìm trên lưới 9×9×9 rồi tinh chỉnh bằng Nelder–Mead có ràng buộc biên. Mô hình: ${S.fModel === 'theo' ? 'lý thuyết' : 'thực nghiệm'}.</p>`; }
function doVal() { if (!R.models) doReg(); R.theo = theoInfo(); validate(); renderVal(); $('#val-status').textContent = `✓ ${R.val.out.length} điểm.`; }
async function solveAll() {
  doN(); doReg(); doField(); doExt();
  if (isNum($('#iv-k').value)) doInv();
  if (S.val.some(r => r.slice(0, 3).every(isNum))) { try { doVal(); } catch (e) { toast('Kiểm chứng: ' + e.message); } }
  renderConcl(); showTab('t-concl'); toast('✓ Đã giải xong toàn bộ.');
}
function showTab(id) { $$('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === id)); $$('.tab').forEach(t => t.classList.toggle('active', t.id === id));
  if (id === 't-field' && R.stats) { draw3D($('#cv3d')); drawSlice($('#cvslice')); } }

function demo() {
  S = newState(); S.name = 'Buồng dưỡng hộ ngói CIE1 — trường nhiệt độ'; S.param = 'Nhiệt độ'; S.unit = '°C'; S.lunit = 'mm';
  S.sources = [[4600, 0, 0], [4600, 2100, 0], [0, 2100, 0], [0, 0, 0], [4600, 0, -1900], [4600, 2100, -1900], [0, 2100, -1900], [0, 0, -1900]].map(r => r.map(String));
  S.bounds = { xmin: '0', xmax: '4600', ymin: '0', ymax: '2100', zmin: '-1900', zmax: '0' };
  S.mode = 'direct';
  S.direct = [[1150, 525, 0, -2.8722, 4.3076, 6.736, -4.4456, -3.1146, 1.5593, 0.0882, -1.1993], [3450, 1575, 0, -1.048, 2.0424, 0.3603, 0.8797, -0.1043, -1.4893, -0.0924, 0.3143], [3450, 1575, -1900, 0.9476, 0.2889, 0.3845, -2.7949, -0.1708, -0.8893, 2.5305, 0.5367],
    [1150, 525, -1900, 0.2511, 0.973, -0.2059, 0.9309, 1.7464, -1.3417, -2.958, 1.4016], [2300, 1050, -1400, 4.696, 0.0985, 0.5446, 0.3188, 1.7282, -6.3431, 1.7099, -1.7862], [2300, 1050, -614.85, 0.6014, 0.2204, 0.2889, 0.5344, -1.1045, -0.9032, 0.4524, 0.849],
    [1533.364, 1399.493, -1330, -3.8286, 1.6851, -1.4534, 1.1031, 4.7691, 1.9532, -1.8012, -1.4543], [3066.636, 699.9825, -950, -0.5516, 0.2328, 0.324, 0.1258, 0.0554, -0.1321, 0.5134, 0.3161], [2300, 1050, -950, 1.6778, 8.4409, 3.8426, -4.3823, 1.5055, -3.1211, -6.8417, 0.5369]].map(r => r.map(String));
  S.terms = [...PRESETS.matlab]; S.intens = ['71.65', '63.81', '62.08', '56.89', '52.08', '72.63', '63.30', '59.25']; S.lo = '50'; S.hi = '60'; S.grid = 14;
  R = {}; save(); setupGrids(); renderInputs(); clearOutputs();
  $('#setup-status').textContent = '✓ Đã nạp dữ liệu từ file "HamVaPhanTichPhuongSai" và bảng 4.20 của luận văn. Bấm "▶ Giải toàn bộ".';
}
function clearOutputs() { for (const id of ['n-out', 'reg-summary', 'reg-out', 'ch-parity', 'ch-sum', 'field-stats', 'fw-out', 'iv-out', 'ext-out', 'val-out', 'ch-val', 'concl']) $('#' + id).innerHTML = ''; }
function bind() {
  $$('.tabs button').forEach(b => b.onclick = () => showTab(b.dataset.tab));
  const txt = (id, k) => $('#' + id).addEventListener('input', e => { S[k] = e.target.value; save(); });
  txt('p-name', 'name'); txt('p-param', 'param'); txt('p-unit', 'unit'); txt('p-lunit', 'lunit'); txt('f-lo', 'lo'); txt('f-hi', 'hi');
  for (const k of Object.keys(S.bounds)) $('#b-' + k).addEventListener('input', e => { S.bounds[k] = e.target.value; save(); });
  $('#p-n').addEventListener('change', e => { const n = Math.max(2, Math.min(30, +e.target.value || 8)); S.n = n; R = {}; setupGrids(); save(); clearOutputs(); });
  $('#btn-bounds-auto').onclick = () => { const s = sourcesXYZ().filter(r => r.every(Number.isFinite)); if (!s.length) return toast('Chưa nhập tọa độ nguồn.'); ['x', 'y', 'z'].forEach((a, i) => { S.bounds[a + 'min'] = String(Math.min(...s.map(r => r[i]))); S.bounds[a + 'max'] = String(Math.max(...s.map(r => r[i]))); }); renderInputs(); save(); };
  $$('[name=mode]').forEach(r => r.onchange = () => { S.mode = r.value; save(); renderInputs(); });
  $('#d-incsrc').onchange = e => { S.incSrc = e.target.checked; save(); };
  $('#btn-raw-add').onclick = () => { const id = 'P' + (new Set(S.raw.map(r => r[0])).size + 1); for (let i = 0; i < S.n; i++) S.raw.push([id, ...Array(4 + S.n).fill('')]); setupGrids(); save(); };
  $('#btn-raw-template').onclick = () => download('\ufeff' + ['Ma diem,x,y,z,' + Array.from({ length: S.n }, (_, i) => 'theta' + (i + 1)).join(',') + ',tau', ...Array.from({ length: S.n }, (_, k) => `P1,1150,525,0,${Array.from({ length: S.n }, () => '').join(',')},`)].join('\r\n'), 'mau_so_lieu_tho.csv', 'text/csv');
  $('#terms').onchange = () => { S.terms = $$('#terms input:checked').map(i => i.value); save(); };
  $$('[data-preset]').forEach(b => b.onclick = () => { S.terms = [...PRESETS[b.dataset.preset]]; renderTerms(); save(); });
  $('#btn-compute-n').onclick = guard(doN, '#n-status');
  $('#btn-reg').onclick = guard(doReg, '#reg-status');
  $('#btn-field').onclick = guard(doField);
  $('#f-model').onchange = e => { S.fModel = e.target.value; save(); guard(doField)(); };
  $('#f-cmap').onchange = e => { S.cmap = e.target.value; save(); if (R.stats) { draw3D($('#cv3d')); drawSlice($('#cvslice')); } };
  $('#f-grid').onchange = e => { S.grid = Math.max(4, Math.min(40, +e.target.value || 14)); save(); if (R.stats) draw3D($('#cv3d')); };
  $('#s-plane').onchange = e => { S.plane = e.target.value; save(); guard(() => drawSlice($('#cvslice')))(); };
  $('#s-pos').oninput = e => { S.pos = +e.target.value; guard(() => drawSlice($('#cvslice')))(); }; $('#s-pos').onchange = save;
  $('#s-iso').onchange = e => { S.iso = e.target.checked; save(); guard(() => drawSlice($('#cvslice')))(); };
  const c3 = $('#cv3d'); let dragP = null;
  c3.addEventListener('mousedown', e => { dragP = { x: e.clientX, y: e.clientY, az: S.view.az, el: S.view.el }; });
  window.addEventListener('mousemove', e => { if (!dragP || !R.stats) return; S.view.az = dragP.az - (e.clientX - dragP.x) * 0.5; S.view.el = Math.max(-89, Math.min(89, dragP.el + (e.clientY - dragP.y) * 0.4)); draw3D(c3); });
  window.addEventListener('mouseup', () => { if (dragP) { dragP = null; save(); } });
  $('#btn-view-reset').onclick = () => { S.view = { az: -37.5, el: 30 }; save(); if (R.stats) draw3D(c3); };
  $$('[data-dl]').forEach(b => b.onclick = guard(async () => { if (!R.stats) throw new Error('Chưa vẽ trường.'); const blob = await canvasPNG(b.dataset.dl); download(blob, fname(b.dataset.dl === 'cv3d' ? '_3D.png' : '_matcat.png')); }));
  window.addEventListener('resize', () => { if (R.stats && $('#t-field').classList.contains('active')) { draw3D($('#cv3d')); drawSlice($('#cvslice')); } });
  $('#btn-fw').onclick = guard(doFw); $('#btn-iv').onclick = guard(doInv); $('#btn-ext').onclick = guard(doExt);
  $('#v-same').onchange = e => { S.vSame = e.target.checked; save(); setupGrids(); };
  $('#btn-val').onclick = guard(doVal, '#val-status');
  $('#c-lang').onchange = e => { S.clang = e.target.value; save(); renderConcl(); };
  $('#btn-concl').onclick = renderConcl;
  $('#btn-copy-concl').onclick = async () => { await navigator.clipboard.writeText(conclusions().join('\n\n')); toast('✓ Đã copy kết luận.'); };
  $('#btn-solve-all').onclick = guard(solveAll);
  $('#btn-x-report').onclick = guard(async () => { if (!R.stats) await solveAll(); await report(); });
  $('#btn-x-xlsx').onclick = guard(() => { if (!R.models) throw new Error('Chưa giải — bấm "▶ Giải toàn bộ".'); xlsx(); });
  $('#btn-x-matlab').onclick = guard(() => { if (!R.models) throw new Error('Chưa giải — bấm "▶ Giải toàn bộ".'); matlab(); });
  $('#btn-x-csv').onclick = guard(() => { if (!R.models) throw new Error('Chưa giải — bấm "▶ Giải toàn bộ".'); csvGrid(); });
  $('#btn-demo').onclick = demo;
  $('#btn-new').onclick = () => { if (!confirm('Xóa toàn bộ dữ liệu dự án hiện tại?')) return; S = newState(); R = {}; save(); setupGrids(); renderInputs(); clearOutputs(); };
  $('#btn-save').onclick = () => download(JSON.stringify(S, null, 1), fname('.shapefield.json'), 'application/json');
  $('#in-proj').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { S = Object.assign(newState(), JSON.parse(await f.text())); R = {}; save(); setupGrids(); renderInputs(); clearOutputs(); toast('✓ Đã mở dự án.'); } catch { toast('✗ File không hợp lệ.'); } e.target.value = ''; };
}
load(); bind(); setupGrids(); renderInputs();
if (!S.direct.length && !S.raw.length) $('#setup-status').textContent = 'Bắt đầu: nhập tọa độ nguồn và biên miền, hoặc bấm "Nạp dữ liệu mẫu" để xem ví dụ.';
