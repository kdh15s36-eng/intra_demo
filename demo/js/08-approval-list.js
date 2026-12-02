// SCV NET v2 · 08-approval-list — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 결재 ==============
// ============== 결재 렌더링 ==============
function approvalRowHtml(a, type) {
  const stepHtml = a.flow.map((f, i) => {
    const cls = f.action === 'approved' ? 'done'
      : f.action === 'rejected' ? 'reject'
      : (a.status === 'pending' && f.stepOrder === a.currentStep) ? 'current' : '';
    const arrow = i < a.flow.length - 1 ? '<span class="flow-arrow">›</span>' : '';
    return `<div class="flow-step ${cls}" title="${f.approverName}">${i+1}</div>${arrow}`;
  }).join('');
  const statusBadge = a.status === 'rejected' ? '<span class="badge badge-red">반려</span>'
    : a.status === 'cancelled' ? '<span class="badge badge-gray">취소</span>'
    : a.status === 'approved' ? '<span class="badge badge-green">승인</span>'
    : type === 'inbox' ? '<span class="badge badge-orange">대기</span>'
    : '<span class="badge badge-yellow">진행중</span>';
  const amountStr = a.amount ? ' · ' + Number(a.amount).toLocaleString() + '원' : '';
  // 연차/휴가 결재는 "연차(사용일)" 형태로 제목 표시
  let displayTitle = esc(a.title);
  if (a.type === 'leave') {
    const fd = a.formData || {};
    const lt = fd.type || '연차';
    const s = fd.start || '', e = fd.end || fd.start || '';
    const dateStr = s ? (!e || s === e ? s : `${s}~${e}`) : '';
    displayTitle = esc(dateStr ? `${lt}(${dateStr})` : lt);
  }
  return `<div class="approval-row" onclick="openApprovalById(${a.id}, '${type}')">
    <div class="approval-type">${a.icon}</div>
    <div>
      <div class="approval-title">${displayTitle}</div>
      <div class="approval-meta">${a.templateName} · ${a.requester}${esc(a.dept ? ' · '+a.dept : '')} · ${a.date}${amountStr}</div>
    </div>
    ${statusBadge}
    <div class="approval-flow">${stepHtml}</div>
  </div>`;
}

