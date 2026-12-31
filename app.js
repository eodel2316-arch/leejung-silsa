// 이정그룹 월말 실사 입력 화면 (PC·휴대폰 공용)
// 매장은 수량을 넣는다(고기는 작업 전·후 kg, 등심·안심은 상자별). 금액·매출원가·원가율은 매장 엑셀의 수식 그대로 화면에서 바로 계산해 보여 준다.
(function () {
  'use strict';
  const CFG = window.APP_CONFIG, DEMO = !CFG.API_URL, $app = document.getElementById('app'), Calc = window.Calc;
  const APP_V = 3;   // 화면 판 번호: 저장소는 이보다 새 판의 양식을 내주지 않고 새로 고침을 안내한다(옛 화면이 새 양식을 잘못 다루지 않게). 3 = 탭 4묶음·회차 3개(2026-12-03)
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS = { get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }, del(k) { try { localStorage.removeItem(k); } catch (e) {} } };
  const won = v => typeof v === 'number' ? Math.round(v).toLocaleString('ko-KR') : (v == null || v === '' || Calc.isErr(v) ? '–' : String(v));
  const pct = v => typeof v === 'number' ? (v * 100).toFixed(1) + '%' : '–';
  const qty = v => typeof v === 'number' ? v.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) : '';
  const nv = v => v == null ? '' : String(v);

  // 화면의 매장 이름은 세 앱이 같게 config.js 것으로(12-29). 저장소·받은 엑셀의 이름은 그대로 둠(PC 도구가 그 이름으로 찾음)
  const stName = (id, n) => (CFG.STORES.find(s => s.id === id) || {}).name || n;

  // ---------- 상태 ----------
  const S = { ses: null, sid: null, sname: '', month: '', round: '', form: null, data: {}, status: '', savedAt: '', submittedAt: '', name: '', view: 'login', pane: 'home', tab: 0, q: '', onlyEmpty: false, dirty: false, saving: false, saveMsg: '', err: '', hqRows: null, hq: null, hqChecked: 0, hubAll: false, base: {}, rev: 0 };
  // 회차 (2026-12-03 사용자: "15일 1차, 말일-2 2차, 말일 최종 세번이야" → 2026-12-21 「15일자는 빼」: 1차(15일) 버튼을 없앰.
  //   남은 두 회차의 이름(2차·최종)은 그대로 둔다 — 저장소·PC 받기·원가 프로그램이 이 이름으로 줄과 파일을 찾는다)
  const ROUNDS = [['2차', '말일 이틀 전'], ['최종', '말일']];
  const rName = r => r === '2차' ? '1차' : r;   // 2026-12-30 과장님: 화면에는 「1차」로 보인다. 저장 이름은 '2차' 그대로(저장소·PC 받기·원가 프로그램이 이 이름으로 찾음)
  (function initPeriod() {
    const d = new Date(), day = d.getDate(), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    let y = d.getFullYear(), m = d.getMonth() + 1, round = '최종';
    if (day <= 7) { m--; if (!m) { m = 12; y--; } }           // 월초에는 지난달 최종 실사를 넣는 중
    else if (day < last) round = '2차';                         // 말일 이틀 전 실사
    S.month = y + '-' + String(m).padStart(2, '0'); S.round = round;
  })();
  const nextYm = ym => { let y = +ym.slice(0, 4), m = +ym.slice(5) + 1; if (m > 12) { m = 1; y++; } return y + '-' + String(m).padStart(2, '0'); };
  const periodText = () => S.month.replace('-', '년 ').replace(/ 0/, ' ') + '월 ' + rName(S.round);

  // ---------- 저장소 연결 ----------
  async function call(req) {
    if (DEMO) return demo(req);
    const res = await fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ token: S.ses && S.ses.token, v: APP_V }, req)) });
    const out = await res.json();
    if (!out.ok) { const e = new Error(out.error || '요청에 실패했습니다.'); e.code = out.code; throw e; }
    return out;
  }
  function demo(req) { // 시험 모드: 이 기기에만 저장
    const key = () => 'silsa.demo.' + [req.month, req.round, req.storeId || (S.ses && S.ses.storeId)].join('|');
    if (req.action === 'login') {
      if (req.storeId === 'HQ') { if (req.pw !== '1234') throw new Error('비밀번호가 맞지 않습니다.'); return { role: 'hq', storeId: null, name: '본사', stores: CFG.STORES, token: 'demo', days: 1 }; }
      if (req.pw !== '0000') throw new Error('비밀번호가 맞지 않습니다.');
      return { role: 'store', storeId: req.storeId, name: (CFG.STORES.find(s => s.id === req.storeId) || {}).name, token: 'demo', days: 1 };
    }
    if (req.action === 'form') { const f = window.FORMS && window.FORMS[req.storeId || S.ses.storeId]; if (!f) throw new Error('이 매장의 실사 양식이 없습니다.'); return { form: f }; }
    if (req.action === 'load') { const o = LS.get(key()) || { data: {}, status: '', savedAt: '', submittedAt: '', name: '' }; o.hq = LS.get(key().replace('silsa.demo.', 'silsa.demo.hq.')) || null; return o; }
    if (req.action === 'save') { const prev = LS.get(key()) || {}, t = new Date().toLocaleString('sv-SE'); const o = { data: req.data, status: req.submit ? '제출' : (prev.status === '제출' || prev.status === '제출 후 수정 중' ? '제출 후 수정 중' : '작성 중'), savedAt: t, submittedAt: req.submit ? t : (prev.submittedAt || ''), name: req.name || '', count: req.count, sum: req.sum || {} }; LS.set(key(), o); return o; }
    if (req.action === 'status') return { rows: CFG.STORES.map(s => { const o = LS.get('silsa.demo.' + [req.month, req.round, s.id].join('|')) || {}; return { id: s.id, name: s.name, status: o.status || '', count: o.count || '', savedAt: o.savedAt || '', submittedAt: o.submittedAt || '', by: o.name || '', sum: o.sum || {}, hqAt: (LS.get('silsa.demo.hq.' + [req.month, req.round, s.id].join('|')) || {}).at || '' }; }) };
    throw new Error('알 수 없는 요청');
  }

  // ---------- 세션 ----------
  function loadSession() { const s = LS.get('silsa.session') || (function () { try { return JSON.parse(sessionStorage.getItem('silsa.session') || 'null'); } catch (e) { return null; } })(); if (s && s.exp > Date.now()) return s; return null; }
  function setSession(s, remember) { LS.del('silsa.session'); try { sessionStorage.removeItem('silsa.session'); } catch (e) {} if (s) { if (remember === false) { try { sessionStorage.setItem('silsa.session', JSON.stringify(s)); } catch (e) {} } else LS.set('silsa.session', s); } S.ses = s; }

  // ---------- 입력값·계산 ----------
  // 입력값 이름: 매장 엑셀 시트의 줄은 '시트순번:행', 허브패스 공통 목록은 'h:품목코드'(목록이 바뀌어도 값이 따라가게)
  const key = (si, r) => r && typeof r === 'object' ? (r.code ? 'h:' + r.code : si + ':' + r.r) : si + ':' + r;
  let ROWS = {};   // 입력값 이름 → { si, r }
  const draftKey = () => 'silsa.draft.' + [S.month, S.round, S.sid].join('|');
  const num = (v, neg) => { if (v == null) return null; const t = String(v).replace(/,/g, '').trim(); if (t === '') return null; const n = Number(t); return isFinite(n) && (neg || n >= 0) ? n : NaN; };
  function filled(row, e) { // 이 줄을 셌는가
    if (!e) return false;
    if (row.type === 'q') return e.q != null;
    if (row.type === 'ab') return e.a != null || e.b != null;
    return !!e.z || (e.boxes || []).some(b => b.a != null || b.b != null);
  }
  function counts(si) {
    if (si == null && VIEW.length) { let all = 0, done = 0; VIEW.forEach((g, i) => { const c = gcounts(i); all += c.all; done += c.done; }); return { all, done }; }   // 탭 묶음 기준(안 보이는 줄은 빼고)
    let all = 0, done = 0;
    S.form.sheets.forEach((s, i) => { if (si != null && i !== si) return; s.rows.forEach(r => { const f = filled(r, S.data[key(i, r)]); if (s.hub && !r.mine && !f) return; all++; if (f) done++; }); });   // 공통 목록은 우리 매장이 산 품목(과 넣은 품목)만 센다
    return { all, done };
  }
  // 엑셀 수식 계산기에 입력칸 값을 이어 준다
  let ENG = null, IN = {};
  // 양식이 바로 앞 달 엑셀이면 그 엑셀의 당월 재고를 참고로 보여 준다(1차 실사 값일 수 있어 자동으로 넣지는 않는다)
  const prevDefault = () => { const f = S.form; return f && f.month.prev && f.ym && f.stockV != null && nextYm(f.ym) === S.month ? Math.round(f.stockV) : null; };
  function mval(c) { const e = S.data['m:' + c]; return e && e.q != null ? e.q : null; }
  function buildCalc() {
    IN = {}; ROWS = {};
    Calc.addHub(S.form.model, S.form.sheets);
    S.form.sheets.forEach((s, i) => s.rows.forEach(r => {
      const k = key(i, r), get = f => () => { const e = S.data[k]; return e && e[f] != null ? e[f] : null; };
      ROWS[k] = { si: i, r: r };
      if (r.type === 'q') IN[i + '!' + r.cells.q] = get('q');
      else if (r.type === 'ab') { if (r.cells.a) IN[i + '!' + r.cells.a] = get('a'); if (r.cells.b) IN[i + '!' + r.cells.b] = get('b'); }
      else r.cells.forEach((c, j) => { const bx = f => () => { const e = S.data[k], b = e && e.boxes && e.boxes[j]; return b && b[f] != null ? b[f] : null; }; IN[i + '!' + c.a] = bx('a'); IN[i + '!' + c.b] = bx('b'); if (c.p) IN[i + '!' + c.p] = bx('p'); });
    }));
    S.form.month.rows.forEach(x => { if (x.k === 'in') IN['M!' + x.c] = () => mval(x.c); });
    ENG = new Calc.Engine(S.form.model, k => IN[k] ? IN[k]() : null);
  }
  const V = k => ENG.val(k);
  const rowAmt = (i, r) => V(i + '!' + S.form.sheets[i].cols.amt + r.r);
  const rowQty = (i, r) => V(i + '!' + S.form.sheets[i].cols.qty + r.r);
  const sheetAmt = i => { const s = S.form.sheets[i]; if (s.totalCell) return V(i + '!' + s.totalCell); return s.rows.reduce((t, r) => { const v = rowAmt(i, r); return t + (typeof v === 'number' ? v : 0); }, 0); };
  const mrow = re => S.form.month.rows.find(x => re.test((x.b || x.a).replace(/\s+/g, '')));
  function keyFigures() { // 위쪽 요약에 쓸 줄: 원가율·매출원가·매출·당월 매입·당월 재고
    const M = S.form.month, rates = M.rows.filter(x => x.k === 'calc' && x.pct);
    return { rate: rates[0], rate2: rates[1], cogs: mrow(/^매출원가$/), sales: mrow(/^매출$/), buy: mrow(/당월매입금액/), prev: mrow(/전월재고금액/), stock: M.rows.find(x => x.c === M.stock) };
  }

  // 본사(이정원가산출 프로그램)가 올린 값이 있으면 그 값으로 원가를 계산한다:
  //   매출원가 = 전월 재고(기초재고) + 매입 − 당월 재고(매장 실사) − 의제매입세액공제,  원가율 = 매출원가 ÷ 매출
  function hqCalc() {
    const h = S.hq; if (!h || !S.form) return null;
    const n = v => typeof v === 'number' && isFinite(v) ? v : 0, sv = V('M!' + S.form.month.stock), stock = typeof sv === 'number' ? sv : 0;
    const sales = n(h.sales), disc = n(h.discount), cogs = n(h.open) + n(h.purch) - stock - n(h.deemed);
    return { stock, sales, disc, open: n(h.open), purch: n(h.purch), deemed: n(h.deemed), cogs, rate: sales > 0 ? cogs / sales : null, rate2: sales + disc > 0 ? cogs / (sales + disc) : null };
  }
  const asOfText = a => /^\d{4}-\d{2}-\d{2}$/.test(a || '') ? +a.slice(5, 7) + '월 ' + +a.slice(8) + '일' : '';

  // ---------- 음주류: 전월 재고·당월 입고·판매량 → 표준 재고·오차 (2026-12-09 사용자 "음주류에는 엑셀파일처럼 전월재고 당월입고 오차가표기되게하고") ----------
  // 사무실 PC(tools/sync.js liq)가 저장소에 올린 값: S.liq.rows[입력값 이름] = [전월 재고, 당월 입고(만두유통 원장), 판매량(오케이포스)].
  // 표준 재고 = 전월 + 입고 − 판매, 오차 = 실사 − 표준 재고 (매장 엑셀 음주류 시트와 같은 식). 셋 중 하나라도 모르면(만두유통 외 거래처의 입고, 생맥주 판매) 오차를 내지 않는다.
  const r2 = v => Math.round(v * 100) / 100;
  // 엑셀처럼 보이는 값: 계산값을 유효숫자 15자리로 맞춘 뒤 소수 둘째 자리에서 반올림(0.5는 0에서 먼 쪽). 음주류 표준 재고·오차가 엑셀 화면과 같게
  const xr2 = v => { const a = Math.abs(v), t = a.toPrecision(15), r = /e/.test(t) ? Math.round(a * 100) / 100 : Number(Math.round(Number(t + 'e2')) + 'e-2'); return v < 0 && r ? -r : r; };
  const qty3 = v => typeof v === 'number' ? v.toLocaleString('ko-KR', { maximumFractionDigits: 3 }) : '';
  function liqOf(k) {
    const L = S.liq, v = L && L.rows && L.rows[k]; if (!v) return null;
    // nostd: 매장 엑셀에서 표준 재고를 손으로 적는 줄(오차 안 냄). conv: [잔 수, 1통(1병) 잔 수, 다른 줄이면 포스 이름] — 생맥주·가쿠빈은 엑셀 수식처럼 잔을 나눈 값이 판매
    const p = v[0], i = v[1], s = v[2], nostd = !!(L.nostd && L.nostd[k]), t = !nostd && p != null && i != null && s != null ? p + i - s : null, std = t == null ? null : xr2(t);
    const e = S.data[k], cnt = e && e.q != null && isFinite(e.q) ? e.q : null;
    return { p, i, s, std, cnt, diff: t != null && cnt != null ? xr2(cnt - t) : null, dr: t != null && cnt != null ? cnt - t : null, cups: (L.draft && L.draft[k]) || null, conv: (L.conv && L.conv[k]) || null, nostd };
  }
  const lqNum = v => v == null ? '–' : qty(v);
  const lqDiff = o => { const d = o && o.diff; return '<i>오차</i><b class="' + (d == null ? '' : d < 0 ? 'neg' : d > 0 ? 'pos' : 'zero') + '">' + (d == null ? '–' : (d > 0 ? '+' : d < 0 ? '−' : '') + qty(Math.abs(d))) + '</b>'; };
  function liqCells(k) {   // 휴대폰: 줄 아래 한 줄 / PC: 표의 칸(전월·입고·판매·표준 재고·오차)
    const o = liqOf(k) || {}, c = (cl, lab, val, tip) => '<span class="' + cl + '"' + (tip ? ' title="' + esc(tip) + '"' : '') + '><i>' + lab + '</i><b>' + val + '</b></span>';
    return '<div class="lq">' + c('c-p', '전월', lqNum(o.p)) +
      c('c-i', '입고', lqNum(o.i), o.i == null && S.liq.inFrom ? '만두유통 외 거래처 품목이라 입고 자료가 없습니다' : '') +
      c('c-s', '판매', o.conv ? qty3(o.s) + '<small class="cv">' + qty(o.conv[0]) + '잔</small>' : o.cups ? qty(o.cups) + '<small>잔</small>' : lqNum(o.s),
        o.conv ? (o.conv[2] ? o.conv[2] + ' ' : '포스 판매 ') + qty(o.conv[0]) + '잔 ÷ ' + qty(o.conv[1]) + '잔 = ' + qty3(o.s) + ' (매장 엑셀 수식과 같은 계산)' : o.cups ? '이 매장 엑셀에는 생맥주 잔을 통으로 바꾸는 식이 없어 오차를 내지 않습니다' : '') +
      c('c-t', '표준', lqNum(o.std), o.nostd ? '이 줄은 매장 엑셀에서도 표준 재고를 손으로 적어 오차를 내지 않습니다' : '') + '<span class="c-d" data-lqd="' + k + '">' + lqDiff(o) + '</span></div>';
  }
  function liqSum(g) {   // 탭의 오차 합계: 오차 금액 = 단가 × 오차(엑셀 오차 금액 열과 같은 식)
    let n = 0, bad = 0, amt = 0;
    (VIEW[g] ? VIEW[g].rows : []).forEach(o => { const x = liqOf(o.k); if (!x || x.diff == null) return; n++; if (x.diff) { bad++; if (typeof o.r.price === 'number') amt += o.r.price * x.dr; } });
    return { n, bad, amt: Math.round(amt) };
  }
  function liqNote() {
    const L = S.liq, d = a => /^\d{4}-\d{2}-\d{2}$/.test(a || '') ? +a.slice(5, 7) + '/' + +a.slice(8) : '';
    if (!L) return '<p class="hqnote wait">전월 재고·당월 입고·판매량은 본사가 올리면 이 탭에 같이 보이고, 실사 수량을 넣으면 오차가 바로 계산됩니다.</p>';
    const pm = /^(\d{4})-(\d{2})/.exec(L.prevFrom || ''), prevT = pm ? +pm[2] + '월 최종 실사' + (/앱/.test(L.prevFrom) ? '(실사 앱)' : '') : '';
    const parts = ['전월 재고 <b>' + (prevT || '없음') + '</b>',
      '입고 <b>' + (L.inFrom ? esc(L.inFrom) + (L.inLast ? ' ' + d(L.inLast) + '까지' : '') : '원장 아직 없음') + '</b>',
      '판매 <b>' + (L.salesFrom ? esc(L.salesFrom) + ' ' + d(L.salesTo) + '까지' : '포스 자료 아직 없음') + '</b>'];
    let warn = '';
    if (!L.inFrom || !L.salesFrom || !L.prevFrom) warn = '<br><span class="warn">전월·입고·판매가 모두 들어와야 표준 재고와 오차가 나옵니다.</span>';
    else if (L.inLast && L.asOf && L.inLast < L.asOf) warn = '<br><span class="warn">원장이 ' + d(L.inLast) + '까지라 그 뒤 입고는 빠져 있습니다(오차가 +로 보일 수 있음).</span>';
    return '<p class="hqnote">' + parts.join(' · ') + (L.at ? ' <small>(' + esc(String(L.at).slice(5, 16)) + ' 올림)</small>' : '') +
      '<br>표준 재고 = 전월 + 입고 − 판매, 오차 = 실사 − 표준 재고 <small>(생맥주는 엑셀처럼 판매 잔 ÷ 1통 잔 수 · 만두유통 외 거래처 품목은 입고 자료가 없어 오차 없음)</small>' + warn + '</p>';
  }
  const rateText = () => { const H = hqCalc(); if (H) return H.rate == null ? '' : pct(H.rate); const F = keyFigures(); return F.rate ? pct(V('M!' + F.rate.c)) : ''; };

  // 저장(2026-12-10 고침): ① 저장하는 동안 넣은 값은 저장이 끝난 뒤 이어서 저장한다(예전에는 응답이 4초보다 늦으면 빠지고 「저장됨」으로 보였다)
  //   ② 바뀐 줄만 보낸다(patch) — 저장소가 지금 값에 얹으므로 두 사람이 같은 매장을 나눠 넣어도 앞사람 값이 지워지지 않는다. 저장소가 돌려준 합친 값으로 다른 사람이 넣은 줄도 보인다
  //   ③ 저장에 실패하면 20초 뒤·인터넷이 다시 이어질 때 저절로 다시 저장한다
  const canon = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, z) => { o[z] = x[z]; return o; }, {}) : x);
  function diffData(from, to) { const set = {}, del = []; Object.keys(to).forEach(k => { if (canon(from[k]) !== canon(to[k])) set[k] = to[k]; }); Object.keys(from).forEach(k => { if (!Object.prototype.hasOwnProperty.call(to, k)) del.push(k); }); return { set, del }; }
  function keepDraft() { LS.set(draftKey(), { data: S.data, name: S.name, t: Date.now(), base: S.base }); }
  function touch() { S.dirty = true; S.rev++; keepDraft(); clearTimeout(touch.tm); touch.tm = setTimeout(() => save(false).catch(() => {}), 4000); paintSave('저장 대기'); }
  function saveLater(ms) { clearTimeout(touch.tm); touch.tm = setTimeout(() => { if (S.dirty && S.form) save(false).catch(() => {}); }, ms); }
  window.addEventListener('online', () => { if (S.dirty && S.form) saveLater(500); });
  function repaintRows(keys) {   // 다른 사람이 넣은 줄만 다시 그린다(지금 넣고 있는 칸은 건드리지 않는다)
    if (!keys.length || S.view !== 'store' || !S.form) return;
    const a = document.activeElement, ak = a && a.closest && a.closest('.item') ? a.closest('.item').dataset.k : null;
    keys.forEach(k => { const o = ROWS[k]; if (!o || k === ak) return; const it = document.querySelector('.item[data-k="' + k + '"]'); if (it) it.outerHTML = rowHtml(o.si, o.r); });
    refresh();
  }
  async function save(submit) {
    if (S.saving) { if (!submit) return; try { await S.saving; } catch (e) {} }
    clearTimeout(touch.tm);
    const body = JSON.parse(JSON.stringify(S.data)), rev = S.rev, fill = {};
    const form0 = S.form, dk0 = draftKey();   // 이 저장을 시작한 화면(월·회차·매장) — 2026-12-31: 저장하는 동안 회차를 바꾸면 늦게 온 답이 옮겨 간 회차의 줄을 지웠다
    if (submit) {
      S.form.sheets.forEach((s, i) => s.rows.forEach(r => { const k = key(i, r), e = body[k]; if (s.hub && !r.mine) return; if (!filled(r, e)) fill[k] = r.type === 'q' ? { q: 0 } : r.type === 'ab' ? { a: 0, b: 0 } : { boxes: [], z: 1 }; })); // 안 넣은 품목은 재고 0 (공통 목록에서 우리 매장이 안 산 품목은 그냥 비워 둔다)
    }
    const P = diffData(S.base || {}, body), full = Object.assign({}, body, fill);   // full: 옛 저장소(바뀐 줄을 모름)는 이것으로 통째로 바꾼다
    paintSave('저장 중…');
    const F = keyFigures(), n = x => { const v = x ? V('M!' + x.c) : null; return typeof v === 'number' && isFinite(v) ? v : null; };
    const H = hqCalc();   // 본사 자료가 있으면 그 기준 요약
    const sum = H ? { stock: H.stock, sales: H.sales || null, cogs: H.cogs, rate: H.rate } : { stock: n(F.stock), sales: n(F.sales), cogs: n(F.cogs), rate: n(F.sales) ? n(F.rate) : null }; // 본사 현황에 보일 요약
    S.saving = call({ action: 'save', month: S.month, round: S.round, storeId: S.sid, data: full, patch: { set: P.set, del: P.del, fill }, submit: !!submit, name: S.name, count: counts().done, sum })
      .then(o => {
        if (S.form !== form0 || draftKey() !== dk0) {   // 그사이 다른 회차·매장으로 옮겼다 → 지금 화면의 값은 건드리지 않는다. 다 저장된 임시 입력만 치운다(더 넣은 값이 있으면 남겨 두었다가 그 회차를 다시 열 때 얹는다)
          const d0 = LS.get(dk0); if (d0 && canon(d0.data) === canon(body)) LS.del(dk0);
          if (S.dirty && S.form) saveLater(600);
          return o;
        }
        const srv = o.data && typeof o.data === 'object' ? o.data : full;   // 저장소에 지금 들어 있는 값(다른 사람이 넣은 줄 포함)
        const mine = diffData(body, S.data), now = JSON.parse(JSON.stringify(srv));   // 저장하는 동안 이 화면에서 더 넣은 값은 그대로 둔다
        Object.keys(mine.set).forEach(k => { now[k] = mine.set[k]; }); mine.del.forEach(k => { delete now[k]; });
        const others = Object.keys(srv).filter(k => canon(srv[k]) !== canon(full[k]) && !mine.set[k]).concat(Object.keys(full).filter(k => !Object.prototype.hasOwnProperty.call(srv, k) && !mine.set[k]));
        S.base = srv; S.data = now; S.status = o.status; S.savedAt = o.savedAt; S.submittedAt = o.submittedAt;
        if (S.rev === rev) { S.dirty = false; LS.del(draftKey()); paintSave('저장됨 ' + String(o.savedAt).slice(11, 16)); }
        else { keepDraft(); paintSave('저장 대기'); saveLater(600); }   // 저장하는 동안 더 넣었다 → 이어서 저장
        if (others.length) { ENG.reset(); repaintRows(others.filter(k => ROWS[k])); }
        return o;
      })
      .catch(e => { paintSave('저장 실패 — 인터넷을 확인하세요'); if (e.code === 'AUTH') { setSession(null); go('login'); } else if (S.dirty) saveLater(20000); throw e; })
      .finally(() => { S.saving = false; });
    return S.saving;
  }
  function paintSave(t) { S.saveMsg = t; const el = document.querySelector('.bar-save'); if (el) el.textContent = t; }
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.dirty && S.form) save(false).catch(() => {}); });
  window.addEventListener('beforeunload', e => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });

  // ---------- 화면 틀 ----------
  function go(view, extra) { Object.assign(S, extra || {}); S.view = view; S.err = ''; render(); window.scrollTo(0, 0); }
  function bar(title, sub, back, right) {
    return '<header class="bar">' + (back ? '<button class="bar-back' + (back === 'back-home' ? ' only-m' : '') + '" data-act="' + back + '" aria-label="뒤로">‹</button>' : '') +
      '<div class="bar-t"><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>' + (right || '') + '</header>' + (DEMO ? '<p class="demo">시험 모드 — 이 기기에만 저장됩니다</p>' : '');
  }
  function render() {
    const v = S.view;
    $app.innerHTML = v === 'login' ? vLogin() : v === 'hq' ? vHq() : vStore();
    if (v === 'store' && S.form) { if (S.tab !== 'm') paintList(); }
  }
  function vLogin() {
    return (DEMO ? '<p class="demo">시험 모드 — 비밀번호: 매장 0000, 본사 1234</p>' : '') + '<main class="login"><div class="rule"></div><h1>월말 실사</h1><p>매장을 고르고 비밀번호를 넣으세요.</p>' +
      '<label class="fld"><span>매장</span><select id="lg-store"><option value="">매장 선택</option>' + CFG.STORES.map(s => '<option value="' + s.id + '">' + esc(s.name) + '</option>').join('') + '<option value="HQ">본사(운영지원팀)</option></select></label>' +
      '<label class="fld"><span>비밀번호</span><input id="lg-pw" type="password" inputmode="numeric" autocomplete="current-password"></label>' +
      '<label class="chk"><input id="lg-keep" type="checkbox" checked> 이 기기에서 로그인 유지</label>' +
      '<button class="btn btn-main" data-act="login">로그인</button><p class="err" id="lg-err">' + esc(S.err) + '</p></main>';
  }
  function periodBox() {
    return '<div class="period"><label><span>실사 월</span><input type="month" id="pd-month" value="' + S.month + '"></label>' +
      '<div class="seg" role="group" aria-label="회차">' + ROUNDS.map(x => '<button data-act="round" data-v="' + x[0] + '" class="' + (S.round === x[0] ? 'on' : '') + '"><b>' + rName(x[0]) + '</b><small>' + x[1] + '</small></button>').join('') + '</div></div>';
  }
  // 「본사에 제출」은 화면에서 「확정」으로 부른다(2026-12-03 사용자). 저장소에 적히는 상태 값('제출'·'제출 후 수정 중')은 그대로 둔다.
  const stText = st => st === '제출' ? '확정' : st === '제출 후 수정 중' ? '확정 후 수정 중' : st;
  function tag(st) { return st === '제출' ? '<span class="tag done">확정</span>' : st ? '<span class="tag edit">' + esc(stText(st)) + '</span>' : '<span class="tag">미입력</span>'; }
  // 매장별 원가 엑셀(2026-12-30 과장님): 매장이 확정하면 사무실 PC가 기존 매장 양식으로 만들어 올리고, 본사 현황에서만 받는다
  function xlsRow(r) {
    if (!r.submittedAt || !('xls' in r)) return '';   // 확정 전이거나 옛 저장소
    const md = s => esc(String(s).slice(5, 16));
    if (!r.xls || r.xls.submittedAt !== r.submittedAt) return '<div class="xls"><span>원가 엑셀 만드는 중입니다. 사무실 PC의 원가 프로그램이 켜져 있으면 10~20분 안에 받을 수 있습니다.</span></div>';
    return '<div class="xls"><button class="btn btn-line btn-sm" data-act="xls" data-id="' + r.id + '">원가 엑셀 받기</button><span>' + md(r.submittedAt) + ' 확정분' + (r.status !== '제출' ? ' · 확정 뒤 고친 값은 안 들어 있음' : '') + ' · ' + md(r.xls.at) + ' 만듦</span></div>';
  }
  let XF = null;   // 받아 둔 엑셀 파일
  function xlsSave() { const u = URL.createObjectURL(XF), a = document.createElement('a'); a.href = u; a.download = XF.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
  async function xlsGet(b) {
    const t0 = b.textContent, sp = b.parentNode.querySelector('span'), s0 = sp.textContent; b.disabled = true; b.textContent = '받는 중…';
    try {
      const o = await call({ action: 'xls', month: S.month, round: S.round, storeId: b.dataset.id }), s = atob(o.b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      if (o.size && o.size !== u.length) throw new Error('파일이 끝까지 오지 않았습니다. 다시 눌러 주세요.');
      XF = new File([u], o.name, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      let share = false; try { share = matchMedia('(pointer: coarse)').matches && !!navigator.canShare && navigator.canShare({ files: [XF] }); } catch (e) {}
      if (!share) xlsSave();
      else dialog('<h3>원가 엑셀이 준비됐습니다</h3><p>' + esc(o.name) + '</p><p>「파일로 저장」이나 카톡 보내기는 아래 단추를 누르면 나오는 창에서 고르세요.</p><button class="btn btn-main" data-act="xls-share">저장·보내기</button><button class="btn btn-line" data-act="xls-close">닫기</button>');   // 휴대폰은 받은 뒤 한 번 더 눌러야 저장 창이 열린다
    } catch (e) { if (e.code === 'AUTH') { setSession(null); return go('login', { err: e.message }); } sp.textContent = e.message; sp.classList.add('bad'); setTimeout(() => { sp.textContent = s0; sp.classList.remove('bad'); }, 8000); }
    finally { b.disabled = false; b.textContent = t0; }
  }
  function vHq() {
    const rows = S.hqRows || [];
    return bar('월말 실사 현황', '본사 · ' + periodText(), null, '<button class="bar-out" data-act="logout">로그아웃</button>') + '<main class="page hq">' + periodBox() +
      '<p class="hint">확정 ' + rows.filter(r => r.status === '제출').length + '곳 / 전체 ' + rows.length + '곳. 매장을 누르면 입력 내용과 원가를 볼 수 있습니다.</p>' +
      '<div class="card">' + (S.hqRows ? rows.map(r => '<div class="sitem"><button class="srow" data-act="open-store" data-id="' + r.id + '" data-name="' + esc(stName(r.id, r.name)) + '"><b>' + esc(stName(r.id, r.name)) + '</b><span class="sfig">' + (r.sum && typeof r.sum.stock === 'number' ? '재고 ' + won(r.sum.stock) + (typeof r.sum.rate === 'number' ? ' · 원가율 <em>' + pct(r.sum.rate) + '</em>' : '') : '') + '</span>' + tag(r.status) +
        '<small>' + (r.status ? '입력 ' + esc(r.count) + '줄 · 저장 ' + esc(String(r.savedAt).slice(5, 16)) + (r.submittedAt ? ' · 확정 ' + esc(String(r.submittedAt).slice(5, 16)) : '') + (r.by ? ' · ' + esc(r.by) : '') : '아직 시작 전') + (r.hqAt ? ' · 본사 자료 ' + esc(String(r.hqAt).slice(5, 16)) : ' · 본사 자료 없음') + '</small></button>' + xlsRow(r) + '</div>').join('') : '<div class="none">불러오는 중…</div>') + '</div>' +
      '<p class="err">' + esc(S.err) + '</p></main>';
  }

  // ---------- 매장 화면: 왼쪽(시트 목록) · 위(원가 요약) · 가운데(입력 표) ----------
  function vStore() {
    const hq = S.ses.role === 'hq';
    const head = bar(S.sname, periodText() + ' 실사', hq ? 'back-hq' : (S.pane === 'work' ? 'back-home' : null), '<span class="bar-save">' + esc(S.saveMsg) + '</span>' + (hq ? '' : '<button class="bar-out" data-act="logout">로그아웃</button>'));
    if (!S.form) return head + '<main class="page">' + periodBox() + '<div class="card"><div class="none">' + (S.err ? esc(S.err) : '불러오는 중…') + '</div></div></main>';
    return head + '<div class="shell" data-pane="' + S.pane + '"><nav class="side">' + sideHtml() + '</nav><section class="main"><div class="sumry" id="sumry">' + sumryHtml() + '</div><div class="work" id="work">' + workHtml() + '</div></section></div>' +
      '<div class="foot only-m' + (S.pane === 'work' ? '' : ' hide') + '"><div class="foot-in"><span class="sum" id="sh-sum"></span><button class="btn btn-line" data-act="next-tab">' + esc(nextLabel()) + '</button></div></div>';
  }
  // 옛 양식(묶음 없음)의 탭 순서: 매장 엑셀의 시트 순서대로. 공통 목록(허브패스) 탭은 품목을 옮겨 온 시트 자리에 먼저 보이고, 줄이 하나도 안 남은 시트는 숨긴다.
  function sheetOrder() {
    const sh = S.form.sheets, hi = sh.findIndex(s => s.hub), out = [];
    sh.forEach((s, i) => { if (i === hi) return; if (hi >= 0 && sh[hi].after === i) out.push(hi); if (s.rows.length) out.push(i); });
    if (hi >= 0 && out.indexOf(hi) < 0) out.push(hi);
    return out;
  }
  // ---------- 화면 탭 = 묶음 (2026-12-03 사용자: "식자재 1,2 합치고 육류, 비젼유통(허브패스), 현대그린푸드, 음주류 순으로") ----------
  // 양식에 묶음(form.view: [{ name, kind, hub, keys: [입력값 이름…], sect: { 이름: 소제목 } }])이 있으면 그대로 보여 준다.
  // 묶음은 보이는 방식만 바꾼다: 입력값 이름('시트순번:행'·'h:품목코드')과 엑셀에 적히는 자리는 매장 시트 그대로다.
  // 옛 양식이면 시트 하나를 한 탭으로 본다. 묶음에 안 든 줄이 있으면(있으면 안 되지만) 마지막 목록 탭 맨 아래 「기타」로 붙인다.
  let VIEW = [];
  function buildView() {
    const f = S.form, used = new Set(f.viewHide || []);   // viewHide: 품목이 아닌 합계 줄 등 탭에 안 보일 줄
    if (f.view && f.view.length) {
      VIEW = f.view.map(g => ({ name: g.name, kind: g.kind || 'list', hub: !!g.hub, rows: (g.keys || []).map(k => { const o = ROWS[k]; if (!o || used.has(k)) return null; used.add(k); return { k, si: o.si, r: o.r, sect: (g.sect && g.sect[k]) || '' }; }).filter(Boolean) }));
      const rest = Object.keys(ROWS).filter(k => !used.has(k));
      if (rest.length) { let g = VIEW.slice().reverse().find(x => x.kind === 'list'); if (!g) VIEW.push(g = { name: '기타', kind: 'list', hub: false, rows: [] }); rest.forEach(k => g.rows.push({ k, si: ROWS[k].si, r: ROWS[k].r, sect: '기타' })); }
      VIEW = VIEW.filter(g => g.rows.length);
    } else VIEW = sheetOrder().map(i => { const s = f.sheets[i]; return { name: s.name, kind: s.kind || 'list', hub: !!s.hub, left: !!s.left, rows: s.rows.map(r => ({ k: key(i, r), si: i, r, sect: '' })) }; });
  }
  const isHubRow = o => !!S.form.sheets[o.si].hub;
  function gcounts(g) { // 탭 하나의 입력 줄 수(공통 목록은 우리 매장 품목과 넣은 품목만)
    let all = 0, done = 0;
    (VIEW[g] ? VIEW[g].rows : []).forEach(o => { const f = filled(o.r, S.data[o.k]); if (isHubRow(o) && !o.r.mine && !f) return; all++; if (f) done++; });
    return { all, done };
  }
  const groupAmt = g => (VIEW[g] ? VIEW[g].rows : []).reduce((t, o) => { const v = rowAmt(o.si, o.r); return t + (typeof v === 'number' ? v : 0); }, 0);
  const hubSheet = () => S.form.sheets.find(s => s.hub);
  const tabOrder = () => VIEW.map((g, i) => i).concat(['m']);
  function nextLabel() { const o = tabOrder(), i = o.indexOf(S.tab), n = o[i + 1]; return n == null ? '처음 화면으로' : '다음: ' + (n === 'm' ? '월말 원가' : VIEW[n].name); }
  function sideHtml() {
    return periodBox() +
      '<p class="state" id="st-line">' + stateHtml() + '</p>' +
      '<div class="card tabs">' + VIEW.map((g, i) => { const k = gcounts(i); return '<button class="tab' + (S.tab === i ? ' cur' : '') + '" data-act="open-tab" data-i="' + i + '"><span class="mid"><b>' + esc(g.name) + '</b><span class="meter"><i data-meter="' + i + '" style="width:' + (k.all ? Math.round(k.done / k.all * 100) : 0) + '%"></i></span><span class="amt" data-tabamt="' + i + '">' + won(groupAmt(i)) + '원</span></span><span class="cnt' + (k.done === k.all ? ' full' : '') + '" data-tabcnt="' + i + '">' + k.done + ' / ' + k.all + '</span><span class="go only-m">›</span></button>'; }).join('') +
      '<button class="tab tab-m' + (S.tab === 'm' ? ' cur' : '') + '" data-act="open-tab" data-i="m"><span class="mid"><b>월말 원가</b><span class="amt" data-tabsub>' + (S.hq ? '본사 자료로 자동 계산' : '매출·매입 입력, 원가 확인') + '</span></span><span class="cnt rate" data-tabrate>' + rateText() + '</span><span class="go only-m">›</span></button></div>' +
      '<button class="btn btn-line btn-sm" data-act="print-all">실사표 인쇄 (전체 시트)</button>' +
      '<label class="fld"><span>입력자 이름</span><input id="hm-name" value="' + esc(S.name) + '" placeholder="예: 홍길동 점장" maxlength="30"></label>' +
      '<button class="btn btn-main" data-act="ask-submit">' + (S.status === '제출' && !S.dirty ? '다시 확정' : '확정') + '</button>' +
      '<p class="hint">넣는 대로 자동 저장됩니다. 다 세고 나서 「확정」을 눌러 주세요. 확정 뒤에도 고쳐서 다시 확정할 수 있습니다.</p>' +
      (DEMO ? '<button class="btn btn-line btn-sm" data-act="demo-fill">시험용: ' + esc(S.form.ym.replace('-', '년 ').replace(/ 0/, ' ')) + '월 엑셀 값 채우기</button><button class="btn btn-line btn-sm" data-act="demo-hq" style="margin-top:8px">시험용: 본사 자료 ' + (S.hq ? '지우기' : '올린 것처럼 넣기') + '</button>' : '') +
      '<p class="err">' + esc(S.err) + '</p>';
  }
  function stateHtml() { const c = counts(); return tag(S.status) + '<span>' + c.done + ' / ' + c.all + '줄 입력</span>' + (S.submittedAt ? '<span class="hint" style="margin:0">확정 ' + esc(String(S.submittedAt).slice(5, 16)) + '</span>' : ''); }
  function sumryHtml() { // 원가 요약: 넣는 대로 바뀐다
    const tile = (lab, val, cls, sub) => '<div class="tile' + (cls ? ' ' + cls : '') + '"><span>' + esc(lab) + '</span><b>' + val + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>';
    const H = hqCalc();
    if (H) { // 본사 자료 기준
      const noS = !(H.sales > 0), ao = asOfText(S.hq.asOf);
      return tile('원가율', noS ? '–' : pct(H.rate), 'big', noS ? '본사 매출 자료가 아직 없습니다' : '할인·서비스 포함 ' + pct(H.rate2)) + tile('매출원가', won(H.cogs)) + tile('매출', won(H.sales), '', ao ? esc(ao) + '까지' : '') +
        tile('전월 재고', won(H.open)) + tile('당월 매입', won(H.purch)) + tile('당월 재고(실사)', won(H.stock), 'live');
    }
    const F = keyFigures();
    const sales = F.sales ? V('M!' + F.sales.c) : null, noSales = !(typeof sales === 'number' && sales > 0);
    let h = '';
    if (F.rate) h += tile('원가율', noSales ? '–' : pct(V('M!' + F.rate.c)), 'big', F.rate2 && !noSales ? '할인·서비스 포함 ' + pct(V('M!' + F.rate2.c)) : (noSales ? '매출을 넣으면 나옵니다' : ''));
    if (F.cogs) h += tile('매출원가', won(V('M!' + F.cogs.c)));
    if (F.sales) h += tile('매출', won(sales));
    if (F.prev) h += tile('전월 재고', won(V('M!' + F.prev.c)));
    if (F.buy) h += tile('당월 매입', won(V('M!' + F.buy.c)));
    if (F.stock) h += tile('당월 재고(실사)', won(V('M!' + F.stock.c)), 'live');
    return h;
  }
  function workHtml() {
    if (S.tab === 'm') return monthHtml();
    const g = VIEW[S.tab], meat = g.kind === 'meat', s = g.hub ? hubSheet() : null, lq = g.kind === 'liquor' && !!S.liq, kc = meat ? 'k-meat' : lq ? 'k-liq' : 'k-list';
    const ymd = d => d ? +String(d).slice(4, 6) + '월' : '', mineN = s ? s.rows.filter(r => r.mine).length : 0, etcN = g.rows.filter(o => o.sect === '기타 거래처').length;
    return '<div class="tools"><h2>' + esc(g.name) + '</h2><input type="search" id="sh-q" placeholder="품목 찾기" value="' + esc(S.q) + '" autocomplete="off">' + (g.hub ? '<button data-act="hub-all" class="' + (S.hubAll ? 'on' : '') + '">전체 품목</button>' : '') + '<button data-act="only-empty" class="' + (S.onlyEmpty ? 'on' : '') + '">안 넣은 것만</button><button data-act="print-tab">인쇄</button></div>' +
      (s ? '<p class="hqnote">허브패스(비젼유통) 일반식 ' + ymd(s.from) + '~' + ymd(s.to) + ' 입고 품목으로 만든 전 매장 공통 목록입니다' + (s.dropN ? '(우리 매장의 현대그린푸드·음주류 탭에 이미 있는 ' + s.dropN + '개는 두 번 세지 않게 뺐습니다)' : '') + '. 우리 매장 품목' + (s.mineFrom ? '(' + ymd(s.mineFrom) + '~' + ymd(s.to) + '에 산 것)' : '') + ' ' + mineN + '개가 먼저 보이고, 「전체 품목」을 켜거나 이름으로 찾으면 나머지도 넣을 수 있습니다. 단가는 허브패스 최근 입고 단가입니다.' + (etcN ? ' 맨 아래 「기타 거래처」 ' + etcN + '개는 비젼유통·현대그린푸드에서 사지 않는 품목(대원농산·하겐다즈·생수 등)입니다.' : '') + ' <span id="hub-n"></span></p>' : '') +
      (g.left ? '<p class="hqnote">허브패스로 받는 품목은 「' + esc((hubSheet() || {}).name || '허브패스') + '」 탭으로 옮겼습니다. 여기에는 그 탭에 없는 품목만 남아 있습니다(같은 품목은 한 곳에서만 셉니다).</p>' : '') +
      (g.kind === 'liquor' ? liqNote() : '') +
      '<div class="thead only-pc ' + kc + '">' + (meat ? '<span>부위</span><span>수율</span><span>단가</span><span>작업 전(kg)</span><span>작업 후(kg)</span><span>재고(kg)</span><span>재고 금액</span>' : lq ? '<span>품목</span><span>단가</span><span>전월</span><span>입고</span><span>판매</span><span>표준 재고</span><span>실사 수량</span><span>오차</span><span>재고 금액</span>' : '<span>품목</span><span>단가</span><span>재고 수량</span><span>재고 금액</span>') + '</div>' +
      '<div class="list ' + kc + '" id="sh-list"></div>' +
      '<div class="total"><span>이 시트 재고 금액</span><b id="sh-total"></b></div>' +
      (lq ? '<div class="total lq-total"><span>오차 금액<small>단가 × 오차</small></span><b id="lq-total"></b></div>' : '') +
      (meat ? '<p class="hint">작업 전: 손질하지 않은 고기 무게. 작업 후: 손질한 고기 무게. 둘 다 kg으로 넣으면 수율을 반영해 재고(kg)와 금액이 계산됩니다.</p>' : '') +
      '<p class="hint only-pc">Enter·↓ 다음 줄, ↑ 윗줄. 엑셀에서 여러 줄을 복사해 붙여 넣으면 아래로 차례로 들어갑니다.</p>';
  }
  function rowHtml(si, r) {
    const s = S.form.sheets[si], k = key(si, r), e = S.data[k] || {}, has = filled(r, e), meat = s.kind === 'meat';
    const sub = [specText(s, r), r.unit, r.grade].filter(Boolean).join(' · ');   // 공통 목록은 세는 단위(Box·ea·Kg)가 따로 있다
    const nm = '<div class="nm">' + esc(r.label) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>';
    const pr = '<div class="pr">' + (r.price != null ? won(r.price) : '') + '</div>';
    const am = '<div class="am" data-am="' + k + '">' + amText(si, r) + '</div>';
    const open = t => '<div class="item ' + t + (has ? ' has' : '') + '" data-k="' + k + '">';
    const lq = s.kind === 'liquor' && !!S.liq;   // 음주류: 전월·입고·판매·표준·오차 칸을 같이
    if (!meat) return open('t-q' + (lq ? ' t-lq' : '')) + nm + pr + (lq ? liqCells(k) : '') + '<div class="in"><input class="num" inputmode="decimal" data-f="q" value="' + nv(e.q) + '" aria-label="' + esc(r.label) + ' 재고 수량" placeholder="수량"></div>' + am + '</div>';
    const yl = '<div class="yl">' + (r.yield != null ? esc(r.yield) : '') + '</div>';
    if (r.type === 'q') return open('t-mq') + nm + yl + pr + '<div class="in iq"><input class="num" inputmode="decimal" data-f="q" value="' + nv(e.q) + '" aria-label="' + esc(r.label) + ' 재고" placeholder="재고"></div>' + am + '</div>';
    const qt = '<div class="qt" data-qt="' + k + '">' + qtText(si, r) + '</div>';
    if (r.type === 'ab') return open('t-ab') + nm + yl + pr + // 작업 전·후 가운데 엑셀이 쓰는 칸만 입력칸으로
      (r.cells.a ? '<label class="in ia"><span>작업 전 kg</span><input class="num" inputmode="decimal" data-f="a" value="' + nv(e.a) + '"></label>' : '<div class="in ia"></div>') +
      (r.cells.b ? '<label class="in ib"><span>작업 후 kg</span><input class="num" inputmode="decimal" data-f="b" value="' + nv(e.b) + '"></label>' : '<div class="in ib"></div>') + qt + am + '</div>';
    const boxes = e.boxes && e.boxes.length ? e.boxes : [], cap = r.cells.length;
    return open('t-box') + nm + yl + pr + qt + am + '<div class="boxes">' + boxes.map((b, i) =>
      '<div class="box' + (r.boxPrice ? ' bp' : '') + '" data-i="' + i + '"><label><span>생산일</span><input type="date" data-f="d" value="' + esc(b.d || '') + '"></label><label><span>작업 전 kg</span><input class="num" inputmode="decimal" data-f="a" value="' + nv(b.a) + '"></label><label><span>작업 후 kg</span><input class="num" inputmode="decimal" data-f="b" value="' + nv(b.b) + '"></label>' +
      (r.boxPrice ? '<label><span>kg 단가</span><input class="num" inputmode="numeric" data-f="p" value="' + nv(b.p) + '"></label>' : '') + '<button class="del" data-act="del-box" aria-label="상자 지우기">×</button></div>').join('') +
      (boxes.length < cap ? '<button class="addbox" data-act="add-box">+ 상자 추가 (' + boxes.length + ' / ' + cap + ')</button>' : '<span class="hint">양식에 칸이 ' + cap + '줄뿐입니다. 더 있으면 본사에 알려 주세요.</span>') +
      (!boxes.length ? '<label class="chk"><input type="checkbox" data-f="z"' + (e.z ? ' checked' : '') + '> 재고 없음</label>' : '') + '</div></div>';
  }
  // 음주류 시트의 규격은 한 상자에 든 병 수(30·24 …)라 '30입'으로 보인다
  const specText = (s, r) => s.kind === 'liquor' && /^\d+$/.test(String(r.spec || '').trim()) ? String(r.spec).trim() + '입' : (r.spec || '');
  const amText = (si, r) => { const v = rowAmt(si, r); return typeof v === 'number' ? (v ? won(v) : '<i>0</i>') : '–'; };
  const qtText = (si, r) => { const v = rowQty(si, r); return typeof v === 'number' && v ? qty(v) + '<small> kg</small>' : ''; };
  // 탭에 보일 줄: 공통 목록 줄은 찾는 말이 없으면 우리 매장이 산 품목(과 이미 넣은 품목)만 먼저 보인다. 「전체 품목」을 켜거나 이름으로 찾으면 전부 보인다.
  function visRows(g, q, onlyEmpty, hubAll) {
    return VIEW[g].rows.filter(o => { const r = o.r, f = filled(r, S.data[o.k]); return (!q || (r.label + ' ' + (r.spec || '')).toLowerCase().includes(q)) && (!onlyEmpty || !f) && (!isHubRow(o) || hubAll || q || r.mine || f); });
  }
  const sectOf = o => o.sect || o.r.cat || '';   // 소제목: 묶음이 정한 것(기타 거래처 등) → 공통 목록·음주류의 구분
  function paintList() {
    const q = S.q.trim().toLowerCase(), el = document.getElementById('sh-list'); if (!el || !VIEW[S.tab]) return;
    const rows = visRows(S.tab, q, S.onlyEmpty, S.hubAll);
    let cat = null;
    el.innerHTML = rows.length ? rows.map(o => { const c = sectOf(o); return (c && c !== cat ? '<div class="sect">' + esc(cat = c) + '</div>' : '') + rowHtml(o.si, o.r); }).join('') : '<div class="none">' + (S.onlyEmpty && !q ? '모두 넣었습니다.' : '해당하는 품목이 없습니다.') + '</div>';
    const hn = document.getElementById('hub-n'); if (hn) hn.textContent = rows.length + '개 보임';
    paintSum();
  }
  function paintSum() {
    if (S.tab === 'm') { const el0 = document.getElementById('sh-sum'); if (el0) el0.textContent = ''; return; }
    const c = gcounts(S.tab), el = document.getElementById('sh-sum'); if (el) el.textContent = c.done + ' / ' + c.all + '줄';
    const t = document.getElementById('sh-total'); if (t) t.textContent = won(groupAmt(S.tab)) + '원';
    const lt = document.getElementById('lq-total'); if (lt) { const x = liqSum(S.tab); lt.innerHTML = x.n ? (x.amt > 0 ? '+' : x.amt < 0 ? '−' : '') + won(Math.abs(x.amt)) + '원<small>오차 있는 품목 ' + x.bad + ' / 계산한 품목 ' + x.n + '</small>' : '<small>실사 수량을 넣으면 계산됩니다</small>'; lt.className = x.amt < 0 ? 'neg' : x.amt > 0 ? 'pos' : ''; }
  }
  // 월말 원가: 매장 엑셀의 '월말 원가' 시트를 그대로 옮긴 표
  function monthHtml() {
    if (S.hq) return hqMonthHtml();
    const M = S.form.month; let lastItem = '';
    return '<div class="tools"><h2>월말 원가</h2><button data-act="hq-refresh">본사 자료 다시 받기</button></div><p class="hqnote wait">본사 자료(매출·할인·매입)가 아직 올라오지 않았습니다. 올라오면 그 값으로 자동 계산됩니다. 그 전에는 아래 흰 칸에 직접 넣어 미리 볼 수 있습니다.</p><div class="mtable">' + M.rows.map(x => {
      if (x.k === 'head') return '<div class="mrow head">' + esc([x.a, x.b].filter(Boolean).join(' ')) + '</div>';
      let item = x.b || x.a; const grp = x.b ? x.a : '';
      if (!item) item = lastItem ? lastItem + ' 금액' : ''; else lastItem = item;
      let v;
      if (x.k === 'in') { const e = S.data['m:' + x.c], pd = x.c === M.prev ? prevDefault() : null; v = '<input class="num money" inputmode="numeric" data-m="' + x.c + '" value="' + (e && e.q != null ? won(e.q) : '') + '" placeholder="' + (pd != null ? '참고: 지난달 양식 ' + won(pd) : '입력') + '" aria-label="' + esc(item) + '">'; }
      else if (x.k === 'text') v = '<span class="mt">' + esc(x.text) + '</span>';
      else v = '<b data-mc="' + x.c + '"' + (x.pct ? ' data-pct="1"' : '') + '>' + mcText(x) + '</b>';
      return '<div class="mrow k-' + x.k + (x.pct ? ' is-pct' : '') + '"><div class="ma">' + esc(grp) + '</div><div class="mb">' + esc(item) + '</div><div class="mv">' + v + '</div><div class="mn">' + esc(x.c === M.stock ? '실사 입력에서 자동 계산' : x.k === 'calc' || x.k === 'const' ? (x.note || '자동 계산') : x.note) + '</div></div>';
    }).join('') + '</div><p class="hint">흰 칸은 매장이 넣는 칸(매출·할인&서비스·전월 재고·거래처별 매입·면세 금액), 나머지는 실사 입력과 함께 자동으로 계산됩니다. 계산식은 매장 엑셀 「월말 원가」 시트와 같습니다.</p>';
  }
  // 본사 자료가 있을 때의 월말 원가: 본사 원가산출 프로그램과 같은 식. 당월 재고만 매장 실사 입력에 따라 바로 바뀐다.
  function hqMonthHtml() {
    const h = S.hq, H = hqCalc(), ao = asOfText(h.asOf);
    const row = (item, val, note, cls, key) => '<div class="mrow' + (cls ? ' ' + cls : '') + '"><div class="ma"></div><div class="mb">' + esc(item) + '</div><div class="mv"><b' + (key ? ' data-hq="' + key + '"' : '') + '>' + val + '</b></div><div class="mn">' + esc(note || '') + '</div></div>';
    const head = t => '<div class="mrow head">' + esc(t) + '</div>';
    let x = '<div class="tools"><h2>월말 원가</h2><button data-act="hq-refresh">본사 자료 다시 받기</button></div>' +
      '<p class="hqnote">본사 원가산출 프로그램 자료입니다' + (h.at ? ' · ' + esc(String(h.at).slice(5, 16)) + ' 올림' : '') + (ao ? ' · 매출 ' + esc(ao) + '까지' : '') + (h.buyAsOf && h.buyAsOf !== h.asOf ? ' · 매입 ' + esc(asOfText(h.buyAsOf)) + ' 기준(최종까지 고정)' : '') + '. 당월 재고만 매장 실사 입력에 따라 바뀝니다.</p><div class="mtable">';
    x += head('매출') + row('매출', won(H.sales), (ao ? ao + '까지 · ' : '') + '오케이포스') + row('할인&서비스', won(H.disc), '');
    const bo = h.buyAsOf && h.buyAsOf !== h.asOf ? asOfText(h.buyAsOf) : '';   // 최종 회차: 매입은 말일 이틀 전(1차) 원장 값으로 고정, 매출만 말일까지
    x += head('매입 (부가세 별도 · 거래처 원장' + (bo ? ' · ' + bo + ' 기준으로 고정' : '') + ')');
    (h.vendors || []).forEach(v => { x += row(v[0], won(v[1]), ''); });
    x += row('매입 합계', won(H.purch), '', 'k-calc');
    x += head('재고') + row('전월 재고(기초재고)', won(H.open), '') + row('당월 재고(실사)', won(H.stock), '실사 입력에서 자동 계산', 'k-calc', 'stock');
    x += head('의제매입세액공제');
    (h.tf || []).forEach(v => { x += row(v[0], won(v[1]), ''); });
    x += row('의제매입세액공제', won(H.deemed), '면세 매입 합계 × 6/106', 'k-calc');
    x += head('원가') + row('매출원가', won(H.cogs), '전월 재고 + 매입 − 당월 재고 − 의제매입세액공제', 'k-calc', 'cogs') +
      row('원가율', H.rate == null ? '–' : pct(H.rate), '매출원가 ÷ 매출', 'k-calc is-pct', 'rate') + row('원가(할인&서비스 포함)', H.rate2 == null ? '–' : pct(H.rate2), '매출원가 ÷ (매출 + 할인&서비스)', 'k-calc is-pct', 'rate2');
    return x + '</div>';
  }
  const mcText = x => { const v = V('M!' + x.c); return x.pct ? (x.k === 'const' && typeof v === 'number' ? (v * 100).toFixed(2) + '%' : pct(v)) : won(v); };

  // 입력이 바뀐 뒤: 다시 계산하고 바뀌는 곳만 고친다
  function refresh(k) {
    ENG.reset();
    if (k && S.tab !== 'm') { const it = document.querySelector('.item[data-k="' + k + '"]'), o = ROWS[k], si = o && o.si, r = o && o.r;
      if (it && r) { it.classList.toggle('has', filled(r, S.data[k])); const a = it.querySelector('[data-am]'); if (a) a.innerHTML = amText(si, r); const t = it.querySelector('[data-qt]'); if (t) t.innerHTML = qtText(si, r); const d = it.querySelector('[data-lqd]'); if (d) d.innerHTML = lqDiff(liqOf(k)); } }
    VIEW.forEach((g, i) => { const c = gcounts(i), n = document.querySelector('[data-tabcnt="' + i + '"]'); if (n) { n.textContent = c.done + ' / ' + c.all; n.classList.toggle('full', c.done === c.all); } const a = document.querySelector('[data-tabamt="' + i + '"]'); if (a) a.textContent = won(groupAmt(i)) + '원'; const m = document.querySelector('[data-meter="' + i + '"]'); if (m) m.style.width = (c.all ? Math.round(c.done / c.all * 100) : 0) + '%'; });
    const tr = document.querySelector('[data-tabrate]'); if (tr) tr.textContent = rateText();
    const ts = document.querySelector('[data-tabsub]'); if (ts) ts.textContent = S.hq ? '본사 자료로 자동 계산' : '매출·매입 입력, 원가 확인';
    const H = hqCalc(); if (H) document.querySelectorAll('[data-hq]').forEach(n => { const q = n.dataset.hq; n.textContent = q === 'stock' ? won(H.stock) : q === 'cogs' ? won(H.cogs) : q === 'rate' ? (H.rate == null ? '–' : pct(H.rate)) : (H.rate2 == null ? '–' : pct(H.rate2)); });
    const st = document.getElementById('st-line'); if (st) st.innerHTML = stateHtml();
    const su = document.getElementById('sumry'); if (su) su.innerHTML = sumryHtml();
    document.querySelectorAll('[data-mc]').forEach(n => { const x = S.form.month.rows.find(y => y.c === n.dataset.mc); if (x) n.textContent = mcText(x); });
    paintSum();
  }

  // ---------- 인쇄: 실사표(품목 목록) — 2026-11-30 사용자 "매장에서 리스트 품목들 인쇄출력할수있게" / "인쇄 출력양식이 가독성이 떨어져" ----------
  // 종이로 뽑아 세면서 적고, 나중에 화면에 옮겨 넣는다. 이미 넣은 수량이 있으면 같이 찍힌다. 단가·금액은 찍지 않는다(수량을 세는 표).
  // 먼저 화면에 미리보기를 띄우고(닫기 단추가 있어 휴대폰에서도 돌아올 수 있다) 「인쇄」를 누르면 브라우저 인쇄 창이 뜬다.
  // 읽기 쉽게: 품목(굵게)·규격·수량 칸을 나누고, 다섯 줄마다 굵은 줄, 수량 칸은 굵은 테두리에 세는 단위를 작게 적는다.
  const P = { only: null, hubAll: false };
  // 허브패스 품목 이름 앞뒤의 거래처 표시([뚝심]·(C)·(ST))와 ★NEW 는 종이에서는 뺀다. 화면 이름은 그대로다(순서는 같다).
  const P_TAG = '(?:[A-Za-z]{1,2}|뚝심|뚝심전용|비젼gp|택배|택배발송|택배직송|노란상/택배|뚝심/택배)';
  const P_HEAD = new RegExp('^\\s*[\\(\\[]\\s*' + P_TAG + '\\s*[\\)\\]]\\s*', 'i'), P_TAIL = new RegExp('\\s*[\\(\\[]\\s*' + P_TAG + '\\s*[\\)\\]]?\\s*$', 'i');
  function plainName(label) {
    let t = String(label == null ? '' : label).trim();
    for (let i = 0; i < 8; i++) { const u = t.replace(P_HEAD, '').replace(P_TAIL, '').replace(/\s*[\(\[]\s*$/, '').replace(/^★\s*NEW\s*/i, '').trim(); if (u === t) break; t = u; }
    return t || String(label || '');
  }
  function printSheetHtml(gi) {   // 탭(묶음) 하나의 실사표
    const g = VIEW[gi], meat = g.kind === 'meat';
    const list = g.rows.filter(o => !isHubRow(o) || P.hubAll || o.r.mine || filled(o.r, S.data[o.k])), rows = list.map(o => o.r);
    const v = x => x == null || x === '' ? '' : esc(typeof x === 'number' ? qty(x) : x);
    const run = esc(S.sname) + ' · ' + esc(periodText()) + ' 실사 · ' + esc(g.name);
    const top = '<div class="p-top"><h2>' + esc(g.name) + '<small>' + (g.hub ? (P.hubAll ? '전체 품목 ' : '우리 매장 품목 ') : '') + rows.length + '개</small></h2><div class="p-meta"><b>' + esc(S.sname) + '</b><br>' + esc(periodText()) + ' 실사</div></div>' +
      '<div class="p-sign"><span>실사일 <i></i>월 <i></i>일</span><span>실사자 <i class="w"></i></span><span>확인 <i class="w"></i></span></div>';
    let body = '', n = 0, cat = null;
    if (!meat) {
      list.forEach(o => {
        const r = o.r, s = S.form.sheets[o.si], e = S.data[o.k] || {}, tagged = s.hub || /^\s*\[뚝심/.test(r.label), c = sectOf(o);
        if (c && c !== cat) { body += '<tr class="p-cat"><td colspan="5">' + esc(cat = c) + '</td></tr>'; }
        n++;
        body += '<tr' + (n % 5 === 0 ? ' class="p-5"' : '') + '><td class="c">' + n + '</td><td class="nm">' + esc(tagged ? plainName(r.label) : r.label) + '</td><td class="sp">' + esc(specText(s, r)) + '</td><td class="q"><b>' + v(e.q) + '</b>' + (r.unit ? '<u>' + esc(r.unit) + '</u>' : '') + '</td><td class="m"></td></tr>';
      });
      for (let b = 0; b < 3; b++) body += '<tr class="p-blank"><td class="c"></td><td class="nm"></td><td class="sp"></td><td class="q"></td><td class="m"></td></tr>';
      return '<section class="p-sheet">' + top + '<p class="p-hint">' + (g.hub ? '수량 칸 오른쪽의 작은 글자는 세는 단위입니다. ' : g.kind === 'liquor' ? '병·캔은 낱개 수로, 생맥주는 통 수로 적습니다(규격의 30입 = 한 상자 30병). ' : '') + '목록에 없는 품목은 맨 아래 빈 줄에 적어 주세요.</p>' +
        '<table class="p-t"><colgroup><col class="w-no"><col><col class="w-sp"><col class="w-q"><col class="w-m"></colgroup><thead><tr class="p-run"><th colspan="5">' + run + '</th></tr><tr><th>No</th><th>품목</th><th>규격</th><th>재고 수량</th><th>비고</th></tr></thead><tbody>' + body + '</tbody></table></section>';
    }
    // 육류: 작업 전·후 kg. 등심·안심처럼 상자별로 적는 부위는 부위 옆에 상자 줄을 묶어 둔다.
    const anyP = rows.some(r => r.type === 'box' && r.boxPrice), nc = anyP ? 7 : 6;
    list.forEach(o => {
      const r = o.r, e = S.data[o.k] || {}, sub = [r.spec, r.grade].filter(Boolean).join(' · ');
      if (r.cat && r.cat !== cat) body += '<tbody><tr class="p-cat"><td colspan="' + nc + '">' + esc(cat = r.cat) + '</td></tr></tbody>';   // 구분(웻 에이징·드라이 에이징·정육 …)
      n++;
      const nm = span => '<td class="c"' + span + '>' + n + '</td><td class="nm"' + span + '>' + esc(r.label) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</td><td class="c y"' + span + '>' + (r.yield != null ? esc(r.yield) : '') + '</td>';
      body += '<tbody class="p-grp">';
      if (r.type === 'q') body += '<tr>' + nm('') + '<td class="x">–</td><td class="q" colspan="2"><i>재고 kg</i><b>' + v(e.q) + '</b></td>' + (anyP ? '<td class="x">–</td>' : '') + '</tr>';
      else if (r.type === 'ab') body += '<tr>' + nm('') + '<td class="x">–</td><td class="q' + (r.cells.a ? '' : ' x') + '">' + (r.cells.a ? '<b>' + v(e.a) + '</b>' : '–') + '</td><td class="q' + (r.cells.b ? '' : ' x') + '">' + (r.cells.b ? '<b>' + v(e.b) + '</b>' : '–') + '</td>' + (anyP ? '<td class="x">–</td>' : '') + '</tr>';
      else {
        const bx = e.boxes && e.boxes.length ? e.boxes : [], lines = Math.min(r.cells.length, Math.max(bx.length + 1, 4)), span = ' rowspan="' + lines + '"';
        for (let j = 0; j < lines; j++) { const b = bx[j] || {};
          body += '<tr' + (j ? ' class="p-sub"' : '') + '>' + (j === 0 ? nm(span) : '') + '<td class="d"><i>상자 ' + (j + 1) + '</i>' + (b.d ? esc(b.d) : '') + '</td><td class="q"><b>' + v(b.a) + '</b></td><td class="q"><b>' + v(b.b) + '</b></td>' + (anyP ? '<td class="q">' + (r.boxPrice ? '<b>' + v(b.p) + '</b>' : '') + '</td>' : '') + '</tr>'; }
      }
      body += '</tbody>';
    });
    return '<section class="p-sheet">' + top + '<p class="p-hint">작업 전: 손질하지 않은 고기 무게 · 작업 후: 손질한 고기 무게(kg). 상자별로 적는 부위는 상자마다 생산일과 무게를 한 줄씩 적습니다.</p>' +
      '<table class="p-t p-meat"><colgroup><col class="w-no"><col><col class="w-y"><col class="w-d"><col class="w-k"><col class="w-k">' + (anyP ? '<col class="w-k">' : '') + '</colgroup><thead><tr class="p-run"><th colspan="' + nc + '">' + run + '</th></tr><tr><th>No</th><th>부위</th><th>수율</th><th>생산일</th><th>작업 전(kg)</th><th>작업 후(kg)</th>' + (anyP ? '<th>kg 단가</th>' : '') + '</tr></thead>' + body + '</table></section>';
  }
  function openPrint(only) {
    if (!S.form) return;
    P.only = only;
    const order = VIEW.map((g, i) => i).filter(i => only == null || i === only), hasHub = order.some(i => VIEW[i].hub);
    let el = document.getElementById('print'); if (!el) { el = document.createElement('div'); el.id = 'print'; document.body.appendChild(el); }
    el.innerHTML = '<div class="p-bar"><b>실사표 인쇄</b><span>' + (only == null ? '전체 시트 ' + order.length + '개' : esc(VIEW[only].name)) + ' · 넣은 수량이 있으면 같이 찍힙니다</span>' +
      (hasHub ? '<button class="p-opt' + (P.hubAll ? ' on' : '') + '" data-act="print-hub">공통 목록: ' + (P.hubAll ? '전체 품목' : '우리 매장 품목만') + '</button>' : '') +
      '<button class="p-go" data-act="print-go">인쇄</button><button class="p-x" data-act="print-close">닫기</button></div>' + order.map(printSheetHtml).join('');
    document.body.classList.add('printing'); el.scrollTop = 0;
  }
  function closePrint() { const el = document.getElementById('print'); if (el) el.remove(); document.body.classList.remove('printing'); }
  function dialog(html) { const d = document.createElement('div'); d.className = 'veil'; d.innerHTML = '<div class="dlg" role="dialog" aria-modal="true">' + html + '</div>'; document.body.appendChild(d); return d; }

  // ---------- 불러오기 ----------
  async function openStore(sid, sname) {
    sname = stName(sid, sname);
    clearTimeout(touch.tm);
    Object.assign(S, { sid, sname, form: null, data: {}, base: {}, status: '', savedAt: '', submittedAt: '', saveMsg: '', dirty: false, pane: 'home', tab: 0, q: '', onlyEmpty: false, hq: null, liq: null });
    go('store');
    try {
      const [f, d] = await Promise.all([call({ action: 'form', storeId: sid }), call({ action: 'load', month: S.month, round: S.round, storeId: sid })]);
      S.form = f.form; S.data = d.data || {}; S.base = JSON.parse(JSON.stringify(S.data)); S.status = d.status; S.savedAt = d.savedAt; S.submittedAt = d.submittedAt; S.name = d.name || S.name || '';
      S.hq = d.hq || null; S.liq = d.liq || null; S.hqChecked = Date.now();
      buildCalc(); buildView(); S.tab = tabOrder()[0];
      const dr = LS.get(draftKey()); // 저장소에 못 올린 채 닫힌 입력이 있으면 그때 바꾼 줄만 얹는다(그 사이 다른 사람이 넣은 값은 그대로 — 2026-12-10)
      if (dr && dr.data && dr.base && !Object.keys(dr.data).length && Object.keys(dr.base).length) LS.del(draftKey());   // 2026-12-31 전 화면이 회차를 바꿀 때 잘못 남긴 빈 임시 입력: 얹으면 줄이 지워지므로 버린다
      else if (dr && dr.data) {
        const P = dr.base ? diffData(dr.base, dr.data) : { set: dr.data, del: [] };   // 기준이 없는 옛 임시 입력: 값이 있는 줄만 얹는다
        Object.keys(P.set).forEach(k => { S.data[k] = P.set[k]; }); P.del.forEach(k => { delete S.data[k]; });
        S.name = dr.name || S.name; S.dirty = true; S.rev++;
      }
      Calc.migrate(S.form, S.data); ENG.reset();   // 옛 양식으로 저장된 값의 이름을 지금 양식에 맞춘다(화면에서만 — 고쳐서 저장하면 새 이름으로 저장된다. 본사 PC도 받을 때 같은 식으로 맞춘다)
      if (S.dirty) save(false).catch(() => {});
      else if (S.savedAt) S.saveMsg = '저장됨 ' + String(S.savedAt).slice(11, 16);
    } catch (e) { if (e.code === 'AUTH') { setSession(null); return go('login', { err: e.message }); } S.err = e.message; }
    render();
  }
  // 본사가 새 자료를 올렸는지 다시 확인한다(입력 중인 값은 건드리지 않는다). 화면을 다시 볼 때·5분마다·단추를 누를 때
  async function refreshHq() {
    if (!S.form || S.view !== 'store' || refreshHq.busy) return false; refreshHq.busy = true;
    try {
      const d = await call({ action: 'load', month: S.month, round: S.round, storeId: S.sid }); S.hqChecked = Date.now();
      const a = S.hq ? S.hq.at || 'y' : '', b = d.hq ? d.hq.at || 'y' : '', la = S.liq ? S.liq.at || 'y' : '', lb = d.liq ? d.liq.at || 'y' : '';
      if (a === b && la === lb) return false;
      S.hq = d.hq || null; S.liq = d.liq || null; ENG.reset();
      const w = document.getElementById('work');
      if (w && (S.tab === 'm' || (la !== lb && VIEW[S.tab] && VIEW[S.tab].kind === 'liquor'))) { w.innerHTML = workHtml(); if (S.tab !== 'm') paintList(); }   // 음주류 탭을 보고 있으면 새 전월·입고·판매로 다시 그린다
      refresh(); return true;
    } catch (e) { return false; } finally { refreshHq.busy = false; }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - S.hqChecked > 60000) refreshHq(); });
  setInterval(() => { if (!document.hidden && Date.now() - S.hqChecked > 290000) refreshHq(); }, 300000);
  async function loadHq() { S.hqRows = null; go('hq'); try { S.hqRows = (await call({ action: 'status', month: S.month, round: S.round })).rows; } catch (e) { if (e.code === 'AUTH') { setSession(null); return go('login', { err: e.message }); } S.err = e.message; S.hqRows = []; } render(); }
  async function leaveData() { for (let i = 0; i < 3 && S.saving; i++) { try { await S.saving; } catch (e) { break; } }   // 저장 중이면 끝난 뒤 옮긴다(2026-12-31)
    if (S.dirty && S.form) { try { await save(false); } catch (e) {} } }
  function enter() { if (S.ses.role === 'hq') loadHq(); else openStore(S.ses.storeId, S.ses.name); }
  function reenter() { if (S.view === 'hq') loadHq(); else openStore(S.sid, S.sname); }
  function showTab(t) { S.tab = t; S.q = ''; S.onlyEmpty = false; S.hubAll = false; S.pane = 'work'; render(); window.scrollTo(0, 0); }

  // ---------- 누름·입력 ----------
  document.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-act]'); if (!b) return; const act = b.dataset.act;
    if (act === 'login') {
      const sid = document.getElementById('lg-store').value, pw = document.getElementById('lg-pw').value, keep = document.getElementById('lg-keep').checked, er = document.getElementById('lg-err');
      if (!sid) { er.textContent = '매장을 고르세요.'; return; } if (!pw) { er.textContent = '비밀번호를 넣으세요.'; return; }
      b.disabled = true; er.textContent = '';
      try { const o = await call({ action: 'login', storeId: sid, pw, remember: keep }); setSession({ role: o.role, storeId: o.storeId, name: o.name, stores: o.stores, token: o.token, exp: Date.now() + o.days * 864e5 }, keep); enter(); }
      catch (e) { er.textContent = e.message; b.disabled = false; }
    }
    else if (act === 'logout') { await leaveData(); setSession(null); go('login'); }
    else if (act === 'round') { if (S.round === b.dataset.v) return; await leaveData(); S.round = b.dataset.v; reenter(); }
    else if (act === 'xls') xlsGet(b);
    else if (act === 'xls-share') { try { await navigator.share({ files: [XF] }); b.closest('.veil').remove(); } catch (e) { if (e.name !== 'AbortError') { xlsSave(); b.closest('.veil').remove(); } } }
    else if (act === 'xls-close') b.closest('.veil').remove();
    else if (act === 'open-store') openStore(b.dataset.id, b.dataset.name);
    else if (act === 'back-hq') { await leaveData(); loadHq(); }
    else if (act === 'open-tab') showTab(b.dataset.i === 'm' ? 'm' : +b.dataset.i);
    else if (act === 'back-home') { S.pane = 'home'; render(); window.scrollTo(0, 0); }
    else if (act === 'next-tab') { const o = tabOrder(), n = o[o.indexOf(S.tab) + 1]; if (n == null) { S.pane = 'home'; render(); window.scrollTo(0, 0); } else showTab(n); }
    else if (act === 'only-empty') { S.onlyEmpty = !S.onlyEmpty; b.classList.toggle('on', S.onlyEmpty); paintList(); }
    else if (act === 'hub-all') { S.hubAll = !S.hubAll; b.classList.toggle('on', S.hubAll); paintList(); }
    else if (act === 'print-all') { P.hubAll = false; openPrint(null); }
    else if (act === 'print-tab') { P.hubAll = !!S.hubAll; openPrint(S.tab); }
    else if (act === 'print-hub') { P.hubAll = !P.hubAll; openPrint(P.only); }
    else if (act === 'print-go') window.print();
    else if (act === 'print-close') closePrint();
    else if (act === 'add-box' || act === 'del-box') {
      const it = b.closest('.item'), k = it.dataset.k, e = S.data[k] = S.data[k] || {}; e.boxes = e.boxes || [];
      if (act === 'add-box') { e.boxes.push({ d: '', a: null, b: null }); delete e.z; } else e.boxes.splice(+b.closest('.box').dataset.i, 1);
      touch(); ENG.reset(); const r = ROWS[k].r; it.outerHTML = rowHtml(ROWS[k].si, r); refresh(k);
      if (act === 'add-box') { const n = document.querySelector('.item[data-k="' + k + '"] .box:last-of-type input[data-f="a"]'); if (n) n.focus(); }
    }
    else if (act === 'hq-refresh') { b.disabled = true; const t0 = b.textContent; b.textContent = '확인 중…'; const ch = await refreshHq(); const nb = document.querySelector('[data-act=hq-refresh]'); if (nb) { nb.disabled = false; nb.textContent = ch ? '새 자료를 받았습니다' : (S.hq ? '새 자료 없음' : '아직 없음'); setTimeout(() => { const z = document.querySelector('[data-act=hq-refresh]'); if (z) z.textContent = t0; }, 2500); } }
    else if (act === 'demo-hq') { // 시험용: 본사가 자료를 올린 것처럼 — 양식에 든 엑셀 값(매출·할인·전월 재고·매입·의제매입)으로 본사값을 만든다
      const hk = 'silsa.demo.hq.' + [S.month, S.round, S.sid].join('|');
      if (S.hq) LS.del(hk); else {
        const M = S.form.month, n0 = v => typeof v === 'number' ? v : 0, lab = x => (x.b || x.a).replace(/\s+/g, ''), ins = M.rows.filter(x => x.k === 'in');
        const sales = ins.find(x => /^매출$/.test(lab(x))), disc = ins.find(x => /할인/.test(lab(x))), prev = ins.find(x => /전월재고/.test(lab(x))), tfRows = ins.filter(x => /면세/.test(lab(x)));
        const vend = ins.filter(x => x !== sales && x !== disc && x !== prev && tfRows.indexOf(x) < 0 && n0(x.now));
        const ci = M.rows.findIndex(x => x.k === 'const' && x.pct), dm = ci >= 0 ? M.rows.slice(ci + 1).find(x => x.k === 'calc') : null;
        LS.set(hk, { at: new Date().toLocaleString('sv-SE'), asOf: S.month + '-28', sales: n0(sales && sales.now), discount: n0(disc && disc.now), open: n0(prev && prev.now), purch: vend.reduce((t, x) => t + n0(x.now), 0), deemed: n0(dm && dm.now), vendors: vend.map(x => [x.b || x.a, x.now]), tf: tfRows.filter(x => n0(x.now)).map(x => [x.b || x.a, x.now]) });
      }
      await leaveData(); reenter();
    }
    else if (act === 'demo-fill') { // 시험용: 양식에 들어 있는 엑셀 값을 그대로 채워 엑셀과 같은 원가가 나오는지 본다
      const D = {};
      S.form.sheets.forEach((s, i) => s.rows.forEach(r => { const k = key(i, r), n = r.now || []; const f = v => typeof v === 'number' ? v : (v != null && v !== '' && isFinite(+v) ? +v : null);
        if (r.type === 'q') { if (f(n[0]) != null) D[k] = { q: f(n[0]) }; } else if (r.type === 'ab') { if (f(n[0]) != null || f(n[1]) != null) D[k] = { a: f(n[0]), b: f(n[1]) }; }
        else if (n.length) D[k] = { boxes: n.map(x => { const o = { d: typeof x[0] === 'number' ? new Date(Math.round((x[0] - 25569) * 864e5)).toISOString().slice(0, 10) : '', a: f(x[1]), b: f(x[2]) }; if (r.boxPrice) o.p = f(x[3]); return o; }) }; }));
      S.form.month.rows.forEach(x => { if (x.k === 'in' && typeof x.now === 'number') D['m:' + x.c] = { q: x.now }; });
      S.data = D; touch(); ENG.reset(); render();
    }
    else if (act === 'ask-submit') {
      const c = counts(), left = c.all - c.done, F = keyFigures(), rt = rateText();
      const d = dialog('<h3>' + esc(periodText()) + ' 실사를 확정할까요?</h3><p>' + c.done + '줄을 넣었습니다. 당월 재고 금액 ' + won(F.stock ? V('M!' + F.stock.c) : null) + '원' + (rt && rt !== '–' ? ', 원가율 ' + rt : '') + '</p>' + (left ? '<p><b>넣지 않은 ' + left + '줄은 재고 0으로 확정됩니다.</b></p>' : '') + '<div class="row"><button class="btn btn-line" data-act="dlg-no">더 확인하기</button><button class="btn btn-main" data-act="dlg-yes">확정</button></div>');
      d.addEventListener('click', async e2 => { const x = e2.target.closest('[data-act]'); if (e2.target === d || (x && x.dataset.act === 'dlg-no')) { e2.stopPropagation(); d.remove(); } else if (x && x.dataset.act === 'dlg-yes') { e2.stopPropagation(); x.disabled = true; x.textContent = '확정 중…'; try { await save(true); d.remove(); ENG.reset(); render(); } catch (e) { d.remove(); S.err = '확정하지 못했습니다: ' + e.message; render(); } } });
    }
  });
  document.addEventListener('change', async ev => {
    const t = ev.target;
    if (t.id === 'pd-month') { if (!/^\d{4}-\d{2}$/.test(t.value)) return; await leaveData(); S.month = t.value; reenter(); }
    else if (t.dataset.f === 'z') { const it = t.closest('.item'), k = it.dataset.k; S.data[k] = t.checked ? { boxes: [], z: 1 } : { boxes: [] }; touch(); refresh(k); }
    else if (t.dataset.f === 'd') { const it = t.closest('.item'), e = S.data[it.dataset.k]; e.boxes[+t.closest('.box').dataset.i].d = t.value; touch(); }
    else if (t.dataset.f === 'q' && t.closest('#sh-list .item')) overCheck(t);
  });
  // ---------- 과입력 확인 (2026-12-03 사용자: "육류, 음주류 제외 10만원이상 입력시 과입력 팝업뜨도록") ----------
  // 수량을 넣고 칸을 벗어날 때, 육류·음주류 탭이 아닌 줄의 재고 금액이 10만 원 이상이면 한 번 더 묻는다(같은 값은 한 번만).
  const OVER = 100000, overOk = {};
  function overCheck(t) {
    if (S.tab === 'm' || !VIEW[S.tab]) return;
    const g = VIEW[S.tab]; if (g.kind === 'meat' || g.kind === 'liquor' || /육류|음주류/.test(g.name)) return;
    const k = t.closest('.item').dataset.k, o = ROWS[k], e = S.data[k]; if (!o || !e || e.q == null) return;
    const a = rowAmt(o.si, o.r); if (!(typeof a === 'number' && a >= OVER) || overOk[k] === e.q) return;
    const d = dialog('<h3>수량을 다시 확인해 주세요</h3><p><b>' + esc(o.r.label) + '</b>' + (o.r.spec ? ' <small>(' + esc(o.r.spec) + ')</small>' : '') + '</p><p>수량 <b>' + qty(e.q) + (o.r.unit ? ' ' + esc(o.r.unit) : '') + '</b> × 단가 ' + won(o.r.price) + '원 = <b>' + won(a) + '원</b></p><p>한 품목이 10만 원 이상입니다. 단위(박스·kg·개)를 잘못 넣지 않았는지 확인해 주세요.</p><div class="row"><button class="btn btn-line" data-act="dlg-no">다시 넣기</button><button class="btn btn-main" data-act="dlg-yes">맞아요</button></div>');
    d.addEventListener('click', e2 => {
      const x = e2.target.closest('[data-act]'); if (e2.target !== d && !x) return; e2.stopPropagation(); d.remove();
      if (x && x.dataset.act === 'dlg-yes') { overOk[k] = e.q; return; }
      const inp = document.querySelector('.item[data-k="' + k + '"] input[data-f="q"]'); if (inp) { inp.focus(); try { inp.select(); } catch (er) {} }
    });
  }
  function setField(t, v) { // 입력칸 하나의 값을 자료에 반영
    const it = t.closest('.item'), k = it.dataset.k, f = t.dataset.f, e = S.data[k] = S.data[k] || {}, bx = t.closest('.box');
    if (bx) e.boxes[+bx.dataset.i][f] = v; else if (v == null) delete e[f]; else e[f] = v;
    if (!bx && !Object.keys(e).length) delete S.data[k];
    return k;
  }
  document.addEventListener('input', ev => {
    const t = ev.target;
    if (t.id === 'sh-q') { S.q = t.value; paintList(); return; }
    if (t.id === 'hm-name') { S.name = t.value; touch(); return; }
    if (t.dataset.m) { const v = num(t.value, true); t.classList.toggle('bad', Number.isNaN(v)); if (Number.isNaN(v)) return; if (v == null) delete S.data['m:' + t.dataset.m]; else S.data['m:' + t.dataset.m] = { q: v }; touch(); refresh(); return; }
    const f = t.dataset.f; if (!f || f === 'd' || f === 'z' || !t.closest('.item')) return;
    const v = num(t.value); t.classList.toggle('bad', Number.isNaN(v)); if (Number.isNaN(v)) return;
    const k = setField(t, v); touch(); refresh(k);
  });
  document.addEventListener('focusout', ev => { const t = ev.target; if (t.dataset && t.dataset.m) { const v = num(t.value, true); if (typeof v === 'number' && !Number.isNaN(v)) t.value = won(v); } }); // 금액 칸은 천 단위 쉼표로
  document.addEventListener('focusin', ev => { const t = ev.target; if (t.matches && t.matches('input.num')) setTimeout(() => { try { t.select(); } catch (e) {} }, 0); });
  // 표 안에서 같은 열의 위·아래 입력칸
  function sibling(t, dir) {
    if (t.dataset.m) { const all = [...document.querySelectorAll('input[data-m]')]; return all[all.indexOf(t) + dir]; }
    const bx = t.closest('.box'); if (bx) { const all = [...t.closest('.boxes').querySelectorAll('input[data-f="' + t.dataset.f + '"]')], n = all[all.indexOf(t) + dir]; if (n) return n; }
    let it = t.closest('.item'); while (it) { it = dir > 0 ? it.nextElementSibling : it.previousElementSibling; if (!it) return null; const n = it.querySelector(':scope > .in input[data-f="' + t.dataset.f + '"]') || it.querySelector(':scope > .in input') || it.querySelector('.boxes input.num'); if (n) return n; }
    return null;
  }
  document.addEventListener('keydown', ev => {
    const t = ev.target;
    if (ev.key === 'Enter' && t.id === 'lg-pw') { document.querySelector('[data-act=login]').click(); return; }
    if (!t.matches || !t.matches('#sh-list input.num, input[data-m]')) return;
    if (ev.key === 'Enter' || ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); const n = sibling(t, ev.key === 'ArrowUp' ? -1 : 1); if (n) n.focus(); }
  });
  // 엑셀에서 여러 줄을 복사해 붙이면 아래로 차례로 넣는다
  document.addEventListener('paste', ev => {
    const t = ev.target; if (!t.matches || !t.matches('#sh-list input.num, input[data-m]')) return;
    const txt = (ev.clipboardData || window.clipboardData).getData('text'); if (!/\n/.test(txt.trim())) return;
    ev.preventDefault();
    let cur = t; const lines = txt.replace(/\r/g, '').split('\n'); if (lines[lines.length - 1] === '') lines.pop();
    for (const line of lines) { if (!cur) break; const v = num(line.split('\t')[0], !!cur.dataset.m);
      if (v !== null && !Number.isNaN(v)) { if (cur.dataset.m) { S.data['m:' + cur.dataset.m] = { q: v }; cur.value = won(v); } else { cur.value = String(v); setField(cur, v); } }
      cur = sibling(cur, 1); }
    touch(); ENG.reset(); const keep = S.tab; if (keep === 'm') { render(); } else { paintList(); refresh(); }
  });

  // ---------- 시작 ----------
  S.ses = loadSession();
  if (S.ses) enter(); else render();
})();
