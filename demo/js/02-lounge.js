// SCV NET v2 · 02-lounge — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ===== 사내 라운지 (실시간 오픈채팅) =====
let CHAT_CHANNEL = null;
let CHAT_POLL = null;
let CHAT_SEEN = new Set();
let CHAT_LOADED = false;
let CHAT_UNREAD = 0;
let CHAT_BADGE_POLL = null;

// ── 미읽음 배지 ──
function updateChatNavBadge() {
  const b = document.getElementById('navBadgeChat');
  if (!b) return;
  if (CHAT_UNREAD > 0) {
    b.textContent = CHAT_UNREAD > 99 ? '99+' : String(CHAT_UNREAD);
    b.style.display = '';
  } else {
    b.style.display = 'none';
  }
}
function getChatLastRead() {
  try { return parseInt(localStorage.getItem('scv-chat-lastread') || '0', 10) || 0; } catch (e) { return 0; }
}
function markChatRead(maxId) {
  const nv = Math.max(getChatLastRead(), maxId || 0);
  try { localStorage.setItem('scv-chat-lastread', String(nv)); } catch (e) {}
  CHAT_UNREAD = 0;
  updateChatNavBadge();
}
async function refreshChatUnread() {
  if (!S.user) return;
  try {
    const { count, error } = await sb.from('chat_messages')
      .select('id', { count: 'exact', head: true })
      .gt('id', getChatLastRead())
      .neq('user_uid', S.user.uid);
    if (error) return;
    CHAT_UNREAD = count || 0;
    updateChatNavBadge();
  } catch (e) {}
}
async function initChatUnread() {
  if (!S.user) return;
  let hasKey = false;
  try { hasKey = localStorage.getItem('scv-chat-lastread') !== null; } catch (e) {}
  if (!hasKey) {
    // 최초 접속: 현재 최신 메시지까지 읽은 것으로 간주 (과거 이력은 미읽음 아님)
    try {
      const { data } = await sb.from('chat_messages').select('id').order('id', { ascending: false }).limit(1);
      const maxId = (data && data[0] && data[0].id) || 0;
      try { localStorage.setItem('scv-chat-lastread', String(maxId)); } catch (e) {}
    } catch (e) {}
    CHAT_UNREAD = 0;
    updateChatNavBadge();
    return;
  }
  await refreshChatUnread();
}
function startChatBadgePolling() {
  if (CHAT_BADGE_POLL) return;
  CHAT_BADGE_POLL = setInterval(() => {
    if (S.view !== 'chat') refreshChatUnread();
  }, 30000);
}

