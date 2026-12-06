/* ShapeField — mô hình hóa trường vô hướng bằng hàm dạng thực nghiệm trong buồng có hình khối bất kỳ
   (hộp, trụ, lăng trụ đáy đa giác, hoặc bản vẽ 3D STL/OBJ/DXF). Toàn bộ tính toán chạy trong trình duyệt. */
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
const tl = v => String(+(+v).toPrecision(6)).replace('-', '−');

/* ================= SỐ HẠNG ĐA THỨC (tới bậc 3) ================= */
const termId = (a, b, c) => (a || b || c) ? (a ? 'x' + (a > 1 ? a : '') : '') + (b ? 'y' + (b > 1 ? b : '') : '') + (c ? 'z' + (c > 1 ? c : '') : '') : '1';
const TERMS_ALL = []; for (let d = 0; d <= 3; d++) for (let a = d; a >= 0; a--) for (let b = d - a; b >= 0; b--) TERMS_ALL.push(termId(a, b, d - a - b));
const EXP = {};
function termExp(id) { if (EXP[id]) return EXP[id]; const e = [0, 0, 0]; if (id !== '1') for (const m of id.matchAll(/([xyz])(\d?)/g)) e['xyz'.indexOf(m[1])] += +(m[2] || 1); return (EXP[id] = e); }
const SUP = { 2: '²', 3: '³' };
function termLabel(id) { if (id === '1') return '1'; const e = termExp(id); return ['x', 'y', 'z'].map((v, k) => e[k] ? v + (SUP[e[k]] || '') : '').filter(Boolean).join('·'); }
const termDeg = id => termExp(id).reduce((a, b) => a + b, 0);
function termVal(id, x, y, z) { const e = termExp(id); return x ** e[0] * y ** e[1] * z ** e[2]; }
function termMat(id) { if (id === '1') return ''; const e = termExp(id); return ['X', 'Y', 'Z'].map((v, k) => e[k] ? v + (e[k] > 1 ? '.^' + e[k] : '') : '').filter(Boolean).join('.*'); }
function termPlain(id) { if (id === '1') return ''; const e = termExp(id); return ['x', 'y', 'z'].map((v, k) => e[k] ? v + (e[k] > 1 ? '^' + e[k] : '') : '').filter(Boolean).join('*'); }
const PRESETS = {
  linear: ['1', 'x', 'y', 'z'], thesis: ['1', 'x', 'y', 'z', 'xy', 'yz', 'xz', 'xyz'], matlab: ['1', 'x', 'y', 'z', 'x2', 'y2', 'z2', 'xz'],
  quad: ['1', 'x', 'y', 'z', 'xy', 'xz', 'yz', 'x2', 'y2', 'z2'], quadxyz: ['1', 'x', 'y', 'z', 'xy', 'xz', 'yz', 'x2', 'y2', 'z2', 'xyz'], cubic: [...TERMS_ALL]
};
const PRESET_NAME = { linear: 'Tuyến tính', thesis: 'Tam tuyến tính (Minitab bảng 4.19)', matlab: 'Như file Matlab', quad: 'Bậc 2 đầy đủ', quadxyz: 'Bậc 2 + xyz', cubic: 'Bậc 3 đầy đủ' };

/* ================= STATE ================= */
const newGeo = () => ({ type: 'box', cyl: { axis: 'z', c1: '', c2: '', r: '', a0: '', a1: '' }, poly: { pts: [], z0: '', z1: '' }, mesh: { scale: '1', axes: 'none', dx: '0', dy: '0', dz: '0' } });
const newState = () => ({
  name: 'Dự án mới', param: 'Nhiệt độ', unit: '°C', lunit: 'mm', n: 8,
  sources: Array.from({ length: 8 }, () => ['', '', '']),
  bounds: { xmin: '', xmax: '', ymin: '', ymax: '', zmin: '', zmax: '' }, geo: newGeo(),
  mode: 'direct', raw: [], direct: [], incSrc: false,
  terms: [...PRESETS.matlab],
  intens: Array(8).fill(''), fModel: 'exp', cmap: 'jet', grid: 16, lo: '', hi: '',
  val: [], vSame: true, plane: 'xy', pos: 50, iso: true, view: { az: -37.5, el: 30 }, clang: 'vi'
});
let S = newState();
let R = {};      // kết quả tính (không lưu)
let MESH = null; // bản vẽ 3D đã nạp: {name, tri:[...9 số/tam giác], pts:[{x,y,z,layer}]}
const save = () => { try { localStorage.setItem('sf_state', JSON.stringify(S)); } catch {} };
function load() { try { const s = JSON.parse(localStorage.getItem('sf_state') || 'null'); if (s) { S = Object.assign(newState(), s); S.geo = Object.assign(newGeo(), S.geo || {}); } } catch {} }
const saveMesh = () => { try { localStorage.setItem('sf_mesh', MESH ? JSON.stringify(MESH) : ''); } catch { toast('Bản vẽ lớn, trình duyệt không tự lưu được — hãy bấm "Lưu dự án" để giữ lại.', 7000); } };
function loadMesh() { try { const s = localStorage.getItem('sf_mesh'); MESH = s ? JSON.parse(s) : null; } catch { MESH = null; } }

/* ================= GRID EDITOR (dán từ Excel) ================= */
function gridEditor(el, cols, rows, opts = {}) {
  const render = () => {
    el.innerHTML = `<table class="grid"><tr><th>#</th>${cols.map(c => `<th>${esc(c)}</th>`).join('')}${opts.fixed ? '' : '<th></th>'}</tr>` +
      rows.map((r, i) => `<tr><td class="rn">${opts.rowLabel ? esc(opts.rowLabel(i)) : i + 1}</td>${cols.map((_, j) => `<td><input data-r="${i}" data-c="${j}" value="${esc(r[j] ?? '')}"></td>`).join('')}${opts.fixed ? '' : `<td><button class="sm danger" data-del="${i}" title="Xóa dòng">×</button></td>`}</tr>`).join('') + '</table>' +
      (opts.fixed ? '' : `<div class="row tight" style="padding:4px 6px"><button class="sm" data-add>+ Dòng</button><button class="sm danger" data-clear>Xóa hết</button><span class="muted small">${rows.length} dòng</span></div>`);
  };
  const changed = () => { save(); opts.onChange && opts.onChange(); };
  el.oninput = e => { const t = e.target; if (t.dataset.r == null) return; rows[+t.dataset.r][+t.dataset.c] = t.value; save(); };
  el.onchange = e => { if (e.target.dataset.r != null) opts.onChange && opts.onChange(); };
  el.onclick = e => {
    if (e.target.dataset.del != null) { rows.splice(+e.target.dataset.del, 1); render(); changed(); }
    else if (e.target.hasAttribute('data-add')) { rows.push(cols.map(() => '')); render(); changed(); }
    else if (e.target.hasAttribute('data-clear')) { if (confirm('Xóa hết dữ liệu trong bảng này?')) { rows.length = 0; render(); changed(); } }
  };
  el.onpaste = e => {
    const t = e.target; if (t.dataset.r == null) return;
    const txt = e.clipboardData.getData('text/plain'); if (!/[\t\n]/.test(txt.trim())) return;
    e.preventDefault();
    const lines = txt.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map(l => l.split('\t'));
    const r0 = +t.dataset.r, c0 = +t.dataset.c;
    lines.forEach((l, i) => { if (opts.fixed && r0 + i >= rows.length) return; while (rows.length <= r0 + i) rows.push(cols.map(() => '')); l.forEach((v, j) => { if (c0 + j < cols.length) rows[r0 + i][c0 + j] = v.trim(); }); });
    render(); changed(); toast(`Đã dán ${lines.length} dòng.`);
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
    if (nv < 1e-9 || Q.length >= m) continue;
    Q.push(v.map(x => x / nv)); keep.push(j); rcol.push(nv); Rm.push(rcol);
  }
  const k = Q.length, Rr = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => j >= i ? Rm[j][i] : 0));
  const qty = Q.map(q => q.reduce((s, qi, i) => s + qi * y[i], 0)), bs = Array(k).fill(0);
  for (let i = k - 1; i >= 0; i--) { let s = qty[i]; for (let j = i + 1; j < k; j++) s -= Rr[i][j] * bs[j]; bs[i] = s / Rr[i][i]; }
  const Ri = Array.from({ length: k }, () => Array(k).fill(0));
  for (let i = k - 1; i >= 0; i--) { Ri[i][i] = 1 / Rr[i][i]; for (let j = i + 1; j < k; j++) { let s = 0; for (let l = i + 1; l <= j; l++) s += Rr[i][l] * Ri[l][j]; Ri[i][j] = -s / Rr[i][i]; } }
  const beta = Array(p).fill(0), covDiag = Array(p).fill(NaN), aliased = Array(p).fill(true);
  keep.forEach((j, a) => { beta[j] = bs[a] / norms[j]; aliased[j] = false; let s = 0; for (let l = 0; l < k; l++) s += Ri[a][l] * Ri[a][l]; covDiag[j] = s / (norms[j] * norms[j]); });
  return { beta, aliased, rank: k, covDiag };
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

/* ================= HÌNH HỌC ================= */
function bounds() { const b = S.bounds, v = k => parseNum(b[k]); return { x0: v('xmin'), x1: v('xmax'), y0: v('ymin'), y1: v('ymax'), z0: v('zmin'), z1: v('zmax') }; }
const invalidateGeo = () => { R.geo = null; R.dom = {}; R.stats = null; };
function boxTris(B) {
  const c = (i, j, k) => [i ? B.x1 : B.x0, j ? B.y1 : B.y0, k ? B.z1 : B.z0], t = [];
  const quad = (a, b, cc, d) => t.push(...a, ...b, ...cc, ...a, ...cc, ...d);
  quad(c(0, 0, 0), c(0, 1, 0), c(1, 1, 0), c(1, 0, 0)); quad(c(0, 0, 1), c(1, 0, 1), c(1, 1, 1), c(0, 1, 1));
  quad(c(0, 0, 0), c(1, 0, 0), c(1, 0, 1), c(0, 0, 1)); quad(c(0, 1, 0), c(0, 1, 1), c(1, 1, 1), c(1, 1, 0));
  quad(c(0, 0, 0), c(0, 0, 1), c(0, 1, 1), c(0, 1, 0)); quad(c(1, 0, 0), c(1, 1, 0), c(1, 1, 1), c(1, 0, 1));
  return t;
}
function cylTris(g) {
  const ax = g.axis, c1 = parseNum(g.c1), c2 = parseNum(g.c2), r = parseNum(g.r), a0 = parseNum(g.a0), a1 = parseNum(g.a1);
  if (![c1, c2, r, a0, a1].every(Number.isFinite) || r <= 0 || a1 <= a0) throw new Error('Thông số hình trụ chưa hợp lệ (cần tâm, bán kính > 0, đầu < cuối).');
  const P = (a, u, v) => ax === 'z' ? [u, v, a] : ax === 'x' ? [a, u, v] : [u, a, v], K = 72, t = [];
  for (let i = 0; i < K; i++) {
    const t0 = 2 * Math.PI * i / K, t1 = 2 * Math.PI * (i + 1) / K, u0 = c1 + r * Math.cos(t0), v0 = c2 + r * Math.sin(t0), u1 = c1 + r * Math.cos(t1), v1 = c2 + r * Math.sin(t1);
    t.push(...P(a0, u0, v0), ...P(a0, u1, v1), ...P(a1, u1, v1), ...P(a0, u0, v0), ...P(a1, u1, v1), ...P(a1, u0, v0));
    t.push(...P(a0, c1, c2), ...P(a0, u1, v1), ...P(a0, u0, v0), ...P(a1, c1, c2), ...P(a1, u0, v0), ...P(a1, u1, v1));
  }
  return t;
}
function earClip(pts) { // tam giác hóa đa giác đơn (lồi hoặc lõm)
  let idx = pts.map((_, i) => i); const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  if (area < 0) idx.reverse();
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inTri = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  const out = []; let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length], a = pts[ia], b = pts[ib], c = pts[ic];
      if (cross(a, b, c) <= 0) continue;
      if (idx.some(j => j !== ia && j !== ib && j !== ic && inTri(pts[j], a, b, c))) continue;
      out.push([ia, ib, ic]); idx.splice(i, 1); cut = true; break;
    }
    if (!cut) throw new Error('Đa giác mặt bằng tự cắt hoặc các đỉnh trùng nhau — kiểm tra thứ tự đỉnh.');
  }
  out.push(idx); return { tris: out, area: Math.abs(area) / 2 };
}
function polyTris(g) {
  const pts = g.pts.map(r => [parseNum(r[0]), parseNum(r[1])]).filter(p => p.every(Number.isFinite)), z0 = parseNum(g.z0), z1 = parseNum(g.z1);
  if (pts.length < 3) throw new Error('Cần ít nhất 3 đỉnh đa giác mặt bằng (x, y).');
  if (!(Number.isFinite(z0) && Number.isFinite(z1) && z1 > z0)) throw new Error('Cần z đáy < z đỉnh cho lăng trụ.');
  const { tris } = earClip(pts), t = [];
  for (const [a, b, c] of tris) { t.push(pts[a][0], pts[a][1], z0, pts[c][0], pts[c][1], z0, pts[b][0], pts[b][1], z0); t.push(pts[a][0], pts[a][1], z1, pts[b][0], pts[b][1], z1, pts[c][0], pts[c][1], z1); }
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; t.push(p[0], p[1], z0, q[0], q[1], z0, q[0], q[1], z1, p[0], p[1], z0, q[0], q[1], z1, p[0], p[1], z1); }
  return t;
}
function meshXf() { const m = S.geo.mesh, sc = parseNum(m.scale) || 1, d = [parseNum(m.dx) || 0, parseNum(m.dy) || 0, parseNum(m.dz) || 0];
  return (x, y, z) => { const p = m.axes === 'yup' ? [x, -z, y] : m.axes === 'zdown' ? [x, -y, -z] : [x, y, z]; return [p[0] * sc + d[0], p[1] * sc + d[1], p[2] * sc + d[2]]; }; }
