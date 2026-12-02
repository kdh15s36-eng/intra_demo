// SCV NET v2 · 03-auth — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 로그인 / 세션 ==============

// 자동 로그인 플래그 관리 (Supabase 세션은 항상 localStorage에 저장되지만,
// 사용자가 "자동 로그인을 명시적으로 활성화했는가"를 별도로 추적)
const AUTO_LOGIN_KEY = 'scv_auto_login';
function setAutoLoginFlag(enabled) {
  if (enabled) localStorage.setItem(AUTO_LOGIN_KEY, '1');
  else localStorage.removeItem(AUTO_LOGIN_KEY);
}
function isAutoLoginEnabled() {
  return localStorage.getItem(AUTO_LOGIN_KEY) === '1';
}

// DB(profiles)에서 활성 직원 명단을 EMPLOYEES 배열에 로드
async function loadCurrentEmployees() {
  const { data, error } = await sb
    .from('profiles')
    .select('id, employee_id, name, email, dept, position, phone, hire_date, birth_date, avatar_url, work_type, annual_leave_days, role, is_active')
    .eq('is_active', true)
    .order('employee_id', { ascending: true });

  if (error) {
    console.error('직원 명단 로드 실패:', error);
    throw error;
  }

  EMPLOYEES.length = 0;
  data.forEach(p => {
    EMPLOYEES.push({
      id: p.employee_id,        // 'SCV-001' (기존 코드 호환용)
      uid: p.id,                 // UUID (auth.users id, DB 쿼리에 사용)
      name: p.name,
      email: p.email || '',
      dept: p.dept || '',
      position: p.position || '',
      phone: p.phone || '',
      hireDate: p.hire_date || '',
      birthDate: p.birth_date || '',
      avatarUrl: p.avatar_url || '',
      workType: p.work_type || '사무직',
      annualLeaveDays: p.annual_leave_days ?? 15,
      role: p.role,
      isLead: p.role === 'LEAD',
    });
  });
}

// ============== 직원 권한 관리 (ADMIN 전용) ==============
function roleLabel(r) {
  return { ADMIN: '관리자', HR: '인사', LEAD: '팀장', EMPLOYEE: '일반' }[r] || r;
}
function roleBadgeClass(r) {
  return { ADMIN: 'badge-orange', HR: 'badge-purple', LEAD: 'badge-blue', EMPLOYEE: 'badge-gray' }[r] || 'badge-gray';
}

function renderRoleManagement() {
  const tbody = document.getElementById('roleMgmtBody');
  if (!tbody || !S.user) return;
  const roles = ['EMPLOYEE', 'LEAD', 'HR', 'ADMIN'];
  tbody.innerHTML = EMPLOYEES.map(e => {
    const isSelf = e.uid === S.user.uid;
    const changeCell = isSelf
      ? '<span class="badge badge-gray">본인 (변경 불가)</span>'
      : `<select onchange="changeUserRole('${e.id}', this.value)" style="padding:6px 10px;background:var(--bg-2);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:12px">
          ${roles.map(r => `<option value="${r}" ${e.role === r ? 'selected' : ''}>${roleLabel(r)}</option>`).join('')}
        </select>`;
    return `<tr>
      <td>${esc(e.name)}</td>
      <td>${esc(e.dept)}</td>
      <td>${esc(e.position || '-')}</td>
      <td><span class="badge ${roleBadgeClass(e.role)}">${roleLabel(e.role)}</span></td>
      <td>${changeCell}</td>
    </tr>`;
  }).join('');
}

async function changeUserRole(empId, newRole) {
  const emp = EMPLOYEES.find(e => e.id === empId);
  if (!emp) return;
  if (emp.uid === S.user.uid) {
    toast('본인 권한은 변경할 수 없습니다', true);
    renderRoleManagement();
    return;
  }
  if (!confirm(`${esc(emp.name)}님의 권한을 '${roleLabel(newRole)}'(으)로 변경하시겠습니까?`)) {
    renderRoleManagement(); // 드롭다운 원상복구
    return;
  }
  const { error } = await sb.from('profiles').update({ role: newRole }).eq('id', emp.uid);
  if (error) {
    console.error('권한 변경 실패:', error);
    if (error.code === '42501' || (error.message && error.message.toLowerCase().includes('permission'))) {
      toast('권한 변경은 대표이사만 가능합니다', true);
    } else {
      toast('권한 변경 실패: ' + error.message, true);
    }
    renderRoleManagement();
    return;
  }
  emp.role = newRole;
  emp.isLead = (newRole === 'LEAD');
  renderRoleManagement();
  writeAudit('role_change', 'employee', emp.uid, `${emp.name} 권한 변경 → ${roleLabel(newRole)}`, { to: newRole });
  toast(`✓ ${esc(emp.name)}님의 권한이 '${roleLabel(newRole)}'(으)로 변경되었습니다`);
}

