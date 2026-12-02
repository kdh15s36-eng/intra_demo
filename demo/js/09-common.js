// SCV NET v2 · 09-common — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 직원 디렉토리 ==============
function renderDirectory() {
  const q = (document.getElementById('empSearch')?.value || '').toLowerCase();
  const filtered = q ? EMPLOYEES.filter(e => e.name.toLowerCase().includes(q) || e.dept.toLowerCase().includes(q) || e.position.toLowerCase().includes(q)) : EMPLOYEES;
  // 헤더 카운트 갱신
  const headerDesc = document.getElementById('directoryHeaderDesc');
  if (headerDesc) headerDesc.textContent = `전체 직원 ${EMPLOYEES.length}명 · 부서별 보기`;
  // 관리자 KPI도 함께 갱신 (관리자 페이지가 열려있을 때)
  const adminKpi = document.getElementById('adminKpiTotalEmp');
  const adminKpiSub = document.getElementById('adminKpiTotalEmpSub');
  if (adminKpi) adminKpi.textContent = EMPLOYEES.length;
  if (adminKpiSub) adminKpiSub.textContent = `활성 ${EMPLOYEES.length}명`;
  let html = '';
  getAllDepts().forEach(dept => {
    const list = filtered.filter(e => e.dept === dept);
    if (list.length === 0) return;
    html += `<div class="dept-section">
      <div class="dept-title">${deptIcon(dept)} ${esc(dept)} <span style="color:var(--text-faint);font-weight:500">(${list.length}명)</span></div>
      <div class="emp-grid">
        ${list.map(e => `
          <div class="emp-card">
            <div class="avatar">${avatarInner(e)}</div>
            <div class="emp-info">
              <div class="emp-name">${esc(e.name)} ${e.isLead ? '<span class="badge badge-orange">팀장</span>' : ''}</div>
              <div class="emp-position">${esc(e.position ? e.position + ' · ' : '')}${e.id}</div>
              <div class="emp-contact">
                ${e.email ? `<span>📧 ${e.email}</span>` : ''}
                ${e.phone ? `<span>📱 ${e.phone}</span>` : ''}
              </div>
            </div>
          </div>`).join('')}
      </div>
    </div>`;
  });
  document.getElementById('directoryBody').innerHTML = html || '<div style="text-align:center;padding:40px;color:var(--text-dim)">검색 결과가 없습니다</div>';
}

// ============== 공통 ==============
function openModal(id) { document.getElementById(id).classList.add('show'); }
function closeModal(id) { document.getElementById(id).classList.remove('show'); }
// 알림 메시지: 화면 아래쪽 둥근 알림 · 성공(✓)/실패(!)/안내(앞 이모지) — 메시지 앞의 ✓·⚠️는 아이콘으로 옮겨 중복 표시 방지
function toast(msg, isErr) {
  const old = document.querySelector('.toast');
  if (old) old.remove();
  let text = String(msg == null ? '' : msg).trim(), icon = '', kind = isErr ? 'err' : 'ok';
  const m = text.match(/^(✓|✔️|✔|⚠️|⚠|❌|[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\uFE0F?)\s*/u);
  if (m) { icon = m[1]; text = text.slice(m[0].length); }
  if (/^(⚠️|⚠|❌)$/.test(icon)) kind = 'err';
  else if (icon && !/^(✓|✔️|✔)$/.test(icon)) kind = isErr ? 'err' : 'info';
  const ic = kind === 'err' ? (icon === '❌' ? '✕' : '!') : kind === 'info' ? icon : '✓';
  const t = document.createElement('div');
  t.className = 'toast toast-' + kind;
  t.setAttribute('role', 'status');
  t.innerHTML = `<span class="toast-ic">${ic}</span><span class="toast-msg">${text}</span>`;
  document.body.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 260); }, 2800);
}

// ===== 감사 로그 =====
async function writeAudit(action, targetType, targetId, summary, meta) {
  if (!S.user) return;
  try {
    await sb.from('audit_log').insert({
      actor_id: S.user.uid,
      actor_name: S.user.name || '',
      action, target_type: targetType || null,
      target_id: targetId != null ? String(targetId) : null,
      summary: summary || null,
      meta: meta || null,
    });
  } catch (e) { /* 감사 로그 실패가 본 기능을 막지 않도록 무음 처리 */ }
}

