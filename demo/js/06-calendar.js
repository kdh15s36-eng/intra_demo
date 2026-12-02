// SCV NET v2 · 06-calendar — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 캘린더 ==============
// 동료 휴가(승인분): 결재 문서는 본인·결재선만 볼 수 있으므로
// leave_calendar 함수로 '이름·직급·휴가 종류·날짜'만 받아 표시 (병가는 동료에게 '휴가'로 표시됨)
let CAL_LEAVES = [];
let _calLeaveDataKey = '';     // CAL_LEAVES 가 어느 달 데이터인지 (YYYY-M)
let _calLeaveFresh = false;    // 결재 변경 후 다시 받아야 하면 false
let _calLeaveLoading = '';
let _calLeaveRpcMissing = false; // leave_calendar.sql 미실행 → 기존 방식(내가 볼 수 있는 결재)만
function calLeaveRangeKey() { return `${S.calYear}-${S.calMonth}`; }
function invalidateCalendarLeaves() { _calLeaveFresh = false; if (typeof _todayLeave !== 'undefined') _todayLeave.key = ''; }
async function loadCalendarLeaves() {
  if (_calLeaveRpcMissing || !S.user) return false;
  const key = calLeaveRangeKey();
  if ((_calLeaveDataKey === key && _calLeaveFresh) || _calLeaveLoading === key) return false;
  _calLeaveLoading = key;
  // 달력에 보이는 6주(앞뒤 달 일부 포함) 범위
  const from = new Date(S.calYear, S.calMonth - 1, 1); from.setDate(from.getDate() - 7);
  const to = new Date(S.calYear, S.calMonth, 0); to.setDate(to.getDate() + 14);
  const dk = d => `${d.getFullYear()}-${padN(d.getMonth() + 1)}-${padN(d.getDate())}`;
  try {
    const { data, error } = await sb.rpc('leave_calendar', { p_from: dk(from), p_to: dk(to) });
    if (error) {
      if (error.code === 'PGRST202' || error.code === '42883' || /leave_calendar/.test(error.message || '')) {
        _calLeaveRpcMissing = true;   // 함수 없음 → 조용히 기존 방식 유지
      }
      console.warn('동료 휴가 조회 실패:', error.message);
      return false;
    }
    if (_calLeaveLoading !== key) return false;   // 그 사이 다른 달로 이동함
    CAL_LEAVES = data || [];
    _calLeaveDataKey = key;
    _calLeaveFresh = true;
    return true;
  } catch (e) {
    console.warn('동료 휴가 조회 실패:', e);
    return false;
  } finally {
    if (_calLeaveLoading === key) _calLeaveLoading = '';
  }
}

// 승인된 휴가를 날짜별로 정리 → 캘린더 표시용
// 반환: { '2026-08-03': [{name:'김동현', position:'대리', type:'연차'}, ...] }
function buildLeaveCalendarMap() {
  const map = {};
  const seen = new Set();   // 중복 결재 id 제거
  const add = (id, start, end, name, position, kind) => {
    if (!start || seen.has(id)) return;
    seen.add(id);
    // start~end 각 날짜에 기입 (반차/특별휴가 등도 해당 기간에)
    const sd = new Date(start), ed = new Date(end || start);
    if (isNaN(sd) || isNaN(ed)) return;
    let guard = 0;
    for (let d = new Date(sd); d <= ed && guard < 400; d.setDate(d.getDate() + 1), guard++) {
      const key = `${d.getFullYear()}-${padN(d.getMonth() + 1)}-${padN(d.getDate())}`;
      (map[key] = map[key] || []).push({ name, position, type: kind || '연차' });
    }
  };
  // 1) 동료 포함 전체 승인 휴가 (leave_calendar)
  if (_calLeaveDataKey === calLeaveRangeKey()) {
    // 방금 취소·반려된 걸 알고 있는 건은 다시 받기 전이라도 바로 제외
    const notApproved = new Set([...MY_REQUESTS, ...DONE_APPROVALS]
      .filter(a => a.type === 'leave' && a.status !== 'approved').map(a => a.id));
    CAL_LEAVES.filter(r => !notApproved.has(r.approval_id)).forEach(r => add(r.approval_id, r.start_date, r.end_date, r.emp_name || '', r.emp_position || '', r.leave_kind));
  }
  // 2) 내가 볼 수 있는 결재 (함수 미설치 시 + 방금 승인된 건 즉시 반영)
  [...MY_REQUESTS, ...DONE_APPROVALS]
    .filter(a => a.type === 'leave' && a.status === 'approved')
    .forEach(a => {
      const fd = a.formData || {};
      const emp = EMPLOYEES.find(e => e.uid === a.requesterUid);
      add(a.id, fd.start || '', fd.end || fd.start || '',
        a.requester || (emp ? emp.name : ''), emp ? (emp.position || '') : '', fd.type || '연차');
    });
  return map;
}

