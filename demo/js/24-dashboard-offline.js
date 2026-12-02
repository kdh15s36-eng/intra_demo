// SCV NET v2 · 24-dashboard-offline — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 👔 관리자 현황판 (홈) ==============
async function renderAdminDashboard() {
  const card = document.getElementById('adminDashCard');
  if (!card || !S.user) return;
  const isAdmin = S.user.role === 'ADMIN' || S.user.role === 'HR';
  card.style.display = isAdmin ? '' : 'none';
  if (!isAdmin) return;

  const p = n => String(n).padStart(2, '0');
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${p(now.getMonth()+1)}-${p(now.getDate())}`;
  document.getElementById('adminDashDate').textContent = `${now.getMonth()+1}월 ${now.getDate()}일 기준`;

  // 1) 오늘 출근 현황
  const { data: todayAtt } = await sb.from('attendance')
    .select('user_id, check_in_at, att_type, holiday_type')
    .eq('work_date', todayStr);
  const attMap = {};
  (todayAtt || []).forEach(r => { attMap[r.user_id] = r; });

  // 오늘의 주간 스케줄 조회 (D.O/휴가 구분용)
  const dowToday = now.getDay();
  const mondayT = new Date(now);
  mondayT.setDate(now.getDate() + (dowToday === 0 ? -6 : 1 - dowToday));
  const wkToday = `${mondayT.getFullYear()}-${p(mondayT.getMonth()+1)}-${p(mondayT.getDate())}`;
  const dayIdxToday = (dowToday + 6) % 7; // 월=0 ... 일=6
  const { data: schToday } = await sb.from('weekly_schedules')
    .select('user_id, type')
    .eq('week_start', wkToday)
    .eq('day_index', dayIdxToday);
  const schMap = {};
  (schToday || []).forEach(r => { schMap[r.user_id] = r.type; });

  const activeEmps = EMPLOYEES.filter(e => e.uid);
  let checkedIn = 0, onLeave = 0, onDayoff = 0;
  const notChecked = [];      // 진짜 미출근 (근무일인데 체크 안 함)
  const dayoffNames = [];     // D.O
  activeEmps.forEach(e => {
    const r = attMap[e.uid];
    const sch = schMap[e.uid];
    // 휴가 (attendance 또는 스케줄 기준)
    if ((r && r.att_type === '휴가') || sch === 'leave') { onLeave++; return; }
    // 지정 휴일
    if (r && r.holiday_type) return;
    // D.O (스케줄상 휴무)
    if (sch === 'off') { onDayoff++; dayoffNames.push(e.name); return; }
    // 출근 체크됨
    if (r && r.check_in_at) { checkedIn++; return; }
    // 그 외 = 진짜 미출근
    notChecked.push(e.name);
  });
  document.getElementById('dashCheckedIn').textContent = checkedIn;
  document.getElementById('dashTotalEmp').textContent = activeEmps.length;
  const offTxt = onDayoff > 0 ? ` · D.O ${onDayoff}명` : '';
  document.getElementById('dashOnLeave').textContent = `휴가 ${onLeave}명${offTxt}`;
  const ncEl = document.getElementById('dashNotCheckedIn');
  const doStr = dayoffNames.length > 0 ? `<div style="margin-top:6px;color:var(--text-dim)">🟨 D.O: ${dayoffNames.join(', ')}</div>` : '';
  if (notChecked.length > 0 && now.getHours() >= 11) {
    ncEl.style.display = '';
    ncEl.style.background = '#fef2f2';
    ncEl.style.border = '1px solid #fecaca';
    ncEl.style.color = '#7f1d1d';
    ncEl.innerHTML = `⚠️ <b>오전 11시 기준 미출근 (${notChecked.length}명)</b>: ${notChecked.join(', ')}${doStr}`;
  } else if (notChecked.length > 0 || dayoffNames.length > 0) {
    ncEl.style.display = '';
    ncEl.style.background = 'var(--bg-2)';
    ncEl.style.border = '1px solid var(--border)';
    ncEl.style.color = 'var(--text-dim)';
    ncEl.innerHTML = (notChecked.length > 0 ? `미출근 ${notChecked.length}명: ${notChecked.join(', ')}` : '전원 출근/휴무 처리됨') + doStr;
  } else {
    ncEl.style.display = 'none';
  }

  // 2) 이번 주 주간업무 (월요일 기준)
  const dow = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() + (dow === 0 ? -6 : 1 - dow));
  const wk = `${monday.getFullYear()}-${p(monday.getMonth()+1)}-${p(monday.getDate())}`;
  const { data: wr } = await sb.from('weekly_reports').select('dept').eq('week_start', wk);
  const doneDepts = new Set((wr || []).map(r => r.dept));
  const allDepts = [...new Set(EMPLOYEES.map(e => e.dept).filter(d => d && d !== '경영진'))];
  document.getElementById('dashWeeklyDone').textContent = doneDepts.size;
  document.getElementById('dashWeeklyTotal').textContent = allDepts.length;
  const missing = allDepts.filter(d => !doneDepts.has(d));
  document.getElementById('dashWeeklyMissing').textContent = missing.length > 0 ? `미제출: ${missing.join(', ')}` : '';

  // 3) 이번 달 사고
  const monthStart = `${now.getFullYear()}-${p(now.getMonth()+1)}-01T00:00:00+09:00`;
  const { data: incs } = await sb.from('incidents')
    .select('cost').gte('occurred_at', monthStart);
  const incCount = (incs || []).length;
  const incCost = (incs || []).reduce((s, r) => s + (r.cost || 0), 0);
  document.getElementById('dashIncCount').textContent = incCount;
  document.getElementById('dashIncCost').textContent = `비용 ${incCost.toLocaleString('ko-KR')}원`;
}

// ============== 출퇴근 상태 (오늘 날짜) ==============
// persistAttendanceState는 더 이상 사용 안 함 (checkIn/checkOut에서 DB 직접 저장)
function persistAttendanceState() { /* 백엔드 이전 완료 - no-op */ }

// loadAttendanceState는 fetchTodayAttendance로 대체됨 (하위 호환용 래퍼)
async function loadAttendanceState() {
  await fetchTodayAttendance();
}

function updateAttendanceUI() {
  const pad = n => String(n).padStart(2, '0');
  if (S.checkInAt) {
    const inT = formatTime(S.checkInAt);
    const inEl = document.getElementById('atndCheckIn');
    if (inEl) inEl.textContent = inT;
    const homeT = document.getElementById('homeCheckInTime');
    if (homeT) homeT.textContent = `${inT} 출근`;
  }
  if (S.checkOutAt) {
    const outEl = document.getElementById('atndCheckOut');
    if (outEl) outEl.textContent = formatTime(S.checkOutAt);
    if (S.checkInAt) {
      // 퇴근 때 저장한 근무시간(점심 차감 반영)을 우선 사용 → 퇴근 직후·새로고침 후 표시가 같도록
      const wm = (S.todayWorkMin != null) ? S.todayWorkMin : heroWorkMinutes();
      const h = Math.floor(wm / 60);
      const m = wm % 60;
      const w = document.getElementById('atndWork');
      if (w) w.textContent = `${pad(h)}:${pad(m)}`;
      const hw = document.getElementById('homeWorkTime');
      if (hw) hw.textContent = `${h}시간 ${m}분`;
    }
    const inBtn = document.getElementById('checkInBtn');
    if (inBtn) {
      inBtn.style.display = 'inline-flex';
      inBtn.textContent = '✓ 출근 완료';
      inBtn.disabled = true;
    }
    const outBtn = document.getElementById('checkOutBtn');
    if (outBtn) outBtn.style.display = 'none';
  } else if (S.checkedIn && S.checkInAt) {
    const inBtn = document.getElementById('checkInBtn');
    const outBtn = document.getElementById('checkOutBtn');
    if (inBtn) inBtn.style.display = 'none';
    if (outBtn) outBtn.style.display = 'inline-flex';
  } else if (!S.checkInAt) {
    // 미출근 (날짜가 바뀐 경우 포함) → 처음 상태로
    const setT = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    setT('atndCheckIn', '--:--'); setT('atndCheckOut', '--:--'); setT('atndWork', '--');
    setT('homeWorkTime', '미출근'); setT('homeCheckInTime', '출근 버튼을 눌러주세요');
    const inBtn = document.getElementById('checkInBtn');
    if (inBtn) { inBtn.style.display = 'inline-flex'; inBtn.textContent = '✓ 출근하기'; inBtn.disabled = false; }
    const outBtn = document.getElementById('checkOutBtn');
    if (outBtn) outBtn.style.display = 'none';
  }
  renderHeroWork();
}

// checkIn, checkOut — Supabase 백엔드 연동 버전
// ===== 오프라인 체크인 큐 (전파 약한 예식장 대응) =====
const OFFLINE_QUEUE_KEY = 'scv-offline-attendance';
function loadOfflineQueue() {
  try { return JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]'); } catch (e) { return []; }
}
function saveOfflineQueue(q) {
  try { localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(q)); } catch (e) {}
}
function enqueueOfflineAttendance(payload) {
  const q = loadOfflineQueue();
  // 같은 날짜 중복 방지: 기존 것 교체
  const idx = q.findIndex(p => p.user_id === payload.user_id && p.work_date === payload.work_date && p._kind === payload._kind);
  if (idx >= 0) q[idx] = payload; else q.push(payload);
  saveOfflineQueue(q);
  updateOfflineBadge();
}
function updateOfflineBadge() {
  const q = loadOfflineQueue();
  const el = document.getElementById('offlineQueueBadge');
  if (el) { el.style.display = q.length > 0 ? 'inline-flex' : 'none'; el.textContent = `📡 미전송 ${q.length}건`; }
}
// 네트워크 오류인지 판별 (서버 응답 오류가 아니라 연결 실패)
function isNetworkError(err) {
  if (!err) return false;
  const m = (err.message || '').toLowerCase();
  return !navigator.onLine || m.includes('failed to fetch') || m.includes('networkerror') || m.includes('load failed');
}
// 큐 재전송 (온라인 복귀 시 / 앱 시작 시)
let _flushingQueue = false;
async function flushOfflineQueue() {
  if (_flushingQueue || !navigator.onLine || !S.user) return;
  const q = loadOfflineQueue();
  if (q.length === 0) return;
  _flushingQueue = true;
  const remaining = [];
  let sent = 0;
  for (const p of q) {
    const { _kind, ...row } = p;
    try {
      const { error } = await sb.from('attendance').upsert(row, { onConflict: 'user_id,work_date' });
      if (error) { remaining.push(p); } else { sent++; }
    } catch (e) { remaining.push(p); }
  }
  saveOfflineQueue(remaining);
  updateOfflineBadge();
  _flushingQueue = false;
  if (sent > 0) {
    toast(`📡 오프라인 출퇴근 ${sent}건이 서버에 전송되었습니다`);
    if (typeof renderWeekAtnd === 'function') renderWeekAtnd();
  }
}
// 온라인 복귀 감지
window.addEventListener('online', () => { updateOfflineBadge(); flushOfflineQueue(); });

async function checkIn() {
  if (!S.user) { toast('⚠️ 로그인이 필요합니다'); return; }
  const inBtn = document.getElementById('checkInBtn');
  if (inBtn) inBtn.disabled = true;
  try {
    // 오늘 기록 먼저 확인 — 다른 기기·새로고침 전 화면에서 다시 눌러도 출근 시각을 덮어쓰지 않도록
    let todayRow = null;
    try {
      const n0 = new Date();
      const { data: ex, error: exErr } = await sb.from('attendance')
        .select('check_in_at, check_out_at, att_type')
        .eq('user_id', S.user.uid)
        .eq('work_date', dKey(n0.getFullYear(), n0.getMonth() + 1, n0.getDate()))
        .maybeSingle();
      if (!exErr) todayRow = ex;
    } catch (e) { /* 오프라인 → 아래 기존 흐름(오프라인 저장)으로 */ }
    if (todayRow && todayRow.check_in_at) {
      await fetchTodayAttendance();
      toast(`이미 ${formatTime(new Date(todayRow.check_in_at))}에 출근 처리되어 있어요`);
      return;
    }
    const keepHalfDay = !!(todayRow && todayRow.att_type === '반차');   // 반차 날은 근태 종류 '반차' 유지
    if (todayRow && (todayRow.att_type === '휴가' || todayRow.att_type === '병가')) {
      if (!confirm(`오늘은 ${todayRow.att_type}로 등록되어 있어요.\n그래도 출근 처리할까요?`)) return;
    }
    // GPS 근무지 체크 (근무지 등록된 경우만 · 신뢰 기기는 건너뜀)
    let gpsInfo = null;
    if (WORKSITES.length > 0 && !isTrustedDevice()) {
      try {
        toast('📍 위치 확인 중...');
        gpsInfo = await checkWorksiteLocation();
      } catch (e) {
        if (e.outOfRange) {
          // PC 등 위치 부정확한 기기 배려: 차단 대신 확인 후 진행 (근무지 밖 기록으로 남김)
          const ok = confirm(`${e.message}\n\nPC나 실내에서는 위치가 부정확할 수 있어요.\n그래도 출근 처리할까요? (근무지 밖 기록으로 남습니다)`);
          if (!ok) return;
          gpsInfo = { lat: e.lat, lon: e.lon, distance: e.distance, worksite: e.worksite, outOfRange: true };
        } else {
          // 위치 자체를 못 가져온 경우(권한 거부 등)도 확인 후 진행 허용
          const ok = confirm(`${e.message}\n\n위치 없이 출근 처리할까요?`);
          if (!ok) return;
        }
      }
    }
    const now = new Date();
    const today = dKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
    const payload = {
      user_id: S.user.uid,
      work_date: today,
      check_in_at: now.toISOString(),
      att_type: '근무',
      checked: true,
    };
    if (keepHalfDay) delete payload.att_type;
    if (gpsInfo) {
      payload.check_in_lat = gpsInfo.lat;
      payload.check_in_lng = gpsInfo.lon;
    }
    try {
      const { error } = await sb.from('attendance').upsert(payload, { onConflict: 'user_id,work_date' });
      if (error) {
        if (isNetworkError(error)) throw error;
        toast('⚠️ 출근 처리 실패: ' + error.message); return;
      }
    } catch (netErr) {
      if (isNetworkError(netErr)) {
        enqueueOfflineAttendance({ ...payload, _kind: 'in' });
        S.checkedIn = true; S.checkInAt = now;
        const t0 = formatTime(now);
        const ci0 = document.getElementById('atndCheckIn'); if (ci0) ci0.textContent = t0;
        const inB = document.getElementById('checkInBtn'); if (inB) inB.style.display = 'none';
        const outB = document.getElementById('checkOutBtn'); if (outB) outB.style.display = 'inline-flex';
        toast('📡 오프라인 상태예요. 출근을 저장해뒀다가 연결되면 자동 전송할게요');
        renderHeroWork('in');
        return;
      }
      throw netErr;
    }

    S.checkedIn = true;
    S.checkInAt = now;
    const t = formatTime(now);
    const ci = document.getElementById('atndCheckIn'); if (ci) ci.textContent = t;
    const hci = document.getElementById('homeCheckInTime'); if (hci) hci.textContent = `${t} 출근`;
    const hwt = document.getElementById('homeWorkTime'); if (hwt) hwt.textContent = '0시간 0분';
    if (inBtn) inBtn.style.display = 'none';
    const outBtn = document.getElementById('checkOutBtn'); if (outBtn) outBtn.style.display = 'inline-flex';
    renderWeekAtnd();
    renderHeroWork('in');
    if (gpsInfo && gpsInfo.outOfRange) toast(`✓ 출근 처리되었습니다 (근무지 밖 ${gpsInfo.distance}m)`);
    else if (gpsInfo) toast(`✓ "${gpsInfo.worksite.name}"에서 출근 처리되었습니다 (${gpsInfo.distance}m)`);
    else toast('✓ 출근 처리되었습니다');
  } catch (e) {
    console.error('출근 처리 예외:', e);
    toast('⚠️ 출근 처리 중 오류가 발생했습니다');
  } finally {
    if (inBtn) inBtn.disabled = false;
  }
}

async function checkOut() {
  if (!S.user) { toast('⚠️ 로그인이 필요합니다'); return; }
  if (!S.checkInAt) {
    await fetchTodayAttendance().catch(() => {});
    if (!S.checkInAt) { toast('오늘 출근 기록이 없어요. 출근부터 눌러주세요', true); return; }
    if (S.checkOutAt) { toast(`이미 ${formatTime(S.checkOutAt)}에 퇴근 처리되어 있어요`); return; }
  }
  if (!confirm('퇴근 처리 하시겠습니까?')) return;
  const outBtn = document.getElementById('checkOutBtn');
  if (outBtn) outBtn.disabled = true;
  try {
    // 퇴근 위치 기록 (근무지 이탈 시 확인 후 진행 — 퇴근 자체는 막지 않음 · 신뢰 기기는 건너뜀)
    let outGps = null;
    if (WORKSITES.length > 0 && !isTrustedDevice()) {
      try {
        toast('📍 위치 확인 중...');
        outGps = await checkWorksiteLocation();
      } catch (e) {
        if (e.outOfRange) {
          if (!confirm(`${e.message}\n\n근무지 밖에서 퇴근 처리하는 것으로 기록됩니다.\n계속하시겠습니까?`)) {
            if (outBtn) outBtn.disabled = false;
            return;
          }
          outGps = { lat: e.lat, lon: e.lon, distance: e.distance, worksite: e.worksite, outOfRange: true };
        } else {
          toast('⚠️ ' + e.message, true);
        }
      }
    }
    const now = new Date();
    const today = dKey(now.getFullYear(), now.getMonth() + 1, now.getDate());

    // 근무 시간 계산 (분)
    let workMin = 0;
    if (S.checkInAt) {
      workMin = Math.round((now - S.checkInAt) / 60000);
      if (workMin >= 360) workMin -= 60; // 6시간 이상 근무 시 점심 1시간 차감
      workMin = Math.max(0, workMin);
    }

    const updatePayload = {
      check_out_at: now.toISOString(),
      work_minutes: workMin,
    };
    if (outGps) {
      updatePayload.check_out_lat = outGps.lat;
      updatePayload.check_out_lng = outGps.lon;
    }
    try {
      const { error } = await sb.from('attendance').update(updatePayload).eq('user_id', S.user.uid).eq('work_date', today);
      if (error) {
        if (isNetworkError(error)) throw error;
        toast('⚠️ 퇴근 처리 실패: ' + error.message); return;
      }
    } catch (netErr) {
      if (isNetworkError(netErr)) {
        // 퇴근은 update지만, 큐에는 전체 행(upsert)으로 저장해 재전송 시 반영
        enqueueOfflineAttendance({
          user_id: S.user.uid, work_date: today,
          check_out_at: updatePayload.check_out_at, work_minutes: workMin,
          check_out_lat: updatePayload.check_out_lat, check_out_lng: updatePayload.check_out_lng,
          _kind: 'out',
        });
        S.checkedIn = false; S.checkOutAt = now; S.todayWorkMin = workMin;
        const co0 = document.getElementById('atndCheckOut'); if (co0) co0.textContent = formatTime(now);
        if (outBtn) outBtn.style.display = 'none';
        toast('📡 오프라인 상태예요. 퇴근을 저장해뒀다가 연결되면 자동 전송할게요');
        renderHeroWork('out');
        return;
      }
      throw netErr;
    }

    S.checkedIn = false;
    S.checkOutAt = now;
    S.todayWorkMin = workMin;
    const co = document.getElementById('atndCheckOut'); if (co) co.textContent = formatTime(now);
    if (S.checkInAt) {
      const h = Math.floor(workMin / 60), m = workMin % 60;
      const aw = document.getElementById('atndWork'); if (aw) aw.textContent = `${padN(h)}:${padN(m)}`;
      const hw = document.getElementById('homeWorkTime'); if (hw) hw.textContent = `${h}시간 ${m}분`;
    }
    if (outBtn) outBtn.style.display = 'none';
    const inBtn = document.getElementById('checkInBtn');
    if (inBtn) { inBtn.style.display = 'inline-flex'; inBtn.textContent = '✓ 출근 완료'; inBtn.disabled = true; }
    renderWeekAtnd();
    renderHeroWork('out');
    if (outGps && outGps.outOfRange) toast(`🏠 퇴근 처리되었습니다 (근무지 밖 ${outGps.distance}m)`);
    else if (outGps) toast(`🏠 "${outGps.worksite.name}"에서 퇴근 처리되었습니다. 수고하셨습니다!`);
    else toast('🏠 퇴근 처리되었습니다. 수고하셨습니다!');
  } catch (e) {
    console.error('퇴근 처리 예외:', e);
    toast('⚠️ 퇴근 처리 중 오류가 발생했습니다');
  } finally {
    if (outBtn) outBtn.disabled = false;
  }
}

// 스크립트 로드 시 자동 출퇴근 복원 — 로그인 후 fetchTodayAttendance로 처리됨

