/* 데이터 저장소 — 브라우저 localStorage에 저장 */
(function (g) {
  'use strict';
  var KEY = 'woodquote.v1';
  var S = {};

  S.uid = function () {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  };

  S.today = function () {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };

  S.addDays = function (ymd, days) {
    var p = ymd.split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2] + days);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };

  S.defaultSettings = function () {
    return {
      companyName: '근우드',
      ceo: '홍길동',
      bizNo: '000-00-00000',
      address: '주소를 입력하세요',
      phone: '000-0000-0000',
      fax: '',
      bizType: '도소매',
      bizItem: '목재',
      bank: '○○은행 000-000-000000 (예금주: 근우드)',
      logo: '',
      stamp: '',
      stampMm: 18,           /* 직인 실제 크기(지름, mm) */
      jaeMode: 'multiply',   /* multiply: 길이(m)×너비(m)×두께(m)×곱하는 값 / divide: 두께(mm)×폭(mm)×길이(m)÷나누는 값 */
      jaeFactor: 300,
      jaePrice: 0,           /* 재당 기본 단가(원) — 관리자가 설정 */
      divisor: 3240,
      roundUnit: 10,
      roundMode: 'floor',
      vatMode: 'separate',
      validDays: 7,
      grades: { '도매': 10, '소매': 0, '특가': 15 },
      adminPin: '',
      notes: '· 본 견적은 유효기간 내 주문 기준이며, 시세 변동 시 단가가 달라질 수 있습니다.\n· 운반·하차 조건은 별도 협의합니다.'
    };
  };

  function p(code, species, type, name, t, w, l, unit, cost, price) {
    return { id: S.uid(), code: code, species: species, type: type, name: name, t: t, w: w, l: l, unit: unit, cost: cost, price: price, active: true, updatedAt: S.today() };
  }

  /* 예시 데이터 — 실제 단가표로 교체해서 사용하세요 */
  S.sampleData = function () {
    var products = [
      p('P001', 'SPF', '구조목', '구조목 2×4', 38, 89, 3.6, '개', 6200, 7900),
      p('P002', 'SPF', '구조목', '구조목 2×6', 38, 140, 3.6, '개', 9800, 12500),
      p('P003', '소나무', '각재', '다루끼', 30, 30, 3.6, '개', 1300, 1800),
      p('P004', '소나무', '각재', '한치각', 30, 30, 3.6, '재', 2300, 3000),
      p('P005', '낙엽송', '각재', '낙엽송 각재', 90, 90, 3.6, '재', 2800, 3600),
      p('P006', '레드파인', '판재', '레드파인 판재', 18, 140, 3.6, '재', 3800, 4900),
      p('P007', '삼나무', '판재', '삼나무 루바', 12, 90, 2.4, '단', 23000, 30000),
      p('P008', '방부목', '데크재', '방부목 데크', 21, 95, 3.6, 'm³', 780000, 980000),
      p('P009', '합판', '합판', '일반합판 18T', 18, 1220, 2.44, '장', 31000, 38000),
      p('P010', '합판', '합판', '일반합판 12T', 12, 1220, 2.44, '장', 23000, 28500),
      p('P011', 'MDF', 'MDF', 'MDF 18T', 18, 1220, 2.44, '장', 17000, 21500),
      p('P012', '스프러스', '판재', '스프러스 집성판', 18, 600, 2.4, '장', 52000, 65000)
    ];
    var customers = [
      { id: S.uid(), code: 'C001', name: '한빛인테리어', person: '김대리', phone: '010-0000-0001', bizNo: '', grade: '도매', discount: '', memo: '' },
      { id: S.uid(), code: 'C002', name: '대성목공소', person: '박사장', phone: '010-0000-0002', bizNo: '', grade: '특가', discount: '', memo: '현금 결제' },
      { id: S.uid(), code: 'C003', name: '새봄건설', person: '이과장', phone: '010-0000-0003', bizNo: '', grade: '도매', discount: 12, memo: '' }
    ];
    return { settings: S.defaultSettings(), products: products, customers: customers, quotes: [], priceHistory: [] };
  };

  var data = null;
  var COLS = ['products', 'customers', 'quotes', 'priceHistory'];
  var SETTINGS_PATH = 'config/settings';

  /* 저장 방식: 'local' = 이 PC 브라우저(localStorage), 'db' = 온라인(Claude 링크) */
  S.mode = 'local';
  var db = null;
  var synced = {};          /* 온라인에 마지막으로 저장된 문서들: 경로 → JSON */
  var queue = Promise.resolve();
  var pending = 0;
  var listeners = { change: [], status: [], error: [], login: [], needShop: [] };
  S.on = function (ev, fn) { listeners[ev].push(fn); };
  function emit(ev, arg) { listeners[ev].forEach(function (fn) { try { fn(arg); } catch (e) { /* 무시 */ } }); }

  function normalize(d) {
    d = d || {};
    var def = S.defaultSettings();
    d.settings = Object.assign({}, def, d.settings || {});
    d.settings.grades = Object.assign({}, def.grades, d.settings.grades || {});
    COLS.forEach(function (k) { if (!Array.isArray(d[k])) d[k] = []; });
    return d;
  }

  S.load = function () {
    if (data) return data;
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) data = JSON.parse(raw);
    } catch (e) { data = null; }
    var fresh = !data;
    data = normalize(fresh ? S.sampleData() : data);
    var migrated = false;
    /* 예전 기본 상호(○○목재)로 저장된 경우 근우드로 바꿈 */
    if (data.settings.companyName === '○○목재') {
      data.settings.companyName = '근우드';
      data.settings.bank = String(data.settings.bank || '').replace('○○목재', '근우드');
      migrated = true;
    }
    if (fresh || migrated) S.save();
    return data;
  };

  function docsOf(d) {
    var m = {};
    COLS.forEach(function (c) {
      d[c].forEach(function (o) {
        if (!o.id) o.id = S.uid();
        m[c + '/' + o.id] = JSON.stringify(o);
      });
    });
    m[SETTINGS_PATH] = JSON.stringify(d.settings);
    return m;
  }

  function enqueue(fn) {
    pending++; emit('status', 'saving');
    queue = queue.then(function () {
      return fn().catch(function (err) {
        if (err && err.code === 'unavailable') {
          return new Promise(function (r) { setTimeout(r, 800 + Math.random() * 800); }).then(fn);
        }
        throw err;
      });
    }).then(function () {
      pending--; if (!pending) emit('status', 'saved');
    }, function (err) {
      pending--; emit('status', 'failed');
      var code = err && err.code;
      var msg = code === 'quota_exceeded' ? '온라인 저장 공간이 가득 찼습니다. 백업 후 오래된 견적을 정리하세요.'
        : code === 'permission-denied' ? '저장 권한이 없습니다. 로그인 상태와 Firebase 보안 규칙을 확인하세요.'
        : code === 'resource-exhausted' ? '오늘 쓸 수 있는 무료 저장 횟수를 다 썼습니다. 내일 다시 저장됩니다.'
        : code === 'invalid_argument' ? '저장 권한이 없거나 저장할 수 없는 내용입니다. (보기 전용으로 공유받은 경우 저장되지 않습니다)'
        : '온라인 저장에 실패했습니다. 인터넷 연결을 확인하고 다시 저장하세요.';
      emit('error', msg);
    });
  }

  S.save = function () {
    if (S.mode !== 'db') {
      try {
        localStorage.setItem(KEY, JSON.stringify(data));
        return true;
      } catch (e) {
        emit('error', '저장 공간이 부족해 저장하지 못했습니다. 로고·직인 이미지를 작게 하거나 백업 후 오래된 견적을 정리하세요.');
        return false;
      }
    }
    var cur = docsOf(data);
    if (cur[SETTINGS_PATH].length > 240000) {
      emit('error', '로고·직인 이미지가 너무 커서 설정을 저장할 수 없습니다. 더 작은 이미지를 쓰세요.');
      return false;
    }
    Object.keys(cur).forEach(function (p) {
      if (synced[p] !== cur[p]) {
        var body = JSON.parse(cur[p]);
        synced[p] = cur[p];
        enqueue(function () { return db.doc(p).set(body); });
      }
    });
    Object.keys(synced).forEach(function (p) {
      if (!(p in cur)) {
        delete synced[p];
        enqueue(function () { return db.doc(p).delete(); });
      }
    });
    return true;
  };

  S.replaceAll = function (obj) {
    data = normalize(JSON.parse(JSON.stringify(obj)));
    S.save();
    return data;
  };

  S.reset = function () {
    data = normalize(S.sampleData());
    S.save();
    return data;
  };

  /* ---------- 온라인 저장소 연결 ---------- */
  function withTimeout(p, ms) {
    return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej({ code: 'timeout' }); }, ms); })]);
  }

  function upsert(arr, obj) {
    for (var i = 0; i < arr.length; i++) { if (arr[i].id === obj.id) { arr[i] = obj; return; } }
    arr.push(obj);
  }

  function applyCollection(c, snap) {
    var changed = false, seen = {};
    snap.docs.forEach(function (d) {
      var p = c + '/' + d.id;
      var j = JSON.stringify(d.data());
      seen[p] = 1;
      if (synced[p] !== j) {
        synced[p] = j;
        var obj = JSON.parse(j); obj.id = d.id;
        upsert(data[c], obj);
        changed = true;
      }
    });
    if (!snap.metadata || !snap.metadata.fromCache) {
      Object.keys(synced).forEach(function (p) {
        if (p.indexOf(c + '/') === 0 && !seen[p]) {
          delete synced[p];
          var id = p.slice(c.length + 1);
          data[c] = data[c].filter(function (o) { return o.id !== id; });
          changed = true;
        }
      });
    }
    return changed;
  }

  S.isOnlineHost = function () {
    return typeof window.claude === 'object' && window.claude !== null && typeof window.claude.use === 'function';
  };

  /* 시작: Claude 링크로 열렸으면 온라인 저장소, 아니면 이 PC 저장소 */
  /* ---------- Firebase (GitHub 주소에서 쓸 때) ---------- */
  var FB_VER = '10.14.1';
  var fbUser = null;
  S.backend = 'local';
  S.useFirebase = function () {
    return !!(g.FIREBASE_CONFIG && g.FIREBASE_CONFIG.apiKey) && /^https?:$/.test(location.protocol) && !S.isOnlineHost() && !/[?&]local=1/.test(location.search);
  };
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var el = document.createElement('script');
      el.src = src; el.onload = res; el.onerror = function () { rej({ code: 'sdk' }); };
      document.head.appendChild(el);
    });
  }
  /* 가게 연결: 가게 번호(s)와 비밀 열쇠(k). 연결 링크(#join=s.k)를 한 번 열면 이 기기에 기억됨 */
  var SHOP_KEY = 'wq.shop';
  var shop = null, fs = null, shopResolve = null;
  function randStr(n) {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', out = '';
    var a = new Uint32Array(n); crypto.getRandomValues(a);
    for (var i = 0; i < n; i++) out += chars[a[i] % chars.length];
    return out;
  }
  function readShop() {
    try { var v = JSON.parse(localStorage.getItem(SHOP_KEY) || 'null'); return v && v.s && v.k ? v : null; } catch (e) { return null; }
  }
  function writeShop(v) { try { localStorage.setItem(SHOP_KEY, JSON.stringify(v)); } catch (e) { /* 무시 */ } }
  function takeJoinLink() {
    var m = (location.hash || '').match(/^#join=([A-Za-z0-9]{8,})\.([A-Za-z0-9]{24,})$/);
    if (!m) return;
    /* 카카오톡 안의 브라우저에서 열리면 저장 공간이 따로라서, 휴대폰 기본 브라우저로 다시 열기 */
    if (/KAKAOTALK/i.test(navigator.userAgent || '') && !/[?&]kx=1/.test(location.search)) {
      location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.origin + location.pathname + '?kx=1' + location.hash);
    }
    writeShop({ s: m[1], k: m[2] });
    history.replaceState(null, '', location.pathname + location.search + '#home');
  }
  function ensureMember(v) {
    var ref = fs.doc('shops/' + v.s + '/members/' + fbUser.uid);
    function join() { return ref.set({ key: v.k, joinedAt: new Date().toISOString(), device: (navigator.userAgent || '').slice(0, 120) }); }
    /* 이미 연결된 기기면 읽기가 되고, 아직이면 읽기가 막힘(권한 없음) → 그때 연결 */
    return ref.get().then(function (snap) {
      if (!snap.exists) return join();
    }, function (err) {
      if (err && err.code === 'permission-denied') return join();
      throw err;
    });
  }
  function firebaseDb() {
    var base = 'https://www.gstatic.com/firebasejs/' + FB_VER + '/';
    takeJoinLink();
    return loadScript(base + 'firebase-app-compat.js').then(function () {
      return Promise.all([loadScript(base + 'firebase-auth-compat.js'), loadScript(base + 'firebase-firestore-compat.js')]);
    }).then(function () {
      if (!firebase.apps.length) firebase.initializeApp(g.FIREBASE_CONFIG);
      fs = firebase.firestore();
      try { fs.enablePersistence({ synchronizeTabs: true }).catch(function () {}); } catch (e) {}
      /* 로그인 화면 없이 자동으로 이 기기를 구분 (익명) */
      return new Promise(function (res, rej) {
        var off = firebase.auth().onAuthStateChanged(function (u) {
          off();
          if (u) return res(u);
          firebase.auth().signInAnonymously().then(function (c) { res(c.user); }, rej);
        });
      });
    }).then(function (u) {
      fbUser = u;
      return new Promise(function (res) {
        shopResolve = res;
        var v = readShop();
        if (v) res(v); else emit('needShop');
      });
    }).then(function (v) {
      return ensureMember(v).then(function () {
        shop = v;
        var root = 'shops/' + v.s + '/';
        return {
          doc: function (path) { return fs.doc(root + path); },
          collection: function (c) { return fs.collection(root + c); }
        };
      }, function (err) {
        /* 열쇠가 틀린 링크일 때만 기억을 지움 (인터넷 끊김 등은 그대로 둠) */
        if (err && err.code === 'permission-denied') {
          try { localStorage.removeItem(SHOP_KEY); } catch (e) { /* 무시 */ }
          throw { code: 'badlink', cause: err };
        }
        throw err;
      });
    });
  }
  /* 처음 한 번: 새 가게 만들기 (구글로 쓰던 데이터가 있으면 옮겨 옴) */
  S.createShop = function () {
    var v = { s: randStr(16), k: randStr(32) };
    return fs.doc('shopsecrets/' + v.s).set({ key: v.k, createdAt: new Date().toISOString() }).then(function () {
      return ensureMember(v);
    }).then(function () {
      if (fbUser.isAnonymous) return;
      var from = 'users/' + fbUser.uid + '/', to = 'shops/' + v.s + '/';
      var jobs = COLS.map(function (c) {
        return fs.collection(from + c).get().then(function (snap) {
          return Promise.all(snap.docs.map(function (d) { return fs.doc(to + c + '/' + d.id).set(d.data()); }));
        });
      });
      jobs.push(fs.doc(from + SETTINGS_PATH).get().then(function (d) { if (d.exists) return fs.doc(to + SETTINGS_PATH).set(d.data()); }));
      return Promise.all(jobs);
    }).then(function () {
      writeShop(v);
      if (shopResolve) shopResolve(v);
      return v;
    });
  };
  S.shopLink = function () {
    return shop ? location.origin + location.pathname + '#join=' + shop.s + '.' + shop.k : '';
  };
  /* 붙여넣은 연결 링크로 이 기기 연결 */
  S.joinWithText = function (text) {
    var m = String(text || '').match(/#join=([A-Za-z0-9]{8,})\.([A-Za-z0-9]{24,})/);
    if (!m) return false;
    writeShop({ s: m[1], k: m[2] });
    location.hash = '#home';
    location.reload();
    return true;
  };
  /* ===== 접속 비밀번호 =====
     비밀번호를 알아볼 수 없는 긴 글자(64자)로 바꿔서, 그 글자를 문서 이름으로 씀.
     logins/<바꾼 글자> 안에 가게 번호·열쇠가 들어 있어, 비밀번호를 아는 기기만 찾아 들어갈 수 있음.
     (비밀번호 자체는 어디에도 저장하지 않음. 일부러 느리게 계산해 남이 마구 맞혀 보기 어렵게 함) */
  function passwordId(pw) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(String(pw)), 'PBKDF2', false, ['deriveBits']).then(function (key) {
      return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode('geunwood-login-v1'), iterations: 200000, hash: 'SHA-256' }, key, 256);
    }).then(function (bits) {
      return Array.prototype.map.call(new Uint8Array(bits), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    });
  }
  /* 처음 여는 기기: 비밀번호로 가게 찾기 → 맞으면 이 기기 연결 */
  S.loginWithPassword = function (pw) {
    return passwordId(pw).then(function (id) {
      return fs.doc('logins/' + id).get();
    }).then(function (snap) {
      var x = snap.exists ? snap.data() : null;
      if (!x || !x.s || !x.k) return false;
      var v = { s: x.s, k: x.k };
      writeShop(v);
      if (shopResolve) shopResolve(v);
      return true;
    });
  };
  /* 관리자: 접속 비밀번호 정하기·바꾸기 (예전 비밀번호는 지움) */
  S.setPassword = function (pw) {
    if (!shop) return Promise.reject({ code: 'noshop' });
    var infoRef = fs.doc('shops/' + shop.s + '/config/login');
    return Promise.all([passwordId(pw), infoRef.get()]).then(function (r) {
      var id = r[0], old = r[1].exists ? r[1].data().id : '';
      return fs.doc('logins/' + id).set({ s: shop.s, k: shop.k, updatedAt: new Date().toISOString() }).then(function () {
        if (old && old !== id) return fs.doc('logins/' + old).delete().catch(function () {});
      }).then(function () {
        return infoRef.set({ id: id, updatedAt: new Date().toISOString() });
      });
    });
  };
  /* 비밀번호가 정해져 있는지 (정한 날짜) */
  S.passwordInfo = function () {
    if (!shop) return Promise.resolve(null);
    return fs.doc('shops/' + shop.s + '/config/login').get().then(function (d) { return d.exists ? d.data().updatedAt || '설정됨' : null; });
  };
  /* 이 가게에 연결된 기기 목록 */
  S.listDevices = function () {
    if (!shop) return Promise.resolve([]);
    return fs.collection('shops/' + shop.s + '/members').get().then(function (snap) {
      return snap.docs.map(function (d) { var x = d.data(); return { me: d.id === fbUser.uid, device: x.device || '', joinedAt: x.joinedAt || '' }; });
    });
  };
  S.leaveShop = function () {
    try { localStorage.removeItem(SHOP_KEY); } catch (e) { /* 무시 */ }
    location.hash = '#home';
    location.reload();
  };
  /* 손님용 견적 링크: shared/<토큰> 에 보기 전용 사본 저장 */
  S.canShare = function () { return S.backend === 'firebase' && !!shop; };
  S.newShareToken = function () { return randStr(24); };
  S.shareQuote = function (token, snapshot) {
    snapshot.shop = shop.s;
    snapshot.updatedAt = new Date().toISOString();
    return fs.doc('shared/' + token).set(snapshot);
  };
  S.unshareQuote = function (token) { return fs.doc('shared/' + token).delete(); };
  S.viewLink = function (token) { return location.origin + location.pathname.replace(/[^/]*$/, '') + 'view.html?k=' + token; };
  S.userEmail = function () { return fbUser && !fbUser.isAnonymous ? (fbUser.email || '') : ''; };

  S.init = function () {
    var handleP;
    if (S.isOnlineHost()) { S.backend = 'claude'; handleP = withTimeout(window.claude.use('db'), 12000); }
    else if (S.useFirebase()) { S.backend = 'firebase'; handleP = firebaseDb(); }
    else { emit('status', 'local'); return Promise.resolve(S.load()); }
    return handleP.then(function (handle) {
      if (!handle) throw { code: 'no_db' };
      db = handle;
      var reads = COLS.map(function (c) { return db.collection(c).get(); });
      reads.push(db.doc(SETTINGS_PATH).get());
      return withTimeout(Promise.all(reads), 15000);
    }).then(function (snaps) {
      S.mode = 'db';
      var d = { products: [], customers: [], quotes: [], priceHistory: [] };
      data = normalize(d);
      COLS.forEach(function (c, i) { applyCollection(c, snaps[i]); });
      var st = snaps[COLS.length];
      if (st.exists) {
        synced[SETTINGS_PATH] = JSON.stringify(st.data());
        data.settings = normalize({ settings: JSON.parse(synced[SETTINGS_PATH]) }).settings;
      }
      /* 다른 기기에서 바뀐 내용 실시간 반영 */
      COLS.forEach(function (c) {
        db.collection(c).onSnapshot(function (snap) {
          if (applyCollection(c, snap)) emit('change');
        }, function () { emit('status', 'failed'); });
      });
      db.doc(SETTINGS_PATH).onSnapshot(function (snap) {
        if (!snap.exists) return;
        var j = JSON.stringify(snap.data());
        if (synced[SETTINGS_PATH] !== j) {
          synced[SETTINGS_PATH] = j;
          data.settings = normalize({ settings: JSON.parse(j) }).settings;
          emit('change');
        }
      }, function () { emit('status', 'failed'); });
      emit('status', 'saved');
      /* Firebase를 처음 쓰는 경우: 예시 데이터로 시작 */
      if (S.backend === 'firebase' && !st.exists && !data.products.length && !data.customers.length && !data.quotes.length) {
        var sample = normalize(S.sampleData());
        COLS.forEach(function (c) { data[c] = sample[c]; });
        data.settings = sample.settings;
        S.save();
      }
      return data;
    }).catch(function (err) {
      S.backend = 'local';
      S.mode = 'local';
      S.onlineProblem = err && err.code === 'no_db' ? 'signin' : err && err.code === 'badlink' ? 'badlink' : 'error';
      emit('status', 'offline');
      data = null;
      return S.load();
    });
  };

  S.calcOpt = function () {
    var s = S.load().settings;
    /* 곱하기 방식은 mm 단위 계산에 맞춰 나누는 값으로 바꿔 씀: m×m×m×F = mm×mm×m ÷ (1,000,000 ÷ F) */
    var div = 1000000 / 300;   /* 재적 = 길이(m)×폭(m)×두께(m)×300 */
    return { divisor: div, roundUnit: s.roundUnit, roundMode: s.roundMode };
  };

  S.customerDiscount = function (c) {
    if (!c) return S.load().settings.grades['소매'] || 0;
    if (c.discount !== '' && c.discount != null) return Number(c.discount) || 0;
    return S.load().settings.grades[c.grade] || 0;
  };

  /* 견적번호: Q-YYYYMMDD-001 */
  S.nextQuoteNo = function (ymd) {
    var prefix = 'Q-' + ymd.replace(/-/g, '') + '-';
    var max = 0;
    S.load().quotes.forEach(function (q) {
      if (q.no && q.no.indexOf(prefix) === 0) {
        var n = parseInt(q.no.slice(prefix.length), 10);
        if (n > max) max = n;
      }
    });
    return prefix + String(max + 1).padStart(3, '0');
  };

  g.WoodStore = S;
})(window);
