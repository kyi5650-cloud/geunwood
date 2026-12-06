/* 목재 견적 계산 모듈 — 화면과 분리된 순수 계산 함수 */
(function (g) {
  'use strict';
  var C = {};

  C.UNITS = ['재', 'm³', '개', '장', '단'];

  C.num = function (v) {
    var n = parseFloat(String(v == null ? '' : v).replace(/,/g, ''));
    return isFinite(n) ? n : 0;
  };

  C.round = function (n, digits) {
    var p = Math.pow(10, digits || 0);
    return Math.round((n + (n >= 0 ? 1e-9 : -1e-9)) * p) / p;
  };

  /* 금액 반올림 규칙: unit = 1·10·100·1000, mode = round(반올림)·floor(절사)·ceil(올림) */
  C.roundMoney = function (n, unit, mode) {
    unit = unit || 1;
    var x = n / unit;
    var r;
    if (mode === 'floor') r = Math.floor(x + 1e-9);
    else if (mode === 'ceil') r = Math.ceil(x - 1e-9);
    else r = Math.round(x + 1e-9);
    return r * unit;
  };

  /* 1개당 재수 = 두께(mm) × 폭(mm) × 길이(m) ÷ 나누기 값(기본 3,240) */
  C.jaePerPiece = function (t, w, l, divisor) {
    t = C.num(t); w = C.num(w); l = C.num(l);
    if (t <= 0 || w <= 0 || l <= 0) return 0;
    return (t * w * l) / (C.num(divisor) || 3240);
  };

  /* 1개당 루베(m³) = 두께(mm) × 폭(mm) × 길이(m) ÷ 1,000,000 */
  C.m3PerPiece = function (t, w, l) {
    t = C.num(t); w = C.num(w); l = C.num(l);
    if (t <= 0 || w <= 0 || l <= 0) return 0;
    return (t * w * l) / 1e6;
  };

  /*
   * 견적 한 줄 계산
   * item: { t, w, l, qty, unit, price, cost, discount(%) }
   * opt:  { divisor, roundUnit, roundMode }
   */
  C.calcLine = function (item, opt) {
    opt = opt || {};
    var qty = C.num(item.qty);
    var jae = C.round(C.jaePerPiece(item.t, item.w, item.l, opt.divisor) * qty, 2);
    var m3 = C.round(C.m3PerPiece(item.t, item.w, item.l) * qty, 4);
    var billQty;
    if (item.unit === '재') billQty = jae;
    else if (item.unit === 'm³') billQty = m3;
    else billQty = qty;
    var price = C.num(item.price);
    var cost = C.num(item.cost);
    var disc = Math.min(Math.max(C.num(item.discount), 0), 100);
    var gross = billQty * price;
    var amount = C.roundMoney(gross * (1 - disc / 100), opt.roundUnit, opt.roundMode);
    var costAmount = Math.round(billQty * cost);
    return { qty: qty, jae: jae, m3: m3, billQty: billQty, gross: gross, amount: amount, costAmount: costAmount };
  };

  /*
   * 견적서 전체 계산
   * q: { items[], delivery, cutting, etcAmount, vatMode: 'separate' | 'included' | 'none' }
   */
  C.calcQuote = function (q, opt) {
    var lines = (q.items || []).map(function (it) { return C.calcLine(it, opt); });
    var itemsSum = 0, costSum = 0, jaeSum = 0, m3Sum = 0;
    lines.forEach(function (l, i) {
      itemsSum += l.amount; costSum += l.costAmount;
      /* 합판(장)·묶음(단)은 재수·루베 합계에서 제외 */
      var u = q.items[i].unit;
      if (u !== '장' && u !== '단') { jaeSum += l.jae; m3Sum += l.m3; }
    });
    var extras = C.num(q.delivery) + C.num(q.cutting) + C.num(q.etcAmount);
    var sum = itemsSum + extras;
    var supply, vat, total;
    if (q.vatMode === 'included') {
      total = sum; supply = Math.round(sum / 1.1); vat = total - supply;
    } else if (q.vatMode === 'none') {
      supply = sum; vat = 0; total = sum;
    } else {
      supply = sum; vat = Math.floor(sum * 0.1); total = supply + vat;
    }
    var margin = itemsSum - costSum;
    var marginRate = itemsSum > 0 ? margin / itemsSum : 0;
    return {
      lines: lines, itemsSum: itemsSum, extras: extras, sum: sum,
      supply: supply, vat: vat, total: total,
      costSum: costSum, margin: margin, marginRate: marginRate,
      jaeSum: C.round(jaeSum, 2), m3Sum: C.round(m3Sum, 4)
    };
  };

  /* 금액을 한글로: 1234500 → "일백이십삼만사천오백" */
  C.toKoreanMoney = function (n) {
    n = Math.floor(Math.abs(C.num(n)));
    if (n === 0) return '영';
    var digits = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
    var small = ['', '십', '백', '천'];
    var big = ['', '만', '억', '조'];
    var out = '';
    var group = 0;
    while (n > 0) {
      var chunk = n % 10000;
      if (chunk > 0) {
        var s = '';
        for (var i = 0; i < 4; i++) {
          var d = Math.floor(chunk / Math.pow(10, i)) % 10;
          if (d > 0) s = digits[d] + small[i] + s;
        }
        out = s + big[group] + out;
      }
      n = Math.floor(n / 10000);
      group++;
    }
    return out;
  };

  C.fmt = function (n, digits) {
    var v = C.num(n);
    return v.toLocaleString('ko-KR', { minimumFractionDigits: digits || 0, maximumFractionDigits: digits || 0 });
  };

  g.WoodCalc = C;
})(typeof window !== 'undefined' ? window : globalThis);
