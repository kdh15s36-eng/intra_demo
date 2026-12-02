// SCV NET v2 · 21-admin — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 관리자: 로그인 팝업 공지 ==============
let POPUPS = [];
let _popupSelUsers = new Set();
let _popupSelDepts = new Set();

// 편집 중인 내용으로 실제 팝업 미리보기 (저장/기록 없음)
function previewPopup() {
  const title = document.getElementById('popupTitle').value.trim();
  if (!title) { toast('제목을 입력하면 미리볼 수 있어요', true); return; }
  const p = {
    kind: document.getElementById('popupKind').value,
    title,
    body: document.getElementById('popupBody').value,
    creator_name: S.user.name + (S.user.position ? ' ' + S.user.position : ''),
    _preview: true,
  };
  showOnePopup(p);
}

async function loadPopups() {
  const { data, error } = await sb.from('login_popups').select('*').order('created_at', { ascending: false });
  const el = document.getElementById('popupList');
  if (error) {
    if (el) el.innerHTML = `<div style="color:var(--text-dim);padding:12px 0">불러오지 못했습니다. login_popup_setup.sql을 먼저 실행했는지 확인해주세요.<br><span style="font-size:11px;color:var(--text-faint)">${esc(error.message)}</span></div>`;
    return;
  }
  POPUPS = data || [];
  renderPopupList();
}

function renderPopupList() {
  const el = document.getElementById('popupList');
  if (!el) return;
  if (POPUPS.length === 0) { el.innerHTML = '<div style="color:var(--text-dim);padding:12px 0">등록된 팝업이 없습니다.</div>'; return; }
  const todayKey = (() => { const d = new Date(); return `${d.getFullYear()}-${padN(d.getMonth() + 1)}-${padN(d.getDate())}`; })();
  el.innerHTML = POPUPS.map(p => {
    const active = p.enabled && p.start_date <= todayKey && p.end_date >= todayKey;
    const targetTxt = p.target_type === 'all' ? '전 직원'
      : p.target_type === 'dept' ? `부서: ${(p.target_depts || []).join(', ')}`
      : `인원 ${(p.target_uids || []).length}명`;
    return `<div class="card" style="padding:14px;margin-bottom:10px;border:1px solid var(--border)">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
        <div style="font-weight:600">${POPUP_KIND_KR[p.kind] || '📢 공지'} ${esc(p.title)}</div>
        <span class="badge ${active ? 'badge-success' : 'badge-gray'}">${active ? '노출중' : (p.enabled ? '대기/종료' : '꺼짐')}</span>
      </div>
      <div style="font-size:12px;color:var(--text-dim);margin-bottom:8px">${esc(targetTxt)} · ${p.start_date} ~ ${p.end_date}</div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-secondary btn-sm" onclick="editPopup(${p.id})">✏️ 수정</button>
        <button class="btn btn-secondary btn-sm" onclick="togglePopup(${p.id}, ${!p.enabled})">${p.enabled ? '⏸ 끄기' : '▶️ 켜기'}</button>
        <button class="btn btn-ghost btn-sm" onclick="deletePopup(${p.id})" style="color:#dc2626;margin-left:auto">🗑 삭제</button>
      </div>
    </div>`;
  }).join('');
}

function openPopupEditor() {
  document.getElementById('popupEditId').value = '';
  document.getElementById('popupKind').value = 'notice';
  document.getElementById('popupTitle').value = '';
  document.getElementById('popupBody').value = '';
  document.getElementById('popupTargetType').value = 'all';
  document.getElementById('popupDuration').value = '3';
  const d = new Date();
  document.getElementById('popupStart').value = `${d.getFullYear()}-${padN(d.getMonth() + 1)}-${padN(d.getDate())}`;
  _popupSelUsers = new Set(); _popupSelDepts = new Set();
  onPopupTargetChange();
  openModal('popupEditModal');
}

function editPopup(id) {
  const p = POPUPS.find(x => x.id === id); if (!p) return;
  document.getElementById('popupEditId').value = p.id;
  document.getElementById('popupKind').value = p.kind || 'notice';
  document.getElementById('popupTitle').value = p.title || '';
  document.getElementById('popupBody').value = p.body || '';
  document.getElementById('popupTargetType').value = p.target_type || 'all';
  document.getElementById('popupStart').value = p.start_date;
  const days = Math.round((new Date(p.end_date) - new Date(p.start_date)) / 86400000) + 1;
  document.getElementById('popupDuration').value = [1, 2, 3, 5, 7].includes(days) ? String(days) : '3';
  _popupSelDepts = new Set(p.target_depts || []);
  _popupSelUsers = new Set(p.target_uids || []);
  onPopupTargetChange();
  openModal('popupEditModal');
}

function onPopupTargetChange() {
  const t = document.getElementById('popupTargetType').value;
  document.getElementById('popupDeptWrap').style.display = t === 'dept' ? 'block' : 'none';
  document.getElementById('popupUsersWrap').style.display = t === 'users' ? 'block' : 'none';
  if (t === 'dept') renderPopupDeptPicker();
  if (t === 'users') renderPopupUserPicker();
}

function renderPopupDeptPicker() {
  const el = document.getElementById('popupDeptList');
  if (!el) return;
  const depts = [...new Set(EMPLOYEES.map(e => e.dept).filter(Boolean))].sort();
  el.innerHTML = depts.map(d => {
    const on = _popupSelDepts.has(d);
    return `<button class="chip ${on ? 'active' : ''}" onclick="togglePopupDept('${esc(d)}')">${esc(d)}</button>`;
  }).join('');
}
function togglePopupDept(d) {
  if (_popupSelDepts.has(d)) _popupSelDepts.delete(d); else _popupSelDepts.add(d);
  renderPopupDeptPicker();
}

function renderPopupUserPicker() {
  const el = document.getElementById('popupUserList');
  if (!el) return;
  const q = (document.getElementById('popupUserSearch').value || '').toLowerCase();
  const list = EMPLOYEES.filter(e => e.uid && (!q || (e.name || '').toLowerCase().includes(q)));
  el.innerHTML = list.map(e => {
    const on = _popupSelUsers.has(e.uid);
    return `<label style="display:flex;align-items:center;gap:8px;padding:5px 4px;cursor:pointer;font-size:13px">
      <input type="checkbox" ${on ? 'checked' : ''} onchange="togglePopupUser('${e.uid}')" style="width:15px;height:15px">
      ${esc(e.name)} <span style="color:var(--text-faint);font-size:11px">${esc(e.dept || '')} ${esc(e.position || '')}</span>
    </label>`;
  }).join('') || '<div style="color:var(--text-dim);font-size:12px;padding:8px">검색 결과 없음</div>';
}
function togglePopupUser(uid) {
  if (_popupSelUsers.has(uid)) _popupSelUsers.delete(uid); else _popupSelUsers.add(uid);
}

async function savePopup() {
  const id = document.getElementById('popupEditId').value;
  const title = document.getElementById('popupTitle').value.trim();
  if (!title) { toast('제목을 입력해주세요', true); return; }
  const targetType = document.getElementById('popupTargetType').value;
  if (targetType === 'dept' && _popupSelDepts.size === 0) { toast('부서를 선택해주세요', true); return; }
  if (targetType === 'users' && _popupSelUsers.size === 0) { toast('인원을 선택해주세요', true); return; }
  const start = document.getElementById('popupStart').value;
  if (!start) { toast('시작일을 선택해주세요', true); return; }
  const dur = parseInt(document.getElementById('popupDuration').value, 10);
  const endD = new Date(start); endD.setDate(endD.getDate() + dur - 1);
  const end = `${endD.getFullYear()}-${padN(endD.getMonth() + 1)}-${padN(endD.getDate())}`;
  const row = {
    kind: document.getElementById('popupKind').value,
    title,
    body: document.getElementById('popupBody').value.trim(),
    target_type: targetType,
    target_depts: targetType === 'dept' ? [..._popupSelDepts] : null,
    target_uids: targetType === 'users' ? [..._popupSelUsers] : null,
    start_date: start,
    end_date: end,
  };
  let error;
  if (id) {
    ({ error } = await sb.from('login_popups').update(row).eq('id', id));
  } else {
    row.enabled = true;
    row.created_by = S.user.uid;
    row.creator_name = S.user.name + (S.user.position ? ' ' + S.user.position : '');
    ({ error } = await sb.from('login_popups').insert(row));
  }
  if (error) { toast('저장 실패: ' + error.message, true); return; }
  closeModal('popupEditModal');
  toast(id ? '수정되었습니다' : '팝업이 등록되었습니다');
  loadPopups();
}