// 로그인 후 공통 처리
// ===== 생일 축하 팝업 =====
async function showBirthdayPopup() {
  if (!S.user) return;
  const now = new Date();
  const mmdd = `${padN(now.getMonth() + 1)}-${padN(now.getDate())}`;
  const todayKey = `${now.getFullYear()}-${mmdd}`;
  // 하루 한 번만
  try {
    if (localStorage.getItem('scv-bday-shown') === todayKey) return;
  } catch (e) {}
  const isMine = S.user.birthDate && S.user.birthDate.slice(5) === mmdd;
  const others = EMPLOYEES.filter(e =>
    e.uid !== S.user.uid && e.birthDate && e.birthDate.slice(5) === mmdd);
  if (!isMine && others.length === 0) return; // 오늘 생일 없음
  try { localStorage.setItem('scv-bday-shown', todayKey); } catch (e) {}

  const othersHtml = others.length > 0 ? `
    <div style="margin-top:${isMine ? '18px' : '4px'};padding-top:14px;${isMine ? 'border-top:0.5px solid var(--border);' : ''}">
      <div style="font-size:13px;color:var(--text-dim);margin-bottom:8px">🎂 오늘 생일인 동료</div>
      ${others.map(e => `<div style="font-size:14px;padding:3px 0"><b>${esc(e.name)}</b> <span style="color:var(--text-faint);font-size:12px">${esc(e.dept || '')} ${esc(e.position || '')}</span> 님</div>`).join('')}
      <div style="font-size:12px;color:var(--text-faint);margin-top:6px">함께 축하해주세요! 🎉</div>
    </div>` : '';

  const mineHtml = isMine ? `
    <div style="background:var(--accent-soft);padding:28px 20px 20px;text-align:center;border-radius:14px 14px 0 0">
      <div id="bdayCake" style="font-size:56px;line-height:1;display:inline-block">🎂</div>
      <div style="font-size:12px;font-weight:700;color:var(--accent);margin-top:8px;letter-spacing:1px">HAPPY BIRTHDAY</div>
    </div>
    <div style="padding:22px 24px 4px;text-align:center">
      <div style="font-size:21px;font-weight:700;margin-bottom:6px">${esc(S.user.name)}${S.user.position ? ' ' + esc(S.user.position) : ''}님</div>
      <div style="font-size:14px;color:var(--text-dim);line-height:1.6">오늘은 <span style="color:var(--accent);font-weight:600">${esc(S.user.name)}님</span>의 생일이에요!<br>SCV 가족 모두가 축하합니다 🎉</div>
      <div style="display:flex;justify-content:center;gap:10px;margin:18px 0 4px;font-size:26px">
        <span class="bday-float">🎈</span><span class="bday-float" style="animation-delay:.2s">🎁</span>
        <span class="bday-float" style="animation-delay:.4s">🥳</span><span class="bday-float" style="animation-delay:.6s">🎈</span>
      </div>
    </div>` : `
    <div style="padding:24px 24px 4px;text-align:center">
      <div style="font-size:44px">🎂</div>
      <div style="font-size:18px;font-weight:700;margin-top:8px">오늘의 생일</div>
    </div>`;

  return new Promise(resolve => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop keep-center';
    backdrop.style.cssText = 'display:flex;z-index:3200;overflow:hidden';
    backdrop.innerHTML = `
      <canvas id="bdayConfetti" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none"></canvas>
      <div class="modal" style="max-width:380px;position:relative;text-align:center;padding:0">
        ${mineHtml}
        <div style="padding:${isMine ? '4px' : '0'} 24px 20px">
          ${othersHtml}
          <button class="btn btn-primary" data-act="close" style="width:100%;margin-top:18px">${isMine ? '고마워요 🎉' : '축하하기 🎉'}</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);
    const close = () => { backdrop.remove(); resolve(); };
    backdrop.querySelector('[data-act="close"]').onclick = () => { fireConfetti(); setTimeout(close, 500); };
    backdrop.onclick = (e) => { if (e.target === backdrop) close(); };

    // 케이크 팝
    const cake = backdrop.querySelector('#bdayCake');
    if (cake) { cake.style.animation = 'bdayCakePop 0.6s ease-out'; }

    // 꽃가루
    const canvas = backdrop.querySelector('#bdayConfetti');
    const ctx = canvas.getContext('2d');
    const rz = () => { canvas.width = backdrop.clientWidth; canvas.height = backdrop.clientHeight; };
    rz();
    const colors = ['#D85A30', '#378ADD', '#1D9E75', '#EF9F27', '#D4537E', '#7F77DD'];
    let pieces = [];
    function fireConfetti(n) {
      n = n || 90;
      for (let i = 0; i < n; i++) pieces.push({
        x: canvas.width / 2 + (Math.random() - 0.5) * 80, y: canvas.height / 2,
        vx: (Math.random() - 0.5) * 10, vy: Math.random() * -9 - 4,
        g: 0.22 + Math.random() * 0.1, size: 5 + Math.random() * 6,
        rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
        color: colors[(Math.random() * colors.length) | 0], life: 120 + Math.random() * 40,
      });
    }
    let raf;
    function tick() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = pieces.length - 1; i >= 0; i--) {
        const p = pieces[i];
        p.vy += p.g; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life--;
        if (p.life <= 0 || p.y > canvas.height + 20) { pieces.splice(i, 1); continue; }
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color; ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 40));
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6); ctx.restore();
      }
      raf = requestAnimationFrame(tick);
      if (pieces.length === 0 && !backdrop.isConnected) cancelAnimationFrame(raf);
    }
    tick();
    setTimeout(() => fireConfetti(100), 150);
    // 닫힐 때 애니메이션 정리
    const obs = new MutationObserver(() => { if (!backdrop.isConnected) { cancelAnimationFrame(raf); obs.disconnect(); } });
    obs.observe(document.body, { childList: true });
  });
}

// ===== 로그인 팝업 공지 =====
const POPUP_KIND_KR = { notice: '📢 공지', event: '🎉 이벤트', info: 'ℹ️ 안내' };
async function showLoginPopups() {
  if (!S.user) return;
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${padN(today.getMonth() + 1)}-${padN(today.getDate())}`;
  // 활성 + 기간 내 팝업
  const { data: popups, error } = await sb.from('login_popups')
    .select('*').eq('enabled', true)
    .lte('start_date', todayKey).gte('end_date', todayKey)
    .order('created_at', { ascending: false });
  if (error || !popups || popups.length === 0) return;
  // 내가 대상인 것만
  const mine = popups.filter(p => {
    if (p.target_type === 'all') return true;
    if (p.target_type === 'dept') return (p.target_depts || []).includes(S.user.dept);
    if (p.target_type === 'users') return (p.target_uids || []).includes(S.user.uid);
    return false;
  });
  if (mine.length === 0) return;
  // "더 이상 보지 않기" 기록 제외
  const { data: dis } = await sb.from('login_popup_dismissals')
    .select('popup_id').eq('user_id', S.user.uid);
  const dismissed = new Set((dis || []).map(d => d.popup_id));
  const toShow = mine.filter(p => !dismissed.has(p.id));
  // 순차적으로 표시
  for (const p of toShow) {
    await showOnePopup(p);
  }
}

function showOnePopup(p) {
  return new Promise(resolve => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop keep-center';
    backdrop.style.display = 'flex';
    backdrop.style.zIndex = '3000';
    const kindLabel = POPUP_KIND_KR[p.kind] || '📢 공지';
    const previewBadge = p._preview ? ' <span class="badge badge-gray" style="font-size:10px">미리보기</span>' : '';
    backdrop.innerHTML = `<div class="modal" style="max-width:440px">
      <div class="modal-header">
        <div class="modal-title">${kindLabel}${previewBadge}</div>
        <button class="modal-close" data-act="close">✕</button>
      </div>
      <div class="modal-body">
        <div style="font-size:16px;font-weight:700;margin-bottom:10px">${esc(p.title)}</div>
        <div style="font-size:14px;line-height:1.7;color:var(--text-dim);white-space:pre-wrap">${esc(p.body || '')}</div>
        ${p.creator_name ? `<div style="font-size:11px;color:var(--text-faint);margin-top:16px;text-align:right">— ${esc(p.creator_name)}</div>` : ''}
      </div>
      <div style="display:flex;gap:8px;padding:14px 20px;border-top:1px solid var(--border)">
        <button class="btn btn-ghost btn-sm" data-act="hide" style="flex:1">더 이상 보지 않기</button>
        <button class="btn btn-primary btn-sm" data-act="close" style="flex:1">닫기</button>
      </div>
    </div>`;
    const done = async (hide) => {
      // 미리보기 모드에서는 DB에 기록하지 않음
      if (hide && !p._preview) {
        try { await sb.from('login_popup_dismissals').insert({ popup_id: p.id, user_id: S.user.uid }); } catch (e) {}
      }
      backdrop.remove();
      resolve();
    };
    backdrop.querySelectorAll('[data-act="close"]').forEach(b => b.onclick = () => done(false));
    backdrop.querySelector('[data-act="hide"]').onclick = () => done(true);
    backdrop.onclick = (e) => { if (e.target === backdrop) done(false); };
    document.body.appendChild(backdrop);
  });
}