function meshTris() {
  if (!MESH || !MESH.tri?.length) throw new Error('Chưa nạp bản vẽ 3D có mặt (STL/OBJ/DXF 3DFACE).');
  const f = meshXf(), T = MESH.tri, t = new Array(T.length);
  for (let i = 0; i < T.length; i += 3) { const p = f(T[i], T[i + 1], T[i + 2]); t[i] = p[0]; t[i + 1] = p[1]; t[i + 2] = p[2]; }
  return t;
}
function prepGeo(tri, kind) {
  const nT = Math.floor(tri.length / 9); if (!nT) throw new Error('Hình học rỗng.');
  const B = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
  for (let i = 0; i < nT * 9; i += 3) { const x = tri[i], y = tri[i + 1], z = tri[i + 2]; if (!(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z))) throw new Error('Tọa độ đỉnh không hợp lệ trong hình học.');
    if (x < B.x0) B.x0 = x; if (x > B.x1) B.x1 = x; if (y < B.y0) B.y0 = y; if (y > B.y1) B.y1 = y; if (z < B.z0) B.z0 = z; if (z > B.z1) B.z1 = z; }
  const E = Math.max(B.x1 - B.x0, B.y1 - B.y0, B.z1 - B.z0); if (!(E > 0)) throw new Error('Hình học suy biến (kích thước bằng 0).');
  if (Math.min(B.x1 - B.x0, B.y1 - B.y0, B.z1 - B.z0) <= E * 1e-9) throw new Error('Hình học phẳng (một chiều bằng 0) — cần khối 3D kín.');
  const T = Float64Array.from(tri.slice(0, nT * 9));
  // ô lưới (y, z) để tăng tốc phép bắn tia theo trục x
  const NB = Math.max(8, Math.min(96, Math.round(Math.sqrt(nT) * 1.5))), by = (B.y1 - B.y0) / NB, bz = (B.z1 - B.z0) / NB;
  const bins = Array.from({ length: NB * NB }, () => []);
  for (let t = 0; t < nT; t++) { const o = t * 9, ys = [T[o + 1], T[o + 4], T[o + 7]], zs = [T[o + 2], T[o + 5], T[o + 8]];
    const j0 = Math.max(0, Math.floor((Math.min(...ys) - B.y0) / by)), j1 = Math.min(NB - 1, Math.floor((Math.max(...ys) - B.y0) / by)), k0 = Math.max(0, Math.floor((Math.min(...zs) - B.z0) / bz)), k1 = Math.min(NB - 1, Math.floor((Math.max(...zs) - B.z0) / bz));
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) bins[k * NB + j].push(t); }
  // hàn đỉnh, pháp tuyến, cạnh
  const q = E * 1e-7, vmap = new Map(), V = [], F = new Int32Array(nT * 3);
  for (let i = 0; i < nT * 3; i++) { const x = T[i * 3], y = T[i * 3 + 1], z = T[i * 3 + 2], key = Math.round(x / q) + ',' + Math.round(y / q) + ',' + Math.round(z / q); let id = vmap.get(key); if (id == null) { id = V.length; V.push([x, y, z]); vmap.set(key, id); } F[i] = id; }
  const Nn = new Float64Array(nT * 3); let area = 0, vol = 0;
  for (let t = 0; t < nT; t++) { const o = t * 9, ax = T[o], ay = T[o + 1], az = T[o + 2], ux = T[o + 3] - ax, uy = T[o + 4] - ay, uz = T[o + 5] - az, vx = T[o + 6] - ax, vy = T[o + 7] - ay, vz = T[o + 8] - az;
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, L = Math.hypot(cx, cy, cz); area += L / 2;
    if (L > 0) { Nn[t * 3] = cx / L; Nn[t * 3 + 1] = cy / L; Nn[t * 3 + 2] = cz / L; }
    vol += (T[o] * (T[o + 4] * T[o + 8] - T[o + 5] * T[o + 7]) - T[o + 1] * (T[o + 3] * T[o + 8] - T[o + 5] * T[o + 6]) + T[o + 2] * (T[o + 3] * T[o + 7] - T[o + 4] * T[o + 6])) / 6; }
  const nV = V.length, em = new Map();
  for (let t = 0; t < nT; t++) for (let e = 0; e < 3; e++) { let a = F[t * 3 + e], b = F[t * 3 + (e + 1) % 3]; if (a === b) continue; if (a > b) [a, b] = [b, a]; const k = a * nV + b; const l = em.get(k); if (l) l.push(t); else em.set(k, [t]); }
  const edges = []; let open = 0, nonman = 0;
  for (const [k, fs] of em) { const a = Math.floor(k / nV), b = k % nV; if (fs.length === 1) open++; else if (fs.length > 2) nonman++;
    let feat = fs.length !== 2; if (!feat) { const d = Nn[fs[0] * 3] * Nn[fs[1] * 3] + Nn[fs[0] * 3 + 1] * Nn[fs[1] * 3 + 1] + Nn[fs[0] * 3 + 2] * Nn[fs[1] * 3 + 2]; feat = d < Math.cos(25 * Math.PI / 180); }
    edges.push([a, b, fs[0], fs.length > 1 ? fs[1] : -1, feat ? 1 : 0]); }
  return { kind, box: kind === 'box', tri: T, nT, B, E, NB, by, bz, bins, V, F, Nn, edges, open, nonman, closed: open === 0 && nonman === 0, area, volume: Math.abs(vol), jy: E * 1.3713e-6, jz: E * 2.7191e-6 };
}
function getGeo() {
  if (R.geo) return R.geo;
  const g = S.geo; let tri;
  if (g.type === 'box') { const B = bounds(); if (Object.values(B).some(v => !Number.isFinite(v))) throw new Error('Chưa nhập đủ biên hình hộp (tab 1).'); if (B.x1 <= B.x0 || B.y1 <= B.y0 || B.z1 <= B.z0) throw new Error('Biên hình hộp không hợp lệ (min phải nhỏ hơn max).'); tri = boxTris(B); }
  else if (g.type === 'cyl') tri = cylTris(g.cyl);
  else if (g.type === 'poly') tri = polyTris(g.poly);
  else tri = meshTris();
  R.geo = prepGeo(tri, g.type); R.dom = {};
  if (g.type === 'cyl') { const c = g.cyl; R.geo.volume = Math.PI * parseNum(c.r) ** 2 * (parseNum(c.a1) - parseNum(c.a0)); }
  return R.geo;
}
// Giao điểm của đường thẳng song song trục x đi qua (y, z) với các tam giác — trả về các x đã sắp xếp
function crossings(G, y, z) {
  const B = G.B; if (y < B.y0 || y > B.y1 || z < B.z0 || z > B.z1) return [];
  const j = Math.min(G.NB - 1, Math.floor((y - B.y0) / G.by)), k = Math.min(G.NB - 1, Math.floor((z - B.z0) / G.bz)), T = G.tri, xs = [];
  for (const t of G.bins[k * G.NB + j]) { const o = t * 9, y0 = T[o + 1], z0 = T[o + 2], e1y = T[o + 4] - y0, e1z = T[o + 5] - z0, e2y = T[o + 7] - y0, e2z = T[o + 8] - z0;
    const d = e1y * e2z - e2y * e1z; if (d === 0) continue; const py = y - y0, pz = z - z0, l1 = (py * e2z - e2y * pz) / d, l2 = (e1y * pz - py * e1z) / d;
    if (l1 < 0 || l2 < 0 || l1 + l2 > 1) continue; xs.push((1 - l1 - l2) * T[o] + l1 * T[o + 3] + l2 * T[o + 6]); }
  return xs.sort((a, b) => a - b);
}
function inside(x, y, z) {
  const G = getGeo(), B = G.B, t = G.E * 1e-9;
  if (x < B.x0 - t || x > B.x1 + t || y < B.y0 - t || y > B.y1 + t || z < B.z0 - t || z > B.z1 + t) return false;
  if (G.box) return true;
  const xs = crossings(G, y + G.jy, z + G.jz); let c = 0; for (const v of xs) if (v < x) c++; return (c & 1) === 1;
}
// Lưới điểm bên trong hình học (tâm ô), Gn = số ô theo chiều dài nhất
function domain(Gn) {
  const G = getGeo(); R.dom = R.dom || {}; if (R.dom[Gn]) return R.dom[Gn];
  const B = G.B, h = G.E / Gn, ext = [B.x1 - B.x0, B.y1 - B.y0, B.z1 - B.z0], [nx, ny, nz] = ext.map(e => Math.max(2, Math.round(e / h))), hx = ext[0] / nx, hy = ext[1] / ny, hz = ext[2] / nz;
  const xs = Array.from({ length: nx }, (_, i) => B.x0 + (i + 0.5) * hx), ys = Array.from({ length: ny }, (_, j) => B.y0 + (j + 0.5) * hy), zs = Array.from({ length: nz }, (_, k) => B.z0 + (k + 0.5) * hz);
  const mask = new Uint8Array(nx * ny * nz), pts = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) {
    const cr = G.box ? null : crossings(G, ys[j] + G.jy, zs[k] + G.jz); let p = 0;
    for (let i = 0; i < nx; i++) { let ok = true; if (cr) { while (p < cr.length && cr[p] < xs[i]) p++; ok = (p & 1) === 1; } if (ok) { mask[(k * ny + j) * nx + i] = 1; pts.push([xs[i], ys[j], zs[k]]); } }
  }
  if (!pts.length) throw new Error('Không có điểm lưới nào nằm trong hình học — bản vẽ có thể chưa kín, hoặc cần tăng độ phân giải.');
  return (R.dom[Gn] = { nx, ny, nz, hx, hy, hz, xs, ys, zs, mask, pts, cellVol: hx * hy * hz });
}
function ptTriDist(p, T, o) { // khoảng cách từ điểm đến tam giác (Ericson)
  const a = [T[o], T[o + 1], T[o + 2]], b = [T[o + 3], T[o + 4], T[o + 5]], c = [T[o + 6], T[o + 7], T[o + 8]];
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], add = (u, v, s) => [u[0] + v[0] * s, u[1] + v[1] * s, u[2] + v[2] * s];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap); let q;
  if (d1 <= 0 && d2 <= 0) q = a; else { const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) q = b; else { const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) q = add(a, ab, d1 / (d1 - d3)); else { const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
        if (d6 >= 0 && d5 <= d6) q = c; else { const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) q = add(a, ac, d2 / (d2 - d6)); else { const va = d3 * d6 - d5 * d4;
            if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) q = add(b, sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6)));
            else { const den = 1 / (va + vb + vc); q = add(add(a, ab, vb * den), ac, vc * den); } } } } } }
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
function surfDist(p) { const G = getGeo(); let d = Infinity; for (let t = 0; t < G.nT; t++) d = Math.min(d, ptTriDist(p, G.tri, t * 9)); return d; }
// trạng thái điểm: 'in' bên trong, 'on' trên bề mặt (sai lệch ≤ 0,5% kích thước), 'out' bên ngoài
function ptStatus(p) { const G = getGeo(), tol = G.E * 0.005; if (surfDist(p) <= tol) return 'on'; return inside(...p) ? 'in' : 'out'; }
const LEN_TO_M = { mm: 1e-3, cm: 1e-2, dm: 0.1, m: 1 };
function fmtVol(v) { const f = LEN_TO_M[(S.lunit || '').trim().toLowerCase()]; return f ? `${sig(v * f ** 3, 4)} m³` : `${sig(v, 4)} ${S.lunit}³`; }
function geoDesc(vi = true) {
  const g = S.geo, G = getGeo(), B = G.B, lu = S.lunit, d = v => tl(+v.toPrecision(5));
  if (g.type === 'box') return vi ? `hình hộp chữ nhật ${d(B.x1 - B.x0)} × ${d(B.y1 - B.y0)} × ${d(B.z1 - B.z0)} ${lu}` : `a rectangular box of ${d(B.x1 - B.x0)} × ${d(B.y1 - B.y0)} × ${d(B.z1 - B.z0)} ${lu}`;
  if (g.type === 'cyl') { const c = g.cyl; return vi ? `hình trụ tròn bán kính ${tl(parseNum(c.r))} ${lu}, dài ${d(parseNum(c.a1) - parseNum(c.a0))} ${lu} (trục song song ${c.axis})` : `a circular cylinder of radius ${tl(parseNum(c.r))} ${lu} and length ${d(parseNum(c.a1) - parseNum(c.a0))} ${lu} (axis parallel to ${c.axis})`; }
  if (g.type === 'poly') { const k = g.poly.pts.filter(r => isNum(r[0]) && isNum(r[1])).length; return vi ? `lăng trụ đáy đa giác ${k} đỉnh, cao ${d(B.z1 - B.z0)} ${lu}` : `a prism with a ${k}-vertex polygonal floor plan and height ${d(B.z1 - B.z0)} ${lu}`; }
  return vi ? `hình khối theo bản vẽ 3D "${MESH?.name || ''}" (${G.nT} mặt tam giác, bao ${d(B.x1 - B.x0)} × ${d(B.y1 - B.y0)} × ${d(B.z1 - B.z0)} ${lu})` : `the solid defined by the 3D drawing "${MESH?.name || ''}" (${G.nT} triangles, bounding box ${d(B.x1 - B.x0)} × ${d(B.y1 - B.y0)} × ${d(B.z1 - B.z0)} ${lu})`;
}

/* ===== ĐỌC BẢN VẼ 3D ===== */
function parseSTL(buf) {
  const dv = new DataView(buf);
  if (buf.byteLength >= 84) { const n = dv.getUint32(80, true); if (84 + n * 50 === buf.byteLength) { const tri = new Array(n * 9); for (let i = 0; i < n; i++) { const o = 84 + i * 50 + 12; for (let k = 0; k < 9; k++) tri[i * 9 + k] = dv.getFloat32(o + k * 4, true); } return { tri, pts: [] }; } }
  const txt = new TextDecoder().decode(buf), tri = [];
  for (const m of txt.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) tri.push(+m[1], +m[2], +m[3]);
  tri.length -= tri.length % 9; return { tri, pts: [] };
}
function parseOBJ(txt) {
  const v = [], tri = [], used = new Set();
  for (const line of txt.split(/\r?\n/)) { const p = line.trim().split(/\s+/);
    if (p[0] === 'v') v.push([+p[1], +p[2], +p[3]]);
    else if (p[0] === 'f') { const id = p.slice(1).map(s => { const i = parseInt(s.split('/')[0], 10); return i < 0 ? v.length + i : i - 1; }); id.forEach(i => used.add(i)); for (let k = 1; k < id.length - 1; k++) tri.push(...v[id[0]], ...v[id[k]], ...v[id[k + 1]]); } }
  const pts = v.map((q, i) => used.has(i) ? null : { x: q[0], y: q[1], z: q[2], layer: 'đỉnh rời' }).filter(Boolean); // đỉnh không thuộc mặt nào → coi là điểm
  return { tri, pts };
}
function parseDXF(txt) {
  const L = txt.split(/\r?\n/), ents = []; let ent = null, section = null, pendingSection = false;
  for (let i = 0; i + 1 < L.length; i += 2) { const c = parseInt(L[i], 10), v = L[i + 1].trim();
    if (c === 0) { if (ent && section === 'ENTITIES') ents.push(ent); ent = null; if (v === 'SECTION') pendingSection = true; else if (v === 'ENDSEC') section = null; else ent = { type: v, g: {} }; }
    else if (c === 2 && pendingSection) { section = v; pendingSection = false; }
    else if (ent) (ent.g[c] = ent.g[c] || []).push(v); }
  if (ent && section === 'ENTITIES') ents.push(ent);
  const tri = [], pts = [], n = (e, k) => parseFloat(e.g[k]?.[0]), xyz = (e, a, b, c) => [n(e, a), n(e, b), n(e, c) || 0];
  for (let i = 0; i < ents.length; i++) { const e = ents[i];
    if (e.type === '3DFACE') { const a = xyz(e, 10, 20, 30), b = xyz(e, 11, 21, 31), c = xyz(e, 12, 22, 32), d = xyz(e, 13, 23, 33); tri.push(...a, ...b, ...c); if (d.some((q, k) => Math.abs(q - c[k]) > 1e-12)) tri.push(...a, ...c, ...d); }
    else if (e.type === 'POINT') pts.push({ x: n(e, 10), y: n(e, 20), z: n(e, 30) || 0, layer: e.g[8]?.[0] || '0' });
    else if (e.type === 'POLYLINE' && (parseInt(e.g[70]?.[0] || '0', 10) & 64)) { // polyface mesh
      const vs = []; let j = i + 1;
      for (; j < ents.length && ents[j].type === 'VERTEX'; j++) { const q = ents[j], fl = parseInt(q.g[70]?.[0] || '0', 10);
        if (fl & 64) vs.push(xyz(q, 10, 20, 30)); else if (fl & 128) { const id = [71, 72, 73, 74].map(k => Math.abs(parseInt(q.g[k]?.[0] || '0', 10))).filter(Boolean).map(k => vs[k - 1]).filter(Boolean); for (let k = 1; k < id.length - 1; k++) tri.push(...id[0], ...id[k], ...id[k + 1]); } }
      i = j; } }
  return { tri, pts };
}
async function importMesh(file) {
  const ext = file.name.split('.').pop().toLowerCase(); let r;
  if (ext === 'stl') r = parseSTL(await file.arrayBuffer()); else if (ext === 'obj') r = parseOBJ(await file.text()); else if (ext === 'dxf') r = parseDXF(await file.text());
  else throw new Error('Định dạng chưa hỗ trợ — dùng STL, OBJ hoặc DXF.');
  if (!r.tri.length && !r.pts.length) throw new Error('Không đọc được mặt hoặc điểm nào trong file.' + (ext === 'dxf' ? ' DXF cần chứa 3DFACE / Polyface mesh (khối Solid ACIS không đọc được — hãy xuất STL).' : ''));
  MESH = { name: file.name, tri: r.tri.map(v => +(+v).toPrecision(8)), pts: r.pts.filter(p => [p.x, p.y, p.z].every(Number.isFinite)) };
  saveMesh(); S.geo.type = 'mesh'; save(); invalidateGeo(); renderInputs(); renderMeshPts(); geoPreview();
  toast(`✓ Đã nạp "${file.name}": ${r.tri.length / 9} mặt tam giác${MESH.pts.length ? `, ${MESH.pts.length} điểm` : ''}.`, 6000);
}
function renderMeshPts() {
  const el = $('#mesh-pts'); if (!MESH?.pts?.length) { el.innerHTML = ''; return; }
  const groups = {}; MESH.pts.forEach(p => (groups[p.layer] = groups[p.layer] || []).push(p));
  el.innerHTML = `<h4>Điểm có trong bản vẽ (${MESH.pts.length})</h4><p class="muted small">Gán nhanh các điểm (theo lớp/layer) làm nguồn, điểm khảo sát hoặc điểm kiểm chứng. Tọa độ được biến đổi theo tỉ lệ / trục / dịch gốc ở trên.</p>
    <table><tr><th class="l">Lớp (layer)</th><th>Số điểm</th><th></th></tr>${Object.entries(groups).map(([l, ps]) => `<tr><td class="l">${esc(l)}</td><td>${ps.length}</td><td class="l"><button class="sm" data-assign="src" data-layer="${esc(l)}">→ Nguồn</button> <button class="sm" data-assign="pts" data-layer="${esc(l)}">→ Điểm khảo sát</button> <button class="sm" data-assign="val" data-layer="${esc(l)}">→ Điểm kiểm chứng</button></td></tr>`).join('')}</table>`;
}
function assignPts(kind, layer) {
  const f = meshXf(), ps = MESH.pts.filter(p => p.layer === layer).map(p => f(p.x, p.y, p.z).map(v => String(+v.toPrecision(8))));
  if (kind === 'src') { if (!confirm(`Thay toàn bộ ${S.n} nguồn hiện tại bằng ${ps.length} điểm của lớp "${layer}"?`)) return; S.n = ps.length; S.sources = ps; setupGrids(); renderInputs(); }
  else if (kind === 'pts') { if (S.mode === 'raw') ps.forEach((p, k) => { for (let i = 0; i < S.n; i++) S.raw.push([`${layer}-${k + 1}`, ...p, ...Array(1 + S.n).fill('')]); }); else ps.forEach(p => S.direct.push([...p, ...Array(S.n).fill('')])); setupGrids(); toast(`✓ Đã thêm ${ps.length} điểm khảo sát vào tab 2 — hãy nhập số liệu đo cho các điểm này.`, 6000); }
  else { ps.forEach(p => S.val.push([...p, ...Array(valCols().length - 3).fill('')])); setupGrids(); toast(`✓ Đã thêm ${ps.length} điểm kiểm chứng vào tab 6.`); }
  save(); R = {}; geoPreview();
}
function exportSTL() { const G = getGeo(), T = G.tri, L = ['solid shapefield'];
  for (let t = 0; t < G.nT; t++) { const o = t * 9; L.push(` facet normal ${G.Nn[t * 3]} ${G.Nn[t * 3 + 1]} ${G.Nn[t * 3 + 2]}`, '  outer loop', ...[0, 3, 6].map(k => `   vertex ${T[o + k]} ${T[o + k + 1]} ${T[o + k + 2]}`), '  endloop', ' endfacet'); }
  L.push('endsolid shapefield'); download(L.join('\n'), fname('_hinhhoc.stl'), 'model/stl'); }