// ===== 에러 리포트 자동 수집 =====
let _errReportCount = 0;          // 세션당 상한
const _errReportSeen = new Set(); // 동일 오류 중복 방지
async function reportError(message, source, stack) {
  try {
    if (!S.user) return;                       // 로그인 상태에서만
    if (_errReportCount >= 20) return;         // 세션당 최대 20건
    const key = (message || '') + '|' + (source || '');
    if (_errReportSeen.has(key)) return;       // 같은 오류 1회만
    _errReportSeen.add(key);
    _errReportCount++;
    await sb.from('error_reports').insert({
      user_id: S.user.uid,
      user_name: S.user.name || '',
      message: String(message || '').slice(0, 500),
      source: String(source || '').slice(0, 300),
      stack: String(stack || '').slice(0, 2000),
      ua: navigator.userAgent.slice(0, 300),
      url: location.hash || location.pathname,
    });
  } catch (e) { /* 리포트 실패는 무시 */ }
}
window.addEventListener('error', (e) => {
  // 리소스 로드 오류(img 등)는 제외, 스크립트 오류만
  if (e.message) reportError(e.message, `${e.filename || ''}:${e.lineno || ''}`, e.error && e.error.stack);
});
window.addEventListener('unhandledrejection', (e) => {
  const r = e.reason;
  reportError('[Promise] ' + (r && r.message ? r.message : String(r)), '', r && r.stack);
});

