// SCV NET v2 · 05-weekly-attendance — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 주간 근태 ==============
let _weekAtndOffset = 0; // 0 = 이번 주, -1 = 지난 주, +1 = 다음 주

function moveWeekAtnd(delta) {
  _weekAtndOffset += delta;
  renderWeekAtnd();
}

function resetWeekAtnd() {
  _weekAtndOffset = 0;
  renderWeekAtnd();
}

async function renderWeekAtnd() {
  const tbody = document.getElementById('weekAtnd');
  if (!tbody || !S.user) return;

  // 기준 주의 월~일 (offset 적용)
  const now = new Date();
  const dow = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() + (dow === 0 ? -6 : 1 - dow) + (_weekAtndOffset * 7));
  const week = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    week.push(d);
  }
  const startKey = dKey(week[0].getFullYear(), week[0].getMonth() + 1, week[0].getDate());
  const endKey = dKey(week[6].getFullYear(), week[6].getMonth() + 1, week[6].getDate());

  // 기간 배지 갱신
  const rangeBadge = document.getElementById('weekAtndRange');
  if (rangeBadge) {
    let label = `${week[0].getMonth() + 1}월 ${week[0].getDate()}일 ~ ${week[6].getMonth() + 1}월 ${week[6].getDate()}일`;
    if (_weekAtndOffset === 0) label = '이번 주 · ' + label;
    else if (_weekAtndOffset === -1) label = '지난 주 · ' + label;
    else if (_weekAtndOffset === 1) label = '다음 주 · ' + label;
    else if (_weekAtndOffset < 0) label = `${Math.abs(_weekAtndOffset)}주 전 · ` + label;
    else label = `${_weekAtndOffset}주 후 · ` + label;
    rangeBadge.textContent = label;
  }
  // 오늘 버튼: offset이 0이 아닐 때만 표시
  const todayBtn = document.getElementById('weekAtndToday');
  if (todayBtn) todayBtn.style.display = (_weekAtndOffset !== 0) ? '' : 'none';

  // 본인 해당 주 출퇴근 조회
  const { data, error } = await sb
    .from('attendance')
    .select('work_date, check_in_at, check_out_at, work_minutes, att_type')
    .eq('user_id', S.user.uid)
    .gte('work_date', startKey)
    .lte('work_date', endKey);

  const byDate = {};
  if (!error && data) data.forEach(r => { byDate[r.work_date] = r; });

  const dayKR = ['일', '월', '화', '수', '목', '금', '토'];
  const todayKey = dKey(now.getFullYear(), now.getMonth() + 1, now.getDate());

  // 최신(오늘에 가까운)이 위로 오도록 역순 (일→월)
  const rows = week.slice().reverse().map(d => {
    const key = dKey(d.getFullYear(), d.getMonth() + 1, d.getDate());
    const mmdd = `${padN(d.getMonth() + 1)}-${padN(d.getDate())}`;
    const wd = d.getDay();
    const dowCls = wd === 0 ? 'style="color:#dc2626"' : wd === 6 ? 'style="color:#2563eb"' : '';
    const r = byDate[key];
    const isHoliday = HOLIDAYS_KR[key];
    const isFuture = key > todayKey;
    const isToday = key === todayKey;

    let inT = '-', outT = '-', workT = '-', badge = '';

    if (r && (r.att_type === '휴가' || r.att_type === '반차' || r.att_type === '병가')) {
      badge = `<span class="badge badge-yellow">${r.att_type}</span>`;
    } else if (r && r.att_type === '휴무' && !r.check_in_at) {
      badge = '<span class="badge badge-gray">휴무(D.O)</span>';
    } else if (r && r.check_in_at) {
      // 출근 기록이 있으면 주말·공휴일이어도 출근 기록을 우선 표시
      inT = isoToHM(r.check_in_at) || '-';
      if (r.check_out_at) {
        outT = isoToHM(r.check_out_at) || '-';
        const wm = r.work_minutes || 0;
        workT = `${Math.floor(wm / 60)}시간 ${wm % 60}분`;
        badge = '<span class="badge badge-green">정상</span>';
      } else {
        workT = '진행중';
        badge = '<span class="badge badge-yellow">근무중</span>';
      }
    } else if (isHoliday) {
      badge = `<span class="badge badge-blue">${isHoliday}</span>`;
    } else if (isFuture) {
      badge = '<span class="badge badge-gray">예정</span>';
    } else {
      badge = '<span class="badge badge-gray">기록없음</span>';
    }

    const todayMark = isToday ? ' style="background:var(--accent-soft)"' : '';
    return `<tr${todayMark}><td class="num">${mmdd}</td><td ${dowCls}>${dayKR[wd]}</td><td class="num">${inT}</td><td class="num">${outT}</td><td class="num">${workT}</td><td>${badge}</td></tr>`;
  }).join('');

  tbody.innerHTML = rows;
}

// 부서별 현황 (관리자 페이지) - 오늘 기준
async function renderDeptStatus() {
  const tbody = document.getElementById('deptStatusBody');
  if (!tbody || !EMPLOYEES.length) return;

  const now = new Date();
  const todayKey = dKey(now.getFullYear(), now.getMonth() + 1, now.getDate());

  // 오늘 전체 직원 출퇴근 조회
  const { data, error } = await sb
    .from('attendance')
    .select('user_id, check_in_at, att_type')
    .eq('work_date', todayKey);

  const attByUid = {};
  if (!error && data) data.forEach(r => { attByUid[r.user_id] = r; });

  let html = '';
  getAllDepts().forEach(dept => {
    const members = EMPLOYEES.filter(e => e.dept === dept);
    if (!members.length) return;
    let checkedIn = 0, onLeave = 0;
    members.forEach(m => {
      const r = attByUid[m.uid];
      if (!r) return;
      if (r.att_type === '휴가' || r.att_type === '반차' || r.att_type === '병가') onLeave++;
      else if (r.check_in_at) checkedIn++;
    });
    const total = members.length;
    const badgeCls = checkedIn === total ? 'badge-green' : checkedIn > 0 ? 'badge-yellow' : 'badge-gray';
    html += `<tr><td>${esc(dept)}</td><td class="num">${total}</td><td><span class="badge ${badgeCls}">${checkedIn}/${total}</span></td><td class="num">${onLeave}</td></tr>`;
  });
  tbody.innerHTML = html;
  // 오늘 출근율 KPI
  let totalIn = 0, totalLeave = 0;
  EMPLOYEES.forEach(m => {
    const r = attByUid[m.uid];
    if (!r) return;
    if (r.att_type === '휴가' || r.att_type === '반차' || r.att_type === '병가') totalLeave++;
    else if (r.check_in_at) totalIn++;
  });
  const totalEmp = EMPLOYEES.length;
  const rate = totalEmp ? Math.round(totalIn / totalEmp * 100) : 0;
  const rateEl = document.getElementById('adminKpiAttRate');
  const subEl = document.getElementById('adminKpiAttSub');
  if (rateEl) rateEl.textContent = rate + '%';
  if (subEl) subEl.textContent = `출근 ${totalIn}명 · 휴가 ${totalLeave}명`;
}

// 직원 권한 관리 섹션 열기/스크롤
function openRoleSection() {
  openAdminSection('rolemgmtCard');
}

function openAdminSection(id) {
  const card = document.getElementById(id);
  if (!card) return;
  card.open = true;
  card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  // 처음 열 때 자동 로드
  if (id === 'attendanceStatsCard') loadAndRenderStats();
}

