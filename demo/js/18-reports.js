// SCV NET v2 · 18-reports — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 엑셀 다운로드 ==============
// 양식 엑셀: 회사 지출결의서 양식 그대로 (직원별 1시트)
async function exportExpenseExcel() {
  if (typeof XLSX === 'undefined') { toast('엑셀 라이브러리 로드 실패', true); return; }
  if (typeof JSZip === 'undefined') { toast('ZIP 라이브러리 로드 실패', true); return; }
  const period = document.getElementById('expExportPeriod').value;
  if (!period) { toast('정산 기간을 선택해주세요', true); return; }
  const userFilter = document.getElementById('expExportUser').value;
  const cardFilter = document.getElementById('expExportCardType').value;
  console.log('[exportExpenseExcel] 조건:', { period, userFilter, cardFilter });

  const { data, error } = await sbFetchAll(() => {
    let q = sb.from('expense_items')
      .select('*, user:profiles!user_id(name, dept, position)')
      .eq('settle_period', period)
      .eq('status', 'settled');
    if (userFilter) q = q.eq('user_id', userFilter);
    if (cardFilter !== 'all') q = q.eq('card_type', cardFilter);
    return q.order('user_id').order('spent_date').order('id');
  });
  console.log('[exportExpenseExcel] 결과:', { error, count: data ? data.length : 0 });
  if (error) { console.error(error); alert('데이터 조회 실패:\n' + (error.message || JSON.stringify(error))); return; }
  if (!data || data.length === 0) {
    const { data: allData } = await sb.from('expense_items')
      .select('id, settle_period, status, user_id, card_type, amount, description, user:profiles!user_id(name)')
      .eq('status', 'settled').limit(20);
    let detail = '';
    if (allData && allData.length > 0) {
      detail = '\n\n[정산 완료된 항목 실제 내역]\n' + allData.map(r =>
        `  · ${r.user?.name || r.user_id?.slice(0,8)} / 기간:${r.settle_period || '(없음)'} / ${r.card_type === 'company' ? '회사' : '개인'} / ${Number(r.amount).toLocaleString()}원`
      ).join('\n');
    }
    alert(
      '해당 조건의 정산 데이터가 없습니다.\n\n' +
      `조회 조건:\n  · 기간: ${period}\n  · 직원: ${userFilter ? (document.getElementById('expExportUser').selectedOptions[0]?.text || userFilter) : '(전체)'}\n  · 카드: ${cardFilter}\n\n` +
      `DB의 settled 항목: ${allData ? allData.length : '?'}건` + detail +
      (detail ? '\n\n→ 위 "기간"과 조회 "기간"이 다르거나, 직원 필터가 달라서 안 잡히는 것입니다.\n   직원을 "(전체 직원)"으로 두고, 기간을 위 내역의 기간과 맞춰보세요.' : '')
    );
    return;
  }

  // 직원·카드별 그룹화
  const groups = {};
  data.forEach(r => {
    const key = r.user_id + '_' + r.card_type;
    if (!groups[key]) groups[key] = { user: r.user, card_type: r.card_type, items: [] };
    groups[key].items.push(r);
  });

  toast('엑셀 파일 생성 중...');
  // 엑셀 1개에 모든 직원·카드 시트 (영수증 시트는 만들지 않음)
  const wb = XLSX.utils.book_new();
  Object.keys(groups).forEach(key => {
    const g = groups[key];
    const ws = buildExpenseSheetSimple(g, period);
    const sheetName = `${g.user.name}_${g.card_type === 'company' ? '회사' : '개인'}`.substring(0, 31);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  });
  const xlsxArray = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const xlsxBlob = new Blob([xlsxArray], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

  // ZIP 생성: 엑셀 + 영수증 사진들
  toast('영수증 사진 수집 중...');
  const zip = new JSZip();
  const xlsxName = `지출결의서_${period}_${userFilter ? data[0].user.name : "전체"}.xlsx`;
  zip.file(xlsxName, xlsxBlob);

  // 영수증 사진을 부서/직원별 폴더로 정리
  const receiptFolder = zip.folder('영수증');
  let downloaded = 0, missing = 0;
  for (const item of data) {
    if (!item.receipt_path) { missing++; continue; }
    try {
      const { data: blob, error: dlErr } = await sb.storage.from('documents').download(item.receipt_path);
      if (dlErr || !blob) { console.warn('영수증 다운로드 실패:', item.id, dlErr); missing++; continue; }
      const ext = item.receipt_path.includes('.') ? item.receipt_path.split('.').pop() : 'jpg';
      const safe = s => String(s || '').replace(/[/\\?%*:|"<>]/g, '_').substring(0, 40);
      const fname = `${safe(item.user.name)}_${item.spent_date}_${safe(item.description)}_${item.amount}원.${ext}`;
      // 직원별 폴더로 분류
      const userSubFolder = receiptFolder.folder(`${safe(item.user.name)}_${item.card_type === 'company' ? '회사' : '개인'}`);
      userSubFolder.file(fname, blob);
      downloaded++;
    } catch (e) {
      console.warn('영수증 다운로드 예외:', item.id, e);
      missing++;
    }
  }

  // 영수증 없는 항목 안내문 추가
  if (missing > 0) {
    let txt = '※ 영수증이 없거나 다운로드 실패한 항목 목록\n\n';
    data.filter(it => !it.receipt_path).forEach(it => {
      txt += `${it.user.name} · ${it.spent_date} · ${it.description} · ${(it.amount || 0).toLocaleString()}원\n`;
      if (it.receipt_reason) txt += `  → 사유: ${it.receipt_reason}\n`;
      txt += '\n';
    });
    receiptFolder.file('_영수증_없는_항목.txt', txt);
  }

  toast(`ZIP 압축 중... (영수증 ${downloaded}건${missing > 0 ? `, 누락 ${missing}건` : ''})`);
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `지출결의서_${period}_${userFilter ? data[0].user.name : "전체"}.zip`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
  toast(`✓ ZIP 다운로드 완료 (엑셀 1개 + 영수증 ${downloaded}건)`);
}

function openReportDownloadMenu() {
  openModal('reportMenuModal');
}

// ============== 📆 월간 근태 마감 리포트 ==============
async function downloadMonthlyAttReport() {
  if (typeof XLSX === 'undefined') { toast('엑셀 라이브러리 로드 실패', true); return; }
  const now = new Date();
  const defaultYM = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  const ym = prompt('몇 년 몇 월 리포트를 다운로드하시겠습니까? (YYYY-MM)', defaultYM);
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) { if (ym !== null) toast('YYYY-MM 형식으로 입력해주세요', true); return; }
  const [y, m] = ym.split('-').map(Number);
  const eom = new Date(y, m, 0).getDate();
  const start = `${ym}-01`, end = `${ym}-${String(eom).padStart(2,'0')}`;

  toast('근태 데이터 조회 중...');
  const { data: emps } = await sb.from('profiles')
    .select('id, employee_id, name, dept, position, annual_leave_days')
    .eq('is_active', true).order('employee_id');
  const { data: atts, error } = await sbFetchAll(() => sb.from('attendance')
    .select('user_id, work_date, att_type, holiday_type, check_in_at, check_out_at, work_minutes, is_late')
    .gte('work_date', start).lte('work_date', end)
    .order('work_date').order('user_id'));
  if (error || !emps) { toast('데이터 조회 실패', true); return; }

  const byUser = {};
  (atts || []).forEach(a => {
    if (!byUser[a.user_id]) byUser[a.user_id] = [];
    byUser[a.user_id].push(a);
  });

  const rows = [[`${y}년 ${m}월 근태 마감 리포트`],[],
    ['사번','이름','부서','직급','근무일수','총근무시간(h)','평균근무(h)','지각','휴가사용','누락','공휴일','휴일']];
  emps.forEach(e => {
    const list = byUser[e.id] || [];
    const workDays = list.filter(a => a.att_type === '근무').length;
    const totalMin = list.reduce((s, a) => s + (a.att_type === '근무' ? (a.work_minutes || 0) : 0), 0);
    const late = list.filter(a => a.is_late).length;
    const leave = list.filter(a => a.att_type === '휴가').length;
    const missing = list.filter(a => a.att_type === '누락').length;
    const pubHol = list.filter(a => a.holiday_type === '공휴일').length;
    const hol = list.filter(a => a.holiday_type === '휴일').length;
    rows.push([
      e.employee_id, e.name, e.dept || '', e.position || '',
      workDays, Math.round(totalMin / 6) / 10,
      workDays > 0 ? Math.round(totalMin / workDays / 6) / 10 : 0,
      late, leave, missing, pubHol, hol,
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 11 } }];
  ws['!cols'] = [{wch:10},{wch:9},{wch:10},{wch:8},{wch:9},{wch:12},{wch:11},{wch:6},{wch:9},{wch:6},{wch:7},{wch:6}];
  const hs = { font: { name: '맑은 고딕', sz: 11, bold: true }, alignment: { horizontal: 'center' },
    fill: { patternType: 'solid', fgColor: { rgb: 'D9E1F2' } },
    border: { top:{style:'thin'},bottom:{style:'thin'},left:{style:'thin'},right:{style:'thin'} } };
  for (let c = 0; c < 12; c++) {
    const addr = XLSX.utils.encode_cell({ r: 2, c });
    if (ws[addr]) ws[addr].s = hs;
  }
  const t = XLSX.utils.encode_cell({ r: 0, c: 0 });
  if (ws[t]) ws[t].s = { font: { name: '맑은 고딕', sz: 14, bold: true }, alignment: { horizontal: 'center' } };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `${y}년 ${m}월`);
  XLSX.writeFile(wb, `근태리포트_${ym}.xlsx`);
  toast('✓ 월간 근태 리포트 다운로드 완료');
}

// ============== 💾 전체 데이터 백업 ==============
async function downloadFullBackup() {
  if (typeof JSZip === 'undefined') { toast('ZIP 라이브러리 로드 실패', true); return; }
  if (!confirm('전체 데이터를 JSON 파일로 백업합니다.\n데이터 양에 따라 시간이 걸릴 수 있습니다. 진행하시겠습니까?')) return;

  const tables = ['profiles', 'attendance', 'notices', 'approvals', 'approval_flow',
    'monthly_schedules', 'weekly_schedules', 'expense_items', 'weekly_reports',
    'incidents', 'files', 'folders', 'worksites', 'holidays', 'notifications'];
  const zip = new JSZip();
  let okCnt = 0;
  for (const t of tables) {
    toast(`백업 중... ${t}`);
    try {
      // 1000건씩 페이징 (Supabase 기본 limit 대응)
      let all = [], from = 0;
      while (true) {
        const { data, error } = await sb.from(t).select('*').range(from, from + 999);
        if (error) { console.warn(`${t} 백업 실패:`, error); break; }
        all = all.concat(data || []);
        if (!data || data.length < 1000) break;
        from += 1000;
      }
      zip.file(`${t}.json`, JSON.stringify(all, null, 2));
      okCnt++;
    } catch (e) { console.warn(`${t} 백업 예외:`, e); }
  }
  const now = new Date();
  const p = n => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${p(now.getMonth()+1)}${p(now.getDate())}_${p(now.getHours())}${p(now.getMinutes())}`;
  zip.file('_backup_info.txt',
    `SCV NET 전체 백업\n생성일시: ${now.toLocaleString('ko-KR')}\n테이블 수: ${okCnt}/${tables.length}\n\n※ Storage 파일(영수증·첨부 등)은 포함되지 않습니다.\n※ 복원이 필요하면 각 JSON을 Supabase에 다시 INSERT해야 합니다.`);
  toast('압축 중...');
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SCV_NET_백업_${stamp}.zip`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
  toast(`✓ 백업 완료 (${okCnt}개 테이블)`);
}

// ============== 📊 연차관리대장 엑셀 다운로드 ==============
async function downloadLeaveLedger() {
  if (typeof XLSX === 'undefined') { toast('엑셀 라이브러리 로드 실패', true); return; }
  const year = new Date().getFullYear();
  const inputYear = prompt(`몇 년도 연차관리대장을 다운로드하시겠습니까?`, String(year));
  if (!inputYear) return;
  const y = parseInt(inputYear, 10);
  if (isNaN(y) || y < 2020 || y > 2100) { toast('올바른 연도를 입력해주세요', true); return; }

  toast(`${y}년 연차 데이터 조회 중...`);
  const { data: emps, error: empErr } = await sb.from('profiles')
    .select('id, employee_id, name, dept, position, annual_leave_days')
    .eq('is_active', true)
    .order('employee_id');
  if (empErr || !emps) { console.error(empErr); toast('직원 조회 실패', true); return; }

  // 연차 탭과 동일 기준: 승인된 휴가 결재 (반차 0.5일 · 병가/경조사/특별휴가는 연차 미차감)
  const { data: apvs, error: apvErr } = await sbFetchAll(() => sb.from('approvals')
    .select('id, requester_id, form_data, status, template')
    .eq('template', 'leave')
    .eq('status', 'approved')
    .order('id'));
  if (apvErr) { console.error(apvErr); toast('연차 데이터 조회 실패', true); return; }

  const leavesByUser = {};   // 달력 표시용 날짜 집합
  const usedByUser = {};     // 사용 일수 합계
  const pad2 = n => String(n).padStart(2, '0');
  (apvs || []).forEach(r => {
    const fd = r.form_data || {};
    const t = String(fd.type || '');
    if (t === '병가' || t === '경조사' || t === '특별휴가') return;   // 연차 미차감
    if (!fd.start) return;

    // 해당 연도에 걸친 날짜만 달력에 표시
    const s = new Date(fd.start);
    const e = new Date(fd.end || fd.start);
    if (isNaN(s) || isNaN(e)) return;
    let guard = 0;
    const d = new Date(s);
    let daysInYear = 0;
    while (d <= e && guard < 400) {
      if (d.getFullYear() === y) {
        const ds = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
        if (!leavesByUser[r.requester_id]) leavesByUser[r.requester_id] = new Set();
        leavesByUser[r.requester_id].add(ds);
        daysInYear++;
      }
      d.setDate(d.getDate() + 1);
      guard++;
    }
    if (daysInYear === 0) return;   // 다른 연도 건은 집계 제외

    // 사용 일수 (신청 일수 기준, 없으면 반차 0.5 / 그 외 날짜 수)
    let days = parseFloat(fd.days);
    if (isNaN(days)) days = t.includes('반차') ? 0.5 : daysInYear;
    usedByUser[r.requester_id] = (usedByUser[r.requester_id] || 0) + days;
  });

  toast('엑셀 파일 생성 중...');
  const wb = XLSX.utils.book_new();

  const fnt = (sz, bold) => ({ name: '맑은 고딕', sz: sz || 11, bold: !!bold });
  const border = { style: 'thin', color: { rgb: '000000' } };
  const allBorder = { top: border, bottom: border, left: border, right: border };
  const alignCC = { horizontal: 'center', vertical: 'center' };
  const fillGray = { patternType: 'solid', fgColor: { rgb: 'F2F2F2' } };
  const fillHeader = { patternType: 'solid', fgColor: { rgb: 'D9E1F2' } };
  const fillLeave = { patternType: 'solid', fgColor: { rgb: 'FCE4D6' } };

  const dates = [];
  const dd = new Date(y, 0, 1);
  const endD = new Date(y, 11, 31);
  while (dd <= endD) {
    dates.push(new Date(dd));
    dd.setDate(dd.getDate() + 1);
  }
  const p = n => String(n).padStart(2, '0');
  const dowKR = ['일', '월', '화', '수', '목', '금', '토'];

  const aoa = [];
  aoa.push([`${y}년 연차관리대장`]);
  const monthRow = ['', '', '', '', '', ''];
  let currentMonth = null;
  dates.forEach(d => {
    const m = d.getMonth() + 1;
    if (m !== currentMonth) { monthRow.push(`${m}월`); currentMonth = m; }
    else { monthRow.push(''); }
  });
  aoa.push(monthRow);
  const dayRow = ['성명', '부서', '직책', '발생', '사용', '잔여'];
  dates.forEach(d => dayRow.push(d.getDate()));
  aoa.push(dayRow);
  const dowRow = ['', '', '', '', '', ''];
  dates.forEach(d => dowRow.push(dowKR[d.getDay()]));
  aoa.push(dowRow);

  emps.forEach(emp => {
    const used = usedByUser[emp.id] || 0;
    const generated = emp.annual_leave_days || 0;
    const remaining = generated - used;
    const row = [emp.name, emp.dept || '', emp.position || '', generated, used, remaining];
    dates.forEach(d => {
      const dateStr = `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
      const isLeave = leavesByUser[emp.id] && leavesByUser[emp.id].has(dateStr);
      row.push(isLeave ? '●' : '');
    });
    aoa.push(row);
  });

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const merges = [];
  merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 5 + dates.length } });
  let mStart = 6, curMonth = 1;
  for (let i = 0; i < dates.length; i++) {
    const m = dates[i].getMonth() + 1;
    if (m !== curMonth) {
      merges.push({ s: { r: 1, c: mStart }, e: { r: 1, c: 6 + i - 1 } });
      mStart = 6 + i;
      curMonth = m;
    }
    if (i === dates.length - 1) {
      merges.push({ s: { r: 1, c: mStart }, e: { r: 1, c: 6 + i } });
    }
  }
  ws['!merges'] = merges;

  const cols = [
    { wch: 10 }, { wch: 12 }, { wch: 8 }, { wch: 6 }, { wch: 6 }, { wch: 6 },
  ];
  dates.forEach(() => cols.push({ wch: 3 }));
  ws['!cols'] = cols;
  ws['!rows'] = [{ hpt: 32 }, { hpt: 22 }, { hpt: 22 }, { hpt: 20 }];

  const cellAddr = (r, c) => XLSX.utils.encode_cell({ r, c });
  const setStyle = (addr, style) => { if (!ws[addr]) ws[addr] = { v: '', t: 's' }; ws[addr].s = style; };
  setStyle(cellAddr(0, 0), { font: fnt(16, true), alignment: alignCC });
  for (let c = 6; c < 6 + dates.length; c++) {
    setStyle(cellAddr(1, c), { font: fnt(11, true), alignment: alignCC, fill: fillHeader, border: allBorder });
  }
  for (let c = 0; c < 6; c++) {
    setStyle(cellAddr(2, c), { font: fnt(11, true), alignment: alignCC, fill: fillHeader, border: allBorder });
  }
  for (let c = 6; c < 6 + dates.length; c++) {
    setStyle(cellAddr(2, c), { font: fnt(9, true), alignment: alignCC, fill: fillHeader, border: allBorder });
  }
  for (let c = 0; c < 6; c++) {
    setStyle(cellAddr(3, c), { font: fnt(10), alignment: alignCC, fill: fillGray, border: allBorder });
  }
  for (let c = 6; c < 6 + dates.length; c++) {
    const dow = dates[c - 6].getDay();
    const fontColor = dow === 0 ? { rgb: 'DC2626' } : (dow === 6 ? { rgb: '2563EB' } : { rgb: '000000' });
    setStyle(cellAddr(3, c), {
      font: { name: '맑은 고딕', sz: 9, color: fontColor },
      alignment: alignCC, fill: fillGray, border: allBorder,
    });
  }
  emps.forEach((emp, i) => {
    const rowIdx = 4 + i;
    setStyle(cellAddr(rowIdx, 0), { font: fnt(10), alignment: alignCC, border: allBorder });
    setStyle(cellAddr(rowIdx, 1), { font: fnt(10), alignment: alignCC, border: allBorder });
    setStyle(cellAddr(rowIdx, 2), { font: fnt(10), alignment: alignCC, border: allBorder });
    setStyle(cellAddr(rowIdx, 3), { font: fnt(10, true), alignment: alignCC, border: allBorder });
    setStyle(cellAddr(rowIdx, 4), { font: fnt(10, true), alignment: alignCC, border: allBorder });
    setStyle(cellAddr(rowIdx, 5), { font: fnt(10, true), alignment: alignCC, border: allBorder });
    for (let c = 6; c < 6 + dates.length; c++) {
      const d = dates[c - 6];
      const dateStr = `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
      const isLeave = leavesByUser[emp.id] && leavesByUser[emp.id].has(dateStr);
      const style = { font: fnt(10, true), alignment: alignCC, border: allBorder };
      if (isLeave) style.fill = fillLeave;
      setStyle(cellAddr(rowIdx, c), style);
    }
  });

  XLSX.utils.book_append_sheet(wb, ws, `${y}년 연차관리대장`);
  XLSX.writeFile(wb, `${y}년_연차관리대장.xlsx`);
  toast('✓ 연차관리대장 다운로드 완료');
}

// 양식 시트 빌더 (단순 버전 — 영수증 시트 없음, ZIP 안에 사진 별도)
// 숫자 → 한글 금액 (예: 103200 → 일십만삼천이백)
function numToKoreanWon(num) {
  num = Math.floor(Math.abs(num || 0));
  if (num === 0) return '영';
  const dig = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
  const u1 = ['', '십', '백', '천'];
  const u4 = ['', '만', '억', '조', '경'];
  let result = '', gi = 0;
  while (num > 0) {
    let group = num % 10000, gs = '', g = group;
    for (let i = 0; i < 4; i++) {
      const d = g % 10;
      if (d > 0) gs = dig[d] + u1[i] + gs;
      g = Math.floor(g / 10);
    }
    if (group > 0) result = gs + u4[gi] + result;
    num = Math.floor(num / 10000);
    gi++;
  }
  return result;
}

function buildExpenseSheetSimple(group, period) {
  const { user, card_type, items } = group;
  const total = items.reduce((s, e) => s + (e.amount || 0), 0);
  const today = localDateOf(new Date());
  const mdKor = (ymd) => { if (!ymd) return ''; const p = String(ymd).split('-'); return p.length === 3 ? `${+p[1]}월 ${+p[2]}일` : ymd; };
  const ymdKor = (ymd) => { const p = String(ymd).split('-'); return p.length === 3 ? `${p[0]}년 ${+p[1]}월 ${+p[2]}일` : ymd; };

  // ── 스타일 정의 ──
  const F = (sz, bold, color) => ({ name: '맑은 고딕', sz, bold: !!bold, color: color ? { rgb: color } : undefined });
  const bd = (st) => ({ style: st, color: { rgb: '000000' } });
  const boxM = { top: bd('medium'), bottom: bd('medium'), left: bd('medium'), right: bd('medium') };
  const boxT = { top: bd('thin'), bottom: bd('thin'), left: bd('thin'), right: bd('thin') };
  const cc = { horizontal: 'center', vertical: 'center', wrapText: true };
  const lc = { horizontal: 'left', vertical: 'center', wrapText: true };
  const fillGray = { patternType: 'solid', fgColor: { rgb: 'D9D9D9' } };
  const fillYellow = { patternType: 'solid', fgColor: { rgb: 'FFF2CC' } };
  const fillTotal = { patternType: 'solid', fgColor: { rgb: 'F2F2F2' } };
  const fillDark = { patternType: 'solid', fgColor: { rgb: '7F7F7F' } };

  const N = Math.max(items.length, 1);
  // 행 인덱스 (0-based)
  const rHeader = 7;
  const rData0 = 8;
  const rTotal = rData0 + N;
  const rReqLine = rTotal + 1;
  const rReqDate = rTotal + 2;
  const rReceipt = rTotal + 3;
  const rFooter = rTotal + 5;
  const lastRow = rFooter + 1;
  const NCOL = 43; // A~AQ

  const ws = {};
  const A = (r, c) => XLSX.utils.encode_cell({ r, c });
  const put = (r, c, v, opts) => {
    opts = opts || {};
    const cell = { v: v == null ? '' : v, t: typeof v === 'number' ? 'n' : 's' };
    if (opts.z) cell.z = opts.z;
    cell.s = { font: opts.font || F(11), alignment: opts.align || cc };
    if (opts.border) cell.s.border = opts.border;
    if (opts.fill) cell.s.fill = opts.fill;
    ws[A(r, c)] = cell;
  };
  // 병합 범위 전체에 테두리 채우기(빈 셀 포함) → 박스 외곽선 표시
  const fillBox = (r1, c1, r2, c2, border) => {
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) {
      const ad = A(r, c);
      if (!ws[ad]) ws[ad] = { v: '', t: 's', s: {} };
      ws[ad].s = ws[ad].s || {};
      ws[ad].s.border = border;
    }
  };

  const merges = [];
  const M = (r1, c1, r2, c2) => merges.push({ s: { r: r1, c: c1 }, e: { r: r2, c: c2 } });

  // ── 제목 ──
  M(1, 1, 2, 31);
  put(1, 1, '지 출 결 의 서', { font: F(22, true), align: cc });

  // ── 작성일 / 결재란 ──
  fillBox(3, 1, 3, 5, boxM); put(3, 1, '작 성 일', { font: F(11, true), fill: fillGray, border: boxM }); M(3, 1, 3, 5);
  fillBox(3, 6, 3, 20, boxM); put(3, 6, today, { border: boxM }); M(3, 6, 3, 20);
  fillBox(3, 21, 5, 22, boxM); put(3, 21, '결\n재', { font: F(11, true), fill: fillGray, border: boxM }); M(3, 21, 5, 22);
  [['담  당', 23], ['팀  장', 26], ['대  표', 29]].forEach(([t, c]) => {
    fillBox(3, c, 3, c + 2, boxM); put(3, c, t, { font: F(11, true), fill: fillGray, border: boxM }); M(3, c, 3, c + 2);
    fillBox(4, c, 5, c + 2, boxT); M(4, c, 5, c + 2);
  });

  // ── 부서/작성자 ──
  fillBox(4, 1, 4, 5, boxM); put(4, 1, '부서/소속', { font: F(11, true), fill: fillGray, border: boxM }); M(4, 1, 4, 5);
  fillBox(4, 6, 4, 20, boxM); put(4, 6, user.dept || '-', { border: boxM }); M(4, 6, 4, 20);
  fillBox(5, 1, 5, 5, boxM); put(5, 1, '작 성 자', { font: F(11, true), fill: fillGray, border: boxM }); M(5, 1, 5, 5);
  fillBox(5, 6, 5, 20, boxM); put(5, 6, user.name, { border: boxM }); M(5, 6, 5, 20);

  // ── 지출 금액 ──
  fillBox(6, 1, 6, 5, boxM); put(6, 1, '지출 금액', { font: F(11, true), fill: fillGray, border: boxM }); M(6, 1, 6, 5);
  fillBox(6, 6, 6, 8, boxM); put(6, 6, '일 금', { border: boxM }); M(6, 6, 6, 8);
  fillBox(6, 9, 6, 16, boxM); put(6, 9, numToKoreanWon(total), { fill: fillYellow, border: boxM }); M(6, 9, 6, 16);
  fillBox(6, 17, 6, 20, boxM); put(6, 17, '원 정', { border: boxM }); M(6, 17, 6, 20);
  fillBox(6, 21, 6, 23, boxM); put(6, 21, '( ₩', { border: boxM }); M(6, 21, 6, 23);
  fillBox(6, 24, 6, 30, boxM); put(6, 24, total, { fill: fillYellow, border: boxM, z: '#,##0' }); M(6, 24, 6, 30);
  put(6, 31, ')', { border: boxM });

  // ── 카드 종류 라벨 (표 좌측 세로 병합) ──
  fillBox(rHeader, 1, rTotal, 5, boxM);
  put(rHeader, 1, card_type === 'company' ? '회사 카드' : '개인 카드', { font: F(11, true), fill: fillGray, border: boxM });
  M(rHeader, 1, rTotal, 5);

  // ── 표 헤더 ──
  const headers = [['일자', 6, 8], ['구분', 9, 11], ['적요', 12, 20], ['금액', 21, 24], ['비고', 25, 31]];
  headers.forEach(([t, c1, c2]) => {
    fillBox(rHeader, c1, rHeader, c2, boxM); put(rHeader, c1, t, { font: F(11, true), fill: fillGray, border: boxM }); M(rHeader, c1, rHeader, c2);
  });

  // ── 데이터 행 ──
  for (let i = 0; i < N; i++) {
    const r = rData0 + i;
    const e = items[i];
    let note = '';
    if (e) {
      note = e.note || '';
      if (e.receipt_reason) note = (note ? note + ' / ' : '') + '※' + e.receipt_reason;
      if (e.receipt_path) note = (note ? note + ' / ' : '') + '📷영수증';
    }
    fillBox(r, 6, r, 8, boxT); put(r, 6, e ? mdKor(e.spent_date) : '', { font: F(9), border: boxT }); M(r, 6, r, 8);
    fillBox(r, 9, r, 11, boxT); put(r, 9, e ? (e.category || '') : '', { font: F(9), border: boxT }); M(r, 9, r, 11);
    fillBox(r, 12, r, 20, boxT); put(r, 12, e ? e.description : '', { font: F(9), align: lc, border: boxT }); M(r, 12, r, 20);
    fillBox(r, 21, r, 24, boxT); put(r, 21, e ? (e.amount || 0) : '', { font: F(9), border: boxT, z: '#,##0' }); M(r, 21, r, 24);
    fillBox(r, 25, r, 31, boxT); put(r, 25, note, { font: F(9), border: boxT }); M(r, 25, r, 31);
  }

  // ── TOTAL 행 ──
  fillBox(rTotal, 6, rTotal, 20, boxT); put(rTotal, 6, 'TOTAL', { font: F(9), fill: fillTotal, border: boxT }); M(rTotal, 6, rTotal, 20);
  fillBox(rTotal, 21, rTotal, 24, boxT); put(rTotal, 21, total, { font: F(9), fill: fillTotal, border: boxT, z: '#,##0' }); M(rTotal, 21, rTotal, 24);
  fillBox(rTotal, 25, rTotal, 31, boxT); put(rTotal, 25, '', { font: F(9), fill: fillTotal, border: boxT }); M(rTotal, 25, rTotal, 31);

  // ── 하단 문구/날짜/영수인/회사명 ──
  put(rReqLine, 1, '위 금액을 청구하오니 결재 바랍니다.', { font: F(10), align: lc }); M(rReqLine, 1, rReqLine, 31);
  put(rReqDate, 1, ymdKor(today), { font: F(10), align: cc }); M(rReqDate, 1, rReqDate, 31);
  put(rReceipt, 19, '영 수 인 :', { font: F(9), align: { horizontal: 'right', vertical: 'center' } }); M(rReceipt, 19, rReceipt, 23);
  put(rReceipt, 24, user.name, { font: F(9), align: cc }); M(rReceipt, 24, rReceipt, 28);
  put(rReceipt, 29, '(인)', { font: F(9), align: cc }); M(rReceipt, 29, rReceipt, 31);
  put(rFooter, 1, '(주) 더에스씨브이', { font: F(12, true, 'FFFFFF'), align: { horizontal: 'right', vertical: 'center' }, fill: fillDark }); M(rFooter, 1, rFooter, 31);

  ws['!ref'] = `A1:${XLSX.utils.encode_col(NCOL - 1)}${lastRow + 1}`;
  ws['!merges'] = merges;
  ws['!cols'] = Array.from({ length: NCOL }, () => ({ wch: 3.13 }));
  ws['!rows'] = Array.from({ length: lastRow + 1 }, () => ({ hpt: 30 }));

  return ws;
}

// 한 직원·한 카드 종류의 양식 시트 생성 (영수증 첨부 별도 시트로)
async function buildExpenseSheetWithReceipts(wb, group, period) {
  const { user, card_type, items } = group;
  const total = items.reduce((s, e) => s + (e.amount || 0), 0);
  const today = localDateOf(new Date());

  const fnt = (sz, bold) => ({ name: '맑은 고딕', sz: sz || 11, bold: !!bold });
  const border = { style: 'thin', color: { rgb: '000000' } };
  const allBorder = { top: border, bottom: border, left: border, right: border };
  const alignCC = { horizontal: 'center', vertical: 'center', wrapText: true };
  const alignLC = { horizontal: 'left', vertical: 'center', wrapText: true };
  const alignRC = { horizontal: 'right', vertical: 'center' };
  const fillGray = { patternType: 'solid', fgColor: { rgb: 'F2F2F2' } };

  // 양식 행 인덱스 (0-based)
  // 0: 빈
  // 1: 제목 (B~G 병합)
  // 2: 빈
  // 3: 작성일·날짜·결재박스 (B~C 라벨, D~F 날짜, G 결재라벨, H 담당, I 팀장, J 대표)
  // 4: 부서/소속
  // 5: 작성자
  // 6: 지출금액 (B~C 라벨, D 일금, E 금액, F 원정, G 괄호금액)
  // 7: 표 헤더 (B 카드종류, C 일자, D 구분, E 적요, F 금액, G 비고)
  // 8~: 데이터
  // TOTAL 행
  // 청구 문구·날짜·영수인·회사명

  const aoa = [];
  aoa.push(['']);
  aoa.push(['', '지 출 결 의 서']);
  aoa.push(['']);
  aoa.push(['', '작 성 일', '', today, '', '', '결\n재', '담  당', '팀  장', '대  표']);
  aoa.push(['', '부서/소속', '', user.dept || '-']);
  aoa.push(['', '작 성 자', '', user.name]);
  aoa.push(['', '지출 금액', '', '일 금', total, '원 정', `( ₩${total.toLocaleString()} )`]);
  aoa.push(['', card_type === 'company' ? '회사 카드' : '개인 카드', '일자', '구분', '적요', '금액', '비고']);
  items.forEach(e => {
    let note = e.note || '';
    if (e.receipt_reason) note = (note ? note + ' / ' : '') + '※' + e.receipt_reason;
    if (e.receipt_path) note = (note ? note + ' / ' : '') + '📷 영수증';
    aoa.push(['', '', e.spent_date, e.category || '', e.description, e.amount, note]);
  });
  aoa.push(['', '', 'TOTAL', '', '', total, '']);
  aoa.push([]);
  aoa.push(['', '위 금액을 청구하오니 결재 바랍니다.']);
  aoa.push(['', today]);
  aoa.push([]);
  aoa.push(['', '', '', '', '영 수 인 :', user.name, '(인)']);
  aoa.push([]);
  aoa.push(['', '(주) 더에스씨브이']);

  const ROW_TITLE = 1;
  const ROW_DATE = 3;
  const ROW_DEPT = 4;
  const ROW_AUTHOR = 5;
  const ROW_AMOUNT = 6;
  const ROW_HEADER = 7;
  const ROW_DATA_START = 8;
  const ROW_DATA_END = ROW_DATA_START + items.length - 1;
  const ROW_TOTAL = ROW_DATA_END + 1;
  const ROW_REQ_LINE = ROW_TOTAL + 2;
  const ROW_REQ_DATE = ROW_REQ_LINE + 1;
  const ROW_RECEIPT = ROW_REQ_DATE + 2;
  const ROW_FOOTER = ROW_RECEIPT + 2;

  const ws = XLSX.utils.aoa_to_sheet(aoa);

  ws['!merges'] = [
    // 제목 B2:J2 (B~J 9열 병합)
    { s: { r: ROW_TITLE, c: 1 }, e: { r: ROW_TITLE, c: 9 } },
    // 작성일 라벨 B4:C4
    { s: { r: ROW_DATE, c: 1 }, e: { r: ROW_DATE, c: 2 } },
    // 작성일 값 D4:F4
    { s: { r: ROW_DATE, c: 3 }, e: { r: ROW_DATE, c: 5 } },
    // 부서 라벨 B5:C5
    { s: { r: ROW_DEPT, c: 1 }, e: { r: ROW_DEPT, c: 2 } },
    // 부서 값 D5:J5
    { s: { r: ROW_DEPT, c: 3 }, e: { r: ROW_DEPT, c: 9 } },
    // 작성자 라벨 B6:C6
    { s: { r: ROW_AUTHOR, c: 1 }, e: { r: ROW_AUTHOR, c: 2 } },
    // 작성자 값 D6:J6
    { s: { r: ROW_AUTHOR, c: 3 }, e: { r: ROW_AUTHOR, c: 9 } },
    // 지출금액 라벨 B7:C7
    { s: { r: ROW_AMOUNT, c: 1 }, e: { r: ROW_AMOUNT, c: 2 } },
    // 표 헤더 B8 카드종류는 단일
    // TOTAL 라벨 C~E 병합
    { s: { r: ROW_TOTAL, c: 2 }, e: { r: ROW_TOTAL, c: 4 } },
    // 청구 문구 B~J
    { s: { r: ROW_REQ_LINE, c: 1 }, e: { r: ROW_REQ_LINE, c: 9 } },
    // 회사명 B~J
    { s: { r: ROW_FOOTER, c: 1 }, e: { r: ROW_FOOTER, c: 9 } },
  ];

  // 데이터 행에 카드종류 라벨 칸(B열)을 첫 데이터 행으로 병합
  if (items.length > 0) {
    ws['!merges'].push({ s: { r: ROW_HEADER, c: 1 }, e: { r: ROW_DATA_END + 1, c: 1 } });
  }

  // 열 너비
  ws['!cols'] = [
    { wch: 2 },   // A
    { wch: 12 },  // B 카드종류·라벨
    { wch: 12 },  // C 일자/TOTAL
    { wch: 10 },  // D 구분
    { wch: 36 },  // E 적요
    { wch: 13 },  // F 금액
    { wch: 16 },  // G 비고
    { wch: 8 },   // H 담당
    { wch: 8 },   // I 팀장
    { wch: 8 },   // J 대표
  ];

  // 행 높이
  ws['!rows'] = [];
  ws['!rows'][ROW_TITLE] = { hpt: 36 };
  ws['!rows'][ROW_DATE] = { hpt: 32 };
  ws['!rows'][ROW_DEPT] = { hpt: 22 };
  ws['!rows'][ROW_AUTHOR] = { hpt: 22 };
  ws['!rows'][ROW_AMOUNT] = { hpt: 24 };
  ws['!rows'][ROW_HEADER] = { hpt: 24 };
  for (let i = ROW_DATA_START; i <= ROW_DATA_END; i++) ws['!rows'][i] = { hpt: 22 };
  ws['!rows'][ROW_TOTAL] = { hpt: 24 };

  // 스타일 헬퍼
  const setStyle = (addr, style) => {
    if (!ws[addr]) ws[addr] = { v: '', t: 's' };
    ws[addr].s = style;
  };
  const cellAddr = (r, c) => XLSX.utils.encode_cell({ r, c });

  // 제목
  setStyle(cellAddr(ROW_TITLE, 1), { font: fnt(20, true), alignment: alignCC });

  // 작성일 행 - 결재 박스
  setStyle(cellAddr(ROW_DATE, 1), { font: fnt(11, true), alignment: alignCC, fill: fillGray, border: allBorder });
  setStyle(cellAddr(ROW_DATE, 3), { font: fnt(11), alignment: alignCC, border: allBorder });
  [6, 7, 8, 9].forEach(c => {
    setStyle(cellAddr(ROW_DATE, c), { font: fnt(11, true), alignment: alignCC, fill: fillGray, border: allBorder });
  });

  // 부서·작성자·지출금액 라벨/값
  [ROW_DEPT, ROW_AUTHOR, ROW_AMOUNT].forEach(r => {
    setStyle(cellAddr(r, 1), { font: fnt(11, true), alignment: alignCC, fill: fillGray, border: allBorder });
    setStyle(cellAddr(r, 3), { font: fnt(11), alignment: alignCC, border: allBorder });
  });
  // 부서·작성자 값셀은 우측까지 테두리
  for (let c = 3; c <= 9; c++) {
    setStyle(cellAddr(ROW_DEPT, c), { font: fnt(11), alignment: alignCC, border: allBorder });
    setStyle(cellAddr(ROW_AUTHOR, c), { font: fnt(11), alignment: alignCC, border: allBorder });
  }
  // 지출 금액 칸 스타일
  setStyle(cellAddr(ROW_AMOUNT, 3), { font: fnt(11, true), alignment: alignCC, border: allBorder });
  setStyle(cellAddr(ROW_AMOUNT, 4), { font: fnt(11, true), alignment: alignRC, border: allBorder });
  setStyle(cellAddr(ROW_AMOUNT, 5), { font: fnt(11, true), alignment: alignCC, border: allBorder });
  setStyle(cellAddr(ROW_AMOUNT, 6), { font: fnt(11), alignment: alignCC, border: allBorder });
  if (ws[cellAddr(ROW_AMOUNT, 4)]) ws[cellAddr(ROW_AMOUNT, 4)].z = '#,##0';
  // 남은 칸 H,I,J 채움
  for (let c = 7; c <= 9; c++) {
    setStyle(cellAddr(ROW_AMOUNT, c), { font: fnt(11), alignment: alignCC, border: allBorder });
  }

  // 표 헤더
  setStyle(cellAddr(ROW_HEADER, 1), { font: fnt(11, true), alignment: alignCC, fill: fillGray, border: allBorder });
  [2, 3, 4, 5, 6].forEach(c => {
    setStyle(cellAddr(ROW_HEADER, c), { font: fnt(11, true), alignment: alignCC, fill: fillGray, border: allBorder });
  });

  // 데이터 행
  for (let r = ROW_DATA_START; r <= ROW_DATA_END; r++) {
    setStyle(cellAddr(r, 1), { border: allBorder, fill: fillGray });
    setStyle(cellAddr(r, 2), { font: fnt(10), alignment: alignCC, border: allBorder });
    setStyle(cellAddr(r, 3), { font: fnt(10), alignment: alignCC, border: allBorder });
    setStyle(cellAddr(r, 4), { font: fnt(10), alignment: alignLC, border: allBorder });
    setStyle(cellAddr(r, 5), { font: fnt(10, true), alignment: alignRC, border: allBorder });
    if (ws[cellAddr(r, 5)]) ws[cellAddr(r, 5)].z = '#,##0';
    setStyle(cellAddr(r, 6), { font: fnt(10), alignment: alignLC, border: allBorder });
  }

  // TOTAL 행
  setStyle(cellAddr(ROW_TOTAL, 1), { border: allBorder, fill: fillGray });
  setStyle(cellAddr(ROW_TOTAL, 2), { font: fnt(11, true), alignment: alignCC, fill: fillGray, border: allBorder });
  setStyle(cellAddr(ROW_TOTAL, 5), { font: fnt(11, true), alignment: alignRC, fill: fillGray, border: allBorder });
  if (ws[cellAddr(ROW_TOTAL, 5)]) ws[cellAddr(ROW_TOTAL, 5)].z = '#,##0';
  setStyle(cellAddr(ROW_TOTAL, 6), { border: allBorder, fill: fillGray });

  // 청구 문구·날짜
  setStyle(cellAddr(ROW_REQ_LINE, 1), { font: fnt(11, true), alignment: alignCC });
  setStyle(cellAddr(ROW_REQ_DATE, 1), { font: fnt(11), alignment: alignCC });

  // 영수인 행
  setStyle(cellAddr(ROW_RECEIPT, 4), { font: fnt(11, true), alignment: alignRC });
  setStyle(cellAddr(ROW_RECEIPT, 5), { font: fnt(11), alignment: alignCC });
  setStyle(cellAddr(ROW_RECEIPT, 6), { font: fnt(11), alignment: alignCC });

  // 회사명
  setStyle(cellAddr(ROW_FOOTER, 1), { font: fnt(11, true), alignment: alignCC });

  const sheetName = `${user.name}_${card_type === 'company' ? '회사' : '개인'}`.substring(0, 31);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);

  // 영수증 사진을 별도 시트로 첨부
  const receiptItems = items.filter(it => it.receipt_path);
  if (receiptItems.length > 0) {
    const receiptAoa = [];
    receiptAoa.push(['']);
    receiptAoa.push(['', `${user.name} - ${card_type === 'company' ? '회사' : '개인'} 카드 영수증`]);
    receiptAoa.push([]);
    receiptAoa.push(['', '일자', '구분', '적요', '금액', '영수증']);
    for (const it of receiptItems) {
      receiptAoa.push(['', it.spent_date, it.category || '', it.description, it.amount, '↓아래 이미지 참조']);
    }
    receiptAoa.push([]);
    receiptAoa.push(['', '※ 영수증 이미지는 별도 첨부됩니다. Storage URL로 접근 가능.']);
    for (const it of receiptItems) {
      receiptAoa.push([]);
      receiptAoa.push(['', `[${it.spent_date}] ${it.description} · ${(it.amount || 0).toLocaleString()}원`]);
      try {
        const { data: urlData } = await sb.storage.from('documents').createSignedUrl(it.receipt_path, 86400);
        if (urlData && urlData.signedUrl) {
          receiptAoa.push(['', urlData.signedUrl]);
        } else {
          receiptAoa.push(['', '(URL 생성 실패)']);
        }
      } catch (e) {
        receiptAoa.push(['', '(URL 생성 실패)']);
      }
    }
    const recWs = XLSX.utils.aoa_to_sheet(receiptAoa);
    recWs['!cols'] = [{ wch: 2 }, { wch: 14 }, { wch: 10 }, { wch: 30 }, { wch: 12 }, { wch: 50 }];
    // 제목 스타일
    setStyleOn(recWs, XLSX.utils.encode_cell({ r: 1, c: 1 }), { font: fnt(14, true), alignment: alignLC });
    // 헤더 스타일
    [1, 2, 3, 4, 5].forEach(c => {
      setStyleOn(recWs, XLSX.utils.encode_cell({ r: 3, c }), { font: fnt(11, true), alignment: alignCC, fill: fillGray, border: allBorder });
    });
    XLSX.utils.book_append_sheet(wb, recWs, (sheetName + '_영수증').substring(0, 31));
  }
}

function setStyleOn(ws, addr, style) {
  if (!ws[addr]) ws[addr] = { v: '', t: 's' };
  ws[addr].s = style;
}

// 한 직원·한 카드 종류의 양식 시트 생성 (구버전 - 호환용)
function buildExpenseSheet(group, period) {
  // 호환을 위해 유지하지만 사용 안 함
  const wb = XLSX.utils.book_new();
  buildExpenseSheetWithReceipts(wb, group, period);
  return wb.Sheets[wb.SheetNames[0]];
}

// 양식 엑셀: 결재별 1시트
function exportApvExpenseForm(data, from, to) {
  const wb = XLSX.utils.book_new();
  let sheetCount = 0;
  data.forEach(a => {
    if (!a.requester) return;
    let items = [];
    let cardType = 'personal'; // 결재는 보통 개인카드 환급
    if (a.template === 'monthly_expense' && a.form_data && Array.isArray(a.form_data.items)) {
      // 월말 정산: form_data.items에서 가져옴
      items = a.form_data.items.map(it => ({
        spent_date: it.date,
        category: it.category,
        description: it.description,
        amount: it.amount,
        note: it.note,
        receipt_reason: it.receipt_reason,
      }));
    } else if (a.template === 'expense' && a.form_data) {
      // 건by건 지출결의서: form_data를 1개 항목으로
      items = [{
        spent_date: a.form_data.date || localDateOf(a.submitted_at),
        category: a.form_data.category || a.form_data.type || '',
        description: a.form_data.purpose || a.form_data.detail || a.title || '',
        amount: parseInt(a.amount || a.form_data.amount || 0, 10),
        note: a.form_data.note || '',
      }];
    }
    if (items.length === 0) return;
    const group = {
      user: a.requester,
      card_type: cardType,
      items,
    };
    const period = localDateOf(a.submitted_at).substring(0, 7);
    const ws = buildExpenseSheet(group, period);
    let sheetName = `${a.requester.name}_${(a.doc_no || a.id).substring(0, 12)}`.substring(0, 31);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    sheetCount++;
  });
  if (sheetCount === 0) { toast('변환 가능한 항목이 없습니다', true); return; }
  const fname = `지출결재_${from}_${to}.xlsx`;
  XLSX.writeFile(wb, fname);
  toast(`✓ ${sheetCount}건 다운로드 완료`);
}

// 단순 표: 한 시트에 모두
function exportApvExpenseSimple(data, from, to) {
  const rows = [
    ['문서번호', '양식', '기안일', '부서', '기안자', '직급', '제목', '금액', '결재상태']
  ];
  let total = 0;
  data.forEach(a => {
    const amt = parseInt(a.amount || 0, 10);
    total += amt;
    rows.push([
      a.doc_no || '',
      a.template === 'monthly_expense' ? '월말 정산' : '지출결의서',
      localDateOf(a.submitted_at),
      a.requester ? a.requester.dept : '',
      a.requester ? a.requester.name : '',
      a.requester ? a.requester.position : '',
      a.title || '',
      amt,
      '승인',
    ]);
  });
  rows.push(['', '', '', '', '', '', '합계', total, '']);

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 14 }, { wch: 12 }, { wch: 11 }, { wch: 10 }, { wch: 10 },
    { wch: 8 }, { wch: 40 }, { wch: 12 }, { wch: 8 }
  ];
  // 헤더 스타일
  const headerStyle = {
    font: { name: '맑은 고딕', sz: 11, bold: true },
    alignment: { horizontal: 'center', vertical: 'center' },
    fill: { patternType: 'solid', fgColor: { rgb: 'F2F2F2' } },
    border: { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } },
  };
  for (let c = 0; c < 9; c++) {
    const addr = XLSX.utils.encode_cell({ r: 0, c });
    if (ws[addr]) ws[addr].s = headerStyle;
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `지출결재 ${from}~${to}`);
  XLSX.writeFile(wb, `지출결재_단순표_${from}_${to}.xlsx`);
  toast('✓ 단순 표 다운로드 완료');
}