async function togglePopup(id, enabled) {
  const { error } = await sb.from('login_popups').update({ enabled }).eq('id', id);
  if (error) { toast('변경 실패: ' + error.message, true); return; }
  loadPopups();
}

async function deletePopup(id) {
  if (!confirm('이 팝업을 삭제할까요?')) return;
  const { error } = await sb.from('login_popups').delete().eq('id', id);
  if (error) { toast('삭제 실패: ' + error.message, true); return; }
  toast('삭제했어요');
  loadPopups();
}

// ============== 관리자: 정기 알림 설정 ==============
let REMINDERS = [];
const DOW_KR = ['일', '월', '화', '수', '목', '금', '토'];

async function loadReminders() {
  const { data, error } = await sb.from('reminder_settings').select('*').order('id');
  if (error) {
    const el = document.getElementById('reminderList');
    if (el) el.innerHTML = `<div style="color:var(--text-dim);padding:12px 0">설정을 불러오지 못했습니다. reminder_admin_setup.sql을 먼저 실행했는지 확인해주세요.<br><span style="font-size:11px;color:var(--text-faint)">${esc(error.message)}</span></div>`;
    return;
  }
  REMINDERS = data || [];
  renderReminderList();
}

function reminderTypeLabel(t) {
  return { schedule_next: '다음주 스케줄 미기입자', schedule_this: '이번주 스케줄 미기입자', weekly_lead: '팀장 전원', custom: '커스텀' }[t] || t;
}

