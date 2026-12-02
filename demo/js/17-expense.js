// SCV NET v2 · 17-expense — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 💳 지출 내역 (개인 가계부) ==============
let EXPENSES = [];           // 본인 지출 항목 목록
let _expFilter = 'all';      // 필터: all | company | personal
let _expScope = 'me';        // 범위: me | dept (LEAD 이상에서만 사용)
let _expScopeInit = false;   // 회계/관리자 기본 전체보기 1회 적용 플래그
let _expEditingId = null;    // 편집 중인 항목 ID (null이면 신규)
let _expReceiptFile = null;  // 업로드 대기 영수증 파일

// 사용자가 부서 전체 조회 권한이 있는지 (LEAD/ADMIN/HR/회계팀)
function canViewDeptExpenses() {
  if (!S.user) return false;
  return S.user.role === 'ADMIN' || S.user.role === 'HR' || S.user.role === 'LEAD' || S.user.dept === '회계팀';
}

// ===== 정산 기간: 전월 26일 ~ 당월 25일 (25일 마감) =====
// 예) '2026-11' 정산 = 2026-10-26 ~ 2026-11-25
let _expPeriodKey = null;    // 지출 화면에서 보고 있는 정산 기간 (null = 현재 기간)

function expDateFromStr(s) {
  const [y, m, d] = String(s || '').split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
// 날짜 → 소속 정산 기간 키 (26일 이후는 다음 달 기간)
function expPeriodOfDate(d) {
  let y = d.getFullYear(), m = d.getMonth() + 1;
  if (d.getDate() >= 26) { m++; if (m > 12) { m = 1; y++; } }
  return `${y}-${String(m).padStart(2, '0')}`;
}
function expShiftPeriodKey(key, delta) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
// 정산 기간 정보 (key 생략 시 오늘이 속한 기간)
function getExpensePeriod(key) {
  const now = new Date();
  const k = key || expPeriodOfDate(now);
  const [y, m] = k.split('-').map(Number);
  const start = new Date(y, m - 2, 26);
  const end = new Date(y, m - 1, 25);
  const deadline = new Date(y, m - 1, 25, 23, 59, 59);
  const ds = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return {
    year: y,
    month: m,
    periodKey: k,
    start, end, deadline,
    startKey: ds(start),
    endKey: ds(end),
    rangeLabel: `${start.getMonth() + 1}/${start.getDate()} ~ ${end.getMonth() + 1}/${end.getDate()}`,
    isCurrent: k === expPeriodOfDate(now),
    isClosed: now > deadline,
    daysToDeadline: Math.max(0, Math.ceil((deadline - now) / 86400000)),
  };
}
function getViewedExpensePeriod() {
  return getExpensePeriod(_expPeriodKey || undefined);
}
function shiftExpPeriod(delta) {
  const cur = getViewedExpensePeriod();
  const next = expShiftPeriodKey(cur.periodKey, delta);
  // 현재 기간보다 미래로는 이동하지 않음
  if (delta > 0 && cur.isCurrent) return;
  _expPeriodKey = next === expPeriodOfDate(new Date()) ? null : next;
  loadExpenses();
}
function goExpCurrentPeriod() {
  _expPeriodKey = null;
  loadExpenses();
}
function goExpPeriod(key) {
  _expPeriodKey = key === expPeriodOfDate(new Date()) ? null : key;
  loadExpenses();
}
// 항목을 정산할 수 있는지 (본인 = 모든 카드 / 회계·관리자 = 타인 회사카드)
function canSettleOthersCompany() {
  return !!S.user && (S.user.role === 'ADMIN' || S.user.role === 'HR' || S.user.dept === '회계팀');
}

async function loadExpenses() {
  const period = getViewedExpensePeriod();
  const ymStart = period.startKey;
  const ymEnd = period.endKey;
  renderExpPeriodHeader(period);

  const scopeWrap = document.getElementById('expScopeWrap');
  if (scopeWrap) scopeWrap.style.display = canViewDeptExpenses() ? 'flex' : 'none';

  // 회계팀·관리자·인사는 처음 진입 시 '전체'로 기본 설정 (다른 부서 지출도 보이도록)
  if (!_expScopeInit && canViewDeptExpenses()) {
    _expScope = 'dept';
    _expScopeInit = true;
  }
  // 현재 범위에 맞춰 칩 활성 상태 동기화
  document.querySelectorAll('[data-exp-scope]').forEach(b => {
    b.classList.toggle('active', b.dataset.expScope === _expScope);
  });
  // 작성자 컬럼 헤더도 범위에 맞춤 (기본 '회사 전체'일 때 헤더가 어긋나던 문제)
  const authorCol = document.getElementById('expColAuthor');
  if (authorCol) authorCol.style.display = (_expScope === 'dept' && canViewDeptExpenses()) ? '' : 'none';

  // expense_items 조회
  const onlyMine = (_expScope === 'me' || !canViewDeptExpenses());
  const { data: items, error: itemsErr } = await sbFetchAll(() => {
    let q = sb.from('expense_items')
      .select('*, user:profiles!user_id(name, dept)')
      .gte('spent_date', ymStart)
      .lte('spent_date', ymEnd);
    if (onlyMine) q = q.eq('user_id', S.user.uid);
    return q.order('spent_date', { ascending: false }).order('id', { ascending: false });
  });
  if (itemsErr) { console.error('지출 항목 로드 실패:', itemsErr); toast('지출 항목 로드 실패', true); return; }
  EXPENSES = (items || []).map(r => ({ ...r, _source: 'item' }));

  renderExpenseKPI();
  renderExpenseList();
  updateSettleButton();
  checkEarlierUnsettled(period).catch(e => console.warn('이전 기간 미정산 확인 실패:', e));
}

// 정산 내역 헤더: "11월 정산 내역 · 10/26 ~ 11/25" + 기간 이동
function renderExpPeriodHeader(period) {
  const t = document.getElementById('expPeriodTitle');
  const r = document.getElementById('expPeriodRange');
  const nextBtn = document.getElementById('expPeriodNext');
  const curBtn = document.getElementById('expPeriodCurBtn');
  if (t) t.textContent = `📋 ${period.year}년 ${period.month}월 정산 내역`;
  if (r) r.textContent = `${period.rangeLabel} · ${period.isClosed ? '마감됨' : (period.isCurrent ? '진행 중 (25일 마감)' : '')}`;
  if (nextBtn) nextBtn.disabled = period.isCurrent;
  if (curBtn) curBtn.style.display = period.isCurrent ? 'none' : '';
}

// 지금 보는 기간보다 이전 기간에 미정산 건이 남아있으면 안내 배너
async function checkEarlierUnsettled(period) {
  const banner = document.getElementById('expPendingBanner');
  if (!banner) return;
  let q = sb.from('expense_items')
    .select('spent_date', { count: 'exact' })
    .eq('status', 'draft')
    .lt('spent_date', period.startKey)
    .order('spent_date', { ascending: false })
    .limit(1);
  if (_expScope === 'me' || !canViewDeptExpenses()) q = q.eq('user_id', S.user.uid);
  const { data, count, error } = await q;
  if (error || !count || !data || !data.length) { banner.style.display = 'none'; return; }
  const latestKey = expPeriodOfDate(expDateFromStr(data[0].spent_date));
  const lp = getExpensePeriod(latestKey);
  const who = (_expScope === 'me' || !canViewDeptExpenses()) ? '' : '회사 전체 ';
  banner.style.display = 'flex';
  banner.innerHTML = `<span>📌 이전 정산 기간에 ${who}미정산 <b>${count}건</b>이 남아 있어요 (최근: ${lp.month}월 정산 · ${lp.rangeLabel})</span>
    <button class="btn btn-sm" onclick="goExpPeriod('${latestKey}')" style="background:#059669;color:#fff;border:none">확인하기</button>`;
}

function setExpScope(scope) {
  _expScope = scope;
  document.querySelectorAll('[data-exp-scope]').forEach(b => {
    b.classList.toggle('active', b.dataset.expScope === scope);
  });
  // 작성자 컬럼 노출 토글
  const col = document.getElementById('expColAuthor');
  if (col) col.style.display = (scope === 'dept') ? '' : 'none';
  loadExpenses();
}

function renderExpenseKPI() {
  // 현재 보기 범위에 맞춰 집계: '회사 전체' 보기면 전 직원, 아니면 본인
  const wide = (_expScope === 'dept' && canViewDeptExpenses());
  const base = wide ? EXPENSES : EXPENSES.filter(e => e.user_id === S.user.uid);
  const company = base.filter(e => e.card_type === 'company');
  const personal = base.filter(e => e.card_type === 'personal');
  const fmt = n => n.toLocaleString('ko-KR');
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.innerHTML = v; };
  const won = '<span style="font-size:14px;color:var(--text-dim)">원</span>';
  setTxt('expCompanyTotal', fmt(company.reduce((s, e) => s + (e.amount || 0), 0)) + won);
  setTxt('expCompanyCount', company.length);
  setTxt('expPersonalTotal', fmt(personal.reduce((s, e) => s + (e.amount || 0), 0)) + won);
  setTxt('expPersonalCount', personal.length);
  // KPI 라벨에 기간·범위 표시
  const period = getViewedExpensePeriod();
  const scopeTag = ` (${period.month}월 정산${wide ? ' · 회사 전체' : ''})`;
  const cl = document.getElementById('expCompanyKpiLabel');
  const pl = document.getElementById('expPersonalKpiLabel');
  if (cl) cl.textContent = '회사 카드 사용' + scopeTag;
  if (pl) pl.textContent = '개인 카드 사용' + scopeTag;
  const sub = document.getElementById('expDeadlineSub');
  const lbl = document.getElementById('expDeadlineLabel');
  const settledN = base.filter(e => e.status === 'settled').length;
  const draftN = base.filter(e => e.status !== 'settled').length;
  if (!period.isClosed) {
    if (lbl) lbl.textContent = period.daysToDeadline === 0 ? 'D-Day' : `D-${period.daysToDeadline}`;
    if (sub) sub.textContent = `${period.month}/25 마감 · 26일부터 정산 가능`;
  } else if (draftN === 0 && settledN > 0) {
    if (lbl) lbl.textContent = '✅ 정산 완료';
    if (sub) sub.textContent = `${settledN}건 모두 정산되었습니다`;
  } else {
    if (lbl) lbl.textContent = draftN > 0 ? `미정산 ${draftN}건` : '마감';
    if (sub) sub.textContent = draftN > 0 ? `정산 완료 ${settledN}건 · 우측 "정산하기"로 처리하세요` : '등록된 항목이 없습니다';
  }
}