// 결재 페이지 진입 시 다운로드 버튼 노출 갱신
// 단순 표: 모든 항목을 하나의 시트에 일괄 정리
async function exportExpenseExcelSimple() {
  if (typeof XLSX === 'undefined') { toast('엑셀 라이브러리 로드 실패', true); return; }
  const period = document.getElementById('expExportPeriod').value;
  if (!period) { toast('정산 기간을 선택해주세요', true); return; }
  const userFilter = document.getElementById('expExportUser').value;
  const cardFilter = document.getElementById('expExportCardType').value;
  console.log('[exportExpenseExcelSimple] 조건:', { period, userFilter, cardFilter });

  const { data, error } = await sbFetchAll(() => {
    let q = sb.from('expense_items')
      .select('*, user:profiles!user_id(name, dept, position)')
      .eq('settle_period', period)
      .eq('status', 'settled');
    if (userFilter) q = q.eq('user_id', userFilter);
    if (cardFilter !== 'all') q = q.eq('card_type', cardFilter);
    return q.order('user_id').order('spent_date').order('id');
  });
  console.log('[exportExpenseExcelSimple] 결과:', { error, count: data ? data.length : 0 });
  if (error) { console.error(error); alert('데이터 조회 실패:\n' + (error.message || JSON.stringify(error))); return; }
  if (!data || data.length === 0) {
    const { data: allData } = await sb.from('expense_items')
      .select('id, settle_period, status, user_id, card_type, amount, description')
      .eq('status', 'settled')
      .limit(20);
    console.log('[exportExpenseExcelSimple] settled 항목 전체:', allData);
    alert(
      '해당 조건의 정산 데이터가 없습니다.\n\n' +
      `조회 조건:\n  · 기간: ${period}\n  · 직원: ${userFilter || '(전체)'}\n  · 카드: ${cardFilter}\n\n` +
      `DB의 settled 항목: ${allData ? allData.length : '?'}건\n` +
      '개발자 콘솔(F12) 확인 부탁드립니다.'
    );
    return;
  }

  const rows = [
    ['정산기간', '부서', '직원', '직급', '일자', '카드종류', '구분', '적요', '금액', '비고', '영수증', '영수증사유']
  ];
  data.forEach(r => {
    rows.push([
      r.settle_period,
      r.user ? r.user.dept : '',
      r.user ? r.user.name : '',
      r.user ? r.user.position : '',
      r.spent_date,
      r.card_type === 'company' ? '회사' : '개인',
      r.category || '',
      r.description,
      r.amount || 0,
      r.note || '',
      r.receipt_path ? '있음' : '없음',
      r.receipt_reason || '',
    ]);
  });
  // 합계
  const total = data.reduce((s, r) => s + (r.amount || 0), 0);
  rows.push(['', '', '', '', '', '', '', '합계', total, '', '', '']);

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 9 }, { wch: 10 }, { wch: 9 }, { wch: 7 }, { wch: 11 },
    { wch: 8 }, { wch: 8 }, { wch: 30 }, { wch: 10 }, { wch: 18 }, { wch: 8 }, { wch: 24 }
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `${period} 지출`);
  const fname = `지출내역_${period}${userFilter ? '_' + (data[0].user.name) : '_전체'}.xlsx`;
  XLSX.writeFile(wb, fname);
  toast('✓ 단순 표 다운로드 완료');
}

