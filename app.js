'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- البطاقات والتوجيه ---------- */
function renderCards() {
  $('cards').innerHTML = window.PROGRAMS.map(p => {
    const tryBtn = p.web
      ? `<a class="btn primary" href="${p.web}">جرّبه في المتصفح</a>`
      : `<span class="coming">نسخة الويب قادمة</span>`;
    const dlBtn = p.download
      ? `<a class="btn ghost" href="${p.download}">تنزيل للهاتف</a>`
      : `<a class="btn ghost" href="${p.site}" target="_blank" rel="noopener">${p.siteLabel}</a>`;
    return `<article class="card" style="--accent:${p.accent}">
      <div class="card-head"><img src="${p.icon}" alt="" loading="lazy">
        <div><h3>${esc(p.name)}</h3>${p.version ? `<div class="ver">نسخة الهاتف ${p.version}</div>` : ''}</div></div>
      <p>${esc(p.desc)}</p>
      <div class="actions">${tryBtn}${dlBtn}</div>
    </article>`;
  }).join('');
}
const VIEWS = ['home', 'prayer', 'functions', 'cheque', 'maktabati'];
let fnDrawn = false, mkLoaded = false;
function route() {
  const parts = location.hash.replace('#', '').split('/');
  let v = parts[0] || 'home';
  if (!VIEWS.includes(v)) v = 'home';
  VIEWS.forEach(x => { $('view-' + x).hidden = x !== v; });
  window.scrollTo(0, 0);
  if (v === 'functions' && !fnDrawn) { fnDrawn = true; drawFunctions(); }
  if (v === 'prayer') updatePrayer();
  if (v === 'maktabati') {
    if (!parts[1] && !mkLoaded) { mkLoaded = true; loadBooks(); }
    if (parts[1] && (!mkBook || mkBook.id !== parts[1])) {
      openBook(parts[1]).then(() => {
        if (parts[2] !== undefined && mkBook) openSection(Number(parts[2]), false);
      });
    }
  }
}
window.addEventListener('hashchange', route);

/* ---------- مواقيت الصلاة ---------- */
const PRAYER_NAMES = ['الفجر', 'الشروق', 'الظهر', 'العصر', 'المغرب', 'العشاء'];
const HIJRI_MONTHS = ['محرم','صفر','ربيع الأول','ربيع الثاني','جمادى الأولى','جمادى الثانية','رجب','شعبان','رمضان','شوال','ذو القعدة','ذو الحجة'];
const prayerDayMaps = window.PRAYER_DATA.sources.map(s => new Map(s.days.map(d => [d[0], d])));
function algiersNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone: 'Africa/Algiers', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'}).formatToParts(new Date());
  const o = {}; parts.forEach(p => { o[p.type] = p.value; });
  return {date: `${o.year}-${o.month}-${o.day}`, seconds: (+o.hour) * 3600 + (+o.minute) * 60 + (+o.second)};
}
function prayerTimesFor(city, dateStr) {
  const si = window.PRAYER_DATA.sources.findIndex(s => s.base === city || s.offsets[city]);
  if (si < 0) return null;
  const src = window.PRAYER_DATA.sources[si];
  const day = prayerDayMaps[si].get(dateStr);
  if (!day) return null;
  let off = [0,0,0,0,0,0];
  if (src.base !== city) {
    const period = src.half ? (day[1] - 1) * 2 + (day[2] > 15 ? 1 : 0) : day[1] - 1;
    off = src.offsets[city][period];
  }
  return {times: [0,1,2,3,4,5].map(i => day[3 + i] + off[i]), hijriMonth: day[1], hijriDay: day[2], qibla: day[9]};
}
const fmtMin = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
function initPrayer() {
  const sel = $('prayer-city');
  sel.innerHTML = window.PRAYER_DATA.cities.map(c => `<option>${esc(c)}</option>`).join('');
  sel.value = localStorage.getItem('web-prayer-city') || 'بسكرة';
  if (!sel.value) sel.value = 'بسكرة';
  $('prayer-date').value = algiersNow().date;
  sel.addEventListener('change', () => { localStorage.setItem('web-prayer-city', sel.value); updatePrayer(); });
  $('prayer-date').addEventListener('change', updatePrayer);
  $('prayer-today').addEventListener('click', () => { $('prayer-date').value = algiersNow().date; updatePrayer(); });
  setInterval(() => { if (!$('view-prayer').hidden) updatePrayer(true); }, 1000);
}
function updatePrayer(tickOnly) {
  const city = $('prayer-city').value, dateStr = $('prayer-date').value;
  const r = prayerTimesFor(city, dateStr);
  if (!r) {
    $('prayer-times').innerHTML = '<p class="error">هذا التاريخ خارج رزنامة 1448 (من 16 جوان 2026 إلى 5 جوان 2027).</p>';
    $('prayer-next').textContent = ''; $('prayer-hijri').textContent = '';
    return;
  }
  $('prayer-hijri').textContent = `${city} — ${r.hijriDay} ${HIJRI_MONTHS[r.hijriMonth - 1]} 1448 هـ`;
  const now = algiersNow();
  let nextIdx = -1;
  if (dateStr === now.date) {
    const prayerIdx = [0, 2, 3, 4, 5];
    nextIdx = prayerIdx.find(i => r.times[i] * 60 > now.seconds);
    if (nextIdx === undefined) {
      const tomorrow = new Date(Date.parse(dateStr) + 86400000).toISOString().slice(0, 10);
      const rt = prayerTimesFor(city, tomorrow);
      $('prayer-next').textContent = rt
        ? `الصلاة القادمة: الفجر غدًا ${fmtMin(rt.times[0])}`
        : 'انتهت صلوات اليوم، تقبل الله منا ومنكم';
      nextIdx = -1;
    } else {
      let remain = r.times[nextIdx] * 60 - now.seconds;
      const h = Math.floor(remain / 3600), m = Math.floor(remain % 3600 / 60), s = remain % 60;
      $('prayer-next').textContent = `الصلاة القادمة: ${PRAYER_NAMES[nextIdx]} بعد ${h ? h + ' سا و' : ''}${m} د و${s} ثا`;
    }
  } else {
    $('prayer-next').textContent = '';
  }
  if (!tickOnly || !$('prayer-times').children.length || updatePrayer._key !== city + dateStr + nextIdx) {
    updatePrayer._key = city + dateStr + nextIdx;
    $('prayer-times').innerHTML = r.times.map((t, i) =>
      `<div class="time-cell${i === nextIdx ? ' next' : ''}"><div class="tname">${PRAYER_NAMES[i]}</div><div class="tval">${fmtMin(t)}</div></div>`).join('');
  }
}