// HTML 이스케이프 (XSS 방어) — 사용자 입력을 화면에 넣을 때 사용
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function chatEscape(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function chatTime(iso) {
  try { return new Date(iso).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }); }
  catch (e) { return ''; }
}
function setChatStatus(text, color) {
  const b = document.getElementById('chatStatusBadge');
  if (!b) return;
  b.textContent = text;
  b.className = 'badge ' + (color === 'green' ? 'badge-green' : color === 'red' ? 'badge-red' : 'badge-orange');
}
function appendChatMessage(m, scroll) {
  if (!m || CHAT_SEEN.has(m.id)) return;
  CHAT_SEEN.add(m.id);
  const el = document.getElementById('chatMessages');
  if (!el) return;
  const empty = el.querySelector('[data-chat-empty]');
  if (empty) el.innerHTML = '';
  const mine = S.user && m.user_uid === S.user.uid;
  const isAdmin = S.user && (S.user.role === 'ADMIN' || S.user.role === 'HR');
  const meta = mine
    ? chatTime(m.created_at)
    : `${chatEscape(m.user_name)}${m.user_dept ? ` · ${chatEscape(m.user_dept)}` : ''} · ${chatTime(m.created_at)}`;

  // 미디어 (사진/동영상)
  let mediaHtml = '';
  if (m.media_url) {
    const url = m.media_url;
    const dl = url + (url.includes('?') ? '&' : '?') + 'download=' + encodeURIComponent(m.media_name || 'file');
    const inner = (m.media_type || '').startsWith('video')
      ? `<video src="${chatEscape(url)}" controls playsinline class="chat-media" style="max-width:260px;max-height:340px;border-radius:12px;display:block;background:#000"></video>`
      : `<img src="${chatEscape(url)}" loading="lazy" onclick="window.open('${chatEscape(url)}','_blank')" class="chat-media" style="max-width:260px;max-height:340px;border-radius:12px;display:block;cursor:zoom-in;object-fit:cover">`;
    mediaHtml = `<div style="margin-top:${m.content ? '6px' : '0'}">${inner}<div style="margin-top:4px"><a href="${chatEscape(dl)}" style="font-size:11px;color:var(--text-dim);text-decoration:none">⬇ 저장</a></div></div>`;
  }

  const contentHtml = m.content
    ? `<div style="padding:9px 13px;border-radius:14px;font-size:14px;line-height:1.45;word-break:break-word;white-space:pre-wrap;${mine ? 'background:var(--accent);color:#fff;border-bottom-right-radius:4px' : 'background:var(--bg-2);color:var(--text);border:1px solid var(--border);border-bottom-left-radius:4px'}">${chatEscape(m.content)}</div>`
    : '';

  const delBtn = (isAdmin || mine)
    ? `<button onclick="deleteChatMessage(${m.id})" title="삭제" style="background:none;border:none;cursor:pointer;color:var(--text-faint);font-size:12px;padding:0 2px;line-height:1">🗑</button>`
    : '';

  const wrap = document.createElement('div');
  wrap.setAttribute('data-mid', m.id);
  wrap.style.cssText = `display:flex;flex-direction:column;max-width:82%;${mine ? 'align-self:flex-end;align-items:flex-end' : 'align-self:flex-start;align-items:flex-start'}`;
  wrap.innerHTML =
    `<div style="font-size:11px;color:var(--text-faint);margin:0 4px 3px;display:flex;gap:6px;align-items:center">${meta}${delBtn}</div>` +
    contentHtml + mediaHtml;
  el.appendChild(wrap);
  const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
  if (scroll !== false && (mine || nearBottom)) el.scrollTop = el.scrollHeight;
}
function removeChatMessage(id) {
  const el = document.getElementById('chatMessages');
  if (!el) return;
  const node = el.querySelector(`[data-mid="${id}"]`);
  if (node) node.remove();
}
async function deleteChatMessage(id) {
  if (!confirm('이 메시지를 삭제할까요? 모든 사람에게서 사라집니다.')) return;
  let mediaPath = null;
  try {
    const { data: row } = await sb.from('chat_messages').select('media_url').eq('id', id).single();
    if (row && row.media_url) {
      const marker = '/chat-uploads/';
      const idx = row.media_url.indexOf(marker);
      if (idx >= 0) mediaPath = decodeURIComponent(row.media_url.substring(idx + marker.length).split('?')[0]);
    }
  } catch (e) {}
  const { error } = await sb.from('chat_messages').delete().eq('id', id);
  if (error) { console.error('삭제 실패', error); alert('삭제 권한이 없거나 실패했어요.'); return; }
  removeChatMessage(id);
  if (mediaPath) { try { await sb.storage.from('chat-uploads').remove([mediaPath]); } catch (e) {} }
}
async function handleChatFile(input) {
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  if (!S.user) { alert('로그인이 필요합니다.'); return; }
  const isImg = file.type.startsWith('image/');
  const isVid = file.type.startsWith('video/');
  if (!isImg && !isVid) { alert('이미지 또는 동영상만 올릴 수 있어요.'); return; }
  const maxMB = isVid ? 50 : 15;
  if (file.size > maxMB * 1024 * 1024) { alert(`파일이 너무 큽니다. (최대 ${maxMB}MB)`); return; }
  const hint = document.getElementById('chatUploadHint');
  if (hint) { hint.style.display = ''; hint.textContent = `${isVid ? '동영상' : '사진'} 업로드 중… ⏳`; }
  try {
    const ext = (file.name.split('.').pop() || (isVid ? 'mp4' : 'jpg')).toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
    const path = `${S.user.uid}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error: upErr } = await sb.storage.from('chat-uploads').upload(path, file, { contentType: file.type, upsert: false });
    if (upErr) throw upErr;
    const { data: pub } = sb.storage.from('chat-uploads').getPublicUrl(path);
    const capEl = document.getElementById('chatInput');
    const caption = (capEl && capEl.value || '').trim();
    if (capEl) capEl.value = '';
    const row = {
      user_uid: S.user.uid, user_name: S.user.name || '익명', user_dept: S.user.dept || null,
      content: caption, media_url: pub.publicUrl, media_type: file.type, media_name: file.name
    };
    const { data, error } = await sb.from('chat_messages').insert(row).select().single();
    if (error) throw error;
    if (data) appendChatMessage(data);
  } catch (e) {
    console.error('업로드 실패', e);
    alert('업로드에 실패했어요. 저장소(chat-uploads 버킷)가 설정됐는지 확인해주세요.');
  } finally {
    if (hint) { hint.style.display = 'none'; hint.textContent = ''; }
  }
}
async function loadChatMessages() {
  const el = document.getElementById('chatMessages');
  if (el) el.innerHTML = '<div style="text-align:center;color:var(--text-dim);font-size:13px;margin:auto">불러오는 중…</div>';
  // 최신 200개를 가져와 오래된 순으로 표시 (오름차순+limit 이면 '가장 오래된 200개'만 와서 새 메시지가 안 보임)
  const res = await sb.from('chat_messages').select('*').order('created_at', { ascending: false }).order('id', { ascending: false }).limit(200);
  const error = res.error, data = (res.data || []).slice().reverse();
  if (error) {
    if (el) el.innerHTML = '<div style="text-align:center;color:var(--danger);font-size:13px;margin:auto;padding:24px">채팅을 불러오지 못했어요.<br><span style="color:var(--text-dim);font-size:12px">chat_messages 테이블이 아직 없을 수 있습니다.</span></div>';
    setChatStatus('연결 오류', 'red');
    return false;
  }
  CHAT_SEEN = new Set();
  if (el) el.innerHTML = '';
  (data || []).forEach(m => appendChatMessage(m, false));
  CHAT_LOADED = true;
  // 채팅을 열었으니 최신까지 읽음 처리 → 배지 제거
  if (data && data.length) markChatRead(data[data.length - 1].id);
  else markChatRead(getChatLastRead());
  if (el) {
    if ((data || []).length === 0) {
      el.innerHTML = '<div data-chat-empty style="text-align:center;color:var(--text-dim);font-size:13px;margin:auto">아직 메시지가 없어요. 첫 인사를 남겨보세요! 👋</div>';
    } else {
      el.scrollTop = el.scrollHeight;
    }
  }
  return true;
}
function subscribeChat() {
  if (CHAT_CHANNEL) return;
  try {
    CHAT_CHANNEL = sb.channel('chat_room')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, payload => {
        const m = payload.new;
        if (S.view === 'chat') {
          appendChatMessage(m);
          if (m && m.id) markChatRead(m.id);
        } else if (m && S.user && m.user_uid !== S.user.uid && m.id > getChatLastRead()) {
          CHAT_UNREAD++;
          updateChatNavBadge();
        }
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chat_messages' }, payload => {
        if (payload.old && payload.old.id != null) removeChatMessage(payload.old.id);
      })
      .subscribe(status => {
        if (status === 'SUBSCRIBED') setChatStatus('실시간 연결됨', 'green');
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setChatStatus('폴링 모드', 'orange');
      });
  } catch (e) { console.error('채팅 구독 실패', e); setChatStatus('폴링 모드', 'orange'); }
}
function startChatPolling() {
  if (CHAT_POLL) return;
  CHAT_POLL = setInterval(async () => {
    if (S.view !== 'chat') return;
    try {
      const { data } = await sb.from('chat_messages').select('*').order('created_at', { ascending: false }).order('id', { ascending: false }).limit(50);
      (data || []).slice().reverse().forEach(m => appendChatMessage(m));
    } catch (e) {}
  }, 5000);
}
async function sendChatMessage() {
  const input = document.getElementById('chatInput');
  if (!input) return;
  const content = input.value.trim();
  if (!content) return;
  if (!S.user) { alert('로그인이 필요합니다.'); return; }
  input.value = '';
  const row = { user_uid: S.user.uid, user_name: S.user.name || '익명', user_dept: S.user.dept || null, content };
  const { data, error } = await sb.from('chat_messages').insert(row).select().single();
  if (error) {
    console.error('메시지 전송 실패', error);
    input.value = content;
    alert('메시지를 보내지 못했어요. 잠시 후 다시 시도해주세요.');
    return;
  }
  if (data) appendChatMessage(data);
}
function enterChat() {
  CHAT_UNREAD = 0;
  updateChatNavBadge();
  loadChatMessages().then(ok => {
    if (ok) { subscribeChat(); startChatPolling(); }
    // 모바일: 진입 직후 최신 메시지로 스크롤 + 키보드 열릴 때 하단 유지
    setTimeout(() => {
      const el = document.getElementById('chatMessages');
      if (el) el.scrollTop = el.scrollHeight;
    }, 200);
    const input = document.getElementById('chatInput');
    if (input && !input._scrollBound) {
      input._scrollBound = true;
      input.addEventListener('focus', () => setTimeout(() => {
        const el = document.getElementById('chatMessages');
        if (el) el.scrollTop = el.scrollHeight;
      }, 300));
    }
  });
}

function toggleSidebar(force) {
  const sidebarEl = document.getElementById('sidebar');
  const bd = document.querySelector('.sidebar-backdrop');
  const open = force === undefined ? !sidebarEl.classList.contains('open') : force;
  sidebarEl.classList.toggle('open', open);
  bd.classList.toggle('show', open);
  // 모바일: 사이드바 열릴 때 배경 스크롤 잠금 (iOS 대응)
  if (window.innerWidth <= 768) {
    if (open) {
      _sidebarScrollY = window.scrollY;
      document.body.style.position = 'fixed';
      document.body.style.top = `-${_sidebarScrollY}px`;
      document.body.style.left = '0';
      document.body.style.right = '0';
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.left = '';
      document.body.style.right = '';
      document.body.style.overflow = '';
      window.scrollTo(0, _sidebarScrollY);
    }
  }
}