// ── 결재 완료 탭: 이름·유형 필터 + 근무자별 다운로드 ──
function populateDoneFilters() {
  const nameSel = document.getElementById('doneFilterName');
  const typeSel = document.getElementById('doneFilterType');
  if (!nameSel || !typeSel) return;
  const prevName = nameSel.value, prevType = typeSel.value;
  const names = [...new Set(DONE_APPROVALS.map(a => a.requester).filter(Boolean))].sort();
  const types = [...new Set(DONE_APPROVALS.map(a => a.templateName).filter(Boolean))].sort();
  nameSel.innerHTML = '<option value="">이름 · 전체</option>' +
    names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
  typeSel.innerHTML = '<option value="">결재유형 · 전체</option>' +
    types.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
  if (prevName && names.includes(prevName)) nameSel.value = prevName;
  if (prevType && types.includes(prevType)) typeSel.value = prevType;
}
function filteredDoneApprovals() {
  const name = (document.getElementById('doneFilterName') || {}).value || '';
  const type = (document.getElementById('doneFilterType') || {}).value || '';
  return DONE_APPROVALS.filter(a =>
    (!name || a.requester === name) && (!type || a.templateName === type));
}
function renderDoneList() {
  const el = document.getElementById('doneList');
  if (!el) return;
  const list = filteredDoneApprovals();
  el.innerHTML = list.length
    ? list.map(a => approvalRowHtml(a, 'done')).join('')
    : emptyState('완료된 결재가 없습니다', 'kkebi');
}
function downloadApprovalsByWorker() {
  const list = filteredDoneApprovals();
  if (list.length === 0) { toast('다운로드할 결재가 없습니다', true); return; }
  const nameSel = document.getElementById('doneFilterName');
  const who = (nameSel && nameSel.value) ? nameSel.value : '전체';
  const rows = [['결재유형', '제목', '기안자', '부서', '상태', '기안일', '사용일/기간', '금액']];
  const statusKR = { approved: '승인', rejected: '반려', cancelled: '취소', pending: '진행중' };
  list.forEach(a => {
    const fd = a.formData || {};
    let period = '';
    if (a.type === 'leave' && fd.start) {
      const e = fd.end || fd.start;
      period = (fd.start === e) ? fd.start : `${fd.start}~${e}`;
    }
    const title = (a.type === 'leave')
      ? `${fd.type || '연차'}${period ? `(${period})` : ''}`
      : a.title;
    rows.push([
      a.templateName || '', title, a.requester || '', a.dept || '',
      statusKR[a.status] || a.status, a.date || '', period,
      a.amount ? Number(a.amount) : '',
    ]);
  });
  const csv = '\uFEFF' + rows.map(r => r.map(c => {
    const s = String(c == null ? '' : c);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = localDateOf(new Date());
  link.href = url;
  link.download = `결재내역_${who}_${today}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  toast(`${who} 결재 ${list.length}건 다운로드`);
}

function renderApproval() {
  document.getElementById('inboxList').innerHTML = INBOX_APPROVALS.length
    ? INBOX_APPROVALS.map(a => approvalRowHtml(a, 'inbox')).join('')
    : emptyState('결재 대기 중인 문서가 없습니다', 'anti', '결재함이 깨끗해요 ✨');
  document.getElementById('myReqList').innerHTML = MY_REQUESTS.length
    ? MY_REQUESTS.map(a => approvalRowHtml(a, 'myreq')).join('')
    : emptyState('올린 결재가 없습니다', 'tino', '+ 새 기안에서 결재를 올릴 수 있어요');
  populateDoneFilters();
  renderDoneList();
  // 결재 대기 건수 동기화 (홈 KPI · 탭 배지 · 관리자 KPI · 사이드바 배지)
  const inboxCount = INBOX_APPROVALS.length;
  const kpiHome = document.getElementById('kpiInboxCount');
  const tabBadge = document.getElementById('inboxTabBadge');
  const adminKpi = document.getElementById('adminKpiInbox');
  const navBadge = document.getElementById('navBadgeApproval');
  if (kpiHome) kpiHome.textContent = inboxCount;
  if (tabBadge) tabBadge.textContent = inboxCount;
  if (adminKpi) adminKpi.textContent = inboxCount;
  if (navBadge) {
    if (inboxCount > 0) { navBadge.textContent = inboxCount; navBadge.style.display = ''; }
    else { navBadge.style.display = 'none'; }
  }
  // 이번 달 휴가 KPI (관리자 - ADMIN/HR은 전체 결재가 보임)
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  let leaveDays = 0;
  const leaveUsers = new Set();
  DONE_APPROVALS.filter(a => a.type === 'leave' && a.status === 'approved'
    && (a.formData.start || '').startsWith(ym)).forEach(a => {
    let d = parseFloat(a.formData.days);
    if (isNaN(d)) d = (a.formData.type || '').includes('반차') ? 0.5 : 1;
    leaveDays += d;
    leaveUsers.add(a.requesterUid);
  });
  const mlEl = document.getElementById('adminKpiMonthLeave');
  const mlSub = document.getElementById('adminKpiMonthLeaveSub');
  if (mlEl) mlEl.innerHTML = leaveDays + '<span style="font-size:14px;color:var(--text-dim)">일</span>';
  if (mlSub) mlSub.textContent = leaveUsers.size + '명 사용';
  // 양식 목록
  document.getElementById('templateList').innerHTML = TEMPLATES.map(t => `
    <div class="template-card" onclick="selectTemplate('${t.id}')" id="tpl-${t.id}">
      <div class="template-icon">${t.icon}</div>
      <div class="template-name">${esc(t.name)}</div>
      <div class="template-desc">${esc(t.desc)}</div>
    </div>`).join('');
}

document.querySelectorAll('#approvalTabs .tab').forEach(t => t.addEventListener('click', () => {
  document.querySelectorAll('#approvalTabs .tab').forEach(x => x.classList.toggle('active', x === t));
  document.querySelectorAll('.tabpanel').forEach(p => p.style.display = 'none');
  document.getElementById('tab-' + t.dataset.tab).style.display = 'block';
}));

// ============== 새 기안 작성 ==============
let approvalLineSteps = []; // 신청자가 지정한 결재자 uid 배열 (결재 순서대로)

function selectTemplate(id) {
  const t = TEMPLATES.find(x => x.id === id);
  S.selectedTemplate = t;
  approvalLineSteps = [];
  approvalRefs = [];
  _apvPendingFiles = [];
  renderPendingAttachments('apvPendingFiles', _apvPendingFiles, 'removeApvPendingFile');
  document.querySelectorAll('.template-card').forEach(c => c.classList.remove('selected'));
  document.getElementById('tpl-' + id).classList.add('selected');
  document.getElementById('approvalForm').style.display = 'block';
  document.getElementById('formTitle').textContent = `${t.icon} ${esc(t.name)}`;
  document.getElementById('formFields').innerHTML = t.fields.map(f => {
    const cls = f.full ? 'field full' : 'field';
    if (f.type === 'textarea') return `<div class="${cls}"><label>${f.label}</label><textarea data-field="${esc(f.name)}" rows="4" placeholder="${f.label} 입력"></textarea></div>`;
    if (f.type === 'select') return `<div class="${cls}"><label>${f.label}</label><select data-field="${esc(f.name)}">${f.opts.map(o => `<option>${o}</option>`).join('')}</select></div>`;
    return `<div class="${cls}"><label>${f.label}</label><input data-field="${esc(f.name)}" type="${f.type}" placeholder="${f.label} 입력"></div>`;
  }).join('');
  // 휴가신청서: 일수 자동 계산
  if (t.id === 'leave') {
    const daysEl = document.querySelector('#formFields [data-field="days"]');
    if (daysEl) { daysEl.readOnly = true; daysEl.placeholder = '기간 선택 시 자동 계산'; daysEl.style.background = 'var(--bg-2)'; }
    ['type', 'start', 'end'].forEach(fn => {
      const el = document.querySelector(`#formFields [data-field="${fn}"]`);
      if (el) el.addEventListener('change', calcLeaveDays);
    });
  }
  renderApprovalLine();
  renderApprovalRefs();
}

