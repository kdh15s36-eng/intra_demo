// SCV NET v2 · 14-approval-process — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 결재 처리 ==============
// ============== 결재 상세 / 처리 ==============
let currentApprovalCtx = null;


// 결재 ID로 결재 상세 모달 열기 (지출 내역 → 결재 보기 버튼용)
async function openApprovalById(apvId) {
  if (!apvId) return;
  // 이미 로드된 결재 목록에서 검색
  const found = [...INBOX_APPROVALS, ...MY_REQUESTS, ...DONE_APPROVALS].find(a => a.id === apvId);
  if (found) {
    openApproval(found, found.status);
    return;
  }
  // 목록에 없으면 직접 조회
  const { data, error } = await sb.from('approvals')
    .select('id, doc_no, template, type, title, requester_id, form_data, status, current_step, total_steps, amount, submitted_at, attachments, reference_ids, requester:profiles!requester_id(name,dept,position), flow:approval_flow(id,step_order,approver_id,action,comment,acted_at,approver:profiles!approver_id(name,position,dept))')
    .eq('id', apvId).single();
  if (error || !data) { toast('결재를 찾을 수 없습니다', true); return; }
  openApproval(approvalRowToObj(data), data.status);
}

function openApproval(a, type) {
  currentApprovalCtx = { id: a.id, type };
  document.getElementById('apvModalTitle').textContent = `${a.icon} ${esc(a.title)}`;
  const tpl = TEMPLATES.find(t => t.id === a.type);
  let fieldsHtml = '';
  // 월말 지출정산 결재: items 표 표시
  if (a.formData && Array.isArray(a.formData.items)) {
    const items = a.formData.items;
    const fmt = n => (n || 0).toLocaleString('ko-KR');
    let tableHtml = `<div style="margin-top:14px"><div style="font-size:13px;font-weight:600;margin-bottom:8px">📋 정산 항목 (${items.length}건)</div>
      <table class="table" style="font-size:12px">
        <thead><tr><th>일자</th><th>구분</th><th>적요</th><th class="num">금액</th><th>비고</th><th>영수증</th></tr></thead>
        <tbody>`;
    items.forEach((it, idx) => {
      const receipt = it.receipt_path
        ? `<button class="btn btn-ghost btn-sm" onclick="viewApvReceipt('${it.receipt_path}')" style="padding:1px 6px">📷</button>`
        : (it.receipt_reason ? `<span style="color:#dc2626;font-size:10px" title="${(it.receipt_reason||'').replace(/"/g,'&quot;')}">⚠ 사유</span>` : '<span style="color:#dc2626;font-size:10px">없음</span>');
      tableHtml += `<tr>
        <td>${it.date || ''}</td>
        <td>${it.category || '-'}</td>
        <td>${it.description || ''}</td>
        <td class="num"><b>${fmt(it.amount)}</b>원</td>
        <td style="font-size:11px;color:var(--text-dim)">${esc(it.note || '')}</td>
        <td>${receipt}</td>
      </tr>`;
    });
    tableHtml += `</tbody>
        <tfoot><tr><td colspan="3" style="text-align:right;font-weight:700">합계</td><td class="num"><b>${fmt(a.formData.total)}</b>원</td><td colspan="2"></td></tr></tfoot>
      </table></div>`;
    fieldsHtml = `<div><span style="color:var(--text-dim);width:110px;display:inline-block">정산 기간</span> ${a.formData.period || '-'}</div>` + tableHtml;
  } else if (tpl) {
    tpl.fields.forEach(f => {
      const v = a.formData[f.name];
      if (v !== undefined && v !== '' && v !== null) {
        fieldsHtml += `<div><span style="color:var(--text-dim);width:110px;display:inline-block;vertical-align:top">${f.label}</span> ${String(v).replace(/\n/g, '<br>')}</div>`;
      }
    });
  }
  const flowHtml = a.flow.map(f => {
    const done = f.action === 'approved';
    const rej = f.action === 'rejected';
    const cur = f.stepOrder === a.currentStep && a.status === 'pending';
    const badge = done ? '<span class="badge badge-green">승인</span>'
      : rej ? '<span class="badge badge-red">반려</span>'
      : cur ? '<span class="badge badge-orange">진행중</span>'
      : '<span class="badge badge-gray">대기</span>';
    return `<div style="display:flex;align-items:center;gap:10px;padding:8px;background:var(--bg-2);border-radius:6px">
      <div class="flow-step ${done?'done':rej?'reject':cur?'current':''}">${done?'✓':rej?'✕':f.stepOrder}</div>
      <div style="flex:1;font-size:13px">${f.approverName}${f.comment ? ` · <span style="color:var(--text-dim)">${f.comment}</span>` : ''}</div>
      ${badge}
    </div>`;
  }).join('');
  document.getElementById('apvModalBody').innerHTML = `
    <div style="display:flex;flex-direction:column;gap:8px;font-size:13px">
      <div><span style="color:var(--text-dim);width:110px;display:inline-block">문서번호</span> ${a.docNo || '-'}</div>
      <div><span style="color:var(--text-dim);width:110px;display:inline-block">양식</span> ${a.templateName}</div>
      <div><span style="color:var(--text-dim);width:110px;display:inline-block">기안자</span> ${a.requester}${esc(a.dept ? ' ('+a.dept+')' : '')}</div>
      <div><span style="color:var(--text-dim);width:110px;display:inline-block">기안일</span> ${a.date}</div>
      ${a.amount ? `<div><span style="color:var(--text-dim);width:110px;display:inline-block">금액</span> ${Number(a.amount).toLocaleString()}원</div>` : ''}
      ${fieldsHtml}
    </div>
    ${attachmentListHTML(a.attachments)}
    ${a.referenceIds && a.referenceIds.length ? `
      <div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border)">
        <div style="font-size:12px;font-weight:600;color:var(--text-dim);margin-bottom:8px">👥 참조 (${a.referenceIds.length})</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${a.referenceIds.map(uid => {
            const e = EMPLOYEES.find(x => x.uid === uid);
            return `<span style="background:var(--bg-2);padding:5px 10px;border-radius:6px;font-size:12px">${esc(e ? e.name + (e.position ? ' '+e.position : '') : '(직원 정보 없음)')}</span>`;
          }).join('')}
        </div>
      </div>` : ''}
    <hr style="border:none;border-top:1px solid var(--border);margin:16px 0">
    <div class="card-title" style="font-size:13px;margin-bottom:10px">결재 진행 상황</div>
    <div style="display:flex;flex-direction:column;gap:8px">${flowHtml}</div>`;
  const isAdminOrHR = S.user && (S.user.role === 'ADMIN' || S.user.role === 'HR');
  const inFlow = a.flow.some(f => f.stepOrder === a.currentStep && f.approverUid === S.user.uid);
  const notSelfRequest = a.requesterUid !== S.user.uid;
  const canProcess = a.status === 'pending' && notSelfRequest && (inFlow || isAdminOrHR);
  const isProxy = !inFlow && isAdminOrHR && canProcess;
  const canCancelLeave = a.type === 'leave' && a.status === 'approved' &&
    S.user && (S.user.role === 'ADMIN' || S.user.role === 'HR');
  let footer = `<button class="btn btn-secondary" onclick="closeModal('approvalDetailModal')">닫기</button>`;
  if (canProcess) {
    const proxyLabel = isProxy ? ' (대리)' : '';
    footer += `<button class="btn btn-danger" onclick="processApproval('reject')">❌ 반려${proxyLabel}</button>
       <button class="btn btn-primary" onclick="processApproval('approve')">✓ 승인${proxyLabel}</button>`;
  } else if (canCancelLeave) {
    footer += `<button class="btn btn-danger" onclick="cancelLeaveApproval(${a.id})">🚫 휴가 취소</button>`;
  }
  document.getElementById('apvModalFooter').innerHTML = footer;
  openModal('approvalDetailModal');
}

