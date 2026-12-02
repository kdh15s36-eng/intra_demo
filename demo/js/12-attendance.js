// SCV NET v2 · 12-attendance — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 출퇴근 백엔드 (Supabase) ==============

// ISO 타임스탬프 ↔ 'HH:MM' 변환
function isoToHM(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${padN(d.getHours())}:${padN(d.getMinutes())}`;
}
function hmToIso(dateKey, hm) {
  if (!hm) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  const [h, min] = hm.split(':').map(Number);
  return new Date(y, m - 1, d, h, min, 0).toISOString();
}

// 사번 ↔ UUID 매핑
function empUidById(empId) {
  const e = EMPLOYEES.find(x => x.id === empId);
  return e ? e.uid : null;
}
function empIdByUid(uid) {
  const e = EMPLOYEES.find(x => x.uid === uid);
  return e ? e.id : null;
}

// DB row → 캐시 att 객체
function rowToAtt(row) {
  return {
    type: row.att_type || '',
    holiday: row.holiday_type || '',
    checkIn: isoToHM(row.check_in_at),
    checkOut: isoToHM(row.check_out_at),
    workMin: row.work_minutes || 0,
    checked: row.checked ? 1 : 0,
    isLate: row.is_late ? 1 : 0,
    inLat: row.check_in_lat ?? null,
    inLng: row.check_in_lng ?? null,
    outLat: row.check_out_lat ?? null,
    outLng: row.check_out_lng ?? null,
  };
}

// 특정 월의 전체 직원 근태를 DB에서 로드 → ATTENDANCE_DATA 캐시 채움
async function fetchMonthAttendance(year, month) {
  // 스케줄 D.O ↔ 근태 '휴무' 보정 (ADMIN/HR만, 내부에서 권한 확인)
  await reconcileDayOffForMonth(year, month);
  const startDate = `${year}-${padN(month)}-01`;
  const daysInMonth = new Date(year, month, 0).getDate();
  const endDate = `${year}-${padN(month)}-${padN(daysInMonth)}`;
  const prefix = `${year}-${padN(month)}-`;

  // 캐시에서 해당 월 제거 (DB를 기준으로 다시 채움)
  Object.keys(ATTENDANCE_DATA).forEach(empId => {
    Object.keys(ATTENDANCE_DATA[empId]).forEach(k => {
      if (k.startsWith(prefix)) delete ATTENDANCE_DATA[empId][k];
    });
  });

  // Supabase 기본 1회 최대 1000행 → 페이지 단위로 끝까지 읽기
  const data = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data: page, error } = await sb
      .from('attendance')
      .select('user_id, work_date, check_in_at, check_out_at, att_type, holiday_type, work_minutes, checked, is_late, check_in_lat, check_in_lng, check_out_lat, check_out_lng')
      .gte('work_date', startDate)
      .lte('work_date', endDate)
      .order('work_date')
      .order('user_id')
      .range(from, from + PAGE - 1);
    if (error) { console.error('근태 로드 실패:', error); return; }
    data.push(...(page || []));
    if (!page || page.length < PAGE) break;
  }

  data.forEach(row => {
    const empId = empIdByUid(row.user_id);
    if (!empId) return;
    if (!ATTENDANCE_DATA[empId]) ATTENDANCE_DATA[empId] = {};
    ATTENDANCE_DATA[empId][row.work_date] = rowToAtt(row);
  });
}

// 근태 1행을 DB에 저장 (upsert)
async function saveAttendanceRow(empId, dateKey, att) {
  const uid = empUidById(empId);
  if (!uid) { console.error('직원 UID 조회 실패:', empId); return; }
  const row = {
    user_id: uid,
    work_date: dateKey,
    att_type: att.type || null,
    holiday_type: att.holiday || null,
    check_in_at: hmToIso(dateKey, att.checkIn),
    check_out_at: hmToIso(dateKey, att.checkOut),
    work_minutes: att.workMin || 0,
    checked: !!att.checked,
    is_late: !!att.isLate,
  };
  const { error } = await sb.from('attendance').upsert(row, { onConflict: 'user_id,work_date' });
  if (error) { console.error('근태 저장 실패:', error); toast('⚠️ 저장 실패: ' + error.message); }
}

// 특정 직원의 특정 월 근태를 DB에서 삭제
async function deleteMonthAttendance(empId, year, month) {
  const uid = empUidById(empId);
  if (!uid) return;
  const startDate = `${year}-${padN(month)}-01`;
  const daysInMonth = new Date(year, month, 0).getDate();
  const endDate = `${year}-${padN(month)}-${padN(daysInMonth)}`;
  const { error } = await sb.from('attendance').delete()
    .eq('user_id', uid).gte('work_date', startDate).lte('work_date', endDate);
  if (error) { console.error('근태 삭제 실패:', error); toast('⚠️ 삭제 실패: ' + error.message); }
}

// 본인의 어제까지 미완료 출퇴근(출근만 찍고 퇴근 안 누름)을 '누락'으로 자동 마킹
async function markMissingCheckouts(forUid) {
  const targetUid = forUid || (S.user && S.user.uid);
  if (!targetUid) return 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayStr = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;

  // 본인의 어제 이전의 미완료 attendance 조회
  const { data, error } = await sb.from('attendance')
    .select('id, work_date, att_type')
    .eq('user_id', targetUid)
    .lt('work_date', todayStr)
    .not('check_in_at', 'is', null)
    .is('check_out_at', null);
  if (error || !data || data.length === 0) return 0;

  // '휴가', '병가', '누락'이 아닌 것만 누락으로 마킹
  const toUpdate = data.filter(r => !r.att_type || r.att_type === '근무');
  if (toUpdate.length === 0) return 0;
  const ids = toUpdate.map(r => r.id);
  const { error: upErr } = await sb.from('attendance')
    .update({ att_type: '누락' })
    .in('id', ids);
  if (upErr) { console.warn('누락 마킹 실패:', upErr); return 0; }
  return toUpdate.length;
}

// 전체 직원 누락 마킹 (관리자가 근태 페이지 진입 시 호출)
async function markMissingCheckoutsAllUsers() {
  if (!S.user || (S.user.role !== 'ADMIN' && S.user.role !== 'HR')) return 0;
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  const { data, error } = await sb.from('attendance')
    .select('id, work_date, att_type, user_id')
    .lt('work_date', todayStr)
    .not('check_in_at', 'is', null)
    .is('check_out_at', null);
  if (error || !data || data.length === 0) return 0;
  const toUpdate = data.filter(r => !r.att_type || r.att_type === '근무');
  if (toUpdate.length === 0) return 0;
  const ids = toUpdate.map(r => r.id);
  await sb.from('attendance').update({ att_type: '누락' }).in('id', ids);
  return toUpdate.length;
}

// 본인의 미해결 누락 건수 조회 (출퇴근 페이지 배너용)
async function fetchMyMissingCount() {
  if (!S.user) return 0;
  const { count, error } = await sb.from('attendance')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', S.user.uid)
    .eq('att_type', '누락');
  if (error) { console.warn(error); return 0; }
  return count || 0;
}

// 본인의 오늘 출퇴근 기록을 DB에서 조회
async function fetchTodayAttendance() {
  if (!S.user) return;
  const now = new Date();
  const today = dKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const { data, error } = await sb
    .from('attendance')
    .select('check_in_at, check_out_at, work_minutes')
    .eq('user_id', S.user.uid)
    .eq('work_date', today)
    .maybeSingle();
  if (error) { console.error('오늘 출퇴근 조회 실패:', error); return; }
  if (!data) { S.checkedIn = false; S.checkInAt = null; S.checkOutAt = null; S.todayWorkMin = null; updateAttendanceUI(); return; }
  S.checkInAt = data.check_in_at ? new Date(data.check_in_at) : null;
  S.checkOutAt = data.check_out_at ? new Date(data.check_out_at) : null;
  S.todayWorkMin = (data.check_out_at && data.work_minutes != null) ? data.work_minutes : null;
  S.checkedIn = !!data.check_in_at && !data.check_out_at;
  updateAttendanceUI();
}

function defaultAtt(y, m, d) {
  // 기록이 없는 날은 모든 칸을 공란으로 둔다.
  // 출퇴근 시각은 직원이 '출근하기/퇴근하기' 버튼을 누른 시점에만 DB에 기록되며,
  // 그 값이 근태 상세 관리 화면에 그대로 반영된다.
  return { type: '', holiday: '', checkIn: '', checkOut: '', workMin: 0, checked: 0, isLate: 0 };
}

function getAtt(empId, y, m, d) {
  const key = dKey(y, m, d);
  if (!ATTENDANCE_DATA[empId]) ATTENDANCE_DATA[empId] = {};
  if (!ATTENDANCE_DATA[empId][key]) ATTENDANCE_DATA[empId][key] = defaultAtt(y, m, d);
  return ATTENDANCE_DATA[empId][key];
}

async function changeAttMonth(d) {
  ATT_S.month += d;
  if (ATT_S.month > 12) { ATT_S.month = 1; ATT_S.year++; }
  if (ATT_S.month < 1) { ATT_S.month = 12; ATT_S.year--; }
  await fetchMonthAttendance(ATT_S.year, ATT_S.month);
  renderAttendance();
}
async function goAttThisMonth() {
  const now = new Date();
  ATT_S.year = now.getFullYear();
  ATT_S.month = now.getMonth() + 1;
  await fetchMonthAttendance(ATT_S.year, ATT_S.month);
  renderAttendance();
}

function renderAttendance() {
  const sel = document.getElementById('attEmpSelect');
  if (!sel) return;
  if (!EMPLOYEES.length) return;
  if (!ATT_S.empId) ATT_S.empId = EMPLOYEES[0].id;
  if (!sel.options.length) {
    sel.innerHTML = EMPLOYEES.map(e => `<option value="${e.id}">${esc(e.name)}${esc(e.position ? ' ' + e.position : '')} (${esc(e.dept)})</option>`).join('');
    sel.value = ATT_S.empId;
  }
  ATT_S.empId = sel.value;
  document.getElementById('attMonthLabel').textContent = `${ATT_S.year}년 ${ATT_S.month}월`;
  const emp = EMPLOYEES.find(e => e.id === ATT_S.empId);
  if (!emp) return;
  const daysInMonth = new Date(ATT_S.year, ATT_S.month, 0).getDate();
  let workDays = 0, totalMins = 0, leaveDays = 0, holidayDays = 0;
  const typeOpts = ['', '근무', '휴가', '반차', '병가', '휴무', '누락'];
  const typeLabel = { '휴무': '휴무(D.O)' };
  const holOpts = ['', '공휴일', '휴일'];

  let rows = '';
  for (let day = 1; day <= daysInMonth; day++) {
    const key = dKey(ATT_S.year, ATT_S.month, day);
    const att = getAtt(ATT_S.empId, ATT_S.year, ATT_S.month, day);
    const d = new Date(ATT_S.year, ATT_S.month - 1, day);
    const dow = d.getDay();
    const dowCls = dow === 0 ? 'att-day-sun' : dow === 6 ? 'att-day-sat' : '';
    const rowCls = att.holiday === '공휴일' ? 'att-holiday' : att.holiday === '휴일' ? 'att-weekend' : att.type === '휴가' ? 'att-leave' : att.type === '휴무' ? 'att-dayoff' : att.type === '누락' ? 'att-missing' : '';
    if (att.type === '근무') { workDays++; totalMins += att.workMin || 0; }
    if (att.type === '휴가' || att.type === '반차' || att.type === '병가') leaveDays++;
    if (att.holiday || att.type === '휴무') holidayDays++;
    const holSel = holOpts.map(o => `<option value="${o}"${att.holiday === o ? ' selected' : ''}>${o}</option>`).join('');
    const typSel = typeOpts.map(o => `<option value="${o}"${att.type === o ? ' selected' : ''}>${typeLabel[o] || o}</option>`).join('');
    rows += `<tr class="${rowCls}">
      <td class="att-name">${esc(emp.name)}</td>
      <td class="att-date">${key}</td>
      <td class="${dowCls}">${dowKR(d)}</td>
      <td><select class="att-select" onchange="updateAtt('${key}','holiday',this.value)">${holSel}</select></td>
      <td><select class="att-select" onchange="updateAtt('${key}','type',this.value)">${typSel}</select></td>
      <td>${timeSelectHTML(key, 'checkIn', att.checkIn)}</td>
      <td>${timeSelectHTML(key, 'checkOut', att.checkOut)}</td>
      <td class="att-time">${att.workMin ? fmtHM(att.workMin) : '00:00'}</td>
      <td class="att-time">${att.workMin || 0}</td>
      <td><input type="checkbox" class="att-checkbox" ${att.isLate ? 'checked' : ''} onchange="updateAtt('${key}','isLate',this.checked?1:0)" title="지각이면 체크"></td>
      <td><input type="checkbox" class="att-checkbox" ${att.checked ? 'checked' : ''} onchange="updateAtt('${key}','checked',this.checked?1:0)"></td>
    </tr>`;
  }
  document.getElementById('attTableBody').innerHTML = rows;
  document.getElementById('attStatWork').textContent = `${workDays}일`;
  document.getElementById('attStatHours').textContent = `${Math.floor(totalMins/60)}시간 ${totalMins%60}분`;
  document.getElementById('attStatLeave').textContent = `${leaveDays}일`;
  document.getElementById('attStatHoliday').textContent = `${holidayDays}일`;
}

// 시:분 드롭다운 (00~23시 / 00~59분) — OS 로케일 무관하게 항상 24시간
function timeSelectHTML(key, field, value) {
  const [hh, mm] = (value || '').split(':');
  const hSel = Array.from({ length: 24 }, (_, h) => {
    const v = String(h).padStart(2, '0');
    return `<option value="${v}"${hh === v ? ' selected' : ''}>${v}</option>`;
  }).join('');
  const mSel = Array.from({ length: 60 }, (_, m) => {
    const v = String(m).padStart(2, '0');
    return `<option value="${v}"${mm === v ? ' selected' : ''}>${v}</option>`;
  }).join('');
  const st = 'padding:4px 2px;border:1px solid var(--border);border-radius:6px;background:var(--bg-2);color:var(--text);font-size:13px;font-variant-numeric:tabular-nums';
  return `<div style="display:flex;align-items:center;gap:3px;justify-content:center">
    <select style="${st}" onchange="updateAttTime('${key}','${field}','h',this.value)"><option value="">--</option>${hSel}</select>
    <span style="color:var(--text-dim)">:</span>
    <select style="${st}" onchange="updateAttTime('${key}','${field}','m',this.value)"><option value="">--</option>${mSel}</select>
  </div>`;
}
// 시 또는 분 드롭다운 변경 → 기존 값과 합쳐 HH:MM 구성 후 updateAtt 호출
function updateAttTime(key, field, part, val) {
  const cur = (ATTENDANCE_DATA[ATT_S.empId] && ATTENDANCE_DATA[ATT_S.empId][key] && ATTENDANCE_DATA[ATT_S.empId][key][field]) || '';
  let [h, m] = cur.split(':');
  h = h || ''; m = m || '';
  if (part === 'h') h = val; else m = val;
  // 한쪽만 선택된 경우: 나머지를 00으로 보정
  let combined = '';
  if (h !== '' || m !== '') {
    combined = `${(h || '00').padStart(2, '0')}:${(m || '00').padStart(2, '0')}`;
  }
  updateAtt(key, field, combined);
}

async function updateAtt(key, field, value) {
  if (!ATTENDANCE_DATA[ATT_S.empId]) ATTENDANCE_DATA[ATT_S.empId] = {};
  if (!ATTENDANCE_DATA[ATT_S.empId][key]) {
    const [y, m, d] = key.split('-').map(Number);
    ATTENDANCE_DATA[ATT_S.empId][key] = defaultAtt(y, m, d);
  }
  const att = ATTENDANCE_DATA[ATT_S.empId][key];
  att[field] = value;
  if (field === 'checkIn' || field === 'checkOut') {
    att.workMin = calcWorkMin(att.checkIn, att.checkOut);
    // 관리자가 누락 셀의 퇴근시간을 입력하면 누락 → 근무로 자동 복원
    if (att.type === '누락' && att.checkOut) {
      att.type = '근무';
    }
  }
  renderAttendance();
  // DB 저장 완료를 기다린 후 통계 갱신 (저장 전에 새로고침하면 옛 데이터로 그려짐)
  await saveAttendanceRow(ATT_S.empId, key, att);
  const statsCard = document.getElementById('attendanceStatsCard');
  if (statsCard && statsCard.open) loadAndRenderStats();
}

// persistAttendance는 더 이상 사용 안 함 (저장은 saveAttendanceRow에서 직접)
function persistAttendance() { /* 백엔드 이전 완료 - no-op */ }

// 로그인 후 호출됨: 현재 월 전체 직원 근태를 미리 로드
async function loadAttendance() {
  const now = new Date();
  await fetchMonthAttendance(now.getFullYear(), now.getMonth() + 1);
}

async function resetAttendanceData() {
  const emp = EMPLOYEES.find(e => e.id === ATT_S.empId);
  if (!confirm(`${emp?.name}님의 ${ATT_S.year}년 ${ATT_S.month}월 근태 데이터를 초기화하시겠습니까?`)) return;
  await deleteMonthAttendance(ATT_S.empId, ATT_S.year, ATT_S.month);
  if (ATTENDANCE_DATA[ATT_S.empId]) {
    const prefix = `${ATT_S.year}-${padN(ATT_S.month)}-`;
    Object.keys(ATTENDANCE_DATA[ATT_S.empId]).forEach(k => {
      if (k.startsWith(prefix)) delete ATTENDANCE_DATA[ATT_S.empId][k];
    });
  }
  renderAttendance();
  toast('✓ 근태 데이터가 초기화되었습니다');
}

function exportAttendanceCSV() {
  const emp = EMPLOYEES.find(e => e.id === ATT_S.empId);
  if (!emp) return;
  const daysInMonth = new Date(ATT_S.year, ATT_S.month, 0).getDate();
  const rows = [['이름','날짜','요일','휴일','구분','출근시간','퇴근시간','근무시간','근무시간(분)','근무체크','출근위치','퇴근위치','출근위치 지도']];
  for (let day = 1; day <= daysInMonth; day++) {
    const att = getAtt(ATT_S.empId, ATT_S.year, ATT_S.month, day);
    const d = new Date(ATT_S.year, ATT_S.month - 1, day);
    const inLoc = (att.inLat != null && att.inLng != null) ? `${Number(att.inLat).toFixed(6)}, ${Number(att.inLng).toFixed(6)}` : '';
    const outLoc = (att.outLat != null && att.outLng != null) ? `${Number(att.outLat).toFixed(6)}, ${Number(att.outLng).toFixed(6)}` : '';
    const inMap = inLoc ? `https://maps.google.com/?q=${att.inLat},${att.inLng}` : '';
    rows.push([
      emp.name, dKey(ATT_S.year, ATT_S.month, day), dowKR(d),
      att.holiday || '', att.type || '', att.checkIn || '', att.checkOut || '',
      att.workMin ? fmtHM(att.workMin) : '', att.workMin || 0, att.checked ? 1 : 0,
      inLoc, outLoc, inMap,
    ]);
  }
  const csv = '\uFEFF' + rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `근태_${esc(emp.name)}_${ATT_S.year}-${padN(ATT_S.month)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast('✓ CSV 파일을 다운로드했습니다');
}

function renderAll() {
  renderHome();
  renderNotice();
  renderWeekAtnd();
  renderCalendar();
  renderWeekSchedule();
  renderLeave();
  renderApproval();
  renderFolderTabs();
  renderFiles();
  renderDirectory();
  renderAttendance();
}

