// SCV NET v2 · 23-design-mypage — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== v109 디자인 리뉴얼 (표·빈 화면·로그인 그림·아이콘) ==============
// 표: 넘치는 표는 가로 스크롤 상자로 감싸고, 이력류(m-cards)는 폰 카드 목록용 칸 이름을 붙임
function labelCardTable(tbl) {
  const ths = [...tbl.querySelectorAll('thead th')].map(th => th.textContent.trim());
  tbl.querySelectorAll('tbody tr').forEach(tr => {
    let i = 0;
    [...tr.children].forEach(td => {
      const span = parseInt(td.getAttribute('colspan') || '1', 10);
      if (span > 1) td.classList.add('m-full');
      else td.setAttribute('data-label', ths[i] || '');
      i += span;
    });
  });
}
function enhanceTables(root) {
  (root || document).querySelectorAll('table.table').forEach(t => {
    const p = t.parentElement;
    if (!p || p.classList.contains('tbl-scroll')) return;
    const ox = getComputedStyle(p).overflowX;
    if (ox === 'visible' && !t.classList.contains('m-cards')) {
      const w = document.createElement('div'); w.className = 'tbl-scroll';
      p.insertBefore(w, t); w.appendChild(t);
    }
  });
  document.querySelectorAll('table.m-cards').forEach(t => {
    labelCardTable(t);
    if (t._labelObs) return;
    const tb = t.querySelector('tbody'); if (!tb) return;
    t._labelObs = new MutationObserver(() => labelCardTable(t));
    t._labelObs.observe(tb, { childList: true });
  });
}
// 빈 화면: 화려하게에서는 캐릭터가 함께 (그림이 없으면 글자만)
function emptyState(text, who, sub, small) {
  const img = { tino: 'mascot-tino.webp', anti: 'mascot-anti.webp', kkebi: 'mascot-kkebi.webp' }[who || 'tino'];
  return `<div class="empty-st${small ? ' sm' : ''}"><img class="es-img" src="${img}" alt="" loading="lazy" onerror="this.remove()"><div class="es-t">${text}</div>${sub ? `<div class="es-s">${sub}</div>` : ''}</div>`;
}
// 로그인 화면 계절 그림 (화려하게일 때만)
function initLoginArt() {
  const lg = document.getElementById('login');
  if (!lg || !isFancyTheme()) { if (lg) lg.classList.remove('has-art'); return; }
  const se = seasonOf(new Date());
  if (!se) return;
  const info = SEASON_INFO[se.key];
  loadSeasonArt(se.key, url => {
    document.getElementById('loginArtImg').style.backgroundImage = `url("${url}")`;
    document.getElementById('loginChip').textContent = `${info.icon} ${info.label} 테마`;
    const hi = { spring: '봄바람처럼 상쾌한 하루 보내요!', summer: '오늘도 시원하게 시작해요!', autumn: '오늘도 반가워요! 단풍처럼 알찬 하루', winter: '추운 날씨, 따뜻하게 시작해요!' }[se.key];
    document.getElementById('loginSay').textContent = `${info.who}: ${hi}`;
    lg.classList.add('has-art');
  });
}
// 메뉴·하단 탭·KPI·알림 아이콘을 선 아이콘으로 (윈도우·아이폰 모양 차이 없음)
const UI_ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
  notice: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01"/>',
  leave: '<path d="M12 3a9 9 0 0 1 9 9H3a9 9 0 0 1 9-9z"/><path d="M12 12v7a2 2 0 0 0 4 0"/>',
  check: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8 12 3 3 5-6"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
  clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M9 10h6M9 14h6M9 18h3"/>',
  alert: '<path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14a6 6 0 0 1 3.5 6"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.8 7L4 20.5l1.5-4.6A8 8 0 1 1 21 12z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  settings: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
};
const EMOJI_TO_ICON = { '🏠': 'home', '📢': 'notice', '⏰': 'clock', '📅': 'calendar', '🏖️': 'leave', '🏖': 'leave', '✅': 'check', '💳': 'card', '📋': 'clipboard', '🚨': 'alert', '📁': 'folder', '👥': 'users', '💬': 'chat', '👤': 'user', '⚙️': 'settings', '⚙': 'settings', '🔔': 'bell' };
function uiIcon(name) {
  return `<svg class="ui-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${UI_ICONS[name]}</svg>`;
}
function applyUiIcons() {
  document.querySelectorAll('.nav-icon, .mobile-tabbar .tab .ti, .kpi-icon').forEach(el => {
    if (el.dataset.ic) return;
    const key = EMOJI_TO_ICON[el.textContent.trim()];
    if (!key) return;
    el.dataset.ic = key; el.innerHTML = uiIcon(key);
  });
  const bell = document.querySelector('.topbar-action[title="알림"]');
  if (bell && !bell.dataset.ic) {
    const tn = [...bell.childNodes].find(n => n.nodeType === 3 && n.textContent.trim() === '🔔');
    if (tn) { const w = document.createElement('span'); w.innerHTML = uiIcon('bell'); bell.replaceChild(w.firstChild, tn); bell.dataset.ic = 'bell'; }
  }
}
try { applyUiIcons(); enhanceTables(); } catch (e) { console.warn('아이콘·표 정리 실패:', e); }
// 하단 탭은 스크립트보다 뒤에 있어서 문서가 다 읽힌 뒤 한 번 더
document.addEventListener('DOMContentLoaded', () => { try { applyUiIcons(); enhanceTables(); } catch (e) {} });
// renderHome 재정의 - 카테고리 색상 + 시간대별 인사말 갱신
function renderHome() {
  const hn = document.getElementById('homeNotices');
  hn.innerHTML = NOTICES.length ? NOTICES.slice(0, 3).map(n => `
    <div class="list-item" onclick="openNotice(${n.id})">
      <div style="flex:1;min-width:0">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:2px">
          ${n.important ? '<span class="badge badge-orange">중요</span>' : `<span class="badge ${CAT_BADGE[n.cat] || 'badge-gray'}">${esc(n.cat)}</span>`}
          <span style="font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(n.title)}</span>
        </div>
        <div style="font-size:11px;color:var(--text-faint)">${n.date} · ${n.author}</div>
      </div>
    </div>`).join('') : emptyState('등록된 공지가 없습니다', 'kkebi', '', true);

  // 신규 공지 KPI - 최근 7일 이내 공지 수
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const newNoticeCount = NOTICES.filter(n => n.date && new Date(n.date) >= sevenDaysAgo).length;
  const newNoticeEl = document.getElementById('homeNewNoticeCount');
  if (newNoticeEl) newNoticeEl.textContent = newNoticeCount;

  // 생일 배너 - 본인 + 다른 직원
  renderBirthdayBanner();
  renderHomeTodos().catch(e => console.warn('오늘 할 일 로드 실패:', e));

  const nowD = new Date();
  const todayKey = `${nowD.getFullYear()}-${padN(nowD.getMonth()+1)}-${padN(nowD.getDate())}`;
  const todaySch = SCHEDULES.filter(s => s.date === todayKey);
  const hs = document.getElementById('homeSchedule');
  if (todaySch.length === 0) {
    hs.innerHTML = emptyState('오늘 등록된 일정이 없습니다', 'tino', '', true);
  } else {
    hs.innerHTML = todaySch.map(s => `
      <div class="list-item" onclick="openScheduleDetail(${s.id})" style="cursor:pointer">
        <div class="cal-event ${s.type}" style="font-size:11px;padding:4px 10px;margin-top:0;width:auto;flex:0 0 auto">${schTypeIcon(s.type)}</div>
        <div style="font-size:13px;font-weight:600;flex:1;min-width:0">${esc(s.title)}</div>
      </div>`).join('');
  }

  const ha = document.getElementById('homeApprovals');
  ha.innerHTML = INBOX_APPROVALS.map(a => approvalRowHtml(a, 'inbox')).join('');

  // 시간대별 인사말 갱신 (홈 렌더 시마다)
  const greetEl = document.getElementById('greeting');
  if (greetEl && S.user) {
    greetEl.textContent = `${getGreeting()}, ${S.user.name} 님`;
  }
  // 홈 히어로(계절 그림·말풍선·출퇴근 도장) + KPI 숫자 연출
  try { renderHero(); } catch (e) { console.warn('히어로 렌더 실패:', e); }
  scheduleKpiAnim();
  // 관리자 현황판 (비동기)
  renderAdminDashboard().catch(e => console.warn('현황판 로드 실패:', e));
}