// ===== 감사 로그 조회 =====
let AUDIT_LOGS = [];
const AUDIT_ACTION_KR = {
  approval_approve: '결재 승인', approval_reject: '결재 반려', role_change: '권한 변경',
  employee_edit: '직원 정보 수정', employee_deactivate: '직원 비활성화', leave_correct: '연차 정정',
  expense_settle: '지출 정산',
};
async function loadAuditLog() {
  const { data, error } = await sb.from('audit_log').select('*').order('created_at', { ascending: false }).limit(200);
  const el = document.getElementById('auditList');
  if (error) {
    if (el) el.innerHTML = `<div style="color:var(--text-dim);padding:12px 0">불러오지 못했습니다. audit_log_setup.sql을 먼저 실행했는지 확인해주세요.<br><span style="font-size:11px;color:var(--text-faint)">${esc(error.message)}</span></div>`;
    return;
  }
  AUDIT_LOGS = data || [];
  renderAuditLog();
}
function renderAuditLog() {
  const el = document.getElementById('auditList');
  if (!el) return;
  const f = (document.getElementById('auditFilterAction') || {}).value || '';
  const list = f ? AUDIT_LOGS.filter(a => a.action === f) : AUDIT_LOGS;
  if (list.length === 0) { el.innerHTML = '<div style="color:var(--text-dim);padding:12px 0">기록이 없습니다.</div>'; return; }
  el.innerHTML = list.map(a => {
    const dt = a.created_at ? new Date(a.created_at) : null;
    const when = dt ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}` : '';
    return `<div style="display:flex;gap:10px;padding:9px 0;border-bottom:1px solid var(--border);font-size:13px">
      <span style="flex-shrink:0;color:var(--text-faint);font-size:11px;width:110px">${when}</span>
      <span class="badge badge-gray" style="flex-shrink:0">${esc(AUDIT_ACTION_KR[a.action] || a.action)}</span>
      <span style="flex:1;min-width:0">${esc(a.summary || '')}</span>
      <span style="flex-shrink:0;color:var(--text-dim);font-size:11px">${esc(a.actor_name || '')}</span>
    </div>`;
  }).join('');
}

// ===== 에러 리포트 조회 =====
async function loadErrorReports() {
  const { data, error } = await sb.from('error_reports').select('*').order('created_at', { ascending: false }).limit(100);
  const el = document.getElementById('errorList');
  const cnt = document.getElementById('errorCount');
  if (error) {
    if (el) el.innerHTML = `<div style="color:var(--text-dim);padding:12px 0">불러오지 못했습니다. error_reports_setup.sql을 먼저 실행했는지 확인해주세요.<br><span style="font-size:11px;color:var(--text-faint)">${esc(error.message)}</span></div>`;
    return;
  }
  const list = data || [];
  if (cnt) cnt.textContent = `최근 ${list.length}건`;
  if (!el) return;
  if (list.length === 0) { el.innerHTML = '<div style="color:var(--text-dim);padding:12px 0">수집된 오류가 없습니다. 👍</div>'; return; }
  el.innerHTML = list.map(r => {
    const dt = r.created_at ? new Date(r.created_at) : null;
    const when = dt ? `${dt.getMonth() + 1}/${dt.getDate()} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}` : '';
    const dev = /iPhone|iPad/.test(r.ua || '') ? '📱 iOS' : /Android/.test(r.ua || '') ? '📱 Android' : '💻 PC';
    return `<div style="padding:10px 0;border-bottom:1px solid var(--border);font-size:12px">
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:3px">
        <span style="color:var(--text-faint)">${when}</span>
        <span class="badge badge-gray">${dev}</span>
        <span style="color:var(--text-dim)">${esc(r.user_name || '')}</span>
        <span style="color:var(--text-faint);font-size:11px">${esc(r.url || '')}</span>
      </div>
      <div style="color:#dc2626;font-family:monospace;font-size:12px;word-break:break-all">${esc(r.message || '')}</div>
      ${r.source ? `<div style="color:var(--text-faint);font-size:11px;margin-top:2px">${esc(r.source)}</div>` : ''}
    </div>`;
  }).join('');
}

function showInstallGuide() {
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua);
  const isAndroid = /Android/.test(ua);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
  if (isStandalone) { toast('이미 앱으로 설치되어 실행 중이에요 👍'); return; }

  const step = (n, t) => `<div style="display:flex;gap:10px;margin-bottom:10px"><span style="flex-shrink:0;width:22px;height:22px;border-radius:50%;background:var(--accent);color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center">${n}</span><span style="font-size:13px;line-height:1.5">${t}</span></div>`;
  let html = '';
  if (isIOS) {
    html = `<div style="font-weight:700;margin-bottom:12px">📱 아이폰 (Safari)</div>` +
      step(1, '하단의 <b>공유 버튼</b> (□↑) 을 누릅니다') +
      step(2, '메뉴에서 <b>"홈 화면에 추가"</b> 를 선택합니다') +
      step(3, '오른쪽 위 <b>"추가"</b> 를 누르면 완료!') +
      `<div style="margin-top:12px;padding:10px 12px;background:rgba(245,130,42,0.10);border-radius:8px;font-size:12px;color:var(--text-dim);line-height:1.5">⚠️ 푸시 알림은 <b>홈 화면에 추가한 아이콘</b>으로 열었을 때만 받을 수 있어요. 반드시 홈 화면 아이콘으로 실행하세요.</div>`;
  } else if (isAndroid) {
    html = `<div style="font-weight:700;margin-bottom:12px">📱 안드로이드 (Chrome)</div>` +
      step(1, '오른쪽 위 <b>⋮ 메뉴</b> 를 누릅니다') +
      step(2, '<b>"앱 설치"</b> 또는 <b>"홈 화면에 추가"</b> 를 선택합니다') +
      step(3, '<b>"설치"</b> 를 누르면 완료!');
  } else {
    html = `<div style="font-weight:700;margin-bottom:12px">💻 PC (Chrome / Edge)</div>` +
      step(1, '주소창 오른쪽의 <b>설치 아이콘</b> (⊕ 또는 모니터 모양) 을 누릅니다') +
      step(2, '<b>"설치"</b> 를 누르면 독립 창 + 바탕화면 아이콘으로 설치됩니다') +
      `<div style="margin-top:12px;padding:10px 12px;background:var(--bg-2);border-radius:8px;font-size:12px;color:var(--text-dim);line-height:1.5">설치 아이콘이 안 보이면: 메뉴(⋮) → "앱 설치" 또는 "이 사이트를 앱으로 설치"</div>`;
  }
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.style.display = 'flex';
  backdrop.innerHTML = `<div class="modal" style="max-width:420px">
    <div class="modal-header"><div class="modal-title">📲 앱 설치 방법</div>
    <button class="modal-close">✕</button></div>
    <div class="modal-body">${html}</div>
  </div>`;
  backdrop.querySelector('.modal-close').onclick = () => backdrop.remove();
  backdrop.onclick = (e) => { if (e.target === backdrop) backdrop.remove(); };
  document.body.appendChild(backdrop);
}