function renderCalendar() {
  document.getElementById('calTitle').textContent = `${S.calYear}년 ${S.calMonth}월`;
  // 이 달 동료 휴가를 아직 안 받았으면 받아온 뒤 다시 그림 (지금은 있는 데이터로 먼저 표시)
  if (S.user && !_calLeaveRpcMissing && !(_calLeaveDataKey === calLeaveRangeKey() && _calLeaveFresh)) {
    loadCalendarLeaves().then(ok => { if (ok) renderCalendar(); });
  }
  const first = new Date(S.calYear, S.calMonth - 1, 1);
  const last = new Date(S.calYear, S.calMonth, 0);
  const startDay = first.getDay();
  const daysInMonth = last.getDate();
  const prevDays = new Date(S.calYear, S.calMonth - 1, 0).getDate();
  const todayD = new Date();
  const leaveMap = buildLeaveCalendarMap();
  let html = '';
  ['일','월','화','수','목','금','토'].forEach((n, i) => {
    html += `<div class="cal-day-name ${i===0?'sun':i===6?'sat':''}">${n}</div>`;
  });
  for (let i = 0; i < 42; i++) {
    let day, isOther = false, dt;
    if (i < startDay) { day = prevDays - startDay + i + 1; isOther = true; dt = new Date(S.calYear, S.calMonth - 2, day); }
    else if (i >= startDay + daysInMonth) { day = i - startDay - daysInMonth + 1; isOther = true; dt = new Date(S.calYear, S.calMonth, day); }
    else { day = i - startDay + 1; dt = new Date(S.calYear, S.calMonth - 1, day); }
    const dayOfWeek = dt.getDay();
    const isToday = !isOther && dt.toDateString() === todayD.toDateString();
    const cellKey = `${dt.getFullYear()}-${padN(dt.getMonth()+1)}-${padN(dt.getDate())}`;
    const events = SCHEDULES.filter(s => s.date === cellKey);
    const leaves = leaveMap[cellKey] || [];
    const holiday = HOLIDAYS[cellKey];
    const isHoliday = !!holiday;
    const numClass = isHoliday ? 'holiday' : (dayOfWeek === 0 ? 'sun' : dayOfWeek === 6 ? 'sat' : '');
    // 일정 표시 개수 제한 (공휴일 있으면 줄임)
    const evtLimit = isHoliday ? 1 : 2;
    const leaveLimit = 3;
    const shownLeaves = leaves.slice(0, leaveLimit);
    const leaveHtml = shownLeaves.map(lv => {
      const label = `[${lv.type}] ${lv.name}${lv.position ? ' ' + lv.position : ''}`;
      return `<div class="cal-leave" title="${esc(label)}">${esc(label)}</div>`;
    }).join('');
    const moreLeaves = leaves.length > leaveLimit ? `<div style="font-size:10px;color:var(--text-faint);margin-top:1px">휴가 +${leaves.length - leaveLimit}</div>` : '';
    html += `<div class="cal-day ${isOther?'other':''} ${isToday?'today':''} ${isHoliday?'holiday':''}">
      <div class="cal-day-num ${numClass}">${day}</div>
      ${holiday ? `<div class="cal-holiday-label" title="${holiday}">${holiday}</div>` : ''}
      ${events.slice(0, evtLimit).map(e => `<div class="cal-event ${e.type}" title="${esc(e.title)}" onclick="openScheduleDetail(${e.id})">${esc(e.title)}</div>`).join('')}
      ${events.length > evtLimit ? `<div style="font-size:10px;color:var(--text-faint);margin-top:2px">일정 +${events.length - evtLimit}</div>` : ''}
      ${leaveHtml}
      ${moreLeaves}
    </div>`;
  }
  document.getElementById('calendarBody').innerHTML = html;
}
function changeMonth(d) {
  S.calMonth += d;
  if (S.calMonth > 12) { S.calMonth = 1; S.calYear++; }
  if (S.calMonth < 1) { S.calMonth = 12; S.calYear--; }
  renderCalendar();
}

// ============== 공휴일 ==============
// 한국 법정 공휴일 (DB 미로드 시 폴백용 - 정확한 데이터는 DB의 holidays 테이블 사용)
const HOLIDAYS_FALLBACK = {
  '2026-01-01': '신정',
  '2026-02-16': '설날 연휴', '2026-02-17': '설날', '2026-02-18': '설날 연휴',
  '2026-03-01': '삼일절', '2026-03-02': '대체공휴일',
  '2026-05-05': '어린이날',
  '2026-05-24': '부처님오신날', '2026-05-25': '대체공휴일',
  '2026-06-03': '지방선거',
  '2026-06-06': '현충일',
  '2026-08-15': '광복절', '2026-08-17': '대체공휴일',
  '2026-09-24': '추석 연휴', '2026-09-25': '추석', '2026-09-26': '추석 연휴',
  '2026-10-03': '개천절', '2026-10-05': '대체공휴일',
  '2026-10-09': '한글날',
  '2026-12-25': '성탄절',
};
const HOLIDAYS = Object.assign({}, HOLIDAYS_FALLBACK); // 키=날짜, 값=공휴일 이름