/* ---------- حاسبة الدوال ---------- */
const FN_FUNCS = {sin:Math.sin, cos:Math.cos, tan:Math.tan, asin:Math.asin, acos:Math.acos, atan:Math.atan,
  sinh:Math.sinh, cosh:Math.cosh, tanh:Math.tanh, exp:Math.exp, ln:Math.log, log:Math.log10,
  sqrt:Math.sqrt, abs:Math.abs};
function parseFunction(src) {
  const s = String(src).replace(/,/g, '.').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').trim();
  if (!s) throw new Error('اكتب الدالة أولًا');
  const tokens = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === ' ') { i++; continue; }
    if (/[0-9.]/.test(c)) {
      let j = i; while (j < s.length && /[0-9.]/.test(s[j])) j++;
      const num = Number(s.slice(i, j));
      if (!isFinite(num)) throw new Error('عدد غير صحيح: ' + s.slice(i, j));
      tokens.push({t: 'num', v: num}); i = j; continue;
    }
    if (/[a-zA-Z]/.test(c)) {
      let j = i; while (j < s.length && /[a-zA-Z]/.test(s[j])) j++;
      tokens.push({t: 'id', v: s.slice(i, j).toLowerCase()}); i = j; continue;
    }
    if ('+-*/^()'.includes(c)) { tokens.push({t: c}); i++; continue; }
    throw new Error('رمز غير معروف: ' + c);
  }
  let pos = 0;
  const peek = () => tokens[pos];
  function parseExpr() {
    let node = parseTerm();
    while (peek() && (peek().t === '+' || peek().t === '-')) {
      const op = tokens[pos++].t, rhs = parseTerm(), lhs = node;
      node = x => op === '+' ? lhs(x) + rhs(x) : lhs(x) - rhs(x);
    }
    return node;
  }
  function parseTerm() {
    let node = parseUnary();
    for (;;) {
      const tk = peek();
      if (tk && (tk.t === '*' || tk.t === '/')) {
        pos++; const rhs = parseUnary(), lhs = node;
        node = x => tk.t === '*' ? lhs(x) * rhs(x) : lhs(x) / rhs(x);
      } else if (tk && (tk.t === 'num' || tk.t === 'id' || tk.t === '(')) {
        const rhs = parseUnary(), lhs = node; // ضرب ضمني: 2x أو 2(x+1)
        node = x => lhs(x) * rhs(x);
      } else break;
    }
    return node;
  }
  function parseUnary() {
    if (peek() && peek().t === '-') { pos++; const n = parseUnary(); return x => -n(x); }
    if (peek() && peek().t === '+') { pos++; return parseUnary(); }
    return parsePower();
  }
  function parsePower() {
    const base = parseAtom();
    if (peek() && peek().t === '^') {
      pos++; const ex = parseUnary();
      return x => Math.pow(base(x), ex(x));
    }
    return base;
  }
  function parseAtom() {
    const tk = tokens[pos++];
    if (!tk) throw new Error('الدالة ناقصة في آخرها');
    if (tk.t === 'num') return () => tk.v;
    if (tk.t === '(') {
      const n = parseExpr();
      if (!peek() || peek().t !== ')') throw new Error('ينقص قوس إغلاق )');
      pos++; return n;
    }
    if (tk.t === 'id') {
      if (tk.v === 'x') return x => x;
      if (tk.v === 'pi') return () => Math.PI;
      if (tk.v === 'e') return () => Math.E;
      if (FN_FUNCS[tk.v]) {
        if (!peek() || peek().t !== '(') throw new Error('اكتب ' + tk.v + '(x) بقوسين');
        pos++; const arg = parseExpr();
        if (!peek() || peek().t !== ')') throw new Error('ينقص قوس إغلاق )');
        pos++; const f = FN_FUNCS[tk.v];
        return x => f(arg(x));
      }
      throw new Error('اسم غير معروف: ' + tk.v);
    }
    throw new Error('موضع غير متوقع: ' + tk.t);
  }
  const fn = parseExpr();
  if (pos < tokens.length) throw new Error('بقي جزء لم يُفهم في الدالة');
  return fn;
}
const derivAt = (f, x) => { const h = 1e-6 * Math.max(1, Math.abs(x)); return (f(x + h) - f(x - h)) / (2 * h); };
function fmtNum(v) {
  if (!isFinite(v)) return 'غير معرفة';
  if (Math.abs(v) < 1e-10) v = 0;
  return String(Math.round(v * 1e6) / 1e6);
}
function findRoots(f, a, b) {
  const roots = [], N = 2000; let px = a, py = f(a);
  for (let i = 1; i <= N; i++) {
    const x = a + (b - a) * i / N, y = f(x);
    if (isFinite(py) && isFinite(y)) {
      if (py === 0) roots.push(px);
      else if (py * y < 0) {
        let lo = px, hi = x, flo = py;
        for (let k = 0; k < 60; k++) {
          const mid = (lo + hi) / 2, fm = f(mid);
          if (!isFinite(fm)) break;
          if (flo * fm <= 0) hi = mid; else { lo = mid; flo = fm; }
        }
        roots.push((lo + hi) / 2);
      }
    }
    px = x; py = y;
  }
  return roots.filter((r, i) => i === 0 || Math.abs(r - roots[i - 1]) > 1e-6);
}
function integral(f, a, b) {
  const N = 2000, h = (b - a) / N; let sum = 0;
  for (let i = 0; i <= N; i++) {
    const y = f(a + h * i);
    if (!isFinite(y)) return NaN;
    sum += y * (i === 0 || i === N ? 1 : (i % 2 ? 4 : 2));
  }
  return sum * h / 3;
}
function drawFunctions() {
  const err = $('fn-error'); err.hidden = true;
  let f, g = null;
  try {
    f = parseFunction($('fn-f').value);
    if ($('fn-g').value.trim()) g = parseFunction($('fn-g').value);
  } catch (e) { err.textContent = 'خطأ في كتابة الدالة: ' + e.message; err.hidden = false; return; }
  let xmin = parseFloat($('fn-xmin').value), xmax = parseFloat($('fn-xmax').value);
  const x0 = parseFloat($('fn-x0').value);
  if (!isFinite(xmin) || !isFinite(xmax) || xmin >= xmax) { xmin = -5; xmax = 5; $('fn-xmin').value = -5; $('fn-xmax').value = 5; }
  const showDeriv = $('fn-deriv').checked;
  // مجال y من العينات
  const samples = [];
  for (let i = 0; i <= 400; i++) {
    const x = xmin + (xmax - xmin) * i / 400;
    [f(x), g ? g(x) : NaN, showDeriv ? derivAt(f, x) : NaN].forEach(y => { if (isFinite(y)) samples.push(y); });
  }
  samples.sort((a, b) => a - b);
  let ymin = samples[Math.floor(samples.length * 0.02)], ymax = samples[Math.ceil(samples.length * 0.98) - 1];
  if (!isFinite(ymin) || !isFinite(ymax) || ymin === ymax) { ymin = -5; ymax = 5; }
  const pad = (ymax - ymin) * 0.15 + 0.5; ymin -= pad; ymax += pad;
  if (ymin > 0) ymin = Math.min(0, ymin); if (ymax < 0) ymax = Math.max(0, ymax);
  const cv = $('fn-canvas'), ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height, L = 56, R = 16, T = 16, B = 40;
  const X = x => L + (x - xmin) / (xmax - xmin) * (W - L - R);
  const Y = y => T + (ymax - y) / (ymax - ymin) * (H - T - B);
  ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.font = '15px sans-serif'; ctx.fillStyle = '#6b6450'; ctx.strokeStyle = '#e8e0c8'; ctx.lineWidth = 1;
  const stepX = Math.pow(10, Math.floor(Math.log10(xmax - xmin))) / 2;
  for (let x = Math.ceil(xmin / stepX) * stepX; x <= xmax; x += stepX) {
    ctx.beginPath(); ctx.moveTo(X(x), T); ctx.lineTo(X(x), H - B); ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillText(fmtNum(x), X(x), H - B + 20);
  }
  const stepY = Math.pow(10, Math.floor(Math.log10(ymax - ymin))) / 2;
  for (let y = Math.ceil(ymin / stepY) * stepY; y <= ymax; y += stepY) {
    ctx.beginPath(); ctx.moveTo(L, Y(y)); ctx.lineTo(W - R, Y(y)); ctx.stroke();
    ctx.textAlign = 'right'; ctx.fillText(fmtNum(y), L - 6, Y(y) + 5);
  }
  ctx.strokeStyle = '#8a8474'; ctx.lineWidth = 1.6;
  if (ymin < 0 && ymax > 0) { ctx.beginPath(); ctx.moveTo(L, Y(0)); ctx.lineTo(W - R, Y(0)); ctx.stroke(); }
  if (xmin < 0 && xmax > 0) { ctx.beginPath(); ctx.moveTo(X(0), T); ctx.lineTo(X(0), H - B); ctx.stroke(); }
  function plot(fn, color, width, dashed) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dashed || []);
    ctx.beginPath(); let pen = false;
    for (let i = 0; i <= 900; i++) {
      const x = xmin + (xmax - xmin) * i / 900, y = fn(x);
      if (!isFinite(y) || y < ymin - (ymax - ymin) || y > ymax + (ymax - ymin)) { pen = false; continue; }
      const px = X(x), py = Y(Math.max(ymin, Math.min(ymax, y)));
      if (!pen) { ctx.moveTo(px, py); pen = true; } else ctx.lineTo(px, py);
    }
    ctx.stroke(); ctx.setLineDash([]);
  }
  plot(f, '#1447b8', 3);
  if (g) plot(g, '#d2691e', 3);
  if (showDeriv) plot(x => derivAt(f, x), '#b8860b', 2.4, [8, 6]);
  ctx.font = 'bold 17px sans-serif'; ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,.88)';
  const legendRows = 1 + (g ? 1 : 0) + (showDeriv ? 1 : 0);
  ctx.fillRect(W - R - 76, T + 4, 68, legendRows * 22 + 8);
  ctx.fillStyle = '#1447b8'; ctx.fillText('f(x)', W - R - 66, T + 24);
  let ly = T + 46;
  if (g) { ctx.fillStyle = '#d2691e'; ctx.fillText('g(x)', W - R - 66, ly); ly += 22; }
  if (showDeriv) { ctx.fillStyle = '#b8860b'; ctx.fillText("f'(x)", W - R - 66, ly); }
  // النتائج
  const roots = findRoots(f, xmin, xmax);
  const extrema = findRoots(x => derivAt(f, x), xmin, xmax)
    .filter(x => isFinite(f(x)))
    .map(x => `${fmtNum(x)} (${derivAt(f, x - 1e-4) > 0 ? 'قصوى' : 'دنيا'}، f=${fmtNum(f(x))})`);
  const results = [
    [`قيمة f عند x = ${fmtNum(x0)}`, fmtNum(f(x0))],
    [`المشتقة f′ عند x = ${fmtNum(x0)}`, fmtNum(derivAt(f, x0))],
    [`التكامل من ${fmtNum(xmin)} إلى ${fmtNum(xmax)}`, fmtNum(integral(f, xmin, xmax))],
    ['الجذور في المجال', roots.length ? roots.map(fmtNum).join(' ، ') : 'لا جذور في هذا المجال'],
    ['القيم القصوى والدنيا المحلية', extrema.length ? extrema.join(' ؛ ') : 'لا توجد في هذا المجال']
  ];
  if (g) {
    const inter = findRoots(x => f(x) - g(x), xmin, xmax);
    results.push(['نقاط تقاطع f وg', inter.length
      ? inter.map(x => `(${fmtNum(x)} ، ${fmtNum(f(x))})`).join(' ؛ ') : 'لا تقاطع في هذا المجال']);
    results.push([`قيمة g عند x = ${fmtNum(x0)}`, fmtNum(g(x0))]);
  }
  $('fn-results').innerHTML = results.map(([k, v]) =>
    `<div class="result"><b>${esc(k)}:</b> <span class="val">${esc(v)}</span></div>`).join('');
  // جدول القيم
  const rows = [];
  for (let i = 0; i <= 10; i++) {
    const x = xmin + (xmax - xmin) * i / 10;
    rows.push(`<tr><td>${fmtNum(x)}</td><td>${fmtNum(f(x))}</td>${g ? `<td>${fmtNum(g(x))}</td>` : ''}<td>${fmtNum(derivAt(f, x))}</td></tr>`);
  }
  $('fn-table').innerHTML = `<tr><th>x</th><th>f(x)</th>${g ? '<th>g(x)</th>' : ''}<th>f′(x)</th></tr>` + rows.join('');
}