/* ================= STEP 2: HỆ SỐ ẢNH HƯỞNG ================= */
function sourcesXYZ() { return S.sources.map(r => r.map(parseNum)); }
function surveyXYZ() { // tọa độ các điểm khảo sát (để xem trước)
  if (S.mode === 'raw') { const seen = new Map(); S.raw.forEach(r => { const id = String(r[0] ?? '').trim(), c = r.slice(1, 4).map(parseNum); if (id && !seen.has(id) && c.every(Number.isFinite)) seen.set(id, c); }); return [...seen].map(([id, c]) => ({ id, c })); }
  return S.direct.map((r, i) => ({ id: 'P' + (i + 1), c: r.slice(0, 3).map(parseNum) })).filter(p => p.c.every(Number.isFinite));
}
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
  } else S.direct.forEach((r, i) => { const v = r.map(parseNum); if (v.slice(0, 3 + n).some(q => !Number.isFinite(q))) return; pts.push({ id: 'P' + (i + 1), x: v[0], y: v[1], z: v[2], N: v.slice(3, 3 + n), src: false }); });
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
function fitModels(pts, terms) {
  const m = pts.length, p = terms.length, A = pts.map(q => terms.map(t => termVal(t, q.x, q.y, q.z))), hasInt = terms.includes('1');
  return Array.from({ length: S.n }, (_, i) => {
    const y = pts.map(q => q.N[i]), f = lstsq(A, y);
    const pred = A.map(r => r.reduce((s, a, j) => s + a * f.beta[j], 0)), res = y.map((v, k) => v - pred[k]);
    const SSE = res.reduce((s, e) => s + e * e, 0), ym = y.reduce((a, b) => a + b, 0) / m;
    const SST = hasInt ? y.reduce((s, v) => s + (v - ym) ** 2, 0) : y.reduce((s, v) => s + v * v, 0);
    const k = f.rank, dfE = m - k, dfR = hasInt ? k - 1 : k, MSE = dfE > 0 ? SSE / dfE : NaN, SSR = SST - SSE;
    const R2 = SST > 0 ? 1 - SSE / SST : NaN, adj = dfE > 0 ? 1 - (1 - R2) * (m - (hasInt ? 1 : 0)) / dfE : NaN;
    const F = dfE > 0 && dfR > 0 ? (SSR / dfR) / MSE : NaN;
    const coefs = terms.map((t, j) => { const se = dfE > 0 && !f.aliased[j] ? Math.sqrt(MSE * f.covDiag[j]) : NaN, tv = f.beta[j] / se; return { term: t, b: f.beta[j], se, t: tv, p: pT(tv, dfE), aliased: f.aliased[j] }; });
    return { i, coefs, pred, y, SSE, SST, SSR, dfE, dfR, MSE, R2, adj, F, p: pF(F, dfR, dfE), S: Math.sqrt(MSE), rank: k };
  });
}
function regress() {
  const pts = R.points || computeN(), terms = S.terms;
  if (!terms.length) throw new Error('Chọn ít nhất một số hạng.');
  if (pts.length < 2) throw new Error('Chưa có điểm khảo sát.');
  R.models = fitModels(pts, terms); R.m = pts.length; R.p = terms.length; R.regTerms = [...terms]; compileN();
  return R.models;
}
// biên dịch các hàm Nᵢ để tính nhanh: trả về mảng N tại (x, y, z)
function compileN() {
  const md = R.models, n = md.length, terms = R.regTerms.map(termExp), C = md.map(q => q.coefs.map(c => c.aliased ? 0 : c.b));
  const px = [1, 0, 0, 0], py = [1, 0, 0, 0], pz = [1, 0, 0, 0], tv = new Float64Array(terms.length), out = new Float64Array(n);
  R.evalN = (x, y, z) => { px[1] = x; px[2] = x * x; px[3] = x * x * x; py[1] = y; py[2] = y * y; py[3] = y * y * y; pz[1] = z; pz[2] = z * z; pz[3] = z * z * z;
    for (let j = 0; j < terms.length; j++) { const e = terms[j]; tv[j] = px[e[0]] * py[e[1]] * pz[e[2]]; }
    for (let i = 0; i < n; i++) { let s = 0; const c = C[i]; for (let j = 0; j < tv.length; j++) s += c[j] * tv[j]; out[i] = s; } return out; };
}
const Nexp = (i, x, y, z) => R.evalN(x, y, z)[i];
function eqHTML(md, i) {
  let s = `N<sub>${i + 1}</sub> = `, first = true;
  for (const c of md.coefs) { if (c.aliased) continue; const v = c.b, a = Math.abs(v); if (v === 0) continue;
    const num = a >= 1e4 || a < 1e-3 ? (() => { const e = Math.floor(Math.log10(a)); return `${+(a / 10 ** e).toPrecision(5)}·10<sup>${e}</sup>`; })() : String(+a.toPrecision(6));
    s += `${first ? (v < 0 ? '−' : '') : (v < 0 ? ' − ' : ' + ')}${num}${c.term === '1' ? '' : '·' + termLabel(c.term).replace(/²/g, '<sup>2</sup>').replace(/³/g, '<sup>3</sup>').replace(/·/g, '')}`; first = false; }
  return first ? s + '0' : s;
}
function eqText(md, i, matlab = false) {
  const parts = md.coefs.filter(c => !c.aliased && c.b !== 0).map(c => { const v = c.b.toPrecision(12).replace(/\.?0+(e|$)/, '$1'); const t = matlab ? termMat(c.term) : termPlain(c.term); return (c.b < 0 ? ' - ' : ' + ') + v.replace('-', '') + (t ? (matlab ? '.*' : '*') + t : ''); });
  const s = parts.join('').replace(/^ \+ /, '').replace(/^ - /, '-'); return `N${i + 1} = ${s || '0'}`;
}
function renderReg() {
  const md = R.models; if (!md) return;
  const R2s = md.map(q => q.R2), dfE = md[0].dfE, alias = R.regTerms.filter((t, j) => md.some(q => q.coefs[j].aliased));
  let h = `<div class="kpis"><div class="kpi"><b>${R.m}</b><span>điểm hồi quy</span></div><div class="kpi"><b>${R.p}</b><span>số hạng / hàm</span></div><div class="kpi"><b>${dfE}</b><span>bậc tự do sai số</span></div>
    <div class="kpi"><b>${fx(Math.min(...R2s), 3)} – ${fx(Math.max(...R2s), 3)}</b><span>R² các hàm Nᵢ</span></div><div class="kpi"><b>${md.filter(q => q.p < 0.05).length}/${md.length}</b><span>hàm có ý nghĩa (ANOVA, p &lt; 0,05)</span></div></div>`;
  if (dfE <= 0) h += `<div class="warnbox">Số điểm (${R.m}) ≤ số hệ số hữu hiệu — hồi quy trở thành nội suy chính xác (đi qua mọi điểm), không còn bậc tự do để kiểm định thống kê. Nên thêm điểm khảo sát, bật "Đưa chính các nguồn vào hồi quy", hoặc chọn dạng hàm ít số hạng hơn.</div>`;
  else if (dfE <= 2) h += `<div class="warnbox">Chỉ còn ${dfE} bậc tự do sai số — các p-value và R² rất kém tin cậy. Nên có ít nhất 3–5 điểm khảo sát nhiều hơn số hệ số.</div>`;
  if (alias.length) h += `<div class="warnbox">Số hạng bị loại do đa cộng tuyến (dữ liệu không đủ phân biệt): <b>${alias.map(termLabel).join(', ')}</b>. Nguyên nhân thường gặp: các điểm khảo sát nằm gần trên một đường/mặt (vd. y tỉ lệ với x).</div>`;
  $('#reg-summary').innerHTML = h;
  $('#reg-out').innerHTML = md.map((q, i) => `<details ${i === 0 ? 'open' : ''}><summary><b>N${i + 1}</b> — R² = ${fx(q.R2, 4)}, R² hiệu chỉnh = ${fx(q.adj, 4)}, S = ${sig(q.S, 3)}, F = ${sig(q.F, 4)}, p = <span class="${q.p < 0.05 ? 'sig' : 'nsig'}">${fmtP(q.p)}</span></summary>
    <div class="eq">${eqHTML(q, i)}</div>
    <div class="two"><div><table><tr><th class="l">Số hạng</th><th>Hệ số</th><th>SE</th><th>t</th><th>p</th></tr>${q.coefs.map(c => `<tr><td class="l">${termLabel(c.term)}</td>${c.aliased ? '<td colspan="4" class="muted">bị loại (đa cộng tuyến)</td>' : `<td>${sig(c.b, 6)}</td><td>${sig(c.se, 3)}</td><td>${sig(c.t, 3)}</td><td class="${c.p < 0.05 ? 'sig' : ''}">${fmtP(c.p)}</td>`}</tr>`).join('')}</table></div>
    <div><table><tr><th class="l">Nguồn biến thiên</th><th>DF</th><th>SS</th><th>MS</th><th>F</th><th>p</th></tr>
      <tr><td class="l">Hồi quy</td><td>${q.dfR}</td><td>${sig(q.SSR, 4)}</td><td>${sig(q.SSR / q.dfR, 4)}</td><td>${sig(q.F, 4)}</td><td>${fmtP(q.p)}</td></tr>
      <tr><td class="l">Sai số</td><td>${q.dfE}</td><td>${sig(q.SSE, 4)}</td><td>${sig(q.MSE, 4)}</td><td></td><td></td></tr>
      <tr><td class="l">Tổng</td><td>${q.dfR + q.dfE}</td><td>${sig(q.SST, 4)}</td><td></td><td></td><td></td></tr></table></div></div></details>`).join('');
  const pal = palette(S.n);
  $('#ch-parity').innerHTML = svgChart({ xLabel: 'Nᵢ thực nghiệm', yLabel: 'Nᵢ hồi quy', diag: true, legendCols: Math.min(4, Math.ceil(S.n / 4)),
    series: md.map((q, i) => ({ name: 'N' + (i + 1), color: pal[i], marker: true, line: false, pts: q.y.map((v, k) => [v, q.pred[k]]) })) });
  const pts = R.points, sums = pts.map((p, k) => [p.N.reduce((a, b) => a + b, 0), md.reduce((s, q) => s + q.pred[k], 0)]);
  $('#ch-sum').innerHTML = svgChart({ xLabel: 'Điểm khảo sát', yLabel: 'ΣNᵢ', cats: pts.map(p => p.id), refY: 1,
    series: [{ name: 'Từ số liệu', color: '#0072B2', marker: true, line: true, pts: sums.map((s, k) => [k, s[0]]) }, { name: 'Từ hàm hồi quy', color: '#D55E00', marker: true, line: true, dash: true, pts: sums.map((s, k) => [k, s[1]]) }] });
}
// Tự chọn dạng hàm: kiểm tra chéo bỏ-một-điểm (LOOCV) + kiểm tra ổn định khi ngoại suy trong hình học
function autoForm() {
  const pts = R.points || computeN(), surv = pts.filter(p => !p.src), srcs = pts.filter(p => p.src), m = pts.length;
  if (surv.length < 4) throw new Error('Cần ít nhất 4 điểm khảo sát để tự chọn dạng hàm.');
  let D = null; try { D = domain(10); } catch {}
  const dataMax = Math.max(...pts.flatMap(p => p.N.map(Math.abs)), 1), rows = [];
  for (const [key, terms] of Object.entries(PRESETS)) {
    if (terms.length > m - 2) { rows.push({ key, terms, skip: `cần > ${terms.length + 1} điểm` }); continue; }
    let se = 0, cnt = 0;
    for (let k = 0; k < surv.length; k++) { const train = surv.filter((_, j) => j !== k).concat(srcs), A = train.map(q => terms.map(t => termVal(t, q.x, q.y, q.z))), a = terms.map(t => termVal(t, surv[k].x, surv[k].y, surv[k].z));
      for (let i = 0; i < S.n; i++) { const f = lstsq(A, train.map(q => q.N[i])); const pr = a.reduce((s, v, j) => s + v * f.beta[j], 0); se += (pr - surv[k].N[i]) ** 2; cnt++; } }
    const full = fitModels(pts, terms), C = full.map(q => q.coefs.map(c => c.aliased ? 0 : c.b)); let gmax = NaN;
    if (D) { gmax = 0; for (const p of D.pts) { const tv = terms.map(t => termVal(t, ...p)); for (const c of C) gmax = Math.max(gmax, Math.abs(c.reduce((s, b, j) => s + b * tv[j], 0))); } }
    rows.push({ key, terms, loo: Math.sqrt(se / cnt), r2: full.reduce((s, q) => s + (q.R2 || 0), 0) / full.length, gmax, stable: !D || gmax <= 3 * dataMax });
  }
  const ok = rows.filter(r => !r.skip && r.stable).sort((a, b) => a.loo - b.loo), best = ok[0] || rows.filter(r => !r.skip).sort((a, b) => a.loo - b.loo)[0];
  if (!best) throw new Error('Không đủ điểm cho dạng hàm nào.');
  S.terms = [...best.terms]; save(); renderTerms();
  $('#auto-out').innerHTML = `<table><tr><th class="l">Dạng hàm</th><th>Số hệ số</th><th>RMSE kiểm tra chéo (LOOCV)</th><th>R² trung bình</th><th>max |Nᵢ| trong buồng</th><th class="l">Đánh giá</th></tr>${rows.map(r => `<tr${r === best ? ' style="background:#ecfdf3;font-weight:600"' : ''}><td class="l">${PRESET_NAME[r.key]}</td><td>${r.terms.length}</td>${r.skip ? `<td colspan="3" class="muted">${r.skip}</td><td></td>` : `<td>${sig(r.loo, 4)}</td><td>${fx(r.r2, 3)}</td><td>${sig(r.gmax, 3)}</td><td class="l">${r.stable ? (r === best ? '✓ được chọn' : 'ổn định') : '<span class="nsig">dao động mạnh khi ngoại suy</span>'}</td>`}</tr>`).join('')}</table>
    <p class="muted small">Chọn dạng có sai số dự báo bỏ-một-điểm nhỏ nhất trong số các dạng ổn định (|Nᵢ| trong buồng không vượt quá 3 lần giá trị lớn nhất của số liệu, max = ${sig(dataMax, 3)}).</p>`;
  return best;
}

