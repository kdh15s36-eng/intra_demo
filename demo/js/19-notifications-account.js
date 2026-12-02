// SCV NET v2 · 19-notifications-account — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 첨부파일 공통 헬퍼 (공지·결재) ==============
async function uploadAttachments(files, prefix) {
  const out = [];
  for (const f of files) {
    const ext = f.name.includes('.') ? '.' + f.name.split('.').pop() : '';
    const rand = Math.random().toString(36).slice(2, 8);
    const path = `${prefix}/${S.user.uid}/${Date.now()}-${rand}${ext}`;
    const { error } = await sb.storage.from('documents').upload(path, f);
    if (error) throw new Error(`"${esc(f.name)}" 업로드 실패: ${error.message}`);
    out.push({ name: f.name, path, size: f.size, mime: f.type || null });
  }
  return out;
}

async function downloadAttachment(path, filename) {
  toast('다운로드 중...');
  const { data, error } = await sb.storage.from('documents').download(path);
  if (error || !data) { toast('다운로드 실패: ' + (error?.message || ''), true); return; }
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function attachmentListHTML(attachments) {
  if (!attachments || attachments.length === 0) return '';
  return `
    <div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border)">
      <div style="font-size:12px;font-weight:600;color:var(--text-dim);margin-bottom:8px">📎 첨부파일 (${attachments.length})</div>
      <div style="display:flex;flex-direction:column;gap:6px">
        ${attachments.map(a => {
          const safeName = String(a.name || '').replace(/'/g, "\\'");
          const safePath = String(a.path || '').replace(/'/g, "\\'");
          return `<div onclick="downloadAttachment('${safePath}','${safeName}')"
            style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:var(--bg-2);border-radius:6px;cursor:pointer">
            <span>${fileIcon(a.name || '')}</span>
            <div style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px">${esc(a.name || '')}</div>
            <span style="font-size:11px;color:var(--text-dim)">${formatBytes(a.size || 0)}</span>
            <span style="font-size:14px;color:var(--accent)">⬇</span>
          </div>`;
        }).join('')}
      </div>
    </div>`;
}

// 작성 모달의 "선택된 파일" 영역 렌더 헬퍼
function renderPendingAttachments(containerId, files, removeFnName) {
  const el = document.getElementById(containerId);
  if (!el) return;
  if (files.length === 0) { el.innerHTML = ''; return; }
  el.innerHTML = files.map((f, i) => `
    <div style="display:flex;align-items:center;gap:8px;padding:6px 10px;background:var(--bg-2);border-radius:6px;font-size:13px;margin-bottom:6px">
      <span>${fileIcon(f.name)}</span>
      <div style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.name)}</div>
      <span style="font-size:11px;color:var(--text-dim)">${formatBytes(f.size)}</span>
      <button class="btn btn-ghost btn-sm" style="padding:2px 8px" onclick="${removeFnName}(${i})">✕</button>
    </div>`).join('');
}

// 비밀번호 보호 파일 다운로드 시 사용
let _pendingDownloadId = null;

async function downloadFile(id) {
  const f = FILES.find(x => x.id === id);
  if (!f) return;
  // 비밀번호 보호된 파일이면 모달 띄우기
  if (f.passwordHash) {
    _pendingDownloadId = id;
    document.getElementById('filePwdPrompt').textContent = `"${esc(f.filename)}"은(는) 비밀번호로 보호되어 있습니다`;
    document.getElementById('fileDownloadPwd').value = '';
    document.getElementById('filePwdErr').style.display = 'none';
    openModal('filePasswordModal');
    setTimeout(() => document.getElementById('fileDownloadPwd').focus(), 100);
    return;
  }
  await performFileDownload(f);
}

async function confirmFilePassword() {
  if (_pendingDownloadId == null) return;
  const f = FILES.find(x => x.id === _pendingDownloadId);
  if (!f) { closeModal('filePasswordModal'); return; }
  const input = document.getElementById('fileDownloadPwd').value;
  if (!input) { document.getElementById('filePwdErr').style.display = 'block'; return; }
  const inputHash = await sha256(input);
  if (inputHash !== f.passwordHash) {
    document.getElementById('filePwdErr').style.display = 'block';
    return;
  }
  closeModal('filePasswordModal');
  _pendingDownloadId = null;
  await performFileDownload(f);
}

async function performFileDownload(f) {
  toast('다운로드 중...');
  const { data, error } = await sb.storage.from('documents').download(f.storagePath);
  if (error || !data) { console.error('다운로드 실패:', error); toast('다운로드 실패: ' + (error ? error.message : ''), true); return; }
  // 다운로드 카운트 +1
  await sb.from('files').update({ download_count: f.downloadCount + 1 }).eq('id', f.id);
  f.downloadCount += 1;
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = f.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  closeModal('fileDetailModal');
  const activeFolder = document.querySelector('#folderTabs .chip.active')?.dataset.folder || '';
  renderFiles(activeFolder);
}

async function deleteFile(id) {
  const f = FILES.find(x => x.id === id);
  if (!f) return;
  if (!confirm(`"${esc(f.filename)}" 파일을 삭제하시겠습니까?`)) return;
  // 1. Storage 삭제
  const { error: stErr } = await sb.storage.from('documents').remove([f.storagePath]);
  if (stErr) console.error('Storage 삭제 실패:', stErr);
  // 2. files 테이블 삭제
  const { error: dbErr } = await sb.from('files').delete().eq('id', id);
  if (dbErr) {
    console.error('파일 삭제 실패:', dbErr);
    if (dbErr.code === '42501' || (dbErr.message && dbErr.message.toLowerCase().includes('policy'))) {
      toast('파일 삭제 권한이 없습니다', true);
    } else {
      toast('삭제 실패: ' + dbErr.message, true);
    }
    return;
  }
  await loadFiles();
  const activeFolder = document.querySelector('#folderTabs .chip.active')?.dataset.folder || '';
  renderFiles(activeFolder);
  toast('✓ 파일이 삭제되었습니다');
}

function persistFiles() { /* 백엔드 이전 완료 - no-op */ }

// ============== 알림 센터 ==============
const NOTIFICATIONS = [];

function notifIcon(type) {
  return { approval_request: '📋', approval_result: '✅', notice: '📢', mention: '💬', broadcast: '📢', schedule_reminder: '📅', weekly_reminder: '📝' }[type] || '🔔';
}
function timeAgo(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return '방금';
  if (min < 60) return min + '분 전';
  const hr = Math.floor(min / 60);
  if (hr < 24) return hr + '시간 전';
  const day = Math.floor(hr / 24);
  if (day < 7) return day + '일 전';
  return localDateOf(iso);
}

async function loadNotifications() {
  if (!S.user) return;
  const { data, error } = await sb.from('notifications')
    .select('id, type, title, message, link, read_at, created_at')
    .eq('user_id', S.user.uid)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) { console.error('알림 로드 실패:', error); return; }
  NOTIFICATIONS.length = 0;
  (data || []).forEach(n => NOTIFICATIONS.push(n));
  updateNotifBadge();
}