// 휴가 일수 자동 계산 (반차 0.5일, 그 외 기간 일수)
function calcLeaveDays() {
  const get = fn => document.querySelector(`#formFields [data-field="${fn}"]`);
  const typeEl = get('type'), startEl = get('start'), endEl = get('end'), daysEl = get('days');
  if (!daysEl) return;
  const type = typeEl ? typeEl.value : '';
  if (type.includes('반차')) { daysEl.value = '0.5'; return; }
  const s = startEl ? startEl.value : '', e = endEl ? endEl.value : '';
  if (!s || !e) { daysEl.value = ''; return; }
  const diff = Math.round((new Date(e) - new Date(s)) / 86400000) + 1;
  daysEl.value = diff > 0 ? String(diff) : '';
}

function renderApprovalLine() {
  const el = document.getElementById('approvalLine');
  const others = EMPLOYEES.filter(e => e.uid !== S.user.uid && !approvalLineSteps.includes(e.uid));
  let html = `<div style="width:100%;font-size:12px;color:var(--text-dim);margin-bottom:4px">기안자 <b>${esc(S.user.name)}</b> → 아래 결재자 순서대로 결재됩니다</div>`;
  if (approvalLineSteps.length === 0) {
    html += '<div style="font-size:12px;color:var(--text-faint)">결재자를 추가해주세요</div>';
  }
  approvalLineSteps.forEach((uid, i) => {
    const emp = EMPLOYEES.find(e => e.uid === uid);
    html += `<div style="display:flex;align-items:center;gap:6px;background:var(--card);padding:6px 10px;border-radius:6px;border:1px solid var(--border)">
      <span style="font-size:11px;font-weight:700;color:var(--accent)">${i+1}</span>
      <span style="font-size:12px">${esc(emp ? emp.name + (emp.position ? ' '+emp.position : '') : '?')}</span>
      <span onclick="removeApprovalStep(${i})" style="cursor:pointer;color:var(--danger);font-size:13px;font-weight:700" title="삭제">✕</span>
    </div>${i < approvalLineSteps.length - 1 ? '<span class="flow-arrow">→</span>' : ''}`;
  });
  html += `<select id="addApproverSelect" style="padding:7px 10px;background:var(--card);border:1px dashed var(--border);border-radius:6px;color:var(--text);font-size:12px">
    <option value="">+ 결재자 추가</option>
    ${others.map(e => `<option value="${e.uid}">${esc(e.name)} ${esc(e.position||'')} · ${esc(e.dept)}</option>`).join('')}
  </select>`;
  el.innerHTML = html;
  const sel = document.getElementById('addApproverSelect');
  if (sel) sel.onchange = function() { if (this.value) addApprovalStep(this.value); };
}