/* ================= HÀM DẠNG LÝ THUYẾT ================= */
// (a) phần tử 8 nút — chỉ khi buồng là hình hộp và 8 nguồn ở 8 đỉnh
function theoInfo() {
  if (S.n !== 8 || S.geo.type !== 'box') return null; const B = bounds(); if (Object.values(B).some(v => !Number.isFinite(v))) return null;
  const xc = (B.x0 + B.x1) / 2, yc = (B.y0 + B.y1) / 2, zc = (B.z0 + B.z1) / 2, a = (B.x1 - B.x0) / 2, b = (B.y1 - B.y0) / 2, c = (B.z1 - B.z0) / 2;
  const sg = sourcesXYZ().map(([x, y, z]) => [(x - xc) / a, (y - yc) / b, (z - zc) / c]);
  if (sg.some(v => v.some(q => !Number.isFinite(q) || Math.abs(Math.abs(q) - 1) > 0.03))) return null;
  const sgn = sg.map(v => v.map(Math.sign)); if (new Set(sgn.map(v => v.join())).size !== 8) return null;
  return { xc, yc, zc, a, b, c, sgn };
}
function Ntheo(i, x, y, z) { const T = R.theo; const r = (x - T.xc) / T.a, s = (y - T.yc) / T.b, t = (z - T.zc) / T.c, g = T.sgn[i]; return (1 + r * g[0]) * (1 + s * g[1]) * (1 + t * g[2]) / 8; }
function theoFormula(i) { const T = R.theo, g = T.sgn[i], f = (sgn, v, c, h) => `(1 ${sgn > 0 ? '+' : '−'} (${v} ${c >= 0 ? '−' : '+'} ${Math.abs(c)})/${h})`; return `N${i + 1} = ⅛·${f(g[0], 'x', T.xc, T.a)}·${f(g[1], 'y', T.yc, T.b)}·${f(g[2], 'z', T.zc, T.c)}`; }
// (b) tổng quát cho hình bất kỳ và n nguồn bất kỳ: nội suy Shepard Nᵢ = dᵢ⁻² / Σ dⱼ⁻² (thỏa Nᵢ(nguồn j) = δᵢⱼ, ΣNᵢ = 1)
function Nidw(x, y, z) { const s = sourcesXYZ(), n = s.length, w = new Array(n); let sum = 0;
  for (let i = 0; i < n; i++) { const d2 = (x - s[i][0]) ** 2 + (y - s[i][1]) ** 2 + (z - s[i][2]) ** 2; if (d2 < 1e-18) return s.map((_, j) => +(i === j)); w[i] = 1 / d2; sum += w[i]; }
  return w.map(v => v / sum); }
const refModel = () => R.theo ? 'theo' : 'idw';
const MODEL_NAME = { exp: 'hàm dạng thực nghiệm', theo: 'hàm dạng lý thuyết 8 nút', idw: 'hàm dạng lý thuyết tổng quát (Shepard)' };
const MODEL_EN = { exp: 'experimental shape functions', theo: 'theoretical 8-node shape functions', idw: 'general theoretical (Shepard) shape functions' };

/* ================= STEP 4: TRƯỜNG ================= */
const intens = () => S.intens.map(parseNum);
function fieldFn(model = S.fModel, th = intens()) {
  const n = S.n;
  if (model === 'theo') { if (!R.theo) throw new Error('Hàm dạng 8 nút chỉ dùng được khi buồng là hình hộp và đúng 8 nguồn ở 8 đỉnh — hãy chọn hàm dạng tổng quát (Shepard).'); return (x, y, z) => { let s = 0; for (let i = 0; i < n; i++) s += th[i] * Ntheo(i, x, y, z); return s; }; }
  if (model === 'idw') { if (sourcesXYZ().some(c => !c.every(Number.isFinite))) throw new Error('Chưa nhập đủ tọa độ nguồn.'); return (x, y, z) => { const N = Nidw(x, y, z); let s = 0; for (let i = 0; i < n; i++) s += th[i] * N[i]; return s; }; }
  if (!R.models) throw new Error('Chưa hồi quy hàm dạng (tab 3).');
  return (x, y, z) => { const N = R.evalN(x, y, z); let s = 0; for (let i = 0; i < n; i++) s += th[i] * N[i]; return s; };
}
function checkReady() {
  const G = getGeo();
  if (intens().some(v => !Number.isFinite(v))) throw new Error('Chưa nhập đủ cường độ tại các nguồn (tab 4).');
  return G;
}
function fieldStats(model = S.fModel) {
  checkReady(); const f = fieldFn(model), D = domain(30), vals = D.pts.map(p => f(...p));
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length, sd = Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / vals.length);
  const th = intens(), tmin = Math.min(...th), tmax = Math.max(...th), out = vals.filter(v => v < tmin - 1e-9 || v > tmax + 1e-9).length / vals.length;
  const lo = parseNum(S.lo), hi = parseNum(S.hi), inT = Number.isFinite(lo) && Number.isFinite(hi) ? vals.filter(v => v >= lo && v <= hi).length / vals.length : NaN;
  const ex = extremes(f);
  return { mean, sd, cv: sd / Math.abs(mean) * 100, min: ex.min, max: ex.max, outFrac: out, tmin, tmax, inT, lo, hi, model, vals, nPts: D.pts.length, volGrid: D.pts.length * D.cellVol };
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
// phạt khi điểm ra ngoài hình học: 0 nếu bên trong, ngược lại 1 + khoảng cách tương đối tới điểm lưới bên trong gần nhất
function outPen(x, y, z) { if (inside(x, y, z)) return 0; const G = getGeo(), D = domain(12); let best = Infinity; for (const p of D.pts) { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2; if (d < best) best = d; } return 1 + Math.sqrt(best) / G.E; }
function unitMap() { const B = getGeo().B, e = [B.x1 - B.x0 || 1, B.y1 - B.y0 || 1, B.z1 - B.z0 || 1]; return { toX: u => [B.x0 + u[0] * e[0], B.y0 + u[1] * e[1], B.z0 + u[2] * e[2]], toU: p => [(p[0] - B.x0) / e[0], (p[1] - B.y0) / e[1], (p[2] - B.z0) / e[2]] }; }
function extremes(f) {
  const D = domain(10), { toX, toU } = unitMap(), vals = D.pts.map(p => ({ p, v: f(...p) }));
  const range = (Math.max(...vals.map(q => q.v)) - Math.min(...vals.map(q => q.v))) || 1;
  const opt = sgn => { const starts = vals.slice().sort((a, b) => sgn * (b.v - a.v)).slice(0, 6); let best = null;
    for (const s of starts) { const r = nelderMead(u => { const x = toX(u); return -sgn * f(...x) / range + 1e3 * outPen(...x); }, toU(s.p)); let x = toX(r.x); if (outPen(...x) > 0) x = s.p; const E = getGeo().E; x = x.map(q => Math.abs(q) < E * 1e-6 ? 0 : +q.toPrecision(7)); if (outPen(...x) > 0) x = s.p; const v = f(...x); if (!best || sgn * (v - best.v) > 0) best = { v, x: x[0], y: x[1], z: x[2] }; }
    return best; };
  return { max: opt(1), min: opt(-1) };
}
function inverse(k, nWant) {
  checkReady(); const f = fieldFn(), st = R.stats || fieldStats();
  if (k < st.min.v || k > st.max.v) return { none: true, min: st.min.v, max: st.max.v };
  const D = domain(14), { toX, toU } = unitMap(), grid = D.pts.map(p => ({ p, u: toU(p), d: Math.abs(f(...p) - k) })).sort((a, b) => a.d - b.d);
  const starts = []; for (const g of grid) { if (starts.every(s => Math.hypot(...s.u.map((v, i) => v - g.u[i])) > 0.22)) starts.push(g); if (starts.length >= nWant * 3) break; }
  const scale = Math.max(1e-9, st.max.v - st.min.v), sols = [];
  for (const s of starts) {
    const r = nelderMead(u => ((f(...toX(u)) - k) / scale) ** 2 + 1e3 * outPen(...toX(u)), s.u, 0.05, 400);
    const xyz = toX(r.x), v = f(...xyz), u = r.x;
    if (outPen(...xyz) === 0 && Math.abs(v - k) / scale < 1e-5 && sols.every(q => Math.hypot(...q.u.map((a, i) => a - u[i])) > 0.06)) sols.push({ u, x: xyz[0], y: xyz[1], z: xyz[2], v, obj: (v - k) ** 2 });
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

/* ================= 3D VIEW (canvas) ================= */
// mode 'field': trường màu bên trong hình học; mode 'geo': xem trước hình học + nguồn + điểm khảo sát
function draw3D(cv, scale = 1, mode = 'field') {
  const G = getGeo(), B = G.B, st = R.stats;
  if (mode === 'field' && !st) return;
  const W = cv.width = (cv.clientWidth || 700) * scale * (scale === 1 ? (window.devicePixelRatio || 1) : 1), H = cv.height = W * 0.78, ctx = cv.getContext('2d'), k0 = W / 700;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  const E = G.E, c = [(B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2, (B.z0 + B.z1) / 2];
  const az = S.view.az * Math.PI / 180, el = S.view.el * Math.PI / 180, ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
  const plotW = mode === 'field' ? W * 0.78 : W, cx = plotW * 0.52, cy = H * 0.5, sc = plotW * 0.62;
  const P = (x, y, z) => { const ux = (x - c[0]) / E, uy = (y - c[1]) / E, uz = (z - c[2]) / E; const X1 = ca * ux + sa * uy, Y1 = -sa * ux + ca * uy; return { sx: cx + sc * X1, sy: cy - sc * (uz * ce + Y1 * se), d: Y1 * ce - uz * se }; };
  const vw = [-sa * ce, ca * ce, -se]; // hướng nhìn (vào trong màn hình)
  const VP = G.V.map(v => P(...v)), front = t => (G.Nn[t * 3] * vw[0] + G.Nn[t * 3 + 1] * vw[1] + G.Nn[t * 3 + 2] * vw[2]) < 0;
  // mặt (chế độ xem hình học)
  if (mode === 'geo' && G.nT <= 40000) {
    const order = Array.from({ length: G.nT }, (_, t) => t).sort((a, b) => (VP[G.F[b * 3]].d + VP[G.F[b * 3 + 1]].d + VP[G.F[b * 3 + 2]].d) - (VP[G.F[a * 3]].d + VP[G.F[a * 3 + 1]].d + VP[G.F[a * 3 + 2]].d));
    for (const t of order) { const a = VP[G.F[t * 3]], b = VP[G.F[t * 3 + 1]], d = VP[G.F[t * 3 + 2]], sh = Math.abs(G.Nn[t * 3] * 0.3 + G.Nn[t * 3 + 1] * -0.5 + G.Nn[t * 3 + 2] * 0.8);
      ctx.fillStyle = `rgba(${Math.round(150 + 80 * sh)},${Math.round(175 + 65 * sh)},${Math.round(205 + 45 * sh)},0.35)`; ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.lineTo(d.sx, d.sy); ctx.closePath(); ctx.fill(); } }
  const drawEdges = (style, lw) => { ctx.strokeStyle = style; ctx.lineWidth = lw; ctx.beginPath();
    for (const e of G.edges) { const sil = e[3] >= 0 && front(e[2]) !== front(e[3]); if (!e[4] && !sil) continue; const a = VP[e[0]], b = VP[e[1]]; ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); } ctx.stroke(); };
  drawEdges(mode === 'geo' ? '#475467' : '#98a2b3', (mode === 'geo' ? 1.1 : 1) * k0);
  ctx.font = `${11 * k0}px Arial`;
  if (mode === 'field') {
    const f = fieldFn(), D = domain(Math.max(6, S.grid)), h = Math.max(D.hx, D.hy, D.hz), vmin = st.min.v, vmax = st.max.v, r = Math.max(1.6 * k0, 0.3 * sc * h / E);
    const pts = D.pts.map(p => { const q = P(...p); q.v = f(...p); return q; }).sort((a, b) => b.d - a.d);
    for (const p of pts) { ctx.fillStyle = rgb(cmap((p.v - vmin) / (vmax - vmin || 1))); ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, 7); ctx.fill(); }
    drawEdges('rgba(52,64,84,.35)', 1 * k0);
  }
  // nguồn
  ctx.fillStyle = '#000';
  sourcesXYZ().forEach((s, i) => { if (!s.every(Number.isFinite)) return; const p = P(...s); ctx.beginPath(); ctx.moveTo(p.sx, p.sy - 5 * k0); ctx.lineTo(p.sx + 5 * k0, p.sy); ctx.lineTo(p.sx, p.sy + 5 * k0); ctx.lineTo(p.sx - 5 * k0, p.sy); ctx.closePath(); ctx.fill(); ctx.fillText('P' + (i + 1), p.sx + 6 * k0, p.sy - 4 * k0); });
  if (mode === 'geo') {
    const sv = surveyXYZ(), stt = R.ptStat || {};
    for (const q of sv) { const p = P(...q.c), out = stt[q.id] === 'out'; ctx.fillStyle = out ? '#c62828' : '#1f5eff'; ctx.beginPath(); ctx.arc(p.sx, p.sy, 3.2 * k0, 0, 7); ctx.fill(); if (sv.length <= 60) ctx.fillText(q.id, p.sx + 5 * k0, p.sy + 10 * k0); }
    S.val.forEach(r => { const c3 = r.slice(0, 3).map(parseNum); if (!c3.every(Number.isFinite)) return; const p = P(...c3); ctx.fillStyle = '#0a8f4d'; ctx.beginPath(); ctx.moveTo(p.sx, p.sy - 5 * k0); ctx.lineTo(p.sx + 4.5 * k0, p.sy + 3.5 * k0); ctx.lineTo(p.sx - 4.5 * k0, p.sy + 3.5 * k0); ctx.closePath(); ctx.fill(); });
    ctx.font = `${11 * k0}px Arial`; const lg = [['#000', '◆ nguồn'], ['#1f5eff', '● điểm khảo sát'], ['#c62828', '● điểm ngoài hình học'], ['#0a8f4d', '▲ điểm kiểm chứng']];
    lg.forEach(([col, t], i) => { ctx.fillStyle = col; ctx.fillText(t, 12 * k0 + i * 150 * k0, 40 * k0); });
  } else {
    for (const [m, lab, col] of [[st.max, 'max', '#c62828'], [st.min, 'min', '#1f5eff']]) { const p = P(m.x, m.y, m.z); ctx.strokeStyle = col; ctx.lineWidth = 2 * k0; ctx.beginPath(); ctx.arc(p.sx, p.sy, 7 * k0, 0, 7); ctx.stroke(); ctx.fillStyle = col; ctx.fillText(`${lab} ${fx(m.v, 2)}`, p.sx + 9 * k0, p.sy + 4 * k0); }
  }
  // trục theo hộp bao
  ctx.fillStyle = '#344054'; ctx.font = `${10.5 * k0}px Arial`;
  const axis = (from, to, name, vals) => { const a = P(...from), b = P(...to); ctx.strokeStyle = '#344054'; ctx.lineWidth = 1.2 * k0; ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
    const mid = P(...from.map((v, i) => (v + to[i]) / 2)); const nx = mid.sx - cx, ny = mid.sy - cy, nl = Math.hypot(nx, ny) || 1;
    for (const t of vals) { const q = P(...from.map((v, i) => from[i] === to[i] ? v : t)); ctx.fillText(tl(t), q.sx + nx / nl * 14 * k0 - 10 * k0, q.sy + ny / nl * 14 * k0 + 4 * k0); }
    ctx.font = `bold ${12 * k0}px Arial`; ctx.fillText(name, mid.sx + nx / nl * 34 * k0 - 4 * k0, mid.sy + ny / nl * 34 * k0 + 4 * k0); ctx.font = `${10.5 * k0}px Arial`; };
  const pickEdge = cands => cands.map(e => ({ e, d: P(...e[0]).d + P(...e[1]).d, y: P(...e[0]).sy + P(...e[1]).sy })).sort((a, b) => a.d - b.d || b.y - a.y)[0].e;
  const ex = pickEdge([[[B.x0, B.y0, B.z0], [B.x1, B.y0, B.z0]], [[B.x0, B.y1, B.z0], [B.x1, B.y1, B.z0]]]);
  const ey = pickEdge([[[B.x0, B.y0, B.z0], [B.x0, B.y1, B.z0]], [[B.x1, B.y0, B.z0], [B.x1, B.y1, B.z0]]]);
  const ez = [[B.x0, B.y0], [B.x1, B.y0], [B.x0, B.y1], [B.x1, B.y1]].map(([x, y]) => [[x, y, B.z0], [x, y, B.z1]]).sort((a, b) => P(...a[0]).sx - P(...b[0]).sx)[0];
  const lu = S.lunit ? ` (${S.lunit})` : '';
  ctx.setLineDash([3 * k0, 3 * k0]); axis(ex[0], ex[1], 'x' + lu, ticks(B.x0, B.x1, 4)); axis(ey[0], ey[1], 'y' + lu, ticks(B.y0, B.y1, 3)); axis(ez[0], ez[1], 'z' + lu, ticks(B.z0, B.z1, 3)); ctx.setLineDash([]);
  ctx.fillStyle = '#101828'; ctx.font = `bold ${13 * k0}px Arial`;
  if (mode === 'field') { colorbar(ctx, W * 0.86, H * 0.1, W * 0.035, H * 0.78, st.min.v, st.max.v, k0); ctx.fillText(`${S.param} — ${MODEL_NAME[st.model]}`, 12 * k0, 20 * k0); }
  else ctx.fillText('Hình học buồng & vị trí điểm', 12 * k0, 20 * k0);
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
  const st = R.stats; if (!st) return; const G = checkReady(), B = G.B, f = fieldFn();
  const W = cv.width = (cv.clientWidth || 700) * scale * (scale === 1 ? (window.devicePixelRatio || 1) : 1), k0 = W / 700;
  const pl = S.plane, ax = pl === 'xy' ? ['x', 'y', 'z'] : pl === 'xz' ? ['x', 'z', 'y'] : ['y', 'z', 'x'];
  const rng = { x: [B.x0, B.x1], y: [B.y0, B.y1], z: [B.z0, B.z1] }, [u0, u1] = rng[ax[0]], [v0, v1] = rng[ax[1]], [w0, w1] = rng[ax[2]];
  const wv = w0 + (w1 - w0) * Math.min(99.5, Math.max(0.5, S.pos)) / 100;
  const ml = 62 * k0, mr = 110 * k0, mt = 34 * k0, mb = 50 * k0, pw = W - ml - mr, ph = Math.max(120 * k0, Math.min(pw * (v1 - v0) / (u1 - u0), 520 * k0));
  const H = cv.height = ph + mt + mb, ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  const gw = 220, gh = Math.max(20, Math.round(gw * ph / pw)), vals = new Float64Array(gw * gh);
  const co = (u, v) => { const o = {}; o[ax[0]] = u; o[ax[1]] = v; o[ax[2]] = wv; return o; };
  for (let j = 0; j < gh; j++) { let cr = null;
    for (let i = 0; i < gw; i++) { const o = co(u0 + (u1 - u0) * (i + 0.5) / gw, v1 - (v1 - v0) * (j + 0.5) / gh); let ok = true;
      if (!G.box) { if (ax[0] !== 'x' || !cr) cr = crossings(G, o.y + G.jy, o.z + G.jz); let c = 0; for (const v of cr) if (v < o.x) c++; ok = (c & 1) === 1; }
      vals[j * gw + i] = ok ? f(o.x, o.y, o.z) : NaN; } }
  const vmin = st.min.v, vmax = st.max.v, off = document.createElement('canvas'); off.width = gw; off.height = gh; const oc = off.getContext('2d'), im = oc.createImageData(gw, gh);
  for (let q = 0; q < gw * gh; q++) { if (Number.isNaN(vals[q])) { im.data.set([238, 240, 243, 255], q * 4); continue; } const c = cmap((vals[q] - vmin) / (vmax - vmin || 1)); im.data.set([c[0], c[1], c[2], 255], q * 4); }
  oc.putImageData(im, 0, 0); ctx.imageSmoothingEnabled = !G.box ? false : true; ctx.drawImage(off, ml, mt, pw, ph);
  const X = i => ml + pw * (i + 0.5) / gw, Y = j => mt + ph * (j + 0.5) / gh;
  if (S.iso) {
    const fin = [...vals].filter(Number.isFinite), lv = fin.length ? ticks(Math.min(...fin), Math.max(...fin), 8) : []; ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 0.9 * k0; ctx.fillStyle = '#000'; ctx.font = `${9.5 * k0}px Arial`;
    for (const L of lv) { let labeled = false; ctx.beginPath();
      for (let j = 0; j < gh - 1; j += 2) for (let i = 0; i < gw - 1; i += 2) {
        const i2 = Math.min(i + 2, gw - 1), j2 = Math.min(j + 2, gh - 1), a = vals[j * gw + i], b = vals[j * gw + i2], c = vals[j2 * gw + i2], d = vals[j2 * gw + i], Pp = [];
        if ([a, b, c, d].some(Number.isNaN)) continue;
        const e = (p, q, xp, yp, xq, yq) => { if ((p - L) * (q - L) < 0) { const t = (L - p) / (q - p); Pp.push([xp + (xq - xp) * t, yp + (yq - yp) * t]); } };
        e(a, b, X(i), Y(j), X(i2), Y(j)); e(b, c, X(i2), Y(j), X(i2), Y(j2)); e(d, c, X(i), Y(j2), X(i2), Y(j2)); e(a, d, X(i), Y(j), X(i), Y(j2));
        if (Pp.length >= 2) { ctx.moveTo(...Pp[0]); ctx.lineTo(...Pp[1]); if (Pp.length === 4) { ctx.moveTo(...Pp[2]); ctx.lineTo(...Pp[3]); } if (!labeled && i > gw * 0.3 && i < gw * 0.7) { ctx.fillText(tl(L), Pp[0][0] + 2, Pp[0][1] - 2); labeled = true; } }
      } ctx.stroke(); }
  }
  // đường bao mặt cắt của hình học
  if (!G.box) { const T = G.tri, wi = 'xyz'.indexOf(ax[2]), ui = 'xyz'.indexOf(ax[0]), vi = 'xyz'.indexOf(ax[1]), SX = u => ml + (u - u0) / (u1 - u0) * pw, SY = v => mt + ph - (v - v0) / (v1 - v0) * ph;
    ctx.strokeStyle = '#101828'; ctx.lineWidth = 1.6 * k0; ctx.beginPath();
    for (let t = 0; t < G.nT; t++) { const o = t * 9, d = [0, 1, 2].map(k => T[o + k * 3 + wi] - wv), seg = [];
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) if ((d[a] < 0) !== (d[b] < 0)) { const s = d[a] / (d[a] - d[b]); seg.push([T[o + a * 3 + ui] + s * (T[o + b * 3 + ui] - T[o + a * 3 + ui]), T[o + a * 3 + vi] + s * (T[o + b * 3 + vi] - T[o + a * 3 + vi])]); }
      if (seg.length === 2) { ctx.moveTo(SX(seg[0][0]), SY(seg[0][1])); ctx.lineTo(SX(seg[1][0]), SY(seg[1][1])); } }
    ctx.stroke(); }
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
  if (cats) { const every = Math.ceil(cats.length / 24); cats.forEach((c, i) => { if (i % every === 0) g += `<text x="${F(X(i))}" y="${mt + ph + 14}" text-anchor="middle">${esc(c)}</text>`; }); }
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
  const rm = refModel();
  const out = rows.map((r, i) => { const th = S.vSame ? intens() : r.slice(6, 6 + S.n); if (th.some(v => !Number.isFinite(v))) throw new Error(`Điểm đối chứng ${i + 1}: thiếu cường độ nguồn.`);
    const meas = Number.isFinite(r[3]) ? r[3] : (r[4] + r[5]) / 2, e = fieldFn('exp', th)(r[0], r[1], r[2]), t = fieldFn(rm, th)(r[0], r[1], r[2]);
    return { i, x: r[0], y: r[1], z: r[2], meas, lo: r[4], hi: r[5], exp: e, theo: t, out: !inside(r[0], r[1], r[2]) }; });
  const met = key => { const e = out.map(o => o[key] - o.meas).filter(Number.isFinite); if (!e.length) return null; const wr = out.filter(o => Number.isFinite(o.lo) && Number.isFinite(o.hi)); return { mae: e.reduce((s, v) => s + Math.abs(v), 0) / e.length, rmse: Math.sqrt(e.reduce((s, v) => s + v * v, 0) / e.length), max: Math.max(...e.map(Math.abs)), mape: out.reduce((s, o) => s + Math.abs((o[key] - o.meas) / o.meas), 0) / out.length * 100, within: wr.length ? wr.filter(o => o[key] >= o.lo && o[key] <= o.hi).length / wr.length : NaN }; };
  R.val = { out, exp: met('exp'), theo: met('theo'), ref: rm };
  return R.val;
}
function renderVal() {
  const V = R.val; if (!V) return; const u = S.unit, rn = V.ref === 'theo' ? 'Lý thuyết 8 nút' : 'Lý thuyết tổng quát';
  $('#val-out').innerHTML = (V.out.some(o => o.out) ? `<div class="warnbox">Có điểm kiểm chứng nằm ngoài hình học buồng: ${V.out.filter(o => o.out).map(o => o.i + 1).join(', ')}.</div>` : '') + `<div class="gridwrap"><table><tr><th>#</th><th>x</th><th>y</th><th>z</th><th>Đo</th><th>Khoảng đo</th><th>Thực nghiệm</th><th>Sai số</th><th>${rn}</th><th>Sai số</th></tr>${V.out.map(o => `<tr><td>${o.i + 1}</td><td>${sig(o.x, 6)}</td><td>${sig(o.y, 6)}</td><td>${sig(o.z, 6)}</td><td>${sig(o.meas, 5)}</td><td>${Number.isFinite(o.lo) ? sig(o.lo, 4) + ' – ' + sig(o.hi, 4) : ''}</td><td>${sig(o.exp, 5)}</td><td>${sig(o.exp - o.meas, 3)}</td><td>${sig(o.theo, 5)}</td><td>${sig(o.theo - o.meas, 3)}</td></tr>`).join('')}</table></div>
  <div class="kpis">${[['Thực nghiệm', V.exp], [rn, V.theo]].filter(q => q[1]).map(([n, m]) => `<div class="kpi"><b>${fx(m.mae, 3)} ${esc(u)}</b><span>${n}: MAE · RMSE ${fx(m.rmse, 3)} · max ${fx(m.max, 3)} · MAPE ${fx(m.mape, 2)}%${Number.isFinite(m.within) ? ` · ${fx(m.within * 100, 0)}% nằm trong khoảng đo` : ''}</span></div>`).join('')}</div>`;
  $('#ch-val').innerHTML = svgChart({ W: 760, H: 380, xLabel: 'Điểm đối chứng', yLabel: `${S.param} (${u})`, cats: V.out.map(o => 'p' + (o.i + 1)),
    series: [{ name: 'Đo thực tế', color: '#000', marker: true, square: true, line: false, pts: V.out.map((o, k) => [k, o.meas]), errs: V.out.map(o => Number.isFinite(o.lo) ? [o.lo, o.hi] : null) },
      { name: 'Hàm dạng thực nghiệm', color: '#D55E00', marker: true, line: true, pts: V.out.map((o, k) => [k, o.exp]) },
      { name: 'Hàm dạng ' + rn.toLowerCase(), color: '#0072B2', marker: true, line: true, dash: true, pts: V.out.map((o, k) => [k, o.theo]) }] });
}