async function proceedAfterLogin(user) {
  S.user = user;
  document.getElementById('login').style.display = 'none';
  document.body.classList.remove('on-login');
  document.getElementById('app').style.display = 'block';
  refreshUserUI();

  // 백엔드 데이터 로드
  await Promise.all([
    loadPersistedData(),
    loadAttendance(),
    loadNotices(),
    loadApprovals(),
    loadFolders(),
    loadMonthlySchedules(),
  ]);
  await loadFiles(); // 폴더 로드 후 파일 로드
  // 오프라인 큐에 쌓인 출퇴근 재전송
  updateOfflineBadge();
  flushOfflineQueue();
  // 결재 로드 완료 후 직원 표의 연차 사용량 갱신 (ADMIN/HR)
  if (S.user && (S.user.role === 'ADMIN' || S.user.role === 'HR')) renderEmpMgmt();
  await loadWorksites();
  renderWorksites(); // 데이터 로드 후 명시적 렌더 (refreshUserUI 시점엔 비어있어서 안 그려짐)
  await loadHolidays();
  await loadNotifications();
  startNotifPolling();
  // v2.0 메신저: 대화 목록 · 안 읽은 수 · 실시간 연결 (js/27-messenger.js)
  if (typeof msgInit === 'function') msgInit();
  refreshPushOnLogin();
  renderAll();
  await fetchTodayAttendance();

  // 데이터 로드 완료 후 app fade-in (자동 로그인 시 부드럽게 등장)
  requestAnimationFrame(() => document.getElementById('app').classList.add('ready'));
  loadSeasonConfig();
  if (S.view === 'home') setTimeout(() => playHomeReveal(true), 120);

  // 알림으로 앱을 새로 연 경우(?view=) 해당 화면으로 이동
  try {
    const pv = new URLSearchParams(location.search).get('view');
    if (pv) { navigate(pv); history.replaceState(null, '', location.pathname); }
  } catch (e) {}

  // 로그인 팝업 공지 표시 (생일 팝업 먼저 → 공지 팝업)
  (async () => {
    try { await showBirthdayPopup(); } catch (e) { console.warn('생일 팝업 실패:', e); }
    try { await showLoginPopups(); } catch (e) { console.warn('로그인 팝업 실패:', e); }
  })();

  // 자동 로그인 활성 여부에 따른 메시지
  const autoMsg = isAutoLoginEnabled() ? ' (자동 로그인 활성)' : '';
  toast(`환영합니다, ${user.name}${user.position ? ' ' + user.position : ''}님!${autoMsg}`);
}