function filterExpense(type) {
  _expFilter = type;
  document.querySelectorAll('[data-exp-tab]').forEach(b => {
    b.classList.toggle('active', b.dataset.expTab === type);
  });
  renderExpenseList();
}

function renderExpenseList() {
  const tbody = document.getElementById('expenseBody');
  if (!tbody) return;
  let rows = EXPENSES;
  if (_expFilter !== 'all') rows = rows.filter(e => e.card_type === _expFilter);
  const showAuthor = (_expScope === 'dept' && canViewDeptExpenses());
  const colspan = showAuthor ? 10 : 9;
  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${colspan}" style="text-align:center;color:var(--text-dim);padding:20px">등록된 지출 항목이 없습니다</td></tr>`;
    return;
  }
  const fmt = n => n.toLocaleString('ko-KR');
  tbody.innerHTML = rows.map(e => {
    const isMine = e.user_id === S.user.uid;
    const isApvSource = (e._source === 'approval');
    const authorName = e.user ? e.user.name : '?';
    const cardBadge = e.card_type === 'company'
      ? '<span style="background:rgba(59,130,246,0.15);color:var(--info);padding:2px 8px;border-radius:10px;font-size:11px;font-weight:600">회사</span>'
      : '<span style="background:rgba(168,85,247,0.15);color:#7c3aed;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:600">개인</span>';
    let statusBadge = '';
    if (isApvSource) {
      statusBadge = ' <span style="background:rgba(99,102,241,0.15);color:#4338ca;padding:2px 6px;border-radius:8px;font-size:10px;font-weight:600" title="결재로 등록됨 (' + (e.doc_no || '') + ')">결재</span>';
    }
    const settleCell = expSettleCellHtml(e, isMine);
    const receipt = e.receipt_path
      ? `<button class="btn btn-ghost btn-sm" onclick="viewExpReceipt('${e.receipt_path}')" style="padding:2px 8px">📷 보기</button>`
      : (e.receipt_reason
          ? `<button class="btn btn-ghost btn-sm" onclick="viewExpReason('${e.id}')" style="padding:2px 8px;color:#dc2626" title="${e.receipt_reason.replace(/"/g,'&quot;')}">⚠ 사유 보기</button>`
          : (isApvSource ? '<span style="color:var(--text-faint);font-size:11px">-</span>' : '<span style="color:#dc2626;font-size:11px">없음</span>'));
    let actions;
    if (isApvSource) {
      actions = `<button class="btn btn-ghost btn-sm" onclick="openApprovalById(${e.apv_id})" style="padding:2px 6px;font-size:11px">결재 보기</button>`;
    } else if (isMine && e.status === 'draft') {
      actions = `<button class="btn btn-ghost btn-sm" onclick="openExpenseEdit(${e.id})" style="padding:2px 6px">수정</button>
         <button class="btn btn-ghost btn-sm" onclick="deleteExpense(${e.id})" style="padding:2px 6px;color:#dc2626">삭제</button>`;
    } else if (isMine) {
      actions = '<span style="font-size:11px;color:var(--text-faint)">잠김</span>';
    } else {
      actions = '<span style="font-size:11px;color:var(--text-faint)">조회만</span>';
    }
    const authorCell = showAuthor ? `<td style="font-size:12px"><b>${esc(authorName)}</b></td>` : '';
    return `<tr${isMine ? '' : ' style="background:var(--hover)"'}>
      <td style="font-size:13px">${e.spent_date}</td>
      ${authorCell}
      <td>${cardBadge}${statusBadge}</td>
      <td style="font-size:13px">${esc(e.category || '-')}</td>
      <td>${esc(e.description || '')}</td>
      <td class="num"><b>${fmt(e.amount || 0)}</b>원</td>
      <td style="font-size:12px;color:var(--text-dim)">${esc(e.note || '-')}</td>
      <td>${receipt}</td>
      <td>${actions}</td>
      <td style="text-align:center;white-space:nowrap">${settleCell}</td>
    </tr>`;
  }).join('');
}