// 결재 첨부 (작성 시에만 추가, 수정 안 함)
let _apvPendingFiles = [];
function onApvFileSelect(e) {
  _apvPendingFiles.push(...e.target.files);
  e.target.value = '';
  renderPendingAttachments('apvPendingFiles', _apvPendingFiles, 'removeApvPendingFile');
}
function removeApvPendingFile(i) {
  _apvPendingFiles.splice(i, 1);
  renderPendingAttachments('apvPendingFiles', _apvPendingFiles, 'removeApvPendingFile');
}

let _submitApvBusy = false;
let _processApvBusy = false;
async function submitApproval() {
  if (_submitApvBusy) { toast('이미 상신 중입니다. 잠시만 기다려주세요', true); return; }
  if (!S.selectedTemplate) return;
  const t = S.selectedTemplate;
  if (approvalLineSteps.length === 0) { toast('결재자를 최소 1명 이상 지정해주세요', true); return; }
  _submitApvBusy = true;
  // 상신 버튼 비활성
  const submitBtn = document.querySelector('[onclick="submitApproval()"]');
  const originalText = submitBtn ? submitBtn.textContent : '';
  if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = '상신 중...'; }
  try {
    // 폼 데이터 수집
    const formData = {};
    document.querySelectorAll('#formFields [data-field]').forEach(inp => {
      formData[inp.dataset.field] = inp.value.trim();
    });
    // 제목 결정
    const title = formData.title || formData.item || formData.type || t.name;
    // 휴가신청서: 날짜 중복 검증
    if (t.id === 'leave') {
      const ns = formData.start, ne = formData.end || formData.start;
      if (!ns) { toast('휴가 시작일을 입력해주세요', true); return; }
      const mineLeave = [...MY_REQUESTS, ...DONE_APPROVALS]
        .filter(a => a.type === 'leave' && a.requesterUid === S.user.uid
          && (a.status === 'pending' || a.status === 'approved'));
      for (const a of mineLeave) {
        const es = a.formData.start, ee = a.formData.end || a.formData.start;
        if (es && ns <= ee && es <= ne) {
          toast('해당 기간에 이미 신청했거나 승인된 휴가가 있습니다', true);
          return;
        }
      }
      // 서버에서도 최종 확인 (다중 클릭·이중 창 등 대비)
      const { data: existing } = await sb.from('approvals')
        .select('id, form_data, status')
        .eq('template', 'leave')
        .eq('requester_id', S.user.uid)
        .in('status', ['pending', 'approved']);
      if (existing) {
        for (const ex of existing) {
          const fd = ex.form_data || {};
          const es = fd.start, ee = fd.end || fd.start;
          if (es && ns <= ee && es <= ne) {
            toast('해당 기간에 이미 신청했거나 승인된 휴가가 있습니다 (서버 확인)', true);
            return;
          }
        }
      }
    }
    // 금액 추출 (amount 필드가 있으면 숫자만)
    let amount = null;
    if (formData.amount) {
      const n = parseInt(String(formData.amount).replace(/[^0-9]/g, ''), 10);
      if (!isNaN(n)) amount = n;
    }
    // 첨부 업로드
    let attachments = [];
    if (_apvPendingFiles.length > 0) {
      try {
        toast('첨부파일 업로드 중...');
        attachments = await uploadAttachments(_apvPendingFiles, 'approval-attachments');
      } catch (e) { toast(e.message || '첨부파일 업로드 실패', true); return; }
    }
    const docNo = 'A' + new Date().getFullYear() + '-' + Date.now().toString().slice(-6);
    // approvals INSERT
    const { data: apv, error } = await sb.from('approvals').insert({
      doc_no: docNo,
      template: t.id,
      type: t.name,
      title,
      requester_id: S.user.uid,
      form_data: formData,
      status: 'pending',
      current_step: 1,
      total_steps: approvalLineSteps.length,
      amount,
      attachments,
      reference_ids: approvalRefs,
    }).select('id').single();
    if (error) { console.error('상신 실패:', error); toast('상신 실패: ' + error.message, true); return; }
    // approval_flow INSERT (각 결재 단계)
    const flowRows = approvalLineSteps.map((uid, i) => ({
      approval_id: apv.id, step_order: i + 1, approver_id: uid, action: 'pending',
    }));
    const { error: flowErr } = await sb.from('approval_flow').insert(flowRows);
    if (flowErr) {
      console.error('결재선 생성 실패:', flowErr);
      toast('결재선 생성 실패: ' + flowErr.message, true);
      await sb.from('approvals').delete().eq('id', apv.id); // 롤백
      return;
    }
    toast(`✓ ${esc(t.name)}이(가) 상신되었습니다`);
    cancelForm();
    // 1단계 결재자에게 알림
    await createNotifications(approvalLineSteps[0], 'approval_request', '결재 요청', `${esc(S.user.name)}님의 ${esc(t.name)}`, 'approval');
    await loadApprovals();
    renderApproval();
    renderHome();
    renderLeave();
    // 내가 올린 결재 탭으로 이동
    document.querySelectorAll('#approvalTabs .tab').forEach(x => x.classList.toggle('active', x.dataset.tab === 'myreq'));
    document.querySelectorAll('.tabpanel').forEach(p => p.style.display = 'none');
    document.getElementById('tab-myreq').style.display = 'block';
  } catch (e) {
    console.error('상신 예외:', e);
    toast('상신 실패: ' + (e.message || String(e)), true);
  } finally {
    _submitApvBusy = false;
    if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = originalText || '상신'; }
  }
}

