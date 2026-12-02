// SCV NET v2 · 29-init — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 초기화: 세션 확인 후 자동 로그인 또는 로그인 화면 표시 ==============
function hideSplash() {
  const sp = document.getElementById('splash');
  if (sp) {
    sp.classList.add('hide');
    setTimeout(() => sp.remove(), 500);
  }
}
function showLoginScreen() {
  try { initLoginArt(); } catch (e) { /* 그림 없이 진행 */ }
  document.body.classList.add('on-login');   // 로그인 화면에서는 하단 탭 숨김
  const lg = document.getElementById('login');
  if (lg) {
    lg.style.display = 'flex';
    requestAnimationFrame(() => lg.classList.add('ready'));
  }
  applyRememberedId();
  hideSplash();
}

// 브라우저가 저장소를 임의로 비우지 않도록 요청 (자동 로그인 유지에 도움)
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persisted()
    .then(p => { if (!p) return navigator.storage.persist(); return true; })
    .then(ok => console.log('저장소 영구 보관:', ok ? '적용됨' : '브라우저가 거부함'))
    .catch(() => {});
}

(async () => {
  // 일시적 네트워크 오류로 자동 로그인이 풀리지 않도록 재시도
  async function loadEmployeesWithRetry(tries = 3) {
    let lastErr = null;
    for (let i = 0; i < tries; i++) {
      try { await loadCurrentEmployees(); return true; }
      catch (e) {
        lastErr = e;
        console.warn(`직원 명단 로드 재시도 ${i + 1}/${tries}`, e?.message || e);
        if (i < tries - 1) await new Promise(r => setTimeout(r, 800 * (i + 1)));
      }
    }
    console.error('직원 명단 로드 최종 실패:', lastErr);
    return false;
  }

  try {
    const { data: { session }, error } = await sb.auth.getSession();
    if (error) { console.warn('세션 조회 오류:', error); }

    if (!session) {
      showLoginScreen();
      return;
    }

    // 세션은 있는데 자동 로그인 플래그가 없으면 → 로그아웃 처리하고 로그인 화면 표시
    if (!isAutoLoginEnabled()) {
      await sb.auth.signOut();
      showLoginScreen();
      return;
    }

    // 자동 로그인 활성 → 직원 명단 로드 + 본인 프로필 확인
    const loaded = await loadEmployeesWithRetry();
    if (!loaded) {
      // 네트워크 문제일 뿐이므로 세션·자동로그인 설정은 그대로 유지한다
      setLoginHint('서버에 연결할 수 없습니다. 네트워크 확인 후 새로고침해주세요', true);
      showLoginScreen();
      return;
    }

    const empId = session.user.user_metadata?.employee_id;
    const me = EMPLOYEES.find(e => e.id === empId);

    if (!me) {
      // 비활성(퇴사) 처리됐거나 프로필이 없는 경우 → 자동 로그인 차단
      console.warn('세션은 있지만 활성 프로필 매칭 실패(비활성 가능성):', empId);
      await sb.auth.signOut();
      setLoginHint('비활성화된 계정이거나 직원 정보를 확인할 수 없습니다. 관리자에게 문의하세요', true);
      showLoginScreen();
      return;
    }

    await proceedAfterLogin(me);
    hideSplash();
  } catch (err) {
    console.error('세션 복원 실패:', err);
    setLoginHint('서버에 연결할 수 없습니다. 네트워크를 확인해주세요', true);
    showLoginScreen();
  }
})();

// 인증 상태 변화 처리 (세션 유지 안정화)
let _lastAuthReload = 0;
sb.auth.onAuthStateChange((event, session) => {
  console.log('[auth]', event, session ? '세션 있음' : '세션 없음');
  if (event === 'TOKEN_REFRESHED') {
    // 토큰 정상 갱신됨 — 아무 것도 안 함 (세션 유지)
    return;
  }
  if (event === 'SIGNED_OUT') {
    // 앱이 로그인 상태로 떠 있을 때만 처리
    if (document.getElementById('app').style.display === 'block') {
      // 자동 로그인이 켜져 있으면: 토큰 갱신 실패로 인한 일시적 SIGNED_OUT 가능성 →
      // 즉시 리로드하지 말고 세션 복구를 한 번 시도한다.
      if (isAutoLoginEnabled()) {
        sb.auth.getSession().then(({ data }) => {
          if (data && data.session) {
            // 세션이 살아있으면 무시 (정상)
            console.log('[auth] 세션 복구됨 — 로그아웃 무시');
            return;
          }
          // 진짜 세션이 없으면, 짧은 시간 내 반복 리로드 방지 후 1회 리로드
          const now = Date.now();
          if (now - _lastAuthReload > 10000) {
            _lastAuthReload = now;
            console.warn('[auth] 세션 만료 — 재로그인 시도');
            location.reload();
          }
        });
      } else {
        // 자동 로그인 꺼진 경우: 다른 탭 로그아웃 동기화
        location.reload();
      }
    }
  }
});