// 우측 '정산' 칸: 정산 완료 / 정산하기 / 마감 전 / 미정산(본인 처리 필요)
function expSettleCellHtml(e, isMine) {
  if (e._source === 'approval') return '<span style="font-size:11px;color:var(--text-faint)">결재</span>';
  if (e.status === 'settled') {
    const d = e.settled_at ? new Date(e.settled_at) : null;
    const when = d ? `${d.getMonth() + 1}/${d.getDate()}` : '';
    return `<span title="${when ? when + ' 정산' : ''}" style="display:inline-block;background:rgba(34,197,94,0.15);color:var(--success);padding:3px 10px;border-radius:10px;font-size:11px;font-weight:700">✅ 정산 완료</span>`;
  }
  const closed = getExpensePeriod(expPeriodOfDate(expDateFromStr(e.spent_date))).isClosed;
  if (!closed) {
    return '<span style="font-size:11px;color:var(--text-faint)" title="정산 기간 마감(25일) 후 정산할 수 있어요">⏳ 마감 전</span>';
  }
  if (isMine || (e.card_type === 'company' && canSettleOthersCompany())) {
    return `<button class="btn btn-sm" onclick="settleExpenseItem(${e.id})" style="background:#059669;color:#fff;border:none;padding:4px 12px;font-size:12px">정산하기</button>`;
  }
  return '<span style="font-size:11px;color:#dc2626" title="개인카드는 본인이 정산(결재 상신)해야 합니다">미정산</span>';
}

// ============== 💳 지출 다중 등록 ==============
let _expBulkRows = []; // { date, cardType, category, description, amount, note, receiptFile, receiptReason, noReceipt }

function openExpenseBulkAdd() {
  _expBulkRows = [];
  addExpBulkRow(); // 초기 1행
  renderExpBulkRows();
  openModal('expBulkModal');
}

function addExpBulkRow() {
  const today = new Date();
  const dateStr = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  _expBulkRows.push({
    date: dateStr,
    cardType: 'company',
    category: '식대',
    description: '',
    amount: '',
    note: '',
    receiptFile: null,
    receiptReason: '',
    noReceipt: false,
  });
  renderExpBulkRows();
}

function removeExpBulkRow(i) {
  if (_expBulkRows.length === 1) {
    toast('최소 1건의 항목이 필요합니다', true);
    return;
  }
  _expBulkRows.splice(i, 1);
  renderExpBulkRows();
}

function updateExpBulkRow(i, field, value) {
  if (!_expBulkRows[i]) return;
  _expBulkRows[i][field] = value;
  renderExpBulkSummary();
}

function onExpBulkFileChange(i, files) {
  if (!_expBulkRows[i]) return;
  const f = files && files[0];
  if (f) {
    _expBulkRows[i].receiptFile = f;
    _expBulkRows[i].noReceipt = false;
    _expBulkRows[i].receiptReason = '';
  } else {
    _expBulkRows[i].receiptFile = null;
  }
  renderExpBulkRows();
}

function toggleExpBulkNoReceipt(i, checked) {
  if (!_expBulkRows[i]) return;
  _expBulkRows[i].noReceipt = checked;
  if (checked) _expBulkRows[i].receiptFile = null;
  renderExpBulkRows();
}

