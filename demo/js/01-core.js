// SCV NET v2 · 01-core — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== Supabase 클라이언트 ==============
const SUPABASE_URL = 'https://mmdxleanfcmdmomxhhfi.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1tZHhsZWFuZmNtZG1vbXhoaGZpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg3Nzk5NzYsImV4cCI6MjA5NDM1NTk3Nn0.CaMhSPi5pm4HbCLLUKnVfkDmlVxQqSxsCyv4WA-Cbrc';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storage: window.localStorage,
  },
});

// Supabase 1회 조회는 최대 1000행 → 끝까지 나눠 읽기
// build: 호출할 때마다 '새' 쿼리를 만들어 반환하는 함수 (쿼리 객체는 재사용 불가)
//        페이지가 섞이지 않도록 고유한 정렬(예: 날짜 + id)을 넣어 주세요
async function sbFetchAll(build, pageSize = 1000) {
  const all = [];
  for (let from = 0; from < 500000; from += pageSize) {
    const { data, error } = await build().range(from, from + pageSize - 1);
    if (error) return { data: null, error };
    all.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  return { data: all, error: null };
}

// 사번을 임시 이메일로 변환
function empIdToEmail(empId) {
  return `${empId.toLowerCase()}@scv-intranet.local`;
}

// ============== 데이터 ==============
// EMPLOYEES는 DB(profiles 테이블)에서 로드합니다. 로그인 성공 시 채워짐.
const EMPLOYEES = [];

const DEPT_ORDER = ['경영진', '영업팀', '회계팀', '인사팀', '기획팀', '총무팀', '관리팀', '마케팅팀'];
const DEPT_ICON = {
  '경영진': '👑',
  '영업팀': '💼',
  '회계팀': '💰',
  '인사팀': '👥',
  '기획팀': '🧭',
  '총무팀': '🗂️',
  '관리팀': '🏢',
  '마케팅팀': '📣',
};

// EMPLOYEES에서 사용 중인 부서 동적 목록 (DEPT_ORDER 순서 유지 + 새 부서는 뒤에 알파벳순)
function getAllDepts() {
  const used = [...new Set(EMPLOYEES.map(e => e.dept).filter(Boolean))];
  return [
    ...DEPT_ORDER.filter(d => used.includes(d)),
    ...used.filter(d => !DEPT_ORDER.includes(d)).sort(),
  ];
}
function deptIcon(d) { return DEPT_ICON[d] || '🏢'; }

const NOTICES = [];

const TEMPLATES = [
  { id: 'leave', icon: '🏖️', name: '휴가신청서', desc: '연차·반차·병가·경조사', fields: [
    { name: 'type', label: '휴가 종류', type: 'select', opts: ['연차', '반차(오전)', '반차(오후)', '월차', '병가', '경조사', '특별휴가'] },
    { name: 'days', label: '일수', type: 'text' },
    { name: 'start', label: '시작일', type: 'date' },
    { name: 'end', label: '종료일', type: 'date' },
    { name: 'reason', label: '사유', type: 'textarea', full: true },
  ] },
  { id: 'purchase', icon: '🛒', name: '비품구매요청서', desc: '비품·자재 구매', fields: [
    { name: 'item', label: '품목명', type: 'text', full: true },
    { name: 'qty', label: '수량', type: 'text' },
    { name: 'price', label: '단가(원)', type: 'text' },
    { name: 'amount', label: '총액(원)', type: 'text' },
    { name: 'vendor', label: '구매처', type: 'text' },
    { name: 'urgency', label: '긴급도', type: 'select', opts: ['일반', '긴급', '매우 긴급'] },
    { name: 'reason', label: '구매 사유', type: 'textarea', full: true },
  ] },
  { id: 'sales_support', icon: '🤝', name: '영업지원금신청서', desc: '거래처·웨딩 영업 지원', fields: [
    { name: 'title', label: '지원 항목', type: 'text', full: true },
    { name: 'amount', label: '신청 금액(원)', type: 'text' },
    { name: 'usedate', label: '사용 예정일', type: 'date' },
    { name: 'reason', label: '신청 사유', type: 'textarea', full: true },
  ] },
];

const INBOX_APPROVALS = [];

const MY_REQUESTS = [];

const DONE_APPROVALS = [];

const FILES = [];

const FOLDERS = [];


const SCHEDULES = [];

const SCH_LABEL = { office: '사무실', field: '현장', off: 'D.O', leave: '휴가', standby: '현장대기' };

// ============== 상태 ==============
const S = {
  user: null,
  view: 'home',
  checkedIn: false,
  checkInAt: null,
  checkOutAt: null,
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth() + 1,
  selectedTemplate: null,
};

// ============== 화면 전환 ==============
function navigate(view) {
  S.view = view;
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-' + view).classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.view === view));
  document.querySelectorAll('.mobile-tabbar .tab').forEach(n => n.classList.toggle('active', n.dataset.view === view));
    const titles = { home: '홈', notice: '공지사항', attendance: '출퇴근', schedule: '스케줄', leave: '연차', approval: '결재', expense: '지출 내역', weekly: '주간 업무', incidents: '사고 기록부', files: '자료실', directory: '직원 디렉토리', chat: '메신저', mypage: '마이페이지', admin: '관리자 패널', raise: '근무자 급여 인상', punk: '펑크율' };
  document.getElementById('topbarTitle').textContent = titles[view] || '';
  toggleSidebar(false);
  onViewChangedFx(view);
  if (typeof onNavigateV2 === 'function') onNavigateV2(view);   // v2.0 메뉴(세로줄·업무 하위 메뉴) 표시 + 현장 화면
  window.scrollTo(0, 0);
  // v2.0 메신저 진입 (js/27-messenger.js)
  if (view === 'chat' && typeof msgEnter === 'function') { msgEnter(); }
  // 마이페이지 진입 시 푸시 알림 상태 동기화
  if (view === 'mypage') { syncPushUI(); syncTrustedDeviceUI(); }
  // 관리자 페이지 진입 시 근태/요약 데이터 렌더
  if (view === 'admin') {
    const _isAdminHR = S.user && (S.user.role === 'ADMIN' || S.user.role === 'HR');
    if (_isAdminHR) (async () => {
      try {
        // 전체 직원 누락 자동 마킹
        await markMissingCheckoutsAllUsers();
        await fetchMonthAttendance(ATT_S.year, ATT_S.month);
        renderAttendance();
        renderDeptStatus();
        renderRoleManagement();
        renderEmpMgmt();   // 결재 데이터 로드 이후 최신 연차 사용량으로 다시 그림
      } catch (e) { console.error('관리자 근태 로드 실패:', e); }
    })();
  }
  // 출퇴근 페이지 진입 시 본인 누락 자동 마킹 + 배너 표시
  if (view === 'attendance') {
    updateOfflineBadge();
    (async () => {
      try {
        await markMissingCheckouts();
        await fetchTodayAttendance();
        const missingCount = await fetchMyMissingCount();
        const banner = document.getElementById('missingAttBanner');
        const cnt = document.getElementById('missingAttCount');
        if (banner && cnt) {
          if (missingCount > 0) {
            cnt.textContent = missingCount;
            banner.style.display = '';
          } else {
            banner.style.display = 'none';
          }
        }
      } catch (e) { console.error('출퇴근 누락 처리 실패:', e); }
    })();
  }
  // 스케줄 페이지 진입 시 현재 주 배치 데이터 로드
  if (view === 'schedule') {
    (async () => {
      try {
        await fetchWeekSchedule(getWeekKey());
        renderWeekSchedule();
      } catch (e) { console.error('주간 배치 로드 실패:', e); }
    })();
  }
  // 지출 내역 페이지 진입 시 로드
  if (view === 'expense') {
    loadExpenses().catch(e => console.error('지출 내역 로드 실패:', e));
  }
  // 주간 업무 페이지 진입 시 로드
  if (view === 'weekly') {
    loadWeeklyReports().catch(e => console.error('주간 업무 로드 실패:', e));
  }
  // 사고 기록부 페이지 진입 시 로드 (항상 전체부터 표시)
  if (view === 'incidents') {
    const f = document.getElementById('incFilterFrom');
    const t = document.getElementById('incFilterTo');
    if (f) f.value = '';
    if (t) t.value = '';
    loadIncidents().catch(e => console.error('사고 기록 로드 실패:', e));
  }
  // 마이페이지 진입 시 개인 대시보드 로드
  if (view === 'mypage') {
    renderMyDashboard().catch(e => console.error('마이페이지 대시보드 로드 실패:', e));
  }
}
document.querySelectorAll('.nav-item').forEach(n => n.addEventListener('click', () => navigate(n.dataset.view)));

let _sidebarScrollY = 0;
// ===== 화면 설정: 분위기(화려하게·은은하게) × 색(화이트·다크) =====
//   화려하게+화이트 → data-theme=character · 화려하게+다크 → dark + data-fx=fancy
//   은은하게+화이트 → light · 은은하게+다크 → dark
const THEME_COLORS = { dark: '#1a1613', character: '#eef8f0', light: '#FFFFFF' };
function _applyResolvedTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', THEME_COLORS[theme] || '#FFFFFF');
}
function getFx() { try { return localStorage.getItem('scv-fx') || 'fancy'; } catch (e) { return 'fancy'; } }
function getColor() { try { return localStorage.getItem('scv-color') || 'light'; } catch (e) { return 'light'; } }
function applyAppearance() {
  const fx = getFx(), color = getColor();
  _applyResolvedTheme(color === 'dark' ? 'dark' : (fx === 'fancy' ? 'character' : 'light'));
  if (fx === 'fancy') document.documentElement.setAttribute('data-fx', 'fancy');
  else document.documentElement.removeAttribute('data-fx');
  syncThemeChips();
  if (S.user) { try { _heroLineShown = ''; renderHero(); } catch (e) {} }
}
function setFx(v) { try { localStorage.setItem('scv-fx', v); } catch (e) {} applyAppearance(); }
function setColor(v) { try { localStorage.setItem('scv-color', v); } catch (e) {} applyAppearance(); }
function syncThemeChips() {
  const fx = getFx(), color = getColor();
  document.querySelectorAll('[data-fx-opt]').forEach(el => el.classList.toggle('active', el.getAttribute('data-fx-opt') === fx));
  document.querySelectorAll('[data-color-opt]').forEach(el => el.classList.toggle('active', el.getAttribute('data-color-opt') === color));
}
// 로드 시 마이페이지 선택 상태 동기화
document.addEventListener('DOMContentLoaded', syncThemeChips);