function updateNotifBadge() {
  const unread = NOTIFICATIONS.filter(n => !n.read_at).length;
  const badge = document.getElementById('notifBadge');
  if (!badge) return;
  if (unread > 0) { badge.textContent = unread > 99 ? '99+' : unread; badge.style.display = ''; }
  else badge.style.display = 'none';
}

function renderNotifications() {
  const el = document.getElementById('notifModalBody');
  if (!el) return;
  if (NOTIFICATIONS.length === 0) {
    el.innerHTML = emptyState('새 알림이 없어요', 'anti', '', true);
    return;
  }
  el.innerHTML = NOTIFICATIONS.map(n => `
    <div onclick="onNotificationClick(${n.id})" style="display:flex;gap:10px;padding:12px;border-radius:8px;cursor:pointer;margin-bottom:6px;background:${n.read_at ? 'transparent' : 'var(--accent-soft)'};border:1px solid ${n.read_at ? 'var(--border)' : 'var(--accent)'}">
      <div style="font-size:18px">${notifIcon(n.type)}</div>
      <div style="flex:1;min-width:0">
        <div style="font-size:13px;font-weight:${n.read_at ? '500' : '700'}">${esc(n.title)}</div>
        ${n.message ? `<div style="font-size:12px;color:var(--text-dim);margin-top:2px">${esc(n.message)}</div>` : ''}
        <div style="font-size:11px;color:var(--text-faint);margin-top:3px">${timeAgo(n.created_at)}</div>
      </div>
      ${n.read_at ? '' : '<div style="width:8px;height:8px;border-radius:50%;background:var(--accent);flex-shrink:0;margin-top:4px"></div>'}
    </div>`).join('');
}