function addApprovalStep(uid) {
  if (!approvalLineSteps.includes(uid)) approvalLineSteps.push(uid);
  // 결재선에 추가된 사람은 참조에서도 자동 제거
  approvalRefs = approvalRefs.filter(u => u !== uid);
  renderApprovalLine();
  renderApprovalRefs();
}

// ============== 결재 참조 ==============
let approvalRefs = []; // 참조자 uid 배열

function renderApprovalRefs() {
  const el = document.getElementById('approvalRefs');
  if (!el) return;
  // 결재선·기안자·이미 참조 추가된 사람 제외
  const others = EMPLOYEES.filter(e =>
    e.uid !== S.user.uid &&
    !approvalLineSteps.includes(e.uid) &&
    !approvalRefs.includes(e.uid)
  );
  let html = `<div style="width:100%;font-size:12px;color:var(--text-dim);margin-bottom:4px">참조자는 결재 권한 없이 내용을 열람할 수 있습니다</div>`;
  if (approvalRefs.length === 0) {
    html += '<div style="font-size:12px;color:var(--text-faint)">참조자 없음 (선택 사항)</div>';
  }
  approvalRefs.forEach((uid, i) => {
    const emp = EMPLOYEES.find(e => e.uid === uid);
    html += `<div style="display:flex;align-items:center;gap:6px;background:var(--card);padding:6px 10px;border-radius:6px;border:1px solid var(--border)">
      <span style="font-size:12px">${esc(emp ? emp.name + (emp.position ? ' '+emp.position : '') : '?')}</span>
      <span onclick="removeApprovalRef(${i})" style="cursor:pointer;color:var(--danger);font-size:13px;font-weight:700" title="삭제">✕</span>
    </div>`;
  });
  html += `<select id="addRefSelect" style="padding:7px 10px;background:var(--card);border:1px dashed var(--border);border-radius:6px;color:var(--text);font-size:12px">
    <option value="">+ 참조자 추가</option>
    ${others.map(e => `<option value="${e.uid}">${esc(e.name)} ${esc(e.position||'')} · ${esc(e.dept)}</option>`).join('')}
  </select>`;
  el.innerHTML = html;
  const sel = document.getElementById('addRefSelect');
  if (sel) sel.onchange = function() { if (this.value) addApprovalRef(this.value); };
}

function addApprovalRef(uid) {
  if (!approvalRefs.includes(uid)) approvalRefs.push(uid);
  renderApprovalRefs();
}

function removeApprovalRef(idx) {
  approvalRefs.splice(idx, 1);
  renderApprovalRefs();
}
function removeApprovalStep(i) {
  approvalLineSteps.splice(i, 1);
  renderApprovalLine();
  renderApprovalRefs();
}

function cancelForm() {
  document.getElementById('approvalForm').style.display = 'none';
  document.querySelectorAll('.template-card').forEach(c => c.classList.remove('selected'));
  S.selectedTemplate = null;
  approvalLineSteps = [];
}

// DB row → 결재 객체 변환
function approvalRowToObj(row) {
  const tpl = TEMPLATES.find(t => t.id === row.template);
  const flow = (row.flow || []).slice()
    .sort((a, b) => a.step_order - b.step_order)
    .map(f => ({
      id: f.id,
      stepOrder: f.step_order,
      approverUid: f.approver_id,
      approverName: f.approver ? (f.approver.name + (f.approver.position ? ' '+f.approver.position : '')) : '미지정',
      action: f.action,
      comment: f.comment || '',
      actedAt: f.acted_at,
    }));
  return {
    id: row.id,
    docNo: row.doc_no,
    type: row.template,
    templateName: row.type || (tpl ? tpl.name : row.template),
    icon: tpl ? tpl.icon : '📄',
    title: row.title,
    requesterUid: row.requester_id,
    requester: row.requester ? row.requester.name : '?',
    dept: row.requester ? (row.requester.dept || '') : '',
    date: localDateOf(row.submitted_at),
    status: row.status,
    currentStep: row.current_step,
    totalSteps: row.total_steps,
    amount: row.amount,
    formData: row.form_data || {},
    attachments: row.attachments || [],
    referenceIds: row.reference_ids || [],
    flow,
  };
}

