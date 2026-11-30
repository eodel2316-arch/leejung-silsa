// 매장 엑셀의 수식을 화면에서 그대로 계산하는 작은 계산기.
// 재고금액·매출원가·원가율을 엑셀과 같은 식으로 내려고, 엑셀 수식 글자를 읽어 계산한다(SUM·IFERROR·사칙연산 등).
// 브라우저(window.Calc)와 사무실 PC의 node(require) 양쪽에서 쓴다.
(function (root) {
  'use strict';
  function Err(code) { this.err = code; }
  var isErr = function (v) { return v instanceof Err; };
  var CELL = /^\$?([A-Z]{1,3})\$?(\d{1,7})$/;
  var colNo = function (s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64); return n; };
  var colName = function (n) { var s = ''; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = (n - 1 - m) / 26; } return s; };

  // ---------- 글자 → 토큰 ----------
  function tokenize(src) {
    var s = src.charAt(0) === '=' ? src.slice(1) : src, i = 0, out = [], m;
    while (i < s.length) {
      var ch = s.charAt(i), rest;
      if (ch === ' ' || ch === '\n' || ch === '\r' || ch === '\t') { i++; continue; }
      rest = s.slice(i);
      if ((m = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(rest))) { out.push({ k: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue; }
      if (ch === '"') { var j = i + 1, str = ''; while (j < s.length) { if (s.charAt(j) === '"') { if (s.charAt(j + 1) === '"') { str += '"'; j += 2; continue; } break; } str += s.charAt(j++); } out.push({ k: 'str', v: str }); i = j + 1; continue; }
      if (ch === "'") { var q = i + 1, nm = ''; while (q < s.length) { if (s.charAt(q) === "'") { if (s.charAt(q + 1) === "'") { nm += "'"; q += 2; continue; } break; } nm += s.charAt(q++); } if (s.charAt(q + 1) !== '!') throw new Error('시트 이름 뒤에 ! 가 없음'); out.push({ k: 'sheet', v: nm }); i = q + 2; continue; }
      if ((m = /^#(?:REF!|DIV\/0!|N\/A|VALUE!|NAME\?|NUM!|NULL!)/.exec(rest))) { out.push({ k: 'err', v: m[0] }); i += m[0].length; continue; }
      if ((m = /^(?:<=|>=|<>|[=<>+\-*\/^&%(),:])/.exec(rest))) { out.push({ k: 'op', v: m[0] }); i += m[0].length; continue; }
      if ((m = /^[A-Za-z_$À-￿][A-Za-z0-9_.$À-￿]*/.exec(rest))) {
        var w = m[0], nx = s.charAt(i + w.length);
        if (nx === '!') { out.push({ k: 'sheet', v: w }); i += w.length + 1; continue; }
        if (nx === '(') { out.push({ k: 'fn', v: w.toUpperCase() }); i += w.length; continue; }
        if (CELL.test(w)) { out.push({ k: 'cell', v: w.replace(/\$/g, '') }); i += w.length; continue; }
        if (/^(TRUE|FALSE)$/i.test(w)) { out.push({ k: 'bool', v: /^TRUE$/i.test(w) }); i += w.length; continue; }
        throw new Error('모르는 이름: ' + w);
      }
      throw new Error('읽지 못한 글자: ' + ch);
    }
    return out;
  }

  // ---------- 토큰 → 식 ----------
  function parse(src) {
    var t = tokenize(src), p = 0;
    var peek = function () { return t[p]; }, isOp = function (v) { return t[p] && t[p].k === 'op' && t[p].v === v; };
    function expr() { return cmp(); }
    function cmp() { var l = cat(); while (t[p] && t[p].k === 'op' && /^(=|<>|<|>|<=|>=)$/.test(t[p].v)) { var op = t[p++].v; l = { t: 'o', op: op, l: l, r: cat() }; } return l; }
    function cat() { var l = add(); while (isOp('&')) { p++; l = { t: 'o', op: '&', l: l, r: add() }; } return l; }
    function add() { var l = mul(); while (isOp('+') || isOp('-')) { var op = t[p++].v; l = { t: 'o', op: op, l: l, r: mul() }; } return l; }
    function mul() { var l = pow(); while (isOp('*') || isOp('/')) { var op = t[p++].v; l = { t: 'o', op: op, l: l, r: pow() }; } return l; }
    function pow() { var l = unary(); while (isOp('^')) { p++; l = { t: 'o', op: '^', l: l, r: unary() }; } return l; }
    function unary() { if (isOp('-')) { p++; return { t: 'u', op: '-', x: unary() }; } if (isOp('+')) { p++; return unary(); } return post(); }
    function post() { var x = prim(); while (isOp('%')) { p++; x = { t: 'o', op: '/', l: x, r: { t: 'n', v: 100 } }; } return x; }
    function ref(sheet) {
      var a = t[p++]; if (!a || a.k !== 'cell') throw new Error('칸 주소가 와야 함');
      if (isOp(':')) { p++; if (t[p] && t[p].k === 'sheet') p++; var b = t[p++]; if (!b || b.k !== 'cell') throw new Error('범위 끝이 없음'); return { t: 'r', s: sheet, a: a.v, b: b.v }; }
      return { t: 'c', s: sheet, a: a.v };
    }
    function prim() {
      var x = t[p]; if (!x) throw new Error('식이 중간에 끝남');
      if (x.k === 'num') { p++; return { t: 'n', v: x.v }; }
      if (x.k === 'str') { p++; return { t: 's', v: x.v }; }
      if (x.k === 'bool') { p++; return { t: 'b', v: x.v }; }
      if (x.k === 'err') { p++; return { t: 'e', v: x.v }; }
      if (x.k === 'sheet') { p++; return ref(x.v); }
      if (x.k === 'cell') return ref(null);
      if (x.k === 'fn') {
        p += 2; // 함수 이름과 여는 괄호
        var args = [];
        if (isOp(')')) { p++; return { t: 'f', n: x.v, args: args }; }
        for (;;) {
          if (isOp(',') || isOp(')')) args.push({ t: 'n', v: 0 }); else args.push(expr()); // 빈 인수는 0
          if (isOp(',')) { p++; continue; }
          if (isOp(')')) { p++; break; }
          throw new Error('괄호가 안 닫힘');
        }
        return { t: 'f', n: x.v, args: args };
      }
      if (x.k === 'op' && x.v === '(') { p++; var e = expr(); if (!isOp(')')) throw new Error('괄호가 안 닫힘'); p++; return e; }
      throw new Error('여기 올 수 없는 글자: ' + x.v);
    }
    var ast = expr(); if (p < t.length) throw new Error('식 뒤에 남은 글자: ' + t[p].v);
    return ast;
  }
  // 식이 가리키는 칸·범위·함수 이름 모으기
  function walk(n, fn) { if (!n) return; fn(n); if (n.t === 'o') { walk(n.l, fn); walk(n.r, fn); } else if (n.t === 'u') walk(n.x, fn); else if (n.t === 'f') n.args.forEach(function (a) { walk(a, fn); }); }
  function cellsOfRange(a, b) {
    var x = CELL.exec(a), y = CELL.exec(b), c1 = Math.min(colNo(x[1]), colNo(y[1])), c2 = Math.max(colNo(x[1]), colNo(y[1])), r1 = Math.min(+x[2], +y[2]), r2 = Math.max(+x[2], +y[2]), out = [];
    for (var r = r1; r <= r2; r++) for (var c = c1; c <= c2; c++) out.push(colName(c) + r);
    return out;
  }

  // ---------- 계산 ----------
  var num = function (v) { if (isErr(v)) return v; if (v == null || v === '') return 0; if (typeof v === 'number') return v; if (typeof v === 'boolean') return v ? 1 : 0; var s = String(v).replace(/,/g, '').trim(); if (s !== '' && isFinite(+s)) return +s; return new Err('#VALUE!'); };
  var flat = function (args) { var o = []; args.forEach(function (a) { if (Array.isArray(a)) a.forEach(function (x) { o.push(x); }); else o.push(a); }); return o; };
  var firstErr = function (list) { for (var i = 0; i < list.length; i++) if (isErr(list[i])) return list[i]; return null; };
  var nums = function (args) { // SUM 처럼 범위 안의 글자·빈칸은 건너뛴다
    var o = []; args.forEach(function (a) { if (Array.isArray(a)) a.forEach(function (x) { if (typeof x === 'number' || isErr(x)) o.push(x); }); else if (a != null && a !== '') o.push(num(a)); });
    return o;
  };
  // 엑셀 반올림: ROUND는 5에서 0에서 먼 쪽, ROUNDUP은 0에서 먼 쪽, ROUNDDOWN은 0 쪽
  var roundTo = function (v, d, mode) {
    var f = Math.pow(10, d), x = v * f, sign = x < 0 ? -1 : 1, a = Math.abs(x);
    var r = mode === 'up' ? Math.ceil(a - 1e-9) : mode === 'down' ? Math.floor(a + 1e-9) : Math.round(a + 1e-9);
    return sign * r / f;
  };
  var FN = {
    SUM: function (a) { var n = nums(a), e = firstErr(n); if (e) return e; return n.reduce(function (s, x) { return s + x; }, 0); },
    PRODUCT: function (a) { var n = nums(a), e = firstErr(n); if (e) return e; return n.reduce(function (s, x) { return s * x; }, 1); },
    AVERAGE: function (a) { var n = nums(a), e = firstErr(n); if (e) return e; return n.length ? n.reduce(function (s, x) { return s + x; }, 0) / n.length : new Err('#DIV/0!'); },
    MAX: function (a) { var n = nums(a), e = firstErr(n); if (e) return e; return n.length ? Math.max.apply(null, n) : 0; },
    MIN: function (a) { var n = nums(a), e = firstErr(n); if (e) return e; return n.length ? Math.min.apply(null, n) : 0; },
    COUNT: function (a) { return flat(a).filter(function (x) { return typeof x === 'number'; }).length; },
    COUNTA: function (a) { return flat(a).filter(function (x) { return x != null && x !== ''; }).length; },
    ABS: function (a) { var v = num(a[0]); return isErr(v) ? v : Math.abs(v); },
    INT: function (a) { var v = num(a[0]); return isErr(v) ? v : Math.floor(v); },
    ROUND: function (a) { var v = num(a[0]), d = num(a[1]); return isErr(v) ? v : isErr(d) ? d : roundTo(v, d); },
    ROUNDUP: function (a) { var v = num(a[0]), d = num(a[1]); return isErr(v) ? v : isErr(d) ? d : roundTo(v, d, 'up'); },
    ROUNDDOWN: function (a) { var v = num(a[0]), d = num(a[1]); return isErr(v) ? v : isErr(d) ? d : roundTo(v, d, 'down'); },
    TRUNC: function (a) { var v = num(a[0]), d = a.length > 1 ? num(a[1]) : 0; return isErr(v) ? v : roundTo(v, d, 'down'); },
    AND: function (a) { var f = flat(a), e = firstErr(f); if (e) return e; return f.every(function (x) { return !!num(x); }); },
    OR: function (a) { var f = flat(a), e = firstErr(f); if (e) return e; return f.some(function (x) { return !!num(x); }); },
    NOT: function (a) { var v = num(a[0]); return isErr(v) ? v : !v; },
    ISBLANK: function (a) { return a[0] == null || a[0] === ''; },
    ISNUMBER: function (a) { return typeof a[0] === 'number'; },
    ISERROR: function (a) { return isErr(a[0]); }
  };
  var LAZY = { IF: 1, IFERROR: 1, IFNA: 1 };
  function one(v) { return Array.isArray(v) ? (v.length ? v[0] : null) : v; } // 범위가 값 자리에 오면 첫 칸
  function evaluate(n, ctx) {
    switch (n.t) {
      case 'n': return n.v; case 's': return n.v; case 'b': return n.v; case 'e': return new Err(n.v);
      case 'c': return ctx.cell(n.s, n.a);
      case 'r': return cellsOfRange(n.a, n.b).map(function (a) { return ctx.cell(n.s, a); });
      case 'u': { var x = num(one(evaluate(n.x, ctx))); return isErr(x) ? x : -x; }
      case 'o': {
        var l = one(evaluate(n.l, ctx)), r = one(evaluate(n.r, ctx));
        if (n.op === '&') { if (isErr(l)) return l; if (isErr(r)) return r; return String(l == null ? '' : l) + String(r == null ? '' : r); }
        if (/^(=|<>|<|>|<=|>=)$/.test(n.op)) {
          if (isErr(l)) return l; if (isErr(r)) return r;
          var a = l == null ? (typeof r === 'string' ? '' : 0) : l, b = r == null ? (typeof l === 'string' ? '' : 0) : r;
          if (typeof a === 'string' && typeof b === 'string') { a = a.toLowerCase(); b = b.toLowerCase(); }
          else if (typeof a !== typeof b) { var rank = function (v) { return typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2; }; a = rank(a); b = rank(b); }
          return n.op === '=' ? a === b : n.op === '<>' ? a !== b : n.op === '<' ? a < b : n.op === '>' ? a > b : n.op === '<=' ? a <= b : a >= b;
        }
        l = num(l); if (isErr(l)) return l; r = num(r); if (isErr(r)) return r;
        if (n.op === '+') return l + r; if (n.op === '-') return l - r; if (n.op === '*') return l * r;
        if (n.op === '/') return r === 0 ? new Err('#DIV/0!') : l / r;
        return Math.pow(l, r);
      }
      case 'f': {
        if (n.n === 'IF') { var c = one(evaluate(n.args[0], ctx)); if (isErr(c)) return c; c = num(c); if (isErr(c)) return c; return c ? (n.args[1] ? one(evaluate(n.args[1], ctx)) : true) : (n.args[2] ? one(evaluate(n.args[2], ctx)) : false); }
        if (n.n === 'IFERROR' || n.n === 'IFNA') { var v = one(evaluate(n.args[0], ctx)); return isErr(v) && (n.n === 'IFERROR' || v.err === '#N/A') ? (n.args[1] ? one(evaluate(n.args[1], ctx)) : '') : v; }
        var fn = FN[n.n]; if (!fn) return new Err('#NAME?');
        return fn(n.args.map(function (a) { return evaluate(a, ctx); }));
      }
    }
    return new Err('#VALUE!');
  }
  var supported = function (name) { return !!(FN[name] || LAZY[name]); };

  // ---------- 모형(칸 묶음) 계산기 ----------
  // model = { names: { '시트 이름': 'sid' }, cells: { 'sid!A1': 숫자 | '글자' | '=수식' | {i:1}(입력칸) } }
  // input(key) → 그 입력칸의 지금 값(숫자·null)
  function Engine(model, input) { this.m = model; this.input = input; this.memo = {}; this.ast = {}; }
  Engine.prototype.reset = function () { this.memo = {}; };
  Engine.prototype.val = function (key) {
    var memo = this.memo;
    if (Object.prototype.hasOwnProperty.call(memo, key)) return memo[key] === Engine.BUSY ? new Err('#순환') : memo[key];
    var c = this.m.cells[key], v, self = this;
    if (c === undefined || c === null) v = null;
    else if (typeof c === 'object') v = this.input(key);
    else if (typeof c === 'string' && c.charAt(0) === '=') {
      memo[key] = Engine.BUSY;
      var sid = key.slice(0, key.indexOf('!')), ast = this.ast[key];
      try {
        if (!ast) ast = this.ast[key] = parse(c);
        v = one(evaluate(ast, { cell: function (s, a) { var id = s == null ? sid : self.m.names[s]; return id == null ? new Err('#REF!') : self.val(id + '!' + a); } }));
      } catch (e) { v = new Err('#수식'); }
    } else v = c;
    memo[key] = v;
    return v;
  };
  Engine.BUSY = {};

  // 허브패스 공통 목록 시트의 칸(단가 · 수량 입력칸 · 금액 = 단가×수량 · 맨 아래 합계)을 계산 묶음에 넣는다.
  // 품목이 800개가 넘어 양식에 담아 두면 무거우므로, 양식에는 품목 줄만 두고 쓸 때 이 함수로 칸을 만든다.
  function addHub(model, sheets) {
    sheets.forEach(function (s, i) {
      if (!s.hub) return;
      s.rows.forEach(function (x) { model.cells[i + '!' + s.cols.price + x.r] = x.price; model.cells[i + '!' + s.cols.qty + x.r] = { i: 1 }; model.cells[i + '!' + s.cols.amt + x.r] = '=' + s.cols.price + x.r + '*' + s.cols.qty + x.r; });
      model.cells[i + '!' + s.totalCell] = '=SUM(' + s.cols.amt + '2:' + s.cols.amt + (s.rows.length + 1) + ')';
    });
    return model;
  }
  // 옛 양식으로 저장된 입력값을 지금 양식에 맞춘다: 공통 목록으로 옮긴 품목의 옛 이름('시트순번:행')을 'h:품목코드'로 바꾼다.
  // 같은 품목으로 가는 옛 줄이 둘이면 더하고, 새 이름으로 이미 넣은 값이 있으면 그 값을 둔다. 바꾼 줄 수를 돌려준다.
  function migrate(form, data) {
    var map = form && form.moved, add = {}, n = 0;
    if (!map || !data) return 0;
    Object.keys(data).forEach(function (k) {
      var code = map[k]; if (code == null) return;
      var e = data[k]; delete data[k]; n++;
      if (e && typeof e.q === 'number') add[code] = (add[code] || 0) + e.q;
    });
    Object.keys(add).forEach(function (code) { var t = 'h:' + code; if (!(data[t] && data[t].q != null)) data[t] = { q: add[code] }; });
    return n;
  }
  var api = { addHub: addHub, migrate: migrate, parse: parse, walk: walk, cellsOfRange: cellsOfRange, evaluate: evaluate, Engine: Engine, Err: Err, isErr: isErr, supported: supported, colNo: colNo, colName: colName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Calc = api;
})(typeof window !== 'undefined' ? window : this);
