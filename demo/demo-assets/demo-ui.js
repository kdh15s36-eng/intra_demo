// SCV NET 체험판 · 체험할 사람 고르기 · 체험판 표시 · 해볼 것 안내
(function () {
  const PS = window.__DEMO_PERSONAS || [];
  const st = window.__demoStore || localStorage;
  const $ = s => document.querySelector(s);
  const esc2 = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TRY = {
    'SCV-002': ['결재함에서 승인 · 반려해 보기', () => navigate('approval')],
    'SCV-006': ['펑크율 작성하고 제출해 보기', () => navigate('punk')],
    'SCV-008': ['들어온 급여 인상 요청 검수하기', () => navigate('raise')],
    'SCV-007': ['홈에서 출근하기 눌러 보기', () => navigate('home')],
  };

  // ── 체험할 사람 고르기 ──
  function picker() {
    if ($('#demoPick')) return;
    const el = document.createElement('div');
    el.id = 'demoPick'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '체험할 사람 고르기');
    el.innerHTML = `<div class="dp-box">
      <div class="dp-logo">S</div>
      <p class="dp-kicker">SCV NET v2.0</p>
      <h1>체험판에 오신 걸 환영해요</h1>
      <p class="dp-sub">새 메뉴 · 메신저 · SCV AI를 마음껏 눌러 보세요.<br><b>가상 회사 데이터</b>라서 실제 인트라넷과 서버는 전혀 건드리지 않아요.</p>
      <p class="dp-q">누구로 체험할까요?</p>
      <div class="dp-list">${PS.map(p => `<button type="button" class="dp-card" data-emp="${p.emp}"><span class="dp-av">${esc2(p.name.slice(-2))}</span><span class="dp-t"><b>${esc2(p.name)}</b><small>${esc2(p.who)}</small><em>${esc2(p.desc)}</em></span><span class="dp-go" aria-hidden="true">→</span></button>`).join('')}</div>
      <p class="dp-foot">체험한 내용은 이 기기에 오늘 하루만 남아요 · 언제든 다른 사람으로 바꿀 수 있어요</p>
    </div>`;
    el.addEventListener('click', e => { const b = e.target.closest('.dp-card'); if (b) choose(b.dataset.emp); });
    document.body.appendChild(el);
  }
  function choose(emp) {
    st.setItem('persona', emp);
    const el = $('#demoPick'); if (el) el.classList.add('out');
    doLogin(emp);
  }
  function doLogin(emp) {
    const id = $('#loginId'), pw = $('#loginPw');
    if (!id || !pw || typeof login !== 'function') { setTimeout(() => doLogin(emp), 150); return; }
    id.value = emp; pw.value = 'demo1234';
    login(false).then(() => {
      const pk = $('#demoPick'); if (pk) pk.remove();
      afterLogin(emp);
    });
  }

  // ── 로그인 뒤 ──
  function afterLogin(emp) {
    addChip(emp);
    if (window.__DEMO_AMBIENT) window.__DEMO_AMBIENT();
    const key = 'tips-' + emp + '-' + new Date().toDateString();
    if (!st.getItem(key)) { st.setItem(key, '1'); setTimeout(() => tips(emp), 1400); }
  }
  function addChip(emp) {
    if ($('#demoChip')) return;
    const p = PS.find(x => x.emp === emp) || {};
    const bar = $('.topbar'); if (!bar) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'demoChip'; b.className = 'demo-chip';
    b.setAttribute('aria-label', '체험판 메뉴'); b.innerHTML = `<span class="dc-dot"></span>체험판<span class="dc-who">· ${esc2(p.name || '')}</span>`;
    b.onclick = () => menu(emp);
    const bell = bar.querySelector('.topbar-action');
    bar.insertBefore(b, bell || null);
  }
  function menu(emp) {
    const old = $('#demoMenu'); if (old) { old.remove(); return; }
    const p = PS.find(x => x.emp === emp) || {};
    const m = document.createElement('div');
    m.id = 'demoMenu'; m.setAttribute('role', 'menu');
    m.innerHTML = `<p class="dm-h">체험판 · 가상 데이터예요</p><p class="dm-who"><b>${esc2(p.name || '')}</b> ${esc2(p.who || '')}</p>
      <button type="button" role="menuitem" data-a="tips">해볼 것 보기</button>
      <button type="button" role="menuitem" data-a="switch">다른 사람으로 체험하기</button>
      <button type="button" role="menuitem" data-a="reset">처음부터 다시 (체험한 내용 지우기)</button>`;
    m.addEventListener('click', e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      m.remove();
      if (a.dataset.a === 'tips') tips(emp);
      if (a.dataset.a === 'switch') { st.removeItem('persona'); location.reload(); }
      if (a.dataset.a === 'reset') { if (confirm('체험한 내용을 모두 지우고 처음 상태로 돌아갈까요?')) { st.clear(); location.reload(); } }
    });
    document.body.appendChild(m);
    setTimeout(() => document.addEventListener('click', function off(ev) { if (!m.contains(ev.target) && ev.target.id !== 'demoChip') { m.remove(); document.removeEventListener('click', off); } }), 0);
  }
  function tips(emp) {
    const old = $('#demoTips'); if (old) old.remove();
    const t = TRY[emp] || TRY['SCV-007'];
    const el = document.createElement('div');
    el.id = 'demoTips'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '먼저 해 볼 것');
    el.innerHTML = `<div class="dt-head"><b>먼저 이렇게 해 보세요</b><button type="button" aria-label="닫기" data-a="x">✕</button></div>
      <button type="button" class="dt-item" data-a="1"><span>1</span>메신저에서 동료에게 메시지 보내기<small>답장 · 읽음 숫자가 실시간으로 바뀌어요</small></button>
      <button type="button" class="dt-item" data-a="2"><span>2</span>SCV AI에게 "내 연차 며칠 남았어?"<small>메신저 맨 위 SCV AI 방</small></button>
      <button type="button" class="dt-item" data-a="3"><span>3</span>${esc2(t[0])}<small>업무 메뉴</small></button>`;
    el.addEventListener('click', e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'x') { el.remove(); return; }
      el.remove();
      if (a.dataset.a === '1') { navigate('chat'); }
      if (a.dataset.a === '2') { navigate('chat:ai'); }
      if (a.dataset.a === '3') t[1]();
    });
    document.body.appendChild(el);
  }

  // ── 체험판에서 막는 것 ──
  const noPush = () => toast('체험판에서는 푸시 알림을 켤 수 없어요', true);
  ['enablePush', 'togglePush', 'sendTestPush', 'toggleChatPush'].forEach(f => { if (typeof window[f] === 'function') window[f] = noPush; });
  const noFile = () => toast('체험판 예시 파일이라 받을 수 없어요', true);
  ['downloadAttachment', 'performFileDownload', 'downloadFile'].forEach(f => { if (typeof window[f] === 'function') window[f] = noFile; });
  if (typeof msgDownload === 'function') {
    const orig = msgDownload;
    window.msgDownload = function (path, name) {
      if (window.__MOCK_STORE && window.__MOCK_STORE.has('msg-files', path)) return orig(path, name);
      noFile();
    };
  }
  window.logout = async function () {
    if (!confirm('다른 사람으로 체험할까요?')) return;
    st.removeItem('persona');
    location.reload();
  };
  if (typeof aiRenderRoom === 'function') {
    const orig = aiRenderRoom;
    window.aiRenderRoom = function (el) {
      orig(el);
      const h = el.querySelector('.ai-hint');
      if (h) h.textContent = '체험판 SCV AI는 미리 정해 둔 질문에 가상 데이터로 답해요. 실제 버전은 Claude가 답해요.';
    };
  }

  // ── 시작 ──
  function start() {
    const hint = $('#loginHint'); if (hint) hint.innerHTML = '체험판이에요. 위에서 체험할 사람을 고르면 바로 들어가요.';
    const wait = () => {
      if (!document.body.classList.contains('on-login')) { setTimeout(wait, 120); return; }
      const emp = st.getItem('persona');
      if (emp && PS.some(p => p.emp === emp)) doLogin(emp); else picker();
    };
    wait();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
