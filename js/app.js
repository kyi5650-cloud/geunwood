/* 목재 견적 프로그램 — 화면 */
(function () {
  'use strict';
  var C = window.WoodCalc;
  var S = window.WoodStore;
  var D = null;
  var view = document.getElementById('view');

  /* 휴대폰 화면: 표를 카드 모양으로 보일 때 각 칸에 제목 붙이기 */
  function labelTables() {
    $all('table.t').forEach(function (tb) {
      var heads = Array.prototype.map.call(tb.querySelectorAll('thead th'), function (th) { return th.textContent.trim(); });
      Array.prototype.forEach.call(tb.querySelectorAll('tbody tr'), function (tr) {
        var cells = tr.children;
        if (cells.length === 1) return;
        for (var i = 0; i < cells.length; i++) if (!cells[i].hasAttribute('data-label')) cells[i].setAttribute('data-label', heads[i] || '');
      });
    });
  }
  new MutationObserver(function () { labelTables(); }).observe(view, { childList: true, subtree: true });
  var STATUSES = ['작성', '발송', '수주', '실패'];

  /* ---------- 공통 도우미 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function won(n) { return C.fmt(n) + '원'; }
  function v(x) { return x === 0 ? '0' : (x == null ? '' : esc(x)); }
  function pct(r) { return (r * 100).toFixed(1) + '%'; }

  var toastTimer;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  /* 파일 내려받기: 이 PC 버전은 바로 저장, Claude 링크 버전은 저장 확인 창을 거침 */
  function download(name, content, type) {
    var blob = content instanceof Blob ? content : new Blob([content], { type: type || 'text/plain' });
    if (S.isOnlineHost()) {
      return window.claude.use('downloads').then(function (dl) {
        if (!dl) throw { code: 'unavailable' };
        return dl.save({ filename: name, data: blob });
      }).then(function () { return true; }, function (err) {
        if (err && err.code === 'declined') return false;
        uiAlert('이 화면에서는 파일을 저장할 수 없습니다.' + (err && err.code ? ' (' + err.code + ')' : ''));
        return false;
      });
    }
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return Promise.resolve(true);
  }

  /* ===== 휴대폰: 이미지·PDF는 "내려받기" 대신 휴대폰 공유 창으로 =====
     휴대폰 앱(홈 화면 아이콘)·삼성 인터넷은 임시 주소(blob) 내려받기를 못 해서
     "지원하지 않는 파일 형식"이 뜸 → 공유 창(카카오톡·갤러리 저장)을 씀 */
  var isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') ||
    (/Macintosh/.test(navigator.userAgent || '') && navigator.maxTouchPoints > 1);
  function canShareFile(file) {
    try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [file] })); } catch (e) { return false; }
  }
  /* 파일 내보내기: 컴퓨터는 바로 저장, 휴대폰은 공유 창 → 안 되면 화면에 크게 띄워 길게 눌러 저장 */
  function saveOrShare(name, blob) {
    if (!isMobile || S.isOnlineHost()) return download(name, blob);
    var file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
    if (!canShareFile(file)) return showFileSheet(name, blob, file, false);
    return navigator.share({ files: [file], title: name }).then(function () { return true; }, function (err) {
      if (err && err.name === 'AbortError') return false;          /* 사용자가 공유 창을 닫음 */
      return showFileSheet(name, blob, file, true);                  /* 시간이 지나 막힘 등 → 버튼으로 다시 */
    });
  }
  /* 화면에 파일 띄우기: 이미지는 길게 눌러 저장, [보내기·저장] 버튼으로 공유 창 다시 열기 */
  function showFileSheet(name, blob, file, shareOk) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(blob), isImg = /^image\//.test(blob.type);
      var dlg = document.createElement('dialog');
      dlg.className = 'ui-modal file-sheet';
      dlg.innerHTML = '<form method="dialog">' +
        '<h2 style="margin-top:0">' + (isImg ? '견적서 이미지' : 'PDF 파일') + '</h2>' +
        (isImg ? '<img src="' + url + '" alt="" class="file-sheet-img"><p class="small">그림을 <b>길게 누르면</b> [이미지 저장]이 나옵니다.</p>'
               : '<p class="small">' + esc(name) + '</p>') +
        '<div class="actions">' +
        '<button class="btn" value="close">닫기</button>' +
        (shareOk || canShareFile(file) ? '<button class="btn primary" value="share" type="button" id="fsShare">카톡 등으로 보내기·저장</button>' : '') +
        (!isImg ? '<a class="btn primary" href="' + url + '" target="_blank" rel="noopener">PDF 열기</a>' : '') +
        '</div></form>';
      document.body.appendChild(dlg);
      var sh = $('#fsShare', dlg);
      if (sh) sh.addEventListener('click', function () {
        navigator.share({ files: [file], title: name }).then(function () { dlg.close(); }, function () {});
      });
      dlg.addEventListener('close', function () { setTimeout(function () { URL.revokeObjectURL(url); }, 60000); dlg.remove(); resolve(false); });
      dlg.showModal();
    });
  }

  /* 화면 안 대화상자 (브라우저 기본 alert/confirm/prompt 대신) */
  function modal(opts) {
    return new Promise(function (resolve) {
      var dlg = document.createElement('dialog');
      dlg.className = 'ui-modal';
      var btns = opts.buttons.slice().reverse();
      dlg.innerHTML = '<form method="dialog">' +
        (opts.title ? '<h2 style="margin-top:0">' + esc(opts.title) + '</h2>' : '') +
        '<p class="modal-msg">' + esc(opts.message).replace(/\n/g, '<br>') + '</p>' +
        (opts.input ? '<input class="modal-input" type="' + (opts.input === 'password' ? 'password' : 'text') + '" autocomplete="off">' : '') +
        '<div class="actions modal-actions">' + btns.map(function (b, i) {
          return '<button class="btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : '') + '" value="' + i + '">' + esc(b.label) + '</button>';
        }).join('') + '</div></form>';
      document.body.appendChild(dlg);
      var done = false;
      function finish(val) { if (done) return; done = true; dlg.close(); dlg.remove(); resolve(val); }
      $('form', dlg).addEventListener('submit', function (e) {
        e.preventDefault();
        var idx = e.submitter ? Number(e.submitter.value) : 0;
        var b = btns[idx] || btns[0];
        finish(b.value === '__input' ? $('.modal-input', dlg).value : b.value);
      });
      dlg.addEventListener('cancel', function (e) { e.preventDefault(); finish(opts.cancelValue); });
      dlg.showModal();
      var focusEl = $('.modal-input', dlg) || $('.modal-actions .btn', dlg);
      if (focusEl) focusEl.focus();
    });
  }
  function uiAlert(msg) { return modal({ message: msg, buttons: [{ label: '확인', value: true, primary: true }], cancelValue: true }); }
  function uiConfirm(msg, okLabel, danger) {
    return modal({ message: msg, buttons: [{ label: '취소', value: false }, { label: okLabel || '확인', value: true, primary: true, danger: !!danger }], cancelValue: false });
  }
  function uiChoice(msg, a, b) {
    return modal({ message: msg, buttons: [{ label: b, value: 'b' }, { label: a, value: 'a', primary: true }], cancelValue: null });
  }
  function uiPrompt(msg, type) {
    return modal({ message: msg, input: type || 'text', buttons: [{ label: '취소', value: null }, { label: '확인', value: '__input', primary: true }], cancelValue: null });
  }

  /* 세션 저장(관리자 모드 기억) — 막혀 있으면 메모리로 대신 */
  var memStore = {};
  function sGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return memStore[k] || null; } }
  function sSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { memStore[k] = v; } }
  function sDel(k) { try { sessionStorage.removeItem(k); } catch (e) { delete memStore[k]; } }

  /* 캔버스(견적서 이미지)를 A4 PDF로 — 길면 여러 쪽으로 나눔 */
  function canvasToPdf(canvas) {
    var pageW = 595.28, pageH = 841.89, margin = 28;
    var drawW = pageW - margin * 2;
    var sliceH = Math.floor(canvas.width * (pageH - margin * 2) / drawW);
    var enc = new TextEncoder();
    var parts = [], offsets = [], pos = 0;
    function add(x) { var b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); pos += b.length; }
    function jpegBytes(c) {
      var b64 = c.toDataURL('image/jpeg', 0.92).split(',')[1];
      var bin = atob(b64), out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    var pages = [];
    for (var y = 0; y < canvas.height; y += sliceH) {
      var h = Math.min(sliceH, canvas.height - y);
      var c = document.createElement('canvas');
      c.width = canvas.width; c.height = h;
      var g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, h);
      g.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
      pages.push({ w: c.width, h: h, jpg: jpegBytes(c) });
    }
    var n = pages.length;
    /* 객체 번호: 1 카탈로그, 2 페이지 목록, 이후 쪽마다 (페이지, 내용, 이미지) */
    add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    function obj(num, body) { offsets[num] = pos; add(num + ' 0 obj\n'); body(); add('\nendobj\n'); }
    obj(1, function () { add('<< /Type /Catalog /Pages 2 0 R >>'); });
    var kids = pages.map(function (_, i) { return (3 + i * 3) + ' 0 R'; }).join(' ');
    obj(2, function () { add('<< /Type /Pages /Kids [' + kids + '] /Count ' + n + ' >>'); });
    pages.forEach(function (pg, i) {
      var pNum = 3 + i * 3, cNum = pNum + 1, iNum = pNum + 2;
      var dh = drawW * pg.h / pg.w;
      var content = 'q ' + drawW.toFixed(2) + ' 0 0 ' + dh.toFixed(2) + ' ' + margin + ' ' + (pageH - margin - dh).toFixed(2) + ' cm /Im0 Do Q';
      obj(pNum, function () { add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pageW + ' ' + pageH + '] /Resources << /XObject << /Im0 ' + iNum + ' 0 R >> >> /Contents ' + cNum + ' 0 R >>'); });
      obj(cNum, function () { add('<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream'); });
      obj(iNum, function () {
        add('<< /Type /XObject /Subtype /Image /Width ' + pg.w + ' /Height ' + pg.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + pg.jpg.length + ' >>\nstream\n');
        add(pg.jpg); add('\nendstream');
      });
    });
    var total = 3 + n * 3;
    var xref = pos;
    var x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
    for (var k = 1; k < total; k++) x += String(offsets[k]).padStart(10, '0') + ' 00000 n \n';
    add(x + 'trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF');
    return new Blob(parts, { type: 'application/pdf' });
  }

  function spec(it) {
    var t = C.num(it.t), w = C.num(it.w), l = C.num(it.l);
    if (!t && !w && !l) return '';
    if (it.unit === '장') return t + 'T ' + w + '×' + Math.round(l * 1000);
    return t + '×' + w + '×' + l + 'm';
  }

  function billLabel(it, line) {
    if (it.unit === '재') return C.fmt(line.jae, 2) + '재';
    if (it.unit === 'm³') return C.fmt(line.m3, 4) + 'm³';
    return C.fmt(line.qty, line.qty % 1 ? 2 : 0) + (it.unit || '');
  }

  function productLabel(p) {
    var s = spec(p);
    return p.code + ' | ' + p.name + (s ? ' | ' + s : '') + ' | ' + p.unit;
  }

  function findCustomer(id) { return D.customers.find(function (c) { return c.id === id; }); }
  function findQuote(id) { return D.quotes.find(function (q) { return q.id === id; }); }

  /* ---------- 관리자 / 직원 모드 ---------- */
  function isAdmin() { return sGet('wq.admin') === '1'; }
  function applyMode() {
    var a = isAdmin();
    document.body.classList.toggle('is-admin', a);
    var b = $('#modeBtn');
    $('#modeText').innerHTML = (a ? '관리자' : '직원') + '<span class="mode-suffix"> 모드</span>';
    b.classList.toggle('admin', a);
    b.title = a ? '눌러서 직원 모드로 전환' : '눌러서 관리자 모드로 전환 (매입가·마진 보기, 단가 수정)';
  }
  $('#modeBtn').addEventListener('click', function () {
    if (!D) return;
    if (isAdmin()) {
      sDel('wq.admin'); applyMode(); if (current !== 'quote') route();
      return;
    }
    var pin = D.settings.adminPin;
    (pin ? uiPrompt('관리자 PIN을 입력하세요', 'password') : Promise.resolve(null)).then(function (input) {
      if (pin) {
        if (input === null) return;
        if (input !== pin) { uiAlert('PIN이 맞지 않습니다.'); return; }
      }
      sSet('wq.admin', '1'); applyMode(); if (current !== 'quote') route();
    });
  });

  /* ---------- 라우터 ---------- */
  var current = '';
  var lastHash = '';
  var editorDirty = false;
  var skipGuard = false;

  /* 주소 형식: #home #quotes #new #new-c-<거래처id> #quote-<id> #copy-<id> #preview-<id> #quotes-c-<거래처id> #products #customers #config */
  function parseHash() {
    var h = (location.hash || '').replace(/^#\/?/, '') || 'home';
    var m;
    if (h === 'new') return { view: 'quote', a: 'new', nav: 'new' };
    if ((m = h.match(/^new-c-([\w]+)$/))) return { view: 'quote', a: 'new', q: { c: m[1] }, nav: 'new' };
    if ((m = h.match(/^quote-([\w]+)$/))) return { view: 'quote', a: m[1], nav: 'quotes' };
    if ((m = h.match(/^copy-([\w]+)$/))) return { view: 'quote', a: 'copy', b: m[1], nav: 'quotes' };
    if ((m = h.match(/^preview-([\w]+)$/))) return { view: 'preview', a: m[1], nav: 'quotes' };
    if ((m = h.match(/^quotes-c-([\w]+)$/))) {
      var c = D.customers.find(function (x) { return x.id === m[1]; });
      return { view: 'quotes', q: { c: c ? c.name : '' }, nav: 'quotes' };
    }
    if (h === 'config') return { view: 'settings', nav: 'settings' };
    if (['quotes', 'products', 'customers'].indexOf(h) >= 0) return { view: h, nav: h, q: {} };
    return { view: 'home', nav: 'home' };
  }

  function route(keepScroll) {
    if (!D) return;
    if (skipGuard) { skipGuard = false; return; }
    if (editorDirty && location.hash !== lastHash) {
      var target = location.hash;
      skipGuard = true;
      location.hash = lastHash;
      uiConfirm('저장하지 않은 견적 내용이 있습니다. 이동하면 사라집니다. 이동할까요?', '이동').then(function (ok) {
        if (ok) { editorDirty = false; location.hash = target; }
      });
      return;
    }
    lastHash = location.hash;
    var r = parseHash();
    current = r.view;
    $all('[data-nav]').forEach(function (a) { a.classList.toggle('active', a.dataset.nav === r.nav); });
    $('#brandName').textContent = D.settings.companyName || '근우드';
    if (keepScroll !== true) window.scrollTo(0, 0);
    switch (r.view) {
      case 'quotes': return renderQuotes(r.q || {});
      case 'quote': return renderEditor(r.a, r.b, r.q);
      case 'preview': return renderPreview(r.a);
      case 'products': return renderProducts();
      case 'customers': return renderCustomers();
      case 'settings': return renderSettings();
      default: return renderHome();
    }
  }
  window.addEventListener('hashchange', function () { route(); });
  window.addEventListener('beforeunload', function (e) {
    if (editorDirty) { e.preventDefault(); e.returnValue = ''; }
  });

  /* ---------- 홈 ---------- */
  function renderHome() {
    var today = S.today();
    var month = today.slice(0, 7);
    var qs = D.quotes;
    var todayQs = qs.filter(function (q) { return q.date === today; });
    var waiting = qs.filter(function (q) { return q.status === '발송'; })
      .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var monthQs = qs.filter(function (q) { return (q.date || '').slice(0, 7) === month; });
    var won_ = monthQs.filter(function (q) { return q.status === '수주'; });
    var decided = monthQs.filter(function (q) { return q.status !== '작성'; });
    var wonSum = won_.reduce(function (s, q) { return s + (q.totals ? q.totals.total : 0); }, 0);
    var winRate = decided.length ? won_.length / decided.length : 0;
    var expired = waiting.filter(function (q) { return q.validUntil && q.validUntil < today; });

    view.innerHTML =
      '<div class="row" style="margin-bottom:16px"><h1 style="margin:0">오늘의 견적</h1><span class="spacer"></span>' +
      '<a class="btn primary" href="#new">+ 새 견적 작성</a></div>' +
      '<div class="stats">' +
      stat('오늘 작성한 견적', todayQs.length + '건') +
      stat('응답 대기(발송)', waiting.length + '건') +
      stat(month.replace('-', '년 ') + '월 수주 금액', won(wonSum)) +
      stat(month.replace('-', '년 ') + '월 수주율', decided.length ? pct(winRate) + ' (' + won_.length + '/' + decided.length + ')' : '-') +
      '</div>' +
      '<div class="card"><h2 style="margin-top:0">응답 대기 중인 견적</h2>' +
      (expired.length ? '<p class="small" style="color:var(--warn)">유효기한이 지난 견적이 ' + expired.length + '건 있습니다. 단가를 다시 확인해 재견적하세요.</p>' : '') +
      (waiting.length ? quoteTable(waiting.slice(0, 15)) : '<p class="muted">발송 후 답을 기다리는 견적이 없습니다.</p>') +
      '</div>' +
      '<div class="card"><h2 style="margin-top:0">오늘 작성한 견적</h2>' +
      (todayQs.length ? quoteTable(todayQs) : '<p class="muted">아직 오늘 작성한 견적이 없습니다.</p>') +
      '</div>';
    bindQuoteTable(view);
  }
  function stat(k, val) { return '<div class="stat"><div class="k">' + esc(k) + '</div><div class="v">' + esc(val) + '</div></div>'; }

  /* ---------- 견적 목록 ---------- */
  var qFilter = { text: '', status: '', from: '', to: '' };

  function itemSummary(q) {
    var items = (q.items || []).filter(function (i) { return i.name; });
    if (!items.length) return '';
    return items[0].name + (items.length > 1 ? ' 외 ' + (items.length - 1) + '건' : '');
  }

  function quoteTable(list) {
    var today = S.today();
    var rows = list.map(function (q) {
      var t = q.totals || {};
      var exp = q.status === '발송' && q.validUntil && q.validUntil < today;
      return '<tr data-id="' + q.id + '">' +
        '<td class="nowrap"><a href="#quote-' + q.id + '">' + esc(q.no) + '</a></td>' +
        '<td class="nowrap">' + esc(q.date) + (exp ? ' <span class="small" style="color:var(--warn)">기한 지남</span>' : '') + '</td>' +
        '<td>' + esc(q.customerName) + '</td>' +
        '<td>' + esc(itemSummary(q)) + '</td>' +
        '<td class="num">' + won(t.total || 0) + '</td>' +
        '<td class="num admin-only">' + (t.itemsSum ? pct(t.marginRate || 0) : '-') + '</td>' +
        '<td><select data-act="status" class="small">' + STATUSES.map(function (s) {
          return '<option' + (s === q.status ? ' selected' : '') + '>' + s + '</option>';
        }).join('') + '</select></td>' +
        '<td class="nowrap">' +
        '<a class="btn sm" href="#preview-' + q.id + '">견적서</a> ' +
        '<a class="btn sm" href="#copy-' + q.id + '">복사·재견적</a> ' +
        '<button class="btn sm danger" data-act="del">삭제</button>' +
        '</td></tr>';
    }).join('');
    return '<div class="table-wrap"><table class="t"><thead><tr>' +
      '<th>견적번호</th><th>작성일</th><th>거래처</th><th>품목</th><th class="num">합계</th><th class="num admin-only">마진율</th><th>상태</th><th></th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function bindQuoteTable(root) {
    $all('select[data-act=status]', root).forEach(function (sel) {
      sel.addEventListener('change', function () {
        var q = findQuote(sel.closest('tr').dataset.id);
        q.status = sel.value; q.updatedAt = new Date().toISOString();
        S.save(); toast(q.no + ' → ' + q.status);
      });
    });
    $all('button[data-act=del]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        var q = findQuote(b.closest('tr').dataset.id);
        uiConfirm(q.no + ' (' + q.customerName + ') 견적을 삭제할까요? 되돌릴 수 없습니다.', '삭제', true).then(function (ok) {
          if (!ok) return;
          unshareIfAny(q);
          D.quotes = D.quotes.filter(function (x) { return x !== q; });
          S.save(); toast('삭제했습니다'); route(true);
        });
      });
    });
  }

  function renderQuotes(query) {
    if (query.c) { qFilter.text = query.c; }
    view.innerHTML =
      '<div class="row" style="margin-bottom:16px"><h1 style="margin:0">견적 목록</h1><span class="spacer"></span>' +
      '<button class="btn" id="exportQuotes">엑셀(CSV) 내보내기</button>' +
      '<a class="btn primary" href="#new">+ 새 견적</a></div>' +
      '<div class="card row">' +
      '<label class="f grow">검색 (견적번호·거래처·품목)<input id="fText" value="' + esc(qFilter.text) + '" placeholder="예: 한빛, 합판, Q-2026"></label>' +
      '<label class="f">상태<select id="fStatus"><option value="">전체</option>' + STATUSES.map(function (s) {
        return '<option' + (qFilter.status === s ? ' selected' : '') + '>' + s + '</option>';
      }).join('') + '</select></label>' +
      '<label class="f">시작일<input type="date" id="fFrom" value="' + esc(qFilter.from) + '"></label>' +
      '<label class="f">종료일<input type="date" id="fTo" value="' + esc(qFilter.to) + '"></label>' +
      '<button class="btn" id="fReset">초기화</button>' +
      '</div><div id="qList"></div>';

    function filtered() {
      var t = qFilter.text.trim().toLowerCase();
      return D.quotes.filter(function (q) {
        if (qFilter.status && q.status !== qFilter.status) return false;
        if (qFilter.from && q.date < qFilter.from) return false;
        if (qFilter.to && q.date > qFilter.to) return false;
        if (t) {
          var hay = [q.no, q.customerName, q.customerPerson].concat((q.items || []).map(function (i) { return i.name; })).join(' ').toLowerCase();
          if (hay.indexOf(t) < 0) return false;
        }
        return true;
      }).sort(function (a, b) { return (b.no || '').localeCompare(a.no || ''); });
    }
    function draw() {
      var list = filtered();
      var sum = list.reduce(function (s, q) { return s + (q.totals ? q.totals.total : 0); }, 0);
      $('#qList').innerHTML = list.length
        ? '<p class="muted small">' + list.length + '건 · 합계 ' + won(sum) + '</p>' + quoteTable(list)
        : '<div class="card muted">조건에 맞는 견적이 없습니다.</div>';
      bindQuoteTable($('#qList'));
    }
    $('#fText').addEventListener('input', function (e) { qFilter.text = e.target.value; draw(); });
    $('#fStatus').addEventListener('change', function (e) { qFilter.status = e.target.value; draw(); });
    $('#fFrom').addEventListener('change', function (e) { qFilter.from = e.target.value; draw(); });
    $('#fTo').addEventListener('change', function (e) { qFilter.to = e.target.value; draw(); });
    $('#fReset').addEventListener('click', function () { qFilter = { text: '', status: '', from: '', to: '' }; location.hash = '#quotes'; renderQuotes({}); });
    $('#exportQuotes').addEventListener('click', function () {
      var rows = [['견적번호', '작성일', '유효기한', '거래처', '상태', '품목', '공급가액', '부가세', '합계'].concat(isAdmin() ? ['매입합계', '이익', '마진율'] : [])];
      filtered().forEach(function (q) {
        var t = q.totals || {};
        var r = [q.no, q.date, q.validUntil, q.customerName, q.status, itemSummary(q), t.supply, t.vat, t.total];
        if (isAdmin()) r = r.concat([t.costSum, t.margin, t.itemsSum ? pct(t.marginRate) : '']);
        rows.push(r);
      });
      download('견적목록_' + S.today() + '.csv', toCSV(rows), 'text/csv;charset=utf-8');
    });
    draw();
  }

  /* ---------- 견적 작성 / 수정 ---------- */
  var ed = null;

  function blankItem(discount) {
    return { productId: '', name: '', t: '', w: '', l: '', qty: '', unit: '개', price: '', cost: '', discount: discount || 0 };
  }

  function newQuote() {
    var s = D.settings;
    var today = S.today();
    return {
      id: '', no: '', date: today, validUntil: S.addDays(today, Number(s.validDays) || 7),
      customerId: '', customerName: '', customerPerson: '', customerPhone: '',
      status: '작성', items: [blankItem(0), blankItem(0), blankItem(0)],
      delivery: '', cutting: '', etcLabel: '기타', etcAmount: '',
      vatMode: s.vatMode || 'separate', notes: s.notes || '', memo: ''
    };
  }

  function setCustomer(q, c) {
    if (c) {
      q.customerId = c.id; q.customerName = c.name; q.customerPerson = c.person || ''; q.customerPhone = c.phone || '';
    } else {
      q.customerId = '';
    }
  }

  function renderEditor(idOrNew, copyFrom, query) {
    if (idOrNew === 'copy') {
      var src = findQuote(copyFrom);
      if (!src) { view.innerHTML = '<div class="card">원본 견적을 찾을 수 없습니다.</div>'; return; }
      ed = newQuote();
      ['customerId', 'customerName', 'customerPerson', 'customerPhone', 'delivery', 'cutting', 'etcLabel', 'etcAmount', 'vatMode', 'notes']
        .forEach(function (k) { ed[k] = src[k]; });
      view.innerHTML = '<div class="card muted">단가 기준을 선택하세요…</div>';
      uiChoice(src.no + ' 견적을 복사합니다.\n현재 단가표 기준으로 단가를 다시 불러올까요?', '현재 단가로 재계산', '원래 단가 그대로').then(function (pick) {
        if (pick === null) { location.hash = '#quotes'; return; }
        ed.items = src.items.map(function (it) {
          var n = JSON.parse(JSON.stringify(it));
          if (pick === 'a' && n.productId) {
            var p = D.products.find(function (x) { return x.id === n.productId; });
            if (p) { n.price = p.price; n.cost = p.cost; }
          }
          return n;
        });
        ed.memo = '원본: ' + src.no;
        editorDirty = true;
        drawEditor();
      });
      return;
    } else if (idOrNew === 'new' || !idOrNew) {
      ed = newQuote();
      if (query && query.c) {
        var c = findCustomer(query.c);
        setCustomer(ed, c);
        var d = S.customerDiscount(c);
        ed.items.forEach(function (it) { it.discount = d; });
      }
      editorDirty = false;
    } else {
      var q = findQuote(idOrNew);
      if (!q) { view.innerHTML = '<div class="card">견적을 찾을 수 없습니다. <a href="#quotes">목록으로</a></div>'; return; }
      ed = JSON.parse(JSON.stringify(q));
      if (!ed.items.length) ed.items.push(blankItem(0));
      editorDirty = false;
    }
    drawEditor();
  }

  function rowHtml(it, i) {
    var units = C.UNITS.map(function (u) { return '<option' + (u === it.unit ? ' selected' : '') + '>' + u + '</option>'; }).join('');
    return '<tr data-i="' + i + '">' +
      '<td class="center muted">' + (i + 1) + '</td>' +
      '<td class="c-name"><input data-k="name" autocomplete="off" value="' + v(it.name) + '" placeholder="품목 검색 또는 직접 입력"></td>' +
      '<td class="c-dim"><input class="n" data-k="t" type="number" step="any" min="0" value="' + v(it.t) + '"></td>' +
      '<td class="c-dim"><input class="n" data-k="w" type="number" step="any" min="0" value="' + v(it.w) + '"></td>' +
      '<td class="c-dim c-len"><input class="n" data-k="l" type="number" step="any" min="0" value="' + mmOf(it.l) + '"></td>' +
      '<td class="c-qty"><input class="n" data-k="qty" type="number" step="any" min="0" value="' + v(it.qty) + '"></td>' +
      '<td class="c-unit"><select data-k="unit">' + units + '</select></td>' +
      '<td class="calc" data-c="bill"></td>' +
      '<td class="c-price"><input class="n" data-k="price" type="number" step="any" min="0" value="' + v(it.price) + '"></td>' +
      '<td class="c-disc"><input class="n" data-k="discount" type="number" step="any" min="0" max="100" value="' + v(it.discount) + '"></td>' +
      '<td class="calc" data-c="amount"></td>' +
      '<td class="c-price admin-only"><input class="n" data-k="cost" type="number" step="any" min="0" value="' + v(it.cost) + '"></td>' +
      '<td class="calc admin-only" data-c="margin"></td>' +
      '<td><button class="btn link" data-act="delrow" tabindex="-1" title="행 삭제">✕</button></td>' +
      '</tr>';
  }

  function drawEditor() {
    var isNew = !ed.id;
    var cust = findCustomer(ed.customerId);
    view.innerHTML =
      '<div class="row" style="margin-bottom:16px"><h1 style="margin:0">' + (isNew ? '새 견적' : '견적 수정 · ' + esc(ed.no)) + '</h1><span class="spacer"></span>' +
      (isNew ? '' : '<a class="btn" href="#preview-' + ed.id + '">견적서 보기</a>') +
      '<a class="btn" href="#quotes">목록</a></div>' +
      '<div class="card"><div class="row">' +
      '<label class="f grow">거래처 (검색 또는 직접 입력)<input id="eCust" autocomplete="off" value="' + v(ed.customerName) + '" placeholder="거래처 상호"></label>' +
      '<label class="f">담당자<input id="ePerson" value="' + v(ed.customerPerson) + '"></label>' +
      '<label class="f">연락처<input id="ePhone" value="' + v(ed.customerPhone) + '"></label>' +
      '<label class="f">작성일<input type="date" id="eDate" value="' + v(ed.date) + '"></label>' +
      '<label class="f">유효기한<input type="date" id="eValid" value="' + v(ed.validUntil) + '"></label>' +
      '<label class="f">상태<select id="eStatus">' + STATUSES.map(function (s) { return '<option' + (s === ed.status ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></label>' +
      '</div><p class="small muted" id="custInfo" style="margin:10px 0 0">' + custInfo(cust) + '</p></div>' +
      '<div class="table-wrap" style="margin-bottom:10px"><table class="t items"><thead><tr>' +
      '<th>No</th><th>품목</th><th class="num">두께(mm)</th><th class="num">폭(mm)</th><th class="num">길이(mm)</th><th class="num">수량(개)</th><th>단위</th>' +
      '<th class="num">계산수량</th><th class="num">단가(원)</th><th class="num">할인%</th><th class="num">금액</th>' +
      '<th class="num admin-only">매입단가</th><th class="num admin-only">마진</th><th></th>' +
      '</tr></thead><tbody id="eRows">' + ed.items.map(rowHtml).join('') + '</tbody></table></div>' +
      '<div class="row" style="margin-bottom:16px">' +
      '<button class="btn" id="addRow">+ 행 추가</button>' +
      '<button class="btn" id="applyDisc">거래처 할인율 전체 적용</button>' +
      '<span class="small muted">팁: 품목 칸을 누르면 단가표 목록이 나옵니다. 이름·코드·수종 일부(예: 합판, P009)를 입력해 좁히고, 눌러서 고르거나 ↑↓ 후 Enter. Enter 키로 다음 칸으로 이동합니다.</span>' +
      '</div>' +
      '<div class="row" style="align-items:flex-start">' +
      '<div class="card grow">' +
      '<div class="row">' +
      '<label class="f">운송비<input id="eDelivery" type="number" step="any" min="0" value="' + v(ed.delivery) + '"></label>' +
      '<label class="f">재단비<input id="eCutting" type="number" step="any" min="0" value="' + v(ed.cutting) + '"></label>' +
      '<label class="f">기타 항목명<input id="eEtcLabel" value="' + v(ed.etcLabel) + '" style="width:110px"></label>' +
      '<label class="f">기타 금액<input id="eEtc" type="number" step="any" value="' + v(ed.etcAmount) + '"></label>' +
      '<label class="f">부가세<select id="eVat">' +
      [['separate', '별도 (공급가 + 10%)'], ['included', '포함 (합계에 포함)'], ['none', '미적용']].map(function (o) {
        return '<option value="' + o[0] + '"' + (ed.vatMode === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></label>' +
      '</div>' +
      '<label class="f" style="margin-top:12px">견적서 비고 (견적서에 인쇄됨)<textarea id="eNotes" rows="3">' + esc(ed.notes) + '</textarea></label>' +
      '<label class="f" style="margin-top:10px">내부 메모 (인쇄 안 됨)<textarea id="eMemo" rows="2">' + esc(ed.memo) + '</textarea></label>' +
      '</div>' +
      '<div class="card totals-card"><div class="totals" id="eTotals"></div>' +
      '<div class="admin-only" style="margin-top:12px"><div class="margin-box" id="eMargin"></div></div>' +
      '<div class="row" style="margin-top:16px;justify-content:flex-end">' +
      (isNew ? '' : '<button class="btn danger" id="eDelete">삭제</button>') +
      '<button class="btn" id="eSave">저장</button>' +
      '<button class="btn primary" id="eSavePreview">저장 후 견적서 보기</button>' +
      '</div></div></div>';

    bindEditor();
    refreshCalc();
  }

  /* 소수는 필요한 만큼만 보여 줌 (3.6, 0.1, 10.8) */
  function fmtN(n) { return Number(C.round(C.num(n), 4)).toLocaleString('ko-KR', { maximumFractionDigits: 4 }); }

  function deviceName(ua) {
    var os = /iPhone/.test(ua) ? '아이폰' : /iPad/.test(ua) ? '아이패드' : /Android/.test(ua) ? '안드로이드' : /Windows/.test(ua) ? '윈도우 PC' : /Mac OS/.test(ua) ? '맥' : '기기';
    var br = /KAKAOTALK/i.test(ua) ? '카카오톡' : /SamsungBrowser/.test(ua) ? '삼성 인터넷' : /Claude\//.test(ua) ? 'Claude 앱' : /Edg\//.test(ua) ? '엣지' : /CriOS|Chrome\//.test(ua) ? '크롬' : /Safari\//.test(ua) ? '사파리' : '';
    return os + (br ? ' · ' + br : '');
  }
  function showShopQr() {
    var box = $('#shopQr'); if (!box) return;
    var draw = function () {
      var q = window.qrcode(0, 'M'); q.addData(S.shopLink()); q.make();
      box.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2 });
    };
    if (window.qrcode) return draw();
    var el = document.createElement('script'); el.src = 'js/qrcode.min.js';
    el.onload = draw; el.onerror = function () { box.textContent = 'QR코드를 만들지 못했습니다.'; };
    document.head.appendChild(el);
  }

  function custInfo(c) {
    if (!c) return '등록되지 않은 거래처는 소매 할인율(' + (D.settings.grades['소매'] || 0) + '%)이 기본으로 적용됩니다.';
    return esc(c.name) + ' · 등급 ' + esc(c.grade) + ' · 적용 할인율 ' + S.customerDiscount(c) + '%' + (c.memo ? ' · ' + esc(c.memo) : '');
  }

  function currentDiscount() {
    return S.customerDiscount(findCustomer(ed.customerId));
  }

  function refreshCalc() {
    var calc = C.calcQuote(ed, S.calcOpt());
    $all('#eRows tr').forEach(function (tr, i) {
      var it = ed.items[i], line = calc.lines[i];
      var hasDims = line.jae > 0;
      var extra = (it.unit !== '재' && it.unit !== 'm³' && hasDims && it.unit !== '장') ? ' <span class="muted small">(' + C.fmt(line.jae, 2) + '재)</span>' : '';
      $('[data-c=bill]', tr).innerHTML = line.qty ? billLabel(it, line) + extra : '';
      $('[data-c=amount]', tr).textContent = line.amount ? C.fmt(line.amount) : '';
      var m = line.amount - line.costAmount;
      $('[data-c=margin]', tr).textContent = line.amount && C.num(it.cost) ? C.fmt(m) : '';
    });
    var vatLabel = ed.vatMode === 'included' ? '(포함)' : ed.vatMode === 'none' ? '(미적용)' : '(별도)';
    $('#eTotals').innerHTML =
      '<div class="k">품목 합계 <span class="small">(' + C.fmt(calc.jaeSum, 2) + '재 · ' + C.fmt(calc.m3Sum, 3) + 'm³)</span></div><div class="v">' + won(calc.itemsSum) + '</div>' +
      '<div class="k">운송·재단·기타</div><div class="v">' + won(calc.extras) + '</div>' +
      '<div class="k">공급가액</div><div class="v">' + won(calc.supply) + '</div>' +
      '<div class="k">부가세 ' + vatLabel + '</div><div class="v">' + won(calc.vat) + '</div>' +
      '<div class="k grand">합계</div><div class="v grand">' + won(calc.total) + '</div>';
    var mb = $('#eMargin');
    mb.classList.toggle('low', calc.itemsSum > 0 && calc.marginRate < 0.1);
    mb.innerHTML = calc.itemsSum > 0
      ? '매입 합계 ' + won(calc.costSum) + ' · 이익 <b>' + won(calc.margin) + '</b> · 마진율 <b>' + pct(calc.marginRate) + '</b>' +
        (calc.marginRate < 0.1 ? '<br><span class="small">마진율이 10% 미만입니다. 단가를 확인하세요.</span>' : '')
      : '품목을 입력하면 마진이 계산됩니다.';
    return calc;
  }

  function markDirty() { editorDirty = true; }


  /* ---------- 검색 목록 (품목·거래처) — 브라우저 기본 목록 대신 직접 그림 ---------- */
  var ac = { box: null, input: null, items: [], idx: -1, onPick: null };
  function acBox() {
    if (!ac.box) {
      ac.box = document.createElement('div');
      ac.box.className = 'ac-box';
      document.body.appendChild(ac.box);
      ac.box.addEventListener('mousedown', function (e) {
        var el = e.target.closest('[data-ac]');
        e.preventDefault();
        if (el) acPick(Number(el.dataset.ac));
      });
    }
    return ac.box;
  }
  function acOpen(input, items, render, onPick, emptyText) {
    var box = acBox();
    ac.input = input; ac.items = items; ac.onPick = onPick; ac.idx = items.length ? 0 : -1;
    box.innerHTML = items.length
      ? items.map(function (it, i) { return '<div class="ac-item' + (i === 0 ? ' on' : '') + '" data-ac="' + i + '">' + render(it) + '</div>'; }).join('')
      : '<div class="ac-empty">' + esc(emptyText || '찾는 항목이 없습니다.') + '</div>';
    var r = input.getBoundingClientRect();
    box.style.display = 'block';
    box.style.minWidth = Math.max(r.width, 300) + 'px';
    var left = r.left, bw = box.offsetWidth;
    if (left + bw > window.innerWidth - 8) left = Math.max(8, window.innerWidth - 8 - bw);
    box.style.left = (left + window.scrollX) + 'px';
    box.style.top = (r.bottom + window.scrollY + 3) + 'px';
    box.scrollTop = 0;
  }
  function acClose() { if (ac.box) ac.box.style.display = 'none'; ac.input = null; ac.idx = -1; }
  function acIsOpen(input) { return !!ac.box && ac.box.style.display === 'block' && ac.input === input; }
  function acMove(d) {
    if (!ac.items.length) return;
    ac.idx = (ac.idx + d + ac.items.length) % ac.items.length;
    $all('.ac-item', ac.box).forEach(function (el, i) {
      el.classList.toggle('on', i === ac.idx);
      if (i === ac.idx) el.scrollIntoView({ block: 'nearest' });
    });
  }
  function acPick(i) { var it = ac.items[i], fn = ac.onPick; acClose(); if (it && fn) fn(it); }
  /* 목록이 열려 있을 때 ↑↓ Enter Esc 처리 — 처리했으면 true */
  function acKey(e) {
    if (!acIsOpen(e.target)) return false;
    if (e.key === 'ArrowDown') { e.preventDefault(); acMove(1); return true; }
    if (e.key === 'ArrowUp') { e.preventDefault(); acMove(-1); return true; }
    if (e.key === 'Escape') { e.preventDefault(); acClose(); return true; }
    if (e.key === 'Enter' && !e.isComposing && ac.idx >= 0) { e.preventDefault(); acPick(ac.idx); return true; }
    return false;
  }
  document.addEventListener('mousedown', function (e) {
    if (ac.box && ac.box.style.display === 'block' && !ac.box.contains(e.target) && e.target !== ac.input) acClose();
  });
  document.addEventListener('focusin', function (e) { if (ac.input && e.target !== ac.input) acClose(); });
  window.addEventListener('hashchange', acClose);
  window.addEventListener('resize', acClose);

  function norm(t) { return String(t || '').toLowerCase().replace(/×/g, 'x').replace(/\s+/g, ' '); }
  function searchProducts(q) {
    var words = norm(q).split(' ').filter(Boolean);
    return D.products.filter(function (p) {
      if (p.active === false) return false;
      var hay = norm([p.code, p.name, p.species, p.type, spec(p), p.unit].join(' '));
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    }).slice(0, 60);
  }
  function searchCustomers(q) {
    var words = norm(q).split(' ').filter(Boolean);
    return D.customers.filter(function (c) {
      var hay = norm([c.code, c.name, c.person, c.phone, c.grade].join(' '));
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    }).slice(0, 60);
  }
  function prodItemHtml(p) {
    var sp = spec(p);
    return '<b>' + esc(p.name) + '</b><span class="ac-sub">' + esc(p.code + (sp ? ' · ' + sp : '') + ' · ' + p.unit) + '</span>' +
      '<span class="ac-price">' + C.fmt(p.price) + '원/' + esc(p.unit) + '</span>';
  }
  function custItemHtml(c) {
    return '<b>' + esc(c.name) + '</b><span class="ac-sub">' + esc([c.grade, c.person, c.phone].filter(Boolean).join(' · ')) + '</span>';
  }

  function bindEditor() {
    var tbody = $('#eRows');

    tbody.addEventListener('input', function (e) {
      var k = e.target.dataset.k;
      if (!k) return;
      var i = Number(e.target.closest('tr').dataset.i);
      ed.items[i][k] = k === 'l' ? mToStore(e.target.value) : e.target.value;   /* 길이는 mm로 입력, 저장은 m */
      if (k === 'name') {
        var p = matchProduct(e.target.value);
        if (p) { fillFromProduct(i, p); }
        else openProdList(e.target);
      }
      markDirty();
      refreshCalc();
    });
    function openProdList(input) {
      var i = Number(input.closest('tr').dataset.i);
      acOpen(input, searchProducts(input.value), prodItemHtml, function (p) {
        fillFromProduct(i, p); markDirty(); refreshCalc();
      }, '단가표에 없는 품목입니다. 그대로 입력해도 됩니다.');
    }
    tbody.addEventListener('focusin', function (e) { if (e.target.dataset.k === 'name') openProdList(e.target); });
    tbody.addEventListener('mousedown', function (e) {
      if (e.target.dataset.k === 'name' && document.activeElement === e.target && !acIsOpen(e.target)) openProdList(e.target);
    });
    tbody.addEventListener('change', function (e) {
      if (e.target.dataset.k === 'unit') { ed.items[Number(e.target.closest('tr').dataset.i)].unit = e.target.value; refreshCalc(); }
    });
    tbody.addEventListener('click', function (e) {
      if (e.target.dataset.act !== 'delrow') return;
      var i = Number(e.target.closest('tr').dataset.i);
      ed.items.splice(i, 1);
      if (!ed.items.length) ed.items.push(blankItem(currentDiscount()));
      redrawRows(); markDirty();
    });
    tbody.addEventListener('keydown', function (e) {
      if (acKey(e)) return;
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      var fields = $all('input, select', tbody).filter(function (el) { return el.offsetParent !== null; });
      var idx = fields.indexOf(e.target);
      if (idx === fields.length - 1) {
        addRow();
      } else if (idx >= 0) {
        fields[idx + 1].focus();
        if (fields[idx + 1].select) fields[idx + 1].select();
      }
    });

    $('#addRow').addEventListener('click', addRow);
    $('#applyDisc').addEventListener('click', function () {
      var d = currentDiscount();
      ed.items.forEach(function (it) { it.discount = d; });
      redrawRows(); markDirty(); toast('모든 행에 할인율 ' + d + '% 적용');
    });

    $('#eCust').addEventListener('input', function (e) {
      ed.customerName = e.target.value;
      var c = D.customers.find(function (x) { return x.name === e.target.value.trim(); });
      var before = ed.customerId;
      setCustomer(ed, c);
      if (c && c.id !== before) {
        $('#ePerson').value = ed.customerPerson;
        $('#ePhone').value = ed.customerPhone;
        var d = S.customerDiscount(c);
        ed.items.forEach(function (it) { it.discount = d; });
        redrawRows();
        toast(c.name + ' · 할인율 ' + d + '% 적용');
      }
      $('#custInfo').innerHTML = custInfo(c);
      markDirty();
      if (!c) openCustList();
    });
    function openCustList() {
      var el = $('#eCust');
      acOpen(el, searchCustomers(el.value), custItemHtml, function (c) {
        el.value = c.name;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        acClose();
      }, '등록되지 않은 거래처입니다. 그대로 입력하면 소매가로 견적합니다.');
    }
    $('#eCust').addEventListener('focus', openCustList);
    $('#eCust').addEventListener('mousedown', function () { if (document.activeElement === this && !acIsOpen(this)) openCustList(); });
    $('#eCust').addEventListener('keydown', function (e) { acKey(e); });
    [['ePerson', 'customerPerson'], ['ePhone', 'customerPhone'], ['eDate', 'date'], ['eValid', 'validUntil'], ['eStatus', 'status'],
      ['eDelivery', 'delivery'], ['eCutting', 'cutting'], ['eEtcLabel', 'etcLabel'], ['eEtc', 'etcAmount'], ['eVat', 'vatMode'],
      ['eNotes', 'notes'], ['eMemo', 'memo']].forEach(function (pair) {
      var el = $('#' + pair[0]);
      el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', function () {
        ed[pair[1]] = el.value;
        if (pair[0] === 'eDate' && el.value) {
          ed.validUntil = S.addDays(el.value, Number(D.settings.validDays) || 7);
          $('#eValid').value = ed.validUntil;
        }
        markDirty(); refreshCalc();
      });
    });

    $('#eSave').addEventListener('click', function () { saveQuote(false); });
    $('#eSavePreview').addEventListener('click', function () { saveQuote(true); });
    var del = $('#eDelete');
    if (del) del.addEventListener('click', function () {
      uiConfirm(ed.no + ' 견적을 삭제할까요? 되돌릴 수 없습니다.', '삭제', true).then(function (ok) {
        if (!ok) return;
        unshareIfAny(findQuote(ed.id));
        D.quotes = D.quotes.filter(function (q) { return q.id !== ed.id; });
        S.save(); editorDirty = false; toast('삭제했습니다'); location.hash = '#quotes';
      });
    });
  }

  function matchProduct(val) {
    val = (val || '').trim();
    if (!val) return null;
    return D.products.find(function (p) { return productLabel(p) === val; }) || null;
  }

  /* 길이: 화면에는 mm(3600), 저장은 m(3.6) */
  function mmOf(m) { var n = C.num(m); return n ? String(C.round(n * 1000, 3)) : ''; }
  function mToStore(mm) { return String(mm).trim() === '' ? '' : C.num(mm) / 1000; }

  function fillFromProduct(i, p) {
    var it = ed.items[i];
    it.productId = p.id; it.name = p.name; it.t = p.t; it.w = p.w; it.l = p.l;
    it.unit = p.unit; it.price = p.price; it.cost = p.cost;
    var tr = $('#eRows tr[data-i="' + i + '"]');
    var tmp = document.createElement('tbody');
    tmp.innerHTML = rowHtml(it, i);
    tr.replaceWith(tmp.firstChild);
    var q = $('#eRows tr[data-i="' + i + '"] input[data-k=qty]');
    if (q) { q.focus(); q.select(); }
  }

  function redrawRows() {
    $('#eRows').innerHTML = ed.items.map(rowHtml).join('');
    refreshCalc();
  }

  function addRow() {
    ed.items.push(blankItem(currentDiscount()));
    redrawRows();
    var rows = $all('#eRows tr');
    $('input[data-k=name]', rows[rows.length - 1]).focus();
  }

  function saveQuote(thenPreview) {
    if (!ed.customerName.trim()) { uiAlert('거래처를 입력하세요.'); $('#eCust').focus(); return; }
    var items = ed.items.filter(function (it) { return String(it.name).trim() || C.num(it.qty) || C.num(it.price); });
    if (!items.length) { uiAlert('품목을 하나 이상 입력하세요.'); return; }
    for (var i = 0; i < items.length; i++) {
      if (!String(items[i].name).trim()) { uiAlert((i + 1) + '번째 줄의 품목명을 입력하세요.'); return; }
      if (!(C.num(items[i].qty) > 0)) { uiAlert('"' + items[i].name + '"의 수량을 입력하세요.'); return; }
      if ((items[i].unit === '재' || items[i].unit === 'm³') && !(C.num(items[i].t) && C.num(items[i].w) && C.num(items[i].l))) {
        uiAlert('"' + items[i].name + '"은(는) ' + items[i].unit + ' 단위라서 두께·폭·길이가 모두 필요합니다.'); return;
      }
    }
    var numKeys = ['t', 'w', 'l', 'qty', 'price', 'cost', 'discount'];
    ed.items = items.map(function (it) {
      var n = Object.assign({}, it);
      numKeys.forEach(function (k) { n[k] = C.num(n[k]); });
      n.name = String(n.name).trim();
      return n;
    });
    ['delivery', 'cutting', 'etcAmount'].forEach(function (k) { ed[k] = C.num(ed[k]); });
    ed.customerName = ed.customerName.trim();
    var calc = C.calcQuote(ed, S.calcOpt());
    ed.totals = {
      itemsSum: calc.itemsSum, extras: calc.extras, supply: calc.supply, vat: calc.vat, total: calc.total,
      costSum: calc.costSum, margin: calc.margin, marginRate: calc.marginRate
    };
    ed.updatedAt = new Date().toISOString();
    if (!ed.id) {
      ed.id = S.uid();
      ed.no = S.nextQuoteNo(ed.date);
      ed.createdAt = ed.updatedAt;
      D.quotes.push(JSON.parse(JSON.stringify(ed)));
    } else {
      var idx = D.quotes.findIndex(function (q) { return q.id === ed.id; });
      D.quotes[idx] = JSON.parse(JSON.stringify(ed));
    }
    if (!S.save()) return;
    var savedQ = findQuote(ed.id);
    if (savedQ && savedQ.shareId && S.canShare && S.canShare()) publishShare(savedQ).catch(function () {});
    editorDirty = false;
    toast(ed.no + ' 저장했습니다');
    skipGuard = false;
    location.hash = thenPreview ? '#preview-' + ed.id : '#quote-' + ed.id;
  }


  /* ---------- 손님에게 보낼 견적 링크 ---------- */
  function copyText(text, okMsg) {
    var done = function () { toast(okMsg || '복사했습니다'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { uiAlert('복사하지 못했습니다. 링크를 길게 눌러 직접 복사하세요.'); }
      ta.remove();
    }
  }
  function shareSnapshot(q) {
    var s = D.settings, calc = C.calcQuote(q, S.calcOpt());
    var rows = q.items.map(function (it, i) {
      var l = calc.lines[i];
      return { name: it.name, spec: spec(it), qty: C.fmt(it.qty, it.qty % 1 ? 2 : 0), bill: billLabel(it, l), price: C.fmt(it.price),
        disc: C.num(it.discount) ? it.discount + '%' : '', amount: C.fmt(l.amount) };
    });
    var extras = [['운송비', q.delivery], ['재단비', q.cutting], [q.etcLabel || '기타', q.etcAmount]]
      .filter(function (e) { return C.num(e[1]); }).map(function (e) { return { label: e[0], amount: C.fmt(e[1]) }; });
    return {
      v: 1,
      quote: { no: q.no, date: q.date, validUntil: q.validUntil || '', customerName: q.customerName, customerPerson: q.customerPerson || '',
        customerPhone: q.customerPhone || '', notes: q.notes || '', vatText: q.vatMode === 'none' ? '부가세 미적용' : '부가세 포함' },
      company: { name: s.companyName, ceo: s.ceo, bizNo: s.bizNo, address: s.address, phone: s.phone, fax: s.fax || '', bank: s.bank || '',
        logo: /^data:image\//.test(s.logo || '') ? s.logo : '', stamp: /^data:image\//.test(s.stamp || '') ? s.stamp : '', stampMm: stampMm() },
      rows: rows, extras: extras, hasDisc: q.items.some(function (it) { return C.num(it.discount) > 0; }),
      supply: C.fmt(calc.supply), vat: C.fmt(calc.vat), total: C.fmt(calc.total), totalKorean: C.toKoreanMoney(calc.total)
    };
  }
  /* 견적의 손님용 사본을 올림 (처음이면 링크 번호를 새로 만들어 견적에 기억) */
  function publishShare(q) {
    var token = q.shareId || S.newShareToken();
    return S.shareQuote(token, shareSnapshot(q)).then(function () {
      if (!q.shareId) { q.shareId = token; S.save(); }
      return S.viewLink(token);
    });
  }
  function showShareDialog(q) {
    toast('링크를 만드는 중…');
    publishShare(q).then(function (url) {
      var dlg = document.createElement('dialog');
      dlg.className = 'ui-modal';
      dlg.innerHTML = '<form method="dialog"><h2 style="margin-top:0">손님에게 보낼 링크</h2>' +
        '<p class="modal-msg">' + esc(q.customerName) + ' 님이 로그인 없이 이 견적서만 볼 수 있는 링크입니다. 매입가·다른 견적은 보이지 않습니다.<br>견적을 고쳐 저장하면 같은 링크의 내용도 자동으로 바뀝니다.</p>' +
        '<input class="modal-input" readonly value="' + esc(url) + '" style="font-size:12px">' +
        '<div class="actions" style="flex-wrap:wrap">' +
        '<button class="btn" value="close">닫기</button>' +
        '<a class="btn" href="' + esc(url) + '" target="_blank" rel="noopener">열어 보기</a>' +
        (navigator.share ? '<button class="btn" type="button" data-a="send">카톡 등으로 보내기</button>' : '') +
        '<button class="btn primary" type="button" data-a="copy">링크 복사</button>' +
        '</div><p class="small muted" style="margin-top:12px"><button class="btn link" type="button" data-a="stop">링크 사용 중지</button> (손님이 더 이상 볼 수 없게 함)</p></form>';
      document.body.appendChild(dlg);
      dlg.addEventListener('close', function () { dlg.remove(); });
      dlg.addEventListener('click', function (e) {
        var a = e.target.closest('[data-a]'); if (!a) return;
        if (a.dataset.a === 'copy') copyText(url, '링크를 복사했습니다. 카톡·문자에 붙여넣어 보내세요.');
        if (a.dataset.a === 'send') navigator.share({ title: '견적서 ' + q.no, text: (D.settings.companyName || '') + ' 견적서 (' + q.no + ')', url: url }).catch(function () {});
        if (a.dataset.a === 'stop') {
          uiConfirm('이 링크를 사용 중지할까요? 손님이 더 이상 견적서를 볼 수 없습니다.', '사용 중지', true).then(function (ok) {
            if (!ok) return;
            S.unshareQuote(q.shareId).then(function () { delete q.shareId; S.save(); dlg.close(); toast('링크를 사용 중지했습니다'); });
          });
        }
      });
      dlg.showModal();
      $('.modal-input', dlg).select();
    }, function (err) {
      uiAlert('링크를 만들지 못했습니다. 인터넷 연결을 확인하세요. (' + ((err && err.code) || '오류') + ')');
    });
  }
  function unshareIfAny(q) { if (q && q.shareId && S.canShare && S.canShare()) S.unshareQuote(q.shareId).catch(function () {}); }

  /* ---------- 견적서 미리보기 / 출력 ---------- */
  function renderPreview(id) {
    var q = findQuote(id);
    if (!q) { view.innerHTML = '<div class="card">견적을 찾을 수 없습니다.</div>'; return; }
    var s = D.settings;
    var calc = C.calcQuote(q, S.calcOpt());
    if (previewDocId !== id) { previewDocId = id; previewDoc = 'quote'; docOpt.date = ''; }
    if (previewDoc !== 'quote') return renderDocPreview(q, calc, id);
    var hasDisc = q.items.some(function (it) { return C.num(it.discount) > 0; });
    var rows = q.items.map(function (it, i) {
      var line = calc.lines[i];
      return '<tr><td class="center">' + (i + 1) + '</td><td>' + esc(it.name) + '</td><td>' + esc(spec(it)) + '</td>' +
        '<td class="num">' + C.fmt(it.qty, it.qty % 1 ? 2 : 0) + '</td>' +
        '<td class="num">' + billLabel(it, line) + '</td>' +
        '<td class="num">' + C.fmt(it.price) + '</td>' +
        (hasDisc ? '<td class="num">' + (C.num(it.discount) ? it.discount + '%' : '') + '</td>' : '') +
        '<td class="num">' + C.fmt(line.amount) + '</td></tr>';
    });
    var extras = [['운송비', q.delivery], ['재단비', q.cutting], [q.etcLabel || '기타', q.etcAmount]].filter(function (e) { return C.num(e[1]); });
    extras.forEach(function (e) {
      rows.push('<tr><td></td><td>' + esc(e[0]) + '</td><td></td><td></td><td></td><td></td>' + (hasDisc ? '<td></td>' : '') + '<td class="num">' + C.fmt(e[1]) + '</td></tr>');
    });
    var cols = hasDisc ? 8 : 7;
    while (rows.length < 12) rows.push('<tr>' + new Array(cols + 1).join('<td>&nbsp;</td>') + '</tr>');
    var vatText = q.vatMode === 'included' ? '부가세 포함' : q.vatMode === 'none' ? '부가세 미적용' : '부가세 포함';

    view.innerHTML =
      '<div class="preview-bar">' +
      '<a class="btn" href="#quote-' + q.id + '">← 수정</a>' + docTabs() +
      '</div><div class="preview-bar">' +
      (S.isOnlineHost() ? '' : '<button class="btn" id="pPrint">인쇄</button>') +
      '<button class="btn primary" id="pPdf">' + (isMobile ? 'PDF 보내기·저장' : 'PDF 저장') + '</button>' +
      '<button class="btn primary" id="pImage">' + (isMobile ? '이미지 보내기·저장' : '이미지 저장 (카톡용)') + '</button>' +
      (window.ClipboardItem ? '<button class="btn" id="pCopy">이미지 복사</button>' : '') +
      (S.canShare && S.canShare() ? '<button class="btn primary" id="pShare">손님에게 보낼 링크</button>' : '') +
      (q.status === '작성' ? '<button class="btn" id="pSent">발송 완료로 표시</button>' : '<span class="badge st-' + q.status + '" style="align-self:center">' + q.status + '</span>') +
      '</div>' +
      '<div class="paper" id="paper">' +
      '<h1 class="q-title">견 적 서</h1>' +
      '<div class="q-head"><div class="q-to">' +
      '<div class="to-name">' + esc(q.customerName) + ' 귀하</div>' +
      '<div>견적번호: ' + esc(q.no) + '</div>' +
      '<div>견적일자: ' + esc(q.date) + '</div>' +
      '<div>유효기한: ' + esc(q.validUntil || '') + '</div>' +
      (q.customerPerson ? '<div>담당자: ' + esc(q.customerPerson) + (q.customerPhone ? ' (' + esc(q.customerPhone) + ')' : '') + '</div>' : '') +
      '<p style="margin-top:12px">아래와 같이 견적합니다.</p>' +
      '</div>' +
      '<div>' + (s.logo ? '<div style="text-align:right;margin-bottom:6px"><img class="q-logo" src="' + s.logo + '" alt=""></div>' : '') +
      '<table class="sup">' +
      '<tr><th>등록번호</th><td colspan="3">' + esc(s.bizNo) + '</td></tr>' +
      '<tr><th>상호</th><td>' + esc(s.companyName) + '</td><th>대표</th><td class="stamp-cell">' + esc(s.ceo) + ' (인)' +
      (s.stamp ? '<img class="stamp-img" src="' + s.stamp + '" alt="" style="width:' + stampMm() + 'mm;height:' + stampMm() + 'mm">' : '') + '</td></tr>' +
      '<tr><th>주소</th><td colspan="3">' + esc(s.address) + '</td></tr>' +
      '<tr><th>전화</th><td>' + esc(s.phone) + '</td><th>팩스</th><td>' + esc(s.fax) + '</td></tr>' +
      '</table></div></div>' +
      '<div class="q-sum"><span>합계금액 (' + vatText + ')</span><span>일금 ' + C.toKoreanMoney(calc.total) + '원정 (₩' + C.fmt(calc.total) + ')</span></div>' +
      '<table class="lines"><thead><tr><th style="width:32px">No</th><th>품명</th><th>규격</th><th>수량</th><th>계산수량</th><th>단가</th>' + (hasDisc ? '<th>할인</th>' : '') + '<th>금액</th></tr></thead>' +
      '<tbody>' + rows.join('') + '</tbody>' +
      '<tfoot>' +
      '<tr><td colspan="' + (cols - 1) + '" class="num">공급가액</td><td class="num">' + C.fmt(calc.supply) + '</td></tr>' +
      '<tr><td colspan="' + (cols - 1) + '" class="num">부가세</td><td class="num">' + C.fmt(calc.vat) + '</td></tr>' +
      '<tr><td colspan="' + (cols - 1) + '" class="num">합계</td><td class="num">' + C.fmt(calc.total) + '</td></tr>' +
      '</tfoot></table>' +
      (s.bank ? '<p style="margin-top:12px"><b>입금계좌</b> ' + esc(s.bank) + '</p>' : '') +
      (q.notes ? '<div class="q-notes">' + esc(q.notes) + '</div>' : '') +
      '</div>';

    fitPaper();
    bindDocTabs(id);
    var pr = $('#pPrint');
    if (pr) pr.addEventListener('click', function () { window.print(); });
    var fileBase = '견적서_' + q.no + '_' + q.customerName.replace(/[\\/:*?"<>|]/g, '');
    $('#pPdf').addEventListener('click', function () {
      quoteImage(q, calc).then(function (canvas) {
        return saveOrShare(fileBase + '.pdf', canvasToPdf(canvas));
      }).then(function (ok) { if (ok) toast(isMobile ? '완료했습니다' : 'PDF를 저장했습니다'); });
    });
    $('#pImage').addEventListener('click', function () {
      quoteImage(q, calc).then(function (canvas) {
        return new Promise(function (res) { canvas.toBlob(res); });
      }).then(function (b) { return saveOrShare(fileBase + '.png', b); })
        .then(function (ok) { if (ok) toast(isMobile ? '완료했습니다' : '이미지를 저장했습니다'); });
    });
    var cp = $('#pCopy');
    if (cp) cp.addEventListener('click', function () {
      quoteImage(q, calc).then(function (canvas) {
        canvas.toBlob(function (b) {
          navigator.clipboard.write([new ClipboardItem({ 'image/png': b })])
            .then(function () { toast('복사했습니다. 카카오톡 대화창에 Ctrl+V로 붙여넣으세요.'); })
            .catch(function () { uiAlert('이 브라우저에서는 이미지 복사가 막혀 있습니다. [이미지 저장]을 사용하세요.'); });
        });
      });
    });
    var sh = $('#pShare');
    if (sh) sh.addEventListener('click', function () { showShareDialog(q); });
    var sent = $('#pSent');
    if (sent) sent.addEventListener('click', function () {
      q.status = '발송'; q.updatedAt = new Date().toISOString(); S.save(); toast('발송 완료로 표시했습니다'); renderPreview(id);
    });
  }

  /* 화면이 좁으면 A4 견적서를 화면 폭에 맞게 축소 (인쇄에는 영향 없음) */
  function fitPaper() {
    var paper = $('#paper');
    if (!paper) return;
    paper.style.zoom = '';
    var avail = view.clientWidth - 8;
    var w = paper.offsetWidth;
    if (w > avail) paper.style.zoom = (avail / w).toFixed(3);
  }
  window.addEventListener('resize', function () { if (current === 'preview') fitPaper(); });

  function loadImg(src) {
    return new Promise(function (resolve) {
      if (!src) return resolve(null);
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  /* 카톡 전송용 견적서 이미지 (캔버스에 직접 그림) */
  function quoteImage(q, calc) {
    var s = D.settings;
    return Promise.all([loadImg(s.stamp), loadImg(s.logo)]).then(function (imgs) {
      var stamp = imgs[0], logo = imgs[1];
      var W = 900, pad = 36, rowH = 30;
      var extras = [['운송비', q.delivery], ['재단비', q.cutting], [q.etcLabel || '기타', q.etcAmount]].filter(function (e) { return C.num(e[1]); });
      var nRows = q.items.length + extras.length;
      var noteLines = (q.notes || '').split('\n');
      var H = 330 + (nRows + 1) * rowH + 3 * rowH + 40 + noteLines.length * 20 + 50;
      var scale = 2;
      var cv = document.createElement('canvas');
      cv.width = W * scale; cv.height = H * scale;
      var g = cv.getContext('2d');
      g.scale(scale, scale);
      var font = '"Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#111'; g.textBaseline = 'middle';

      g.font = 'bold 32px ' + font; g.textAlign = 'center';
      g.fillText('견 적 서', W / 2, 50);
      if (logo) { var lh = 36, lw = Math.min(150, logo.width * lh / logo.height); g.drawImage(logo, W - pad - lw, 30, lw, lh); }

      g.textAlign = 'left';
      g.font = 'bold 20px ' + font;
      g.fillText(q.customerName + ' 귀하', pad, 108);
      g.fillRect(pad, 124, 360, 1.5);
      g.font = '14px ' + font;
      g.fillText('견적번호: ' + q.no, pad, 146);
      g.fillText('견적일자: ' + q.date + '   유효기한: ' + (q.validUntil || ''), pad, 168);
      g.fillText('아래와 같이 견적합니다.', pad, 196);

      var sx = 500;
      g.font = 'bold 15px ' + font;
      g.fillText(s.companyName + '   대표 ' + s.ceo, sx, 108);
      /* 이미지 폭 900px = A4 210mm 기준으로 실제 도장 크기 계산, 대표자 이름 줄 가운데에 찍음 */
      if (stamp) { var sz = stampMm() * W / 210; g.globalAlpha = 0.9; g.drawImage(stamp, W - pad - sz, 103 - sz / 2, sz, sz); g.globalAlpha = 1; }
      g.font = '13px ' + font;
      g.fillText('사업자 ' + s.bizNo, sx, 134);
      g.fillText(fit(g, s.address, W - pad - sx), sx, 156);
      g.fillText('전화 ' + s.phone + (s.fax ? '  팩스 ' + s.fax : ''), sx, 178);

      g.lineWidth = 2; g.strokeStyle = '#111';
      g.strokeRect(pad, 222, W - pad * 2, 44);
      g.font = 'bold 17px ' + font;
      g.fillText('합계금액', pad + 14, 244);
      g.textAlign = 'right';
      g.fillText('일금 ' + C.toKoreanMoney(calc.total) + '원정 (₩' + C.fmt(calc.total) + ')', W - pad - 14, 244);

      var cols = [
        { k: 'No', w: 40, a: 'center' }, { k: '품명', w: 220, a: 'left' }, { k: '규격', w: 150, a: 'left' },
        { k: '수량', w: 70, a: 'right' }, { k: '계산수량', w: 110, a: 'right' }, { k: '단가', w: 90, a: 'right' }, { k: '금액', w: 148, a: 'right' }
      ];
      var y = 290;
      g.lineWidth = 1; g.strokeStyle = '#777';
      function drawRow(cells, bold, bg) {
        var x = pad;
        if (bg) { g.fillStyle = bg; g.fillRect(pad, y, W - pad * 2, rowH); g.fillStyle = '#111'; }
        g.font = (bold ? 'bold ' : '') + '13px ' + font;
        cols.forEach(function (c, i) {
          g.strokeRect(x, y, c.w, rowH);
          var txt = cells[i] == null ? '' : String(cells[i]);
          g.textAlign = c.a;
          var tx = c.a === 'left' ? x + 6 : c.a === 'right' ? x + c.w - 6 : x + c.w / 2;
          g.fillText(fit(g, txt, c.w - 10), tx, y + rowH / 2);
          x += c.w;
        });
        y += rowH;
      }
      drawRow(cols.map(function (c) { return c.k; }), true, '#f0f0f0');
      q.items.forEach(function (it, i) {
        var line = calc.lines[i];
        var name = it.name + (C.num(it.discount) ? ' (할인 ' + it.discount + '%)' : '');
        drawRow([i + 1, name, spec(it), C.fmt(it.qty, it.qty % 1 ? 2 : 0), billLabel(it, line), C.fmt(it.price), C.fmt(line.amount)]);
      });
      extras.forEach(function (e) { drawRow(['', e[0], '', '', '', '', C.fmt(e[1])]); });
      [['공급가액', calc.supply], ['부가세', calc.vat], ['합계', calc.total]].forEach(function (r, i) {
        g.font = 'bold 14px ' + font; g.textAlign = 'right';
        g.fillText(r[0], W - pad - 160, y + rowH / 2);
        g.fillText(C.fmt(r[1]) + '원', W - pad - 6, y + rowH / 2);
        if (i === 2) { g.fillRect(W - pad - 300, y + rowH - 2, 300, 1.5); }
        y += rowH;
      });
      y += 16;
      g.textAlign = 'left'; g.font = '13px ' + font;
      if (s.bank) { g.font = 'bold 13px ' + font; g.fillText('입금계좌  ' + s.bank, pad, y); y += 26; g.font = '13px ' + font; }
      noteLines.forEach(function (l) { g.fillText(fit(g, l, W - pad * 2), pad, y); y += 20; });
      /* 아래 남는 여백 잘라내기 */
      var finalH = Math.min(H, Math.ceil(y + 24));
      var out = document.createElement('canvas');
      out.width = W * scale; out.height = finalH * scale;
      out.getContext('2d').drawImage(cv, 0, 0);
      return out;
    });
  }

  function fit(g, txt, maxW) {
    txt = String(txt || '');
    if (g.measureText(txt).width <= maxW) return txt;
    while (txt.length > 1 && g.measureText(txt + '…').width > maxW) txt = txt.slice(0, -1);
    return txt + '…';
  }


  /* ---------- 거래명세서 · 세금계산서 ---------- */
  var previewDoc = 'quote', previewDocId = '', docOpt = { date: '', copy: 'buyer', receipt: '청구' };
  var DOC_FONT = '"Malgun Gothic", "Apple SD Gothic Neo", sans-serif';

  function docTabs() {
    return '<div class="doc-tabs">' + [['quote', '견적서'], ['stmt', '거래명세서'], ['tax', '세금계산서']].map(function (t) {
      return '<button class="doc-tab' + (previewDoc === t[0] ? ' on' : '') + '" data-doc="' + t[0] + '" type="button">' + t[1] + '</button>';
    }).join('') + '</div>';
  }
  function bindDocTabs(id) {
    $all('[data-doc]').forEach(function (b) {
      b.addEventListener('click', function () { previewDoc = b.dataset.doc; renderPreview(id); });
    });
  }

  /* 거래처 정보 (견적에 연결된 거래처가 없으면 견적의 상호만) */
  function buyerOf(q) {
    var c = findCustomer(q.customerId) || D.customers.find(function (x) { return x.name === q.customerName; }) || {};
    return { bizNo: c.bizNo || '', name: q.customerName || c.name || '', ceo: c.ceo || '', address: c.address || '', bizType: c.bizType || '', bizItem: c.bizItem || '' };
  }
  function sellerOf() {
    var s = D.settings;
    return { bizNo: s.bizNo, name: s.companyName, ceo: s.ceo, address: s.address, bizType: s.bizType || '', bizItem: s.bizItem || '' };
  }

  /* 줄마다 공급가액·세액 — 합계가 견적의 공급가액·부가세와 정확히 맞도록 나눔 */
  function docLines(q, calc) {
    var arr = q.items.map(function (it, i) {
      var l = calc.lines[i];
      var bq = it.unit === '재' ? l.jae : it.unit === 'm³' ? l.m3 : l.qty;
      return { name: it.name, spec: spec(it), qtyText: billLabel(it, l), billQty: C.num(bq), amount: C.num(l.amount) };
    }).filter(function (x) { return x.name || x.amount; });
    [['운송비', q.delivery], ['재단비', q.cutting], [q.etcLabel || '기타', q.etcAmount]].forEach(function (e) {
      if (C.num(e[1])) arr.push({ name: e[0], spec: '', qtyText: '', billQty: 0, amount: C.num(e[1]) });
    });
    var sum = arr.reduce(function (a, x) { return a + x.amount; }, 0);
    var accS = 0, accV = 0;
    arr.forEach(function (x, i) {
      if (i === arr.length - 1) { x.supply = calc.supply - accS; x.vat = calc.vat - accV; }
      else {
        x.supply = sum ? Math.round(calc.supply * x.amount / sum) : 0;
        x.vat = sum ? Math.round(calc.vat * x.amount / sum) : 0;
        accS += x.supply; accV += x.vat;
      }
      x.unitPrice = x.billQty ? Math.round(x.supply / x.billQty) : 0;
    });
    return arr;
  }

  function dCell(g, x, y, w, h, text, o) {
    o = o || {};
    if (o.fill) { g.fillStyle = o.fill; g.fillRect(x, y, w, h); }
    if (o.border !== false) { g.lineWidth = o.lw || 1; g.strokeStyle = o.line || '#333'; g.strokeRect(x, y, w, h); }
    if (text === undefined || text === null || text === '') return;
    g.fillStyle = o.color || '#111';
    g.font = (o.bold ? 'bold ' : '') + (o.size || 13) + 'px ' + DOC_FONT;
    g.textBaseline = 'middle';
    var lines = String(text).split('\n');
    var al = o.align || 'left', pad = 6;
    g.textAlign = al;
    var tx = al === 'center' ? x + w / 2 : al === 'right' ? x + w - pad : x + pad;
    var lh = (o.size || 13) + 5;
    lines.forEach(function (ln, i) {
      g.fillText(fit(g, ln, w - pad * 2), tx, y + h / 2 + (i - (lines.length - 1) / 2) * lh);
    });
  }

  /* 공급자/공급받는자 칸 (4줄) */
  function dParty(g, x, y, w, label, p, color, tint, stamp) {
    var rh = 38, lab = 34, L = 66, L2 = 46;
    var ix = x + lab, iw = w - lab;
    dCell(g, x, y, lab, rh * 4, label.split('').join('\n'), { line: color, color: color, bold: true, align: 'center', size: 14, fill: tint });
    var v1 = Math.round((iw - L - L2) * 0.56), v2 = iw - L - L2 - v1;
    var lo = { line: color, color: color, align: 'center', size: 12, fill: tint };
    var vo = { line: color };
    dCell(g, ix, y, L, rh, '등록번호', lo);
    dCell(g, ix + L, y, iw - L, rh, p.bizNo, { line: color, bold: true, size: 16, align: 'center' });
    dCell(g, ix, y + rh, L, rh, '상호\n(법인명)', Object.assign({}, lo, { size: 11 }));
    dCell(g, ix + L, y + rh, v1, rh, p.name, Object.assign({}, vo, { bold: true }));
    dCell(g, ix + L + v1, y + rh, L2, rh, '성명', lo);
    dCell(g, ix + L + v1 + L2, y + rh, v2, rh, (p.ceo || '') + '  (인)', vo);
    /* 문서 폭 1000px = A4 210mm 기준 실제 도장 크기, (인) 글자 위에 찍음 */
    if (stamp) { var sz = stampMm() * 1000 / 210; g.globalAlpha = 0.9; g.drawImage(stamp, ix + iw - 22 - sz / 2, y + rh * 1.5 - sz / 2, sz, sz); g.globalAlpha = 1; }
    dCell(g, ix, y + rh * 2, L, rh, '사업장\n주소', Object.assign({}, lo, { size: 11 }));
    dCell(g, ix + L, y + rh * 2, iw - L, rh, p.address, Object.assign({}, vo, { size: 12 }));
    dCell(g, ix, y + rh * 3, L, rh, '업태', lo);
    dCell(g, ix + L, y + rh * 3, v1, rh, p.bizType, vo);
    dCell(g, ix + L + v1, y + rh * 3, L2, rh, '종목', lo);
    dCell(g, ix + L + v1 + L2, y + rh * 3, v2, rh, p.bizItem, vo);
    return rh * 4;
  }

  function newDocCanvas(H) {
    var W = 1000, scale = 2;
    var cv = document.createElement('canvas');
    cv.width = W * scale; cv.height = H * scale;
    var g = cv.getContext('2d');
    g.scale(scale, scale);
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    return { cv: cv, g: g, W: W };
  }

  function ymdParts(d) { var p = String(d || '').split('-'); return { y: p[0] || '', m: String(Number(p[1] || 0)), d: String(Number(p[2] || 0)) }; }

  /* 세금계산서 (종이 양식, 참고용) */
  function drawTaxInvoice(q, calc, opt) {
    return loadImg(D.settings.stamp).then(function (stamp) {
      var lines = docLines(q, calc);
      var nRows = Math.max(4, lines.length);
      var X = 30, IW = 940, rowH = 30;
      var H = 30 + 64 + 152 + 28 + 36 + 28 + nRows * rowH + 28 + 36 + 30;
      var c = newDocCanvas(H), g = c.g;
      var buyerCopy = opt.copy !== 'seller';
      var color = buyerCopy ? '#1d4ea6' : '#c62828', tint = buyerCopy ? '#eef3fc' : '#fdf0f0';
      var y = 30;
      dCell(g, X, y, IW, 64, '', { line: color, lw: 2 });
      g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = 'bold 30px ' + DOC_FONT; g.fillText('세 금 계 산 서', X + IW / 2, y + 26);
      g.font = '14px ' + DOC_FONT; g.fillText(buyerCopy ? '(공급받는자 보관용)' : '(공급자 보관용)', X + IW / 2, y + 51);
      y += 64;
      dParty(g, X, y, IW / 2, '공급자', sellerOf(), color, tint, stamp);
      dParty(g, X + IW / 2, y, IW / 2, '공급받는자', buyerOf(q), color, tint, null);
      y += 152;
      var info = [[200, '작성일자'], [280, '공급가액'], [240, '세액'], [220, '비고']];
      var dt = ymdParts(opt.date);
      var infoVals = [dt.y + '. ' + dt.m + '. ' + dt.d + '.', C.fmt(calc.supply), C.fmt(calc.vat), ''];
      var cx = X;
      info.forEach(function (col, i) {
        dCell(g, cx, y, col[0], 28, col[1], { line: color, color: color, align: 'center', size: 12, fill: tint });
        dCell(g, cx, y + 28, col[0], 36, infoVals[i], { line: color, align: i === 0 ? 'center' : 'right', bold: i > 0 && i < 3, size: 15 });
        cx += col[0];
      });
      y += 64;
      var cols = [[40, '월'], [40, '일'], [250, '품목'], [150, '규격'], [90, '수량'], [100, '단가'], [120, '공급가액'], [90, '세액'], [60, '비고']];
      cx = X;
      cols.forEach(function (col) { dCell(g, cx, y, col[0], 28, col[1], { line: color, color: color, align: 'center', size: 12, fill: tint }); cx += col[0]; });
      y += 28;
      for (var r = 0; r < nRows; r++) {
        var ln = lines[r];
        var vals = ln ? [dt.m, dt.d, ln.name, ln.spec, ln.qtyText, ln.unitPrice ? C.fmt(ln.unitPrice) : '', C.fmt(ln.supply), C.fmt(ln.vat), ''] : ['', '', '', '', '', '', '', '', ''];
        cx = X;
        cols.forEach(function (col, i) {
          dCell(g, cx, y, col[0], rowH, vals[i], { line: color, size: 12, align: i < 2 ? 'center' : i >= 4 && i <= 7 ? 'right' : 'left' });
          cx += col[0];
        });
        y += rowH;
      }
      var foot = [[200, '합계금액'], [150, '현금'], [150, '수표'], [150, '어음'], [150, '외상미수금']];
      cx = X;
      foot.forEach(function (col, i) {
        dCell(g, cx, y, col[0], 28, col[1], { line: color, color: color, align: 'center', size: 12, fill: tint });
        dCell(g, cx, y + 28, col[0], 36, i === 0 ? C.fmt(calc.total) : '', { line: color, align: 'right', bold: true, size: 15 });
        cx += col[0];
      });
      dCell(g, cx, y, X + IW - cx, 64, '이 금액을\n' + (opt.receipt || '청구') + ' 함', { line: color, color: color, align: 'center', bold: true, size: 14 });
      g.lineWidth = 2; g.strokeStyle = color; g.strokeRect(X, 30, IW, y + 64 - 30);
      return c.cv;
    });
  }

  /* 거래명세서 */
  function drawStatement(q, calc, opt) {
    return loadImg(D.settings.stamp).then(function (stamp) {
      var s = D.settings;
      var lines = docLines(q, calc);
      var nRows = Math.max(10, lines.length);
      var X = 30, IW = 940, rowH = 28;
      var notes = s.bank ? 1 : 0;
      var H = 30 + 80 + 152 + 14 + 40 + 14 + 30 + nRows * rowH + 32 + 30 + notes * 24 + 50;
      var c = newDocCanvas(H), g = c.g;
      var color = '#333', tint = '#f2f2f2';
      var y = 30;
      g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = 'bold 30px ' + DOC_FONT; g.fillText('거 래 명 세 서', X + IW / 2, y + 22);
      g.font = '14px ' + DOC_FONT; g.fillText('(공급받는자용)', X + IW / 2, y + 50);
      var dt = ymdParts(opt.date);
      g.textAlign = 'left'; g.font = '14px ' + DOC_FONT;
      g.fillText('작성일자: ' + dt.y + '년 ' + dt.m + '월 ' + dt.d + '일', X, y + 66);
      g.textAlign = 'right'; g.fillText('No. ' + (q.no || ''), X + IW, y + 66);
      y += 80;
      dParty(g, X, y, IW / 2, '공급자', sellerOf(), color, tint, stamp);
      dParty(g, X + IW / 2, y, IW / 2, '공급받는자', buyerOf(q), color, tint, null);
      y += 152 + 14;
      dCell(g, X, y, 220, 40, '합계금액 (공급가액+세액)', { align: 'center', size: 13, fill: tint, bold: true });
      dCell(g, X + 220, y, IW - 220, 40, '일금 ' + C.toKoreanMoney(calc.total) + '원정  (₩' + C.fmt(calc.total) + ')', { bold: true, size: 16 });
      y += 40 + 14;
      var cols = [[40, 'No'], [260, '품목'], [160, '규격'], [110, '수량'], [110, '단가'], [140, '공급가액'], [120, '세액']];
      var cx = X;
      cols.forEach(function (col) { dCell(g, cx, y, col[0], 30, col[1], { align: 'center', size: 13, fill: tint, bold: true }); cx += col[0]; });
      y += 30;
      for (var r = 0; r < nRows; r++) {
        var ln = lines[r];
        var vals = ln ? [String(r + 1), ln.name, ln.spec, ln.qtyText, ln.unitPrice ? C.fmt(ln.unitPrice) : '', C.fmt(ln.supply), C.fmt(ln.vat)] : ['', '', '', '', '', '', ''];
        cx = X;
        cols.forEach(function (col, i) {
          dCell(g, cx, y, col[0], rowH, vals[i], { size: 12, align: i === 0 ? 'center' : i >= 3 ? 'right' : 'left' });
          cx += col[0];
        });
        y += rowH;
      }
      var wLabel = 40 + 260 + 160 + 110 + 110;
      dCell(g, X, y, wLabel, 32, '합   계', { align: 'center', bold: true, size: 14, fill: tint });
      dCell(g, X + wLabel, y, 140, 32, C.fmt(calc.supply), { align: 'right', bold: true, size: 14 });
      dCell(g, X + wLabel + 140, y, 120, 32, C.fmt(calc.vat), { align: 'right', bold: true, size: 14 });
      g.lineWidth = 2; g.strokeStyle = '#111'; g.strokeRect(X, y - nRows * rowH - 30, IW, nRows * rowH + 30 + 32);
      y += 32 + 30;
      g.fillStyle = '#111'; g.textBaseline = 'middle'; g.font = '14px ' + DOC_FONT;
      if (s.bank) { g.textAlign = 'left'; g.fillText('입금계좌: ' + s.bank, X, y); y += 24; }
      g.textAlign = 'right'; g.fillText('인수자 :                              (인)', X + IW, y + 10);
      g.fillRect(X + IW - 250, y + 22, 200, 1);
      return c.cv;
    });
  }

  function drawDoc(kind, q, calc) {
    return kind === 'tax' ? drawTaxInvoice(q, calc, docOpt) : drawStatement(q, calc, docOpt);
  }

  function renderDocPreview(q, calc, id) {
    if (!docOpt.date) docOpt.date = S.today();
    var kind = previewDoc, title = kind === 'tax' ? '세금계산서' : '거래명세서';
    var buyer = buyerOf(q), seller = sellerOf();
    var missing = [];
    if (!buyer.bizNo) missing.push('거래처 사업자번호');
    if (kind === 'tax' && !buyer.ceo) missing.push('거래처 대표자');
    if (!seller.bizType || !seller.bizItem) missing.push('우리 회사 업태·종목(설정)');
    view.innerHTML =
      '<div class="preview-bar">' +
      '<a class="btn" href="#quote-' + q.id + '">← 수정</a>' + docTabs() +
      '<label class="doc-opt">작성일자 <input type="date" id="dDate" value="' + esc(docOpt.date) + '"></label>' +
      (kind === 'tax' ? '<select id="dCopy" class="doc-opt"><option value="buyer">공급받는자 보관용(파랑)</option><option value="seller">공급자 보관용(빨강)</option></select>' +
        '<select id="dRec" class="doc-opt"><option>청구</option><option>영수</option></select>' : '') +
      '</div>' +
      '<div class="preview-bar">' +
      (S.isOnlineHost() ? '' : '<button class="btn" id="pPrint">인쇄</button>') +
      '<button class="btn primary" id="pPdf">' + (isMobile ? 'PDF 보내기·저장' : 'PDF 저장') + '</button>' +
      '<button class="btn primary" id="pImage">' + (isMobile ? '이미지 보내기·저장' : '이미지 저장 (카톡용)') + '</button>' +
      (window.ClipboardItem ? '<button class="btn" id="pCopy">이미지 복사</button>' : '') +
      '</div>' +
      (missing.length ? '<div class="card doc-warn">비어 있는 칸: ' + esc(missing.join(', ')) + ' — ' +
        (buyer.bizNo && buyer.ceo ? '' : '<a href="#customers">거래처</a>에서 ') + (seller.bizType && seller.bizItem ? '' : '<a href="#config">설정</a>에서 ') + '입력하면 양식에 채워집니다.</div>' : '') +
      (kind === 'tax' ? '<p class="small muted no-print">종이로 주고받는 참고용 양식입니다. 국세청 전자세금계산서 발행·신고는 홈택스에서 하세요.</p>' : '') +
      '<div class="paper doc-paper" id="paper"><div class="muted">양식을 만드는 중…</div></div>';
    bindDocTabs(id);
    if ($('#dCopy')) { $('#dCopy').value = docOpt.copy; $('#dRec').value = docOpt.receipt; }
    function redraw() {
      drawDoc(kind, q, calc).then(function (cv) {
        var paper = $('#paper'); if (!paper) return;
        paper.innerHTML = '';
        var img = new Image(); img.alt = title; img.src = cv.toDataURL('image/png');
        paper.appendChild(img);
        fitPaper();
      });
    }
    $('#dDate').addEventListener('change', function () { docOpt.date = this.value || S.today(); redraw(); });
    if ($('#dCopy')) {
      $('#dCopy').addEventListener('change', function () { docOpt.copy = this.value; redraw(); });
      $('#dRec').addEventListener('change', function () { docOpt.receipt = this.value; redraw(); });
    }
    redraw();
    var fileBase = title + '_' + q.no + '_' + q.customerName.replace(/[\\/:*?"<>|]/g, '');
    var pr = $('#pPrint');
    if (pr) pr.addEventListener('click', function () { window.print(); });
    $('#pPdf').addEventListener('click', function () {
      drawDoc(kind, q, calc).then(function (cv) { return saveOrShare(fileBase + '.pdf', canvasToPdf(cv)); })
        .then(function (ok) { if (ok) toast(isMobile ? '완료했습니다' : 'PDF를 저장했습니다'); });
    });
    $('#pImage').addEventListener('click', function () {
      drawDoc(kind, q, calc).then(function (cv) { return new Promise(function (res) { cv.toBlob(res); }); })
        .then(function (b) { return saveOrShare(fileBase + '.png', b); })
        .then(function (ok) { if (ok) toast(isMobile ? '완료했습니다' : '이미지를 저장했습니다'); });
    });
    var cp = $('#pCopy');
    if (cp) cp.addEventListener('click', function () {
      drawDoc(kind, q, calc).then(function (cv) {
        cv.toBlob(function (b) {
          navigator.clipboard.write([new ClipboardItem({ 'image/png': b })])
            .then(function () { toast('복사했습니다. 카카오톡 대화창에 Ctrl+V로 붙여넣으세요.'); })
            .catch(function () { uiAlert('이 브라우저에서는 이미지 복사가 막혀 있습니다. [이미지 저장]을 사용하세요.'); });
        });
      });
    });
  }

  /* ---------- CSV ---------- */
  function toCSV(rows) {
    return '﻿' + rows.map(function (r) {
      return r.map(function (c) {
        var s = c == null ? '' : String(c);
        return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n');
  }

  function parseCSV(text) {
    text = text.replace(/^﻿/, '');
    var rows = [], row = [], field = '', inQ = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (inQ) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false;
        } else field += ch;
      } else if (ch === '"') inQ = true;
      else if (ch === ',') { row.push(field); field = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field); field = '';
        if (row.some(function (c) { return c.trim() !== ''; })) rows.push(row);
        row = [];
      } else field += ch;
    }
    row.push(field);
    if (row.some(function (c) { return c.trim() !== ''; })) rows.push(row);
    return rows;
  }

  function readFile(file, asDataUrl) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = reject;
      if (asDataUrl) r.readAsDataURL(file); else r.readAsText(file, 'utf-8');
    });
  }

  function pickFile(accept) {
    return new Promise(function (resolve) {
      var inp = document.createElement('input');
      inp.type = 'file'; inp.accept = accept;
      inp.onchange = function () { resolve(inp.files[0] || null); };
      inp.click();
    });
  }

  /* ---------- 품목·단가 ---------- */
  var pFilter = { text: '', type: '', inactive: false };
  var PRODUCT_COLS = ['품목코드', '수종', '종류', '품명', '두께', '폭', '길이', '단위', '매입가', '판매가'];

  function renderProducts() {
    var admin = isAdmin();
    var types = Array.from(new Set(D.products.map(function (p) { return p.type; }).filter(Boolean)));
    view.innerHTML =
      '<div class="row" style="margin-bottom:16px"><h1 style="margin:0">품목·단가</h1><span class="spacer"></span>' +
      (admin
        ? '<button class="btn" id="pImport">엑셀(CSV) 가져오기</button><button class="btn" id="pBulk">단가 일괄 조정</button><button class="btn primary" id="pAdd">+ 품목 추가</button>'
        : '<span class="small muted">단가 수정·추가는 관리자 모드에서 할 수 있습니다.</span>') +
      '<button class="btn" id="pExport">엑셀(CSV) 내보내기</button></div>' +
      '<div class="card row">' +
      '<label class="f grow">검색 (코드·품명·수종)<input id="pText" value="' + esc(pFilter.text) + '"></label>' +
      '<label class="f">종류<select id="pType"><option value="">전체</option>' + types.map(function (t) {
        return '<option' + (pFilter.type === t ? ' selected' : '') + '>' + esc(t) + '</option>';
      }).join('') + '</select></label>' +
      '<label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="pInactive"' + (pFilter.inactive ? ' checked' : '') + '>사용 안 함 포함</label>' +
      '</div><div id="pList"></div>';

    function list() {
      var t = pFilter.text.trim().toLowerCase();
      return D.products.filter(function (p) {
        if (!pFilter.inactive && p.active === false) return false;
        if (pFilter.type && p.type !== pFilter.type) return false;
        if (t && [p.code, p.name, p.species, p.type].join(' ').toLowerCase().indexOf(t) < 0) return false;
        return true;
      }).sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
    }
    function draw() {
      var opt = S.calcOpt();
      var rows = list().map(function (p) {
        var jae = C.jaePerPiece(p.t, p.w, p.l, opt.divisor);
        var mr = p.price ? (p.price - p.cost) / p.price : 0;
        return '<tr data-id="' + p.id + '"' + (p.active === false ? ' style="opacity:.5"' : '') + '>' +
          '<td>' + esc(p.code) + '</td><td>' + esc(p.species) + '</td><td>' + esc(p.type) + '</td><td><b>' + esc(p.name) + '</b></td>' +
          '<td class="nowrap">' + esc(spec(p)) + '</td><td>' + esc(p.unit) + '</td>' +
          '<td class="num">' + (jae ? C.fmt(jae, 2) : '') + '</td>' +
          '<td class="num admin-only">' + C.fmt(p.cost) + '</td>' +
          '<td class="num"><b>' + C.fmt(p.price) + '</b> <span class="small muted">/' + esc(p.unit) + '</span></td>' +
          '<td class="num admin-only">' + (p.price ? pct(mr) : '') + '</td>' +
          '<td class="small muted nowrap">' + esc(p.updatedAt || '') + '</td>' +
          (admin ? '<td><button class="btn sm" data-act="edit">수정</button></td>' : '') +
          '</tr>';
      }).join('');
      $('#pList').innerHTML = '<div class="table-wrap"><table class="t"><thead><tr>' +
        '<th>코드</th><th>수종</th><th>종류</th><th>품명</th><th>규격</th><th>단위</th><th class="num">1개당 재수</th>' +
        '<th class="num admin-only">매입가</th><th class="num">판매가</th><th class="num admin-only">마진율</th><th>수정일</th>' + (admin ? '<th></th>' : '') +
        '</tr></thead><tbody>' + (rows || '<tr><td colspan="12" class="muted">품목이 없습니다.</td></tr>') + '</tbody></table></div>';
      $all('button[data-act=edit]', $('#pList')).forEach(function (b) {
        b.addEventListener('click', function () {
          productDialog(D.products.find(function (p) { return p.id === b.closest('tr').dataset.id; }), draw);
        });
      });
    }
    $('#pText').addEventListener('input', function (e) { pFilter.text = e.target.value; draw(); });
    $('#pType').addEventListener('change', function (e) { pFilter.type = e.target.value; draw(); });
    $('#pInactive').addEventListener('change', function (e) { pFilter.inactive = e.target.checked; draw(); });
    $('#pExport').addEventListener('click', function () {
      var rows = [admin ? PRODUCT_COLS : PRODUCT_COLS.filter(function (c) { return c !== '매입가'; })];
      D.products.forEach(function (p) {
        var r = [p.code, p.species, p.type, p.name, p.t, p.w, p.l, p.unit, p.cost, p.price];
        if (!admin) r.splice(8, 1);
        rows.push(r);
      });
      download('단가표_' + S.today() + '.csv', toCSV(rows), 'text/csv;charset=utf-8');
    });
    if (admin) {
      $('#pAdd').addEventListener('click', function () { productDialog(null, draw); });
      $('#pBulk').addEventListener('click', function () { bulkDialog(draw); });
      $('#pImport').addEventListener('click', function () { importProducts(draw); });
    }
    draw();
  }

  function recordPrice(p, field, before, after, reason) {
    if (C.num(before) === C.num(after)) return;
    D.priceHistory.push({ id: S.uid(), productId: p.id, field: field, before: C.num(before), after: C.num(after), date: S.today(), reason: reason || '' });
  }

  function dialog(html, onSubmit, onReady) {
    var dlg = document.createElement('dialog');
    dlg.innerHTML = '<form method="dialog">' + html + '</form>';
    document.body.appendChild(dlg);
    var form = $('form', dlg);
    form.addEventListener('submit', function (e) {
      var btn = e.submitter;
      if (btn && btn.value === 'cancel') return;
      if (btn && btn.value === 'extra') return;
      e.preventDefault();
      if (onSubmit(form) !== false) dlg.close();
    });
    dlg.addEventListener('close', function () { dlg.remove(); });
    if (onReady) onReady(form, dlg);
    dlg.showModal();
    return dlg;
  }

  function productDialog(p, done) {
    var isNew = !p;
    var x = p || { code: nextCode('P', D.products), species: '', type: '', name: '', t: '', w: '', l: '', unit: '재', cost: '', price: '', active: true };
    var hist = isNew ? [] : D.priceHistory.filter(function (h) { return h.productId === x.id; }).slice(-6).reverse();
    dialog(
      '<h2 style="margin-top:0">' + (isNew ? '품목 추가' : '품목 수정') + '</h2>' +
      '<div class="grid2">' +
      '<label class="f">품목코드<input name="code" required value="' + v(x.code) + '"></label>' +
      '<label class="f">품명<input name="name" required value="' + v(x.name) + '"></label>' +
      '<label class="f">수종<input name="species" value="' + v(x.species) + '" placeholder="예: 소나무, SPF"></label>' +
      '<label class="f">종류<input name="type" value="' + v(x.type) + '" placeholder="예: 각재, 판재, 합판"></label>' +
      '<label class="f">두께(mm)<input name="t" type="number" step="any" min="0" value="' + v(x.t) + '"></label>' +
      '<label class="f">폭(mm)<input name="w" type="number" step="any" min="0" value="' + v(x.w) + '"></label>' +
      '<label class="f">길이(mm)<input name="l" type="number" step="any" min="0" value="' + mmOf(x.l) + '" placeholder="예: 3600"></label>' +
      '<label class="f">판매 단위<select name="unit">' + C.UNITS.map(function (u) { return '<option' + (u === x.unit ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></label>' +
      '<label class="f">매입가 (단위당 원)<input name="cost" type="number" step="any" min="0" value="' + v(x.cost) + '"></label>' +
      '<label class="f">판매가 (단위당 원)<input name="price" type="number" step="any" min="0" required value="' + v(x.price) + '"></label>' +
      '</div>' +
      '<div class="jae-calc" style="margin-top:12px"><b>재당 단가로 판매가 계산</b>' +
      '<div class="row" style="margin-top:6px;align-items:flex-end">' +
      '<label class="f">재당 단가(원)<input id="pdJaePrice" type="number" step="any" min="0" value="' + v(D.settings.jaePrice || '') + '" placeholder="원하는 단가"></label>' +
      '<button class="btn" type="button" id="pdApply">판매가에 넣기</button></div>' +
      '<div class="small" id="pdJaeOut" style="margin-top:6px"></div></div>' +
      '<label class="small" style="display:flex;gap:6px;align-items:center;margin-top:12px"><input type="checkbox" name="active"' + (x.active !== false ? ' checked' : '') + '>견적에서 사용</label>' +
      (hist.length ? '<p class="small muted" style="margin-bottom:0">최근 단가 변경: ' + hist.map(function (h) {
        return h.date + ' ' + (h.field === 'price' ? '판매가' : '매입가') + ' ' + C.fmt(h.before) + '→' + C.fmt(h.after);
      }).join(' · ') + '</p>' : '') +
      '<div class="actions">' + (isNew ? '' : '<button class="btn danger" value="extra" data-del="1">삭제</button><span class="spacer"></span>') +
      '<button class="btn" value="cancel" formnovalidate>취소</button><button class="btn primary" value="ok">저장</button></div>',
      function (f) {
        var code = f.code.value.trim();
        if (D.products.some(function (o) { return o.code === code && o !== p; })) { uiAlert('이미 있는 품목코드입니다.'); return false; }
        var n = {
          code: code, name: f.name.value.trim(), species: f.species.value.trim(), type: f.type.value.trim(),
          t: C.num(f.t.value), w: C.num(f.w.value), l: C.num(f.l.value) / 1000, unit: f.unit.value,
          cost: C.num(f.cost.value), price: C.num(f.price.value), active: f.active.checked, updatedAt: S.today()
        };
        if ((n.unit === '재' || n.unit === 'm³') && !(n.t && n.w && n.l)) { uiAlert(n.unit + ' 단위는 두께·폭·길이가 모두 필요합니다.'); return false; }
        if (isNew) { n.id = S.uid(); D.products.push(n); }
        else {
          recordPrice(p, 'price', p.price, n.price, '직접 수정');
          recordPrice(p, 'cost', p.cost, n.cost, '직접 수정');
          Object.assign(p, n);
        }
        S.save(); toast('저장했습니다'); done();
      },
      function (form, dlg) {
        var pdCalc = function () {
          var opt = S.calcOpt(), per = C.jaePerPiece(form.t.value, form.w.value, C.num(form.l.value) / 1000, opt.divisor), P = C.num($('#pdJaePrice', form).value);
          var unit = form.unit.value, out = $('#pdJaeOut', form);
          if (!per) { out.innerHTML = '<span class="muted">두께·폭·길이를 넣으면 1개 재수가 계산됩니다.</span>'; return null; }
          var price = unit === '재' ? P : unit === 'm³' ? null : C.round(per * P, 0);
          out.innerHTML = '1개 = <b>' + fmtN(C.round(per, 4)) + '재</b>' + (P ? (unit === '재' ? ' · 판매 단위가 "재"라 판매가 = 재당 단가 <b>' + C.fmt(P) + '원</b>'
            : unit === 'm³' ? ' · m³ 단위는 직접 입력하세요' : ' × ' + C.fmt(P) + '원 = 1' + esc(unit) + '당 <b>' + C.fmt(price) + '원</b>') : '');
          return P ? price : null;
        };
        ['t', 'w', 'l', 'unit'].forEach(function (n) { form[n].addEventListener('input', pdCalc); form[n].addEventListener('change', pdCalc); });
        $('#pdJaePrice', form).addEventListener('input', pdCalc);
        $('#pdApply', form).addEventListener('click', function () {
          var price = pdCalc();
          if (price == null) { uiAlert('두께·폭·길이와 재당 단가를 먼저 넣어 주세요.'); return; }
          form.price.value = price; toast('판매가에 ' + C.fmt(price) + '원을 넣었습니다. [저장]을 눌러야 반영됩니다.');
        });
        pdCalc();
        var del = $('[data-del]', form);
        if (del) del.addEventListener('click', function (e) {
          e.preventDefault();
          var used = D.quotes.some(function (q) { return q.items.some(function (i) { return i.productId === p.id; }); });
          uiConfirm(used ? '이 품목은 지난 견적에 쓰였습니다. 삭제 대신 "견적에서 사용"을 끄는 것을 권합니다. 그래도 삭제할까요?' : p.name + ' 품목을 삭제할까요?', '삭제', true).then(function (ok) {
            if (!ok) return;
            D.products = D.products.filter(function (o) { return o !== p; });
            S.save(); dlg.close(); toast('삭제했습니다'); done();
          });
        });
      }
    );
  }

  function nextCode(prefix, list) {
    var max = 0;
    list.forEach(function (x) {
      var m = String(x.code || '').match(new RegExp('^' + prefix + '(\\d+)$'));
      if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    return prefix + String(max + 1).padStart(3, '0');
  }

  function bulkDialog(done) {
    var types = Array.from(new Set(D.products.map(function (p) { return p.type; }).filter(Boolean)));
    var species = Array.from(new Set(D.products.map(function (p) { return p.species; }).filter(Boolean)));
    function targets(f) {
      return D.products.filter(function (p) {
        return (!f.type.value || p.type === f.type.value) && (!f.species.value || p.species === f.species.value) && p.active !== false;
      });
    }
    dialog(
      '<h2 style="margin-top:0">단가 일괄 조정</h2>' +
      '<p class="small muted">시세가 바뀌었을 때 조건에 맞는 품목의 단가를 한 번에 올리거나 내립니다. 변경 내역은 품목별로 기록됩니다.</p>' +
      '<div class="grid2">' +
      '<label class="f">종류<select name="type"><option value="">전체</option>' + types.map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('') + '</select></label>' +
      '<label class="f">수종<select name="species"><option value="">전체</option>' + species.map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('') + '</select></label>' +
      '<label class="f">조정 항목<select name="field"><option value="price">판매가</option><option value="cost">매입가</option><option value="both">둘 다</option></select></label>' +
      '<label class="f">조정 비율 (%) · 인하는 음수<input name="pct" type="number" step="any" required placeholder="예: 5 또는 -3"></label>' +
      '<label class="f">반올림 단위<select name="unit"><option value="10">10원</option><option value="100" selected>100원</option><option value="1000">1,000원</option></select></label>' +
      '</div><p class="small" id="bulkCount" style="margin-bottom:0"></p>' +
      '<div class="actions"><button class="btn" value="cancel" formnovalidate>취소</button><button class="btn primary" value="ok">적용</button></div>',
      function (f) {
        var r = C.num(f.pct.value);
        if (!r) { uiAlert('조정 비율을 입력하세요.'); return false; }
        var list = targets(f);
        uiConfirm(list.length + '개 품목의 단가를 ' + (r > 0 ? '+' : '') + r + '% 조정할까요?', '적용').then(function (ok) {
          if (!ok) return;
          var unit = Number(f.unit.value);
          var fields = f.field.value === 'both' ? ['price', 'cost'] : [f.field.value];
          list.forEach(function (p) {
            fields.forEach(function (k) {
              var nv = C.roundMoney(p[k] * (1 + r / 100), unit, 'round');
              recordPrice(p, k, p[k], nv, '일괄 ' + (r > 0 ? '+' : '') + r + '%');
              p[k] = nv;
            });
            p.updatedAt = S.today();
          });
          S.save(); f.closest('dialog').close(); toast(list.length + '개 품목 단가를 조정했습니다'); done();
        });
        return false;
      },
      function (form) {
        function upd() { $('#bulkCount', form).textContent = '대상 품목: ' + targets(form).length + '개'; }
        form.type.addEventListener('change', upd); form.species.addEventListener('change', upd); upd();
      }
    );
  }

  function importProducts(done) {
    pickFile('.csv,text/csv').then(function (file) {
      if (!file) return;
      return readFile(file).then(function (text) {
        var rows = parseCSV(text);
        if (rows.length < 2) { uiAlert('내용이 없는 파일입니다.'); return; }
        var head = rows[0].map(function (h) { return h.trim(); });
        var idx = {};
        PRODUCT_COLS.forEach(function (c) { idx[c] = head.indexOf(c); });
        if (idx['품명'] < 0 || idx['판매가'] < 0) {
          uiAlert('첫 줄(제목 줄)에 최소한 "품명"과 "판매가" 열이 있어야 합니다.\n사용할 수 있는 열: ' + PRODUCT_COLS.join(', ') +
            '\n\n엑셀에서 [다른 이름으로 저장] → "CSV UTF-8(쉼표로 분리)"로 저장한 파일을 선택하세요.');
          return;
        }
        var added = 0, updated = 0, skipped = 0;
        rows.slice(1).forEach(function (r) {
          function get(c) { return idx[c] >= 0 ? (r[idx[c]] || '').trim() : ''; }
          var name = get('품명');
          if (!name) { skipped++; return; }
          var unit = get('단위') || '재';
          if (unit === 'm3' || unit === '루베') unit = 'm³';
          if (C.UNITS.indexOf(unit) < 0) unit = '개';
          var code = get('품목코드');
          var n = {
            species: get('수종'), type: get('종류'), name: name, t: C.num(get('두께')), w: C.num(get('폭')), l: C.num(get('길이')),
            unit: unit, price: C.num(get('판매가')), updatedAt: S.today()
          };
          if (idx['매입가'] >= 0) n.cost = C.num(get('매입가'));
          var ex = code ? D.products.find(function (p) { return p.code === code; }) : null;
          if (ex) {
            recordPrice(ex, 'price', ex.price, n.price, '엑셀 가져오기');
            if (n.cost != null) recordPrice(ex, 'cost', ex.cost, n.cost, '엑셀 가져오기');
            Object.assign(ex, n); updated++;
          } else {
            n.id = S.uid(); n.code = code || nextCode('P', D.products); n.active = true;
            if (n.cost == null) n.cost = 0;
            D.products.push(n); added++;
          }
        });
        S.save();
        uiAlert('가져오기 완료\n새 품목 ' + added + '개 · 갱신 ' + updated + '개' + (skipped ? ' · 품명 없어 건너뜀 ' + skipped + '줄' : ''));
        done();
      });
    });
  }

  /* ---------- 거래처 ---------- */
  function renderCustomers() {
    var cText = '';
    view.innerHTML =
      '<div class="row" style="margin-bottom:16px"><h1 style="margin:0">거래처</h1><span class="spacer"></span>' +
      '<button class="btn primary" id="cAdd">+ 거래처 추가</button></div>' +
      '<div class="card row"><label class="f grow">검색 (상호·담당자·연락처)<input id="cText"></label>' +
      '<div class="small muted">등급별 기본 할인율: ' + Object.keys(D.settings.grades).map(function (g) { return g + ' ' + D.settings.grades[g] + '%'; }).join(' · ') +
      ' <a href="#config">변경</a></div></div><div id="cList"></div>';
    function draw() {
      var t = cText.trim().toLowerCase();
      var rows = D.customers.filter(function (c) {
        return !t || [c.code, c.name, c.person, c.phone].join(' ').toLowerCase().indexOf(t) >= 0;
      }).sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (c) {
        var qs = D.quotes.filter(function (q) { return q.customerId === c.id || q.customerName === c.name; });
        return '<tr data-id="' + c.id + '"><td>' + esc(c.code) + '</td><td><b>' + esc(c.name) + '</b></td><td>' + esc(c.person) + '</td>' +
          '<td class="nowrap">' + esc(c.phone) + '</td><td>' + esc(c.bizNo) + '</td><td>' + esc(c.grade) + '</td>' +
          '<td class="num">' + S.customerDiscount(c) + '%' + (c.discount !== '' && c.discount != null ? ' <span class="small muted">(개별)</span>' : '') + '</td>' +
          '<td class="num">' + (qs.length ? '<a href="#quotes-c-' + c.id + '">' + qs.length + '건</a>' : '0건') + '</td>' +
          '<td class="small">' + esc(c.memo) + '</td>' +
          '<td class="nowrap"><a class="btn sm" href="#new-c-' + c.id + '">견적 작성</a> <button class="btn sm" data-act="edit">수정</button></td></tr>';
      }).join('');
      $('#cList').innerHTML = '<div class="table-wrap"><table class="t"><thead><tr><th>코드</th><th>상호</th><th>담당자</th><th>연락처</th><th>사업자번호</th><th>등급</th><th class="num">할인율</th><th class="num">견적</th><th>메모</th><th></th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="10" class="muted">거래처가 없습니다.</td></tr>') + '</tbody></table></div>';
      $all('button[data-act=edit]', $('#cList')).forEach(function (b) {
        b.addEventListener('click', function () { customerDialog(findCustomer(b.closest('tr').dataset.id), draw); });
      });
    }
    $('#cText').addEventListener('input', function (e) { cText = e.target.value; draw(); });
    $('#cAdd').addEventListener('click', function () { customerDialog(null, draw); });
    draw();
  }

  function customerDialog(c, done) {
    var isNew = !c;
    var x = c || { code: nextCode('C', D.customers), name: '', person: '', phone: '', bizNo: '', grade: '소매', discount: '', memo: '' };
    dialog(
      '<h2 style="margin-top:0">' + (isNew ? '거래처 추가' : '거래처 수정') + '</h2><div class="grid2">' +
      '<label class="f">거래처코드<input name="code" required value="' + v(x.code) + '"></label>' +
      '<label class="f">상호<input name="name" required value="' + v(x.name) + '"></label>' +
      '<label class="f">담당자<input name="person" value="' + v(x.person) + '"></label>' +
      '<label class="f">연락처<input name="phone" value="' + v(x.phone) + '"></label>' +
      '<label class="f">사업자번호<input name="bizNo" value="' + v(x.bizNo) + '"></label>' +
      '<label class="f">대표자<input name="ceo" value="' + v(x.ceo) + '"></label>' +
      '<label class="f">업태<input name="bizType" value="' + v(x.bizType) + '"></label>' +
      '<label class="f">종목<input name="bizItem" value="' + v(x.bizItem) + '"></label>' +
      '<label class="f" style="grid-column:1/-1">사업장 주소<input name="address" value="' + v(x.address) + '"></label>' +
      '<label class="f">등급<select name="grade">' + Object.keys(D.settings.grades).map(function (g) {
        return '<option value="' + esc(g) + '"' + (g === x.grade ? ' selected' : '') + '>' + esc(g) + ' (' + D.settings.grades[g] + '%)</option>';
      }).join('') + '</select></label>' +
      '<label class="f">개별 할인율 % (비우면 등급 기본값)<input name="discount" type="number" step="any" min="0" max="100" value="' + v(x.discount) + '"></label>' +
      '<label class="f">메모<input name="memo" value="' + v(x.memo) + '"></label>' +
      '</div><div class="actions">' + (isNew ? '' : '<button class="btn danger" value="extra" data-del="1">삭제</button><span class="spacer"></span>') +
      '<button class="btn" value="cancel" formnovalidate>취소</button><button class="btn primary" value="ok">저장</button></div>',
      function (f) {
        var name = f.name.value.trim();
        if (D.customers.some(function (o) { return o.name === name && o !== c; })) { uiAlert('같은 상호의 거래처가 이미 있습니다.'); return false; }
        var n = {
          code: f.code.value.trim(), name: name, person: f.person.value.trim(), phone: f.phone.value.trim(), bizNo: f.bizNo.value.trim(),
          ceo: f.ceo.value.trim(), bizType: f.bizType.value.trim(), bizItem: f.bizItem.value.trim(), address: f.address.value.trim(),
          grade: f.grade.value, discount: f.discount.value === '' ? '' : C.num(f.discount.value), memo: f.memo.value.trim()
        };
        if (isNew) { n.id = S.uid(); D.customers.push(n); } else Object.assign(c, n);
        S.save(); toast('저장했습니다'); done();
      },
      function (form, dlg) {
        var del = $('[data-del]', form);
        if (del) del.addEventListener('click', function (e) {
          e.preventDefault();
          uiConfirm(c.name + ' 거래처를 삭제할까요? (지난 견적은 그대로 남습니다)', '삭제', true).then(function (ok) {
            if (!ok) return;
            D.customers = D.customers.filter(function (o) { return o !== c; });
            S.save(); dlg.close(); toast('삭제했습니다'); done();
          });
        });
      }
    );
  }

  /* ---------- 설정 ---------- */
  function resizeImage(dataUrl, max) {
    return loadImg(dataUrl).then(function (img) {
      if (!img) return '';
      var r = Math.min(1, max / Math.max(img.width, img.height));
      var cv = document.createElement('canvas');
      cv.width = Math.round(img.width * r); cv.height = Math.round(img.height * r);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      return cv.toDataURL('image/png');
    });
  }

  /* 직인 실제 크기(mm) — 설정값이 없으면 18mm */
  function stampMm() { return C.num(D.settings.stampMm) || 18; }

  /* 사진 자동 편집: 배경을 투명하게 지우고, 그림 부분만 잘라냄
     kind = 'stamp' → 빨간 도장만 남김 (정사각형으로 맞춤)
     kind = 'logo'  → 바탕색(모서리 색)과 다른 부분만 남김 */
  function cleanImage(dataUrl, kind) {
    return loadImg(dataUrl).then(function (img) {
      if (!img) return '';
      /* 너무 큰 사진은 먼저 1600px 이하로 줄여서 처리 속도 확보 */
      var r0 = Math.min(1, 1600 / Math.max(img.width, img.height));
      var w = Math.max(1, Math.round(img.width * r0)), h = Math.max(1, Math.round(img.height * r0));
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      var g = cv.getContext('2d'); g.drawImage(img, 0, 0, w, h);
      var id = g.getImageData(0, 0, w, h), p = id.data, i, x, y;

      /* 로고용 바탕색 = 네 모서리 색의 평균 */
      var bg = [0, 0, 0];
      if (kind !== 'stamp') {
        [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].forEach(function (c) {
          var k = (c[1] * w + c[0]) * 4; bg[0] += p[k] / 4; bg[1] += p[k + 1] / 4; bg[2] += p[k + 2] / 4;
        });
      }
      var xs = [], ys = [];
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        i = (y * w + x) * 4;
        var R = p[i], G = p[i + 1], B = p[i + 2], a;
        if (kind === 'stamp') {
          /* 빨간 정도 = 빨강 - (초록·파랑 중 큰 값). 클수록 도장 잉크 */
          var red = R - Math.max(G, B);
          a = Math.max(0, Math.min(1, (red - 35) / 70));
          /* 도장색은 선명한 인주색으로 통일 */
          p[i] = 210; p[i + 1] = 20; p[i + 2] = 30;
        } else {
          /* 바탕색과의 차이가 클수록 그림 부분 */
          var d = Math.sqrt((R - bg[0]) * (R - bg[0]) + (G - bg[1]) * (G - bg[1]) + (B - bg[2]) * (B - bg[2]));
          a = Math.max(0, Math.min(1, (d - 18) / 60));
        }
        a = a * (p[i + 3] / 255);
        p[i + 3] = Math.round(a * 255);
        if (a > 0.35) { xs.push(x); ys.push(y); }
      }
      if (xs.length < 20) return kind === 'stamp' ? '' : dataUrl;   /* 그림을 못 찾으면 원본 그대로 */
      g.putImageData(id, 0, 0);

      var x0, x1, y0, y1;
      if (kind === 'stamp') {
        /* 도장: 화면 속 다른 빨간 점은 버리고, 가장 큰 빨간 덩어리(=도장)만 찾음
           사진을 작은 칸(격자)으로 나눠 이웃한 칸끼리 묶은 뒤, 점이 가장 많은 묶음 선택 */
        var cs = Math.max(2, Math.round(Math.max(w, h) / 120)), gw = Math.ceil(w / cs), gh = Math.ceil(h / cs);
        var cnt = new Int32Array(gw * gh), lab = new Int32Array(gw * gh), n;
        for (n = 0; n < xs.length; n++) cnt[Math.floor(ys[n] / cs) * gw + Math.floor(xs[n] / cs)]++;
        var best = { size: 0 }, cur = 0;
        for (n = 0; n < gw * gh; n++) {
          if (!cnt[n] || lab[n]) continue;
          cur++; var st = [n], box = { size: 0, a: gw, b: 0, c: gh, d: 0 }; lab[n] = cur;
          while (st.length) {
            var q = st.pop(), qx = q % gw, qy = (q - qx) / gw;
            box.size += cnt[q];
            if (qx < box.a) box.a = qx; if (qx > box.b) box.b = qx; if (qy < box.c) box.c = qy; if (qy > box.d) box.d = qy;
            /* 2칸 이내 이웃까지 같은 덩어리로 봄 (도장 글자 사이 빈틈 허용) */
            for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
              var nx = qx + dx, ny = qy + dy;
              if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
              var k2 = ny * gw + nx;
              if (cnt[k2] && !lab[k2]) { lab[k2] = cur; st.push(k2); }
            }
          }
          if (box.size > best.size) best = box;
        }
        x0 = best.a * cs; x1 = Math.min(w - 1, (best.b + 1) * cs - 1); y0 = best.c * cs; y1 = Math.min(h - 1, (best.d + 1) * cs - 1);
        /* 도장 밖의 빨간 점은 지움 */
        g.putImageData(id, 0, 0);
        var keep = g.getImageData(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
        g.clearRect(0, 0, w, h); g.putImageData(keep, x0, y0);
      } else {
        /* 로고: 튀는 점은 빼고 (양 끝 0.5% 제외) */
        xs.sort(function (a, b) { return a - b; }); ys.sort(function (a, b) { return a - b; });
        var cut = Math.floor(xs.length * 0.005);
        x0 = xs[cut]; x1 = xs[xs.length - 1 - cut]; y0 = ys[cut]; y1 = ys[ys.length - 1 - cut];
      }
      var bw = x1 - x0 + 1, bh = y1 - y0 + 1, m = Math.round(Math.max(bw, bh) * 0.04);
      var outW = bw + m * 2, outH = bh + m * 2;
      if (kind === 'stamp') outW = outH = Math.max(outW, outH);   /* 도장은 정사각형 */
      /* 도장 300px(18mm 인쇄에 충분), 로고 최대 400px.
         설정 저장 한도(약 240KB) 때문에 파일이 크면 조금씩 줄여서 다시 만듦 */
      var max = kind === 'stamp' ? 300 : 400, limit = kind === 'stamp' ? 80000 : 110000;
      var r = Math.min(max / outW, max / outH), url;
      if (kind !== 'stamp') r = Math.min(1, r);
      for (var tries = 0; tries < 6; tries++) {
        var out = document.createElement('canvas');
        out.width = Math.max(1, Math.round(outW * r)); out.height = Math.max(1, Math.round(outH * r));
        var og = out.getContext('2d');
        og.imageSmoothingQuality = 'high';
        /* 가운데 정렬해서 붙이기 */
        og.drawImage(cv, x0, y0, bw, bh, ((outW - bw) / 2) * r, ((outH - bh) / 2) * r, bw * r, bh * r);
        url = out.toDataURL('image/png');
        if (url.length <= limit) break;
        r *= 0.8;
      }
      return url;
    });
  }

  function renderSettings() {
    var s = D.settings;
    var locked = s.adminPin && !isAdmin();
    var grades = Object.keys(s.grades);
    view.innerHTML =
      '<h1>설정</h1>' +
      (locked ? '<div class="card" style="border-color:var(--warn)">설정 변경은 관리자 모드에서만 할 수 있습니다.</div>' : '') +
      '<form id="sForm"><fieldset ' + (locked ? 'disabled' : '') + ' style="border:none;padding:0;margin:0">' +
      '<div class="card"><h2 style="margin-top:0">회사 정보 (견적서에 인쇄)</h2><div class="row">' +
      '<label class="f grow">상호<input name="companyName" value="' + v(s.companyName) + '"></label>' +
      '<label class="f">대표자<input name="ceo" value="' + v(s.ceo) + '"></label>' +
      '<label class="f">사업자등록번호<input name="bizNo" value="' + v(s.bizNo) + '"></label></div>' +
      '<div class="row" style="margin-top:10px"><label class="f grow">주소<input name="address" value="' + v(s.address) + '"></label>' +
      '<label class="f">전화<input name="phone" value="' + v(s.phone) + '"></label>' +
      '<label class="f">팩스<input name="fax" value="' + v(s.fax) + '"></label></div>' +
      '<div class="row" style="margin-top:10px"><label class="f">업태<input name="bizType" value="' + v(s.bizType) + '" placeholder="예: 도소매"></label>' +
      '<label class="f">종목<input name="bizItem" value="' + v(s.bizItem) + '" placeholder="예: 목재"></label>' +
      '<span class="small muted" style="align-self:end">거래명세서·세금계산서에 인쇄됩니다</span></div>' +
      '<div class="row" style="margin-top:10px"><label class="f grow">입금계좌<input name="bank" value="' + v(s.bank) + '"></label></div>' +
      '<div class="row" style="margin-top:14px">' +
      imgField('logo', '로고', s.logo) + imgField('stamp', '직인(도장)', s.stamp) +
      '<label class="f" style="align-self:flex-start">도장 크기 (지름 mm)<input name="stampMm" type="number" min="8" max="40" step="1" value="' + (C.num(s.stampMm) || 18) + '" style="width:90px"></label>' +
      '</div>' +
      '<p class="small muted" style="margin:8px 0 0">사진을 올리면 배경이 자동으로 지워집니다. 도장은 인쇄할 때 위 크기(실제 도장 크기)로 찍힙니다.</p></div>' +
      '<div class="card"><h2 style="margin-top:0">계산 규칙</h2>' +
      '<div class="jae-box"><b>단가 계산 규칙</b>' +
      '<div class="jae-rule"><span>재적 = 길이(m) × 폭(m) × 두께(m) × 300 × 수량</span><span>공급가액 = 재적 × 단가(재당)</span><span>부가세 = 공급가액 × 10%</span></div>' +
      '<label class="f" style="max-width:260px;margin-top:10px">재당 단가 (1재당 원)<input name="jaePrice" type="number" step="any" min="0" value="' + v(s.jaePrice || '') + '" placeholder="예: 4000"></label>' +
      '<p class="jae-ex" id="jaeEx"></p>' +
      '</div>' +
      '<div class="row">' +
      '<label class="f">금액 끝자리 단위<select name="roundUnit">' + [1, 10, 100, 1000].map(function (u) {
        return '<option value="' + u + '"' + (Number(s.roundUnit) === u ? ' selected' : '') + '>' + C.fmt(u) + '원</option>';
      }).join('') + '</select></label>' +
      '<label class="f">처리 방식<select name="roundMode">' + [['floor', '절사(버림)'], ['round', '반올림'], ['ceil', '올림']].map(function (o) {
        return '<option value="' + o[0] + '"' + (s.roundMode === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></label>' +
      '<label class="f">부가세 기본값<select name="vatMode">' + [['separate', '별도'], ['included', '포함'], ['none', '미적용']].map(function (o) {
        return '<option value="' + o[0] + '"' + (s.vatMode === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></label>' +
      '<label class="f">견적 유효기간(일)<input name="validDays" type="number" min="1" value="' + v(s.validDays) + '"></label>' +
      '</div><p class="small muted">금액은 줄마다 위 끝자리 규칙으로 정리됩니다.</p>' +
      '<h2>거래처 등급별 기본 할인율</h2><div class="row">' + grades.map(function (g) {
        return '<label class="f">' + esc(g) + ' (%)<input name="grade_' + esc(g) + '" type="number" step="any" min="0" max="100" value="' + v(s.grades[g]) + '"></label>';
      }).join('') + '</div>' +
      '<label class="f" style="margin-top:14px">견적서 기본 비고<textarea name="notes" rows="3">' + esc(s.notes) + '</textarea></label>' +
      '</div>' +
      '</fieldset>' +
      '<div class="card"><h2 style="margin-top:0">단가 계산기</h2>' +
      '<p class="small muted" style="margin-top:0">길이·폭·두께는 mm로 넣습니다. 계산용이라 저장되지 않습니다. (직원도 사용 가능)</p>' +
      '<div class="table-wrap"><table class="t jc-table"><thead><tr><th>분류</th><th class="num">길이</th><th class="num">폭</th><th class="num">두께</th><th class="num">수량</th>' +
      '<th class="num">재적</th><th class="num">단가(재당)</th><th class="num">공급가액</th><th class="num">부가세</th><th></th></tr></thead><tbody id="jcRows"></tbody></table></div>' +
      '<div class="row" style="margin-top:8px"><button class="btn" type="button" id="jcAdd">+ 한 줄 추가</button></div>' +
      '<div class="jc-total" id="jcTotal"></div></div>' +
      '<fieldset ' + (locked ? 'disabled' : '') + ' style="border:none;padding:0;margin:0">' +
      '<div class="card"><h2 style="margin-top:0">관리자 PIN</h2>' +
      '<p class="small muted">PIN을 정하면 관리자 모드(매입가·마진 보기, 단가 수정, 설정 변경)로 바꿀 때 PIN을 물어봅니다. 직원이 매입가를 실수로 보지 않게 하는 용도이며, 강한 보안 장치는 아닙니다.</p>' +
      '<label class="f" style="max-width:220px">PIN (비우면 사용 안 함)<input name="adminPin" type="password" autocomplete="new-password" value="' + v(s.adminPin) + '"></label></div>' +
      '<div class="row" style="justify-content:flex-end;margin-bottom:24px"><button class="btn primary" type="submit">설정 저장</button></div>' +
      '</fieldset></form>' +
      (S.canShare && S.canShare() ? '<div class="card" id="pwCard"><h2 style="margin-top:0">접속 비밀번호</h2>' +
        '<p class="small">새 컴퓨터·휴대폰에서 처음 열 때 이 비밀번호를 <b>한 번</b> 넣으면 바로 연결됩니다. 그다음부터는 그냥 열립니다.</p>' +
        '<p class="small" id="pwState">확인 중…</p>' +
        (locked ? '<p class="small muted">비밀번호는 관리자 모드에서만 바꿀 수 있습니다.</p>' :
        '<div class="row"><label class="f">새 비밀번호 (6자 이상)<input id="pwNew" type="password" autocomplete="new-password"></label>' +
        '<label class="f">한 번 더<input id="pwNew2" type="password" autocomplete="new-password"></label>' +
        '<button class="btn primary" id="pwSave" type="button">비밀번호 저장</button></div>' +
        '<p class="small" style="color:#b3412e;margin-bottom:0">⚠ 이 비밀번호를 아는 사람은 모든 견적·단가를 볼 수 있습니다. 남에게 알려 주지 마세요.</p>') +
        '<p class="small" style="margin:14px 0 4px"><b>연결된 기기</b></p><div id="devList" class="small muted">확인 중…</div>' +
        '<div class="row" style="margin-top:10px"><button class="btn link" id="leaveShop" type="button">이 기기 연결 해제</button></div></div>' : '') +
      (canPwa ? '<div class="card"><h2 style="margin-top:0">휴대폰 앱으로 설치</h2>' +
        (isStandalone() ? '<p class="small">지금 앱으로 실행 중입니다. ✔</p>' :
        '<p class="small">휴대폰 홈 화면에 "근우드 견적" 아이콘을 만들어, 앱처럼 눌러서 바로 엽니다. (설치비·가입 없음)</p>' +
        '<button class="btn primary" type="button" id="installApp">앱으로 설치</button>') + '</div>' : '') +
      '<div class="card"><h2 style="margin-top:0">백업과 복원</h2>' +
      '<p class="small muted">' + (S.mode === 'db'
        ? '모든 데이터는 온라인(' + (S.backend === 'firebase' ? 'Firebase' : 'Claude') + ')에 저장되어 PC·노트북·휴대폰 어디서 열어도 같은 내용이 보입니다. 그래도 한 달에 한 번은 백업 파일을 내려받아 보관하세요.'
        : '모든 데이터는 이 컴퓨터의 이 브라우저 안에만 저장됩니다. 브라우저 기록을 지우거나 다른 PC를 쓰면 보이지 않으니, 일주일에 한 번 이상 백업 파일을 내려받아 USB나 클라우드에 보관하세요.') + '</p>' +
      '<div class="row"><button class="btn primary" id="bExport">백업 파일 내려받기</button>' +
      '<button class="btn" id="bImport"' + (locked ? ' disabled' : '') + '>백업 파일로 복원</button>' +
      '<span class="spacer"></span><button class="btn danger" id="bReset"' + (locked ? ' disabled' : '') + '>예시 데이터로 초기화</button></div>' +
      '<p class="small muted" style="margin-bottom:0">현재: 품목 ' + D.products.length + '개 · 거래처 ' + D.customers.length + '곳 · 견적 ' + D.quotes.length + '건</p></div>';

    var pending = { logo: s.logo, stamp: s.stamp };
    ['logo', 'stamp'].forEach(function (k) {
      var inp = $('#img_' + k);
      inp.addEventListener('change', function () {
        var f = inp.files[0];
        if (!f) return;
        /* 올린 사진은 배경을 자동으로 지우고 그림 부분만 잘라 저장 */
        readFile(f, true).then(function (d) { return cleanImage(d, k); }).then(function (d) {
          if (!d) { toast('도장(빨간색)을 찾지 못했습니다. 도장이 잘 보이는 사진으로 올려 주세요'); return; }
          pending[k] = d; $('#prev_' + k).innerHTML = '<img src="' + d + '" style="max-height:60px;max-width:160px">';
        });
      });
      $('#clr_' + k).addEventListener('click', function () { pending[k] = ''; $('#prev_' + k).innerHTML = '<span class="small muted">없음</span>'; });
    });

    /* 예시 공식: 관리자가 넣은 재당 단가로 바로 계산해 보여 줌 */
    function jaeExDraw() {
      var P = C.num($('#sForm').jaePrice.value);
      var supply = C.roundMoney(10.8 * P, s.roundUnit, s.roundMode), vat = Math.floor(supply * 0.1);
      $('#jaeEx').innerHTML = '예) 3,600 × 100 × 100 (mm) 1개 → 3.6 × 0.1 × 0.1 × 300 = <b>10.8재</b> → × ' +
        (P ? '<b class="jae-p">' + C.fmt(P) + '원</b> = <b>' + C.fmt(supply) + '원</b> + 부가세 ' + C.fmt(vat) + '원'
           : '<b class="jae-p">재당 단가</b> (위 칸에 입력하세요)');
    }
    $('#sForm').jaePrice.addEventListener('input', jaeExDraw);
    jaeExDraw();
    /* 단가 계산기 (사진의 견적 화면과 같은 방식) */
    var jcRows = [{ name: '방부목', l: 3600, w: 100, t: 100, q: 1, p: s.jaePrice || 4000 }];
    function jcCalc(r) {
      var jae = C.round((C.num(r.l) / 1000) * (C.num(r.w) / 1000) * (C.num(r.t) / 1000) * 300 * C.num(r.q), 2);
      var supply = C.roundMoney(jae * C.num(r.p), s.roundUnit, s.roundMode);
      return { jae: jae, supply: supply, vat: Math.floor(supply * 0.1) };
    }
    function jcDraw() {
      $('#jcRows').innerHTML = jcRows.map(function (r, i) {
        var inp = function (k, cls) { return '<input class="n ' + (cls || '') + '" data-k="' + k + '" type="' + (k === 'name' ? 'text' : 'number') + '" step="any" min="0" value="' + v(r[k]) + '">'; };
        return '<tr data-i="' + i + '"><td>' + inp('name', 'jc-name') + '</td><td>' + inp('l') + '</td><td>' + inp('w') + '</td><td>' + inp('t') + '</td><td>' + inp('q') + '</td>' +
          '<td class="num" data-c="jae"></td><td>' + inp('p', 'jc-price') + '</td><td class="num" data-c="supply"></td><td class="num" data-c="vat"></td>' +
          '<td><button class="btn link" type="button" data-del="' + i + '" title="줄 삭제">✕</button></td></tr>';
      }).join('');
      jcUpdate();
    }
    function jcUpdate() {
      var tq = 0, tj = 0, ts = 0, tv = 0;
      $all('#jcRows tr').forEach(function (tr, i) {
        var c = jcCalc(jcRows[i]);
        $('[data-c=jae]', tr).textContent = c.jae ? C.fmt(c.jae, 2) : '';
        $('[data-c=supply]', tr).textContent = c.supply ? C.fmt(c.supply) : '';
        $('[data-c=vat]', tr).textContent = c.vat ? C.fmt(c.vat) : '';
        tq += C.num(jcRows[i].q); tj += c.jae; ts += c.supply; tv += c.vat;
      });
      $('#jcTotal').innerHTML = '<span>합계 수량 <b>' + C.fmt(tq) + '</b></span><span>재적 <b>' + C.fmt(C.round(tj, 2), 2) + '</b></span>' +
        '<span>공급가액 <b>' + C.fmt(ts) + '</b></span><span>부가세 <b>' + C.fmt(tv) + '</b></span><span class="jc-grand">합계금액 <b>' + C.fmt(ts + tv) + '원</b></span>';
    }
    $('#jcRows').addEventListener('input', function (e) {
      var k = e.target.dataset.k, tr = e.target.closest('tr'); if (!k || !tr) return;
      jcRows[Number(tr.dataset.i)][k] = e.target.value; jcUpdate();
    });
    $('#jcRows').addEventListener('keydown', function (e) { if (e.key === 'Enter') e.preventDefault(); });
    $('#jcRows').addEventListener('click', function (e) {
      var d = e.target.closest('[data-del]'); if (!d) return;
      jcRows.splice(Number(d.dataset.del), 1); if (!jcRows.length) jcRows.push({ name: '', l: '', w: '', t: '', q: 1, p: s.jaePrice || '' });
      jcDraw();
    });
    $('#jcAdd').addEventListener('click', function () { jcRows.push({ name: '', l: 3600, w: '', t: '', q: 1, p: s.jaePrice || '' }); jcDraw(); });
    jcDraw();
    $('#sForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target;
      ['companyName', 'ceo', 'bizNo', 'address', 'phone', 'fax', 'bizType', 'bizItem', 'bank', 'notes', 'adminPin', 'roundMode', 'vatMode'].forEach(function (k) { s[k] = f[k].value; });
      s.jaePrice = C.num(f.jaePrice.value);
      s.roundUnit = Number(f.roundUnit.value);
      s.validDays = Number(f.validDays.value) || 7;
      grades.forEach(function (g) { s.grades[g] = C.num(f['grade_' + g].value); });
      s.logo = pending.logo; s.stamp = pending.stamp;
      s.stampMm = Math.min(40, Math.max(8, C.num(f.stampMm.value) || 18));   /* 도장 크기 8~40mm */
      if (S.save()) { toast('설정을 저장했습니다'); $('#brandName').textContent = s.companyName || '근우드'; }
    });
    if ($('#installApp')) $('#installApp').addEventListener('click', installApp);
    if ($('#pwCard')) {
      /* 접속 비밀번호: 정해졌는지 보여 주고, 관리자는 새로 정하거나 바꿈 */
      var showPwState = function () {
        S.passwordInfo().then(function (at) {
          $('#pwState').innerHTML = at ? '✔ 비밀번호가 정해져 있습니다. <span class="muted">(' + esc(String(at).slice(0, 10)) + ' 저장)</span>'
            : '<b style="color:#b3412e">아직 비밀번호가 없습니다.</b> 아래에서 정해 주세요.';
        }).catch(function () { $('#pwState').textContent = '상태를 불러오지 못했습니다.'; });
      };
      showPwState();
      if ($('#pwSave')) $('#pwSave').addEventListener('click', function () {
        var a = $('#pwNew').value, b = $('#pwNew2').value;
        if (a.length < 6) { uiAlert('비밀번호는 6자 이상으로 정해 주세요.'); return; }
        if (a !== b) { uiAlert('두 칸의 비밀번호가 다릅니다.'); return; }
        $('#pwSave').disabled = true;
        S.setPassword(a).then(function () {
          $('#pwNew').value = ''; $('#pwNew2').value = '';
          toast('접속 비밀번호를 저장했습니다'); showPwState();
        }).catch(function () { uiAlert('저장하지 못했습니다. 인터넷 연결을 확인해 주세요.'); })
          .then(function () { $('#pwSave').disabled = false; });
      });
      S.listDevices().then(function (list) {
        $('#devList').innerHTML = list.length + '대 연결됨<br>' + list.map(function (d) {
          return '· ' + esc(deviceName(d.device)) + ' <span class="muted">(' + esc((d.joinedAt || '').slice(0, 10)) + ' 연결)</span>' + (d.me ? ' <b>← 지금 이 기기</b>' : '');
        }).join('<br>');
      }).catch(function () { $('#devList').textContent = '목록을 불러오지 못했습니다.'; });
      $('#leaveShop').addEventListener('click', function () {
        uiConfirm('이 기기의 가게 연결을 해제할까요?\n데이터는 온라인에 그대로 남고, 접속 비밀번호를 다시 넣으면 다시 연결됩니다.', '연결 해제').then(function (ok) { if (ok) S.leaveShop(); });
      });
    }
    $('#bExport').addEventListener('click', function () {
      download('근우드견적_백업_' + S.today().replace(/-/g, '') + '.json', JSON.stringify(D, null, 1), 'application/json')
        .then(function (ok) { if (ok) toast('백업 파일을 저장했습니다'); });
    });
    $('#bImport').addEventListener('click', function () {
      pickFile('.json,application/json').then(function (file) {
        if (!file) return;
        readFile(file).then(function (text) {
          var obj;
          try { obj = JSON.parse(text); } catch (err) { uiAlert('백업 파일을 읽을 수 없습니다.'); return; }
          if (!obj || !Array.isArray(obj.products) || !Array.isArray(obj.quotes)) { uiAlert('이 프로그램의 백업 파일이 아닙니다.'); return; }
          uiConfirm('지금 데이터를 모두 지우고 백업 파일(품목 ' + obj.products.length + '개, 견적 ' + obj.quotes.length + '건)로 바꿀까요?', '복원', true).then(function (ok) {
            if (!ok) return;
            D = S.replaceAll(obj); toast('복원했습니다'); route();
          });
        });
      });
    });
    $('#bReset').addEventListener('click', function () {
      uiConfirm('모든 품목·거래처·견적을 지우고 예시 데이터로 되돌릴까요? 되돌릴 수 없습니다. 먼저 백업하세요.', '초기화', true).then(function (ok) {
        if (!ok) return;
        D = S.reset(); sDel('wq.admin'); applyMode(); toast('초기화했습니다'); route();
      });
    });
  }

  function imgField(k, label, src) {
    return '<div class="f" style="display:flex;flex-direction:column;gap:6px;font-size:12px;color:var(--quiet)">' + label +
      '<div id="prev_' + k + '">' + (src ? '<img src="' + src + '" style="max-height:60px;max-width:160px">' : '<span class="small muted">없음</span>') + '</div>' +
      '<div class="row"><input type="file" accept="image/*" id="img_' + k + '" style="max-width:220px"><button type="button" class="btn sm" id="clr_' + k + '">지우기</button></div></div>';
  }

  /* ---------- 시작 ---------- */
  var syncEl = $('#syncState');
  function setSync(state) {
    if (!syncEl) return;
    var map = {
      local: ['이 PC에 저장', 'local'], saving: ['저장 중…', 'saving'], saved: ['온라인 저장됨', 'ok'],
      failed: ['저장 실패', 'bad'], login: ['로그인 필요', 'saving'], offline: ['온라인 연결 안 됨 · 이 기기에만 저장', 'bad']
    };
    var m = map[state] || map.local;
    syncEl.textContent = m[0];
    syncEl.className = 'sync sync-' + m[1];
  }
  S.on('status', setSync);
  S.on('error', function (msg) { uiAlert(msg); });
  S.on('change', function () {
    /* 다른 기기에서 바뀐 내용: 입력 중이 아닐 때만 화면을 다시 그림 */
    if (current === 'quote' || document.querySelector('dialog[open]')) return;
    route(true);
  });
  S.on('needShop', function () {
    setSync('login');
    view.innerHTML = '<div class="card login-card">' +
      '<h1>근우드 견적</h1>' +
      '<p>접속 비밀번호를 넣어 주세요. <span class="muted">(이 기기에서 처음 한 번만)</span></p>' +
      /* 비밀번호 칸: 한 번 맞히면 이 기기에 기억되어 다음부터는 바로 열림 */
      '<form id="pwForm" class="row" style="margin-top:8px">' +
      '<input id="pwInput" type="password" class="grow" placeholder="접속 비밀번호" autocomplete="current-password">' +
      '<button class="btn primary" id="pwBtn" type="submit">열기</button></form>' +
      '<p class="small" id="pwMsg" style="min-height:1.4em"></p>' +
      '<details class="small muted" style="margin-top:18px"><summary>다른 방법</summary>' +
      '<p style="margin:10px 0 4px">가게 연결 링크가 있으면 붙여넣기</p>' +
      '<div class="row"><input id="joinText" class="grow" placeholder="연결 링크 붙여넣기" autocomplete="off">' +
      '<button class="btn" id="joinBtn" type="button">연결</button></div>' +
      '<p id="joinMsg"></p>' +
      '<p style="margin:14px 0 4px">처음 사용하는 경우에만</p>' +
      '<button class="btn" id="newShopBtn" type="button">새 가게 만들기</button>' +
      '<p id="shopMsg"></p></details></div>';
    setTimeout(function () { var i = $('#pwInput'); if (i) i.focus(); }, 50);
    $('#pwForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var pw = $('#pwInput').value, msg = $('#pwMsg');
      if (!pw) { msg.textContent = '비밀번호를 넣어 주세요.'; return; }
      $('#pwBtn').disabled = true; msg.style.color = ''; msg.textContent = '확인 중…';
      S.loginWithPassword(pw).then(function (ok) {
        if (ok) { msg.textContent = '열었습니다. 불러오는 중…'; return; }
        $('#pwBtn').disabled = false; msg.style.color = '#b3412e';
        msg.textContent = '비밀번호가 맞지 않습니다. (아직 안 정했다면 연결된 기기의 설정 → 접속 비밀번호에서 먼저 정하세요)';
      }).catch(function () {
        $('#pwBtn').disabled = false; msg.style.color = '#b3412e';
        msg.textContent = '확인하지 못했습니다. 인터넷 연결을 확인해 주세요.';
      });
    });
    $('#joinBtn').addEventListener('click', function () {
      if (!S.joinWithText($('#joinText').value)) $('#joinMsg').textContent = '연결 링크가 아닙니다. 링크 전체(…#join=…)를 붙여넣어 주세요.';
    });
    $('#newShopBtn').addEventListener('click', function () {
      uiConfirm('새 가게를 만들까요?\n이미 다른 기기에서 쓰고 있다면 만들지 말고, 그 기기의 "가게 연결 링크"를 여세요. 새로 만들면 데이터가 따로 생깁니다.', '새로 만들기').then(function (ok) {
        if (!ok) return;
        $('#shopMsg').textContent = '만드는 중…';
        S.createShop().catch(function (err) {
          $('#shopMsg').textContent = '만들지 못했습니다. (' + ((err && err.code) || '알 수 없는 오류') + ')';
        });
      });
    });
  });
  /* ===== 휴대폰 앱으로 설치 (홈 화면 아이콘) ===== */
  var installEvt = null;
  var isStandalone = function () { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; };
  var isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent || '');
  var canPwa = /^https:$/.test(location.protocol) && !S.isOnlineHost();
  if (canPwa && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; showInstallBar(); });
  window.addEventListener('appinstalled', function () { installEvt = null; var b = $('#installBar'); if (b) b.remove(); toast('앱으로 설치했습니다. 홈 화면의 아이콘을 누르세요.'); });
  function installApp() {
    if (installEvt) {
      installEvt.prompt();
      installEvt.userChoice.then(function () { installEvt = null; var b = $('#installBar'); if (b) b.remove(); });
    } else if (isIOS) {
      uiAlert('아이폰은 이렇게 설치합니다.\n\n1. 사파리 아래쪽 [공유] 버튼(네모에 화살표)을 누르세요.\n2. [홈 화면에 추가]를 누르세요.\n3. 홈 화면의 "근우드 견적" 아이콘으로 여세요.\n\n※ 아이폰은 앱을 처음 열 때 한 번 더 연결이 필요합니다. 그때 가게 연결 링크를 붙여넣으세요.');
    } else {
      uiAlert(/SamsungBrowser/.test(navigator.userAgent) ? '삼성 인터넷 아래쪽 [≡] 메뉴 → [현재 페이지 추가] → [홈 화면]을 누르세요.\n홈 화면에 "근우드 견적" 아이콘이 생깁니다.' : '크롬 오른쪽 위 [⋮] 메뉴 → [홈 화면에 추가] 또는 [앱 설치]를 누르세요.');
    }
  }
  function showInstallBar() {
    if (!canPwa || isStandalone() || $('#installBar') || localStorage.getItem('wq.installHide') === '1') return;
    if (!installEvt && !isIOS) return;
    if (!window.matchMedia || !matchMedia('(max-width: 900px)').matches) return;
    var bar = document.createElement('div');
    bar.id = 'installBar'; bar.className = 'install-bar no-print';
    bar.innerHTML = '<img src="icons/icon-192.png" alt=""><span><b>앱으로 설치</b><br>홈 화면 아이콘으로 바로 열 수 있어요</span>' +
      '<button class="btn primary" type="button" id="installGo">설치</button><button class="btn link" type="button" id="installX" aria-label="닫기">✕</button>';
    document.body.appendChild(bar);
    $('#installGo').addEventListener('click', installApp);
    $('#installX').addEventListener('click', function () { try { localStorage.setItem('wq.installHide', '1'); } catch (e) {} bar.remove(); });
  }
  if (isIOS) setTimeout(showInstallBar, 1500);

  view.innerHTML = '<div class="card muted">데이터를 불러오는 중…</div>';
  S.init().then(function (data) {
    D = data;
    applyMode();
    route();
    if (S.onlineProblem === 'badlink') uiAlert('가게 연결 링크가 맞지 않거나 만료되었습니다. 사장님께 최신 링크를 다시 받아 열어 주세요. 지금은 이 기기에만 저장됩니다.');
    if (S.onlineProblem === 'error') uiAlert('온라인 저장소에 연결하지 못했습니다. 인터넷 연결을 확인하고 새로고침하세요. 지금은 이 기기에만 저장됩니다.');
    if (S.onlineProblem === 'signin') uiAlert('온라인 저장소에 연결하지 못했습니다. claude.ai에 로그인한 상태로 열어야 견적이 온라인에 저장됩니다. 지금은 이 기기에만 저장됩니다.');
    askPasswordIfNone();
  });

  /* 연결된 기기인데 접속 비밀번호가 아직 없으면, 열 때 바로 정하는 창을 띄움
     (다른 기기는 이 비밀번호로 처음 한 번 들어옴) */
  function askPasswordIfNone() {
    if (!(S.canShare && S.canShare())) return;
    S.passwordInfo().then(function (at) {
      if (at || document.querySelector('dialog[open]')) return;
      dialog(
        '<h2 style="margin-top:0">접속 비밀번호 정하기</h2>' +
        '<p class="small">다른 컴퓨터·휴대폰에서 처음 열 때 넣을 비밀번호입니다. 한 번 정해 두면, 새 기기에서 이 비밀번호만 넣으면 바로 같은 자료가 열립니다.</p>' +
        '<label class="f">비밀번호 (6자 이상)<input name="p1" type="password" autocomplete="new-password" required></label>' +
        '<label class="f" style="margin-top:10px">한 번 더<input name="p2" type="password" autocomplete="new-password" required></label>' +
        '<p class="small" style="color:#b3412e">⚠ 이 비밀번호를 아는 사람은 모든 견적·단가를 볼 수 있습니다.</p>' +
        '<div class="actions"><button class="btn" value="cancel" formnovalidate>나중에</button><button class="btn primary" value="ok">저장</button></div>',
        function (f) {
          var a = f.p1.value, b = f.p2.value;
          if (a.length < 6) { uiAlert('비밀번호는 6자 이상으로 정해 주세요.'); return false; }
          if (a !== b) { uiAlert('두 칸의 비밀번호가 다릅니다.'); return false; }
          S.setPassword(a).then(function () { toast('접속 비밀번호를 저장했습니다'); if (location.hash === '#config') route(true); })
            .catch(function () { uiAlert('저장하지 못했습니다. 인터넷 연결을 확인하고 설정 → 접속 비밀번호에서 다시 정해 주세요.'); });
        },
        function (f) { setTimeout(function () { f.p1.focus(); }, 50); }
      );
    }).catch(function () { /* 확인 못 하면 조용히 넘어감 */ });
  }
})();
