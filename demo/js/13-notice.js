// SCV NET v2 · 13-notice — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 공지 작성 / 수정 / 삭제 ==============
let noticeEditId = null; // null = 새 작성, 값 있으면 해당 공지 수정
// 첨부 상태: { name, size, mime, file?: File, path?: string }
// file 있으면 새로 업로드할 파일, path 있으면 기존 첨부
let _ntcAttachments = [];

function renderNtcAttachments() {
  const el = document.getElementById('ntcPendingFiles');
  if (!el) return;
  if (_ntcAttachments.length === 0) { el.innerHTML = ''; return; }
  el.innerHTML = _ntcAttachments.map((a, i) => `
    <div style="display:flex;align-items:center;gap:8px;padding:6px 10px;background:var(--bg-2);border-radius:6px;font-size:13px;margin-bottom:6px">
      <span>${fileIcon(a.name)}</span>
      <div style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(a.name)}${a.path ? ' <span style="font-size:10px;color:var(--text-dim)">(기존)</span>' : ''}</div>
      <span style="font-size:11px;color:var(--text-dim)">${formatBytes(a.size || 0)}</span>
      <button class="btn btn-ghost btn-sm" style="padding:2px 8px" onclick="removeNtcAttachment(${i})">✕</button>
    </div>`).join('');
}
function onNtcFileSelect(e) {
  [...e.target.files].forEach(f => _ntcAttachments.push({ name: f.name, size: f.size, mime: f.type, file: f }));
  e.target.value = '';
  renderNtcAttachments();
}
function removeNtcAttachment(i) {
  _ntcAttachments.splice(i, 1);
  renderNtcAttachments();
}

function openNoticeWrite() {
  noticeEditId = null;
  _ntcAttachments = [];
  document.getElementById('ntcWriteModalTitle').textContent = '📢 공지 작성';
  document.getElementById('ntcSubmitBtn').textContent = '게시하기';
  document.getElementById('ntcTitle').value = '';
  document.getElementById('ntcCat').value = '공지';
  document.getElementById('ntcImportant').checked = false;
  document.getElementById('ntcBody').value = '';
  renderNtcAttachments();
  openModal('noticeWriteModal');
}

// 공지 상세 모달에서 '수정' 클릭
function editCurrentNotice() {
  const n = NOTICES.find(x => x.id === currentNoticeId);
  if (!n) return;
  noticeEditId = n.id;
  _ntcAttachments = (n.attachments || []).map(a => ({ name: a.name, size: a.size, mime: a.mime, path: a.path }));
  document.getElementById('ntcWriteModalTitle').textContent = '✏️ 공지 수정';
  document.getElementById('ntcSubmitBtn').textContent = '수정 저장';
  document.getElementById('ntcTitle').value = n.title;
  document.getElementById('ntcCat').value = n.cat;
  document.getElementById('ntcImportant').checked = n.important;
  document.getElementById('ntcBody').value = n.body;
  renderNtcAttachments();
  closeModal('noticeModal');
  openModal('noticeWriteModal');
}

// 공지 상세 모달에서 '삭제' 클릭
async function deleteCurrentNotice() {
  const n = NOTICES.find(x => x.id === currentNoticeId);
  if (!n) return;
  if (!confirm(`"${esc(n.title)}" 공지를 삭제하시겠습니까?\n삭제된 공지는 복구할 수 없습니다.`)) return;

  const { error } = await sb.from('notices').delete().eq('id', n.id);
  if (error) {
    console.error('공지 삭제 실패:', error);
    if (error.code === '42501' || (error.message && error.message.toLowerCase().includes('policy'))) {
      toast('공지 삭제 권한이 없습니다', true);
    } else {
      toast('공지 삭제 실패: ' + error.message, true);
    }
    return;
  }

  const idx = NOTICES.findIndex(x => x.id === n.id);
  if (idx >= 0) NOTICES.splice(idx, 1);
  READ_NOTICE_IDS.delete(n.id);
  closeModal('noticeModal');
  const activeCat = document.querySelector('#noticeFilter .chip.active')?.dataset.cat || 'all';
  renderNotice(activeCat);
  renderHome();
  updateNoticeBadge();
  toast('✓ 공지가 삭제되었습니다');
}

// DB row → 공지 객체 변환
function noticeRowToObj(row) {
  const a = row.author;
  const author = a
    ? `${esc(a.name)}${a.position ? ' ' + esc(a.position) : ''}${a.dept ? ' (' + esc(a.dept) + ')' : ''}`
    : '(작성자 정보 없음)';
  return {
    id: row.id,
    cat: row.category,
    important: !!row.important,
    title: row.title,
    body: row.body || '',
    excerpt: row.excerpt || '',
    author,
    date: localDateOf(row.created_at),
    attachments: row.attachments || [],
  };
}