/* ================= KẾT LUẬN ================= */
function isUnstable(st) { const span = Math.max(1e-9, st.tmax - st.tmin, Math.abs(st.tmax) * 0.05); return st.model === 'exp' && (st.max.v > st.tmax + 5 * span || st.min.v < st.tmin - 5 * span || st.outFrac > 0.5); }
function conclusions(lang = S.clang) {
  const vi = lang === 'vi', P = []; const u = S.unit, pn = S.param, lu = S.lunit;
  const L = (a, b) => vi ? a : b;
  let G = null; try { G = getGeo(); } catch {}
  if (G) { let s = L(`Miền khảo sát là ${geoDesc(true)}, thể tích ${fmtVol(G.volume)}.`, `The domain is ${geoDesc(false)} with a volume of ${fmtVol(G.volume)}.`);
    if (!G.box && !G.closed) s += L(' Lưu ý: bản vẽ chưa kín hoàn toàn nên việc xác định điểm trong/ngoài có thể sai ở một số vùng.', ' Note: the drawing is not fully watertight, so inside/outside classification may be wrong in places.');
    P.push(s); }
  if (R.points) { const m = R.points.filter(p => !p.src).length;
    P.push(L(`Bộ dữ liệu gồm ${m} điểm khảo sát trong trường ${S.n} nguồn${S.incSrc ? ` (bổ sung ${S.n} điểm tại chính các nguồn với Nᵢ = δᵢⱼ)` : ''}.`, `The data set comprises ${m} survey points in a field of ${S.n} sources${S.incSrc ? ` (plus the ${S.n} source locations with Nᵢ = δᵢⱼ)` : ''}.`) + ' ' +
      (S.mode === 'raw' ? L(`Hệ số ảnh hưởng tại mỗi điểm được xác định bằng cách giải hệ Θ·N = τ từ các lần thay đổi cường độ nguồn.`, `At each point the influence coefficients were obtained by solving Θ·N = τ from repeated changes of the source intensities.`) : '')); }
  if (R.models) { const md = R.models, r2 = md.map(q => q.R2), dfE = md[0].dfE, sigN = md.filter(q => q.p < 0.05).length, form = R.regTerms.map(termLabel).join(', ');
    let s = L(`Mỗi hàm dạng Nᵢ(x, y, z) được hồi quy theo dạng {${form}} (${R.p} hệ số, ${dfE} bậc tự do sai số). R² nằm trong khoảng ${fx(Math.min(...r2), 3)}–${fx(Math.max(...r2), 3)}`, `Each shape function Nᵢ(x, y, z) was regressed on {${form}} (${R.p} coefficients, ${dfE} residual degrees of freedom). R² ranged from ${fx(Math.min(...r2), 3)} to ${fx(Math.max(...r2), 3)}`);
    s += dfE > 0 ? L(`; phân tích phương sai cho thấy ${sigN}/${md.length} hàm có ý nghĩa thống kê ở mức 5% (kiểm định F).`, `; ANOVA showed ${sigN}/${md.length} functions significant at the 5% level (F-test).`) : L('; vì số điểm bằng số hệ số nên hồi quy là nội suy chính xác, không đánh giá được ý nghĩa thống kê.', '; because the number of points equals the number of coefficients the fit is an exact interpolation and significance cannot be assessed.');
    if (dfE > 0 && dfE <= 2) s += L(` Lưu ý: bậc tự do sai số rất nhỏ (${dfE}), kết quả thống kê chỉ mang tính tham khảo.`, ` Note: with only ${dfE} residual degree(s) of freedom the statistics are indicative only.`);
    const weak = md.filter(q => Number.isFinite(q.p) && q.p >= 0.05).map(q => 'N' + (q.i + 1)); if (weak.length) s += L(` Các hàm ${weak.join(', ')} chưa có ý nghĩa thống kê — cần thêm điểm khảo sát hoặc giản lược dạng hàm.`, ` Functions ${weak.join(', ')} were not significant — more survey points or a simpler form are needed.`);
    P.push(s); }
  if (R.stats) { const st = R.stats, pos = m => `(${tl(+m.x.toPrecision(5))}; ${tl(+m.y.toPrecision(5))}; ${tl(+m.z.toPrecision(5))})${lu ? ' ' + lu : ''}`, mn = vi ? MODEL_NAME[st.model] : MODEL_EN[st.model];
    let s = L(`Với cường độ các nguồn ${intens().map(v => tl(v)).join('; ')} ${u}, ${pn.toLowerCase()} trong buồng tính theo ${mn} biến thiên từ ${fx(st.min.v)} ${u} tại ${pos(st.min)} đến ${fx(st.max.v)} ${u} tại ${pos(st.max)}; giá trị trung bình theo thể tích ${fx(st.mean)} ± ${fx(st.sd)} ${u} (hệ số biến thiên ${fx(st.cv, 1)}%, chênh lệch cực đại ${fx(st.max.v - st.min.v)} ${u}).`,
      `For source intensities of ${intens().map(v => tl(v)).join('; ')} ${u}, the ${pn.toLowerCase()} in the chamber computed with the ${mn} ranges from ${fx(st.min.v)} ${u} at ${pos(st.min)} to ${fx(st.max.v)} ${u} at ${pos(st.max)}; volume-averaged mean ${fx(st.mean)} ± ${fx(st.sd)} ${u} (CV ${fx(st.cv, 1)}%, maximum difference ${fx(st.max.v - st.min.v)} ${u}).`);
    if (Number.isFinite(st.inT)) s += L(` Khoảng ${fx(st.inT * 100, 1)}% thể tích buồng nằm trong khoảng mục tiêu ${tl(st.lo)}–${tl(st.hi)} ${u}.`, ` About ${fx(st.inT * 100, 1)}% of the chamber volume lies within the target range ${tl(st.lo)}–${tl(st.hi)} ${u}.`);
    if (isUnstable(st)) s = L(`Với cường độ các nguồn ${intens().map(v => tl(v)).join('; ')} ${u}, trường ${pn.toLowerCase()} dự báo bằng hàm dạng thực nghiệm mất ổn định khi ngoại suy (giá trị từ ${fx(st.min.v)} đến ${fx(st.max.v)} ${u}, ${fx(st.outFrac * 100, 1)}% thể tích nằm ngoài khoảng cường độ nguồn ${tl(st.tmin)}–${tl(st.tmax)} ${u}). Nguyên nhân là ${R.m} điểm khảo sát chưa đủ để xác định ${R.p} hệ số một cách ổn định: các số hạng bậc cao khớp dữ liệu tại điểm đo nhưng dao động mạnh giữa các điểm. Do đó mô hình này chỉ dùng được để dự báo tại lân cận các điểm khảo sát, chưa đủ tin cậy để đánh giá phân bố ${pn.toLowerCase()} trên toàn buồng.`,
      `For source intensities of ${intens().map(v => tl(v)).join('; ')} ${u}, the ${pn.toLowerCase()} field predicted by the experimental shape functions is unstable under extrapolation (values from ${fx(st.min.v)} to ${fx(st.max.v)} ${u}; ${fx(st.outFrac * 100, 1)}% of the volume lies outside the source range ${tl(st.tmin)}–${tl(st.tmax)} ${u}). With ${R.m} survey points the ${R.p} coefficients are not determined robustly: higher-order terms fit the data at the survey points but oscillate strongly between them. The model is therefore usable only near the survey points and not for assessing the field over the whole chamber.`);
    else if (st.outFrac > 0.02) s += L(` Cảnh báo: ${fx(st.outFrac * 100, 1)}% thể tích có giá trị dự báo nằm ngoài khoảng cường độ các nguồn (${tl(st.tmin)}–${tl(st.tmax)} ${u}); với trường khuếch tán thuần điều này khó xảy ra về mặt vật lý, cho thấy hàm hồi quy ngoại suy kém ở vùng xa điểm khảo sát.`, ` Warning: ${fx(st.outFrac * 100, 1)}% of the volume is predicted outside the range of source intensities (${tl(st.tmin)}–${tl(st.tmax)} ${u}); for a purely diffusive field this is physically unlikely and indicates poor extrapolation away from the survey points.`);
    P.push(s); }
  if (R.inv && R.inv.sols?.length) P.push(L(`Bài toán nghịch: tìm được ${R.inv.sols.length} điểm trong buồng có ${pn.toLowerCase()} bằng ${tl(R.inv.k)} ${u}, ví dụ ${R.inv.sols.slice(0, 3).map(s => `(${tl(+s.x.toPrecision(5))}; ${tl(+s.y.toPrecision(5))}; ${tl(+s.z.toPrecision(5))})`).join(', ')}; các điểm này nằm trên mặt đẳng trị T = ${tl(R.inv.k)} ${u}.`, `Inverse problem: ${R.inv.sols.length} points inside the chamber with ${pn.toLowerCase()} equal to ${tl(R.inv.k)} ${u} were found, e.g. ${R.inv.sols.slice(0, 3).map(s => `(${tl(+s.x.toPrecision(5))}; ${tl(+s.y.toPrecision(5))}; ${tl(+s.z.toPrecision(5))})`).join(', ')}; they lie on the iso-surface T = ${tl(R.inv.k)} ${u}.`));
  if (R.val) { const V = R.val, e = V.exp, t = V.theo, rn = vi ? MODEL_NAME[V.ref] : MODEL_EN[V.ref];
    let s = L(`Kiểm chứng tại ${V.out.length} điểm đo độc lập: hàm dạng thực nghiệm có sai số tuyệt đối trung bình ${fx(e.mae, 3)} ${u} (RMSE ${fx(e.rmse, 3)}, lớn nhất ${fx(e.max, 3)} ${u})`, `Validation at ${V.out.length} independent points: the experimental shape functions gave a mean absolute error of ${fx(e.mae, 3)} ${u} (RMSE ${fx(e.rmse, 3)}, max ${fx(e.max, 3)} ${u})`);
    if (t) s += L(`, so với ${fx(t.mae, 3)} ${u} (RMSE ${fx(t.rmse, 3)}) của ${rn} — ${e.rmse < t.rmse ? `hàm thực nghiệm chính xác hơn ${fx((1 - e.rmse / t.rmse) * 100, 0)}% theo RMSE, phù hợp nhận định trường thực chịu ảnh hưởng của hình dạng buồng và điều kiện biên mà mô hình lý thuyết không mô tả` : 'hàm lý thuyết cho kết quả tương đương hoặc tốt hơn, cần xem lại dữ liệu khảo sát'}`, `, compared with ${fx(t.mae, 3)} ${u} (RMSE ${fx(t.rmse, 3)}) for the ${rn} — ${e.rmse < t.rmse ? `the experimental functions are ${fx((1 - e.rmse / t.rmse) * 100, 0)}% more accurate in RMSE, consistent with a real field shaped by the chamber geometry and boundary conditions that the theoretical model ignores` : 'the theoretical functions perform equally well or better; the survey data should be reviewed'}`);
    if (Number.isFinite(e.within)) s += L(`; ${fx(e.within * 100, 0)}% giá trị dự báo nằm trong khoảng đo thực tế.`, `; ${fx(e.within * 100, 0)}% of predictions fall within the measured ranges.`); else s += '.';
    P.push(s); }
  const rec = [];
  if (R.models) { const dfE = R.models[0].dfE; if (dfE <= 2) rec.push(L('tăng số điểm khảo sát (≥ số hệ số + 5) và phân bố đều trong toàn bộ buồng, kể cả các góc khuất của hình khối', 'increase the number of survey points (≥ coefficients + 5) spread over the whole chamber, including recessed corners'));
    if (R.models.some(q => q.coefs.some(c => c.aliased))) rec.push(L('bố trí lại điểm khảo sát để tránh đa cộng tuyến giữa các tọa độ', 'rearrange the survey points to avoid collinearity between coordinates'));
    if (!S.incSrc) rec.push(L('bổ sung chính các nguồn vào tập hồi quy để hàm dạng thỏa điều kiện Nᵢ(nguồn j) = δᵢⱼ', 'add the source locations to the regression set so that Nᵢ(source j) = δᵢⱼ')); }
  if (R.ptStat && Object.values(R.ptStat).includes('out')) rec.push(L('kiểm tra lại tọa độ các điểm khảo sát nằm ngoài hình học (sai hệ tọa độ hoặc đơn vị so với bản vẽ)', 'check the survey points lying outside the geometry (coordinate system or unit mismatch with the drawing)'));
  if (R.stats && isUnstable(R.stats)) rec.push(L('khi chưa có thêm số liệu, dùng nút "Tự chọn dạng hàm" (tab 3) hoặc hàm dạng lý thuyết để đánh giá trường trên toàn buồng', 'until more data are available, use automatic form selection (tab 3) or the theoretical shape functions to assess the field over the whole chamber'));
  if (!R.val) rec.push(L('đo kiểm chứng tại các điểm độc lập để định lượng sai số của mô hình', 'take independent validation measurements to quantify the model error'));
  if (rec.length) P.push(L('Khuyến nghị: ', 'Recommendations: ') + rec.join('; ') + '.');
  return P;
}
function renderConcl() { const P = conclusions(); $('#concl').innerHTML = P.length ? `<h2>${S.clang === 'vi' ? 'Kết luận' : 'Conclusions'}</h2>` + P.map(p => `<p>${esc(p)}</p>`).join('') : '<p class="muted">Chưa có kết quả — bấm "▶ Giải toàn bộ".</p>'; }