function renderReminderList() {
  const el = document.getElementById('reminderList');
  if (!el) return;
  if (REMINDERS.length === 0) {
    el.innerHTML = '<div style="color:var(--text-dim);padding:12px 0">등록된 정기 알림이 없습니다.</div>';
    return;
  }
  const dowOpts = (sel) => DOW_KR.map((d, i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${d}요일</option>`).join('');
  const hourOpts = (sel) => Array.from({ length: 24 }, (_, h) => `<option value="${h}"${h === sel ? ' selected' : ''}>${String(h).padStart(2, '0')}시</option>`).join('');
  const domOpts = (sel) => Array.from({ length: 31 }, (_, i) => { const d = i + 1; return `<option value="${d}"${d === sel ? ' selected' : ''}>${d}일</option>`; }).join('') + `<option value="31"${sel === 31 ? ' selected' : ''}>말일</option>`;
  const deptOpts = (sel) => {
    const depts = [...new Set(EMPLOYEES.map(e => e.dept).filter(Boolean))].sort();
    return `<option value="all"${sel === 'all' ? ' selected' : ''}>전체 직원</option>` +
      `<option value="leads"${sel === 'leads' ? ' selected' : ''}>팀장 전원</option>` +
      depts.map(d => `<option value="${esc(d)}"${sel === d ? ' selected' : ''}>${esc(d)}</option>`).join('');
  };

  el.innerHTML = REMINDERS.map(r => {
    const isCustom = r.rtype === 'custom';
    const freq = r.freq || 'weekly';
    const isMonthly = freq === 'monthly';
    // 주기 선택 (커스텀만 월간 가능)
    const freqSel = isCustom ? `<select id="rm_freq_${r.id}" onchange="onReminderFreqChange(${r.id})" style="padding:6px 8px;border:1px solid var(--border);border-radius:6px;background:var(--bg-2);color:var(--text)">
        <option value="weekly"${!isMonthly ? ' selected' : ''}>매주</option>
        <option value="monthly"${isMonthly ? ' selected' : ''}>매월</option>
      </select>` : '';
    return `<div class="card" style="padding:14px;margin-bottom:12px;border:1px solid var(--border)">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px">
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:600;font-size:14px">
          <input type="checkbox" ${r.enabled ? 'checked' : ''} onchange="toggleReminder(${r.id}, this.checked)" style="width:16px;height:16px">
          ${esc(r.label)}
        </label>
        <span class="badge ${r.enabled ? 'badge-success' : 'badge-gray'}">${r.enabled ? '켜짐' : '꺼짐'}</span>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:13px">
        ${freqSel}
        <select id="rm_dow_${r.id}" style="padding:6px 8px;border:1px solid var(--border);border-radius:6px;background:var(--bg-2);color:var(--text);display:${isMonthly ? 'none' : ''}">${dowOpts(r.dow)}</select>
        <select id="rm_dom_${r.id}" style="padding:6px 8px;border:1px solid var(--border);border-radius:6px;background:var(--bg-2);color:var(--text);display:${isMonthly ? '' : 'none'}">${domOpts(r.dom || 1)}</select>
        <select id="rm_hour_${r.id}" style="padding:6px 8px;border:1px solid var(--border);border-radius:6px;background:var(--bg-2);color:var(--text)">${hourOpts(r.hour)}</select>
        ${isCustom ? `<select id="rm_target_${r.id}" style="padding:6px 8px;border:1px solid var(--border);border-radius:6px;background:var(--bg-2);color:var(--text)">${deptOpts(r.target)}</select>` : `<span style="color:var(--text-dim);font-size:12px">→ ${reminderTypeLabel(r.rtype)}</span>`}
      </div>
      ${isCustom ? `
      <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px">
        <input type="text" id="rm_title_${r.id}" value="${esc(r.title || '')}" maxlength="50" placeholder="제목" style="padding:7px 10px;border:1px solid var(--border);border-radius:6px;background:var(--bg-2);color:var(--text);font-size:13px">
        <textarea id="rm_msg_${r.id}" rows="2" maxlength="200" placeholder="내용" style="padding:7px 10px;border:1px solid var(--border);border-radius:6px;background:var(--bg-2);color:var(--text);font-size:13px">${esc(r.message || '')}</textarea>
      </div>` : `<div style="margin-top:8px;font-size:12px;color:var(--text-dim)">제목: ${esc(r.title || '')} · ${esc(r.message || '')}</div>`}
      <div style="display:flex;gap:8px;margin-top:10px">
        <button class="btn btn-primary btn-sm" onclick="saveReminder(${r.id})">💾 저장</button>
        <button class="btn btn-secondary btn-sm" onclick="testReminder(${r.id})">📤 지금 테스트 발송</button>
        <button class="btn btn-ghost btn-sm" onclick="deleteReminder(${r.id})" style="color:#dc2626;margin-left:auto">🗑 삭제</button>
      </div>
    </div>`;
  }).join('');
}

// 주기(매주/매월) 변경 시 요일/날짜 선택 토글
function onReminderFreqChange(id) {
  const freq = document.getElementById('rm_freq_' + id).value;
  const dowEl = document.getElementById('rm_dow_' + id);
  const domEl = document.getElementById('rm_dom_' + id);
  if (dowEl) dowEl.style.display = (freq === 'monthly') ? 'none' : '';
  if (domEl) domEl.style.display = (freq === 'monthly') ? '' : 'none';
}

async function toggleReminder(id, enabled) {
  const { error } = await sb.from('reminder_settings').update({ enabled }).eq('id', id);
  if (error) { toast('변경 실패: ' + error.message, true); return; }
  const r = REMINDERS.find(x => x.id === id); if (r) r.enabled = enabled;
  renderReminderList();
  toast(enabled ? '알림을 켰어요' : '알림을 껐어요');
}

async function saveReminder(id) {
  const r = REMINDERS.find(x => x.id === id); if (!r) return;
  const patch = {
    dow: parseInt(document.getElementById('rm_dow_' + id).value, 10),
    hour: parseInt(document.getElementById('rm_hour_' + id).value, 10),
  };
  // 주기(매주/매월) — 커스텀만 선택 가능
  const freqEl = document.getElementById('rm_freq_' + id);
  if (freqEl) {
    patch.freq = freqEl.value;
    if (patch.freq === 'monthly') {
      patch.dom = parseInt(document.getElementById('rm_dom_' + id).value, 10);
    }
  }
  if (r.rtype === 'custom') {
    patch.target = document.getElementById('rm_target_' + id).value;
    patch.title = (document.getElementById('rm_title_' + id).value || '').trim();
    patch.message = (document.getElementById('rm_msg_' + id).value || '').trim();
    if (!patch.title) { toast('제목을 입력해주세요', true); return; }
  }
  const { error } = await sb.from('reminder_settings').update(patch).eq('id', id);
  if (error) { toast('저장 실패: ' + error.message, true); return; }
  Object.assign(r, patch);
  const when = (patch.freq === 'monthly')
    ? `매월 ${patch.dom === 31 ? '말일' : patch.dom + '일'} ${String(patch.hour).padStart(2, '0')}시`
    : `매주 ${DOW_KR[patch.dow]}요일 ${String(patch.hour).padStart(2, '0')}시`;
  toast(`저장됨 · ${when}`);
  renderReminderList();
}

async function addCustomReminder() {
  const rkey = 'custom_' + Date.now();
  const { data, error } = await sb.from('reminder_settings').insert({
    rkey, label: '새 반복 알림', rtype: 'custom', enabled: false,
    freq: 'weekly', dow: 1, dom: 1, hour: 9, title: '', message: '', target: 'all', is_builtin: false,
  }).select().single();
  if (error) { toast('추가 실패: ' + error.message, true); return; }
  REMINDERS.push(data);
  renderReminderList();
  toast('커스텀 알림을 추가했어요. 내용을 채우고 저장하세요.');
}

async function deleteReminder(id) {
  const r = REMINDERS.find(x => x.id === id); if (!r) return;
  const warn = r.is_builtin
    ? `"${r.label}" 은 기본 제공 알림입니다.\n\n삭제하면 목록에서 사라지고, 되살리려면 reminder_admin_setup.sql 을 다시 실행해야 합니다.\n\n(그냥 안 쓰려면 삭제 대신 "끄기"를 권장합니다)\n\n정말 삭제할까요?`
    : `"${r.label}" 반복 알림을 삭제할까요?`;
  if (!confirm(warn)) return;
  const { error } = await sb.from('reminder_settings').delete().eq('id', id);
  if (error) { toast('삭제 실패: ' + error.message, true); return; }
  REMINDERS = REMINDERS.filter(x => x.id !== id);
  renderReminderList();
  toast('삭제했어요');
}

// 지금 테스트 발송 (조건 무시하고 즉시 대상에게 알림)
async function testReminder(id) {
  const r = REMINDERS.find(x => x.id === id); if (!r) return;
  let targetUids = [];
  if (r.rtype === 'weekly_lead') {
    targetUids = EMPLOYEES.filter(e => e.role === 'LEAD' && e.uid).map(e => e.uid);
  } else if (r.rtype === 'schedule_next' || r.rtype === 'schedule_this') {
    // 스케줄 미기입자 판정은 서버(cron)에서 처리 — 테스트는 본인에게만 보냄
    targetUids = [S.user.uid];
    toast('스케줄 미기입 대상은 실제 발송 시 서버가 판정합니다. 미리보기로 본인에게만 보냅니다.');
  } else {
    const target = document.getElementById('rm_target_' + id)?.value || r.target;
    let list = EMPLOYEES.filter(e => e.uid);
    if (target === 'leads') list = list.filter(e => e.role === 'LEAD');
    else if (target !== 'all') list = list.filter(e => e.dept === target);
    targetUids = list.map(e => e.uid);
  }
  const title = (r.rtype === 'custom' ? (document.getElementById('rm_title_' + id)?.value || r.title) : r.title) || '알림';
  const message = (r.rtype === 'custom' ? (document.getElementById('rm_msg_' + id)?.value || r.message) : r.message) || '';
  if (targetUids.length === 0) { toast('발송 대상이 없습니다', true); return; }
  if (!confirm(`지금 ${targetUids.length}명에게 테스트 발송할까요?\n\n제목: ${title}`)) return;
  const ntype = r.rtype === 'weekly_lead' ? 'weekly_reminder' : (r.rtype.startsWith('schedule') ? 'schedule_reminder' : 'broadcast');
  await createNotifications(targetUids, ntype, title, message, r.link || null);
  toast(`${targetUids.length}명에게 테스트 발송했어요 📤`);
}

// ============== 관리자: 전체 알림 보내기 ==============
function bcTargetList() {
  const sel = document.getElementById('bcTarget');
  const val = sel ? sel.value : 'all';
  let list = EMPLOYEES.filter(e => e.uid);
  if (val && val !== 'all') list = list.filter(e => (e.dept || '') === val);
  return list;
}
function updateBroadcastCount() {
  const el = document.getElementById('bcCount');
  if (el) el.textContent = `받는 사람 ${bcTargetList().length}명`;
}
function renderBroadcastDepts() {
  const sel = document.getElementById('bcTarget');
  if (!sel) return;
  const prev = sel.value;
  const depts = [...new Set(EMPLOYEES.map(e => e.dept).filter(Boolean))].sort();
  sel.innerHTML = '<option value="all">전체 직원</option>' +
    depts.map(d => `<option value="${d}">${d}</option>`).join('');
  if (prev) sel.value = prev;
  updateBroadcastCount();
}
async function sendBroadcast() {
  const u = S.user;
  if (!u || (u.role !== 'ADMIN' && u.role !== 'HR')) { toast('권한이 없습니다', true); return; }
  const titleEl = document.getElementById('bcTitle');
  const msgEl = document.getElementById('bcMessage');
  const linkEl = document.getElementById('bcLink');
  const title = (titleEl.value || '').trim();
  const message = (msgEl.value || '').trim();
  const link = linkEl.value || null;
  if (!title) { toast('제목을 입력해주세요', true); titleEl.focus(); return; }
  const targets = bcTargetList();
  if (targets.length === 0) { toast('받는 사람이 없습니다', true); return; }
  const sel = document.getElementById('bcTarget');
  const scope = (sel && sel.value !== 'all') ? `${sel.value} 부서` : '전체 직원';
  if (!confirm(`${scope} ${targets.length}명에게 알림을 보낼까요?\n\n제목: ${title}`)) return;

  const btn = document.getElementById('bcSendBtn');
  if (btn) { btn.disabled = true; btn.textContent = '보내는 중…'; }
  try {
    await createNotifications(targets.map(e => e.uid), 'broadcast', title, message, link);
    toast(`${targets.length}명에게 알림을 보냈어요 📢`);
    titleEl.value = ''; msgEl.value = ''; linkEl.value = '';
  } catch (e) {
    console.error('전체 알림 실패:', e);
    toast('알림 발송에 실패했어요', true);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '📢 알림 보내기'; }
  }
}

// ============== 직원 정보 관리 (ADMIN/HR) ==============
let editingEmpUid = null;

// 직원별 연차 사용일수 캐시 (ADMIN/HR만 로드)
let _annualUsageCache = {};

// 전 직원 연차 사용량 (연차 탭과 동일한 데이터·규칙으로 메모리에서 계산)
function buildAnnualUsageMap() {
  const map = {};
  const thisYear = new Date().getFullYear();
  const all = [...INBOX_APPROVALS, ...MY_REQUESTS, ...DONE_APPROVALS];
  const seen = new Set();
  all.forEach(a => {
    if (a.type !== 'leave' || a.status !== 'approved') return;
    if (seen.has(a.id)) return;      // 같은 건이 여러 배열에 있을 수 있어 중복 제거
    seen.add(a.id);
    const fd = a.formData || {};
    const t = String(fd.type || '');
    if (t === '병가' || t === '경조사' || t === '특별휴가') return; // 연차 미차감
    if (!leaveCountsInYear(fd, thisYear)) return;   // 올해 사용분만 (연차관리대장과 동일 기준)
    let d = parseFloat(fd.days);
    if (isNaN(d)) d = t.includes('반차') ? 0.5 : 1;
    map[a.requesterUid] = (map[a.requesterUid] || 0) + d;
  });
  return map;
}

async function loadAnnualUsageForAll() {
  if (!S.user || (S.user.role !== 'ADMIN' && S.user.role !== 'HR')) return;
  _annualUsageCache = buildAnnualUsageMap();
  renderEmpMgmt();
}

function renderEmpMgmt() {
  const tbody = document.getElementById('empMgmtBody');
  if (!tbody) return;
  // 렌더 시점마다 최신 결재 데이터로 다시 계산 (로드 순서에 영향받지 않도록)
  _annualUsageCache = buildAnnualUsageMap();
  if (EMPLOYEES.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-dim);padding:18px">직원이 없습니다</td></tr>';
    return;
  }
  tbody.innerHTML = EMPLOYEES.map(e => {
    const total = e.annualLeaveDays ?? 15;
    const used = _annualUsageCache[e.uid] || 0;
    const remaining = total - used;
    const remColor = remaining <= 0 ? '#dc2626' : remaining <= 3 ? '#ea580c' : 'inherit';
    return `
    <tr>
      <td style="font-family:monospace;font-size:12px">${e.id}</td>
      <td><b>${esc(e.name)}</b></td>
      <td>${esc(e.dept || '-')}</td>
      <td>${esc(e.position || '-')}</td>
      <td class="num">${total}일</td>
      <td class="num" style="color:${remColor};font-weight:600">${remaining}일</td>
      <td style="font-size:12px;color:var(--text-dim)">${e.hireDate || '-'}</td>
      <td style="white-space:nowrap">
        <button class="btn btn-secondary btn-sm" onclick="openEmpEdit('${e.uid}')">수정</button>
        <button class="btn btn-ghost btn-sm" onclick="resetEmployeePassword('${e.uid}')" style="color:#dc2626" title="비밀번호 초기화">🔑</button>
      </td>
    </tr>`;
  }).join('');
}

// 비밀번호 초기화 (Edge Function 호출)
async function resetEmployeePassword(uid) {
  const emp = EMPLOYEES.find(e => e.uid === uid);
  if (!emp) return;
  if (S.user.role !== 'ADMIN' && S.user.role !== 'HR') {
    toast('ADMIN/HR 권한이 필요합니다', true);
    return;
  }
  if (!confirm(`${esc(emp.name)} (${emp.id})님의 비밀번호를 임시 비밀번호로 초기화하시겠습니까?\n\n초기화 후 임시 비밀번호를 직원에게 직접 안내해주세요.`)) return;

  const { data: { session } } = await sb.auth.getSession();
  if (!session) { toast('로그인이 필요합니다', true); return; }

  toast('비밀번호 초기화 중...');
  try {
    const resp = await fetch(`${SUPABASE_URL}/functions/v1/reset-password`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${session.access_token}`,
        'apikey': SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ target_user_id: uid }),
    });
    const result = await resp.json();
    if (!resp.ok || !result.success) {
      toast('초기화 실패: ' + (result.error || `HTTP ${resp.status}`), true);
      return;
    }
    // 결과 표시 모달
    showResetResultModal(emp, result.temp_password);
  } catch (e) {
    console.error(e);
    toast('초기화 실패: ' + e.message, true);
  }
}

