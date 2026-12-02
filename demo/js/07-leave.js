// SCV NET v2 · 07-leave — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 연차 (결재 휴가신청서 기반 조회) ==============
const ANNUAL_LEAVE_TOTAL = 15; // 2026년 전 직원 연차 15일

// 연차 사용 집계 (연차 탭 기준: 승인된 휴가 결재 · 반차 0.5일 · 병가/경조사/특별휴가는 연차 미차감)
// 근속 개월 수 (입사일 기준)
function tenureMonths(hireDate) {
  if (!hireDate) return 999;
  const h = new Date(hireDate); if (isNaN(h)) return 999;
  const now = new Date();
  return (now.getFullYear() - h.getFullYear()) * 12 + (now.getMonth() - h.getMonth()) - (now.getDate() < h.getDate() ? 1 : 0);
}
// 입사 1년 미만 = 월차 제도 대상 (연차 대신 매월 1개씩 부여)
function isMonthlyLeaveUser(hireDate) {
  return tenureMonths(hireDate) < 12;
}
// 월차 부여 개수 = 근속 개월 수(최대 11) — 1년 되면 연차로 전환
function monthlyLeaveGranted(hireDate) {
  return Math.min(Math.max(tenureMonths(hireDate), 0), 11);
}

// 연차 집계 연도 기준 — 연차관리대장과 동일:
// 휴가 기간이 해당 연도에 하루라도 걸치면 그 해 사용으로 집계 (시작일 없는 건 제외)
function leaveCountsInYear(fd, y) {
  const s = String((fd && fd.start) || '');
  if (!/^\d{4}-/.test(s)) return false;
  const e = String((fd.end || fd.start) || '');
  const sy = parseInt(s.slice(0, 4), 10);
  const ey = /^\d{4}-/.test(e) ? parseInt(e.slice(0, 4), 10) : sy;
  return sy <= y && ey >= y;
}

function computeMyLeaveUsage() {
  const r = { annual: 0, sick: 0, family: 0, special: 0, monthly: 0, items: [] };
  if (!S.user) return r;
  const thisYear = new Date().getFullYear();
  const mine = [...MY_REQUESTS, ...DONE_APPROVALS]
    .filter(a => a.type === 'leave' && a.requesterUid === S.user.uid && a.status === 'approved');
  // 입사 1주년 전에 쓴 연차·반차는 월차에서 차감 (월차 대상자가 '연차'·'반차'로 신청해도 잔여가 줄도록)
  const hd = String(S.user.hireDate || '');
  const anniv = /^\d{4}-\d{2}-\d{2}/.test(hd) ? `${parseInt(hd.slice(0, 4), 10) + 1}${hd.slice(4, 10)}` : '';
  const seen = new Set();
  mine.forEach(a => {
    if (seen.has(a.id)) return;
    seen.add(a.id);
    const fd = a.formData || {};
    const t = fd.type || '';
    let d = parseFloat(fd.days);
    if (isNaN(d)) d = t.includes('반차') ? 0.5 : 1;
    r.items.push({ type: t || '연차', days: d, start: fd.start || '', end: fd.end || fd.start || '' });
    if (t === '월차') { r.monthly += d; return; }   // 월차는 입사 후 누적 (연도 무관)
    const annualKind = !t || t === '연차' || t.includes('반차');
    if (annualKind && anniv && fd.start && String(fd.start) < anniv) { r.monthly += d; return; }
    if (!leaveCountsInYear(fd, thisYear)) return;  // 연차·병가 등은 올해 사용분만
    if (t === '병가') r.sick += d;
    else if (t === '경조사') r.family += d;
    else if (t === '특별휴가') r.special += d; // 특별휴가는 연차 차감 안 함
    else r.annual += d;                          // 연차 · 반차
  });
  r.items.sort((a, b) => String(b.start).localeCompare(String(a.start)));
  return r;
}