// ============== 👤 마이페이지 개인 대시보드 ==============
async function renderMyDashboard() {
  if (!S.user) return;
  const p = n => String(n).padStart(2, '0');
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth() + 1;
  const eom = new Date(y, m, 0).getDate();
  const monthStart = `${y}-${p(m)}-01`;
  const monthEnd = `${y}-${p(m)}-${p(eom)}`;

  const lbl = document.getElementById('myDashMonthLabel');
  if (lbl) lbl.textContent = `${m}월 근무`;

  // 이번 달 근태
  const { data: monthAtt } = await sb.from('attendance')
    .select('att_type, work_minutes, is_late')
    .eq('user_id', S.user.uid)
    .gte('work_date', monthStart).lte('work_date', monthEnd);
  const workDays = (monthAtt || []).filter(a => a.att_type === '근무').length;
  const totalMin = (monthAtt || []).reduce((s, a) => s + (a.att_type === '근무' ? (a.work_minutes || 0) : 0), 0);
  const lateCnt = (monthAtt || []).filter(a => a.is_late).length;
  const totalH = Math.round(totalMin / 6) / 10;
  const avgH = workDays > 0 ? Math.round(totalMin / workDays / 6) / 10 : 0;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('myDashWorkDays', workDays);
  setTxt('myDashWorkHours', `총 ${totalH}h`);
  setTxt('myDashLate', lateCnt);
  setTxt('myDashAvgHours', `평균 ${avgH}h/일`);

  // 연차 (연차 탭과 동일 기준: 승인된 휴가 결재)
  const leaveUsage = computeMyLeaveUsage();
  const _monthlyMode = isMonthlyLeaveUser(S.user.hireDate);
  const used = _monthlyMode ? leaveUsage.monthly : leaveUsage.annual;
  const total = _monthlyMode
    ? monthlyLeaveGranted(S.user.hireDate)
    : ((S.user.annualLeaveDays != null) ? S.user.annualLeaveDays : ANNUAL_LEAVE_TOTAL);
  setTxt('myDashLeaveLeft', Math.max(0, total - used));
  setTxt('myDashLeaveUsed', `${used}일 사용 / ${total}일` + (_monthlyMode ? ' (월차)' : ''));

  // 연차 사용 내역 리스트 (최근 8건)
  const leaveList = document.getElementById('myDashLeaveList');
  if (leaveList) {
    const items = leaveUsage.items;
    if (items.length === 0) {
      leaveList.innerHTML = emptyState('사용한 연차가 없습니다', 'tino', '', true);
    } else {
      leaveList.innerHTML = items.slice(0, 8).map(l => {
        const period = (!l.end || l.start === l.end) ? (l.start || '-') : `${l.start} ~ ${l.end}`;
        return `<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--border)">
          <span>${esc(period)}</span>
          <span style="color:var(--accent);font-weight:600">${esc(l.type)} ${l.days}일</span>
        </div>`;
      }).join('') + (items.length > 8 ? `<div style="text-align:center;color:var(--text-dim);padding-top:8px;font-size:12px">외 ${items.length - 8}건</div>` : '');
    }
  }

  // 내 결재 진행 현황
  const { data: myApvs } = await sb.from('approvals')
    .select('id, doc_no, type, title, status, current_step, total_steps, submitted_at')
    .eq('requester_id', S.user.uid)
    .order('submitted_at', { ascending: false })
    .limit(30);
  const pending = (myApvs || []).filter(a => a.status === 'pending').length;
  setTxt('myDashPendingApv', pending);

  const apvList = document.getElementById('myDashApvList');
  if (apvList) {
    const recent = (myApvs || []).slice(0, 6);
    if (recent.length === 0) {
      apvList.innerHTML = emptyState('올린 결재가 없습니다', 'anti', '', true);
    } else {
      const stBadge = { pending: '<span style="color:#d97706;font-weight:600">진행중</span>', approved: '<span style="color:var(--success);font-weight:600">승인</span>', rejected: '<span style="color:#dc2626;font-weight:600">반려</span>' };
      apvList.innerHTML = recent.map(a => {
        const step = a.status === 'pending' ? ` (${a.current_step}/${a.total_steps})` : '';
        return `<div onclick="openApprovalById(${a.id})" style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--border);cursor:pointer">
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:65%">${(a.type||'').replace(/</g,'&lt;')} · ${(a.title||'').replace(/</g,'&lt;')}</span>
          <span style="font-size:12px">${stBadge[a.status] || a.status}${step}</span>
        </div>`;
      }).join('');
    }
  }
}