function showResetResultModal(emp, tempPwd) {
  // 동적 모달 생성 또는 alert로 단순 처리
  const modal = document.getElementById('pwdResetResultModal');
  if (modal) {
    document.getElementById('pwdResetEmp').textContent = `${esc(emp.name)} (${emp.id})`;
    document.getElementById('pwdResetTemp').textContent = tempPwd;
    openModal('pwdResetResultModal');
  } else {
    alert(`✓ ${esc(emp.name)}님 비밀번호 초기화 완료\n\n임시 비밀번호: ${tempPwd}\n\n직원에게 안내하고, 로그인 후 마이페이지에서 본인 비밀번호로 변경하도록 알려주세요.`);
  }
}

function copyResetPwd() {
  const pwd = document.getElementById('pwdResetTemp')?.textContent;
  if (!pwd) return;
  navigator.clipboard.writeText(pwd).then(
    () => toast('✓ 임시 비밀번호가 복사되었습니다'),
    () => toast('복사 실패 - 직접 입력해주세요', true)
  );
}

function openEmpEdit(uid) {
  const e = EMPLOYEES.find(x => x.uid === uid);
  if (!e) return;
  editingEmpUid = uid;
  document.getElementById('emName').textContent = `${e.id} · ${esc(e.name)}`;
  document.getElementById('emFullName').value = e.name || '';
  document.getElementById('emDept').value = e.dept || '';
  document.getElementById('emPosition').value = e.position || '';
  document.getElementById('emWorkType').value = e.workType || '사무직';
  document.getElementById('emHireDate').value = e.hireDate || '';
  document.getElementById('emAnnualLeave').value = e.annualLeaveDays ?? 15;
  updateEmpLeaveHint();
  document.getElementById('emBirth').value = e.birthDate || '';
  document.getElementById('emPhone').value = e.phone || '';
  document.getElementById('emEmail').value = e.email || '';
  openModal('empEditModal');
}

// ============== 연차 부여 규칙 ==============
// 1년 이상 3년 미만 15일 · 3년 이상부터 2년마다 1일 추가 · 최대 25일
// 기준: 그해 1월 1일 현재 만 근속연수 (1월 1일에 1년 미만이면 1주년부터 15일, 그 전까지는 월차)
function annualLeaveByYears(years) {
  if (years < 3) return 15;
  return Math.min(25, 15 + Math.floor((years - 1) / 2));
}
function fullYearsAt(hireDate, ref) {
  const h = new Date(hireDate);
  if (isNaN(h)) return null;
  let y = ref.getFullYear() - h.getFullYear();
  if (ref.getMonth() < h.getMonth() || (ref.getMonth() === h.getMonth() && ref.getDate() < h.getDate())) y--;
  return y;
}
// 반환: null(입사일 없음/그해 이후 입사) 또는 { days, years, label, note }
function leaveGrantFor(hireDate, year) {
  if (!hireDate || !/^\d{4}-\d{2}-\d{2}/.test(hireDate)) return null;
  const hy = parseInt(hireDate.slice(0, 4), 10);
  if (hy > year) return null;
  const years = fullYearsAt(hireDate, new Date(year, 0, 1));
  if (years == null) return null;
  if (years < 1) {
    const anniv = `${hy + 1}${hireDate.slice(4, 10)}`;
    return { days: 15, years, label: '1년 미만', note: hy + 1 === year ? `${anniv} 1주년부터 (그 전엔 월차)` : `${anniv} 1주년부터` };
  }
  return { days: annualLeaveByYears(years), years, label: `${years}년`, note: '' };
}
// 홈 '오늘 할 일' → 관리자 패널의 연차 일괄 부여 카드 열기
function openLeaveGrantFromTodo() {
  navigate('admin');
  _leaveGrantYear = new Date().getFullYear();
  renderLeaveGrant().catch(() => {});
  setTimeout(() => openAdminSection('leaveGrantCard'), 50);
}
// 직원 정보 수정 모달: 입사일 기준 규정 연차 안내
function updateEmpLeaveHint() {
  const el = document.getElementById('emAnnualLeaveHint');
  if (!el) return;
  const hd = (document.getElementById('emHireDate') || {}).value || '';
  const y = new Date().getFullYear();
  const g = leaveGrantFor(hd, y);
  el.textContent = g ? `규정상 ${y}년 ${g.days}일 (1/1 근속 ${g.label})` : '';
}

