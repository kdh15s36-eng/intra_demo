// SCV NET v2 · 11-schedule — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 주간 스케줄 ==============
S.weekOffset = 0;

function getMondayOfWeek(date) {
  const d = new Date(date);
  d.setHours(0,0,0,0);
  const day = d.getDay();
  d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day));
  return d;
}
function weekOfMonth(monday) {
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const monthFirst = new Date(sunday.getFullYear(), sunday.getMonth(), 1);
  const firstSundayOffset = (7 - monthFirst.getDay()) % 7;
  const firstSundayDate = firstSundayOffset === 0 ? 1 : firstSundayOffset + 1;
  return Math.floor((sunday.getDate() - firstSundayDate) / 7) + 1;
}
function getWeekDates() {
  const monday = getMondayOfWeek(new Date());
  monday.setDate(monday.getDate() + S.weekOffset * 7);
  return Array.from({length: 7}, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
}
function canEditSchedule(emp) {
  const u = S.user;
  if (u.role === 'ADMIN' || u.role === 'HR') return true;
  if (emp.id === u.id) return true;
  if (u.isLead && emp.dept === u.dept) return true;
  return false;
}

// 주차별 스케줄 데이터 캐시 (key: 월요일 YYYY-MM-DD, value: { empId: [day0..day6] })
const WEEKLY_DATA = {};

function getWeekKey() {
  const m = getWeekDates()[0];
  const p = n => String(n).padStart(2, '0');
  return `${m.getFullYear()}-${p(m.getMonth()+1)}-${p(m.getDate())}`;
}
function getWeekData() {
  const key = getWeekKey();
  if (!WEEKLY_DATA[key]) WEEKLY_DATA[key] = {};
  return WEEKLY_DATA[key];
}

// ===== 주간 배치 백엔드 (Supabase) =====
// 특정 주(week_start)의 전체 직원 배치를 DB에서 로드 → WEEKLY_DATA 캐시
async function fetchWeekSchedule(weekKey) {
  const { data, error } = await sb
    .from('weekly_schedules')
    .select('user_id, day_index, type, detail')
    .eq('week_start', weekKey);
  WEEKLY_DATA[weekKey] = {};
  if (error) { console.error('주간 배치 로드 실패:', error); return; }
  data.forEach(r => {
    const empId = empIdByUid(r.user_id);
    if (!empId) return;
    if (!WEEKLY_DATA[weekKey][empId]) WEEKLY_DATA[weekKey][empId] = Array(7).fill(null);
    WEEKLY_DATA[weekKey][empId][r.day_index] = { type: r.type, detail: r.detail || '' };
  });
}

// ===== 스케줄 D.O(휴무) → 근태 '휴무' 자동 연동 =====
const DO_ATT_TYPE = '휴무';
// 주 시작일(월) + 요일 인덱스 → YYYY-MM-DD
function weekCellDate(weekKey, dayIdx) {
  const [y, m, d] = weekKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d + dayIdx);
  return dKey(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
}
// isOff=true → 근태에 '휴무' 기입 / false → 이전에 자동 기입된 '휴무' 해제
// 실제 출근기록·휴가 등 다른 근태가 있으면 건드리지 않음
async function syncDayOffAttendance(uid, dateKey, isOff) {
  try {
    const { data: ex, error } = await sb.from('attendance')
      .select('id, att_type, check_in_at, holiday_type')
      .eq('user_id', uid).eq('work_date', dateKey).maybeSingle();
    if (error) { console.warn('D.O 근태 조회 실패:', error.message); return; }
    if (isOff) {
      if (!ex) {
        await sb.from('attendance').upsert(
          { user_id: uid, work_date: dateKey, att_type: DO_ATT_TYPE },
          { onConflict: 'user_id,work_date', ignoreDuplicates: true });
      } else if (!ex.check_in_at && (!ex.att_type || ex.att_type === DO_ATT_TYPE)) {
        await sb.from('attendance').update({ att_type: DO_ATT_TYPE }).eq('id', ex.id);
      }
    } else if (ex && ex.att_type === DO_ATT_TYPE && !ex.check_in_at) {
      if (ex.holiday_type) await sb.from('attendance').update({ att_type: null }).eq('id', ex.id);
      else await sb.from('attendance').delete().eq('id', ex.id);
    }
    // 근태 캐시 반영 (관리자 화면이 열려 있을 때 즉시 보이도록)
    const empId = empIdByUid(uid);
    if (empId && ATTENDANCE_DATA[empId]) {
      const c = ATTENDANCE_DATA[empId][dateKey];
      if (isOff && (!c || (!c.checkIn && (!c.type || c.type === DO_ATT_TYPE)))) {
        ATTENDANCE_DATA[empId][dateKey] = Object.assign(c || { holiday: '', checkIn: '', checkOut: '', workMin: 0, checked: 0, isLate: 0 }, { type: DO_ATT_TYPE });
      } else if (!isOff && c && c.type === DO_ATT_TYPE && !c.checkIn) {
        c.type = '';
      }
    }
  } catch (e) { console.warn('D.O 근태 연동 실패 (관리자 근태 화면에서 자동 보정됨):', e); }
}

// 관리자 근태 화면용: 해당 월의 스케줄 D.O ↔ 근태 '휴무'를 일괄 맞춤
// (직원이 RLS로 근태를 못 썼거나, 기능 도입 이전에 기입된 D.O 도 반영)
async function reconcileDayOffForMonth(year, month) {
  if (!(S.user && (S.user.role === 'ADMIN' || S.user.role === 'HR'))) return;
  try {
    const start = dKey(year, month, 1);
    const end = dKey(year, month, new Date(year, month, 0).getDate());
    const ws = new Date(year, month - 1, 1 - 6);
    const wsKey = dKey(ws.getFullYear(), ws.getMonth() + 1, ws.getDate());
    // 1) 이번 달에 걸친 D.O 셀
    const { data: offs, error: e1 } = await sb.from('weekly_schedules')
      .select('user_id, week_start, day_index').eq('type', 'off')
      .gte('week_start', wsKey).lte('week_start', end);
    if (e1) { console.warn('D.O 보정: 스케줄 조회 실패', e1.message); return; }
    const offSet = new Set();
    (offs || []).forEach(o => {
      const dk = weekCellDate(o.week_start, o.day_index);
      if (dk >= start && dk <= end) offSet.add(o.user_id + '|' + dk);
    });
    // 2) 이번 달 '휴무' 근태 + D.O 대상자의 근태
    const offUids = [...new Set([...offSet].map(k => k.split('|')[0]))];
    const [r1, r2] = await Promise.all([
      sb.from('attendance').select('id, user_id, work_date, att_type, check_in_at, holiday_type')
        .eq('att_type', DO_ATT_TYPE).gte('work_date', start).lte('work_date', end),
      offUids.length
        ? sb.from('attendance').select('id, user_id, work_date, att_type, check_in_at, holiday_type')
            .in('user_id', offUids).gte('work_date', start).lte('work_date', end)
        : Promise.resolve({ data: [] }),
    ]);
    if (r1.error || r2.error) return;
    const attMap = {};
    [...(r1.data || []), ...(r2.data || [])].forEach(a => { attMap[a.user_id + '|' + a.work_date] = a; });
    const inserts = [], setIds = [], delIds = [], clearIds = [];
    offSet.forEach(k => {
      const a = attMap[k];
      if (!a) { const [uid, dk] = k.split('|'); inserts.push({ user_id: uid, work_date: dk, att_type: DO_ATT_TYPE }); }
      else if (!a.check_in_at && !a.att_type) setIds.push(a.id);
    });
    // 해제 대상: '휴무'인데 그날 스케줄이 D.O 아닌 다른 구분으로 '명시'된 경우만
    // (스케줄이 비어있는 날의 휴무는 관리자가 직접 넣은 것일 수 있으니 유지)
    const staleKeys = Object.keys(attMap).filter(k => {
      const a = attMap[k];
      return a.att_type === DO_ATT_TYPE && !a.check_in_at && !offSet.has(k);
    });
    if (staleKeys.length) {
      const staleUids = [...new Set(staleKeys.map(k => k.split('|')[0]))];
      const { data: cells } = await sb.from('weekly_schedules')
        .select('user_id, week_start, day_index, type')
        .in('user_id', staleUids).neq('type', 'off')
        .gte('week_start', wsKey).lte('week_start', end);
      const nonOff = new Set((cells || []).map(c => c.user_id + '|' + weekCellDate(c.week_start, c.day_index)));
      staleKeys.forEach(k => {
        if (!nonOff.has(k)) return;
        const a = attMap[k];
        (a.holiday_type ? clearIds : delIds).push(a.id);
      });
    }
    if (inserts.length) await sb.from('attendance').upsert(inserts, { onConflict: 'user_id,work_date', ignoreDuplicates: true });
    if (setIds.length) await sb.from('attendance').update({ att_type: DO_ATT_TYPE }).in('id', setIds);
    if (delIds.length) await sb.from('attendance').delete().in('id', delIds);
    if (clearIds.length) await sb.from('attendance').update({ att_type: null }).in('id', clearIds);
    const changed = inserts.length + setIds.length + delIds.length + clearIds.length;
    if (changed) console.log(`[D.O 보정] ${year}-${month}: 기입 ${inserts.length + setIds.length}건 · 해제 ${delIds.length + clearIds.length}건`);
  } catch (e) { console.warn('D.O 보정 실패:', e); }
}

// 배치 셀 1개 저장 (upsert) — 성공 true / 실패 false 반환
async function saveWeekCell(empId, weekKey, dayIdx, type, detail) {
  const uid = empUidById(empId);
  if (!uid) { toast('⚠️ 직원 정보를 찾을 수 없습니다 (' + empId + ')', true); return false; }
  if (!S.user) { toast('⚠️ 로그인이 필요합니다', true); return false; }
  const { error } = await sb.from('weekly_schedules').upsert({
    user_id: uid,
    week_start: weekKey,
    day_index: dayIdx,
    type,
    detail: detail || null,
    updated_by: S.user.uid,
  }, { onConflict: 'user_id,week_start,day_index' });
  if (error) {
    console.error('배치 저장 실패:', error);
    if (error.code === '42501' || (error.message && error.message.toLowerCase().includes('policy'))) {
      toast('⚠️ 배치 저장 권한이 없습니다', true);
    } else {
      toast('⚠️ 배치 저장 실패: ' + error.message, true);
    }
    return false;
  }
  // D.O 이면 근태에 '휴무' 기입, 다른 구분으로 바뀌면 이전 '휴무' 해제
  await syncDayOffAttendance(uid, weekCellDate(weekKey, dayIdx), type === 'off');
  return true;
}

// 배치 셀 1개 삭제
async function deleteWeekCell(empId, weekKey, dayIdx) {
  const uid = empUidById(empId);
  if (!uid) return false;
  const { data: deleted, error } = await sb.from('weekly_schedules').delete()
    .eq('user_id', uid).eq('week_start', weekKey).eq('day_index', dayIdx).select('type');
  if (error) { console.error('배치 삭제 실패:', error); toast('⚠️ 배치 삭제 실패: ' + error.message, true); return false; }
  // 지운 칸이 D.O 였을 때만 근태 '휴무' 해제
  if ((deleted || []).some(r => r.type === 'off')) {
    await syncDayOffAttendance(uid, weekCellDate(weekKey, dayIdx), false);
  }
  return true;
}

// persistWeeklyData는 더 이상 사용 안 함 (저장은 saveWeekCell에서 직접)
function persistWeeklyData() { /* 백엔드 이전 완료 - no-op */ }

// 로그인 후 호출: 이번 주 배치를 미리 로드
async function loadPersistedData() {
  await fetchWeekSchedule(getWeekKey());
}

async function resetScheduleData() {
  if (!(S.user && (S.user.role === 'ADMIN' || S.user.role === 'HR'))) {
    toast('스케줄 초기화는 관리자/인사팀만 가능합니다', true);
    return;
  }
  const weekKey = getWeekKey();
  if (!confirm(`${weekKey} 주의 전 직원 배치를 초기화하시겠습니까?\n삭제된 데이터는 복구할 수 없습니다.`)) return;
  const { error } = await sb.from('weekly_schedules').delete().eq('week_start', weekKey);
  if (error) { toast('초기화 실패: ' + error.message, true); return; }
  // 그 주에 자동 기입된 '휴무' 근태도 해제 (출근기록 있는 날은 유지)
  try {
    const wkEnd = weekCellDate(weekKey, 6);
    await sb.from('attendance').delete().eq('att_type', DO_ATT_TYPE).is('check_in_at', null).is('holiday_type', null)
      .gte('work_date', weekKey).lte('work_date', wkEnd);
    await sb.from('attendance').update({ att_type: null }).eq('att_type', DO_ATT_TYPE).is('check_in_at', null)
      .gte('work_date', weekKey).lte('work_date', wkEnd);
  } catch (e) { console.warn('주간 휴무 해제 실패:', e); }
  WEEKLY_DATA[weekKey] = {};
  renderWeekSchedule();
  toast('✓ 이번 주 스케줄이 초기화되었습니다');
}

let schEditCtx = null;
let bulkEditCtx = null;

function openSchEdit(empId, dayIdx) {
  const emp = EMPLOYEES.find(e => e.id === empId);
  if (!emp || !canEditSchedule(emp)) {
    toast('편집 권한이 없습니다', true);
    return;
  }
  schEditCtx = { empId, dayIdx };
  const dates = getWeekDates();
  const date = dates[dayIdx];
  const dayNames = ['월','화','수','목','금','토','일'];
  const current = (getWeekData()[empId] || [])[dayIdx];

  document.getElementById('schEditEmp').textContent = `${esc(emp.name)} ${esc(emp.position)} · ${esc(emp.dept)}`;
  document.getElementById('schEditDate').textContent = `${date.getFullYear()}년 ${date.getMonth()+1}월 ${date.getDate()}일 (${dayNames[dayIdx]})`;
  document.getElementById('schEditType').value = current?.type || 'office';
  document.getElementById('schEditDetail').value = current?.detail || '';
  document.getElementById('schEditDelete').style.display = current ? 'inline-flex' : 'none';
  updateDetailField();
  openModal('schEditModal');
}

function updateDetailField() {
  const type = document.getElementById('schEditType').value;
  const cfg = {
    office: { label: '출근 시간', ph: '예: 09시', hint: '사무실 근무 시작 시간을 입력하세요' },
    field: { label: '현장명', ph: '예: 더채플 대치', hint: '배치되는 웨딩홀 또는 현장명을 입력하세요' },
    off: { label: '메모 (선택)', ph: '예: 5월 4주차 대체', hint: 'D.O 사유를 메모할 수 있습니다 (선택)' },
    standby: { label: '대기 위치 (선택)', ph: '예: 강남 권역', hint: '현장 대기 위치를 입력할 수 있습니다 (선택)' },
    leave: { label: '휴가 종류', ph: '예: 연차, 반차(오전)', hint: '휴가 종류를 입력하세요' },
  }[type];
  document.getElementById('schEditDetailLabel').textContent = cfg.label;
  document.getElementById('schEditDetail').placeholder = cfg.ph;
  document.getElementById('schEditHint').textContent = '💡 ' + cfg.hint;
}

async function saveSchedule() {
  if (!schEditCtx) return;
  const { empId, dayIdx } = schEditCtx;
  const type = document.getElementById('schEditType').value;
  const detail = document.getElementById('schEditDetail').value.trim();
  const weekKey = getWeekKey();
  const ok = await saveWeekCell(empId, weekKey, dayIdx, type, detail);
  if (!ok) return;
  // DB 저장 성공 → 캐시 업데이트
  const weekData = getWeekData();
  if (!weekData[empId]) weekData[empId] = Array(7).fill(null);
  weekData[empId][dayIdx] = { type, detail };
  closeModal('schEditModal');
  renderWeekSchedule();
  const emp = EMPLOYEES.find(e => e.id === empId);
  toast(`✓ ${esc(emp.name)}님의 스케줄이 저장되었습니다`);
}

async function clearSchedule() {
  if (!schEditCtx) return;
  if (!confirm('이 스케줄을 삭제하시겠습니까?')) return;
  const { empId, dayIdx } = schEditCtx;
  const weekKey = getWeekKey();
  const ok = await deleteWeekCell(empId, weekKey, dayIdx);
  if (!ok) return;
  const weekData = getWeekData();
  if (weekData[empId]) weekData[empId][dayIdx] = null;
  closeModal('schEditModal');
  renderWeekSchedule();
  toast('스케줄이 삭제되었습니다');
}

// 일주일 일괄 편집
function openBulkEdit(empId) {
  const emp = EMPLOYEES.find(e => e.id === empId);
  if (!emp || !canEditSchedule(emp)) {
    toast('편집 권한이 없습니다', true);
    return;
  }
  bulkEditCtx = { empId };
  const dates = getWeekDates();
  const monday = dates[0], sunday = dates[6];
  const wkn = weekOfMonth(monday);
  const p2 = n => String(n).padStart(2, '0');
  const dayNames = ['월','화','수','목','금','토','일'];
  const today = new Date(); today.setHours(0,0,0,0);
  const sched = getWeekData()[empId] || Array(7).fill(null);
  const opts = [
    { v: '', t: '— 비어있음 —' },
    { v: 'office', t: '🟦 사무실' },
    { v: 'field', t: '🟥 현장' },
    { v: 'off', t: '🟨 D.O' },
    { v: 'standby', t: '🟪 현장대기' },
    { v: 'leave', t: '🟩 휴가' },
  ];

  document.getElementById('bulkEmpName').textContent = `${esc(emp.name)} ${esc(emp.position)} · ${esc(emp.dept)}`;
  document.getElementById('bulkWeekInfo').textContent =
    `${sunday.getFullYear()}년 ${sunday.getMonth()+1}월 ${wkn}주차 · ${p2(monday.getMonth()+1)}/${p2(monday.getDate())} ~ ${p2(sunday.getMonth()+1)}/${p2(sunday.getDate())}`;

  document.getElementById('bulkDaysList').innerHTML = dates.map((d, i) => {
    const isToday = d.getTime() === today.getTime();
    const s = sched[i];
    const curType = s?.type || '';
    const dayCls = i === 5 ? 'sat' : i === 6 ? 'sun' : '';
    return `<div class="bulk-day-row ${isToday ? 'today' : ''}">
      <div class="bulk-day-label ${dayCls}">${dayNames[i]}<br><span class="num">${p2(d.getMonth()+1)}/${p2(d.getDate())}</span></div>
      <select class="bulk-type" data-day="${i}">
        ${opts.map(o => `<option value="${o.v}" ${o.v === curType ? 'selected' : ''}>${o.t}</option>`).join('')}
      </select>
      <input class="bulk-detail" data-day="${i}" placeholder="상세 (시간/현장명/메모 - 선택)" value="${esc(s?.detail || '')}">
    </div>`;
  }).join('');

  openModal('bulkEditModal');
}

async function saveBulkSchedule() {
  if (!bulkEditCtx) return;
  const { empId } = bulkEditCtx;
  const weekKey = getWeekKey();
  const newSched = Array(7).fill(null);
  document.querySelectorAll('#bulkDaysList .bulk-day-row').forEach(row => {
    const sel = row.querySelector('.bulk-type');
    const idx = parseInt(sel.dataset.day);
    const type = sel.value;
    const detail = row.querySelector('.bulk-detail').value.trim();
    if (type) newSched[idx] = { type, detail };
  });
  const weekData = getWeekData();
  weekData[empId] = newSched;
  closeModal('bulkEditModal');
  renderWeekSchedule();
  // DB 동기화: 7일 각각 저장 또는 삭제
  for (let i = 0; i < 7; i++) {
    if (newSched[i]) await saveWeekCell(empId, weekKey, i, newSched[i].type, newSched[i].detail);
    else await deleteWeekCell(empId, weekKey, i);
  }
  const emp = EMPLOYEES.find(e => e.id === empId);
  toast(`✓ ${esc(emp.name)}님의 일주일 스케줄이 저장되었습니다`);
}

async function clearBulkSchedule() {
  if (!bulkEditCtx) return;
  if (!confirm('이 직원의 일주일 스케줄을 모두 비우시겠습니까?')) return;
  const { empId } = bulkEditCtx;
  const weekKey = getWeekKey();
  const weekData = getWeekData();
  weekData[empId] = Array(7).fill(null);
  closeModal('bulkEditModal');
  renderWeekSchedule();
  for (let i = 0; i < 7; i++) await deleteWeekCell(empId, weekKey, i);
  toast('일주일 스케줄이 비워졌습니다');
}

function renderSchCell(s, empId, dayIdx, canEdit) {
  const onclick = canEdit ? `onclick="openSchEdit('${empId}',${dayIdx})"` : '';
  const tdCls = canEdit ? ' class="editable"' : '';
  if (!s) {
    return `<td${tdCls} ${onclick}><div class="sch-cell-host">${canEdit ? '<div class="sch-cell-empty">+</div>' : ''}</div></td>`;
  }
  const label = SCH_LABEL[s.type] || '';
  const detail = s.detail || '';
  return `<td${tdCls} ${onclick}><div class="sch-cell-host">
    <div class="sch-cell ${s.type}" title="${label}${esc(detail ? ' · ' + detail : '')}">
      <div>${label}</div>
      ${detail ? `<div class="sch-cell-detail">${esc(detail)}</div>` : ''}
    </div>
  </div></td>`;
}

function renderPermBanner() {
  const u = S.user;
  let html = '';
  const tip = '<span style="color:var(--text-faint);font-weight:500;margin-left:8px">· 셀 클릭(개별 편집) · ✏️ 클릭(일주일 일괄 편집)</span>';
  if (u.role === 'ADMIN' || u.role === 'HR') {
    html = `<div class="perm-banner admin">⚙️ <b>${u.role === 'ADMIN' ? '관리자' : 'HR'} 권한</b> · 전 직원 ${EMPLOYEES.length}명 편집 가능 ${tip}</div>`;
  } else if (u.isLead) {
    const teamCount = EMPLOYEES.filter(e => e.dept === u.dept).length;
    html = `<div class="perm-banner lead">👥 <b>${esc(u.dept)} 팀장</b> · 팀원 ${teamCount}명 편집 가능 ${tip}</div>`;
  } else {
    html = `<div class="perm-banner self">👤 본인 스케줄만 편집 가능 ${tip}</div>`;
  }
  document.getElementById('permBanner').innerHTML = html;
}

// 직원을 근무형태별로 그룹화 (스케줄 정렬용)
function getGroupedEmployees() {
  const groups = { '경영': [], '내근직': [], '현장직': [], '기타': [] };
  EMPLOYEES.forEach(e => {
    const t = e.workType || '기타';
    if (groups[t]) groups[t].push(e);
    else groups['기타'].push(e);
  });
  Object.keys(groups).forEach(k => {
    groups[k].sort((a, b) => (a.id || '').localeCompare(b.id || ''));
  });
  const out = [];
  // 경영(대표)은 스케줄 표에서 숨김
  if (groups['내근직'].length > 0) out.push({ label: '내근직', members: groups['내근직'] });
  if (groups['현장직'].length > 0) out.push({ label: '현장직', members: groups['현장직'] });
  if (groups['기타'].length > 0) out.push({ label: '기타', members: groups['기타'] });
  return out;
}

function renderWeekSchedule() {
  renderPermBanner();
  const dates = getWeekDates();
  const monday = dates[0], sunday = dates[6];
  const wkn = weekOfMonth(monday);
  const p2 = n => String(n).padStart(2, '0');
  const weekKey = getWeekKey();
  const isCurrentWeek = S.weekOffset === 0;
  document.getElementById('weekLabel').textContent = `${sunday.getFullYear()}년 ${sunday.getMonth()+1}월 ${wkn}주차${isCurrentWeek ? ' (이번주)' : ''}`;
  document.getElementById('weekRange').textContent = `${p2(monday.getMonth()+1)}/${p2(monday.getDate())} ~ ${p2(sunday.getMonth()+1)}/${p2(sunday.getDate())} · 데이터 키: ${weekKey}`;
  const dayNames = ['월','화','수','목','금','토','일'];
  const today = new Date(); today.setHours(0,0,0,0);
  document.getElementById('schHeader').innerHTML = '<th class="emp-cell">직원</th>' +
    dates.map((d, i) => {
      const isToday = d.getTime() === today.getTime();
      const cls = i === 5 ? 'day-sat' : i === 6 ? 'day-sun' : '';
      return `<th class="${cls} ${isToday ? 'today-col' : ''}">
        <div class="day-name">${dayNames[i]}</div>
        <div class="day-date">${p2(d.getMonth()+1)}/${p2(d.getDate())}</div>
      </th>`;
    }).join('');
  const weekData = getWeekData();
  const groups = getGroupedEmployees();
  let bodyHtml = '';
  groups.forEach(g => {
    if (g.label) {
      bodyHtml += `<tr class="sch-group-row"><td colspan="8">${g.label} · ${g.members.length}명</td></tr>`;
    }
    g.members.forEach(emp => {
      const sched = weekData[emp.id] || Array(7).fill(null);
      const canEdit = canEditSchedule(emp);
      bodyHtml += `<tr>
        <td class="emp-cell">
          <div class="name">${esc(emp.name)}${emp.isLead ? ' <span style="font-size:9px;color:var(--accent)" title="팀장">●</span>' : ''}${canEdit ? `<span class="edit-pencil" title="일주일 일괄 편집" onclick="openBulkEdit('${emp.id}')">✏️</span>` : ''}</div>
          <div class="info">${esc(emp.position)} · ${esc(emp.dept)}</div>
        </td>
        ${sched.map((s, i) => renderSchCell(s, emp.id, i, canEdit)).join('')}
      </tr>`;
    });
  });
  document.getElementById('schBody').innerHTML = bodyHtml;
  persistWeeklyData();
  renderMyWeek();
}
async function changeWeek(d) {
  S.weekOffset += d;
  await fetchWeekSchedule(getWeekKey());
  renderWeekSchedule();
}
async function goThisWeek() {
  S.weekOffset = 0;
  await fetchWeekSchedule(getWeekKey());
  renderWeekSchedule();
  toast('이번주로 이동했습니다');
}

// ============== 내 이번주 일정 (홈·마이페이지 위젯) ==============
function renderMyWeek() {
  // 마이페이지에 카드 동적 주입 (한 번만)
  const mypageView = document.getElementById('view-mypage');
  if (mypageView && !document.getElementById('myWeekMypage')) {
    const card = document.createElement('div');
    card.className = 'card';
    card.style.marginTop = '16px';
    card.innerHTML = `
      <div class="card-header">
        <div class="card-title">📅 내 이번주 일정</div>
        <button class="btn btn-ghost btn-sm" onclick="navigate('schedule')">전체보기 →</button>
      </div>
      <div class="my-week" id="myWeekMypage"></div>
      <div id="myWeekStats" style="margin-top:14px;display:flex;gap:14px;flex-wrap:wrap"></div>
    `;
    mypageView.appendChild(card);
  }

  // 항상 이번주 데이터 사용 (스케줄 뷰 navigation과 분리)
  const monday = getMondayOfWeek(new Date());
  const dates = Array.from({length: 7}, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
  const weekKey = `${dates[0].getFullYear()}-${padN(dates[0].getMonth()+1)}-${padN(dates[0].getDate())}`;
  if (!WEEKLY_DATA[weekKey]) WEEKLY_DATA[weekKey] = {};
  const weekData = WEEKLY_DATA[weekKey];
  const sched = weekData[S.user.id] || Array(7).fill(null);
  const today = new Date(); today.setHours(0,0,0,0);
  const dayNames = ['월','화','수','목','금','토','일'];

  // 오늘 일정 강조 (홈 전용)
  const todayHighlightEl = document.getElementById('myTodayHighlight');
  if (todayHighlightEl) {
    const todayIdx = dates.findIndex(d => d.getTime() === today.getTime());
    if (todayIdx >= 0) {
      const todaySch = sched[todayIdx];
      const m = today.getMonth() + 1, dd = today.getDate(), dn = dayNames[todayIdx];
      if (todaySch) {
        const label = SCH_LABEL[todaySch.type] || '';
        const detail = todaySch.detail && todaySch.detail !== label ? ' · ' + todaySch.detail : '';
        todayHighlightEl.innerHTML = `<div class="my-today-highlight">
          <div class="icon">📍</div>
          <div style="flex:1">
            <div class="label">오늘 (${m}월 ${dd}일 ${dn}요일)</div>
            <div class="value">${label}${esc(detail)}</div>
          </div>
        </div>`;
      } else {
        todayHighlightEl.innerHTML = `<div class="my-today-highlight" style="background:var(--card);border-color:var(--border)">
          <div class="icon">📅</div>
          <div style="flex:1">
            <div class="label">오늘 (${m}월 ${dd}일 ${dn}요일)</div>
            <div class="value" style="color:var(--text-dim);font-weight:500">등록된 일정이 없습니다</div>
          </div>
        </div>`;
      }
    } else {
      todayHighlightEl.innerHTML = '';
    }
  }

  // 7일 그리드 (홈, 마이페이지)
  const renderGrid = (containerId) => {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = dates.map((d, i) => {
      const isToday = d.getTime() === today.getTime();
      const s = sched[i];
      const dayCls = i === 5 ? 'sat' : i === 6 ? 'sun' : '';
      return `<div class="my-week-day${isToday ? ' today' : ''}">
        <div class="dow ${dayCls}">${dayNames[i]}</div>
        <div class="date">${padN(d.getMonth()+1)}/${padN(d.getDate())}</div>
        ${s ? `<div class="sch-cell ${s.type}">
          <div>${SCH_LABEL[s.type] || ''}</div>
          ${s.detail && s.detail !== SCH_LABEL[s.type] ? `<div class="sch-cell-detail">${esc(s.detail)}</div>` : ''}
        </div>` : '<div style="font-size:11px;color:var(--text-faint);margin-top:10px;font-weight:500">—</div>'}
      </div>`;
    }).join('');
  };
  renderGrid('myWeekHome');
  renderGrid('myWeekMypage');

  // 마이페이지 통계
  const statsEl = document.getElementById('myWeekStats');
  if (statsEl) {
    const counts = { office: 0, field: 0, off: 0, standby: 0, leave: 0 };
    sched.forEach(s => { if (s) counts[s.type] = (counts[s.type] || 0) + 1; });
    const items = [
      { type: 'office', label: '사무실' },
      { type: 'field', label: '현장' },
      { type: 'off', label: 'D.O' },
      { type: 'standby', label: '현장대기' },
      { type: 'leave', label: '휴가' },
    ].filter(i => counts[i.type] > 0);
    statsEl.innerHTML = items.length > 0
      ? items.map(i => `<div class="my-week-stat"><span class="sch-cell ${i.type}" style="min-width:auto;padding:3px 10px;font-size:11px;margin:0">${i.label}</span> <b>${counts[i.type]}일</b></div>`).join('')
      : '<div style="font-size:12px;color:var(--text-faint)">이번 주 일정이 등록되지 않았습니다</div>';
  }
}

// ============== CSV 일괄 가져오기/내보내기 ==============
function canImportSchedule() {
  const u = S.user;
  return u.role === 'ADMIN' || u.role === 'HR';
}

function triggerCSVImport() {
  if (!canImportSchedule()) {
    toast('CSV 가져오기는 관리자/HR만 사용할 수 있습니다', true);
    return;
  }
  document.getElementById('csvFileInput').click();
}

function exportWeeklyCSV() {
  const dates = getWeekDates();
  const monday = dates[0];
  const wkn = weekOfMonth(monday);
  const dayNames = ['월','화','수','목','금','토','일'];
  const headers = ['이름', '사번', '부서', '직급'];
  dates.forEach((d, i) => headers.push(`${dayNames[i]} ${padN(d.getMonth()+1)}/${padN(d.getDate())}`));
  const weekData = getWeekData();
  const rows = [headers];
  EMPLOYEES.forEach(emp => {
    const sched = weekData[emp.id] || Array(7).fill(null);
    const row = [emp.name, emp.id, emp.dept, emp.position];
    sched.forEach(s => {
      if (!s) { row.push(''); return; }
      const label = SCH_LABEL[s.type] || '';
      row.push(s.detail && s.detail !== label ? `${label} ${esc(s.detail)}` : label);
    });
    rows.push(row);
  });
  const csv = '\uFEFF' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `주간스케줄_${monday.getFullYear()}-${padN(monday.getMonth()+1)}-${padN(monday.getDate())}_${wkn}주차.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast('✓ CSV 다운로드 완료 · 엑셀에서 편집 후 다시 가져올 수 있습니다');
}

function parseCSVLine(line) {
  const result = [];
  let current = '', inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i+1] === '"') { current += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current); current = '';
    } else current += ch;
  }
  result.push(current);
  return result;
}

function parseCSVCell(text) {
  text = (text || '').trim();
  if (!text) return null;
  for (const [type, label] of Object.entries(SCH_LABEL)) {
    if (text === label) return { type, detail: '' };
    if (text.startsWith(label + ' ')) return { type, detail: text.substring(label.length + 1).trim() };
  }
  return null;
}

function importWeeklyCSV(event) {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = '';
  if (!canImportSchedule()) {
    toast('CSV 가져오기는 관리자/HR만 사용할 수 있습니다', true);
    return;
  }
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      let text = e.target.result;
      if (text.charCodeAt(0) === 0xFEFF) text = text.substring(1);
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      if (lines.length < 2) throw new Error('데이터가 없습니다');
      const headers = parseCSVLine(lines[0]);
      const empIdCol = headers.findIndex(h => h.trim() === '사번');
      if (empIdCol < 0) throw new Error('"사번" 컬럼을 찾을 수 없습니다');
      const dayLabels = ['월','화','수','목','금','토','일'];
      const dayCols = dayLabels.map(d =>
        headers.findIndex(h => {
          const t = h.trim();
          return t === d || t.startsWith(d + ' ');
        })
      );
      if (dayCols.some(c => c < 0)) throw new Error('월~일 요일 컬럼을 모두 찾을 수 없습니다');
      const newData = {};
      let cellCount = 0, skipped = 0;
      for (let i = 1; i < lines.length; i++) {
        const row = parseCSVLine(lines[i]);
        const empId = (row[empIdCol] || '').trim();
        if (!empId) continue;
        if (!EMPLOYEES.find(e => e.id === empId)) { skipped++; continue; }
        const sched = Array(7).fill(null);
        for (let d = 0; d < 7; d++) {
          const parsed = parseCSVCell(row[dayCols[d]] || '');
          sched[d] = parsed;
          if (parsed) cellCount++;
        }
        newData[empId] = sched;
      }
      const empCount = Object.keys(newData).length;
      if (empCount === 0) throw new Error('가져올 직원 데이터가 없습니다');
      const dates = getWeekDates();
      const weekKey = getWeekKey();
      let msg = `이 동작은 현재 주의 스케줄을 CSV 내용으로 덮어씁니다.\n\n`;
      msg += `대상 주차: ${weekKey} (${padN(dates[0].getMonth()+1)}/${padN(dates[0].getDate())} ~ ${padN(dates[6].getMonth()+1)}/${padN(dates[6].getDate())})\n`;
      msg += `가져올 직원: ${empCount}명\n`;
      msg += `가져올 셀: ${cellCount}개\n`;
      if (skipped > 0) msg += `건너뛴 행: ${skipped}건 (사번이 직원 목록에 없음)\n`;
      msg += `\n계속하시겠습니까?`;
      if (!confirm(msg)) { toast('가져오기를 취소했습니다'); return; }
      const weekData = getWeekData();
      Object.entries(newData).forEach(([empId, sched]) => { weekData[empId] = sched; });
      renderWeekSchedule();
      toast(`✓ ${empCount}명 / ${cellCount}셀 스케줄을 가져왔습니다`);
    } catch (err) {
      toast(`❌ CSV 가져오기 실패: ${err.message}`, true);
    }
  };
  reader.onerror = () => toast('파일을 읽을 수 없습니다', true);
  reader.readAsText(file, 'UTF-8');
}

// 스케줄 탭 전환
document.querySelectorAll('#schTabs .tab').forEach(t => t.addEventListener('click', () => {
  document.querySelectorAll('#schTabs .tab').forEach(x => x.classList.toggle('active', x === t));
  document.querySelectorAll('.schtab').forEach(p => p.style.display = 'none');
  document.getElementById('schtab-' + t.dataset.schtab).style.display = 'block';
}));

// ============== 부서별 근무 요약 ==============




// ============== 직원 근태 상세 관리 ==============
const HOLIDAYS_KR = {
  '2026-01-01': '신정', '2026-02-16': '설날', '2026-02-17': '설날',
  '2026-02-18': '설날', '2026-03-01': '삼일절', '2026-03-02': '대체공휴일',
  '2026-05-05': '어린이날', '2026-05-24': '부처님오신날', '2026-05-25': '대체공휴일',
  '2026-06-06': '현충일', '2026-08-15': '광복절', '2026-08-17': '대체공휴일',
  '2026-09-24': '추석', '2026-09-25': '추석', '2026-09-26': '추석',
  '2026-10-03': '개천절', '2026-10-05': '대체공휴일', '2026-10-09': '한글날',
  '2026-12-25': '크리스마스',
};
const ATTENDANCE_DATA = {};
const ATT_S = { empId: null, year: new Date().getFullYear(), month: new Date().getMonth() + 1 };

const padN = n => String(n).padStart(2, '0');
const dKey = (y, m, d) => `${y}-${padN(m)}-${padN(d)}`;
// 서버 시각(UTC로 저장됨) → 한국 날짜 'YYYY-MM-DD'
// (문자열 앞 10자리는 UTC 날짜라, 오전 9시 이전 기록이 전날로 보이던 문제)
function localDateOf(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (isNaN(d)) return String(ts).slice(0, 10);
  return dKey(d.getFullYear(), d.getMonth() + 1, d.getDate());
}
const dowKR = d => ['일','월','화','수','목','금','토'][d.getDay()];

function calcWorkMin(ci, co) {
  if (!ci || !co) return 0;
  const [h1, m1] = ci.split(':').map(Number);
  const [h2, m2] = co.split(':').map(Number);
  let mins = (h2 * 60 + m2) - (h1 * 60 + m1);
  if (mins <= 0) return 0;
  if (mins >= 360) mins -= 60; // 6시간 이상 근무 시 점심 1시간 자동 차감
  return Math.max(0, mins);
}
function fmtHM(min) { return `${padN(Math.floor(min/60))}:${padN(min%60)}`; }