async function processApproval(action) {
  if (_processApvBusy) { toast('결재를 처리 중입니다. 잠시만 기다려주세요', true); return; }
  if (!currentApprovalCtx) { closeModal('approvalDetailModal'); return; }
  const a = [...INBOX_APPROVALS, ...MY_REQUESTS, ...DONE_APPROVALS].find(x => x.id === currentApprovalCtx.id);
  if (!a) { closeModal('approvalDetailModal'); return; }
  const isAdminOrHR = S.user && (S.user.role === 'ADMIN' || S.user.role === 'HR');
  // 본인이 현재 단계 결재자인지 확인
  let myStep = a.flow.find(f => f.stepOrder === a.currentStep && f.approverUid === S.user.uid);
  const isProxy = !myStep && isAdminOrHR;
  // 대리 처리 시: 현재 단계의 결재선 row 사용
  if (!myStep && isProxy) {
    myStep = a.flow.find(f => f.stepOrder === a.currentStep);
  }
  if (!myStep) { toast('현재 결재 차례가 아닙니다', true); return; }
  if (a.requesterUid === S.user.uid) { toast('본인이 상신한 결재는 처리할 수 없습니다', true); return; }
  let comment = null;
  if (action === 'reject') {
    const r = prompt('반려 사유를 입력하세요:');
    if (r === null) return;
    if (!r.trim()) { toast('반려 사유를 입력해주세요', true); return; }
    comment = r.trim();
  }
  // 대리 처리 시 comment에 표시
  if (isProxy) {
    const proxyNote = `[${esc(S.user.name)}(${S.user.role}) 대리 처리]`;
    comment = comment ? `${proxyNote} ${comment}` : proxyNote;
  }
  // 중복 처리 방지: 플래그 설정 + 승인/반려 버튼 비활성
  _processApvBusy = true;
  const apvBtns = document.querySelectorAll('#approvalDetailModal [onclick^="processApproval"]');
  apvBtns.forEach(b => { b.disabled = true; b.style.opacity = '0.6'; });
  const _apvCtx = currentApprovalCtx;                       // 감사 로그용 (아래에서 null로 비워지기 전에 보관)
  const _prevInboxN = INBOX_APPROVALS.length;
  try {
  // 1. 결재 단계 갱신
  const { error: fErr } = await sb.from('approval_flow').update({
    action: action === 'approve' ? 'approved' : 'rejected',
    acted_at: new Date().toISOString(),
    comment,
  }).eq('id', myStep.id);
  if (fErr) { console.error('결재 처리 실패:', fErr); toast('처리 실패: ' + fErr.message, true); return; }
  // 2. 문서 상태 갱신
  let upd;
  if (action === 'reject') {
    upd = { status: 'rejected', completed_at: new Date().toISOString() };
  } else if (a.currentStep >= a.totalSteps) {
    upd = { status: 'approved', completed_at: new Date().toISOString() };
  } else {
    upd = { current_step: a.currentStep + 1 };
  }
  const { error: aErr } = await sb.from('approvals').update(upd).eq('id', a.id);
  if (aErr) { console.error('문서 갱신 실패:', aErr); toast('처리 실패: ' + aErr.message, true); return; }
  // 휴가신청서 최종 승인 시 → 주간 스케줄에 휴가 반영
  if (action === 'approve' && a.currentStep >= a.totalSteps && a.type === 'leave') {
    await applyLeaveToSchedule(a);
  }
  // 알림 발송
  if (action === 'approve' && a.currentStep < a.totalSteps) {
    // 다음 단계 결재자에게
    const nextStep = a.flow.find(f => f.stepOrder === a.currentStep + 1);
    if (nextStep) await createNotifications(nextStep.approverUid, 'approval_request', '결재 요청', `${a.requester}님의 ${a.templateName}`, 'approval');
  } else {
    // 최종 결과 → 기안자에게
    const result = action === 'reject' ? '반려' : '승인';
    await createNotifications(a.requesterUid, 'approval_result', `결재 ${result}`, `'${esc(a.title)}' 문서가 ${result}되었습니다`, 'approval');
  }
  await showApvStamp(action);   // 승인·반려 도장
  closeModal('approvalDetailModal');
  currentApprovalCtx = null;
  await loadApprovals();
  renderApproval();
  renderHome();
  renderLeave();
  writeAudit(action === 'approve' ? 'approval_approve' : 'approval_reject', 'approval',
    _apvCtx && _apvCtx.id,
    `${action === 'approve' ? '승인' : '반려'}: ${(_apvCtx && _apvCtx.templateName) || '결재'} (${(_apvCtx && _apvCtx.requester) || ''})`);
  toast(action === 'approve' ? '✓ 결재를 승인했습니다' : '❌ 결재를 반려했습니다');
  // 결재함을 다 비우면 작은 축하
  if (_prevInboxN > 0 && INBOX_APPROVALS.length === 0) {
    fxConfetti(isFancyTheme() ? 90 : 30);
    if (isFancyTheme()) heroSay('결재함 정리 완료! 최고예요 🎉');
  }
  } finally {
    _processApvBusy = false;
    apvBtns.forEach(b => { b.disabled = false; b.style.opacity = ''; });
  }
}