function setLoginHint(msg, isError) {
  const el = document.getElementById('loginHint');
  if (!el) return;
  if (isError) {
    el.innerHTML = `❌ <b style="color:#dc2626">${msg}</b>`;
  } else {
    el.innerHTML = msg;
  }
}

// ── 아이디 기억하기 / 엔터키 로그인 ──
const REMEMBER_ID_KEY = 'scv-remember-id';

function saveRememberIdPref() {
  const cb = document.getElementById('rememberId');
  if (!cb) return;
  if (!cb.checked) { try { localStorage.removeItem(REMEMBER_ID_KEY); } catch (e) {} }
}
function applyRememberedId() {
  try {
    const saved = localStorage.getItem(REMEMBER_ID_KEY);
    const cb = document.getElementById('rememberId');
    const idInput = document.getElementById('loginId');
    if (saved && idInput) {
      idInput.value = saved;
      if (cb) cb.checked = true;
      const pw = document.getElementById('loginPw');
      if (pw) setTimeout(() => pw.focus(), 100);   // 아이디가 채워져 있으면 비밀번호로 포커스
    }
  } catch (e) {}
}
// 엔터키: 마지막에 사용한 로그인 방식을 그대로 유지 (자동 로그인 설정이 풀리지 않도록)
function submitLogin() {
  login(isAutoLoginEnabled());
}

