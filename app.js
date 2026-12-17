/* 공무원 물리 기출 학습 앱 */
(function () {
  'use strict';
  var S = window.SESSIONS || [], Q = S.flatMap(function (s) { return s.questions; });
  var BYID = Object.fromEntries(Q.map(function (q) { return [q.id, q]; }));
  var UNITS = ['역학', '열역학', '파동·광학', '전자기학', '현대물리'];
  var THEORY = window.PHYSICS_THEORY || { topics: [], sources: {} }, THEORY_LINKS = window.PHYSICS_THEORY_LINKS || {};
  var THEORY_BYID = Object.fromEntries(THEORY.topics.map(function (t) { return [t.id, t]; }));
  var $ = function (id) { return document.getElementById(id); };
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem('phys_' + k); return v ? JSON.parse(v) : d; } catch (_) { return d; } },
    set: function (k, v) { try { localStorage.setItem('phys_' + k, JSON.stringify(v)); } catch (_) { $('storageNotice').classList.remove('hidden'); } }
  };
  function object(v) { return v && typeof v === 'object' && !Array.isArray(v); }
  function validDate(d) { return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d)); }
  function cleanSolved(v) { var out = {}; if (object(v)) Object.keys(v).forEach(function (id) { var r = v[id]; if (BYID[id] && object(r) && [1, 2, 3, 4].includes(r.a) && validDate(r.d)) out[id] = { a: r.a, ok: r.a === BYID[id].answer, d: r.d }; }); return out; }
  function cleanBook(v) { return Object.fromEntries(object(v) ? Object.keys(v).filter(function (id) { return BYID[id] && v[id] === true; }).map(function (id) { return [id, true]; }) : []); }
  var solved = cleanSolved(LS.get('solved', {})), book = cleanBook(LS.get('book', {})), history = LS.get('history', null);
  if (!Array.isArray(history)) history = Object.keys(solved).map(function (id) { return { id: id, a: solved[id].a, d: solved[id].d, source: 'legacy' }; });
  history = history.filter(function (r) { return object(r) && BYID[r.id] && [1, 2, 3, 4].includes(r.a) && validDate(r.d); });
  var today = LS.get('today_v2', {}); if (!object(today)) today = {};
  var exams = LS.get('exams', {}); if (!object(exams)) exams = {};
  Object.keys(exams).forEach(function (sid) {
    var a = exams[sid], s = S.find(function (x) { return x.id === sid; });
    if (!s || !object(a) || !object(a.answers) || !Number.isFinite(a.left) || a.left < 0) { delete exams[sid]; return; }
    a.answers = Object.fromEntries(s.questions.filter(function (q) { return [1, 2, 3, 4].includes(a.answers[q.id]); }).map(function (q) { return [q.id, a.answers[q.id]]; }));
    if (a.deadline) a.left = Math.max(0, Math.ceil((a.deadline - Date.now()) / 1000));
    a.left = Math.min(a.left, s.count * 60); a.deadline = null;
  });
  var state = { grade: 'all', tab: 'home', track: 'all', unit: null, unitFilter: 'all', exam: null, exclude: false, theoryBack: false };
  state.theoryUnit = '역학'; state.theoryQuery = ''; state.theoryTopic = null; state.theoryLimit = 20;
  var navigationKey = 'physicsStudy';
  var retry = {}, todayClock = { left: 600, deadline: null, key: '' };
  function todayKey() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function save() { LS.set('solved', solved); LS.set('book', book); LS.set('history', history); LS.set('today_v2', today); LS.set('exams', exams); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function gradeMatch(q) { return state.grade === 'all' || String(q.grade) === state.grade; }
  function pool() { return Q.filter(gradeMatch); }
  function wrongList() { return pool().filter(function (q) { return solved[q.id] && !solved[q.id].ok; }); }
  function short(t) { return t.replace('지방직 9급(고졸경채)', '지방직 9급'); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var v = a[i]; a[i] = a[j]; a[j] = v; } return a; }
  function explHTML(q) {
    var e = q.expl; if (!e) return '<div class="tip">해설 준비 중입니다.</div>';
    var h = '<span class="lbl">해설</span>';
    if (e.key) h += '<div class="key"><b>핵심</b> · ' + esc(e.key) + '</div>';
    if (e.formula) h += '<div class="fml"><b>적용 공식</b> · ' + esc(e.formula) + '</div>';
    (e.steps || []).forEach(function (t) { h += '<div class="stp">' + esc(t) + '</div>'; });
    if (e.result) h += '<div class="res">도출 결과 · ' + esc(e.result) + '</div>';
    if (e.choices && e.choices.length) {
      h += '<div class="choice-heading">' + (e.choiceType === 'statements' ? '보기별 판단' : '선지별 해설') + '</div>';
      e.choices.forEach(function (t, i) { var mark = t[0] === 'O' ? 'O' : 'X'; h += '<div class="cn"><span class="m ' + (mark === 'O' ? 'o' : 'x') + '">' + mark + '</span><span><b>' + (e.choiceType === 'statements' ? 'ㄱㄴㄷㄹ'[i] : '①②③④'[i]) + '</b> ' + esc(t.slice(1).trim()) + '</span></div>'; });
    }
    if (e.extra) h += '<div class="tip">' + esc(e.extra) + '</div>';
    return h;
  }
  function card(q, scope) {
    var exam = scope === 'exam' ? exams[state.exam] : null, locked = exam && !exam.submitted;
    var rec = exam ? (exam.answers[q.id] ? { a: exam.answers[q.id], ok: exam.answers[q.id] === q.answer } : null) : (retry[q.id] ? null : solved[q.id]);
    var h = '<div class="qcard" id="qc_' + scope + '_' + q.id + '" data-card="' + q.id + '" data-scope="' + scope + '">';
    h += '<div class="qhead"><span class="no">' + q.num + '번</span><span class="tag">' + esc(q.unit) + '</span><span>' + q.year + ' ' + esc(short(q.track)) + '</span><span class="grow"></span>';
    h += '<button class="pill" data-book="' + q.id + '" aria-label="북마크 ' + (book[q.id] ? '해제' : '추가') + '">' + (book[q.id] ? '★' : '☆') + '</button></div>';
    if (q.img) h += '<button class="image-button" data-zoom="' + esc(q.img) + '" aria-label="' + q.num + '번 문제 확대"><img class="qimg" loading="lazy" src="' + esc(q.img) + '" alt="' + q.num + '번 문제"></button>';
    if (q.supplement) h += '<div class="tip">이미지 아래 선지 보완: ' + esc(q.supplement) + '</div>';
    h += '<div class="omr" data-q="' + q.id + '">';
    for (var i = 1; i <= 4; i++) { var cls = rec ? (locked ? (rec.a === i ? 'sel' : '') : (i === q.answer ? 'ok' : (i === rec.a ? 'no' : ''))) : ''; h += '<button data-pick="' + i + '" class="' + cls + '" aria-label="' + i + '번 선택" aria-pressed="' + !!(rec && rec.a === i) + '"' + ((exam && exam.submitted) || (!exam && rec) ? ' disabled' : '') + '>' + '①②③④'[i - 1] + '</button>'; }
    h += '</div>';
    if (!locked) {
      if (exam && exam.submitted && !rec) h += '<div class="tip">미응답 · 정답 ' + '①②③④'[q.answer - 1] + '</div>';
      h += '<div class="qa"><button data-expl="' + q.id + '">💡 해설 보기</button><button data-theory="' + q.id + '" aria-expanded="false">📖 관련 이론</button>';
      if (rec && !exam) h += '<button data-retry="' + q.id + '">다시 풀기</button><button data-clear="' + q.id + '">기록 지우기</button>';
      h += '</div><div class="ex ' + (exam && exam.submitted ? '' : 'hidden') + '">' + explHTML(q) + '</div><div class="theory-panel hidden"></div>';
    }
    return h + '</div>';
  }
  function renderHome() {
    var p = pool(), done = p.filter(function (q) { return solved[q.id]; }), ok = done.filter(function (q) { return solved[q.id].ok; });
    $('hSolved').textContent = done.length; $('hTotal').textContent = p.length; $('hBar').style.width = (p.length ? done.length / p.length * 100 : 0) + '%'; $('hRate').textContent = done.length ? Math.round(ok.length / done.length * 100) + '%' : '-';
    $('hWrong').textContent = $('tWrong').textContent = wrongList().length; $('hBook').textContent = p.filter(function (q) { return book[q.id]; }).length; $('heroGrade').textContent = state.grade === 'all' ? '전체' : state.grade + '급';
    $('tbSub').textContent = Math.min.apply(null, S.map(function (s) { return s.year; })) + '~' + Math.max.apply(null, S.map(function (s) { return s.year; })) + ' · ' + S.length + '회차 ' + Q.length + '문항';
  }
  function pauseTimers() {
    if (todayClock.deadline) todayClock.left = Math.max(0, Math.ceil((todayClock.deadline - Date.now()) / 1000)); todayClock.deadline = null;
    if (state.exam && exams[state.exam]) { var a = exams[state.exam]; if (a.deadline) { a.left = Math.max(0, Math.ceil((a.deadline - Date.now()) / 1000)); a.deadline = null; LS.set('exams', exams); } }
  }
  function activeSection() {
    if (state.tab === 'session') return $(state.exam ? 'sessionExam' : 'sessionHome');
    return $('tab-' + state.tab);
  }
  function visibleCardIds(section, selector) {
    return Array.from(section.querySelectorAll(selector), function (el) {
      return el.closest('[data-card]').id;
    });
  }
  // Store the view and scroll position only. Answers, scores and clocks stay in the study records.
  function captureScreen() {
    var section = activeSection();
    return {
      view: { ...state },
      explanations: visibleCardIds(section, '.ex:not(.hidden)'),
      theories: visibleCardIds(section, '.theory-panel:not(.hidden)'),
      openTopics: Array.from(section.querySelectorAll('#summaryList > details[open]'), function (el) { return el.id; }),
      submitted: !!exams[state.exam]?.submitted,
      image: $('zoomImg').getAttribute('src') || null,
      scrollY: window.scrollY
    };
  }
  function writeScreen(method, screen) {
    var browserHistory = window.history;
    browserHistory[method]({ ...browserHistory.state, [navigationKey]: screen }, '');
  }
  function navigate(change) {
    var before = captureScreen();
    writeScreen('replaceState', before);
    change();
    var after = captureScreen();
    if (JSON.stringify(before) !== JSON.stringify(after)) writeScreen('pushState', after);
  }
  function displayScreen() {
    var tab = state.tab;
    ['home', 'today', 'session', 'unit', 'wrong', 'summary', 'record', 'book'].forEach(function (t) { $('tab-' + t).classList.toggle('hidden', t !== tab); });
    document.querySelectorAll('#tabbar [data-tab]').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === tab); });
    document.querySelectorAll('#gradeBtns [data-g]').forEach(function (b) { b.classList.toggle('on', b.dataset.g === state.grade); });
    $('sessionHome').classList.toggle('hidden', !!state.exam);
    $('sessionExam').classList.toggle('hidden', !state.exam);
    renderHome();
    renderActive();
  }
  function show(tab, configure) {
    navigate(function () {
      pauseTimers();
      state.exam = null;
      state.tab = tab;
      state.theoryBack = false;
      if (configure) configure();
      displayScreen();
      window.scrollTo(0, 0);
    });
  }
  function restoreScreen(screen) {
    var view = screen.view;
    if (state.tab !== view.tab || state.exam !== view.exam) pauseTimers();
    Object.assign(state, view);
    if (state.exam && !exams[state.exam]) state.exam = null;
    displayScreen();
    if (!state.exam || screen.submitted) {
      var open = new Set(screen.explanations);
      activeSection().querySelectorAll('.ex').forEach(function (el) {
        el.classList.toggle('hidden', !open.has(el.closest('[data-card]').id));
      });
    }
    screen.theories.forEach(function (id) {
      var el = $(id);
      if (el && activeSection().contains(el)) setRelatedTheory(el, true);
    });
    screen.openTopics.forEach(function (id) {
      var el = $(id);
      if (el) el.open = true;
    });
    setZoom(screen.image);
    window.scrollTo(0, screen.scrollY);
  }
  function renderActive() {
    if (state.tab === 'today') renderToday();
    if (state.tab === 'session') { if (state.exam) renderExam(); else renderSessions(); }
    if (state.tab === 'unit') renderUnits();
    if (state.tab === 'wrong' || state.tab === 'book') renderCollection();
    if (state.tab === 'summary') renderTheory();
    if (state.tab === 'record') renderRecord();
  }
  function dailyCacheKey() { return todayKey() + ':' + state.grade + ':' + Number(state.exclude); }
  function drawToday(force) {
    var k = dailyCacheKey(), cur = today[k]; if (!force && cur && Array.isArray(cur.qids)) return cur.qids.map(function (id) { return BYID[id]; }).filter(function (q) { return q && gradeMatch(q); });
    var list = shuffle(pool().filter(function (q) { return !state.exclude || !solved[q.id]; })).slice(0, 10); today[k] = { qids: list.map(function (q) { return q.id; }) }; save(); return list;
  }
  function updateTodayStat() { var list = drawToday(); $('todayStat').textContent = list.filter(function (q) { return solved[q.id]; }).length + '/' + list.length + ' 완료'; }
  function renderToday(force) {
    var list = drawToday(force), key = dailyCacheKey(); if (todayClock.key !== key || force) todayClock = { key: key, left: 600, deadline: null };
    $('todayList').innerHTML = list.map(function (q) { return card(q, 'today'); }).join('') || '<div class="empty">조건에 맞는 미풀이 문항이 없습니다.</div>'; $('todayExclude').classList.toggle('on', state.exclude); updateTodayStat(); paintTimers();
  }
  function fmt(sec) { return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
  function paintTimers() {
    $('tmNum').textContent = fmt(todayClock.left); $('tmBar').style.width = (todayClock.left / 600 * 100) + '%'; $('tmStart').textContent = todayClock.deadline ? '일시정지' : '시작';
    if (state.exam && $('exTm')) { var a = exams[state.exam], s = S.find(function (s) { return s.id === state.exam; }); $('exTm').textContent = fmt(a.left); $('exBar').style.width = (a.left / (s.count * 60) * 100) + '%'; $('exStart').textContent = a.deadline ? '일시정지' : '시작'; $('exStart').disabled = !!a.submitted; }
  }
  function toggleTimer(exam) { var a = exam ? exams[state.exam] : todayClock; if (!a || a.submitted || a.left <= 0) return; if (a.deadline) { a.left = Math.max(0, Math.ceil((a.deadline - Date.now()) / 1000)); a.deadline = null; } else a.deadline = Date.now() + a.left * 1000; save(); paintTimers(); }
  setInterval(function () { var a = state.tab === 'session' && state.exam ? exams[state.exam] : (state.tab === 'today' ? todayClock : null); if (!a || !a.deadline || a.submitted) return; a.left = Math.max(0, Math.ceil((a.deadline - Date.now()) / 1000)); if (!a.left) { a.deadline = null; if (state.tab === 'session') submitExam(); else { paintTimers(); alert('시간 종료!'); } } else paintTimers(); }, 250);
  function renderSessions() {
    var list = S.filter(gradeMatch), tracks = Array.from(new Set(list.map(function (s) { return s.track; }))); if (state.track !== 'all' && !tracks.includes(state.track)) state.track = 'all';
    $('sessFilter').innerHTML = [['all', '전체']].concat(tracks.map(function (t) { return [t, short(t)]; })).map(function (t) { return '<button class="chip ' + (state.track === t[0] ? 'on' : '') + '" data-flt="' + t[0] + '">' + esc(t[1]) + '</button>'; }).join('');
    var rows = list.filter(function (s) { return state.track === 'all' || s.track === state.track; }).sort(function (a, b) { return b.year - a.year || a.track.localeCompare(b.track); });
    $('sessList').innerHTML = '<div class="card">' + rows.map(function (s) { var done = s.questions.filter(function (q) { return solved[q.id]; }).length, a = exams[s.id]; return '<div class="rowline"><div class="grow"><div class="nm">' + s.year + ' ' + esc(short(s.track)) + '</div><div class="ds">' + esc(s.subject) + ' · ' + s.count + '문항 · 연습 ' + done + '/' + s.count + (a && !a.submitted ? ' · 시험 ' + Object.keys(a.answers).length + '/' + s.count : '') + '</div></div><button class="pill" data-exam="' + s.id + '">' + (a ? (a.submitted ? '결과 보기' : '이어풀기') : '새 시험') + '</button>' + (a ? '<button class="pill" data-new-exam="' + s.id + '">재시험</button>' : '') + '</div>'; }).join('') + '</div>';
  }
  function startExam(sid, reset) {
    var s = S.find(function (s) { return s.id === sid; }); if (!s) return; if (reset && exams[sid] && !exams[sid].submitted && !confirm('진행 중인 시험을 새로 시작할까요?')) return;
    navigate(function () {
      pauseTimers();
      if (!exams[sid] || reset) exams[sid] = { answers: {}, left: s.count * 60, deadline: null, submitted: false };
      state.exam = sid;
      displayScreen();
      save();
      if (!exams[sid].left && !exams[sid].submitted) submitExam();
      window.scrollTo(0, 0);
    });
  }
  function renderExam() {
    var s = S.find(function (s) { return s.id === state.exam; }), a = exams[s.id], ok = s.questions.filter(function (q) { return a.answers[q.id] === q.answer; }).length, un = s.count - Object.keys(a.answers).length;
    $('sessionExam').innerHTML = '<button class="chip" data-exit-exam>회차 목록</button>' + (a.submitted ? '<div class="scorebox"><div>' + s.year + ' ' + esc(short(s.track)) + ' 채점 결과</div><div><b>' + ok + '</b> / ' + s.count + ' 정답 (' + Math.round(ok / s.count * 100) + '점)</div><div>미응답 ' + un + '문항</div><button class="pill" data-new-exam="' + s.id + '">재시험</button></div>' : '') + '<div class="timer"><div class="tm" id="exTm"></div><div class="bar"><i id="exBar"></i></div><button id="exStart">시작</button><button id="exSubmit"' + (a.submitted ? ' disabled' : '') + '>채점</button></div><div class="card"><div class="tip"><b>' + s.year + ' ' + esc(short(s.track)) + ' ' + esc(s.subject) + '</b> · ' + s.count + '문항 / ' + s.count + '분. 채점 전에는 정답과 해설이 공개되지 않습니다.</div><div class="omrgrid" id="exGrid">' + s.questions.map(function (q) { return '<div class="cell"><b>' + q.num + '</b><button data-jump="' + q.id + '" class="' + (a.answers[q.id] ? 'done' : '') + '" aria-label="' + q.num + '번 문제 이동">' + (a.answers[q.id] ? '①②③④'[a.answers[q.id] - 1] : '·') + '</button></div>'; }).join('') + '</div></div><div id="exList">' + s.questions.map(function (q) { return card(q, 'exam'); }).join('') + '</div>'; paintTimers();
  }
  function logAnswer(q, pick, source) { solved[q.id] = { a: pick, ok: pick === q.answer, d: todayKey() }; history.push({ id: q.id, a: pick, d: todayKey(), source: source }); delete retry[q.id]; }
  function submitExam() { var a = exams[state.exam]; if (!a || a.submitted) return; if (a.deadline) a.left = Math.max(0, Math.ceil((a.deadline - Date.now()) / 1000)); a.deadline = null; a.submitted = true; a.finished = new Date().toISOString(); S.find(function (s) { return s.id === state.exam; }).questions.forEach(function (q) { if (a.answers[q.id]) logAnswer(q, a.answers[q.id], 'exam'); }); save(); renderHome(); renderExam(); window.scrollTo(0, 0); }
  function renderUnits() {
    $('unitList').innerHTML = '<div class="card">' + UNITS.map(function (u) { var list = pool().filter(function (q) { return q.unit === u; }); return '<div class="rowline"><div class="grow"><div class="nm">' + u + '</div><div class="ds">' + list.length + '문항 · ' + list.filter(function (q) { return solved[q.id]; }).length + ' 풀이</div></div><button class="pill" data-open-theory-unit="' + u + '">이론</button><button class="pill" data-unit="' + u + '">문제</button></div>'; }).join('') + '</div>';
    if (!state.unit) { $('unitQuestions').innerHTML = ''; return; } var u = state.unit, f = state.unitFilter;
    var list = pool().filter(function (q) { return q.unit === u && (f === 'all' || (f === 'no' && !solved[q.id]) || (f === 'wrong' && solved[q.id] && !solved[q.id].ok) || (f === 'book' && book[q.id])); });
    $('unitQuestions').innerHTML = '<h2 class="sec">' + u + '</h2><div class="chips">' + [['all', '전체'], ['no', '미풀이'], ['wrong', '오답'], ['book', '북마크']].map(function (x) { return '<button class="chip ' + (f === x[0] ? 'on' : '') + '" data-uf="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div><div id="unitCards">' + (list.map(function (q) { return card(q, 'unit'); }).join('') || '<div class="empty">해당 문항이 없습니다.</div>') + '</div>';
  }
  function renderCollection() { var isBook = state.tab === 'book', list = isBook ? pool().filter(function (q) { return book[q.id]; }) : wrongList(); $(isBook ? 'bookList' : 'wrongList').innerHTML = list.map(function (q) { return card(q, isBook ? 'book' : 'wrong'); }).join('') || '<div class="empty">' + (isBook ? '북마크한 문항이 없습니다.' : '오답이 없습니다.') + '</div>'; }
  function renderRecord() { var dates = {}; history.filter(function (r) { return gradeMatch(BYID[r.id]); }).forEach(function (r) { var d = dates[r.d] || (dates[r.d] = { n: 0, ok: 0, ids: new Set() }); d.n++; d.ids.add(r.id); if (r.a === BYID[r.id].answer) d.ok++; }); var keys = Object.keys(dates).sort().reverse(); $('recordList').innerHTML = keys.length ? '<div class="card">' + keys.map(function (d) { var v = dates[d]; return '<div class="rowline"><div class="grow"><div class="nm">' + d + '</div><div class="ds">풀이 ' + v.n + '회 · ' + v.ids.size + '문항 · 정답률 ' + Math.round(v.ok / v.n * 100) + '%</div></div><span class="pill">' + v.ok + '/' + v.n + '</span></div>'; }).join('') + '</div>' : '<div class="empty">아직 기록이 없습니다.</div>'; }
  function theoryListHTML(items, ordered) { return '<' + (ordered ? 'ol' : 'ul') + '>' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</' + (ordered ? 'ol' : 'ul') + '>'; }
  function topicQuestions(id) { return pool().filter(function (q) { return (THEORY_LINKS[q.id] || []).includes(id); }); }
  function theoryTopicHTML(t, open, library) {
    var h = '<details class="theory-topic" data-topic="' + t.id + '"' + (library ? ' id="theory_' + t.id + '"' : '') + (open ? ' open' : '') + '><summary>' + esc(t.title) + '</summary><div class="theory-body">';
    h += '<h4>핵심 개념</h4>' + t.concepts.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('');
    h += '<h4>공식</h4>' + t.formulas.map(function (x) { return '<div class="theory-formula">' + esc(x) + '</div>'; }).join('');
    h += '<h4>적용 조건</h4>' + theoryListHTML(t.conditions) + '<h4>풀이 순서</h4>' + theoryListHTML(t.method, true);
    h += '<div class="theory-example"><b>예제</b><p>' + esc(t.example.question) + '</p>' + theoryListHTML(t.example.solution, true) + '<b>답 · ' + esc(t.example.answer) + '</b></div>';
    h += '<div class="theory-pitfalls"><h4>자주 틀리는 부분</h4>' + theoryListHTML(t.pitfalls) + '</div>';
    h += '<details class="theory-check"><summary>확인 문제 · ' + esc(t.check.question) + '</summary><p>' + esc(t.check.answer) + '</p></details>';
    if (t.sources) h += '<div class="theory-source">개념 확인 자료 · ' + t.sources.map(function (id) { var s = THEORY.sources[id]; return '<a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + '</a>'; }).join(' · ') + '</div>';
    if (library) h += '<div class="theory-actions"><button class="chip" data-topic-practice="' + t.id + '">관련 기출 ' + topicQuestions(t.id).length + '문항 풀기</button></div>';
    return h + '</div></details>';
  }
  function relatedTheoryHTML(q) { var list = (THEORY_LINKS[q.id] || []).map(function (id) { return THEORY_BYID[id]; }).filter(Boolean); return '<div class="theory-panel-title">' + esc(q.unit) + ' · 관련 이론</div>' + list.map(function (t, i) { return theoryTopicHTML(t, i === 0, false); }).join('') + '<button class="chip" data-open-theory-unit="' + q.unit + '">이 단원 전체 이론 보기</button>'; }
  function renderTheory() {
    $('theoryUnitFilter').innerHTML = UNITS.map(function (u) { return '<button class="chip ' + (state.theoryUnit === u ? 'on' : '') + '" data-theory-unit="' + u + '">' + u + '</button>'; }).join('');
    $('theorySearch').value = state.theoryQuery; $('theoryBack').classList.toggle('hidden', !state.theoryBack); renderTheoryList(); renderTheoryPractice();
  }
  function renderTheoryList() {
    var query = state.theoryQuery.trim().toLocaleLowerCase(), all = THEORY.topics.filter(function (t) { return t.unit === state.theoryUnit; });
    var list = all.filter(function (t) { return !query || JSON.stringify(t).toLocaleLowerCase().includes(query); });
    $('theoryStat').textContent = state.theoryUnit + ' · ' + list.length + '/' + all.length + '개 주제';
    $('summaryList').innerHTML = list.map(function (t) { return theoryTopicHTML(t, false, true); }).join('') || '<div class="empty">이 단원에서 일치하는 이론이 없습니다.</div>';
  }
  function renderTheoryPractice() {
    var t = THEORY_BYID[state.theoryTopic]; if (!t) { $('theoryRelated').innerHTML = ''; return; }
    var list = topicQuestions(t.id), shown = list.slice(0, state.theoryLimit);
    $('theoryRelated').innerHTML = '<h3 class="theory-related-heading">' + esc(t.unit + ' · ' + t.title) + ' 관련 기출</h3><p class="tip">선택한 급수에서 ' + list.length + '문항 · ' + shown.length + '문항 표시</p>' + (shown.map(function (q) { return card(q, 'theory'); }).join('') || '<div class="empty">선택한 급수의 관련 기출이 없습니다.</div>') + (shown.length < list.length ? '<button class="theory-more" data-theory-more>다음 20문항 보기</button>' : '');
  }
  function openTheoryUnit(unit) {
    show('summary', function () {
      state.theoryBack = true;
      state.theoryUnit = unit;
      state.theoryQuery = '';
      state.theoryTopic = null;
    });
  }
  function setRelatedTheory(el, open) {
    var panel = el.querySelector('.theory-panel');
    if (!panel) return;
    if (open && !panel.innerHTML) panel.innerHTML = relatedTheoryHTML(BYID[el.dataset.card]);
    panel.classList.toggle('hidden', !open);
    el.querySelector('[data-theory]').setAttribute('aria-expanded', String(open));
  }
  function refreshCard(el, q, open) {
    var scope = el.dataset.scope, tp = el.querySelector('.theory-panel'), theoryOpen = tp && !tp.classList.contains('hidden'); el.outerHTML = card(q, scope);
    var next = $('qc_' + scope + '_' + q.id); if (open) next.querySelector('.ex').classList.remove('hidden');
    if (theoryOpen) setRelatedTheory(next, true);
  }
  function restore(data) {
    if (!object(data) || !object(data.solved) || !object(data.book)) throw new Error('학습 백업 파일이 아닙니다.'); if (data.app && data.app !== 'civil-physics') throw new Error('물리시험 백업 파일이 아닙니다.');
    var ns = cleanSolved(data.solved), nb = cleanBook(data.book); if (Object.keys(ns).length !== Object.keys(data.solved).length || Object.keys(nb).length !== Object.keys(data.book).length) throw new Error('유효하지 않은 문항 또는 답안이 있습니다.');
    var nh = data.history; if (nh !== undefined && (!Array.isArray(nh) || nh.some(function (r) { return !object(r) || !BYID[r.id] || ![1, 2, 3, 4].includes(r.a) || !validDate(r.d); }))) throw new Error('풀이 이력 형식이 올바르지 않습니다.');
    if (!confirm('백업 파일의 학습 기록으로 복원할까요? 현재 기록은 교체됩니다.')) return;
    pauseTimers(); solved = ns; book = nb; history = nh || Object.keys(ns).map(function (id) { return { id: id, a: ns[id].a, d: ns[id].d, source: 'legacy' }; }); exams = {}; today = {}; retry = {}; state.exam = null; save(); show('record'); alert('복원했습니다.');
  }
  document.addEventListener('click', function (event) {
    var t = event.target.closest('button'); if (!t || t.disabled) return; var q, el, id;
    if (t.hasAttribute('data-pick')) { el = t.closest('[data-card]'); q = BYID[el.dataset.card]; var pick = Number(t.dataset.pick); if (el.dataset.scope === 'exam') { var a = exams[state.exam]; if (a.submitted) return; a.answers[q.id] = pick; save(); refreshCard(el, q, false); var cell = document.querySelector('#exGrid [data-jump="' + q.id + '"]'); cell.textContent = '①②③④'[pick - 1]; cell.classList.add('done'); } else { logAnswer(q, pick, el.dataset.scope); save(); refreshCard(el, q, true); renderHome(); if (state.tab === 'today') updateTodayStat(); } return; }
    if (t.hasAttribute('data-expl')) return navigate(function () {
      t.closest('[data-card]').querySelector('.ex').classList.toggle('hidden');
    });
    if (t.hasAttribute('data-theory')) return navigate(function () {
      var cardEl = t.closest('[data-card]');
      setRelatedTheory(cardEl, cardEl.querySelector('.theory-panel').classList.contains('hidden'));
    });
    if (t.hasAttribute('data-open-theory-unit')) return openTheoryUnit(t.dataset.openTheoryUnit);
    if (t.hasAttribute('data-theory-unit')) return navigate(function () {
      state.theoryUnit = t.dataset.theoryUnit;
      state.theoryQuery = '';
      state.theoryTopic = null;
      renderTheory();
    });
    if (t.hasAttribute('data-topic-practice')) return navigate(function () {
      state.theoryTopic = t.dataset.topicPractice;
      state.theoryLimit = 20;
      renderTheoryPractice();
      $('theoryRelated').scrollIntoView({ block: 'start' });
    });
    if (t.hasAttribute('data-theory-more')) { state.theoryLimit += 20; renderTheoryPractice(); return; }
    if (t.id === 'theoryBack' && state.theoryBack) return window.history.back();
    if (t.hasAttribute('data-retry')) { id = t.dataset.retry; retry[id] = true; refreshCard(t.closest('[data-card]'), BYID[id], false); return; }
    if (t.hasAttribute('data-clear')) { id = t.dataset.clear; delete solved[id]; delete retry[id]; history = history.filter(function (r) { return r.id !== id; }); save(); renderHome(); renderActive(); return; }
    if (t.hasAttribute('data-book')) { id = t.dataset.book; if (book[id]) delete book[id]; else book[id] = true; save(); renderHome(); if (state.tab === 'book' || (state.tab === 'unit' && state.unitFilter === 'book')) renderActive(); else { t.textContent = book[id] ? '★' : '☆'; t.setAttribute('aria-label', '북마크 ' + (book[id] ? '해제' : '추가')); } return; }
    if (t.hasAttribute('data-go') || t.hasAttribute('data-tab')) return show(t.dataset.go || t.dataset.tab);
    if (t.hasAttribute('data-g')) return navigate(function () {
      pauseTimers();
      state.grade = t.dataset.g;
      state.track = 'all';
      state.exam = null;
      displayScreen();
    });
    if (t.hasAttribute('data-exam')) { startExam(t.dataset.exam); return; }
    if (t.hasAttribute('data-new-exam')) { startExam(t.dataset.newExam, true); return; }
    if (t.hasAttribute('data-exit-exam')) { show('session'); return; }
    if (t.hasAttribute('data-flt')) { state.track = t.dataset.flt; renderSessions(); return; }
    if (t.hasAttribute('data-unit')) return navigate(function () {
      state.unit = t.dataset.unit;
      state.unitFilter = 'all';
      renderUnits();
    });
    if (t.hasAttribute('data-uf')) { state.unitFilter = t.dataset.uf; renderUnits(); return; }
    if (t.hasAttribute('data-jump')) return navigate(function () {
      $('qc_exam_' + t.dataset.jump).scrollIntoView({ block: 'center' });
    });
    if (t.hasAttribute('data-zoom')) return navigate(function () { setZoom(t.dataset.zoom); });
    if (t.id === 'zoomX') { closeZoom(); return; }
    if (t.id === 'btnRec') { show('record'); return; }
    if (t.id === 'tmStart') { toggleTimer(false); return; }
    if (t.id === 'tmReset') { todayClock.left = 600; todayClock.deadline = null; paintTimers(); return; }
    if (t.id === 'todayRedraw') { renderToday(true); return; }
    if (t.id === 'todayExclude') { state.exclude = !state.exclude; renderToday(); return; }
    if (t.id === 'exStart') { toggleTimer(true); return; }
    if (t.id === 'exSubmit') { submitExam(); return; }
    if (t.id === 'btnImport') { $('backupFile').click(); return; }
    if (t.id === 'btnExport') { var blob = new Blob([JSON.stringify({ app: 'civil-physics', version: 2, solved: solved, book: book, history: history }, null, 2)], { type: 'application/json' }); var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'phys_study_backup_' + todayKey() + '.json'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000); return; }
    if (t.id === 'btnClear' && confirm('모든 학습 기록·북마크·진행 중인 시험을 지울까요?')) { pauseTimers(); solved = {}; book = {}; history = []; exams = {}; today = {}; retry = {}; todayClock = { left: 600, deadline: null, key: '' }; save(); show('record'); }
  });
  $('backupFile').addEventListener('change', async function () { var file = this.files[0]; if (!file) return; try { if (file.size > 10 * 1024 * 1024) throw new Error('백업 파일이 너무 큽니다.'); restore(JSON.parse(await file.text())); } catch (e) { alert('복원할 수 없습니다. ' + e.message); } finally { this.value = ''; } });
  $('theorySearch').addEventListener('input', function () { state.theoryQuery = this.value; state.theoryTopic = null; renderTheoryList(); renderTheoryPractice(); });
  function setZoom(src) {
    $('zoom').classList.toggle('hidden', !src);
    if (src) {
      $('zoomImg').src = src;
      $('zoomX').focus({ preventScroll: true });
    } else {
      $('zoomImg').removeAttribute('src');
    }
  }
  function closeZoom() {
    if (!$('zoom').classList.contains('hidden')) window.history.back();
  }
  $('zoom').addEventListener('click', function (e) { if (e.target === this) closeZoom(); }); document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeZoom(); }); window.addEventListener('pagehide', pauseTimers);
  window.addEventListener('popstate', function (event) {
    var screen = event.state?.[navigationKey];
    if (screen) restoreScreen(screen);
  });
  window.history.scrollRestoration = 'manual';
  writeScreen('replaceState', captureScreen());
  save(); renderHome(); paintTimers();
})();