/* ================= EXPORTS ================= */
function download(data, name, type) { const b = data instanceof Blob ? data : new Blob([data], { type }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const fname = s => (S.name || 'shapefield').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^\w\-]+/g, '_').replace(/^_+|_+$/g, '') + s;
async function canvasPNG(id) { const src = $('#' + id), off = document.createElement('canvas'); off.style.position = 'absolute'; off.style.left = '-9999px'; document.body.appendChild(off);
  Object.defineProperty(off, 'clientWidth', { value: src.clientWidth || 700 });
  if (id === 'cvslice') drawSlice(off, 4); else draw3D(off, 4, id === 'cvgeo' ? 'geo' : 'field');
  const b = await new Promise(r => off.toBlob(r, 'image/png')); off.remove(); return b; }
function xlsx() {
  const wb = XLSX.utils.book_new(), add = (n, a) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a), n);
  try { const G = getGeo(), B = G.B; add('Hinh hoc', [['Chỉ tiêu', 'Giá trị'], ['Mô tả', geoDesc(true)], ['x min', B.x0], ['x max', B.x1], ['y min', B.y0], ['y max', B.y1], ['z min', B.z0], ['z max', B.z1], [`Thể tích (${S.lunit}³)`, G.volume], [`Diện tích bề mặt (${S.lunit}²)`, G.area], ['Số mặt tam giác', G.nT], ['Kín (watertight)', G.closed ? 'có' : 'không']]); } catch {}
  add('Nguon', [['Nguồn', 'x', 'y', 'z', 'Cường độ'], ...S.sources.map((s, i) => ['P' + (i + 1), ...s.map(parseNum), parseNum(S.intens[i])])]);
  if (R.points) add('He so anh huong', [['Điểm', 'x', 'y', 'z', ...Array.from({ length: S.n }, (_, i) => 'N' + (i + 1)), 'ΣN', 'Vị trí'], ...R.points.map(p => [p.id, p.x, p.y, p.z, ...p.N, p.N.reduce((a, b) => a + b, 0), ({ in: 'trong', on: 'trên bề mặt', out: 'NGOÀI' })[R.ptStat?.[p.id]] || ''])]);
  if (R.models) {
    add('He so hoi quy', [['Hàm', 'Số hạng', 'Hệ số', 'SE', 't', 'p', 'Ghi chú'], ...R.models.flatMap((q, i) => q.coefs.map(c => ['N' + (i + 1), termLabel(c.term), c.b, c.se, c.t, c.p, c.aliased ? 'loại (đa cộng tuyến)' : '']))]);
    add('ANOVA', [['Hàm', 'R2', 'R2 hiệu chỉnh', 'S', 'DF hồi quy', 'SS hồi quy', 'DF sai số', 'SS sai số', 'F', 'p'], ...R.models.map((q, i) => ['N' + (i + 1), q.R2, q.adj, q.S, q.dfR, q.SSR, q.dfE, q.SSE, q.F, q.p])]);
    add('Phuong trinh', [['Phương trình (độ chính xác đầy đủ)'], ...R.models.map((q, i) => [eqText(q, i)])]);
  }
  if (R.stats) { const st = R.stats; add('Thong ke truong', [['Chỉ tiêu', 'Giá trị'], ['Mô hình', MODEL_NAME[st.model]], ['Min', st.min.v], ['x,y,z tại min', `${st.min.x}; ${st.min.y}; ${st.min.z}`], ['Max', st.max.v], ['x,y,z tại max', `${st.max.x}; ${st.max.y}; ${st.max.z}`], ['Trung bình (theo thể tích)', st.mean], ['Độ lệch chuẩn', st.sd], ['CV (%)', st.cv], ['% thể tích trong khoảng mục tiêu', st.inT * 100], ['% thể tích ngoài khoảng cường độ nguồn', st.outFrac * 100], ['Số điểm lưới trong buồng', st.nPts]]); }
  if (R.inv?.sols) add('Bai toan nghich', [['k', 'x', 'y', 'z', 'Giá trị', 'Hàm mục tiêu'], ...R.inv.sols.map(s => [R.inv.k, s.x, s.y, s.z, s.v, s.obj])]);
  if (R.val) add('Kiem chung', [['#', 'x', 'y', 'z', 'Đo', 'Đo min', 'Đo max', 'Thực nghiệm', MODEL_NAME[R.val.ref]], ...R.val.out.map(o => [o.i + 1, o.x, o.y, o.z, o.meas, o.lo, o.hi, o.exp, o.theo])]);
  add('Ket luan', conclusions().map(p => [p]));
  XLSX.writeFile(wb, fname('_ketqua.xlsx'));
}
function matlab() {
  const G = checkReady(), B = G.B, D = domain(Math.max(6, S.grid)), r6 = v => +v.toPrecision(8);
  const L = [`%% ShapeField — trường ${S.param} bằng hàm dạng thực nghiệm (${new Date().toISOString().slice(0, 10)})`, `% Hình học: ${geoDesc(true)}`, `% Dạng hồi quy: ${R.regTerms.map(termLabel).join(', ')}`];
  if (G.box) { const step = G.E / (Math.max(6, S.grid) - 1); L.push(`step = ${+step.toPrecision(4)};`, `[X,Y,Z] = meshgrid(${B.x0}:step:${B.x1}, ${B.y0}:step:${B.y1}, ${B.z0}:step:${B.z1});`); }
  else L.push('% Các điểm lưới nằm bên trong hình khối (x, y, z):', `P = [`, ...D.pts.map(p => `${r6(p[0])} ${r6(p[1])} ${r6(p[2])}`), '];', 'X = P(:,1); Y = P(:,2); Z = P(:,3);');
  L.push(...R.models.map((q, i) => eqText(q, i, true) + ';'), `t = [${intens().join(' ')}]; % cường độ tại các nguồn`, `T = ${Array.from({ length: S.n }, (_, i) => `t(${i + 1})*N${i + 1}`).join(' + ')};`,
    `figure; scatter3(X(:),Y(:),Z(:),30,T(:),'filled'); colormap(${S.cmap}); c = colorbar; c.Label.String = '${S.param} (${S.unit})';`);
  if (!G.box && G.nT <= 30000) L.push('hold on;', 'V = [', ...G.V.map(v => v.map(r6).join(' ')), '];', 'F = [', ...Array.from({ length: G.nT }, (_, t) => `${G.F[t * 3] + 1} ${G.F[t * 3 + 1] + 1} ${G.F[t * 3 + 2] + 1}`), '];', "patch('Faces',F,'Vertices',V,'FaceColor',[.8 .8 .8],'FaceAlpha',0.08,'EdgeColor','none');");
  L.push(`xlabel('x (${S.lunit})'); ylabel('y (${S.lunit})'); zlabel('z (${S.lunit})'); axis equal; grid on; view(-37.5,30);`);
  if (G.box) L.push(`figure; slice(X,Y,Z,T,[${B.x0} ${(B.x0 + B.x1) / 2} ${B.x1}],[${(B.y0 + B.y1) / 2}],[${B.z0} ${(B.z0 + B.z1) / 2}]); shading interp; colorbar; axis equal; xlabel('x'); ylabel('y'); zlabel('z');`);
  L.push(`fprintf('Min = %.3f, Max = %.3f, Mean = %.3f\\n', min(T(:)), max(T(:)), mean(T(:)));`);
  download(L.join('\n'), fname('_truong.m'), 'text/plain;charset=utf-8');
}
function csvGrid() {
  checkReady(); const f = fieldFn(), D = domain(Math.max(6, S.grid)), rows = ['x,y,z,' + S.param];
  for (const p of D.pts) rows.push([...p, f(...p)].map(v => +v.toPrecision(8)).join(','));
  download('\ufeff' + rows.join('\r\n'), fname('_luoi.csv'), 'text/csv;charset=utf-8');
}
async function report() {
  const imgs = []; const addImg = async blob => { const b64 = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result.split(',')[1]); fr.readAsDataURL(blob); }); imgs.push(b64); return `file:///C:/sf_img${imgs.length}.png`; };
  const svgPng = async svg => { const im = new Image(), url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); await new Promise(r => { im.onload = r; im.src = url; }); const c = document.createElement('canvas'); c.width = im.width * 3; c.height = im.height * 3; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, 'image/png')); };
  const T = (head, rows) => `<table border="1" cellspacing="0" cellpadding="3" style="border-collapse:collapse;font-size:9.5pt">${'<tr>' + head.map(h => `<th style="background:#eee">${h}</th>`).join('') + '</tr>'}${rows.map(r => '<tr>' + r.map(c => `<td>${c}</td>`).join('') + '</tr>').join('')}</table>`;
  let h = `<h1>${esc(S.name)}</h1><p><i>Báo cáo tạo bởi ShapeField — ${new Date().toLocaleString('vi-VN')}</i></p><h2>1. Kết luận</h2>${conclusions().map(p => `<p>${esc(p)}</p>`).join('')}`;
  try { const G = getGeo(); h += `<h2>2. Hình học buồng</h2><p>${esc(geoDesc(true))}; thể tích ${esc(fmtVol(G.volume))}; ${G.nT} mặt tam giác${G.box ? '' : G.closed ? ', bề mặt kín' : ', bề mặt CHƯA kín'}.</p><p><img width="600" src="${await addImg(await canvasPNG('cvgeo'))}"></p>`; } catch {}
  if (R.points) h += `<h2>3. Hệ số ảnh hưởng tại các điểm khảo sát</h2>` + T(['Điểm', 'x', 'y', 'z', ...Array.from({ length: S.n }, (_, i) => 'N' + (i + 1)), 'ΣN'], R.points.map(p => [esc(p.id), sig(p.x, 6), sig(p.y, 6), sig(p.z, 6), ...p.N.map(v => sig(v, 4)), sig(p.N.reduce((a, b) => a + b, 0), 4)]));
  if (R.models) { h += `<h2>4. Hàm dạng hồi quy</h2>` + R.models.map((q, i) => `<p style="font-family:Cambria">${eqHTML(q, i)}</p>`).join('');
    h += `<h3>Phân tích phương sai (ANOVA)</h3>` + T(['Hàm', 'R²', 'R² hiệu chỉnh', 'DF hồi quy', 'DF sai số', 'F', 'p'], R.models.map((q, i) => ['N' + (i + 1), fx(q.R2, 4), fx(q.adj, 4), q.dfR, q.dfE, sig(q.F, 4), fmtP(q.p)]));
    if ($('#ch-parity svg')) h += `<p><img width="520" src="${await addImg(await svgPng($('#ch-parity svg').outerHTML))}"></p>`; }
  if (R.theo) h += `<h3>Hàm dạng lý thuyết (phần tử 8 nút)</h3>` + R.theo.sgn.map((_, i) => `<p style="font-family:Cambria">${esc(theoFormula(i))}</p>`).join('');
  else h += `<h3>Hàm dạng lý thuyết tổng quát (đối chứng)</h3><p style="font-family:Cambria">N<sub>i</sub>(x, y, z) = d<sub>i</sub><sup>−2</sup> / Σ<sub>j</sub> d<sub>j</sub><sup>−2</sup>, với d<sub>i</sub> là khoảng cách từ điểm (x, y, z) tới nguồn i (nội suy Shepard; thỏa N<sub>i</sub>(nguồn j) = δ<sub>ij</sub> và ΣN<sub>i</sub> = 1).</p>`;
  if (R.stats) { const st = R.stats; h += `<h2>5. Trường ${esc(S.param.toLowerCase())} (${esc(MODEL_NAME[st.model])})</h2><p>Min ${fx(st.min.v)} ${esc(S.unit)} tại (${sig(st.min.x, 5)}; ${sig(st.min.y, 5)}; ${sig(st.min.z, 5)}); Max ${fx(st.max.v)} ${esc(S.unit)} tại (${sig(st.max.x, 5)}; ${sig(st.max.y, 5)}; ${sig(st.max.z, 5)}); trung bình ${fx(st.mean)} ± ${fx(st.sd)} ${esc(S.unit)}.</p>`;
    h += `<p><img width="600" src="${await addImg(await canvasPNG('cv3d'))}"></p><p><img width="600" src="${await addImg(await canvasPNG('cvslice'))}"></p>`; }
  if (R.inv?.sols?.length) h += `<h2>6. Bài toán nghịch (k = ${tl(R.inv.k)} ${esc(S.unit)})</h2>` + T(['#', 'x', 'y', 'z', 'Giá trị', 'Hàm mục tiêu'], R.inv.sols.map((s, i) => [i + 1, sig(s.x, 6), sig(s.y, 6), sig(s.z, 6), sig(s.v, 6), sig(s.obj, 3)]));
  if (R.val) { h += `<h2>7. Kiểm chứng</h2>` + T(['#', 'x', 'y', 'z', 'Đo', 'Thực nghiệm', esc(MODEL_NAME[R.val.ref])], R.val.out.map(o => [o.i + 1, sig(o.x, 6), sig(o.y, 6), sig(o.z, 6), sig(o.meas, 5), sig(o.exp, 5), sig(o.theo, 5)]));
    h += `<p><img width="600" src="${await addImg(await svgPng($('#ch-val svg').outerHTML))}"></p>`; }
  const html = `<html><head><meta charset="utf-8"><style>body{font-family:'Times New Roman';font-size:12pt}h1{font-size:16pt}h2{font-size:14pt}</style></head><body>${h}</body></html>`;
  const Bd = '----=_ShapeField_Boundary', b64u = s => btoa(unescape(encodeURIComponent(s))).replace(/.{76}/g, '$&\r\n');
  let mht = `MIME-Version: 1.0\r\nContent-Type: multipart/related; boundary="${Bd}"; type="text/html"\r\n\r\n--${Bd}\r\nContent-Type: text/html; charset="utf-8"\r\nContent-Transfer-Encoding: base64\r\nContent-Location: file:///C:/sf_report.htm\r\n\r\n${b64u(html)}\r\n`;
  imgs.forEach((d, i) => { mht += `--${Bd}\r\nContent-Type: image/png\r\nContent-Transfer-Encoding: base64\r\nContent-Location: file:///C:/sf_img${i + 1}.png\r\n\r\n${d.replace(/.{76}/g, '$&\r\n')}\r\n`; });
  mht += `--${Bd}--\r\n`;
  download(mht, fname('_baocao.doc'), 'application/msword');
}