/* ---------- تعبئة الصك البريدي: المبلغ بالحروف (من برنامج الهاتف نفسه) ---------- */
const AR_ONES = ['','واحد','اثنان','ثلاثة','أربعة','خمسة','ستة','سبعة','ثمانية','تسعة'];
const AR_TEENS = ['عشرة','أحد عشر','اثنا عشر','ثلاثة عشر','أربعة عشر','خمسة عشر','ستة عشر','سبعة عشر','ثمانية عشر','تسعة عشر'];
const AR_TENS = ['','','عشرون','ثلاثون','أربعون','خمسون','ستون','سبعون','ثمانون','تسعون'];
const AR_HUNDREDS = ['','مائة','مائتان','ثلاثمائة','أربعمائة','خمسمائة','ستمائة','سبعمائة','ثمانمائة','تسعمائة'];
function arBelow100(n) {
  if (n < 10) return AR_ONES[n];
  if (n < 20) return AR_TEENS[n - 10];
  const t = Math.floor(n / 10), u = n % 10;
  return u === 0 ? AR_TENS[t] : AR_ONES[u] + ' و' + AR_TENS[t];
}
function arBelow1000(n) {
  const h = Math.floor(n / 100), r = n % 100;
  if (h === 0) return arBelow100(r);
  return r === 0 ? AR_HUNDREDS[h] : AR_HUNDREDS[h] + ' و' + arBelow100(r);
}
function arScale(g, f) {
  if (g === 1) return f[0];
  if (g === 2) return f[1];
  const r = g % 100;
  if (r === 1) { const w = arBelow1000(g); return w.slice(0, w.length - 'واحد'.length) + f[0]; }
  if (r === 2) { const w = arBelow1000(g); return w.slice(0, w.length - 'اثنان'.length) + f[1]; }
  if (r >= 3 && r <= 10) return arBelow1000(g) + ' ' + f[2];
  if (r >= 11 && r <= 99) return arBelow1000(g) + ' ' + f[3];
  let w = arBelow1000(g);
  if (w.endsWith('ان')) w = w.slice(0, -1);
  return w + ' ' + f[0];
}
function arNumber(n) {
  if (n === 0) return 'صفر';
  const scales = [['مليار','ملياران','مليارات','مليارًا'],['مليون','مليونان','ملايين','مليونًا'],['ألف','ألفان','آلاف','ألفًا']];
  const divisors = [1e9, 1e6, 1e3];
  let out = '', rest = n;
  for (let i = 0; i < 3; i++) {
    const g = Math.floor(rest / divisors[i]); rest %= divisors[i];
    if (g > 0) { if (out) out += ' و'; out += arScale(g, scales[i]); }
  }
  if (rest > 0) { if (out) out += ' و'; out += arBelow1000(rest); }
  return out;
}
function arCurrency(n, one, two, few, acc) {
  if (n === 0) return 'صفر ' + one;
  if (n === 1) return one + ' واحد';
  if (n === 2) return two;
  const r = n % 100;
  if (r === 1) { const w = arNumber(n); return w.slice(0, w.length - 'واحد'.length) + one + ' واحد'; }
  if (r === 2) { const w = arNumber(n); return w.slice(0, w.length - 'اثنان'.length) + two; }
  if (r >= 3 && r <= 10) return arNumber(n) + ' ' + few;
  if (r >= 11 && r <= 99) return arNumber(n) + ' ' + acc;
  let w = arNumber(n);
  if (w.endsWith('ان')) w = w.slice(0, -1);
  return w + ' ' + one;
}
function amountToArabic(totalCentimes) {
  const d = Math.floor(totalCentimes / 100), c = totalCentimes % 100;
  const dinarPart = (d === 0 && c > 0) ? null
    : arCurrency(d, 'دينار جزائري', 'ديناران جزائريان', 'دنانير جزائرية', 'دينارًا جزائريًا');
  let centPart = null;
  if (c > 0) {
    if (c === 1) centPart = 'سنتيم واحد';
    else if (c === 2) centPart = 'سنتيمان';
    else if (c <= 10) centPart = arBelow100(c) + ' سنتيمات';
    else centPart = arBelow100(c) + ' سنتيمًا';
  }
  if (!dinarPart) return centPart;
  return centPart ? dinarPart + ' و' + centPart : dinarPart;
}
const centimesToArabic = n => arCurrency(n, 'سنتيم', 'سنتيمان', 'سنتيمات', 'سنتيمًا');
const FR_ONES = ['','un','deux','trois','quatre','cinq','six','sept','huit','neuf','dix','onze','douze','treize','quatorze','quinze','seize','dix-sept','dix-huit','dix-neuf'];
const FR_TENS = ['','','vingt','trente','quarante','cinquante','soixante'];
function frBelow100(n, terminal) {
  if (n < 20) return FR_ONES[n];
  const t = Math.floor(n / 10), u = n % 10;
  if (t <= 6) {
    if (u === 0) return FR_TENS[t];
    if (u === 1) return FR_TENS[t] + ' et un';
    return FR_TENS[t] + '-' + FR_ONES[u];
  }
  if (t === 7) return u === 1 ? 'soixante et onze' : 'soixante-' + FR_ONES[10 + u];
  if (t === 8) {
    if (u === 0) return terminal ? 'quatre-vingts' : 'quatre-vingt';
    return 'quatre-vingt-' + FR_ONES[u];
  }
  return 'quatre-vingt-' + FR_ONES[10 + u];
}
function frBelow1000(n, terminal) {
  const h = Math.floor(n / 100), r = n % 100;
  let out = '';
  if (h > 0) {
    if (h > 1) out += FR_ONES[h] + ' ';
    out += 'cent';
    if (h > 1 && r === 0 && terminal) out += 's';
  }
  if (r > 0) { if (out) out += ' '; out += frBelow100(r, terminal); }
  return out;
}
function frNumber(n) {
  if (n === 0) return 'zéro';
  const milliards = Math.floor(n / 1e9), millions = Math.floor(n / 1e6) % 1000,
        mille = Math.floor(n / 1e3) % 1000, rest = n % 1000;
  let out = '';
  const add = s => { if (out) out += ' '; out += s; };
  if (milliards > 0) add(frBelow1000(milliards, true) + (milliards === 1 ? ' milliard' : ' milliards'));
  if (millions > 0) add(frBelow1000(millions, true) + (millions === 1 ? ' million' : ' millions'));
  if (mille > 0) add((mille > 1 ? frBelow1000(mille, false) + ' ' : '') + 'mille');
  if (rest > 0) add(frBelow1000(rest, true));
  return out;
}
function amountToFrench(totalCentimes) {
  const d = Math.floor(totalCentimes / 100), c = totalCentimes % 100;
  let dinarPart = null;
  if (d > 0 || c === 0) {
    const noun = d <= 1 ? 'dinar algérien' : 'dinars algériens';
    const de = (d >= 1e6 && d % 1e6 === 0) ? ' de ' : ' ';
    dinarPart = frNumber(d) + de + noun;
  }
  const centPart = c > 0 ? frBelow100(c, true) + (c === 1 ? ' centime' : ' centimes') : null;
  const result = !dinarPart ? centPart : (!centPart ? dinarPart : dinarPart + ' et ' + centPart);
  return result.charAt(0).toUpperCase() + result.slice(1);
}
function groupNum(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
function formatAmount(totalCentimes) {
  return groupNum(Math.floor(totalCentimes / 100)) + ',' + String(totalCentimes % 100).padStart(2, '0');
}
let chequeUnit = 'dinar', chequeLang = 'ar';
function parseChequeAmount() {
  let s = $('ch-amount').value.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).trim();
  if (!s) return null;
  if (chequeUnit === 'centime') {
    s = s.replace(/[\s',.]/g, '');
    if (!/^\d+$/.test(s)) return NaN;
    return Number(s);
  }
  s = s.replace(/[\s']/g, '');
  const dot = s.lastIndexOf('.'), comma = s.lastIndexOf(',');
  if (dot >= 0 && comma >= 0) {
    s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (comma >= 0) {
    const after = s.slice(comma + 1);
    s = (s.indexOf(',') === comma && after.length <= 2) ? s.replace(',', '.') : s.replace(/,/g, '');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
  const [ip, fp = ''] = s.split('.');
  return Number(ip) * 100 + Number((fp + '00').slice(0, 2));
}
function updateCheque() {
  const total = parseChequeAmount();
  const err = $('ch-error');
  const valid = total !== null && isFinite(total) && total <= 99999999999999;
  err.hidden = !(total !== null && !valid);
  if (total !== null && !valid) err.textContent = 'المبلغ غير صحيح أو أكبر من الحد الأقصى.';
  const ar = valid ? amountToArabic(total) : '';
  const fr = valid ? amountToFrench(total) : '';
  $('ch-words-ar').textContent = ar ? 'بالعربية: ' + ar : '';
  $('ch-words-fr').textContent = fr ? 'En français : ' + fr : '';
  const num = v => `<span dir="ltr" style="unicode-bidi:embed">${v}</span>`;
  $('ch-equiv').innerHTML = !valid ? '' : (chequeUnit === 'centime'
    ? `${num(groupNum(total))} سنتيم = ${num(formatAmount(total))} دينار — وبالحروف: ${centimesToArabic(total)}`
    : `${num(formatAmount(total))} دينار = ${num(groupNum(total))} سنتيم`);
  $('ch-sheet-num').textContent = valid ? formatAmount(total) + ' DA' : '';
  $('ch-sheet-words').textContent = chequeLang === 'ar' ? ar : fr;
  $('ch-sheet-words').dir = chequeLang === 'ar' ? 'rtl' : 'ltr';
  $('ch-sheet-payee').textContent = $('ch-payee').value;
  $('ch-sheet-place').textContent = $('ch-place').value;
  const dv = $('ch-date').value;
  $('ch-sheet-date').textContent = dv ? dv.split('-').reverse().join('/') : '';
}
function initCheque() {
  $('ch-date').value = algiersNow().date;
  ['ch-payee', 'ch-place', 'ch-date', 'ch-amount'].forEach(id =>
    $(id).addEventListener('input', updateCheque));
  const setUnit = u => {
    chequeUnit = u;
    $('ch-unit-dinar').classList.toggle('active', u === 'dinar');
    $('ch-unit-centime').classList.toggle('active', u === 'centime');
    $('ch-amount').placeholder = u === 'dinar' ? '1500.50' : '150000';
    updateCheque();
  };
  $('ch-unit-dinar').addEventListener('click', () => setUnit('dinar'));
  $('ch-unit-centime').addEventListener('click', () => setUnit('centime'));
  const setLang = l => {
    chequeLang = l;
    $('ch-lang-ar').classList.toggle('active', l === 'ar');
    $('ch-lang-fr').classList.toggle('active', l === 'fr');
    updateCheque();
  };
  $('ch-lang-ar').addEventListener('click', () => setLang('ar'));
  $('ch-lang-fr').addEventListener('click', () => setLang('fr'));
  $('ch-print-full').addEventListener('click', () => { document.body.classList.remove('print-fill'); window.print(); });
  $('ch-print-fill').addEventListener('click', () => { document.body.classList.add('print-fill'); window.print(); });
  updateCheque();
}

/* ---------- مكتبتي الإسلامية ---------- */
let mkBook = null, mkIndex = -1, mkFont = Number(localStorage.getItem('web-mk-font') || 27);
const normalizeAr = s => s.replace(/[ً-ٰٟـ]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي');
async function loadBooks() {
  try {
    const books = await (await fetch('maktabati/index.json')).json();
    $('mk-books').innerHTML = books.map(b =>
      `<button class="book" style="--c:${b.color}" data-book="${b.id}">
         <h3>${esc(b.title)}</h3><div class="author">${esc(b.author)}</div>
         <div class="count">${b.count} ${esc({'الحديث':'حديثًا','القسم':'قسمًا','الباب':'بابًا'}[b.unit] || b.unit)}</div></button>`).join('');
    document.querySelectorAll('[data-book]').forEach(btn =>
      btn.addEventListener('click', () => openBook(btn.dataset.book)));
  } catch (e) {
    $('mk-books').innerHTML = '<p class="error">تعذر تحميل قائمة الكتب، تحقق من اتصالك ثم أعد فتح الصفحة.</p>';
  }
}
async function openBook(id) {
  $('mk-sections').innerHTML = '<p class="muted center">جارٍ تحميل الكتاب…</p>';
  $('mk-books').hidden = true; $('mk-book').hidden = false; $('mk-reader').hidden = true;
  try {
    mkBook = await (await fetch('maktabati/' + id + '.json')).json();
  } catch (e) {
    $('mk-sections').innerHTML = '<p class="error">تعذر تحميل الكتاب، تحقق من اتصالك.</p>';
    return;
  }
  $('mk-book-title').textContent = mkBook.title;
  $('mk-book-author').textContent = mkBook.author;
  $('mk-search').value = '';
  renderSections('');
  const last = Number(localStorage.getItem('web-mk-last-' + id));
  if (Number.isInteger(last) && mkBook.sections[last]) openSection(last, false);
  window.scrollTo(0, 0);
}
function renderSections(query) {
  const q = normalizeAr(query.trim());
  const matches = [];
  mkBook.sections.forEach((s, i) => {
    if (!q || normalizeAr(s.t + ' ' + s.x).includes(q)) matches.push(i);
  });
  const shown = matches.slice(0, 400);
  $('mk-sections').innerHTML =
    (matches.length > shown.length
      ? `<p class="muted center">يظهر أول ${shown.length} من ${matches.length} — ابحث لتضييق النتائج</p>` : '') +
    (matches.length === 0 ? '<p class="muted center">لا نتائج لهذا البحث في الكتاب</p>' : '') +
    shown.map(i => `<button class="section-btn${i === mkIndex ? ' active' : ''}" data-sec="${i}">${i + 1}. ${esc(mkBook.sections[i].t)}</button>`).join('');
  document.querySelectorAll('[data-sec]').forEach(btn =>
    btn.addEventListener('click', () => openSection(Number(btn.dataset.sec), true)));
}
function openSection(i, scroll) {
  if (!mkBook || !mkBook.sections[i]) return;
  mkIndex = i;
  const s = mkBook.sections[i];
  $('mk-reader').hidden = false;
  $('mk-reader-title').textContent = s.t;
  $('mk-reader-desc').textContent = s.d || '';
  $('mk-reader-text').textContent = s.x;
  $('mk-reader-text').style.setProperty('--reader-size', mkFont + 'px');
  $('mk-prev').disabled = i === 0;
  $('mk-next').disabled = i === mkBook.sections.length - 1;
  localStorage.setItem('web-mk-last-' + mkBook.id, String(i));
  document.querySelectorAll('[data-sec]').forEach(b =>
    b.classList.toggle('active', Number(b.dataset.sec) === i));
  if (scroll) $('mk-reader').scrollIntoView({behavior: 'smooth'});
}
function initMaktabati() {
  $('mk-back').addEventListener('click', () => {
    if (!mkLoaded) { mkLoaded = true; loadBooks(); }
    $('mk-book').hidden = true; $('mk-books').hidden = false; mkBook = null; mkIndex = -1;
    window.scrollTo(0, 0);
  });
  let timer;
  $('mk-search').addEventListener('input', e => {
    clearTimeout(timer);
    timer = setTimeout(() => { if (mkBook) renderSections(e.target.value); }, 250);
  });
  const setFont = d => {
    mkFont = Math.max(20, Math.min(40, mkFont + d));
    localStorage.setItem('web-mk-font', String(mkFont));
    $('mk-reader-text').style.setProperty('--reader-size', mkFont + 'px');
  };
  $('mk-font-plus').addEventListener('click', () => setFont(2));
  $('mk-font-minus').addEventListener('click', () => setFont(-2));
  $('mk-prev').addEventListener('click', () => openSection(mkIndex - 1, true));
  $('mk-next').addEventListener('click', () => openSection(mkIndex + 1, true));
  $('mk-copy').addEventListener('click', async () => {
    const s = mkBook.sections[mkIndex];
    try {
      await navigator.clipboard.writeText(s.t + '\n\n' + s.x + (s.d ? '\n\n' + s.d : ''));
      $('mk-copy').textContent = 'نُسخ ✓';
    } catch (e) { $('mk-copy').textContent = 'تعذر النسخ'; }
    setTimeout(() => { $('mk-copy').textContent = 'نسخ النص'; }, 1800);
  });
}

/* ---------- البدء ---------- */
renderCards();
initPrayer();
initCheque();
initMaktabati();
$('fn-draw').addEventListener('click', drawFunctions);
['fn-f', 'fn-g'].forEach(id => $(id).addEventListener('keydown', e => {
  if (e.key === 'Enter') drawFunctions();
}));
['fn-deriv', 'fn-xmin', 'fn-xmax', 'fn-x0'].forEach(id =>
  $(id).addEventListener('change', drawFunctions));
route();