let _leaveGrantYear = null;
let _leaveGrantApplied = {};   // { '2027': '2027-01-02 김동현 · 12명' }
function leaveGrantDefaultYear() {
  const now = new Date();
  return now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();   // 12월엔 내년 미리보기
}
function shiftLeaveGrantYear(d) {
  const cur = new Date().getFullYear();
  _leaveGrantYear = Math.min(cur + 1, Math.max(cur - 1, (_leaveGrantYear || cur) + d));
  renderLeaveGrant();
}
function leaveGrantRows(year) {
  return EMPLOYEES.map(e => {
    const g = leaveGrantFor(e.hireDate, year);
    const cur = e.annualLeaveDays ?? 15;
    return { e, g, cur, diff: !!g && g.days !== cur };
  });
}
async function loadLeaveGrantStatus(year) {
  try {
    const { data, error } = await sb.from('audit_log')
      .select('created_at, actor_name, meta').eq('action', 'leave_grant').eq('target_id', String(year))
      .order('created_at', { ascending: false }).limit(1);
    if (error || !data || !data.length) { _leaveGrantApplied[year] = ''; return; }
    const r = data[0];
    const n = r.meta && Array.isArray(r.meta.changes) ? r.meta.changes.length : 0;
    _leaveGrantApplied[year] = `${localDateOf(r.created_at)} ${r.actor_name || ''} · ${n}명 변경`;
  } catch (e) { _leaveGrantApplied[year] = ''; }
}
async function renderLeaveGrant() {
  const tbody = document.getElementById('leaveGrantBody');
  if (!tbody || !S.user) return;
  if (_leaveGrantYear == null) _leaveGrantYear = leaveGrantDefaultYear();
  const year = _leaveGrantYear;
  const thisYear = new Date().getFullYear();
  document.getElementById('leaveGrantYearLabel').textContent = `${year}년`;
  const rows = leaveGrantRows(year);
  tbody.innerHTML = rows.length ? rows.map(({ e, g, cur, diff }) => {
    const sub = !g ? (e.hireDate ? `${e.hireDate} · ${year}년 이후 입사` : '입사일 없음 — 직원 정보에서 입력')
      : `${e.hireDate} · ${g.label}${g.note ? ' · ' + esc(g.note) : ''}`;
    return `<tr${diff ? ' style="background:rgba(245,130,42,0.06)"' : ''}>
      <td><input type="checkbox" class="leave-grant-chk" data-uid="${e.uid}" ${diff ? 'checked' : 'disabled'} onchange="updateLeaveGrantHint()"></td>
      <td><b>${esc(e.name)}</b> <span style="font-size:11px;color:var(--text-dim)">${esc(e.position || '')}</span>
        <div style="font-size:11px;color:var(--text-dim);line-height:1.5">${sub}</div></td>
      <td class="num" style="white-space:nowrap">${cur}일</td>
      <td class="num" style="font-weight:700;white-space:nowrap${diff ? ';color:var(--accent)' : ''}">${g ? g.days + '일' : '-'}</td>
    </tr>`;
  }).join('') : '<tr><td colspan="4" style="text-align:center;color:var(--text-dim);padding:18px">직원이 없습니다</td></tr>';
  const allChk = document.getElementById('leaveGrantAll');
  if (allChk) allChk.checked = rows.some(r => r.diff);
  // 적용 이력
  const st = document.getElementById('leaveGrantStatus');
  if (st) st.textContent = '';
  if (!(year in _leaveGrantApplied)) await loadLeaveGrantStatus(year);
  if (st && _leaveGrantYear === year) {
    st.textContent = _leaveGrantApplied[year] ? `✅ 적용됨: ${_leaveGrantApplied[year]}` : (year <= thisYear ? '아직 일괄 적용 안 함' : '미리보기');
  }
  updateLeaveGrantHint();
}
function toggleLeaveGrantAll(on) {
  document.querySelectorAll('.leave-grant-chk:not(:disabled)').forEach(c => { c.checked = on; });
  updateLeaveGrantHint();
}
function updateLeaveGrantHint() {
  const btn = document.getElementById('leaveGrantApplyBtn');
  const hint = document.getElementById('leaveGrantHint');
  if (!btn || !hint) return;
  const year = _leaveGrantYear;
  const thisYear = new Date().getFullYear();
  const n = document.querySelectorAll('.leave-grant-chk:checked').length;
  // 부여 연차는 '올해' 값 하나로 저장되므로, 올해만 적용 가능 (내년 값을 미리 넣으면 올해 잔여 연차가 바뀜)
  if (year !== thisYear) {
    btn.disabled = true;
    btn.style.opacity = '0.5';
    btn.textContent = '선택한 직원 적용';
    hint.textContent = year > thisYear ? `${year}년 1월 1일부터 적용할 수 있어요 (지금은 미리보기)` : '지난 연도는 조회만 가능해요';
    return;
  }
  btn.disabled = n === 0;
  btn.style.opacity = n ? '' : '0.5';
  btn.textContent = n ? `선택한 ${n}명 적용` : '선택한 직원 적용';
  hint.textContent = n ? '적용하면 직원들의 잔여 연차가 바로 바뀝니다' : '규정과 다른 직원이 없어요';
}
async function applyLeaveGrant() {
  if (!S.user || (S.user.role !== 'ADMIN' && S.user.role !== 'HR')) { toast('ADMIN/HR 권한이 필요합니다', true); return; }
  const year = _leaveGrantYear;
  if (year !== new Date().getFullYear()) return;
  const uids = [...document.querySelectorAll('.leave-grant-chk:checked')].map(c => c.dataset.uid);
  const changes = leaveGrantRows(year)
    .filter(r => r.g && uids.includes(r.e.uid) && r.g.days !== r.cur)
    .map(r => ({ uid: r.e.uid, name: r.e.name, from: r.cur, to: r.g.days, years: r.g.years }));
  if (!changes.length) { toast('변경할 직원이 없어요', true); return; }
  const preview = changes.slice(0, 8).map(c => `· ${c.name} ${c.from}일 → ${c.to}일`).join('\n') + (changes.length > 8 ? `\n· 외 ${changes.length - 8}명` : '');
  if (!confirm(`${year}년 연차를 규정대로 적용할까요?\n\n${preview}`)) return;
  const btn = document.getElementById('leaveGrantApplyBtn');
  if (btn) { btn.disabled = true; btn.textContent = '적용 중...'; }
  const done = [], failed = [];
  for (const c of changes) {
    const { error } = await sb.from('profiles').update({ annual_leave_days: c.to }).eq('id', c.uid);
    if (error) { failed.push(c.name); console.error('연차 적용 실패:', c.name, error); continue; }
    done.push(c);
    const emp = EMPLOYEES.find(e => e.uid === c.uid);
    if (emp) emp.annualLeaveDays = c.to;
    if (S.user.uid === c.uid) S.user.annualLeaveDays = c.to;
  }
  if (done.length) {
    await writeAudit('leave_grant', 'year', year, `${year}년 연차 일괄 부여 (${done.length}명)`, { changes: done });
    delete _leaveGrantApplied[year];
  }
  toast(failed.length ? `${done.length}명 적용 · ${failed.length}명 실패 (${failed.join(', ')})` : `✓ ${done.length}명 연차를 적용했어요`, failed.length > 0);
  renderLeaveGrant();
  renderEmpMgmt();
  renderLeave();
}