function renderExpBulkRows() {
  const area = document.getElementById('expBulkRowsArea');
  if (!area) return;
  const esc = s => String(s || '').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
  area.innerHTML = _expBulkRows.map((row, i) => {
    const fileLabel = row.receiptFile
      ? `<span style="font-size:11px;color:var(--success);font-weight:600">📷 ${esc(row.receiptFile.name)} (${Math.round(row.receiptFile.size/1024)}KB)</span>`
      : '';
    return `<div style="background:var(--bg-2);padding:14px;border-radius:8px;margin-bottom:10px;border:1px solid var(--border)">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <b style="font-size:13px;color:var(--accent)">항목 #${i+1}</b>
        <button class="btn btn-ghost btn-sm" onclick="removeExpBulkRow(${i})" style="color:#dc2626;padding:2px 10px;font-size:11px">✕ 제거</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(120px, 1fr));gap:8px">
        <div class="field" style="margin:0">
          <label style="font-size:11px">일자 <span style="color:#dc2626">*</span></label>
          <input type="date" value="${row.date}" onchange="updateExpBulkRow(${i}, 'date', this.value)">
        </div>
        <div class="field" style="margin:0">
          <label style="font-size:11px">카드 <span style="color:#dc2626">*</span></label>
          <select onchange="updateExpBulkRow(${i}, 'cardType', this.value)">
            <option value="company" ${row.cardType==='company'?'selected':''}>회사</option>
            <option value="personal" ${row.cardType==='personal'?'selected':''}>개인</option>
          </select>
        </div>
        <div class="field" style="margin:0">
          <label style="font-size:11px">구분</label>
          <select onchange="updateExpBulkRow(${i}, 'category', this.value)">
            ${['식대','교통','비품','회의비','접대비','통신','기타'].map(c => `<option value="${c}" ${row.category===c?'selected':''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="field" style="margin:0">
          <label style="font-size:11px">금액 <span style="color:#dc2626">*</span></label>
          <input type="number" value="${row.amount}" min="0" placeholder="0" oninput="updateExpBulkRow(${i}, 'amount', this.value)">
        </div>
      </div>
      <div class="field" style="margin:8px 0 0">
        <label style="font-size:11px">적요 <span style="color:#dc2626">*</span></label>
        <input value="${esc(row.description)}" placeholder="예: 우아한형제들 점심" oninput="updateExpBulkRow(${i}, 'description', this.value)">
      </div>
      <div class="field" style="margin:8px 0 0">
        <label style="font-size:11px">비고</label>
        <input value="${esc(row.note)}" placeholder="비고 (선택)" oninput="updateExpBulkRow(${i}, 'note', this.value)">
      </div>
      <div style="margin-top:10px;padding:10px;background:var(--card);border-radius:6px;border:1px solid var(--border)">
        <label style="font-size:11px;font-weight:600;color:var(--text-dim);display:block;margin-bottom:6px">📷 영수증 <span style="color:#dc2626">*</span></label>
        ${!row.noReceipt ? `
          <input type="file" accept="image/*" onchange="onExpBulkFileChange(${i}, this.files)" style="font-size:12px;width:100%">
          <div style="margin-top:4px">${fileLabel}</div>
        ` : ''}
        <label style="display:flex;align-items:center;gap:6px;font-size:11px;cursor:pointer;margin-top:8px">
          <input type="checkbox" ${row.noReceipt?'checked':''} onchange="toggleExpBulkNoReceipt(${i}, this.checked)">
          영수증 없음 (사유 입력)
        </label>
        ${row.noReceipt ? `<textarea rows="2" placeholder="영수증 없음 사유" oninput="updateExpBulkRow(${i}, 'receiptReason', this.value)" style="margin-top:6px;width:100%;font-size:12px;padding:6px">${esc(row.receiptReason)}</textarea>` : ''}
      </div>
    </div>`;
  }).join('');
  renderExpBulkSummary();
}

function renderExpBulkSummary() {
  const sum = document.getElementById('expBulkSummary');
  if (!sum) return;
  const total = _expBulkRows.reduce((s, r) => s + (parseInt(r.amount, 10) || 0), 0);
  sum.textContent = `${_expBulkRows.length}건 · 총 ${total.toLocaleString('ko-KR')}원`;
}

async function submitExpBulk() {
  // 검증
  for (let i = 0; i < _expBulkRows.length; i++) {
    const r = _expBulkRows[i];
    if (!r.date) { toast(`항목 #${i+1}: 일자를 입력해주세요`, true); return; }
    if (!r.description.trim()) { toast(`항목 #${i+1}: 적요를 입력해주세요`, true); return; }
    const amt = parseInt(r.amount, 10);
    if (isNaN(amt) || amt < 0) { toast(`항목 #${i+1}: 금액을 올바르게 입력해주세요`, true); return; }
    if (!r.receiptFile && !r.noReceipt) { toast(`항목 #${i+1}: 영수증 사진을 첨부하거나 "영수증 없음"을 체크해주세요`, true); return; }
    if (r.noReceipt && !r.receiptReason.trim()) { toast(`항목 #${i+1}: 영수증 없음 사유를 입력해주세요`, true); return; }
  }

  toast(`${_expBulkRows.length}건 등록 중...`);
  const insertRows = [];
  const uploadedPaths = []; // 실패 시 롤백용

  try {
    for (let i = 0; i < _expBulkRows.length; i++) {
      const r = _expBulkRows[i];
      let receiptPath = null;
      if (r.receiptFile) {
        const ext = r.receiptFile.name.includes('.') ? '.' + r.receiptFile.name.split('.').pop() : '';
        const path = `expense/${S.user.uid}/${Date.now()}_${i}${ext}`;
        const { error: upErr } = await sb.storage.from('documents').upload(path, r.receiptFile);
        if (upErr) {
          // 롤백
          if (uploadedPaths.length > 0) await sb.storage.from('documents').remove(uploadedPaths).catch(() => {});
          toast(`항목 #${i+1} 영수증 업로드 실패: ${upErr.message}`, true);
          return;
        }
        receiptPath = path;
        uploadedPaths.push(path);
      }
      insertRows.push({
        user_id: S.user.uid,
        spent_date: r.date,
        card_type: r.cardType,
        category: r.category || null,
        description: r.description.trim(),
        amount: parseInt(r.amount, 10),
        note: r.note.trim() || null,
        receipt_path: r.noReceipt ? null : receiptPath,
        receipt_reason: r.noReceipt ? r.receiptReason.trim() : null,
      });
    }

    const { error: insErr } = await sb.from('expense_items').insert(insertRows);
    if (insErr) {
      // 롤백: 업로드된 영수증 모두 삭제
      if (uploadedPaths.length > 0) await sb.storage.from('documents').remove(uploadedPaths).catch(() => {});
      toast('등록 실패: ' + insErr.message, true);
      return;
    }

    toast(`✓ ${insertRows.length}건 등록 완료`);
    closeModal('expBulkModal');
    await loadExpenses();
  } catch (e) {
    if (uploadedPaths.length > 0) await sb.storage.from('documents').remove(uploadedPaths).catch(() => {});
    toast('등록 실패: ' + (e.message || String(e)), true);
  }
}

// ============== 💳 지출 다중 등록 끝 ==============
function openExpenseAdd() {
  _expEditingId = null;
  _expReceiptFile = null;
  document.getElementById('expModalTitle').textContent = '💳 지출 항목 등록';
  const today = new Date();
  document.getElementById('expDate').value = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  document.getElementById('expCardType').value = 'company';
  document.getElementById('expCategory').value = '식대';
  document.getElementById('expAmount').value = '';
  document.getElementById('expDescription').value = '';
  document.getElementById('expNote').value = '';
  document.getElementById('expReceiptFile').value = '';
  document.getElementById('expReceiptPreview').innerHTML = '';
  document.getElementById('expNoReceipt').checked = false;
  document.getElementById('expReceiptReason').value = '';
  document.getElementById('expReceiptReason').style.display = 'none';
  openModal('expenseModal');
}

function openExpenseEdit(id) {
  const e = EXPENSES.find(x => x.id === id);
  if (!e) return;
  if (e._source === 'approval') { toast('결재로 등록된 항목은 결재 화면에서 처리해주세요', true); return; }
  if (e.status !== 'draft') { toast('정산 완료된 항목은 수정할 수 없습니다', true); return; }
  _expEditingId = id;
  _expReceiptFile = null;
  document.getElementById('expModalTitle').textContent = '💳 지출 항목 수정';
  document.getElementById('expDate').value = e.spent_date;
  document.getElementById('expCardType').value = e.card_type;
  document.getElementById('expCategory').value = e.category || '식대';
  document.getElementById('expAmount').value = e.amount || '';
  document.getElementById('expDescription').value = e.description || '';
  document.getElementById('expNote').value = e.note || '';
  document.getElementById('expReceiptFile').value = '';
  const prev = document.getElementById('expReceiptPreview');
  prev.innerHTML = e.receipt_path
    ? `<div style="font-size:12px;color:var(--text-dim)">기존 영수증이 등록되어 있습니다. 새로 선택하면 교체됩니다.</div>`
    : '';
  document.getElementById('expNoReceipt').checked = !!e.receipt_reason;
  document.getElementById('expReceiptReason').value = e.receipt_reason || '';
  document.getElementById('expReceiptReason').style.display = e.receipt_reason ? 'block' : 'none';
  openModal('expenseModal');
}

function onExpReceiptChange() {
  const f = document.getElementById('expReceiptFile').files[0];
  if (!f) { _expReceiptFile = null; document.getElementById('expReceiptPreview').innerHTML = ''; return; }
  _expReceiptFile = f;
  const prev = document.getElementById('expReceiptPreview');
  const reader = new FileReader();
  reader.onload = () => {
    prev.innerHTML = `<img src="${reader.result}" style="max-width:200px;max-height:200px;border-radius:6px;border:1px solid var(--border)">`;
  };
  reader.readAsDataURL(f);
  // 영수증 첨부하면 "없음 사유" 자동 해제
  document.getElementById('expNoReceipt').checked = false;
  document.getElementById('expReceiptReason').style.display = 'none';
}

function toggleNoReceipt() {
  const checked = document.getElementById('expNoReceipt').checked;
  document.getElementById('expReceiptReason').style.display = checked ? 'block' : 'none';
  if (checked) {
    // 사유 입력으로 전환 시 파일 선택 초기화
    document.getElementById('expReceiptFile').value = '';
    document.getElementById('expReceiptPreview').innerHTML = '';
    _expReceiptFile = null;
  }
}

async function submitExpense() {
  const spentDate = document.getElementById('expDate').value;
  const cardType = document.getElementById('expCardType').value;
  const category = document.getElementById('expCategory').value;
  const amount = parseInt(document.getElementById('expAmount').value, 10);
  const description = document.getElementById('expDescription').value.trim();
  const note = document.getElementById('expNote').value.trim();
  const noReceipt = document.getElementById('expNoReceipt').checked;
  const receiptReason = document.getElementById('expReceiptReason').value.trim();

  if (!spentDate) { toast('사용일자를 입력해주세요', true); return; }
  if (!description) { toast('적요를 입력해주세요', true); return; }
  if (isNaN(amount) || amount < 0) { toast('금액을 올바르게 입력해주세요', true); return; }

  // 영수증 검증: 신규 등록 시 사진 또는 사유 둘 중 하나 필수
  const existing = _expEditingId ? EXPENSES.find(x => x.id === _expEditingId) : null;
  const hasExistingReceipt = existing && existing.receipt_path;
  if (!_expReceiptFile && !hasExistingReceipt) {
    if (!noReceipt) { toast('영수증 사진을 첨부하거나 "영수증 없음 사유"를 입력해주세요', true); return; }
    if (!receiptReason) { toast('영수증 없음 사유를 입력해주세요', true); return; }
  }

  // 영수증 업로드 (신규 파일이 있을 때만)
  let receiptPath = existing ? existing.receipt_path : null;
  if (_expReceiptFile) {
    const ext = _expReceiptFile.name.includes('.') ? '.' + _expReceiptFile.name.split('.').pop() : '';
    const path = `expense/${S.user.uid}/${Date.now()}${ext}`;
    toast('영수증 업로드 중...');
    const { error: upErr } = await sb.storage.from('documents').upload(path, _expReceiptFile);
    if (upErr) { console.error(upErr); toast('영수증 업로드 실패: ' + upErr.message, true); return; }
    receiptPath = path;
  }

  const row = {
    user_id: S.user.uid,
    spent_date: spentDate,
    card_type: cardType,
    category: category || null,
    description,
    amount,
    note: note || null,
    receipt_path: noReceipt ? null : receiptPath,
    receipt_reason: noReceipt ? receiptReason : null,
  };

  if (_expEditingId) {
    const { error } = await sb.from('expense_items').update(row).eq('id', _expEditingId);
    if (error) { console.error(error); toast('수정 실패: ' + error.message, true); return; }
    toast('✓ 수정되었습니다');
  } else {
    const { error } = await sb.from('expense_items').insert(row);
    if (error) { console.error(error); toast('등록 실패: ' + error.message, true); return; }
    toast('✓ 등록되었습니다');
  }
  closeModal('expenseModal');
  await loadExpenses();
}

async function deleteExpense(id) {
  const e = EXPENSES.find(x => x.id === id);
  if (!e) return;
  if (e._source === 'approval') { toast('결재로 등록된 항목은 결재 화면에서 처리해주세요', true); return; }
  if (e.status !== 'draft') { toast('정산 완료된 항목은 삭제할 수 없습니다', true); return; }
  if (!confirm(`"${e.description}" 항목을 삭제하시겠습니까?`)) return;
  const { error } = await sb.from('expense_items').delete().eq('id', id);
  if (error) { console.error(error); toast('삭제 실패: ' + error.message, true); return; }
  // 영수증 파일도 함께 삭제
  if (e.receipt_path) await sb.storage.from('documents').remove([e.receipt_path]).catch(() => {});
  toast('삭제되었습니다');
  await loadExpenses();
}

async function viewExpReceipt(path) {
  const body = document.getElementById('expReceiptViewBody');
  body.innerHTML = '<div style="color:var(--text-dim)">영수증 불러오는 중...</div>';
  openModal('expReceiptViewModal');
  const { data, error } = await sb.storage.from('documents').createSignedUrl(path, 300);
  if (error || !data) { body.innerHTML = '<div style="color:#dc2626">영수증을 불러올 수 없습니다</div>'; return; }
  body.innerHTML = `<img src="${data.signedUrl}" style="max-width:100%;border-radius:8px">`;
}

function viewExpReason(id) {
  const e = EXPENSES.find(x => String(x.id) === String(id));
  if (!e || !e.receipt_reason) return;
  document.getElementById('expReasonBody').textContent = e.receipt_reason;
  const authorName = e.user ? e.user.name : (e.user_id === S.user.uid ? S.user.name : '');
  document.getElementById('expReasonMeta').textContent = 
    `${e.spent_date} · ${e.card_type === 'company' ? '회사카드' : '개인카드'} · ${e.description}` +
    (authorName ? ` · 작성자: ${authorName}` : '');
  openModal('expReasonModal');
}

// 결재 상세 표에서 영수증 사진 보기 (지출 내역과 같은 모달 재활용)
async function viewApvReceipt(path) {
  const body = document.getElementById('expReceiptViewBody');
  if (!body) return;
  body.innerHTML = '<div style="color:var(--text-dim)">영수증 불러오는 중...</div>';
  openModal('expReceiptViewModal');
  const { data, error } = await sb.storage.from('documents').createSignedUrl(path, 300);
  if (error || !data) { body.innerHTML = '<div style="color:#dc2626">영수증을 불러올 수 없습니다</div>'; return; }
  body.innerHTML = `<img src="${data.signedUrl}" style="max-width:100%;border-radius:8px">`;
}

// ============== 월말 정산 ==============
let _settleApvLine = []; // 정산 시 개인카드 결재선

// 매번 페이지 진입 시 정산 버튼 상태 갱신
function updateSettleButton() {
  const period = getViewedExpensePeriod();
  const btn = document.getElementById('expSettleBtn');
  if (!btn) return;
  // 보고 있는 정산 기간이 마감(25일)됐고, 본인 미정산 항목이 있을 때만 표시
  const mineDraft = EXPENSES.filter(e => e._source === 'item' && e.user_id === S.user.uid && e.status === 'draft');
  if (period.isClosed && mineDraft.length > 0) {
    btn.style.display = '';
    btn.textContent = `💰 ${period.month}월 일괄 정산하기 (${mineDraft.length}건)`;
  } else {
    btn.style.display = 'none';
  }

  // 회계 다운로드 카드 노출 (회계팀·ADMIN·HR)
  const card = document.getElementById('expExportCard');
  if (card) {
    const isAccounting = S.user.dept === '회계팀' || S.user.role === 'ADMIN' || S.user.role === 'HR';
    card.style.display = isAccounting ? '' : 'none';
    if (isAccounting) {
      // 기간 기본값: 이번 달
      const pi = document.getElementById('expExportPeriod');
      if (pi && !pi.dataset.touched) pi.value = period.periodKey;
      updateExpExportHint();
      // 직원 드롭다운 채우기
      const us = document.getElementById('expExportUser');
      if (us && us.options.length <= 1) {
        EMPLOYEES.forEach(emp => {
          const o = document.createElement('option');
          o.value = emp.uid;
          o.textContent = `${esc(emp.name)} (${emp.dept || '-'})`;
          us.appendChild(o);
        });
      }
    }
  }
}

let _settleTargetIds = null;   // 이번에 정산할 항목 id (일괄 or 단건)
let _settlePeriodKey = null;   // 정산 기간 키 (예: '2026-10' = 9/26~10/25)

// ids 생략 → 보고 있는 기간의 본인 미정산 전체 / ids 지정 → 해당 항목만
function openSettleModal(ids) {
  const single = Array.isArray(ids) && ids.length > 0;
  const mine = EXPENSES.filter(e => e._source === 'item' && e.user_id === S.user.uid && e.status === 'draft'
    && (!single || ids.includes(e.id)));
  if (mine.length === 0) { toast('정산할 항목이 없습니다', true); return; }
  const pkey = expPeriodOfDate(expDateFromStr(mine[0].spent_date));
  const period = getExpensePeriod(pkey);
  if (!period.isClosed) {
    toast(`${period.month}월 정산 기간(${period.rangeLabel})은 ${period.month}/25 마감 후 정산할 수 있어요 (D-${period.daysToDeadline})`, true);
    return;
  }
  _settleTargetIds = mine.map(e => e.id);
  _settlePeriodKey = pkey;
  const company = mine.filter(e => e.card_type === 'company');
  const personal = mine.filter(e => e.card_type === 'personal');

  const fmt = n => n.toLocaleString('ko-KR');
  const companyTotal = company.reduce((s, e) => s + (e.amount || 0), 0);
  const personalTotal = personal.reduce((s, e) => s + (e.amount || 0), 0);

  document.getElementById('settleSummary').innerHTML = `
    <div><b>정산 기간:</b> ${period.year}년 ${period.month}월 <span style="color:var(--text-dim)">(${period.rangeLabel})</span>${single ? ' · <b>선택 항목</b>' : ''}</div>
    <div style="margin-top:8px"><b>회사 카드:</b> ${company.length}건 · <b>${fmt(companyTotal)}원</b></div>
    <div><b>개인 카드:</b> ${personal.length}건 · <b>${fmt(personalTotal)}원</b> ${personal.length > 0 ? '<span style="color:#dc2626">(결재 필요)</span>' : ''}</div>
    <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border)"><b>총계:</b> ${fmt(companyTotal + personalTotal)}원</div>
  `;

  // 개인카드 결재선 영역
  const apvArea = document.getElementById('settleApprovalArea');
  if (personal.length > 0) {
    apvArea.style.display = 'block';
    _settleApvLine = [];
    renderSettleApvLine();
  } else {
    apvArea.style.display = 'none';
  }
  openModal('settleModal');
}

function renderSettleApvLine() {
  const el = document.getElementById('settleApprovalLine');
  if (!el) return;
  const others = EMPLOYEES.filter(e => e.uid !== S.user.uid && !_settleApvLine.includes(e.uid));
  let html = '';
  if (_settleApvLine.length === 0) {
    html += '<div style="font-size:12px;color:var(--text-faint)">결재자를 순서대로 추가해주세요</div>';
  }
  _settleApvLine.forEach((uid, i) => {
    const emp = EMPLOYEES.find(e => e.uid === uid);
    html += `<div style="display:flex;align-items:center;gap:6px;background:var(--card);padding:6px 10px;border-radius:6px;border:1px solid var(--border)">
      <span style="font-size:11px;font-weight:700;color:var(--accent)">${i + 1}</span>
      <span style="font-size:12px">${esc(emp ? emp.name + (emp.position ? ' ' + emp.position : '') : '?')}</span>
      <span onclick="removeSettleApvStep(${i})" style="cursor:pointer;color:var(--danger);font-size:13px;font-weight:700" title="삭제">✕</span>
    </div>`;
    if (i < _settleApvLine.length - 1) html += '<span style="color:var(--text-faint)">→</span>';
  });
  html += `<select id="addSettleApvSelect" style="padding:7px 10px;background:var(--card);border:1px dashed var(--border);border-radius:6px;color:var(--text);font-size:12px">
    <option value="">+ 결재자 추가</option>
    ${others.map(e => `<option value="${e.uid}">${esc(e.name)} ${esc(e.position || '')} · ${esc(e.dept)}</option>`).join('')}
  </select>`;
  el.innerHTML = html;
  const sel = document.getElementById('addSettleApvSelect');
  if (sel) sel.onchange = function() { if (this.value) addSettleApvStep(this.value); };
}

function addSettleApvStep(uid) {
  if (!_settleApvLine.includes(uid)) _settleApvLine.push(uid);
  renderSettleApvLine();
}

function removeSettleApvStep(i) {
  _settleApvLine.splice(i, 1);
  renderSettleApvLine();
}

async function doSettle() {
  console.log('[doSettle] 시작');
  try {
    const period = getExpensePeriod(_settlePeriodKey || undefined);
    const targetIds = _settleTargetIds || [];
    const mine = EXPENSES.filter(e => targetIds.includes(e.id) && e.user_id === S.user.uid && e.status === 'draft');
    const company = mine.filter(e => e.card_type === 'company');
    const personal = mine.filter(e => e.card_type === 'personal');
    console.log('[doSettle] 회사:', company.length, '개인:', personal.length, '결재선:', _settleApvLine.length);

    if (mine.length === 0) {
      toast('정산할 항목이 없습니다', true);
      return;
    }
    if (personal.length > 0 && _settleApvLine.length === 0) {
      toast('개인 카드 결재선을 지정해주세요', true);
      return;
    }

    // 같은 달에 이미 정산이 있는지 확인 (중복 방지)
    if (personal.length > 0) {
      const { data: existingApv } = await sb.from('approvals')
        .select('id, status, submitted_at')
        .eq('template', 'monthly_expense')
        .eq('requester_id', S.user.uid)
        .filter('form_data->>period', 'eq', period.periodKey)
        .in('status', ['pending', 'approved'])
        .limit(1);
      if (existingApv && existingApv.length > 0) {
        const proceed = confirm(`${period.year}년 ${period.month}월 정산 결재가 이미 ${existingApv[0].status === 'approved' ? '승인' : '대기'} 상태로 존재합니다.\n\n그래도 새 결재를 추가로 상신하시겠습니까?`);
        if (!proceed) return;
      }
    }

    // 정산 진행 버튼 비활성화 (중복 클릭 방지)
    const btnSet = document.querySelectorAll('#settleModal .modal-footer button');
    btnSet.forEach(b => b.disabled = true);

    const settledAt = new Date().toISOString();
    const settlePeriod = period.periodKey;
    toast('정산 처리 중...');

    // 1) 회사 카드 항목: status='settled'로 변경
    if (company.length > 0) {
      const ids = company.map(e => e.id);
      console.log('[doSettle] 회사카드 마감 진행:', ids);
      const { error } = await sb.from('expense_items')
        .update({ status: 'settled', settled_at: settledAt, settle_period: settlePeriod })
        .in('id', ids);
      if (error) {
        console.error('[doSettle] 회사카드 마감 실패:', error);
        alert('회사카드 마감 실패: ' + (error.message || JSON.stringify(error)));
        btnSet.forEach(b => b.disabled = false);
        return;
      }
    }

    // 2) 개인 카드 항목: 결재 자동 생성
    let apvId = null;
    if (personal.length > 0) {
      const total = personal.reduce((s, e) => s + (e.amount || 0), 0);
      const docNo = 'A' + new Date().getFullYear() + '-' + Date.now().toString().slice(-6);
      const itemsForForm = personal.map(e => ({
        date: e.spent_date,
        category: e.category || '',
        description: e.description,
        amount: e.amount,
        note: e.note || '',
        receipt_path: e.receipt_path || null,
        receipt_reason: e.receipt_reason || null,
      }));
      console.log('[doSettle] 결재 INSERT 시도:', docNo);
      const { data: apv, error: apvErr } = await sb.from('approvals').insert({
        doc_no: docNo,
        template: 'monthly_expense',
        type: '월말 지출정산',
        title: `${period.year}년 ${period.month}월 개인카드 정산 (${esc(S.user.name)})`,
        requester_id: S.user.uid,
        form_data: {
          period: settlePeriod,
          total: total,
          item_count: personal.length,
          items: itemsForForm,
        },
        status: 'pending',
        current_step: 1,
        total_steps: _settleApvLine.length,
        amount: total,
        attachments: [],
        reference_ids: [],
      }).select('id').single();

      if (apvErr) {
        console.error('[doSettle] 결재 생성 실패:', apvErr);
        alert('결재 생성 실패\n\n' + (apvErr.message || JSON.stringify(apvErr)) + '\n\n자세한 내용은 개발자 콘솔(F12)을 확인해주세요.');
        btnSet.forEach(b => b.disabled = false);
        return;
      }
      apvId = apv.id;
      console.log('[doSettle] 결재 생성됨:', apvId);

      // 결재선 등록
      const flowRows = _settleApvLine.map((uid, i) => ({
        approval_id: apvId,
        step_order: i + 1,
        approver_id: uid,
        action: 'pending',
      }));
      const { error: flowErr } = await sb.from('approval_flow').insert(flowRows);
      if (flowErr) {
        console.error('[doSettle] 결재선 생성 실패:', flowErr);
        alert('결재선 생성 실패: ' + (flowErr.message || JSON.stringify(flowErr)));
        // 결재 롤백
        try { await sb.from('approvals').delete().eq('id', apvId); } catch (e) { console.warn('[doSettle] 롤백 실패:', e); }
        btnSet.forEach(b => b.disabled = false);
        return;
      }
      console.log('[doSettle] 결재선 등록 완료');

      // 첫번째 결재자에게 알림 (다른 결재와 같은 경로 → 앱 알림 + 푸시)
      // ※ 이전엔 없는 컬럼(body)으로 넣어 조용히 실패하던 것을 수정
      try {
        await createNotifications(_settleApvLine[0], 'approval_request', '결재 요청',
          `${S.user.name}님의 ${period.year}년 ${period.month}월 개인카드 정산`, `approval:${apvId}`);
      } catch (e) { console.warn('알림 생성 실패 (무시):', e); }

      // 개인카드 항목 status 업데이트 + approval_id 연결
      const ids = personal.map(e => e.id);
      console.log('[doSettle] 개인카드 마감 진행:', ids);
      const { error: updErr } = await sb.from('expense_items')
        .update({ status: 'settled', settled_at: settledAt, settle_period: settlePeriod, approval_id: apvId })
        .in('id', ids);
      if (updErr) {
        console.error('[doSettle] 개인카드 마감 실패:', updErr);
        alert('개인카드 마감 실패: ' + (updErr.message || JSON.stringify(updErr)));
        btnSet.forEach(b => b.disabled = false);
        return;
      }
    }

    console.log('[doSettle] 완료');
    _settleTargetIds = null;
    toast(`✓ ${period.month}월 정산 완료 (${mine.length}건)${apvId ? ' · 개인카드 결재 상신됨' : ''}`);
    closeModal('settleModal');
    btnSet.forEach(b => b.disabled = false);
    await loadExpenses();
  } catch (e) {
    console.error('[doSettle] 예외 발생:', e);
    alert('정산 중 오류 발생:\n\n' + (e.message || String(e)));
    document.querySelectorAll('#settleModal .modal-footer button').forEach(b => b.disabled = false);
  }
}

// 목록 우측 '정산하기' — 본인 항목은 정산 모달, 회계·관리자는 타인 회사카드 즉시 정산
async function settleExpenseItem(id) {
  const e = EXPENSES.find(x => x.id === id);
  if (!e) return;
  if (e.user_id === S.user.uid) { openSettleModal([id]); return; }
  if (e.card_type !== 'company' || !canSettleOthersCompany()) {
    toast('개인카드는 본인이 정산(결재 상신)해야 합니다', true);
    return;
  }
  const pkey = expPeriodOfDate(expDateFromStr(e.spent_date));
  const period = getExpensePeriod(pkey);
  if (!period.isClosed) { toast(`${period.month}/25 마감 후 정산할 수 있어요`, true); return; }
  const name = e.user ? e.user.name : '';
  const amt = (e.amount || 0).toLocaleString('ko-KR');
  if (!confirm(`${name}님의 회사카드 지출을 정산 완료 처리할까요?\n\n${e.spent_date} · ${e.description} · ${amt}원\n(${period.month}월 정산 · ${period.rangeLabel})`)) return;
  const { data, error } = await sb.from('expense_items')
    .update({ status: 'settled', settled_at: new Date().toISOString(), settle_period: pkey })
    .eq('id', id).select('id');
  if (error) { toast('정산 실패: ' + error.message, true); return; }
  if (!data || data.length === 0) {
    toast('다른 직원 항목을 정산할 권한이 없어요 (expense_settle_policy.sql 실행 필요)', true);
    return;
  }
  writeAudit('expense_settle', 'expense', id, `${name} 회사카드 정산 (${e.spent_date} ${e.description} ${amt}원)`, { period: pkey });
  toast('✓ 정산 완료 처리되었습니다');
  loadExpenses();
}

// 회계 다운로드: 선택한 정산 기간의 실제 날짜 범위 안내
function updateExpExportHint() {
  const pi = document.getElementById('expExportPeriod');
  const el = document.getElementById('expExportPeriodHint');
  if (!pi || !el) return;
  if (!pi.value) { el.textContent = ''; return; }
  const p = getExpensePeriod(pi.value);
  el.textContent = `= ${p.start.getFullYear()}.${p.start.getMonth() + 1}.${p.start.getDate()} ~ ${p.end.getFullYear()}.${p.end.getMonth() + 1}.${p.end.getDate()} 사용분`;
}