async function submitNotice() {
  const title = document.getElementById('ntcTitle').value.trim();
  const cat = document.getElementById('ntcCat').value;
  const important = document.getElementById('ntcImportant').checked;
  const body = document.getElementById('ntcBody').value.trim();
  if (!title || !body) { toast('제목과 내용을 입력해주세요', true); return; }
  if (!S.user) { toast('로그인이 필요합니다', true); return; }

  // 첨부파일 업로드
  let finalAttachments = [];
  try {
    const newFiles = _ntcAttachments.filter(a => a.file).map(a => a.file);
    const existing = _ntcAttachments.filter(a => a.path).map(a => ({ name: a.name, path: a.path, size: a.size, mime: a.mime }));
    if (newFiles.length > 0) {
      toast('첨부파일 업로드 중...');
      const uploaded = await uploadAttachments(newFiles, 'notice-attachments');
      finalAttachments = [...existing, ...uploaded];
    } else {
      finalAttachments = existing;
    }
  } catch (e) {
    toast(e.message || '첨부파일 업로드 실패', true);
    return;
  }

  const excerpt = body.replace(/\n/g, ' ').substring(0, 80) + (body.length > 80 ? '...' : '');
  const selectCols = 'id, category, title, body, excerpt, important, created_at, author_id, attachments, author:profiles!author_id(name, position, dept)';

  if (noticeEditId) {
    // 수정
    const { data, error } = await sb.from('notices')
      .update({ category: cat, title, body, excerpt, important, attachments: finalAttachments })
      .eq('id', noticeEditId)
      .select(selectCols).single();
    if (error) {
      console.error('공지 수정 실패:', error);
      if (error.code === '42501' || (error.message && error.message.toLowerCase().includes('policy'))) {
        toast('공지 수정 권한이 없습니다', true);
      } else {
        toast('공지 수정 실패: ' + error.message, true);
      }
      return;
    }
    const idx = NOTICES.findIndex(x => x.id === noticeEditId);
    if (idx >= 0) NOTICES[idx] = noticeRowToObj(data);
    closeModal('noticeWriteModal');
    const activeCat = document.querySelector('#noticeFilter .chip.active')?.dataset.cat || 'all';
    renderNotice(activeCat);
    renderHome();
    toast('✓ 공지가 수정되었습니다');
  } else {
    // 새 작성
    const { data, error } = await sb.from('notices').insert({
      category: cat, title, body, excerpt, important,
      author_id: S.user.uid,
      attachments: finalAttachments,
    }).select(selectCols).single();
    if (error) {
      console.error('공지 게시 실패:', error);
      if (error.code === '42501' || (error.message && error.message.toLowerCase().includes('policy'))) {
        toast('공지 작성 권한이 없습니다 (관리자/인사팀만 가능)', true);
      } else {
        toast('공지 게시 실패: ' + error.message, true);
      }
      return;
    }
    NOTICES.unshift(noticeRowToObj(data));
    closeModal('noticeWriteModal');
    const activeCat = document.querySelector('#noticeFilter .chip.active')?.dataset.cat || 'all';
    renderNotice(activeCat);
    renderHome();
    markNoticeRead(data.id); // 작성자 본인은 읽은 것으로 처리 (DB에도 기록)
    // 전 직원에게 알림 (작성자 제외)
    const recipients = EMPLOYEES.filter(e => e.uid !== S.user.uid).map(e => e.uid);
    await createNotifications(recipients, 'notice', '새 공지사항', title, 'notice');
    toast('✓ 공지가 게시되었습니다');
  }
}

// persistNotices는 더 이상 사용 안 함 (저장은 submitNotice에서 직접)
function persistNotices() { /* 백엔드 이전 완료 - no-op */ }

// ============== 공지 읽음 추적 ==============
const READ_NOTICE_IDS = new Set();

async function loadNoticeReads() {
  if (!S.user) return;
  const { data, error } = await sb
    .from('notice_reads')
    .select('notice_id')
    .eq('user_id', S.user.uid);
  READ_NOTICE_IDS.clear();
  if (!error && data) data.forEach(r => READ_NOTICE_IDS.add(r.notice_id));
}

function updateNoticeBadge() {
  const badge = document.getElementById('navBadgeNotice');
  if (!badge) return;
  const unread = NOTICES.filter(n => !READ_NOTICE_IDS.has(n.id)).length;
  if (unread > 0) {
    badge.textContent = unread;
    badge.style.display = '';
  } else {
    badge.style.display = 'none';
  }
}

async function markNoticeRead(noticeId) {
  if (!S.user || READ_NOTICE_IDS.has(noticeId)) return;
  READ_NOTICE_IDS.add(noticeId);
  updateNoticeBadge();
  const { error } = await sb.from('notice_reads').upsert({
    notice_id: noticeId,
    user_id: S.user.uid,
  }, { onConflict: 'notice_id,user_id' });
  if (error) console.error('공지 읽음 처리 실패:', error);
}

async function loadNotices() {
  const { data, error } = await sbFetchAll(() => sb
    .from('notices')
    .select('id, category, title, body, excerpt, important, created_at, author_id, attachments, author:profiles!author_id(name, position, dept)')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false }));
  if (error) { console.error('공지 로드 실패:', error); return; }
  NOTICES.length = 0;
  data.forEach(row => NOTICES.push(noticeRowToObj(row)));
  await loadNoticeReads();
  updateNoticeBadge();
}