// 휴가 기간을 주간 스케줄에 반영 (type='leave')
async function applyLeaveToSchedule(a) {
  const fd = a.formData || {};
  if (!fd.start) return;
  const endStr = fd.end || fd.start;
  const p = n => String(n).padStart(2, '0');
  const wRows = [];
  const attRows = [];
  const d = new Date(fd.start), endD = new Date(endStr);
  let guard = 0;
  while (d <= endD && guard < 90) {
    const monday = getMondayOfWeek(new Date(d));
    const weekStart = `${monday.getFullYear()}-${p(monday.getMonth()+1)}-${p(monday.getDate())}`;
    const dayIdx = (d.getDay() + 6) % 7; // 월=0 ... 일=6
    wRows.push({
      user_id: a.requesterUid,
      week_start: weekStart,
      day_index: dayIdx,
      type: 'leave',
      detail: fd.type || '휴가',
      updated_by: S.user.uid,
    });
    // attendance 마킹 (휴가 종류를 그대로 기록 — 병가는 연차에서 차감하지 않음)
    const dateStr = `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
    attRows.push({
      user_id: a.requesterUid,
      work_date: dateStr,
      att_type: (fd.type === '병가' ? '병가' : (String(fd.type || '').includes('반차') ? '반차' : '휴가')),
      holiday_type: null,
      check_in_at: null,
      check_out_at: null,
      work_minutes: 0,
      checked: true,
      is_late: false,
    });
    d.setDate(d.getDate() + 1);
    guard++;
  }
  if (wRows.length) {
    const { error } = await sb.from('weekly_schedules')
      .upsert(wRows, { onConflict: 'user_id,week_start,day_index' });
    if (error) console.error('휴가 스케줄 반영 실패:', error);
  }
  // 연차·반차·병가는 attendance에 근태 기록 (해당 날짜가 결근으로 잡히지 않도록)
  // 특별휴가·경조사는 기록 안 함
  // ※ 연차 차감은 attendance 가 아니라 '승인된 휴가 결재'(연차 탭) 기준으로 계산됨
  // ※ 종류가 '반차(오전)'/'반차(오후)' 형태이므로 정확히 일치 비교하지 않고 포함 여부로 판단
  const _lt = String(fd.type || '');
  const shouldDeduct = (_lt === '연차' || _lt === '병가' || _lt.includes('반차'));
  if (attRows.length && shouldDeduct) {
    const { error } = await sb.from('attendance')
      .upsert(attRows, { onConflict: 'user_id,work_date' });
    if (error) console.error('휴가 attendance 반영 실패:', error);
  }
  Object.keys(WEEKLY_DATA).forEach(k => delete WEEKLY_DATA[k]); // 캐시 무효화
}

// 휴가 취소 - 주간 스케줄에서 휴가 표시 제거 (HR/ADMIN)
async function removeLeaveFromSchedule(a) {
  const fd = a.formData || {};
  if (!fd.start) return;
  const endStr = fd.end || fd.start;
  const p = n => String(n).padStart(2, '0');
  const d = new Date(fd.start), endD = new Date(endStr);
  const attDates = [];
  let guard = 0;
  while (d <= endD && guard < 90) {
    const monday = getMondayOfWeek(new Date(d));
    const weekStart = `${monday.getFullYear()}-${p(monday.getMonth()+1)}-${p(monday.getDate())}`;
    const dayIdx = (d.getDay() + 6) % 7;
    await sb.from('weekly_schedules').delete()
      .eq('user_id', a.requesterUid)
      .eq('week_start', weekStart)
      .eq('day_index', dayIdx)
      .eq('type', 'leave'); // 휴가 칸만 삭제 (사용자가 바꾼 칸은 보존)
    // attendance도 함께 지울 날짜 수집
    const dateStr = `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
    attDates.push(dateStr);
    d.setDate(d.getDate() + 1);
    guard++;
  }
  // attendance의 휴가 기록도 삭제 (기록된 종류와 동일하게 매칭)
  // ※ '반차(오전)'/'반차(오후)' 형태이므로 포함 여부로 판단
  const _lt = String(fd.type || '');
  const wasDeductible = (_lt === '연차' || _lt === '병가' || _lt.includes('반차'));
  if (wasDeductible && attDates.length > 0) {
    const attType = (_lt === '병가' ? '병가' : (_lt.includes('반차') ? '반차' : '휴가'));
    await sb.from('attendance').delete()
      .eq('user_id', a.requesterUid)
      .in('work_date', attDates)
      .eq('att_type', attType);
  }
  Object.keys(WEEKLY_DATA).forEach(k => delete WEEKLY_DATA[k]);
}