/* ================= UI ================= */
let grids = {};
function setupGrids() {
  const n = S.n;
  while (S.sources.length < n) S.sources.push(['', '', '']); S.sources.length = n;
  while (S.intens.length < n) S.intens.push(''); S.intens.length = n;
  fitRows(S.raw, 5 + n); fitRows(S.direct, 3 + n); fitRows(S.val, valCols().length); fitRows(S.geo.poly.pts, 2);
  const onPts = () => { R.points = null; geoPreviewSoon(); };
  grids.src = gridEditor($('#g-sources'), ['x', 'y', 'z'], S.sources, { fixed: true, rowLabel: i => 'P' + (i + 1), onChange: geoPreviewSoon });
  grids.poly = gridEditor($('#g-poly'), ['x', 'y'], S.geo.poly.pts, { onChange: () => { invalidateGeo(); geoPreviewSoon(); } });
  grids.raw = gridEditor($('#g-raw'), ['Mã điểm', 'x', 'y', 'z', ...Array.from({ length: n }, (_, i) => `θ${i + 1}`), 'τ (đo tại điểm)'], S.raw, { onChange: onPts });
  grids.direct = gridEditor($('#g-direct'), ['x', 'y', 'z', ...Array.from({ length: n }, (_, i) => `N${i + 1}`)], S.direct, { onChange: onPts });
  const ir = [S.intens]; grids.int = gridEditor($('#g-intens'), Array.from({ length: n }, (_, i) => `θ${i + 1} (P${i + 1})`), ir, { fixed: true, rowLabel: () => S.unit || '' });
  grids.val = gridEditor($('#g-val'), valCols(), S.val);
}
function renderTerms() {
  const byDeg = [0, 1, 2, 3].map(d => TERMS_ALL.filter(t => termDeg(t) === d));
  $('#terms').innerHTML = byDeg.map((ts, d) => `<div class="tgroup"><span class="muted small">Bậc ${d}:</span> ${ts.map(id => `<label><input type="checkbox" value="${id}" ${S.terms.includes(id) ? 'checked' : ''}> ${termLabel(id)}</label>`).join('')}</div>`).join('');
}
function renderInputs() {
  $('#p-name').value = S.name; $('#p-param').value = S.param; $('#p-unit').value = S.unit; $('#p-lunit').value = S.lunit; $('#p-n').value = S.n;
  for (const k of Object.keys(S.bounds)) $('#b-' + k).value = S.bounds[k];
  const g = S.geo; $('#g-type').value = g.type; for (const t of ['box', 'cyl', 'poly', 'mesh']) $('#geo-' + t).hidden = g.type !== t;
  $$('[data-geo]').forEach(el => { const [a, b] = el.dataset.geo.split('.'); el.value = g[a][b]; });
  const lab = { z: ['x tâm', 'y tâm', 'z đầu', 'z cuối'], x: ['y tâm', 'z tâm', 'x đầu', 'x cuối'], y: ['x tâm', 'z tâm', 'y đầu', 'y cuối'] }[g.cyl.axis];
  ['c1', 'c2', 'a0', 'a1'].forEach((k, i) => { $('#lb-' + k).firstChild.textContent = lab[i] + ' '; });
  $('#mesh-name').textContent = MESH ? `Đã nạp: ${MESH.name} — ${MESH.tri.length / 9} mặt tam giác${MESH.pts?.length ? `, ${MESH.pts.length} điểm` : ''}` : 'Chưa nạp bản vẽ.';
  $$('[name=mode]').forEach(r => r.checked = r.value === S.mode); $('#box-raw').hidden = S.mode !== 'raw'; $('#box-direct').hidden = S.mode !== 'direct';
  $('#d-incsrc').checked = S.incSrc; $('#f-model').value = S.fModel; $('#f-cmap').value = S.cmap; $('#f-grid').value = S.grid; $('#f-lo').value = S.lo; $('#f-hi').value = S.hi;
  $('#s-plane').value = S.plane; $('#s-pos').value = S.pos; $('#s-iso').checked = S.iso; $('#v-same').checked = S.vSame; $('#c-lang').value = S.clang;
  renderTerms();
}
function guard(fn, statusEl) { return async (...a) => { try { await fn(...a); } catch (e) { console.error(e); if (statusEl) $(statusEl).textContent = '✗ ' + e.message; toast('✗ ' + e.message, 6000); } }; }
// ---- xem trước hình học (tab 1)
let gpT; function geoPreviewSoon() { clearTimeout(gpT); gpT = setTimeout(geoPreview, 150); }
function geoPreview() {
  const info = $('#geo-info');
  try {
    const G = getGeo(), B = G.B, d = v => tl(+v.toPrecision(5)), lu = S.lunit;
    const st = {}; const sv = surveyXYZ(); sv.forEach(q => st[q.id] = ptStatus(q.c)); R.ptStat = st;
    const srcSt = sourcesXYZ().map(c => c.every(Number.isFinite) ? ptStatus(c) : null);
    const outS = sv.filter(q => st[q.id] === 'out'), badSrc = srcSt.map((s, i) => s === 'out' ? 'P' + (i + 1) : null).filter(Boolean);
    let D = null; try { D = domain(30); } catch {}
    const vGrid = D ? D.pts.length * D.cellVol : NaN, dv = Math.abs(vGrid - G.volume) / G.volume;
    info.innerHTML = `<table><tr><th class="l">Hình học</th><td class="l">${esc(geoDesc(true))}</td></tr>
      <tr><th class="l">Hộp bao</th><td class="l">x ${d(B.x0)} … ${d(B.x1)}; y ${d(B.y0)} … ${d(B.y1)}; z ${d(B.z0)} … ${d(B.z1)} ${esc(lu)}</td></tr>
      <tr><th class="l">Thể tích</th><td class="l">${fmtVol(G.volume)}${D ? ` <span class="muted small">(lưới kiểm tra: ${fmtVol(vGrid)})</span>` : ''}</td></tr>
      <tr><th class="l">Diện tích bề mặt</th><td class="l">${sig(G.area, 4)} ${esc(lu)}²</td></tr>
      <tr><th class="l">Số mặt tam giác</th><td class="l">${G.nT}${G.box ? '' : G.closed ? ' — bề mặt kín ✓' : ` — <span class="nsig">chưa kín (${G.open} cạnh hở${G.nonman ? `, ${G.nonman} cạnh dùng chung > 2 mặt` : ''})</span>`}</td></tr>
      <tr><th class="l">Nguồn</th><td class="l">${srcSt.filter(Boolean).length}/${S.n} đã nhập; ${srcSt.filter(s => s === 'on').length} trên bề mặt, ${srcSt.filter(s => s === 'in').length} bên trong${badSrc.length ? `, <span class="nsig">${badSrc.length} ngoài hình học (${badSrc.join(', ')})</span>` : ''}</td></tr>
      <tr><th class="l">Điểm khảo sát</th><td class="l">${sv.length} điểm; ${sv.filter(q => st[q.id] === 'in').length} bên trong, ${sv.filter(q => st[q.id] === 'on').length} trên bề mặt${outS.length ? `, <span class="nsig">${outS.length} ngoài hình học (${outS.slice(0, 12).map(q => q.id).join(', ')}${outS.length > 12 ? '…' : ''})</span>` : ''}</td></tr></table>` +
      (!G.box && !G.closed ? '<div class="warnbox">Bề mặt bản vẽ chưa kín — phép xác định điểm trong/ngoài (bắn tia) có thể sai. Nên sửa bản vẽ (đóng kín các lỗ, xuất lại STL dạng solid).</div>' : '') +
      (D && dv > 0.1 && !G.box ? `<div class="warnbox">Thể tích tính theo lưới lệch ${fx(dv * 100, 0)}% so với thể tích bề mặt — kiểm tra hướng pháp tuyến / độ kín của bản vẽ.</div>` : '') +
      (outS.length || badSrc.length ? '<div class="warnbox">Có điểm nằm ngoài hình học — thường do khác hệ tọa độ hoặc đơn vị giữa bản vẽ và số liệu đo. Điều chỉnh tỉ lệ / trục / dịch gốc của bản vẽ, hoặc sửa tọa độ điểm.</div>' : '');
    draw3D($('#cvgeo'), 1, 'geo');
  } catch (e) { info.innerHTML = `<div class="warnbox">${esc(e.message)}</div>`; const cv = $('#cvgeo'), ctx = cv.getContext('2d'); cv.width = cv.clientWidth || 600; cv.height = cv.width * 0.5; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); }
}
function doN() { computeN(); renderN(); if (!R.points.length) throw new Error('Không có điểm khảo sát hợp lệ — kiểm tra dữ liệu.'); }
function doReg() { if (!R.points) doN(); regress(); renderReg(); $('#reg-status').textContent = `✓ Đã hồi quy ${S.n} hàm dạng.`; }
function doField() { if (!R.models && S.fModel === 'exp') doReg(); R.theo = theoInfo(); R.stats = fieldStats(); renderFieldStats(); draw3D($('#cv3d')); drawSlice($('#cvslice')); }
function renderFieldStats() {
  const st = R.stats, u = esc(S.unit), pos = m => `(${sig(m.x, 5)}; ${sig(m.y, 5)}; ${sig(m.z, 5)})`;
  $('#field-stats').innerHTML = `<div class="kpis"><div class="kpi"><b>${fx(st.min.v)} ${u}</b><span>Min tại ${pos(st.min)}</span></div><div class="kpi"><b>${fx(st.max.v)} ${u}</b><span>Max tại ${pos(st.max)}</span></div><div class="kpi"><b>${fx(st.mean)} ± ${fx(st.sd)} ${u}</b><span>Trung bình theo thể tích ± độ lệch chuẩn (CV ${fx(st.cv, 1)}%)</span></div>${Number.isFinite(st.inT) ? `<div class="kpi"><b>${fx(st.inT * 100, 1)}%</b><span>thể tích trong ${tl(st.lo)}–${tl(st.hi)} ${u}</span></div>` : ''}<div class="kpi"><b>${st.nPts}</b><span>điểm lưới bên trong buồng</span></div></div>` +
    (isUnstable(st) ? `<div class="badbox"><b>Mô hình thực nghiệm mất ổn định khi ngoại suy</b>: giá trị dự báo đạt ${fx(st.min.v)} … ${fx(st.max.v)} ${u}, vượt xa khoảng cường độ nguồn ${tl(st.tmin)}–${tl(st.tmax)} ${u}. Nguyên nhân: số điểm khảo sát (${R.m}) quá ít so với số hệ số (${R.p}), các hệ số bậc cao triệt tiêu nhau tại điểm đo nhưng bùng nổ ở nơi khác. Hệ số hồi quy vẫn đúng (tab 3) nhưng <u>không nên dùng trường này để kết luận</u>.<div class="row tight"><button class="sm primary" id="fix-auto">Tự chọn dạng hàm ổn định (đưa nguồn vào hồi quy)</button><button class="sm" id="fix-theo">Dùng ${MODEL_NAME[refModel()]}</button></div></div>` : '') +
    (st.outFrac > 0.02 && !isUnstable(st) && st.model === 'exp' ? `<div class="warnbox">${fx(st.outFrac * 100, 1)}% thể tích có giá trị ngoài khoảng cường độ các nguồn (${tl(st.tmin)}–${tl(st.tmax)} ${u}) — hàm hồi quy đang ngoại suy kém ở vùng xa điểm khảo sát. Nên thêm điểm khảo sát ở các vùng này hoặc bật "Đưa chính các nguồn vào hồi quy".</div>` : '');
  const fa = $('#fix-auto'); if (fa) fa.onclick = guard(async () => { S.incSrc = true; S.fModel = 'exp'; save(); renderInputs(); R.points = null; doN(); autoForm(); await solveAll(); toast('✓ Đã giải lại với dạng hàm được chọn tự động.'); });
  const ft = $('#fix-theo'); if (ft) ft.onclick = guard(async () => { S.fModel = refModel(); save(); renderInputs(); await solveAll(); toast('✓ Đã giải lại với hàm dạng lý thuyết.'); });
}
function doInv() { if (!R.stats) doField(); const k = parseNum($('#iv-k').value); if (!Number.isFinite(k)) throw new Error('Nhập giá trị k.'); const r = inverse(k, +$('#iv-n').value || 6); r.k = k; R.inv = r;
  $('#iv-out').innerHTML = r.none ? `<div class="warnbox">Không có điểm nào: giá trị ${tl(k)} nằm ngoài khoảng của trường (${fx(r.min)} – ${fx(r.max)} ${esc(S.unit)}).</div>` :
    `<table><tr><th>#</th><th>x</th><th>y</th><th>z</th><th>Giá trị</th><th>(T − k)²</th></tr>${r.sols.map((s, i) => `<tr><td>${i + 1}</td><td>${sig(s.x, 6)}</td><td>${sig(s.y, 6)}</td><td>${sig(s.z, 6)}</td><td>${sig(s.v, 6)}</td><td>${sig(s.obj, 3)}</td></tr>`).join('')}</table><p class="muted small">Các nghiệm nằm trên mặt đẳng trị T = k và bên trong hình khối; mỗi lần giải xuất phát từ điểm lưới gần nhất (tương tự Solver GRG của Excel, có ràng buộc hình học).</p>`; }