// 로그인 (autoLogin=true면 다음 방문 시 자동 로그인)
async function login(autoLogin) {
  const idRaw = document.getElementById('loginId').value.trim();
  const pw = document.getElementById('loginPw').value;

  if (!idRaw) { setLoginHint('사번을 입력해주세요', true); return; }
  if (!pw) { setLoginHint('비밀번호를 입력해주세요', true); return; }

  // 사번 형식 정규화: 대문자 + 'SCV-XXX'
  const empId = idRaw.toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!/^SCV-\d{3}$/.test(empId)) {
    setLoginHint('사번 형식이 올바르지 않습니다 (예: SCV-001)', true);
    return;
  }

  const btn = autoLogin ? document.getElementById('autoLoginBtn') : document.getElementById('loginBtn');
  const origText = btn.textContent;
  btn.disabled = true; btn.textContent = '로그인 중...';
  // 두 버튼 모두 비활성화
  document.getElementById('loginBtn').disabled = true;
  document.getElementById('autoLoginBtn').disabled = true;

  try {
    const email = empIdToEmail(empId);
    const { data, error } = await sb.auth.signInWithPassword({ email, password: pw });

    if (error) {
      if (error.message && error.message.toLowerCase().includes('invalid')) {
        setLoginHint('사번 또는 비밀번호가 올바르지 않습니다', true);
      } else if (error.message && error.message.toLowerCase().includes('email not confirmed')) {
        setLoginHint('계정이 활성화되지 않았습니다. 관리자에게 문의하세요', true);
      } else {
        setLoginHint('로그인 실패: ' + error.message, true);
      }
      return;
    }

    // 비활성화(퇴사) 계정 차단 — 활성 여부를 직접 확인
    const { data: prof, error: profErr } = await sb.from('profiles')
      .select('is_active, employee_id, name').eq('id', data.user.id).maybeSingle();
    if (profErr) {
      setLoginHint('직원 정보 확인 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요', true);
      await sb.auth.signOut();
      return;
    }
    if (!prof || prof.is_active === false) {
      setLoginHint('비활성화된 계정입니다. 관리자에게 문의하세요', true);
      await sb.auth.signOut();
      return;
    }

    await loadCurrentEmployees();
    const me = EMPLOYEES.find(e => e.id === empId);
    if (!me) {
      setLoginHint('직원 정보를 찾을 수 없습니다. 관리자에게 문의하세요', true);
      await sb.auth.signOut();
      return;
    }

    // 자동 로그인 플래그 저장 (성공 시점에 결정)
    setAutoLoginFlag(!!autoLogin);
    // 아이디 기억하기
    try {
      const cb = document.getElementById('rememberId');
      if (cb && cb.checked) localStorage.setItem(REMEMBER_ID_KEY, empId);
      else localStorage.removeItem(REMEMBER_ID_KEY);
    } catch (e) {}

    await proceedAfterLogin(me);
  } catch (err) {
    console.error('로그인 예외:', err);
    setLoginHint('네트워크 오류 또는 서버 응답 없음. 잠시 후 다시 시도해주세요', true);
  } finally {
    btn.textContent = origText;
    document.getElementById('loginBtn').disabled = false;
    document.getElementById('autoLoginBtn').disabled = false;
  }
}

// 기존 loginAs (특정 직원으로 즉시 로그인) — 데모 잔재. 호환을 위해 유지하되 실제 인증 거치도록
async function loginAs(empId) {
  document.getElementById('loginId').value = empId;
  document.getElementById('loginPw').focus();
  setLoginHint('💡 비밀번호를 입력하고 로그인 버튼을 눌러주세요');
}

async function logout() {
  if (!confirm('로그아웃 하시겠습니까?\n(자동 로그인 설정도 함께 해제됩니다)')) return;
  setAutoLoginFlag(false); // 자동 로그인 해제
  try {
    await sb.auth.signOut();
  } catch (e) { console.error('로그아웃 오류:', e); }
  location.reload();
}