async function cancelLeaveApproval(id) {
  const a = [...INBOX_APPROVALS, ...MY_REQUESTS, ...DONE_APPROVALS].find(x => x.id === id);
  if (!a) return;
  if (!confirm(`${a.requester}님의 휴가(${esc(a.title)})를 취소하시겠습니까?\n주간 스케줄의 휴가 표시도 함께 삭제되어, 해당 직원이 다시 입력할 수 있게 됩니다.`)) return;
  const { error } = await sb.from('approvals')
    .update({ status: 'cancelled', completed_at: new Date().toISOString() })
    .eq('id', id);
  if (error) { console.error('휴가 취소 실패:', error); toast('취소 실패: ' + error.message, true); return; }
  await removeLeaveFromSchedule(a);
  await createNotifications(a.requesterUid, 'approval_result', '휴가 취소', `'${esc(a.title)}' 휴가가 관리자에 의해 취소되었습니다`, 'leave');
  closeModal('approvalDetailModal');
  currentApprovalCtx = null;
  await loadApprovals();
  renderApproval();
  renderHome();
  renderLeave();
  renderWeekSchedule();
  toast('✓ 휴가가 취소되었습니다');
}

function persistApprovals() { /* 백엔드 이전 완료 - no-op */ }

async function loadApprovals() {
  if (!S.user) return;
  const { data, error } = await sbFetchAll(() => sb.from('approvals')
    .select('id, doc_no, template, type, title, requester_id, form_data, status, current_step, total_steps, amount, submitted_at, attachments, reference_ids, requester:profiles!requester_id(name,dept,position), flow:approval_flow(id,step_order,approver_id,action,comment,acted_at,approver:profiles!approver_id(name,position,dept))')
    .order('submitted_at', { ascending: false })
    .order('id', { ascending: false }));
  if (error) { console.error('결재 로드 실패:', error); return; }
  INBOX_APPROVALS.length = 0;
  MY_REQUESTS.length = 0;
  DONE_APPROVALS.length = 0;
  const uid = S.user.uid;
  (data || []).forEach(row => {
    const obj = approvalRowToObj(row);
    if (obj.status !== 'pending') {
      DONE_APPROVALS.push(obj);
    } else if (obj.requesterUid === uid) {
      MY_REQUESTS.push(obj);
    } else {
      const myStep = obj.flow.find(f => f.approverUid === uid);
      if (myStep && myStep.stepOrder === obj.currentStep) {
        INBOX_APPROVALS.push(obj);
      }
    }
  });
  // 승인 휴가가 캘린더에 반영되도록 갱신 (동료 휴가도 다시 받기)
  invalidateCalendarLeaves();
  if (typeof renderCalendar === 'function' && document.getElementById('calendarBody')) renderCalendar();
}