function openNotifications() {
  renderNotifications();
  openModal('notificationModal');
}

async function onNotificationClick(id) {
  const n = NOTIFICATIONS.find(x => x.id === id);
  if (!n) return;
  if (!n.read_at) {
    const now = new Date().toISOString();
    await sb.from('notifications').update({ read_at: now }).eq('id', id);
    n.read_at = now;
    updateNotifBadge();
  }
  if (n.link) {
    closeModal('notificationModal');
    // link 형식: "approval:123" → 결재 페이지 이동 후 해당 결재 열기
    if (typeof n.link === 'string' && n.link.startsWith('approval:')) {
      const apvId = parseInt(n.link.split(':')[1], 10);
      navigate('approval');
      if (apvId && typeof openApprovalById === 'function') {
        setTimeout(() => openApprovalById(apvId), 400);
      }
    } else {
      navigate(n.link);
    }
  } else {
    renderNotifications();
  }
}

async function markAllNotificationsRead() {
  const unread = NOTIFICATIONS.filter(n => !n.read_at);
  if (unread.length === 0) { toast('읽지 않은 알림이 없습니다'); return; }
  const now = new Date().toISOString();
  const { error } = await sb.from('notifications')
    .update({ read_at: now }).is('read_at', null).eq('user_id', S.user.uid);
  if (error) { console.error('알림 읽음 처리 실패:', error); toast('처리 실패: ' + error.message, true); return; }
  unread.forEach(n => n.read_at = now);
  updateNotifBadge();
  renderNotifications();
  toast('모든 알림을 읽음 처리했습니다');
}

// 알림 생성 (1명 또는 여러 명)
async function createNotifications(userIds, type, title, message, link) {
  const ids = (Array.isArray(userIds) ? userIds : [userIds]).filter(Boolean);
  if (ids.length === 0) return;
  const rows = ids.map(uid => ({ user_id: uid, type, title, message: message || null, link: link || null }));
  const { error } = await sb.from('notifications').insert(rows);
  if (error) console.error('알림 생성 실패:', error);
}

// 30초마다 새 알림 자동 확인
let notifPollTimer = null;
function startNotifPolling() {
  if (notifPollTimer) clearInterval(notifPollTimer);
  notifPollTimer = setInterval(async () => {
    if (!S.user) return;
    if (document.hidden) return; // 백그라운드 탭에서는 건너뜀
    const prevIds = new Set(NOTIFICATIONS.map(n => n.id));
    await loadNotifications();
    const fresh = NOTIFICATIONS.filter(n => !prevIds.has(n.id) && !n.read_at);
    if (fresh.length > 0) {
      ringBell();
      toast(`🔔 새 알림 ${fresh.length}건이 도착했습니다`);
      // 결재 관련 알림이면 결재 목록·뱃지도 갱신
      if (fresh.some(n => n.type === 'approval_request' || (n.link && String(n.link).startsWith('approval:')))) {
        await loadApprovals().catch(() => {});
        if (S.view === 'approval') renderApproval();
        renderHome();
      }
    }
  }, 30000);
}
function stopNotifPolling() {
  if (notifPollTimer) { clearInterval(notifPollTimer); notifPollTimer = null; }
}