function renderLeave() {
  if (!S.user) return;
  // 본인이 기안한 휴가신청서 (진행중 + 완료)
  const mine = [...MY_REQUESTS, ...DONE_APPROVALS]
    .filter(a => a.type === 'leave' && a.requesterUid === S.user.uid);
  // 이력 테이블
  const tbody = document.getElementById('leaveList');
  if (tbody) {
    if (mine.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="m-full">${emptyState('휴가 신청 내역이 없습니다', 'tino', '휴가 신청은 결재 메뉴에서 할 수 있어요')}</td></tr>`;
    } else {
      tbody.innerHTML = mine.map(a => {
        const fd = a.formData || {};
        const period = fd.start ? ((!fd.end || fd.start === fd.end) ? fd.start : `${fd.start} ~ ${fd.end}`) : '-';
        const statusBadge = a.status === 'approved' ? '<span class="badge badge-green">승인</span>'
          : a.status === 'rejected' ? '<span class="badge badge-red">반려</span>'
          : a.status === 'cancelled' ? '<span class="badge badge-gray">취소됨</span>'
          : '<span class="badge badge-yellow">진행중</span>';
        return `<tr>
          <td>${fd.type || '-'}</td>
          <td class="num">${period}</td>
          <td class="num">${fd.days || '-'}</td>
          <td style="color:var(--text-dim)">${esc(fd.reason || '-')}</td>
          <td>${statusBadge}</td>
        </tr>`;
      }).join('');
    }
  }
  // 사용량 집계 (승인 완료된 건만) — 마이페이지와 동일한 공용 계산 사용
  const _usage = computeMyLeaveUsage();
  const annualUsed = _usage.annual, sickUsed = _usage.sick, familyUsed = _usage.family, specialUsed = _usage.special;
  // 입사 1년 미만은 월차 제도 (연차 대신 매월 1개 부여)
  const monthlyMode = isMonthlyLeaveUser(S.user.hireDate);
  const total = monthlyMode
    ? monthlyLeaveGranted(S.user.hireDate)
    : ((S.user.annualLeaveDays != null) ? S.user.annualLeaveDays : ANNUAL_LEAVE_TOTAL);
  const used = monthlyMode ? _usage.monthly : annualUsed;
  const left = Math.max(0, total - used);
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('leaveAnnualLeft', left);
  setTxt('leaveAnnualTotal', total);
  setTxt('leaveAnnualUsed', used);
  // 월차 대상자 안내 라벨
  const leaveTitleEl = document.getElementById('leaveKindLabel');
  if (leaveTitleEl) leaveTitleEl.textContent = monthlyMode ? '월차 (입사 1년 미만)' : '연차';
  const bar = document.getElementById('leaveAnnualBar');
  if (bar) bar.style.width = (total > 0 ? Math.min(100, used / total * 100) : 0) + '%';
  const sick = document.getElementById('leaveSickUsed');
  if (sick) sick.innerHTML = sickUsed + '<span style="font-size:14px;color:var(--text-dim)">일</span>';
  const fam = document.getElementById('leaveFamilyUsed');
  if (fam) fam.innerHTML = familyUsed + '<span style="font-size:14px;color:var(--text-dim)">일</span>';
  const spec = document.getElementById('leaveSpecialUsed');
  if (spec) spec.innerHTML = specialUsed + '<span style="font-size:14px;color:var(--text-dim)">일</span>';
  // 홈 화면 잔여 연차 KPI 동기화
  setTxt('homeAnnualLeft', left);
  setTxt('homeAnnualTotal', total);
  const homeSub = document.getElementById('homeAnnualSub');
  if (homeSub) {
    const pending = mine.filter(a => a.status === 'pending').length;
    homeSub.textContent = `${annualUsed}일 사용` + (pending ? ` · ${pending}건 결재 중` : '');
  }
  scheduleKpiAnim();
}

// 휴가 신청 → 결재(휴가신청서)로 이동
function goLeaveRequest() {
  navigate('approval');
  document.querySelectorAll('#approvalTabs .tab').forEach(x => x.classList.toggle('active', x.dataset.tab === 'new'));
  document.querySelectorAll('.tabpanel').forEach(p => p.style.display = 'none');
  document.getElementById('tab-new').style.display = 'block';
  selectTemplate('leave');
}