function doFw() { const x = parseNum($('#fw-x').value), y = parseNum($('#fw-y').value), z = parseNum($('#fw-z').value); if (![x, y, z].every(Number.isFinite)) throw new Error('Nhập đủ x, y, z.'); if (!R.models) doReg(); R.theo = theoInfo(); checkReady();
  const th = intens(), Ne = [...R.evalN(x, y, z)], Te = Ne.reduce((s, v, i) => s + v * th[i], 0), Nt = R.theo ? R.theo.sgn.map((_, i) => Ntheo(i, x, y, z)) : null, Tt = Nt ? Nt.reduce((s, v, i) => s + v * th[i], 0) : NaN, Ni = Nidw(x, y, z), Ti = Ni.reduce((s, v, i) => s + v * th[i], 0);
  const where = ptStatus([x, y, z]);
  $('#fw-out').innerHTML = `${where === 'out' ? '<div class="warnbox">Điểm nằm ngoài hình học buồng — kết quả là ngoại suy.</div>' : `<p class="muted small">Điểm nằm ${where === 'on' ? 'trên bề mặt' : 'bên trong'} buồng.</p>`}<div class="kpis"><div class="kpi"><b>${fx(Te, 3)} ${esc(S.unit)}</b><span>Hàm dạng thực nghiệm</span></div>${Nt ? `<div class="kpi"><b>${fx(Tt, 3)} ${esc(S.unit)}</b><span>Lý thuyết 8 nút</span></div>` : ''}<div class="kpi"><b>${fx(Ti, 3)} ${esc(S.unit)}</b><span>Lý thuyết tổng quát (Shepard)</span></div></div>
    <div class="gridwrap"><table><tr><th></th>${Ne.map((_, i) => `<th>N${i + 1}</th>`).join('')}<th>ΣN</th></tr><tr><td class="l">Thực nghiệm</td>${Ne.map(v => `<td>${sig(v, 4)}</td>`).join('')}<td>${sig(Ne.reduce((a, b) => a + b, 0), 4)}</td></tr>${Nt ? `<tr><td class="l">8 nút</td>${Nt.map(v => `<td>${sig(v, 4)}</td>`).join('')}<td>${sig(Nt.reduce((a, b) => a + b, 0), 4)}</td></tr>` : ''}<tr><td class="l">Shepard</td>${Ni.map(v => `<td>${sig(v, 4)}</td>`).join('')}<td>${sig(Ni.reduce((a, b) => a + b, 0), 4)}</td></tr></table></div>`; }
function doExt() { if (!R.stats) doField(); const st = R.stats; $('#ext-out').innerHTML = `<table><tr><th class="l"></th><th>Giá trị (${esc(S.unit)})</th><th>x</th><th>y</th><th>z</th></tr>${[['Max', st.max], ['Min', st.min]].map(([n, m]) => `<tr><td class="l"><b>${n}</b></td><td>${fx(m.v, 4)}</td><td>${sig(m.x, 6)}</td><td>${sig(m.y, 6)}</td><td>${sig(m.z, 6)}</td></tr>`).join('')}</table><p class="muted small">Tìm trên lưới điểm bên trong buồng rồi tinh chỉnh bằng Nelder–Mead có ràng buộc hình học. Mô hình: ${MODEL_NAME[st.model]}.</p>`; }
function doVal() { if (!R.models) doReg(); R.theo = theoInfo(); validate(); renderVal(); $('#val-status').textContent = `✓ ${R.val.out.length} điểm.`; }
async function solveAll() {
  getGeo(); geoPreview(); doN(); doReg(); doField(); doExt();
  if (isNum($('#iv-k').value)) doInv();
  if (S.val.some(r => r.slice(0, 3).every(isNum))) { try { doVal(); } catch (e) { toast('Kiểm chứng: ' + e.message); } }
  renderConcl(); showTab('t-concl'); toast('✓ Đã giải xong toàn bộ.');
}
function showTab(id) { $$('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === id)); $$('.tab').forEach(t => t.classList.toggle('active', t.id === id));
  if (id === 't-field' && R.stats) guard(() => { draw3D($('#cv3d')); drawSlice($('#cvslice')); })();
  if (id === 't-setup') geoPreviewSoon(); }

/* ================= DỮ LIỆU MẪU ================= */
function demo() {
  S = newState(); S.name = 'Buồng dưỡng hộ ngói CIE1 — trường nhiệt độ'; S.param = 'Nhiệt độ'; S.unit = '°C'; S.lunit = 'mm';
  S.sources = [[4600, 0, 0], [4600, 2100, 0], [0, 2100, 0], [0, 0, 0], [4600, 0, -1900], [4600, 2100, -1900], [0, 2100, -1900], [0, 0, -1900]].map(r => r.map(String));
  S.bounds = { xmin: '0', xmax: '4600', ymin: '0', ymax: '2100', zmin: '-1900', zmax: '0' };
  S.mode = 'direct';
  S.direct = [[1150, 525, 0, -2.8722, 4.3076, 6.736, -4.4456, -3.1146, 1.5593, 0.0882, -1.1993], [3450, 1575, 0, -1.048, 2.0424, 0.3603, 0.8797, -0.1043, -1.4893, -0.0924, 0.3143], [3450, 1575, -1900, 0.9476, 0.2889, 0.3845, -2.7949, -0.1708, -0.8893, 2.5305, 0.5367],
    [1150, 525, -1900, 0.2511, 0.973, -0.2059, 0.9309, 1.7464, -1.3417, -2.958, 1.4016], [2300, 1050, -1400, 4.696, 0.0985, 0.5446, 0.3188, 1.7282, -6.3431, 1.7099, -1.7862], [2300, 1050, -614.85, 0.6014, 0.2204, 0.2889, 0.5344, -1.1045, -0.9032, 0.4524, 0.849],
    [1533.364, 1399.493, -1330, -3.8286, 1.6851, -1.4534, 1.1031, 4.7691, 1.9532, -1.8012, -1.4543], [3066.636, 699.9825, -950, -0.5516, 0.2328, 0.324, 0.1258, 0.0554, -0.1321, 0.5134, 0.3161], [2300, 1050, -950, 1.6778, 8.4409, 3.8426, -4.3823, 1.5055, -3.1211, -6.8417, 0.5369]].map(r => r.map(String));
  S.terms = [...PRESETS.matlab]; S.intens = ['71.65', '63.81', '62.08', '56.89', '52.08', '72.63', '63.30', '59.25']; S.lo = '50'; S.hi = '60'; S.grid = 14;
  afterDemo('✓ Đã nạp dữ liệu từ file "HamVaPhanTichPhuongSai" và bảng 4.20 của luận văn (buồng hình hộp). Bấm "▶ Giải toàn bộ".');
}
function demoL() { // ví dụ GIẢ LẬP: buồng mặt bằng chữ L, 6 nguồn, 40 điểm khảo sát
  S = newState(); S.name = 'Buồng sấy mặt bằng chữ L — ví dụ giả lập'; S.param = 'Nhiệt độ'; S.unit = '°C'; S.lunit = 'mm';
  S.geo.type = 'poly'; S.geo.poly = { pts: [[0, 0], [6000, 0], [6000, 2500], [2500, 2500], [2500, 5000], [0, 5000]].map(r => r.map(String)), z0: '0', z1: '3000' };
  const src = [[0, 1000, 1500], [6000, 1250, 1500], [1250, 5000, 1500], [4200, 0, 2700], [2500, 3750, 1500], [1250, 1250, 0]];
  S.n = src.length; S.sources = src.map(r => r.map(String));
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const trueN = p => { const w = src.map(s => 1 / (Math.hypot(p[0] - s[0], p[1] - s[1], p[2] - s[2]) ** 1.6 + 400 ** 1.6)); const t = w.reduce((a, b) => a + b, 0); return w.map(v => v / t); };
  const pts = []; while (pts.length < 40) { const p = [200 + rnd() * 5600, 200 + rnd() * 4600, 200 + rnd() * 2600]; if (p[0] > 2300 && p[1] > 2300) continue; pts.push(p); }
  S.mode = 'direct'; S.direct = pts.map(p => [...p.map(v => v.toFixed(0)), ...trueN(p).map(v => (v + (rnd() - 0.5) * 0.02).toFixed(4))]);
  S.terms = [...PRESETS.quad]; S.intens = ['80', '60', '70', '65', '75', '55']; S.lo = '64'; S.hi = '72'; S.grid = 18; S.view = { az: -50, el: 28 };
  afterDemo('✓ Đã nạp ví dụ GIẢ LẬP (buồng chữ L, 6 nguồn, 40 điểm) để minh họa hình khối bất kỳ. Bấm "▶ Giải toàn bộ".');
}
function afterDemo(msg) { R = {}; save(); setupGrids(); renderInputs(); clearOutputs(); renderMeshPts(); $('#setup-status').textContent = msg; geoPreviewSoon(); }
function clearOutputs() { for (const id of ['n-out', 'reg-summary', 'reg-out', 'auto-out', 'ch-parity', 'ch-sum', 'field-stats', 'fw-out', 'iv-out', 'ext-out', 'val-out', 'ch-val', 'concl']) $('#' + id).innerHTML = ''; }

function bind() {
  $$('.tabs button').forEach(b => b.onclick = () => showTab(b.dataset.tab));
  const txt = (id, k) => $('#' + id).addEventListener('input', e => { S[k] = e.target.value; save(); });
  txt('p-name', 'name'); txt('p-param', 'param'); txt('p-unit', 'unit'); txt('p-lunit', 'lunit'); txt('f-lo', 'lo'); txt('f-hi', 'hi');
  $('#p-lunit').addEventListener('change', geoPreviewSoon);
  for (const k of Object.keys(S.bounds)) $('#b-' + k).addEventListener('input', e => { S.bounds[k] = e.target.value; save(); invalidateGeo(); geoPreviewSoon(); });
  $('#p-n').addEventListener('change', e => { const n = Math.max(1, Math.min(60, +e.target.value || 8)); S.n = n; R = {}; setupGrids(); save(); clearOutputs(); geoPreviewSoon(); });
  $('#btn-bounds-auto').onclick = () => { const s = sourcesXYZ().filter(r => r.every(Number.isFinite)); if (!s.length) return toast('Chưa nhập tọa độ nguồn.'); ['x', 'y', 'z'].forEach((a, i) => { S.bounds[a + 'min'] = String(Math.min(...s.map(r => r[i]))); S.bounds[a + 'max'] = String(Math.max(...s.map(r => r[i]))); }); renderInputs(); save(); invalidateGeo(); geoPreview(); };
  // hình học
  $('#g-type').onchange = e => { S.geo.type = e.target.value; save(); invalidateGeo(); renderInputs(); geoPreview(); };
  $$('[data-geo]').forEach(el => { const [a, b] = el.dataset.geo.split('.'); const h = () => { S.geo[a][b] = el.value; save(); invalidateGeo(); }; el.addEventListener('input', h); el.addEventListener('change', () => { h(); if (b === 'axis') renderInputs(); renderMeshPts(); geoPreviewSoon(); }); });
  $('#in-mesh').onchange = async e => { const f = e.target.files[0]; if (f) await guard(() => importMesh(f))(); e.target.value = ''; };
  $('#btn-mesh-origin').onclick = guard(() => { if (!MESH?.tri?.length) throw new Error('Chưa nạp bản vẽ.'); const m = S.geo.mesh; m.dx = m.dy = m.dz = '0'; invalidateGeo(); const B = getGeo().B; m.dx = String(+(-B.x0).toPrecision(8)); m.dy = String(+(-B.y0).toPrecision(8)); m.dz = String(+(-B.z0).toPrecision(8)); save(); invalidateGeo(); renderInputs(); geoPreview(); });
  $('#btn-mesh-clear').onclick = () => { if (!MESH || !confirm('Xóa bản vẽ 3D đã nạp?')) return; MESH = null; saveMesh(); invalidateGeo(); renderInputs(); renderMeshPts(); geoPreview(); };
  $('#mesh-pts').onclick = e => { const b = e.target.closest('[data-assign]'); if (b) assignPts(b.dataset.assign, b.dataset.layer); };
  $('#btn-geo').onclick = () => { invalidateGeo(); geoPreview(); };
  $('#btn-geo-stl').onclick = guard(exportSTL);
  $('#btn-geo-png').onclick = guard(async () => download(await canvasPNG('cvgeo'), fname('_hinhhoc.png')));
  // dữ liệu
  $$('[name=mode]').forEach(r => r.onchange = () => { S.mode = r.value; save(); renderInputs(); R.points = null; });
  $('#d-incsrc').onchange = e => { S.incSrc = e.target.checked; save(); R.points = null; };
  $('#btn-raw-add').onclick = () => { const id = 'P' + (new Set(S.raw.map(r => r[0])).size + 1); for (let i = 0; i < S.n; i++) S.raw.push([id, ...Array(4 + S.n).fill('')]); setupGrids(); save(); };
  $('#btn-raw-template').onclick = () => download('\ufeff' + ['Ma diem,x,y,z,' + Array.from({ length: S.n }, (_, i) => 'theta' + (i + 1)).join(',') + ',tau', ...Array.from({ length: S.n }, () => `P1,1150,525,0,${Array.from({ length: S.n }, () => '').join(',')},`)].join('\r\n'), 'mau_so_lieu_tho.csv', 'text/csv');
  $('#terms').onchange = () => { S.terms = TERMS_ALL.filter(t => $$('#terms input:checked').some(i => i.value === t)); save(); };
  $$('[data-preset]').forEach(b => b.onclick = () => { S.terms = [...PRESETS[b.dataset.preset]]; renderTerms(); save(); });
  $('#btn-auto').onclick = guard(() => { doN(); autoForm(); doReg(); }, '#reg-status');
  $('#btn-compute-n').onclick = guard(doN, '#n-status');
  $('#btn-reg').onclick = guard(doReg, '#reg-status');
  $('#btn-field').onclick = guard(doField);
  $('#f-model').onchange = e => { S.fModel = e.target.value; save(); guard(doField)(); };
  $('#f-cmap').onchange = e => { S.cmap = e.target.value; save(); if (R.stats) guard(() => { draw3D($('#cv3d')); drawSlice($('#cvslice')); })(); };
  $('#f-grid').onchange = e => { S.grid = Math.max(6, Math.min(40, +e.target.value || 16)); save(); if (R.stats) guard(() => draw3D($('#cv3d')))(); };
  $('#s-plane').onchange = e => { S.plane = e.target.value; save(); guard(() => drawSlice($('#cvslice')))(); };
  $('#s-pos').oninput = e => { S.pos = +e.target.value; guard(() => drawSlice($('#cvslice')))(); }; $('#s-pos').onchange = save;
  $('#s-iso').onchange = e => { S.iso = e.target.checked; save(); guard(() => drawSlice($('#cvslice')))(); };
  let dragP = null;
  for (const [id, mode] of [['#cv3d', 'field'], ['#cvgeo', 'geo']]) $(id).addEventListener('mousedown', e => { dragP = { x: e.clientX, y: e.clientY, az: S.view.az, el: S.view.el, cv: $(id), mode }; });
  window.addEventListener('mousemove', e => { if (!dragP) return; S.view.az = dragP.az - (e.clientX - dragP.x) * 0.5; S.view.el = Math.max(-89, Math.min(89, dragP.el + (e.clientY - dragP.y) * 0.4)); try { draw3D(dragP.cv, 1, dragP.mode); } catch {} });
  window.addEventListener('mouseup', () => { if (dragP) { dragP = null; save(); } });
  $('#btn-view-reset').onclick = () => { S.view = { az: -37.5, el: 30 }; save(); if (R.stats) guard(() => draw3D($('#cv3d')))(); };
  $$('[data-dl]').forEach(b => b.onclick = guard(async () => { if (!R.stats) throw new Error('Chưa vẽ trường.'); const blob = await canvasPNG(b.dataset.dl); download(blob, fname(b.dataset.dl === 'cv3d' ? '_3D.png' : '_matcat.png')); }));
  window.addEventListener('resize', () => { if (R.stats && $('#t-field').classList.contains('active')) guard(() => { draw3D($('#cv3d')); drawSlice($('#cvslice')); })(); if ($('#t-setup').classList.contains('active')) geoPreviewSoon(); });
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
  $('#btn-x-csv').onclick = guard(() => { if (!R.stats) throw new Error('Chưa giải — bấm "▶ Giải toàn bộ".'); csvGrid(); });
  $('#btn-demo').onclick = demo; $('#btn-demo-l').onclick = demoL;
  $('#btn-new').onclick = () => { if (!confirm('Xóa toàn bộ dữ liệu dự án hiện tại?')) return; S = newState(); MESH = null; saveMesh(); afterDemo(''); };
  $('#btn-save').onclick = () => download(JSON.stringify(Object.assign({}, S, { _mesh: MESH }), null, 1), fname('.shapefield.json'), 'application/json');
  $('#in-proj').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const o = JSON.parse(await f.text()); MESH = o._mesh || null; delete o._mesh; S = Object.assign(newState(), o); S.geo = Object.assign(newGeo(), S.geo || {}); saveMesh(); afterDemo(''); toast('✓ Đã mở dự án.'); } catch { toast('✗ File không hợp lệ.'); } e.target.value = ''; };
}
load(); loadMesh(); bind(); setupGrids(); renderInputs(); renderMeshPts(); geoPreviewSoon();
if (!S.direct.length && !S.raw.length) $('#setup-status').textContent = 'Bắt đầu: chọn hình học buồng, nhập tọa độ nguồn — hoặc bấm một ví dụ mẫu.';