// 탭이 다시 보이면 즉시 알림·결재 갱신 (폴링 주기를 기다리지 않음)
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !S.user) return;
  fetchTodayAttendance().catch(() => {});   // 다른 기기에서 출퇴근했을 수 있음
  const prevIds = new Set(NOTIFICATIONS.map(n => n.id));
  await loadNotifications().catch(() => {});
  const fresh = NOTIFICATIONS.filter(n => !prevIds.has(n.id) && !n.read_at);
  if (fresh.length > 0) ringBell();
  if (fresh.length > 0 && fresh.some(n => n.type === 'approval_request' || (n.link && String(n.link).startsWith('approval:')))) {
    await loadApprovals().catch(() => {});
    if (S.view === 'approval') renderApproval();
    renderHome();
  }
});

// ============== 비밀번호 변경 ==============
function openPasswordModal() {
  document.getElementById('pwNew').value = '';
  document.getElementById('pwConfirm').value = '';
  openModal('passwordModal');
}
async function changePassword() {
  const np = document.getElementById('pwNew').value;
  const nc = document.getElementById('pwConfirm').value;
  if (np.length < 6) { toast('비밀번호는 6자 이상이어야 합니다', true); return; }
  if (np !== nc) { toast('비밀번호 확인이 일치하지 않습니다', true); return; }
  const { error } = await sb.auth.updateUser({ password: np });
  if (error) { console.error('비밀번호 변경 실패:', error); toast('변경 실패: ' + error.message, true); return; }
  closeModal('passwordModal');
  toast('✓ 비밀번호가 변경되었습니다');
}

// ============== 정보 수정 ==============
let pendingAvatar = null; // null=변경없음, ''=삭제, 'data:...'=새 이미지
function openProfileEdit() {
  pendingAvatar = null;
  document.getElementById('peEmail').value = S.user.email || '';
  document.getElementById('pePhone').value = S.user.phone || '';
  document.getElementById('peBirth').value = S.user.birthDate || '';
  applyAvatar('peAvatarPreview', S.user);
  openModal('profileEditModal');
}
function onAvatarFileSelected(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (ev) {
    const img = new Image();
    img.onload = function () {
      // 중앙 정사각 크롭 + 256px 리사이즈
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2, sy = (img.height - side) / 2;
      const canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = 256;
      canvas.getContext('2d').drawImage(img, sx, sy, side, side, 0, 0, 256, 256);
      pendingAvatar = canvas.toDataURL('image/jpeg', 0.85);
      document.getElementById('peAvatarPreview').innerHTML =
        `<img src="${pendingAvatar}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block">`;
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}
function clearProfileAvatar() {
  pendingAvatar = '';
  const el = document.getElementById('peAvatarPreview');
  el.innerHTML = '';
  el.textContent = (S.user.name || '?').charAt(0);
}
async function saveProfile() {
  const email = document.getElementById('peEmail').value.trim();
  const phone = document.getElementById('pePhone').value.trim();
  const birth = document.getElementById('peBirth').value;
  // 이메일 형식 간단 검증 (빈 값 허용)
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    toast('올바른 이메일 형식이 아닙니다', true);
    return;
  }
  const upd = { email: email || null, phone: phone || null, birth_date: birth || null };
  if (pendingAvatar !== null) upd.avatar_url = pendingAvatar || null;
  const { error } = await sb.from('profiles').update(upd).eq('id', S.user.uid);
  if (error) { console.error('정보 수정 실패:', error); toast('저장 실패: ' + error.message, true); return; }
  // 로컬 상태 갱신
  S.user.email = email;
  S.user.phone = phone;
  S.user.birthDate = birth;
  if (pendingAvatar !== null) S.user.avatarUrl = pendingAvatar || '';
  const emp = EMPLOYEES.find(e => e.uid === S.user.uid);
  if (emp) {
    emp.email = email;
    emp.phone = phone;
    emp.birthDate = birth;
    if (pendingAvatar !== null) emp.avatarUrl = pendingAvatar || '';
  }
  closeModal('profileEditModal');
  refreshUserUI();
  renderDirectory();
  toast('✓ 정보가 수정되었습니다');
}