async function loadHolidays() {
  const { data, error } = await sb.from('holidays').select('date, name, is_substitute').order('date');
  if (error) { console.warn('공휴일 로드 실패 (폴백 사용):', error); return; }
  // DB 값으로 폴백 위에 덮어쓰기
  (data || []).forEach(h => { HOLIDAYS[h.date] = h.name; });
}

// ============== 월간 일정 (Supabase) ==============
async function loadMonthlySchedules() {
  const { data, error } = await sb
    .from('monthly_schedules')
    .select('id, schedule_date, type, title, description')
    .order('schedule_date', { ascending: true });
  if (error) { console.error('월간 일정 로드 실패:', error); return; }
  SCHEDULES.length = 0;
  data.forEach(r => SCHEDULES.push({
    id: r.id,
    date: r.schedule_date,
    type: r.type,
    title: r.title,
    description: r.description || '',
  }));
}

async function submitSchedule() {
  const title = document.getElementById('schTitle').value.trim();
  const date = document.getElementById('schDate').value;
  const type = document.getElementById('schType').value;
  const desc = document.getElementById('schDesc').value.trim();
  if (!title || !date) { toast('제목과 날짜를 입력해주세요', true); return; }
  if (!S.user) { toast('로그인이 필요합니다', true); return; }

  const { data, error } = await sb.from('monthly_schedules').insert({
    schedule_date: date,
    type,
    title,
    description: desc || null,
    created_by: S.user.uid,
  }).select('id, schedule_date, type, title, description').single();

  if (error) {
    console.error('일정 등록 실패:', error);
    if (error.code === '42501' || (error.message && error.message.toLowerCase().includes('policy'))) {
      toast('일정 등록 권한이 없습니다 (관리자/팀장만 가능)', true);
    } else {
      toast('일정 등록 실패: ' + error.message, true);
    }
    return;
  }

  SCHEDULES.push({
    id: data.id, date: data.schedule_date, type: data.type,
    title: data.title, description: data.description || '',
  });
  // 입력 필드 초기화
  document.getElementById('schTitle').value = '';
  document.getElementById('schDate').value = '';
  document.getElementById('schDesc').value = '';
  closeModal('scheduleModal');
  renderCalendar();
  renderHome();
  toast('✓ 일정이 등록되었습니다');
}

// 캘린더 일정 클릭 → 상세 보기 + (권한자) 삭제
let currentScheduleId = null;
function openScheduleDetail(id) {
  const s = SCHEDULES.find(x => x.id === id);
  if (!s) return;
  currentScheduleId = id;
  document.getElementById('schDetailTitle').textContent = s.title;
  document.getElementById('schDetailBody').innerHTML = `
    <div style="display:flex;flex-direction:column;gap:10px;font-size:13px">
      <div><span style="color:var(--text-dim);width:60px;display:inline-block">분류</span> <span class="cal-event ${s.type}" style="font-size:11px;padding:3px 9px">${schTypeIcon(s.type)}</span></div>
      <div><span style="color:var(--text-dim);width:60px;display:inline-block">날짜</span> ${s.date}</div>
      ${s.description
        ? `<div style="margin-top:6px;padding:12px;background:var(--bg-2);border-radius:8px"><div style="color:var(--text-dim);font-size:12px;margin-bottom:4px">📝 상세 내용</div><div style="line-height:1.6">${s.description.replace(/\n/g, '<br>')}</div></div>`
        : '<div style="margin-top:6px;color:var(--text-faint);font-size:12px">상세 내용이 없습니다</div>'}
    </div>`;
  const canDelete = S.user && (S.user.role === 'ADMIN' || S.user.role === 'HR' || S.user.isLead);
  document.getElementById('schDetailFooter').innerHTML = `
    <button class="btn btn-secondary" onclick="closeModal('scheduleDetailModal')">닫기</button>
    ${canDelete ? `<button class="btn btn-danger" onclick="deleteScheduleFromModal()">🗑️ 삭제</button>` : ''}`;
  openModal('scheduleDetailModal');
}

function deleteScheduleFromModal() {
  if (currentScheduleId == null) return;
  const id = currentScheduleId;
  closeModal('scheduleDetailModal');
  deleteSchedule(id);
}

async function deleteSchedule(id) {
  const s = SCHEDULES.find(x => x.id === id);
  if (!s) return;
  const { error } = await sb.from('monthly_schedules').delete().eq('id', id);
  if (error) {
    console.error('일정 삭제 실패:', error);
    if (error.code === '42501' || (error.message && error.message.toLowerCase().includes('policy'))) {
      toast('일정 삭제 권한이 없습니다', true);
    } else {
      toast('일정 삭제 실패: ' + error.message, true);
    }
    return;
  }
  const idx = SCHEDULES.findIndex(x => x.id === id);
  if (idx >= 0) SCHEDULES.splice(idx, 1);
  renderCalendar();
  renderHome();
  toast('✓ 일정이 삭제되었습니다');
}