async function saveEmployeeEdit() {
  if (!editingEmpUid) return;
  const name = document.getElementById('emFullName').value.trim();
  const dept = document.getElementById('emDept').value.trim();
  const position = document.getElementById('emPosition').value.trim();
  const workType = document.getElementById('emWorkType').value;
  const hireDate = document.getElementById('emHireDate').value;
  const annualLeave = parseInt(document.getElementById('emAnnualLeave').value, 10);
  const birth = document.getElementById('emBirth').value;
  const phone = document.getElementById('emPhone').value.trim();
  const email = document.getElementById('emEmail').value.trim();
  if (!name) { toast('이름을 입력해주세요', true); return; }
  if (isNaN(annualLeave) || annualLeave < 0) { toast('연차 일수가 올바르지 않습니다', true); return; }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast('이메일 형식이 올바르지 않습니다', true); return; }
  const { error } = await sb.from('profiles').update({
    name, dept: dept || null, position: position || null,
    work_type: workType, hire_date: hireDate || null,
    annual_leave_days: annualLeave,
    birth_date: birth || null, phone: phone || null, email: email || null,
  }).eq('id', editingEmpUid);
  if (error) { console.error(error); toast('저장 실패: ' + error.message, true); return; }
  // 로컬 갱신
  const emp = EMPLOYEES.find(e => e.uid === editingEmpUid);
  if (emp) {
    emp.name = name; emp.dept = dept; emp.position = position;
    emp.workType = workType; emp.hireDate = hireDate;
    emp.annualLeaveDays = annualLeave;
    emp.birthDate = birth; emp.phone = phone; emp.email = email;
  }
  if (S.user && S.user.uid === editingEmpUid) {
    Object.assign(S.user, {
      name, dept, position, workType,
      hireDate, annualLeaveDays: annualLeave,
      birthDate: birth, phone, email,
    });
    refreshUserUI();
  }
  closeModal('empEditModal');
  renderEmpMgmt();
  writeAudit('employee_edit', 'employee', editingEmpUid, `${name} 정보 수정 (연차 ${annualLeave}일)`, { dept, position, annualLeaveDays: annualLeave });
  toast('✓ 직원 정보가 수정되었습니다');
  editingEmpUid = null;
}

async function deactivateEmployee() {
  if (!editingEmpUid) return;
  const emp = EMPLOYEES.find(e => e.uid === editingEmpUid);
  if (!emp) return;
  if (!confirm(`"${esc(emp.name)}" 직원을 비활성화하시겠습니까?\n\n· 명단·결재선·휴가에서 사라집니다\n· 로그인 계정은 유지되지만 사실상 사용 불가\n· 데이터는 보존되며 필요 시 복구 가능합니다`)) return;
  const { error } = await sb.from('profiles').update({ is_active: false }).eq('id', editingEmpUid);
  if (error) { toast('비활성화 실패: ' + error.message, true); return; }
  // 퇴사자에게 더 이상 푸시가 가지 않도록 구독 삭제
  try { await sb.from('push_subscriptions').delete().eq('user_uid', editingEmpUid); } catch (e) { console.warn('푸시 구독 삭제 실패(무시 가능):', e); }
  const empName = emp.name;
  const idx = EMPLOYEES.findIndex(e => e.uid === editingEmpUid);
  if (idx >= 0) EMPLOYEES.splice(idx, 1);
  closeModal('empEditModal');
  renderEmpMgmt();
  writeAudit('employee_deactivate', 'employee', editingEmpUid, `${empName} 비활성화(퇴사 처리)`);
  toast('비활성화되었습니다');
  editingEmpUid = null;
}

// ============== 출퇴근 통계 ==============
let statsYear = new Date().getFullYear();
let statsMonth = new Date().getMonth() + 1; // 1~12
let _statsCache = []; // 마지막으로 계산된 통계 (CSV용)

function changeStatsMonth(delta) {
  statsMonth += delta;
  if (statsMonth < 1) { statsMonth = 12; statsYear -= 1; }
  else if (statsMonth > 12) { statsMonth = 1; statsYear += 1; }
  loadAndRenderStats();
}
function goStatsThisMonth() {
  const now = new Date();
  statsYear = now.getFullYear(); statsMonth = now.getMonth() + 1;
  loadAndRenderStats();
}

async function loadAndRenderStats() {
  document.getElementById('statsMonthLabel').textContent = `${statsYear}년 ${statsMonth}월`;
  const tbody = document.getElementById('attendanceStatsBody');
  tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:18px;color:var(--text-dim)">통계 집계 중...</td></tr>';

  const start = `${statsYear}-${padN(statsMonth)}-01`;
  const lastDay = new Date(statsYear, statsMonth, 0).getDate();
  const end = `${statsYear}-${padN(statsMonth)}-${padN(lastDay)}`;

  const { data: att, error } = await sbFetchAll(() => sb.from('attendance')
    .select('user_id, work_date, check_in_at, check_out_at, att_type, work_minutes, checked, is_late')
    .gte('work_date', start).lte('work_date', end)
    .order('work_date').order('user_id'));
  if (error) {
    console.error(error);
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:18px;color:var(--danger)">통계 조회 실패: ' + error.message + '</td></tr>';
    return;
  }

  // 직원별 집계
  const byUser = {};
  (att || []).forEach(a => {
    if (!byUser[a.user_id]) byUser[a.user_id] = { workDays: 0, lateDays: 0, leaveDays: 0, totalMin: 0, workMinSamples: [] };
    const u = byUser[a.user_id];
    const isLeave = a.att_type === '휴가' || a.att_type === '반차' || a.att_type === '병가';
    if (isLeave) { u.leaveDays++; return; }
    // 구분이 '근무'이거나, 출근시간/근무시간이 있거나, 지각·체크 표시가 있으면 근무일로 인정
    const hasWork = a.att_type === '근무'
      || !!a.check_in_at
      || (a.work_minutes && a.work_minutes > 0)
      || a.is_late
      || a.checked;
    if (!hasWork) return;
    u.workDays++;
    if (a.is_late) u.lateDays++;
    const mins = a.work_minutes || 0;
    if (mins > 0) {
      u.totalMin += mins;
      u.workMinSamples.push(mins);
    }
  });

  const fmtDuration = (totalMin) => {
    if (totalMin == null || totalMin === 0) return '-';
    const h = Math.floor(totalMin / 60), m = totalMin % 60;
    return `${h}시간 ${m}분`;
  };
  const avg = (arr) => arr.length ? Math.round(arr.reduce((s, x) => s + x, 0) / arr.length) : null;

  _statsCache = EMPLOYEES.map(e => {
    const u = byUser[e.uid] || { workDays: 0, lateDays: 0, leaveDays: 0, totalMin: 0, workMinSamples: [] };
    return {
      name: e.name, dept: e.dept || '-',
      workDays: u.workDays,
      lateDays: u.lateDays,
      leaveDays: u.leaveDays,
      totalMin: u.totalMin,
      avgWorkMin: avg(u.workMinSamples),
    };
  });

  if (_statsCache.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:18px;color:var(--text-dim)">집계할 직원이 없습니다</td></tr>';
    return;
  }
  tbody.innerHTML = _statsCache.map(r => `
    <tr>
      <td><b>${esc(r.name)}</b></td>
      <td style="font-size:12px;color:var(--text-dim)">${esc(r.dept)}</td>
      <td class="num">${r.workDays}일</td>
      <td class="num" style="color:${r.lateDays > 0 ? '#dc2626' : 'inherit'}">${r.lateDays}회</td>
      <td class="num" style="color:${r.leaveDays > 0 ? '#059669' : 'inherit'}">${r.leaveDays}일</td>
      <td class="num" style="font-size:12px">${fmtDuration(r.totalMin)}</td>
      <td class="num" style="font-size:12px">${fmtDuration(r.avgWorkMin)}</td>
    </tr>`).join('');
}

function exportStatsCSV() {
  if (!_statsCache.length) { toast('내보낼 데이터가 없습니다', true); return; }
  const fmtMin = (m) => (m == null || m === 0) ? '' : `${Math.floor(m/60)}시간 ${m%60}분`;
  const rows = [
    ['이름', '부서', '근무일', '지각', '휴가', '총 근무시간', '평균 근무시간'],
    ..._statsCache.map(r => [r.name, r.dept, r.workDays, r.lateDays, r.leaveDays, fmtMin(r.totalMin), fmtMin(r.avgWorkMin)])
  ];
  const csv = '\uFEFF' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `출퇴근통계_${statsYear}-${padN(statsMonth)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast('CSV가 다운로드되었습니다');
}

// ============== 폴더 권한 관리 ==============
let editingFolderId = null;
const VIS_LABEL = { all: '전체 직원', dept: '특정 부서', role: '특정 권한' };

function renderFolderPerm() {
  const tbody = document.getElementById('folderPermBody');
  if (!tbody) return;
  if (FOLDERS.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-dim);padding:18px">폴더가 없습니다</td></tr>';
    return;
  }
  tbody.innerHTML = FOLDERS.map(f => {
    let target = '-';
    if (f.visibility === 'dept') target = (f.allowedDepts || []).join(', ') || '<span style="color:var(--danger)">미지정</span>';
    else if (f.visibility === 'role') target = (f.allowedRoles || []).map(roleLabel).join(', ') || '<span style="color:var(--danger)">미지정</span>';
    else target = '전체 직원';
    return `
      <tr>
        <td><b>📁 ${esc(f.name)}</b></td>
        <td style="font-size:12px">${VIS_LABEL[f.visibility] || f.visibility}</td>
        <td style="font-size:12px;color:var(--text-dim)">${target}</td>
        <td><button class="btn btn-secondary btn-sm" onclick="openFolderPermEdit(${f.id})">수정</button></td>
      </tr>`;
  }).join('');
}

function onFpVisibilityChange() {
  const v = document.getElementById('fpVisibility').value;
  document.getElementById('fpDeptArea').style.display = v === 'dept' ? 'block' : 'none';
  document.getElementById('fpRoleArea').style.display = v === 'role' ? 'block' : 'none';
}

function openFolderPermEdit(id) {
  const f = FOLDERS.find(x => x.id === id);
  if (!f) return;
  editingFolderId = id;
  document.getElementById('fpFolderName').textContent = f.name;
  document.getElementById('fpVisibility').value = f.visibility || 'all';

  // 부서 체크박스 목록 (실제 직원들의 부서 unique)
  const allDepts = [...new Set(EMPLOYEES.map(e => e.dept).filter(Boolean))].sort();
  const dl = document.getElementById('fpDeptList');
  dl.innerHTML = allDepts.map(d => `
    <label style="display:flex;align-items:center;gap:8px">
      <input type="checkbox" value="${d}" ${(f.allowedDepts || []).includes(d) ? 'checked' : ''}>
      <span>${d}</span>
    </label>`).join('') || '<div style="color:var(--text-dim);font-size:12px">부서 정보가 없습니다</div>';

  // 권한 체크박스
  document.getElementById('fpRoleLead').checked = (f.allowedRoles || []).includes('LEAD');
  document.getElementById('fpRoleEmp').checked = (f.allowedRoles || []).includes('EMPLOYEE');

  onFpVisibilityChange();
  openModal('folderPermModal');
}

async function saveFolderPerm() {
  if (!editingFolderId) return;
  const vis = document.getElementById('fpVisibility').value;
  const payload = { visibility: vis, allowed_depts: null, allowed_roles: null };
  if (vis === 'dept') {
    const depts = [...document.querySelectorAll('#fpDeptList input:checked')].map(i => i.value);
    if (depts.length === 0) { toast('하나 이상의 부서를 선택해주세요', true); return; }
    payload.allowed_depts = depts;
  } else if (vis === 'role') {
    const roles = [];
    if (document.getElementById('fpRoleLead').checked) roles.push('LEAD');
    if (document.getElementById('fpRoleEmp').checked) roles.push('EMPLOYEE');
    if (roles.length === 0) { toast('하나 이상의 권한을 선택해주세요', true); return; }
    payload.allowed_roles = roles;
  }
  const { error } = await sb.from('folders').update(payload).eq('id', editingFolderId);
  if (error) { toast('저장 실패: ' + error.message, true); return; }
  // 로컬 갱신
  const f = FOLDERS.find(x => x.id === editingFolderId);
  if (f) {
    f.visibility = vis;
    f.allowedDepts = payload.allowed_depts || [];
    f.allowedRoles = payload.allowed_roles || [];
  }
  closeModal('folderPermModal');
  renderFolderPerm();
  renderFolderTabs();
  toast('✓ 폴더 권한이 변경되었습니다');
  editingFolderId = null;
}

// ============== 공휴일 관리 ==============
let editingHolidayDate = null; // 수정 모드면 기존 날짜

function renderHolidays() {
  const tbody = document.getElementById('holidayList');
  if (!tbody) return;
  const list = Object.entries(HOLIDAYS).sort((a, b) => a[0].localeCompare(b[0]));
  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-dim);padding:18px">등록된 공휴일이 없습니다</td></tr>';
    return;
  }
  tbody.innerHTML = list.map(([date, name]) => {
    const isSub = name.includes('대체');
    return `<tr>
      <td style="font-family:monospace">${date}</td>
      <td><b style="color:#dc2626">${esc(name)}</b></td>
      <td>${isSub ? '<span class="badge badge-orange">대체공휴일</span>' : '<span class="badge badge-red">공휴일</span>'}</td>
      <td style="white-space:nowrap">
        <button class="btn btn-secondary btn-sm" onclick="openHolidayEdit('${date}')">수정</button>
        <button class="btn btn-danger btn-sm" onclick="deleteHoliday('${date}')">삭제</button>
      </td>
    </tr>`;
  }).join('');
}

function openHolidayAdd() {
  editingHolidayDate = null;
  document.getElementById('holidayModalTitle').textContent = '🎌 공휴일 추가';
  document.getElementById('hdDate').value = '';
  document.getElementById('hdName').value = '';
  document.getElementById('hdSubstitute').checked = false;
  openModal('holidayModal');
}

function openHolidayEdit(date) {
  editingHolidayDate = date;
  const name = HOLIDAYS[date] || '';
  document.getElementById('holidayModalTitle').textContent = '🎌 공휴일 수정';
  document.getElementById('hdDate').value = date;
  document.getElementById('hdName').value = name.replace(/^대체공휴일\s*\(?([^)]*)\)?\s*$/, '$1').trim() || name;
  document.getElementById('hdSubstitute').checked = name.includes('대체');
  openModal('holidayModal');
}

async function saveHoliday() {
  const date = document.getElementById('hdDate').value;
  let name = document.getElementById('hdName').value.trim();
  const isSub = document.getElementById('hdSubstitute').checked;
  if (!date) { toast('날짜를 입력해주세요', true); return; }
  if (!name) { toast('이름을 입력해주세요', true); return; }
  if (isSub && !name.includes('대체')) name = `대체공휴일 (${name})`;

  let error;
  if (editingHolidayDate && editingHolidayDate !== date) {
    // 날짜가 바뀐 수정 → 기존 삭제 후 새로 INSERT
    await sb.from('holidays').delete().eq('date', editingHolidayDate);
    delete HOLIDAYS[editingHolidayDate];
    ({ error } = await sb.from('holidays').insert({ date, name, is_substitute: isSub }));
  } else if (editingHolidayDate) {
    ({ error } = await sb.from('holidays').update({ name, is_substitute: isSub }).eq('date', date));
  } else {
    ({ error } = await sb.from('holidays').upsert({ date, name, is_substitute: isSub }));
  }
  if (error) { toast('저장 실패: ' + error.message, true); return; }
  HOLIDAYS[date] = name;
  closeModal('holidayModal');
  renderHolidays();
  renderCalendar(); // 캘린더도 즉시 갱신
  toast('✓ 저장되었습니다');
  editingHolidayDate = null;
}

async function deleteHoliday(date) {
  const name = HOLIDAYS[date];
  if (!confirm(`${date} "${name}" 공휴일을 삭제하시겠습니까?`)) return;
  const { error } = await sb.from('holidays').delete().eq('date', date);
  if (error) { toast('삭제 실패: ' + error.message, true); return; }
  delete HOLIDAYS[date];
  renderHolidays();
  renderCalendar();
  toast('삭제되었습니다');
}

// 아바타 표시 (사진 있으면 이미지, 없으면 이름 첫 글자)
function applyAvatar(elId, user) {
  const el = document.getElementById(elId);
  if (!el || !user) return;
  if (user.avatarUrl) {
    el.innerHTML = `<img src="${user.avatarUrl}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block">`;
  } else {
    el.innerHTML = '';
    el.textContent = (user.name || '?').charAt(0);
  }
}

// innerHTML 안에 삽입할 아바타 내용 (직원 디렉토리 등 동적 렌더용)
function avatarInner(user) {
  if (!user) return '?';
  return user.avatarUrl
    ? `<img src="${user.avatarUrl}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block">`
    : (user.name || '?').charAt(0);
}

// renderNotice 재정의 - 카테고리별 색상 배지
function renderNotice(cat = 'all') {
  const list = cat === 'all' ? NOTICES : NOTICES.filter(n => n.cat === cat);
  const el = document.getElementById('noticeList');
  if (!el) return;
  if (!list.length) {
    el.innerHTML = emptyState('등록된 공지가 없습니다', 'kkebi');
    return;
  }
  el.innerHTML = list.map(n => `
    <div class="notice-card ${n.important ? 'important' : ''}" onclick="openNotice(${n.id})">
      <div class="notice-header">
        ${n.important ? '<span class="badge badge-orange">📌 중요</span>' : ''}
        <span class="badge ${CAT_BADGE[n.cat] || 'badge-gray'}">${esc(n.cat)}</span>
        <span class="notice-title">${esc(n.title)}</span>
      </div>
      <div class="notice-excerpt">${esc(n.excerpt)}</div>
      <div class="notice-meta" style="margin-top:8px">${n.author} · ${n.date}</div>
    </div>`).join('');
}

// 홈 "오늘 할 일" 위젯 — 미결재 · 미기입 주간배치 · 안 읽은 공지 · 주간업무(팀장)
async function renderHomeTodos() {
  const card = document.getElementById('homeTodoCard');
  const list = document.getElementById('homeTodoList');
  if (!card || !list || !S.user) return;
  const todos = [];

  // 1) 내가 결재할 대기 건
  const inboxN = (typeof INBOX_APPROVALS !== 'undefined') ? INBOX_APPROVALS.length : 0;
  if (inboxN > 0) todos.push({ icon: '✅', text: `결재 대기 ${inboxN}건`, view: 'approval' });

  // 이번 주 월요일 키
  const p2 = n => String(n).padStart(2, '0');
  const mon = new Date();
  const w = (mon.getDay() + 6) % 7; mon.setDate(mon.getDate() - w);
  const weekKey = `${mon.getFullYear()}-${p2(mon.getMonth() + 1)}-${p2(mon.getDate())}`;

  // 2) 이번 주 개인 주간 배치(weekly_schedules) 미기입 — 본인 데이터 직접 조회
  try {
    const { count, error } = await sb.from('weekly_schedules')
      .select('user_id', { count: 'exact', head: true })
      .eq('user_id', S.user.uid).eq('week_start', weekKey);
    if (!error && !count) todos.push({ icon: '📅', text: '이번 주 스케줄 미등록', view: 'schedule' });
  } catch (e) { /* 조회 실패 시 항목 생략 */ }

  // 3) 안 읽은 공지
  const unreadN = (typeof READ_NOTICE_IDS !== 'undefined')
    ? NOTICES.filter(n => !READ_NOTICE_IDS.has(n.id)).length : 0;
  if (unreadN > 0) todos.push({ icon: '📢', text: `안 읽은 공지 ${unreadN}건`, view: 'notice' });

  // 4) 이번 주 주간 업무 미제출 (팀장) — 본인 부서가 이번 주에 올렸는지 확인
  //    weekly_reports 는 dept 단위 저장(user_id 없음). 팀장만 대상.
  if (S.user.role === 'LEAD' && S.user.dept) {
    try {
      const { count } = await sb.from('weekly_reports')
        .select('id', { count: 'exact', head: true })
        .eq('dept', S.user.dept).eq('week_start', weekKey);
      if (!count || count === 0) todos.push({ icon: '📝', text: '이번 주 주간 업무 미제출', view: 'weekly' });
    } catch (e) { /* 조회 실패 시 생략 */ }
  }

  // 5) (관리자·인사) 1월: 올해 연차를 규정대로 일괄 부여했는지
  if ((S.user.role === 'ADMIN' || S.user.role === 'HR') && new Date().getMonth() === 0) {
    try {
      const y = new Date().getFullYear();
      const diffN = leaveGrantRows(y).filter(r => r.diff).length;
      if (diffN > 0) {
        if (!(y in _leaveGrantApplied)) await loadLeaveGrantStatus(y);
        if (!_leaveGrantApplied[y]) todos.push({ icon: '📅', text: `${y}년 연차 부여 확인 (${diffN}명 변경 필요)`, action: 'openLeaveGrantFromTodo()' });
      }
    } catch (e) { /* 생략 */ }
  }

  // 6) 이 기기 푸시 알림 꺼짐 — 알림이 안 울리는 가장 흔한 이유 (사무실 공용 PC는 제외)
  try {
    if (!isTrustedDevice()) {
      const ua = navigator.userAgent;
      const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
      if (isIOS && !standalone) {
        todos.push({ icon: '📲', text: '홈 화면에 추가해야 알림을 받을 수 있어요', action: 'showInstallGuide()' });
      } else if (pushSupported() && VAPID_PUBLIC_KEY && Notification.permission !== 'denied') {
        const sub = await getPushSubscription();
        if (!sub || Notification.permission !== 'granted') {
          todos.push({ icon: '🔔', text: '이 기기 알림이 꺼져 있어요 · 눌러서 켜기', action: 'enablePushFromTodo()' });
        }
      }
    }
  } catch (e) { /* 확인 실패 시 생략 */ }

  card.style.display = 'block';
  if (todos.length === 0) {
    list.innerHTML = '<div style="padding:14px 4px;color:var(--text-dim);font-size:14px">🎉 오늘 처리할 일이 없어요!</div>';
    return;
  }
  list.innerHTML = todos.map(t => `
    <div class="list-item" onclick="${t.action ? t.action : `navigate('${t.view}')`}" style="cursor:pointer">
      <div style="display:flex;align-items:center;gap:10px;flex:1">
        <span style="font-size:18px">${t.icon}</span>
        <span style="font-size:14px;font-weight:500">${esc(t.text)}</span>
      </div>
      <span style="color:var(--text-faint)">›</span>
    </div>`).join('');
}

