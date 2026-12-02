// SCV NET v2 · 27-messenger — v2.0 메신저 (카카오톡형) — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// 대화 목록 · 대화방 · 답글 · 공감 · 수정/삭제 · 파일(50MB) · @멘션 · 검색 · 새 대화 · 방 정보 · 업무 알림 방
// DB: sql/messenger.sql (msg_rooms · msg_members · msg_messages · RPC msg_*)

const MSG_MAX_FILE = 50 * 1024 * 1024;
const MSG_PAGE = 60;
const MSG_BUCKET = 'msg-files';
const MSG_REACTS = [
  { k: 'like', label: '좋아요', path: '<path d="M7 10v10H4V10zM7 10l4-7c1.5 0 2.5 1 2 3l-1 4h6a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H7"/>' },
  { k: 'heart', label: '하트', path: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>' },
  { k: 'check', label: '확인', path: '<path d="m5 12 4 4 10-10"/>' },
  { k: 'smile', label: '웃음', path: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>' },
  { k: 'thanks', label: '감사', path: '<path d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.4l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>' },
];
const MI = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  newchat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M12 8v5M9.5 10.5h5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  notice: '<path d="M4 10v4h3l7 5V5L7 10z"/><path d="M17.5 9.5a3.5 3.5 0 0 1 0 5"/>',
  lounge: '<path d="M3 5h12v8H7l-4 3zM9 16v1h8l4 3V9h-3"/>',
  dept: '<path d="M4 20V6l8-3 8 3v14M9 20v-5h6v5M8 9h2M14 9h2"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
  pin: '<path d="M9 4h6l-1 6 4 3H6l4-3zM12 13v7"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0"/>',
  belloff: '<path d="M6 16v-5a6 6 0 0 1 9.5-4.9M18 11v5l1.5 2H8M10 20a2 2 0 0 0 4 0M4 4l16 16"/>',
  reply: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 6 6v5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  leave: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
  drawer: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 4v5"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5 6.5-5s5.7 1.5 6.5 5M16 4.5a3.5 3.5 0 0 1 0 7M18 15c2 .6 3.2 2.2 3.5 5"/>',
};
function msgIc(name, size, extra) {
  const p = MI[name] || (MSG_REACTS.find(r => r.k === name) || {}).path || '';
  return `<svg class="msg-svg" width="${size || 18}" height="${size || 18}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name === 'check' ? 2.2 : 1.9}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra || ''}>${p}</svg>`;
}

const MSG = {
  inited: false, ready: false, rooms: [], byId: {}, cur: null, filter: 'all', q: '', results: null,
  msgs: {}, hasMore: {}, members: {}, side: null, thread: null, threadMsgs: [], editing: null,
  urls: {}, chan: null, typingChan: null, typing: {}, onLeave: new Set(), readTimer: null, listTimer: null,
  poll: null, realtimeOk: false, pending: 0, mentionAt: null, lastLoadAt: 0, aiPinned: true,
};

// ───────── 공통 도우미 ─────────
function msgMe() { return S.user ? S.user.uid : null; }
function msgUser(uid) {
  const e = (typeof EMPLOYEES !== 'undefined') ? EMPLOYEES.find(x => x.uid === uid) : null;
  return e || { uid, name: uid ? '(퇴사한 직원)' : '알림', dept: '', position: '', avatarUrl: '' };
}
function msgShortName(name) { const n = String(name || '').trim(); return n.length >= 3 ? n.slice(-2) : n; }
const MSG_TONES = [['#E0EAFF', '#1D3FA8'], ['#E7F6EC', '#05603A'], ['#FDF2E9', '#9A3F0A'], ['#F4EBFF', '#53389E'], ['#FEF0C7', '#7A2E0E'], ['#E6F4F1', '#0B5D52'], ['#FCE7F6', '#851651'], ['#F1F3F5', '#3D4450']];
function msgTone(uid) { let h = 0; String(uid || '').split('').forEach(c => { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return MSG_TONES[h % MSG_TONES.length]; }
function msgAvatar(uid, size, cls) {
  const u = msgUser(uid); const t = msgTone(uid); const s = size || 40;
  const r = Math.round(s * 0.36);
  if (u.avatarUrl) return `<span class="msg-av ${cls || ''}" style="width:${s}px;height:${s}px;border-radius:${r}px"><img src="${esc(u.avatarUrl)}" alt=""></span>`;
  return `<span class="msg-av ${cls || ''}" style="width:${s}px;height:${s}px;border-radius:${r}px;background:${t[0]};color:${t[1]};font-size:${Math.round(s * 0.3)}px">${esc(msgShortName(u.name))}</span>`;
}
function msgKstParts(iso) { const d = new Date(iso); return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate(), wd: d.getDay(), h: d.getHours(), mi: d.getMinutes(), t: d }; }
function msgClock(iso) {
  if (!iso) return '';
  const p = msgKstParts(iso); const am = p.h < 12; const h12 = p.h % 12 === 0 ? 12 : p.h % 12;
  return `${am ? '오전' : '오후'} ${h12}:${String(p.mi).padStart(2, '0')}`;
}
const MSG_WD = ['일', '월', '화', '수', '목', '금', '토'];
function msgDayKey(iso) { const p = msgKstParts(iso); return `${p.y}-${p.m}-${p.d}`; }
function msgDayLabel(iso) { const p = msgKstParts(iso); return `${p.y}년 ${p.m}월 ${p.d}일 ${MSG_WD[p.wd]}요일`; }
function msgListTime(iso) {
  if (!iso) return '';
  const p = msgKstParts(iso); const now = new Date();
  const d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const d1 = new Date(p.y, p.m - 1, p.d);
  const diff = Math.round((d0 - d1) / 86400000);
  if (diff <= 0) return msgClock(iso);
  if (diff === 1) return '어제';
  if (diff < 7) return MSG_WD[p.wd] + '요일';
  if (p.y === now.getFullYear()) return `${p.m}월 ${p.d}일`;
  return `${p.y}. ${p.m}. ${p.d}.`;
}
function msgSize(n) {
  n = Number(n) || 0;
  if (n >= 1024 * 1024) return (n / 1024 / 1024).toFixed(n >= 10 * 1024 * 1024 ? 0 : 1) + 'MB';
  if (n >= 1024) return Math.round(n / 1024) + 'KB';
  return n + 'B';
}
function msgIsImage(f) { return /^image\/(png|jpe?g|gif|webp|bmp|heic|heif|avif)$/i.test(f.mime || '') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(f.name || ''); }
function msgExt(name) { const m = String(name || '').match(/\.([A-Za-z0-9]{1,5})$/); return m ? m[1].toUpperCase() : 'FILE'; }
function msgExtTone(ext) {
  if (/^(XLSX?|CSV)$/.test(ext)) return ['#E7F6EC', '#05603A'];
  if (/^PDF$/.test(ext)) return ['#FEE4E2', '#912018'];
  if (/^(DOCX?|HWPX?|TXT)$/.test(ext)) return ['#E0EAFF', '#1D3FA8'];
  if (/^(PPTX?|KEY)$/.test(ext)) return ['#FDF2E9', '#9A3F0A'];
  if (/^(ZIP|RAR|7Z)$/.test(ext)) return ['#F4EBFF', '#53389E'];
  return ['#F1F3F5', '#3D4450'];
}
function msgPreviewOf(m) {
  if (!m) return '';
  if (m.deleted_at) return '삭제된 메시지입니다.';
  const t = String(m.body || '').replace(/\s+/g, ' ').trim();
  if (t) return t.slice(0, 80);
  const fs = Array.isArray(m.files) ? m.files : [];
  if (!fs.length) return '';
  const img = fs.filter(msgIsImage).length;
  if (img === fs.length) return fs.length === 1 ? '사진' : `사진 ${fs.length}장`;
  return fs.length === 1 ? '파일: ' + (fs[0].name || '') : `파일 ${fs.length}개`;
}
function msgCoarse() { try { return matchMedia('(pointer:coarse)').matches; } catch (e) { return false; } }
function msgMobile() { return window.innerWidth <= 768; }

// 방 이름 · 아이콘
function msgRoomName(r) {
  if (!r) return '';
  if (r.kind === 'ai') return 'SCV AI';
  if (r.kind === 'alerts') return '업무 알림';
  if (r.kind === 'notice') return '전체공지';
  if (r.kind === 'lounge') return '라운지';
  if (r.kind === 'dept') return r.dept || r.name || '부서 채널';
  const peers = (r.peer_ids || []).map(u => msgUser(u).name);
  if (r.kind === 'dm') return peers[0] || '(나간 사람)';
  if (r.name) return r.name;
  if (!peers.length) return '대화 상대 없음';
  const more = (r.member_count || 0) - 1 - Math.min(peers.length, 3);
  return peers.slice(0, 3).join(', ') + (more > 0 ? ` 외 ${more}명` : '');
}
function msgRoomIcon(r, size) {
  const s = size || 46, rad = Math.round(s * 0.35), ic = Math.round(s * 0.48);
  const box = (bg, fg, inner, extra) => `<span class="msg-av" style="width:${s}px;height:${s}px;border-radius:${rad}px;background:${bg};color:${fg};${extra || ''}">${inner}</span>`;
  if (r.kind === 'ai') return box('linear-gradient(135deg,#1C1F26,#3A3F4B)', '#FFD9B8', msgIc('spark', ic));
  if (r.kind === 'alerts') return box('var(--msg-alert-bg)', 'var(--msg-alert-fg)', msgIc('check', ic), 'box-shadow:inset 0 0 0 1px var(--msg-alert-line)');
  if (r.kind === 'notice') return box('#1C1F26', '#FFFFFF', msgIc('notice', ic));
  if (r.kind === 'lounge') return box('#FFE8D6', '#9A3F0A', msgIc('lounge', ic));
  if (r.kind === 'dept') return box('#E0EAFF', '#1D3FA8', msgIc('dept', ic));
  if (r.kind === 'dm') {
    const peer = (r.peer_ids || [])[0];
    const av = msgAvatar(peer, s);
    return MSG.onLeave.has(peer) ? `<span class="msg-av-wrap">${av}<span class="msg-dot leave" title="휴가 중"></span></span>` : av;
  }
  const ps = (r.peer_ids || []).slice(0, 4);
  if (ps.length <= 1) return msgAvatar(ps[0], s);
  const cells = ps.map(u => { const t = msgTone(u); return `<span style="background:${t[0]};color:${t[1]}">${esc(msgShortName(msgUser(u).name))}</span>`; }).join('');
  return `<span class="msg-av msg-collage n${ps.length}" style="width:${s}px;height:${s}px;border-radius:${rad}px;font-size:${Math.max(9, Math.round(s * 0.21))}px">${cells}</span>`;
}
function msgRoomSub(r) {
  if (r.kind === 'notice') return '전체공지 · 관리자만 글을 쓸 수 있어요';
  if (r.kind === 'lounge') return '라운지 · 누구나 자유롭게';
  if (r.kind === 'dept') return `부서 채널 · ${r.dept || ''} 직원은 자동으로 들어와요`;
  if (r.kind === 'dm') { const u = msgUser((r.peer_ids || [])[0]); return [u.dept, u.position].filter(Boolean).join(' · ') + (MSG.onLeave.has(u.uid) ? ' · 휴가 중' : ''); }
  return `그룹 대화 · ${r.member_count || 0}명`;
}
function msgIsChannel(r) { return r.kind === 'notice' || r.kind === 'lounge' || r.kind === 'dept'; }

// ───────── 시작 · 목록 ─────────
async function msgInit() {
  if (!S.user || MSG.inited) return;
  MSG.inited = true;
  msgBuildShell();
  await msgLoadRooms();
  msgSubscribe();
  msgLoadLeaveToday();
  if (typeof aiInit === 'function') aiInit();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !S.user) return;
    msgLoadRooms();
    if (typeof MSG.cur === 'number') msgCatchUp(MSG.cur);
  });
}
async function msgLoadRooms() {
  if (!S.user) return;
  const { data, error } = await sb.rpc('msg_my_rooms');
  if (error) {
    MSG.ready = false; MSG.loadErr = true;
    console.warn('메신저 목록 로드 실패:', error.message || error);
    msgRenderList();
    return;
  }
  MSG.ready = true; MSG.loadErr = false;
  const keep = MSG.byId;
  MSG.rooms = (data || []).map(r => Object.assign({}, r, { id: Number(r.id), unread: Number(r.unread) || 0 }));
  MSG.byId = {};
  MSG.rooms.forEach(r => { MSG.byId[r.id] = r; if (keep[r.id] && keep[r.id]._typing) r._typing = keep[r.id]._typing; });
  MSG.lastLoadAt = Date.now();
  msgRenderList();
  msgUpdateBadge();
  if (typeof MSG.cur === 'number' && !MSG.byId[MSG.cur] && S.view === 'chat') msgCloseRoom();
  else if (typeof MSG.cur === 'number') msgRenderHeader();
}
function msgScheduleList() { clearTimeout(MSG.listTimer); MSG.listTimer = setTimeout(msgLoadRooms, 400); }
async function msgLoadLeaveToday() {
  try {
    const d = new Date(); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const { data } = await sb.rpc('leave_calendar', { p_from: k, p_to: k });
    MSG.onLeave = new Set((data || []).map(x => x.requester_id));
    msgRenderList();
  } catch (e) {}
}
function msgUpdateBadge() {
  const n = MSG.rooms.reduce((a, r) => a + (r.muted ? 0 : (r.unread || 0)), 0);
  const b = document.getElementById('navBadgeChat');
  if (b) { b.textContent = n > 99 ? '99+' : String(n); b.style.display = n > 0 ? '' : 'none'; }
}
function msgVirtualRooms() {
  const out = [];
  const ai = { id: 'ai', kind: 'ai', unread: 0, pinned: true, last_message_at: null, last_message_preview: (typeof aiPreview === 'function' ? aiPreview() : '무엇이든 물어보세요') };
  out.push(ai);
  const notes = (typeof NOTIFICATIONS !== 'undefined') ? NOTIFICATIONS : [];
  const last = notes[0];
  out.push({ id: 'alerts', kind: 'alerts', unread: notes.filter(n => !n.read_at).length, last_message_at: last ? last.created_at : null, last_message_preview: last ? last.title : '결재 · 현장 · 마감 알림이 여기로 모여요', pinned: false });
  return out;
}
function msgListRooms() {
  const virt = msgVirtualRooms();
  let rooms = MSG.rooms.filter(r => !(r.kind === 'dm' && !r.last_message_id && MSG.cur !== r.id));
  const alerts = virt[1];
  rooms.push(alerts);
  rooms.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.last_message_at || b.created_at || '').localeCompare(String(a.last_message_at || a.created_at || '')));
  rooms.unshift(virt[0]);
  const f = MSG.filter;
  if (f === 'channel') rooms = rooms.filter(r => msgIsChannel(r));
  else if (f === 'chat') rooms = rooms.filter(r => r.kind === 'dm' || r.kind === 'group');
  else if (f === 'unread') rooms = rooms.filter(r => (r.unread || 0) > 0);
  const q = MSG.q.trim().toLowerCase();
  if (q) rooms = rooms.filter(r => msgRoomName(r).toLowerCase().includes(q) || (r.peer_ids || []).some(u => msgUser(u).name.toLowerCase().includes(q)));
  return rooms;
}
function msgRenderList() {
  const el = document.getElementById('msgRoomList');
  if (!el) return;
  const tabU = document.getElementById('msgTabUnread');
  if (tabU) { const n = MSG.rooms.filter(r => r.unread > 0).length + (msgVirtualRooms()[1].unread > 0 ? 1 : 0); tabU.textContent = n ? `안 읽음 ${n}` : '안 읽음'; }
  const rooms = msgListRooms();
  let html = rooms.map(r => {
    const name = msgRoomName(r);
    let pv = r.last_message_preview || '';
    if (r.kind !== 'ai' && r.kind !== 'alerts' && r.kind !== 'dm' && r.last_sender_id && r.last_sender_id !== msgMe() && pv) pv = msgUser(r.last_sender_id).name + ': ' + pv;
    if (r._typing) pv = r._typing;
    const cnt = (r.kind === 'group' || msgIsChannel(r)) && r.member_count ? `<span class="msg-cnt">${r.member_count}</span>` : '';
    const tag = r.kind === 'alerts' ? '<span class="msg-tag">자동</span>' : r.kind === 'ai' ? '<span class="msg-tag ai">AI</span>' : (r.kind === 'dm' && MSG.onLeave.has((r.peer_ids || [])[0])) ? '<span class="msg-tag leave">휴가</span>' : '';
    const ic = (r.pinned && r.kind !== 'ai' ? `<span class="msg-mini" title="맨 위 고정">${msgIc('pin', 13)}</span>` : '') + (r.muted ? `<span class="msg-mini" title="알림 꺼짐">${msgIc('belloff', 13)}</span>` : '');
    const badge = r.unread ? `<span class="msg-badge${r.muted ? ' dim' : ''}">${r.unread > 999 ? '999+' : r.unread}</span>` : '';
    const cur = String(MSG.cur) === String(r.id) ? ' on' : '';
    return `<button type="button" class="msg-item${cur}" data-room="${r.id}" onclick="msgOpenRoom('${r.id}')">
      ${msgRoomIcon(r, 46)}
      <span class="msg-item-main"><span class="msg-item-top"><b>${esc(name)}</b>${cnt}${tag}${ic}</span><span class="msg-item-pv${r._typing ? ' typing' : ''}">${esc(pv)}</span></span>
      <span class="msg-item-side"><span>${esc(msgListTime(r.last_message_at))}</span>${badge}</span>
    </button>`;
  }).join('');
  if (!rooms.length) html = `<div class="msg-empty">${MSG.q ? '찾는 대화방이 없어요' : MSG.filter === 'unread' ? '안 읽은 대화가 없어요' : '대화가 없어요'}</div>`;
  if (MSG.loadErr) html += `<div class="msg-empty sm">메신저 대화방을 불러오지 못했어요.<br>관리자: messenger.sql 을 먼저 실행해 주세요</div>`;
  if (MSG.results) html += MSG.results;
  el.innerHTML = html;
}
function msgSetFilter(f) {
  MSG.filter = f;
  document.querySelectorAll('#msgTabs button').forEach(b => { const on = b.dataset.f === f; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
  msgRenderList();
}
let _msgSearchT = null;
function msgOnSearch(v) {
  MSG.q = v || '';
  MSG.results = null;
  msgRenderList();
  clearTimeout(_msgSearchT);
  const q = MSG.q.trim();
  if (q.length < 2) return;
  _msgSearchT = setTimeout(() => msgSearchMessages(q, null), 350);
}
async function msgSearchMessages(q, roomId) {
  let query = sb.from('msg_messages').select('id, room_id, sender_id, body, created_at, parent_id')
    .eq('kind', 'text').is('deleted_at', null).ilike('body', `%${q.replace(/[%_]/g, '')}%`)
    .order('id', { ascending: false }).limit(40);
  if (roomId) query = query.eq('room_id', roomId);
  const { data, error } = await query;
  if (error) return [];
  if (!roomId) {
    if (MSG.q.trim() !== q) return data || [];
    MSG.results = `<div class="msg-sec">메시지 ${data && data.length ? data.length + (data.length === 40 ? '+' : '') : ''}</div>` + ((data || []).length ? data.map(m => msgResultRow(m, q)).join('') : '<div class="msg-empty sm">찾는 메시지가 없어요</div>');
    msgRenderList();
  }
  return data || [];
}
function msgResultRow(m, q) {
  const r = MSG.byId[m.room_id];
  const body = String(m.body || '');
  const i = body.toLowerCase().indexOf(q.toLowerCase());
  const s = Math.max(0, i - 12);
  const snip = (s > 0 ? '…' : '') + body.slice(s, s + 60);
  const hl = esc(snip).replace(new RegExp(esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), x => `<mark>${x}</mark>`);
  return `<button type="button" class="msg-res" onclick="msgOpenRoom(${m.room_id}, ${m.id})">${msgAvatar(m.sender_id, 34)}<span class="msg-item-main"><span class="msg-item-top"><b>${esc(msgUser(m.sender_id).name)}</b><span class="msg-cnt">${esc(r ? msgRoomName(r) : '')}</span></span><span class="msg-item-pv">${hl}</span></span><span class="msg-item-side"><span>${esc(msgListTime(m.created_at))}</span></span></button>`;
}

// ───────── 화면 틀 ─────────
function msgBuildShell() {
  const v = document.getElementById('view-chat');
  if (!v || v.dataset.msg) return;
  v.dataset.msg = '1';
  v.innerHTML = `
  <div class="msg-app" id="msgApp" data-pane="list">
    <aside class="msg-list" aria-label="대화 목록">
      <div class="msg-list-head">
        <h1>메신저</h1>
        <button type="button" class="msg-ib" aria-label="대화 검색" onclick="msgToggleSearch()">${msgIc('search', 20)}</button>
        <button type="button" class="msg-ib dark" aria-label="새 대화 만들기" onclick="msgOpenNewChat()">${msgIc('newchat', 20)}</button>
      </div>
      <div class="msg-search" id="msgSearchBox" hidden>
        <label>${msgIc('search', 16)}<span class="sr-only">대화 검색</span><input id="msgSearchInput" type="search" placeholder="대화방 · 사람 · 메시지 검색" autocomplete="off" oninput="msgOnSearch(this.value)"></label>
      </div>
      <div class="msg-tabs" id="msgTabs" role="tablist" aria-label="대화 분류">
        <button type="button" role="tab" data-f="all" class="on" aria-selected="true" onclick="msgSetFilter('all')">전체</button>
        <button type="button" role="tab" data-f="channel" aria-selected="false" onclick="msgSetFilter('channel')">채널</button>
        <button type="button" role="tab" data-f="chat" aria-selected="false" onclick="msgSetFilter('chat')">대화</button>
        <button type="button" role="tab" data-f="unread" id="msgTabUnread" aria-selected="false" onclick="msgSetFilter('unread')">안 읽음</button>
      </div>
      <div class="msg-rooms" id="msgRoomList"><div class="msg-empty">불러오는 중…</div></div>
    </aside>
    <section class="msg-room" id="msgRoom" aria-label="대화방">
      <div class="msg-none">${msgIc('lounge', 40)}<p>대화방을 골라주세요</p></div>
    </section>
    <aside class="msg-side" id="msgSide" hidden></aside>
  </div>
  <input type="file" id="msgFile" multiple hidden onchange="msgOnFiles(this.files); this.value=''">`;
}
function msgToggleSearch(force) {
  const box = document.getElementById('msgSearchBox');
  if (!box) return;
  const open = force === undefined ? box.hidden : force;
  box.hidden = !open;
  const inp = document.getElementById('msgSearchInput');
  if (open && inp) setTimeout(() => inp.focus(), 30);
  if (!open && inp) { inp.value = ''; msgOnSearch(''); }
}
function msgSetPane(p) {
  const app = document.getElementById('msgApp');
  if (!app) return;
  app.dataset.pane = p;
  document.body.classList.toggle('msg-full', msgMobile() && p !== 'list');
}

// 화면 들어올 때
function msgEnter() {
  if (!MSG.inited) msgInit();
  else if (Date.now() - MSG.lastLoadAt > 3000) msgLoadRooms();
  msgBuildShell();
  if (msgMobile() || MSG.cur == null) {   // 모바일은 카카오톡처럼 목록부터
    if (MSG.cur != null) { msgCancelEdit(true); msgCloseSide(true); msgLeaveTyping(); MSG.cur = null; }
    msgSetPane('list');
    msgRenderList();
    return;
  }
  msgSetPane('room');
  if (typeof MSG.cur === 'number') msgMarkReadSoon();
}

// ───────── 대화방 열기 ─────────
async function msgOpenRoom(id, focusId) {
  if (id === 'ai' || id === 'alerts') { msgOpenVirtual(id); return; }
  id = Number(id);
  if (S.view !== 'chat') navigate('chat');
  msgBuildShell();
  let r = MSG.byId[id];
  if (!r) { await msgLoadRooms(); r = MSG.byId[id]; }
  if (!r) { toast('대화방을 찾을 수 없어요', true); return; }
  const changed = MSG.cur !== id;
  if (changed) { msgCancelEdit(true); msgCloseSide(true); }
  MSG.cur = id;
  if (msgMobile() && document.getElementById('msgApp').dataset.pane === 'list') { try { history.pushState({ msg: id }, ''); } catch (e) {} }
  msgSetPane('room');
  msgRenderRoomShell(r);
  msgRenderList();
  msgJoinTyping(id);
  if (focusId) await msgLoadAround(id, focusId);
  else if (!MSG.msgs[id] || changed) await msgLoadMessages(id);
  await msgLoadMembers(id);
  msgRenderTimeline({ toBottom: !focusId, focus: focusId });
  msgMarkReadSoon();
  if (focusId) {
    const fm = (MSG.msgs[id] || []).find(x => x.id === focusId);
    if (!fm) {
      const { data } = await sb.from('msg_messages').select('id,parent_id').eq('id', focusId).maybeSingle();
      if (data && data.parent_id) msgOpenThread(data.parent_id);
    }
  }
  if (!msgCoarse()) { const i = document.getElementById('msgInput'); if (i) i.focus(); }
}
function msgCloseRoom() {
  MSG.cur = null;
  msgCloseSide(true);
  msgLeaveTyping();
  msgSetPane('list');
  const el = document.getElementById('msgRoom');
  if (el) el.innerHTML = `<div class="msg-none">${msgIc('lounge', 40)}<p>대화방을 골라주세요</p></div>`;
  msgRenderList();
}
function msgBack() {
  const app = document.getElementById('msgApp');
  if (msgMobile() && history.state && (history.state.side || history.state.msg != null)) { history.back(); return; }
  if (app && app.dataset.pane === 'side') { msgCloseSide(); return; }
  msgCloseRoom();
}
window.addEventListener('popstate', () => {
  if (S.view !== 'chat') return;
  const app = document.getElementById('msgApp');
  if (!app) return;
  if (app.dataset.pane === 'side') { msgCloseSide(); return; }
  if (app.dataset.pane === 'room') msgCloseRoom();
});
function msgOpenVirtual(id) {
  if (S.view !== 'chat') navigate('chat');
  msgBuildShell();
  msgCancelEdit(true); msgCloseSide(true); msgLeaveTyping();
  if (msgMobile() && document.getElementById('msgApp').dataset.pane === 'list') { try { history.pushState({ msg: id }, ''); } catch (e) {} }
  MSG.cur = id;
  msgSetPane('room');
  msgRenderList();
  const el = document.getElementById('msgRoom');
  if (id === 'alerts') msgRenderAlerts(el);
  else if (typeof aiRenderRoom === 'function') aiRenderRoom(el);
  else el.innerHTML = `<div class="msg-none"><p>SCV AI를 불러오지 못했어요</p></div>`;
}

// 대화방 틀 (머리 · 공지 · 대화 · 입력칸)
function msgRenderRoomShell(r) {
  const el = document.getElementById('msgRoom');
  if (!el) return;
  el.innerHTML = `
    <header class="msg-room-head" id="msgRoomHead"></header>
    <div class="msg-notice-bar" id="msgNoticeBar" hidden></div>
    <div class="msg-tl-wrap">
      <div class="msg-room-search" id="msgRoomSearch" hidden></div>
      <div class="msg-tl" id="msgTimeline" role="log" aria-live="polite" onscroll="msgOnScroll()"></div>
      <button type="button" class="msg-jump" id="msgJump" hidden onclick="msgJumpLatest()">${msgIc('chevron', 16)}<span>최신 메시지</span></button>
      <div class="msg-drop" id="msgDrop" hidden>${msgIc('down', 28)}<p>여기에 놓으면 보내요 (한 개 최대 50MB)</p></div>
    </div>
    <div class="msg-typing" id="msgTyping"></div>
    ${msgComposerHtml(r, 'main')}`;
  msgRenderHeader();
  msgBindComposer('main');
  msgBindDrop();
}
function msgRenderHeader() {
  const r = MSG.byId[MSG.cur];
  const h = document.getElementById('msgRoomHead');
  if (!r || !h) return;
  h.innerHTML = `
    <button type="button" class="msg-ib msg-only-m" aria-label="대화 목록으로" onclick="msgBack()">${msgIc('back', 22)}</button>
    ${msgRoomIcon(r, 40)}
    <div class="msg-room-title"><h2>${esc(msgRoomName(r))}${(r.kind !== 'dm') ? ` <span>${r.member_count || ''}</span>` : ''}${r.muted ? `<span class="msg-mini">${msgIc('belloff', 14)}</span>` : ''}</h2><p>${esc(msgRoomSub(r))}</p></div>
    <button type="button" class="msg-ib soft" aria-label="AI 요약" title="AI 요약" onclick="msgAiSummary()">${msgIc('spark', 18)}</button>
    <button type="button" class="msg-ib soft" aria-label="대화 내용 검색" onclick="msgRoomSearchToggle()">${msgIc('search', 18)}</button>
    <button type="button" class="msg-ib soft" aria-label="대화방 정보 · 설정" onclick="msgOpenInfo()">${msgIc('menu', 18)}</button>`;
  msgRenderNoticeBar();
}
function msgRenderNoticeBar() {
  const r = MSG.byId[MSG.cur];
  const bar = document.getElementById('msgNoticeBar');
  if (!bar || !r) return;
  if (!r.notice_message_id) { bar.hidden = true; return; }
  const m = (MSG.msgs[r.id] || []).find(x => x.id === Number(r.notice_message_id)) || MSG._noticeCache && MSG._noticeCache[r.notice_message_id];
  if (!m) {
    bar.hidden = true;
    sb.from('msg_messages').select('*').eq('id', r.notice_message_id).maybeSingle().then(({ data }) => {
      if (data) { MSG._noticeCache = MSG._noticeCache || {}; MSG._noticeCache[data.id] = data; msgRenderNoticeBar(); }
    });
    return;
  }
  const canClear = !(r.kind === 'notice' || r.kind === 'lounge') || (S.user && S.user.role === 'ADMIN');
  bar.hidden = false;
  bar.innerHTML = `<button type="button" class="msg-nb-main" onclick="msgJumpTo(${m.id})">${msgIc('notice', 17)}<span><b>공지</b> ${esc(msgPreviewOf(m))}</span><em>${esc(msgUser(m.sender_id).name)}</em></button>${canClear ? `<button type="button" class="msg-ib xs" aria-label="공지 내리기" onclick="msgSetNotice(null)">${msgIc('close', 14)}</button>` : ''}`;
}

// ───────── 메시지 불러오기 ─────────
function msgTimelineQuery(id) {
  return sb.from('msg_messages').select('*').eq('room_id', id).or('parent_id.is.null,also_in_room.eq.true');
}
async function msgLoadMessages(id) {
  const { data, error } = await msgTimelineQuery(id).order('id', { ascending: false }).limit(MSG_PAGE);
  if (error) { toast('메시지를 불러오지 못했어요', true); return; }
  MSG.msgs[id] = (data || []).reverse();
  MSG.hasMore[id] = (data || []).length === MSG_PAGE;
}
async function msgLoadAround(id, focusId) {
  const [a, b] = await Promise.all([
    msgTimelineQuery(id).lte('id', focusId).order('id', { ascending: false }).limit(30),
    msgTimelineQuery(id).gt('id', focusId).order('id', { ascending: true }).limit(200),
  ]);
  MSG.msgs[id] = [...(a.data || []).reverse(), ...(b.data || [])];
  MSG.hasMore[id] = (a.data || []).length === 30;
}
async function msgLoadOlder() {
  const id = MSG.cur; const list = MSG.msgs[id];
  if (!list || !list.length || !MSG.hasMore[id] || MSG._loadingOlder) return;
  MSG._loadingOlder = true;
  const tl = document.getElementById('msgTimeline');
  const before = tl ? tl.scrollHeight - tl.scrollTop : 0;
  const { data } = await msgTimelineQuery(id).lt('id', list[0].id).order('id', { ascending: false }).limit(MSG_PAGE);
  MSG._loadingOlder = false;
  if (MSG.cur !== id) return;
  MSG.msgs[id] = [...(data || []).reverse(), ...list];
  MSG.hasMore[id] = (data || []).length === MSG_PAGE;
  msgRenderTimeline({ keep: before });
}
async function msgLoadMembers(id) {
  const { data } = await sb.from('msg_members').select('user_id, last_read_id, cleared_before_id, joined_at').eq('room_id', id);
  MSG.members[id] = (data || []).map(x => ({ user_id: x.user_id, last_read_id: Number(x.last_read_id) || 0, cleared_before_id: Number(x.cleared_before_id) || 0, joined_at: x.joined_at }));
}
async function msgCatchUp(id) {
  const list = MSG.msgs[id];
  if (!list) return;
  const last = list.length ? list[list.length - 1].id : 0;
  const { data } = await msgTimelineQuery(id).gt('id', last).order('id', { ascending: true }).limit(200);
  (data || []).forEach(m => msgUpsert(m));
  await msgLoadMembers(id);
  if (MSG.cur === id) { msgRenderTimeline({ toBottom: msgNearBottom() }); msgMarkReadSoon(); }
}

function msgUpsert(m) {
  m.id = Number(m.id); m.room_id = Number(m.room_id);
  if (m.parent_id != null) m.parent_id = Number(m.parent_id);
  const list = MSG.msgs[m.room_id];
  const inTimeline = m.parent_id == null || m.also_in_room;
  if (list && inTimeline) {
    const i = list.findIndex(x => x.id === m.id);
    if (i >= 0) list[i] = Object.assign(list[i], m);
    else { list.push(m); list.sort((a, b) => a.id - b.id); }
  }
  if (MSG.thread && (m.id === MSG.thread || m.parent_id === MSG.thread)) {
    const i = MSG.threadMsgs.findIndex(x => x.id === m.id);
    if (i >= 0) MSG.threadMsgs[i] = Object.assign(MSG.threadMsgs[i], m);
    else if (m.parent_id === MSG.thread) { MSG.threadMsgs.push(m); MSG.threadMsgs.sort((a, b) => a.id - b.id); }
  }
}

// ───────── 대화 그리기 ─────────
function msgUnreadFor(m, roomId) {
  if (m.kind === 'system') return 0;
  const mem = MSG.members[roomId] || [];
  let n = 0;
  for (const x of mem) {
    if (x.user_id === m.sender_id) continue;
    if (x.last_read_id < m.id && x.cleared_before_id < m.id) n++;
  }
  return n;
}
function msgFmtText(body, mentions) {
  const raw = String(body || '');
  const names = (mentions || []).map(u => msgUser(u).name).filter(Boolean).sort((a, b) => b.length - a.length);
  const parts = raw.split(/(https?:\/\/[^\s<>"']+)/g);
  return parts.map((p, i) => {
    if (i % 2 === 1) { const u = p.replace(/[),.!?]+$/, ''); const tail = p.slice(u.length); return `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a>${esc(tail)}`; }
    let h = esc(p);
    names.forEach(n => { const e = esc('@' + n); h = h.split(e).join(`<span class="msg-mention${n === (S.user && S.user.name) ? ' me' : ''}">${e}</span>`); });
    return h;
  }).join('');
}
function msgFilesHtml(m) {
  const fs = Array.isArray(m.files) ? m.files : [];
  if (!fs.length) return '';
  const imgs = fs.filter(msgIsImage), docs = fs.filter(f => !msgIsImage(f));
  let h = '';
  if (imgs.length) {
    const n = Math.min(imgs.length, 4);
    h += `<div class="msg-imgs n${n}">` + imgs.map((f, i) => {
      const ar = f.w && f.h ? `aspect-ratio:${f.w}/${f.h};` : '';
      const url = MSG.urls[f.path] && MSG.urls[f.path].url;
      return `<button type="button" class="msg-img" style="${imgs.length === 1 ? ar : ''}" aria-label="사진 크게 보기" onclick="msgLightbox(${m.id}, ${i})"><img data-path="${esc(f.path)}" alt="${esc(f.name || '사진')}" ${url ? `src="${esc(url)}"` : ''} loading="lazy" onload="msgImgLoaded()"></button>`;
    }).join('') + '</div>';
  }
  h += docs.map(f => {
    const ext = msgExt(f.name); const t = msgExtTone(ext);
    return `<div class="msg-file"><span class="msg-file-ic" style="background:${t[0]};color:${t[1]}">${esc(ext.slice(0, 4))}</span><span class="msg-file-t"><b>${esc(f.name || '파일')}</b><small>${msgSize(f.size)}</small></span><button type="button" class="msg-ib xs soft" aria-label="${esc(f.name || '파일')} 저장" onclick="msgDownload('${esc(f.path)}', ${esc(JSON.stringify(f.name || 'file'))})">${msgIc('down', 16)}</button></div>`;
  }).join('');
  return h;
}
function msgReactsHtml(m) {
  const r = m.reactions || {};
  const me = msgMe();
  const keys = MSG_REACTS.filter(x => Array.isArray(r[x.k]) && r[x.k].length);
  if (!keys.length) return '';
  return `<div class="msg-reacts">` + keys.map(x => {
    const users = r[x.k]; const mine = users.includes(me);
    const who = users.map(u => msgUser(u).name).join(', ');
    return `<button type="button" class="msg-react${mine ? ' mine' : ''}" title="${esc(x.label + ' · ' + who)}" aria-label="${esc(x.label)} ${users.length}명${mine ? ' (나 포함)' : ''}" onclick="msgReact(${m.id}, '${x.k}')">${msgIc(x.k, 14)}${users.length}</button>`;
  }).join('') + `</div>`;
}
function msgBubbleHtml(m, opts) {
  opts = opts || {};
  if (m.deleted_at) return `<div class="msg-bubble del">${msgIc('ban', 15)}삭제된 메시지입니다.</div>`;
  let h = '';
  if (m.parent_id && m.also_in_room && !opts.inThread) {
    h += `<button type="button" class="msg-quote" onclick="msgOpenThread(${m.parent_id})">${msgIc('reply', 13)}답글</button>`;
  }
  const text = String(m.body || '').trim();
  if (text) h += `<div class="msg-bubble">${msgFmtText(m.body, m.mentions)}</div>`;
  const f = msgFilesHtml(m);
  if (f) h += `<div class="msg-attach">${f}</div>`;
  return h;
}
function msgRowHtml(m, prev, next, roomId, inThread) {
  const me = msgMe();
  let h = '';
  if (!prev || msgDayKey(prev.created_at) !== msgDayKey(m.created_at)) h += `<div class="msg-day"><span>${esc(msgDayLabel(m.created_at))}</span></div>`;
  if (m.kind === 'system') return h + `<div class="msg-sys" data-id="${m.id}">${esc(m.body)}</div>`;
  const mine = m.sender_id === me;
  const near = (a, b) => a && b && a.kind !== 'system' && b.kind !== 'system' && a.sender_id === b.sender_id && msgDayKey(a.created_at) === msgDayKey(b.created_at) && Math.abs(new Date(a.created_at) - new Date(b.created_at)) < 180000;
  const first = !near(prev, m);
  const last = !near(m, next) || msgClock(m.created_at) !== msgClock(next.created_at);
  const unread = inThread ? 0 : msgUnreadFor(m, roomId);
  const meta = `<span class="msg-meta">${unread ? `<b>${unread}</b>` : ''}${last ? `<span>${m.edited_at && !m.deleted_at ? '수정됨 · ' : ''}${msgClock(m.created_at)}</span>` : (m.edited_at && !m.deleted_at ? '<span>수정됨</span>' : '')}</span>`;
  const thread = (!inThread && m.reply_count > 0) ? `<button type="button" class="msg-thread-link" onclick="msgOpenThread(${m.id})">${msgIc('reply', 14)}답글 ${m.reply_count}<span>${m.last_reply_at ? '마지막 ' + esc(msgListTime(m.last_reply_at)) : ''}</span></button>` : '';
  const body = msgBubbleHtml(m, { inThread });
  const cls = `msg-row${mine ? ' mine' : ''}${first ? ' first' : ''}${MSG.editing === m.id ? ' editing' : ''}`;
  const more = `<button type="button" class="msg-more" aria-label="메시지 메뉴" onclick="msgMenu(event, ${m.id}, ${inThread ? 'true' : 'false'})">${msgIc('more', 16)}</button>`;
  if (mine) {
    return h + `<div class="${cls}" data-id="${m.id}"><div class="msg-stack"><div class="msg-line">${more}${meta}<div class="msg-content">${body}</div></div>${msgReactsHtml(m)}${thread}</div></div>`;
  }
  const u = msgUser(m.sender_id);
  return h + `<div class="${cls}" data-id="${m.id}">${first ? msgAvatar(m.sender_id, 38, 'msg-row-av') : '<span class="msg-row-gap"></span>'}<div class="msg-stack">${first ? `<span class="msg-name">${esc(u.name)}${u.position ? ` <small>${esc(u.position)}</small>` : ''}</span>` : ''}<div class="msg-line"><div class="msg-content">${body}</div>${meta}${more}</div>${msgReactsHtml(m)}${thread}</div></div>`;
}
function msgNearBottom() {
  const tl = document.getElementById('msgTimeline');
  if (!tl) return true;
  return tl.scrollHeight - tl.scrollTop - tl.clientHeight < 140;
}
function msgRenderTimeline(o) {
  o = o || {};
  const id = MSG.cur; const tl = document.getElementById('msgTimeline');
  if (!tl || typeof id !== 'number') return;
  const list = MSG.msgs[id] || [];
  const wasBottom = msgNearBottom();
  let h = MSG.hasMore[id] ? `<button type="button" class="msg-older" onclick="msgLoadOlder()">이전 대화 더 보기</button>` : '';
  if (!list.length) h += `<div class="msg-empty">첫 메시지를 보내보세요</div>`;
  list.forEach((m, i) => { h += msgRowHtml(m, list[i - 1], list[i + 1], id, false); });
  tl.innerHTML = h;
  msgFetchUrls(list);
  if (o.keep != null) tl.scrollTop = tl.scrollHeight - o.keep;
  else if (o.focus) msgFlash(o.focus);
  else if (o.toBottom || wasBottom) tl.scrollTop = tl.scrollHeight;
  msgRenderNoticeBar();
  msgUpdateJump();
}
function msgFlash(id) {
  const row = document.querySelector(`#msgTimeline .msg-row[data-id="${id}"], #msgTimeline .msg-sys[data-id="${id}"]`);
  if (!row) return;
  row.scrollIntoView({ block: 'center' });
  row.classList.add('flash');
  setTimeout(() => row.classList.remove('flash'), 2200);
}
async function msgJumpTo(id) {
  if ((MSG.msgs[MSG.cur] || []).some(x => x.id === id)) { msgFlash(id); return; }
  await msgLoadAround(MSG.cur, id);
  msgRenderTimeline({ focus: id });
}
async function msgJumpLatest() {
  await msgLoadMessages(MSG.cur);
  msgRenderTimeline({ toBottom: true });
  msgMarkReadSoon();
}
function msgOnScroll() {
  const tl = document.getElementById('msgTimeline');
  if (!tl) return;
  if (tl.scrollTop < 60 && MSG.hasMore[MSG.cur]) msgLoadOlder();
  if (msgNearBottom()) msgMarkReadSoon();
  msgUpdateJump();
}
function msgUpdateJump() {
  const j = document.getElementById('msgJump');
  if (j) j.hidden = msgNearBottom();
}
function msgImgLoaded() { if (msgNearBottom()) { const tl = document.getElementById('msgTimeline'); if (tl) tl.scrollTop = tl.scrollHeight; } }

// 읽음 표시
function msgMarkReadSoon() {
  clearTimeout(MSG.readTimer);
  MSG.readTimer = setTimeout(msgMarkRead, 500);
}
async function msgMarkRead() {
  const id = MSG.cur;
  if (typeof id !== 'number' || document.hidden || S.view !== 'chat' || !msgNearBottom()) return;
  const r = MSG.byId[id]; const list = MSG.msgs[id] || [];
  if (!r || !list.length) return;
  const upto = list[list.length - 1].id;
  const mine = (MSG.members[id] || []).find(x => x.user_id === msgMe());
  if (mine && mine.last_read_id >= upto && !r.unread) return;
  const changed = mine && mine.last_read_id < upto;
  if (mine) mine.last_read_id = Math.max(mine.last_read_id, upto);
  r.unread = 0; r.last_read_id = upto;
  msgRenderList(); msgUpdateBadge();
  if (changed) msgRenderTimeline({});
  await sb.rpc('msg_mark_read', { p_room: id, p_upto: upto });
}

// ───────── 입력칸 ─────────
function msgComposerHtml(r, where) {
  const sfx = where === 'thread' ? 'T' : '';
  if (where === 'main' && r && !r.can_post) {
    return `<div class="msg-composer locked">${msgIc('lock', 16)}<span>전체공지는 관리자만 글을 쓸 수 있어요</span></div>`;
  }
  return `<div class="msg-composer" id="msgComposer${sfx}">
    <div class="msg-editbar" id="msgEditBar${sfx}" hidden></div>
    <div class="msg-upbar" id="msgUpBar${sfx}" hidden></div>
    <div class="msg-mention-pop" id="msgMention${sfx}" hidden role="listbox" aria-label="부를 사람"></div>
    <div class="msg-comp-row">
      ${where === 'main' ? `<button type="button" class="msg-ib soft" aria-label="사진 · 파일 보내기 (한 개 최대 50MB)" title="사진 · 파일 (한 개 최대 50MB)" onclick="document.getElementById('msgFile').click()">${msgIc('plus', 20)}</button>` : ''}
      <label class="msg-input"><span class="sr-only">${where === 'thread' ? '답글' : '메시지'}</span><textarea id="msgInput${sfx}" rows="1" placeholder="${where === 'thread' ? '답글 입력' : '메시지 입력  ·  @로 사람 부르기'}"></textarea></label>
      <button type="button" class="msg-send" id="msgSendBtn${sfx}" onclick="msgSend('${where}')">${where === 'thread' ? '보내기' : '전송'}</button>
    </div>
    ${where === 'thread' ? `<label class="msg-also"><input type="checkbox" id="msgAlso">대화방에도 보내기</label>` : `<p class="msg-hint">${msgCoarse() ? '사진 · 파일은 한 개 최대 50MB' : 'Enter 전송 · Shift+Enter 줄바꿈 · 사진 · 파일은 한 개 최대 50MB'}</p>`}
  </div>`;
}
function msgBindComposer(where) {
  const sfx = where === 'thread' ? 'T' : '';
  const ta = document.getElementById('msgInput' + sfx);
  if (!ta) return;
  const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 150) + 'px'; };
  ta.addEventListener('input', () => { fit(); msgMentionCheck(where); if (where === 'main') msgSendTyping(); });
  ta.addEventListener('keydown', e => {
    const pop = document.getElementById('msgMention' + sfx);
    if (pop && !pop.hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === 'Tab' || e.key === 'Escape')) {
      e.preventDefault(); msgMentionKey(where, e.key); return;
    }
    if (e.key === 'Escape' && MSG.editing && where === 'main') { e.preventDefault(); msgCancelEdit(); return; }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && !msgCoarse()) { e.preventDefault(); msgSend(where); }
  });
  ta.addEventListener('paste', e => {
    if (where !== 'main') return;
    const files = [...((e.clipboardData && e.clipboardData.files) || [])];
    if (files.length) { e.preventDefault(); msgOnFiles(files); }
  });
}
function msgBindDrop() {
  const wrap = document.querySelector('#msgRoom .msg-tl-wrap'); const drop = document.getElementById('msgDrop');
  if (!wrap || !drop || wrap._dropBound) return;
  wrap._dropBound = true;
  let depth = 0;
  wrap.addEventListener('dragenter', e => { if (!e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return; e.preventDefault(); depth++; drop.hidden = false; });
  wrap.addEventListener('dragover', e => { if (!drop.hidden) e.preventDefault(); });
  wrap.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) drop.hidden = true; });
  wrap.addEventListener('drop', e => { e.preventDefault(); depth = 0; drop.hidden = true; const r = MSG.byId[MSG.cur]; if (r && r.can_post) msgOnFiles(e.dataTransfer.files); });
}
function msgMentionsIn(text, roomId) {
  const mem = (MSG.members[roomId] || []).map(x => x.user_id);
  return mem.filter(u => { const n = msgUser(u).name; return n && text.includes('@' + n); });
}
async function msgSend(where) {
  const sfx = where === 'thread' ? 'T' : '';
  const ta = document.getElementById('msgInput' + sfx);
  const id = MSG.cur;
  if (!ta || typeof id !== 'number') return;
  const text = ta.value.replace(/\s+$/, '');
  if (where === 'main' && MSG.editing) { await msgSaveEdit(text); return; }
  if (!text.trim()) return;
  if (text.length > 4000) { toast('메시지는 4,000자까지 보낼 수 있어요', true); return; }
  const row = { room_id: id, sender_id: msgMe(), body: text, mentions: msgMentionsIn(text, id) };
  if (where === 'thread') { row.parent_id = MSG.thread; row.also_in_room = !!(document.getElementById('msgAlso') || {}).checked; }
  ta.value = ''; ta.style.height = 'auto';
  const pop = document.getElementById('msgMention' + sfx); if (pop) pop.hidden = true;
  const { data, error } = await sb.from('msg_messages').insert(row).select().single();
  if (error) { ta.value = text; toast(msgErr(error, '메시지를 보내지 못했어요'), true); return; }
  if (data) msgAfterSent(data);
}
function msgAfterSent(m) {
  msgUpsert(m);
  const r = MSG.byId[m.room_id];
  if (r && (m.parent_id == null || m.also_in_room)) {
    r.last_message_id = m.id; r.last_message_at = m.created_at; r.last_message_preview = msgPreviewOf(m); r.last_sender_id = m.sender_id;
    const mine = (MSG.members[m.room_id] || []).find(x => x.user_id === msgMe());
    if (mine) mine.last_read_id = Math.max(mine.last_read_id, m.id);
  }
  if (MSG.cur === m.room_id) msgRenderTimeline({ toBottom: true });
  if (MSG.thread && m.parent_id === MSG.thread) msgRenderThread(true);
  msgRenderList();
}
function msgErr(error, fallback) {
  const t = String((error && (error.message || error.error_description)) || '');
  if (/[가-힣]/.test(t)) return t.replace(/^.*?ERROR:\s*/, '');
  if (/row-level security|permission/i.test(t)) return '이 대화방에 글을 쓸 권한이 없어요';
  return fallback;
}

// @멘션 고르기
function msgMentionCheck(where) {
  const sfx = where === 'thread' ? 'T' : '';
  const ta = document.getElementById('msgInput' + sfx); const pop = document.getElementById('msgMention' + sfx);
  if (!ta || !pop) return;
  const before = ta.value.slice(0, ta.selectionStart);
  const m = before.match(/(^|\s)@([^\s@]{0,10})$/);
  const r = MSG.byId[MSG.cur];
  if (!m || !r || r.kind === 'dm') { pop.hidden = true; MSG.mentionAt = null; return; }
  const q = m[2].toLowerCase();
  const cands = (MSG.members[r.id] || []).map(x => msgUser(x.user_id)).filter(u => u.uid !== msgMe() && u.name && u.name !== '(퇴사한 직원)' && u.name.toLowerCase().includes(q)).slice(0, 6);
  if (!cands.length) { pop.hidden = true; MSG.mentionAt = null; return; }
  MSG.mentionAt = { where, start: before.length - m[2].length - 1, end: ta.selectionStart, idx: 0, cands };
  pop.innerHTML = cands.map((u, i) => `<button type="button" role="option" class="${i === 0 ? 'on' : ''}" onmousedown="event.preventDefault(); msgMentionPick(${i})">${msgAvatar(u.uid, 26)}<b>${esc(u.name)}</b><small>${esc([u.dept, u.position].filter(Boolean).join(' · '))}</small></button>`).join('');
  pop.hidden = false;
}
function msgMentionKey(where, key) {
  const st = MSG.mentionAt; const sfx = where === 'thread' ? 'T' : '';
  const pop = document.getElementById('msgMention' + sfx);
  if (!st || !pop) return;
  if (key === 'Escape') { pop.hidden = true; MSG.mentionAt = null; return; }
  if (key === 'Enter' || key === 'Tab') { msgMentionPick(st.idx); return; }
  st.idx = (st.idx + (key === 'ArrowDown' ? 1 : -1) + st.cands.length) % st.cands.length;
  [...pop.children].forEach((b, i) => b.classList.toggle('on', i === st.idx));
}
function msgMentionPick(i) {
  const st = MSG.mentionAt; if (!st) return;
  const sfx = st.where === 'thread' ? 'T' : '';
  const ta = document.getElementById('msgInput' + sfx);
  const u = st.cands[i]; if (!ta || !u) return;
  const ins = '@' + u.name + ' ';
  ta.value = ta.value.slice(0, st.start) + ins + ta.value.slice(st.end);
  const pos = st.start + ins.length;
  ta.focus(); ta.setSelectionRange(pos, pos);
  document.getElementById('msgMention' + sfx).hidden = true;
  MSG.mentionAt = null;
}

// ───────── 파일 ─────────
async function msgOnFiles(fileList) {
  const id = MSG.cur; const r = MSG.byId[id];
  if (typeof id !== 'number' || !r) return;
  if (!r.can_post) { toast('이 대화방에는 글을 쓸 수 없어요', true); return; }
  const files = [...(fileList || [])];
  if (!files.length) return;
  const big = files.filter(f => f.size > MSG_MAX_FILE);
  if (big.length) toast(`50MB가 넘는 파일은 보낼 수 없어요: ${big.map(f => f.name).join(', ')}`, true);
  const ok = files.filter(f => f.size <= MSG_MAX_FILE && f.size > 0).slice(0, 10);
  if (files.length - big.length > 10) toast('파일은 한 번에 10개까지 보낼 수 있어요', true);
  if (!ok.length) return;
  const bar = document.getElementById('msgUpBar');
  const show = (t) => { if (bar) { bar.hidden = !t; bar.innerHTML = t ? `<span class="msg-spin"></span>${esc(t)}` : ''; } };
  const out = [];
  for (let i = 0; i < ok.length; i++) {
    const f = ok[i];
    show(`올리는 중 ${i + 1}/${ok.length} · ${f.name}`);
    const ext = (f.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';
    const path = `${id}/${msgMe()}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const meta = { path, name: f.name.slice(0, 200), size: f.size, mime: f.type || 'application/octet-stream' };
    if (msgIsImage(meta)) { try { const d = await msgImgSize(f); if (d) { meta.w = d.w; meta.h = d.h; } } catch (e) {} }
    const { error } = await sb.storage.from(MSG_BUCKET).upload(path, f, { contentType: meta.mime, upsert: false });
    if (error) { toast(`${f.name} 올리기 실패`, true); continue; }
    out.push(meta);
  }
  show('');
  if (!out.length) return;
  const ta = document.getElementById('msgInput');
  const caption = ta && !MSG.editing ? ta.value.trim() : '';
  if (ta && caption) { ta.value = ''; ta.style.height = 'auto'; }
  const { data, error } = await sb.from('msg_messages').insert({ room_id: id, sender_id: msgMe(), body: caption, files: out, mentions: caption ? msgMentionsIn(caption, id) : [] }).select().single();
  if (error) { toast(msgErr(error, '파일을 보내지 못했어요'), true); return; }
  msgAfterSent(data);
}
function msgImgSize(file) {
  return new Promise(res => {
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => { res({ w: img.naturalWidth, h: img.naturalHeight }); URL.revokeObjectURL(url); };
    img.onerror = () => { res(null); URL.revokeObjectURL(url); };
    img.src = url;
  });
}
async function msgFetchUrls(list) {
  const now = Date.now();
  const need = [];
  (list || []).forEach(m => (m.files || []).forEach(f => { if (msgIsImage(f) && (!MSG.urls[f.path] || MSG.urls[f.path].exp < now)) need.push(f.path); }));
  if (need.length) {
    const uniq = [...new Set(need)];
    const { data } = await sb.storage.from(MSG_BUCKET).createSignedUrls(uniq, 3600);
    (data || []).forEach(x => { if (x && x.signedUrl) MSG.urls[x.path] = { url: x.signedUrl, exp: now + 3300 * 1000 }; });
  }
  document.querySelectorAll('img[data-path]').forEach(img => { const u = MSG.urls[img.dataset.path]; if (u && img.getAttribute('src') !== u.url) img.src = u.url; });
}
async function msgDownload(path, name) {
  const { data, error } = await sb.storage.from(MSG_BUCKET).createSignedUrl(path, 600, { download: name || true });
  if (error || !data) { toast('파일을 받을 수 없어요 (삭제됐을 수 있어요)', true); return; }
  const a = document.createElement('a'); a.href = data.signedUrl; a.download = name || ''; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
}
function msgFindMsg(id) {
  for (const k in MSG.msgs) { const m = MSG.msgs[k].find(x => x.id === id); if (m) return m; }
  return MSG.threadMsgs.find(x => x.id === id) || (MSG._lbExtra && MSG._lbExtra.id === id ? MSG._lbExtra : null);
}
function msgLightbox(mid, idx) {
  const m = msgFindMsg(mid); if (!m) return;
  const imgs = (m.files || []).filter(msgIsImage);
  let i = idx || 0;
  const box = document.createElement('div');
  box.className = 'msg-lightbox'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '사진 크게 보기');
  const draw = () => {
    const f = imgs[i]; const u = MSG.urls[f.path];
    box.innerHTML = `<div class="msg-lb-top"><span>${esc(f.name || '사진')} · ${i + 1}/${imgs.length}</span><button type="button" class="msg-ib" aria-label="저장" data-a="dl">${msgIc('down', 20)}</button><button type="button" class="msg-ib" aria-label="닫기" data-a="x">${msgIc('close', 20)}</button></div>
      <img src="${u ? esc(u.url) : ''}" alt="${esc(f.name || '사진')}">
      ${imgs.length > 1 ? `<button type="button" class="msg-lb-nav prev" aria-label="이전 사진" data-a="p">${msgIc('back', 26)}</button><button type="button" class="msg-lb-nav next" aria-label="다음 사진" data-a="n">${msgIc('right', 26)}</button>` : ''}`;
  };
  draw();
  const close = () => { box.remove(); document.removeEventListener('keydown', key); };
  const key = e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight' && imgs.length > 1) { i = (i + 1) % imgs.length; draw(); } if (e.key === 'ArrowLeft' && imgs.length > 1) { i = (i - 1 + imgs.length) % imgs.length; draw(); } };
  box.addEventListener('click', e => {
    const a = e.target.closest('[data-a]');
    if (!a) { if (e.target === box) close(); return; }
    if (a.dataset.a === 'x') close();
    if (a.dataset.a === 'dl') msgDownload(imgs[i].path, imgs[i].name);
    if (a.dataset.a === 'p') { i = (i - 1 + imgs.length) % imgs.length; draw(); }
    if (a.dataset.a === 'n') { i = (i + 1) % imgs.length; draw(); }
  });
  document.addEventListener('keydown', key);
  document.body.appendChild(box);
}

// ───────── 메시지 메뉴 (공감 · 답글 · 복사 · 공지 · 수정 · 삭제) ─────────
function msgCanNotice(r) { return r && (!(r.kind === 'notice' || r.kind === 'lounge') || (S.user && S.user.role === 'ADMIN')); }
function msgMenu(ev, id, inThread) {
  if (ev) { ev.preventDefault(); ev.stopPropagation(); }
  msgCloseMenu();
  const m = msgFindMsg(id); const r = MSG.byId[MSG.cur];
  if (!m || m.kind === 'system' || m.deleted_at || !r) return;
  const mine = m.sender_id === msgMe();
  const admin = S.user && S.user.role === 'ADMIN';
  const items = [];
  if (!inThread) items.push(['reply', '답글 달기', `msgOpenThread(${m.parent_id && m.also_in_room ? m.parent_id : m.id})`]);
  if (String(m.body || '').trim()) items.push(['copy', '복사', `msgCopy(${m.id})`]);
  if (!inThread && msgCanNotice(r) && String(m.body || '').trim()) items.push(['notice', '공지로 등록', `msgSetNotice(${m.id})`]);
  if (mine && String(m.body || '').trim()) items.push(['edit', '수정', `msgStartEdit(${m.id}, ${inThread ? 'true' : 'false'})`]);
  if (mine || admin) items.push(['trash', '삭제', `msgDelete(${m.id})`, 'danger']);
  const reacts = MSG_REACTS.map(x => `<button type="button" aria-label="${x.label}" onclick="msgCloseMenu(); msgReact(${m.id}, '${x.k}')">${msgIc(x.k, 18)}</button>`).join('');
  const menu = document.createElement('div');
  menu.className = 'msg-menu' + (msgMobile() ? ' sheet' : '');
  menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', '메시지 메뉴');
  menu.innerHTML = `<div class="msg-menu-reacts">${reacts}</div>` + items.map(x => `<button type="button" role="menuitem" class="${x[3] || ''}" onclick="msgCloseMenu(); ${x[2]}">${msgIc(x[0], 16)}${x[1]}</button>`).join('') + (mine || admin ? `<p>${mine ? '수정 · 삭제는 내가 보낸 메시지만 돼요' : '관리자는 다른 사람 메시지를 삭제할 수 있어요'}</p>` : '');
  const bd = document.createElement('div'); bd.className = 'msg-menu-bd'; bd.onclick = msgCloseMenu;
  document.body.appendChild(bd); document.body.appendChild(menu);
  if (!msgMobile()) {
    const x = ev && ev.clientX != null && ev.clientX > 0 ? ev.clientX : (ev && ev.target ? ev.target.getBoundingClientRect().left : 100);
    const y = ev && ev.clientY != null && ev.clientY > 0 ? ev.clientY : (ev && ev.target ? ev.target.getBoundingClientRect().bottom : 100);
    const w = menu.offsetWidth, hgt = menu.offsetHeight;
    const lx = mine ? x - w - 6 : x + 6;
    menu.style.left = Math.max(8, Math.min(lx, window.innerWidth - w - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(y, window.innerHeight - hgt - 8)) + 'px';
  }
  const row = document.querySelector(`.msg-row[data-id="${id}"]`); if (row) row.classList.add('menu-on');
  const first = menu.querySelector('button'); if (first && !msgCoarse()) first.focus();
  MSG._menuKey = e => { if (e.key === 'Escape') msgCloseMenu(); };
  document.addEventListener('keydown', MSG._menuKey);
}
function msgCloseMenu() {
  document.querySelectorAll('.msg-menu, .msg-menu-bd').forEach(x => x.remove());
  document.querySelectorAll('.msg-row.menu-on').forEach(x => x.classList.remove('menu-on'));
  if (MSG._menuKey) { document.removeEventListener('keydown', MSG._menuKey); MSG._menuKey = null; }
}
// 오른쪽 클릭(PC) · 길게 누르기(모바일)
document.addEventListener('contextmenu', e => {
  const row = e.target.closest && e.target.closest('.msg-row');
  if (!row || e.target.closest('a')) return;
  const inThread = !!row.closest('#msgSide');
  msgMenu(e, Number(row.dataset.id), inThread);
});
(function () {
  let t = null, sx = 0, sy = 0;
  document.addEventListener('touchstart', e => {
    const row = e.target.closest && e.target.closest('.msg-row .msg-content');
    if (!row) return;
    const r = row.closest('.msg-row'); const tc = e.touches[0]; sx = tc.clientX; sy = tc.clientY;
    t = setTimeout(() => { t = null; msgMenu(null, Number(r.dataset.id), !!r.closest('#msgSide')); if (navigator.vibrate) try { navigator.vibrate(12); } catch (er) {} }, 480);
  }, { passive: true });
  const cancel = () => { if (t) { clearTimeout(t); t = null; } };
  document.addEventListener('touchmove', e => { const tc = e.touches[0]; if (Math.abs(tc.clientX - sx) > 8 || Math.abs(tc.clientY - sy) > 8) cancel(); }, { passive: true });
  document.addEventListener('touchend', cancel); document.addEventListener('touchcancel', cancel);
})();

async function msgCopy(id) {
  const m = msgFindMsg(id); if (!m) return;
  try { await navigator.clipboard.writeText(m.body || ''); toast('복사했어요'); }
  catch (e) { toast('복사하지 못했어요', true); }
}
async function msgReact(id, k) {
  const m = msgFindMsg(id); if (!m) return;
  const me = msgMe(); const r = Object.assign({}, m.reactions || {});
  const arr = [...(r[k] || [])]; const i = arr.indexOf(me);
  if (i >= 0) arr.splice(i, 1); else arr.push(me);
  if (arr.length) r[k] = arr; else delete r[k];
  m.reactions = r; msgRerender(m);
  const { data, error } = await sb.rpc('msg_react', { p_msg: id, p_emoji: k });
  if (error) { toast(msgErr(error, '공감하지 못했어요'), true); return; }
  if (data) { m.reactions = data; msgRerender(m); }
}
function msgRerender(m) {
  if (MSG.cur === m.room_id && MSG.msgs[m.room_id]) msgRenderTimeline({});
  if (MSG.thread && (m.id === MSG.thread || m.parent_id === MSG.thread)) msgRenderThread(false);
}
async function msgSetNotice(id) {
  const rid = MSG.cur;
  const { error } = await sb.rpc('msg_set_notice', { p_room: rid, p_msg: id });
  if (error) { toast(msgErr(error, '공지를 바꾸지 못했어요'), true); return; }
  const r = MSG.byId[rid]; if (r) r.notice_message_id = id;
  msgRenderNoticeBar();
  toast(id ? '공지로 등록했어요' : '공지를 내렸어요');
}
async function msgDelete(id) {
  const m = msgFindMsg(id); if (!m) return;
  const mine = m.sender_id === msgMe();
  if (!confirm(mine ? '이 메시지를 삭제할까요?\n모든 사람에게 "삭제된 메시지입니다"로 보여요.' : '관리자 권한으로 이 메시지를 삭제할까요?')) return;
  const paths = (m.files || []).map(f => f.path);
  const { data, error } = await sb.from('msg_messages').update({ deleted_at: new Date().toISOString() }).eq('id', id).select().single();
  if (error) { toast(msgErr(error, '삭제하지 못했어요'), true); return; }
  if (data) { msgUpsert(data); msgRerender(data); }
  if (mine && paths.length) { try { await sb.storage.from(MSG_BUCKET).remove(paths); } catch (e) {} }
  if (MSG.editing === id) msgCancelEdit();
}
function msgStartEdit(id, inThread) {
  const m = msgFindMsg(id); if (!m) return;
  if (inThread) {
    const nv = prompt('메시지 수정', m.body || '');
    if (nv == null) return;
    MSG.editing = id; msgSaveEdit(nv); return;
  }
  MSG.editing = id;
  const bar = document.getElementById('msgEditBar'); const ta = document.getElementById('msgInput'); const btn = document.getElementById('msgSendBtn');
  if (!bar || !ta) return;
  bar.hidden = false;
  bar.innerHTML = `${msgIc('edit', 16)}<span><b>메시지 수정 중</b> · ${esc(msgPreviewOf(m))}</span><button type="button" class="msg-ib xs" aria-label="수정 취소" onclick="msgCancelEdit()">${msgIc('close', 15)}</button>`;
  ta.value = m.body || ''; ta.dispatchEvent(new Event('input'));
  if (btn) btn.textContent = '수정';
  ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  msgRenderTimeline({});
}
function msgCancelEdit(silent) {
  const was = MSG.editing; MSG.editing = null;
  const bar = document.getElementById('msgEditBar'); const ta = document.getElementById('msgInput'); const btn = document.getElementById('msgSendBtn');
  if (bar) { bar.hidden = true; bar.innerHTML = ''; }
  if (btn) btn.textContent = '전송';
  if (was && ta && !silent) { ta.value = ''; ta.style.height = 'auto'; }
  if (was && !silent) msgRenderTimeline({});
}
async function msgSaveEdit(text) {
  const id = MSG.editing; const m = msgFindMsg(id);
  if (!m) { msgCancelEdit(); return; }
  if (!String(text || '').trim()) { toast('내용을 모두 지우려면 삭제를 눌러주세요', true); return; }
  if (text === m.body) { msgCancelEdit(); return; }
  const { data, error } = await sb.from('msg_messages').update({ body: text, mentions: msgMentionsIn(text, m.room_id) }).eq('id', id).select().single();
  if (error) { toast(msgErr(error, '수정하지 못했어요'), true); return; }
  msgUpsert(data);
  const ta = document.getElementById('msgInput'); if (ta) { ta.value = ''; ta.style.height = 'auto'; }
  msgCancelEdit(true);
  msgRerender(data);
  const r = MSG.byId[data.room_id]; if (r && r.last_message_id === data.id) { r.last_message_preview = msgPreviewOf(data); msgRenderList(); }
}

// ───────── 오른쪽 칸: 답글 · 방 정보 · 요약 ─────────
function msgSideOpen(kind) {
  const already = !!MSG.side;
  if (MSG.side === 'thread' && kind !== 'thread') { MSG.thread = null; MSG.threadMsgs = []; }
  MSG.side = kind;
  const s = document.getElementById('msgSide'); if (!s) return null;
  s.hidden = false; s.dataset.kind = kind;
  document.getElementById('msgApp').classList.add('with-side');
  if (msgMobile()) { if (!already) { try { history.pushState({ msg: MSG.cur, side: kind }, ''); } catch (e) {} } msgSetPane('side'); }
  return s;
}
function msgCloseSide(silent) {
  const s = document.getElementById('msgSide');
  const was = MSG.side;
  MSG.side = null; MSG.thread = null; MSG.threadMsgs = [];
  if (s) { s.hidden = true; s.innerHTML = ''; }
  const app = document.getElementById('msgApp'); if (app) app.classList.remove('with-side');
  if (!silent && was && msgMobile()) msgSetPane(MSG.cur != null ? 'room' : 'list');
}
function msgSideHead(title, sub) {
  return `<header class="msg-side-head"><button type="button" class="msg-ib msg-only-m" aria-label="뒤로" onclick="msgBack()">${msgIc('back', 22)}</button><div><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div><button type="button" class="msg-ib soft msg-only-pc" aria-label="닫기" onclick="msgCloseSide()">${msgIc('close', 16)}</button></header>`;
}
async function msgOpenThread(parentId) {
  const r = MSG.byId[MSG.cur]; if (!r) return;
  msgCancelEdit(true);
  const s = msgSideOpen('thread'); if (!s) return;
  MSG.thread = parentId;
  s.innerHTML = msgSideHead('답글', msgRoomName(r)) + `<div class="msg-thread" id="msgThread"><div class="msg-empty">불러오는 중…</div></div>` + (r.can_post ? msgComposerHtml(r, 'thread') : '');
  msgBindComposer('thread');
  const [p, c] = await Promise.all([
    sb.from('msg_messages').select('*').eq('id', parentId).maybeSingle(),
    sb.from('msg_messages').select('*').eq('parent_id', parentId).order('id', { ascending: true }).limit(500),
  ]);
  if (MSG.thread !== parentId) return;
  MSG.threadMsgs = [p.data, ...(c.data || [])].filter(Boolean).map(m => Object.assign(m, { id: Number(m.id), room_id: Number(m.room_id), parent_id: m.parent_id == null ? null : Number(m.parent_id) }));
  msgRenderThread(true);
  const ta = document.getElementById('msgInputT'); if (ta && !msgCoarse()) ta.focus();
}
function msgRenderThread(toBottom) {
  const el = document.getElementById('msgThread'); if (!el) return;
  const list = MSG.threadMsgs;
  if (!list.length) { el.innerHTML = '<div class="msg-empty">원글이 없어요</div>'; return; }
  const [p, ...rest] = list;
  el.innerHTML = msgRowHtml(p, null, null, MSG.cur, true) + `<div class="msg-thread-div"><span>답글 ${rest.length}</span></div>` + rest.map((m, i) => msgRowHtml(m, i === 0 ? p : rest[i - 1], rest[i + 1], MSG.cur, true)).join('');
  msgFetchUrls(list);
  if (toBottom) el.scrollTop = el.scrollHeight;
}
async function msgOpenInfo() {
  const r = MSG.byId[MSG.cur]; if (!r) return;
  const s = msgSideOpen('info'); if (!s) return;
  if (!MSG.members[r.id]) await msgLoadMembers(r.id);
  const mem = (MSG.members[r.id] || []).slice().sort((a, b) => (a.user_id === msgMe() ? -1 : b.user_id === msgMe() ? 1 : msgUser(a.user_id).name.localeCompare(msgUser(b.user_id).name)));
  const canLeave = r.kind === 'group' || r.kind === 'dm';
  const showMem = mem.slice(0, 30);
  s.innerHTML = msgSideHead('대화방 정보') + `<div class="msg-info">
    <section class="msg-info-top">${msgRoomIcon(r, 60)}<div><p class="t">${esc(msgRoomName(r))}</p><p class="s">${esc(msgRoomSub(r))}</p></div>${r.kind === 'group' ? `<button type="button" class="msg-ib soft" aria-label="대화방 이름 바꾸기" onclick="msgRename()">${msgIc('edit', 18)}</button>` : ''}</section>
    <div class="msg-info-acts">
      <button type="button" onclick="msgRoomSearchToggle(true)">${msgIc('search', 20)}대화 검색</button>
      <button type="button" aria-pressed="${r.muted ? 'true' : 'false'}" onclick="msgTogglePref('muted')">${msgIc(r.muted ? 'bell' : 'belloff', 20)}${r.muted ? '알림 켜기' : '알림 끄기'}</button>
      <button type="button" aria-pressed="${r.pinned ? 'true' : 'false'}" onclick="msgTogglePref('pinned')">${msgIc('pin', 20)}${r.pinned ? '고정 풀기' : '맨 위 고정'}</button>
    </div>
    <section class="msg-info-sec"><div class="msg-info-h"><h3>사진 · 파일</h3></div><div class="msg-media" id="msgMedia"><div class="msg-empty sm">불러오는 중…</div></div></section>
    <section class="msg-info-sec"><div class="msg-info-h"><h3>참여자 ${mem.length}</h3></div>
      ${r.kind === 'group' ? `<button type="button" class="msg-mem add" onclick="msgOpenNewChat('invite')"><span class="msg-av dashed" style="width:38px;height:38px;border-radius:13px">${msgIc('plus', 18)}</span><b>초대하기</b></button>` : ''}
      ${r.kind === 'dm' ? `<button type="button" class="msg-mem add" onclick="msgOpenNewChat('group', ${JSON.stringify((r.peer_ids || []).slice(0, 1)).replace(/"/g, '&quot;')})"><span class="msg-av dashed" style="width:38px;height:38px;border-radius:13px">${msgIc('plus', 18)}</span><b>사람 더해서 그룹 대화 만들기</b></button>` : ''}
      ${showMem.map(x => { const u = msgUser(x.user_id); const me = x.user_id === msgMe(); return `<div class="msg-mem">${msgAvatar(x.user_id, 38)}<span><b>${esc(u.name)}</b>${me ? ' <span class="msg-tag me">나</span>' : ''} <small>${esc([u.dept, u.position].filter(Boolean).join(' · '))}</small></span>${!me && r.kind !== 'dm' ? `<button type="button" class="msg-ib xs soft" aria-label="${esc(u.name)}에게 1:1 대화" title="1:1 대화" onclick="msgDmWith('${x.user_id}')">${msgIc('lounge', 15)}</button>` : ''}${r.created_by === x.user_id && r.kind === 'group' ? '<small class="msg-owner">만든 사람</small>' : ''}</div>`; }).join('')}
      ${mem.length > showMem.length ? `<p class="msg-more-n">외 ${mem.length - showMem.length}명</p>` : ''}
    </section>
    <div class="msg-info-foot">${canLeave ? `<button type="button" class="msg-leave" onclick="msgLeave()">${msgIc('leave', 18)}대화방 나가기</button>` : ''}<p>${canLeave ? (r.kind === 'dm' ? '1:1 대화에서 나가면 지난 대화가 내 화면에서 지워져요' : '나가면 이 대화방의 대화를 더 볼 수 없어요') : '전체공지 · 라운지 · 부서 채널은 나갈 수 없고 알림만 끌 수 있어요'}</p></div>
  </div>`;
  msgLoadMedia(r.id);
}
async function msgLoadMedia(roomId) {
  const { data } = await sb.from('msg_messages').select('id, files, created_at').eq('room_id', roomId).is('deleted_at', null).neq('files', '[]').order('id', { ascending: false }).limit(20);
  const el = document.getElementById('msgMedia'); if (!el) return;
  const items = [];
  (data || []).forEach(m => (m.files || []).forEach((f, i) => items.push({ m, f, i })));
  if (!items.length) { el.innerHTML = '<div class="msg-empty sm">주고받은 사진 · 파일이 없어요</div>'; return; }
  const imgs = items.filter(x => msgIsImage(x.f)).slice(0, 8), docs = items.filter(x => !msgIsImage(x.f)).slice(0, 5);
  el.innerHTML = (imgs.length ? `<div class="msg-media-grid">${imgs.map(x => `<button type="button" class="msg-img" aria-label="사진 크게 보기" onclick="msgMediaOpen(${x.m.id}, '${esc(x.f.path)}')"><img data-path="${esc(x.f.path)}" alt="${esc(x.f.name || '사진')}"></button>`).join('')}</div>` : '') +
    docs.map(x => { const ext = msgExt(x.f.name); const t = msgExtTone(ext); return `<div class="msg-file"><span class="msg-file-ic" style="background:${t[0]};color:${t[1]}">${esc(ext.slice(0, 4))}</span><span class="msg-file-t"><b>${esc(x.f.name || '파일')}</b><small>${msgSize(x.f.size)} · ${esc(msgListTime(x.m.created_at))}</small></span><button type="button" class="msg-ib xs soft" aria-label="저장" onclick="msgDownload('${esc(x.f.path)}', ${esc(JSON.stringify(x.f.name || 'file'))})">${msgIc('down', 16)}</button></div>`; }).join('');
  MSG._media = data || [];
  msgFetchUrls((data || []).map(m => ({ files: m.files })));
}
function msgMediaOpen(mid, path) {
  let m = msgFindMsg(mid);
  if (!m) { m = (MSG._media || []).find(x => Number(x.id) === mid); if (m) { m.id = Number(m.id); MSG._lbExtra = m; } }
  if (!m) return;
  const imgs = (m.files || []).filter(msgIsImage);
  msgLightbox(mid, Math.max(0, imgs.findIndex(f => f.path === path)));
}
async function msgTogglePref(k) {
  const r = MSG.byId[MSG.cur]; if (!r) return;
  const v = !r[k]; r[k] = v;
  const { error } = await sb.rpc('msg_set_pref', { p_room: r.id, p_muted: k === 'muted' ? v : null, p_pinned: k === 'pinned' ? v : null });
  if (error) { r[k] = !v; toast('설정을 바꾸지 못했어요', true); return; }
  toast(k === 'muted' ? (v ? '이 대화방 알림을 껐어요' : '이 대화방 알림을 켰어요') : (v ? '맨 위에 고정했어요' : '고정을 풀었어요'));
  msgRenderList(); msgRenderHeader(); msgUpdateBadge();
  if (MSG.side === 'info') msgOpenInfoRefresh();
}
function msgOpenInfoRefresh() { if (MSG.side === 'info') msgOpenInfo(); }
async function msgRename() {
  const r = MSG.byId[MSG.cur]; if (!r) return;
  const n = prompt('대화방 이름 (비우면 참여자 이름으로 보여요)', r.name || '');
  if (n == null) return;
  if (n.length > 50) { toast('대화방 이름은 50자까지 쓸 수 있어요', true); return; }
  const { error } = await sb.rpc('msg_rename', { p_room: r.id, p_name: n });
  if (error) { toast(msgErr(error, '이름을 바꾸지 못했어요'), true); return; }
  r.name = n.trim() || null;
  msgRenderHeader(); msgRenderList(); msgOpenInfoRefresh();
}
async function msgLeave() {
  const r = MSG.byId[MSG.cur]; if (!r) return;
  const msg = r.kind === 'dm' ? `${msgRoomName(r)} 님과의 대화방에서 나갈까요?\n지난 대화가 내 화면에서 지워져요.` : `'${msgRoomName(r)}' 대화방에서 나갈까요?\n나가면 대화를 더 볼 수 없어요.`;
  if (!confirm(msg)) return;
  const { error } = await sb.rpc('msg_leave', { p_room: r.id });
  if (error) { toast(msgErr(error, '나가지 못했어요'), true); return; }
  delete MSG.msgs[r.id];
  MSG.rooms = MSG.rooms.filter(x => x.id !== r.id); delete MSG.byId[r.id];
  msgCloseRoom(); msgUpdateBadge();
  toast('대화방에서 나왔어요');
}
async function msgDmWith(uid) {
  const { data, error } = await sb.rpc('msg_open_dm', { p_other: uid });
  if (error) { toast(msgErr(error, '대화를 열지 못했어요'), true); return; }
  await msgLoadRooms();
  msgOpenRoom(Number(data));
}

// 대화방 안 검색
function msgRoomSearchToggle(force) {
  if (force && msgMobile() && MSG.side) msgCloseSide();
  else if (force && MSG.side === 'info') msgCloseSide();
  const box = document.getElementById('msgRoomSearch'); if (!box) return;
  const open = force === true ? true : box.hidden;
  box.hidden = !open;
  if (!open) { box.innerHTML = ''; return; }
  box.innerHTML = `<label>${msgIc('search', 16)}<span class="sr-only">이 대화방에서 찾기</span><input id="msgRoomQ" type="search" placeholder="이 대화방에서 찾기" autocomplete="off"></label><button type="button" class="msg-ib xs" aria-label="검색 닫기" onclick="msgRoomSearchToggle(false)">${msgIc('close', 15)}</button><div class="msg-rs-res" id="msgRoomRes"></div>`;
  const inp = document.getElementById('msgRoomQ');
  let t = null;
  inp.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(async () => {
      const q = inp.value.trim(); const res = document.getElementById('msgRoomRes'); if (!res) return;
      if (q.length < 2) { res.innerHTML = ''; return; }
      const rows = await msgSearchMessages(q, MSG.cur);
      res.innerHTML = rows.length ? rows.map(m => `<button type="button" onclick="msgRoomSearchToggle(false); msgJumpTo(${m.id})">${msgAvatar(m.sender_id, 26)}<span><b>${esc(msgUser(m.sender_id).name)}</b> ${esc(String(m.body).slice(0, 60))}</span><small>${esc(msgListTime(m.created_at))}</small></button>`).join('') : '<p class="msg-empty sm">찾는 메시지가 없어요</p>';
    }, 300);
  });
  setTimeout(() => inp.focus(), 30);
}

// AI 요약 (28-ai.js 가 있으면)
function msgAiSummary() {
  if (typeof aiSummarizeRoom === 'function') aiSummarizeRoom(MSG.cur);
  else toast('SCV AI가 아직 연결되지 않았어요', true);
}

// ───────── 새 대화 · 초대 ─────────
function msgOpenNewChat(mode, preset) {
  mode = mode || 'new';
  const inviting = mode === 'invite';
  const r = MSG.byId[MSG.cur];
  const already = inviting && r ? new Set((MSG.members[r.id] || []).map(x => x.user_id)) : new Set();
  const st = { type: mode === 'group' ? 'group' : 'dm', sel: new Set(preset || []), q: '' };
  if (inviting) st.type = 'group';
  const bd = document.createElement('div');
  bd.className = 'modal-backdrop show msg-modal-bd';
  bd.innerHTML = `<div class="modal msg-newchat" role="dialog" aria-label="${inviting ? '초대하기' : '새 대화'}">
    <div class="modal-header"><div class="modal-title">${inviting ? '대화 상대 초대' : '새 대화'}</div><button type="button" class="modal-close" aria-label="닫기" data-a="x">✕</button></div>
    <div class="modal-body">
      ${inviting ? '' : `<div class="msg-seg" role="tablist" aria-label="대화 종류"><button type="button" role="tab" data-t="dm">1:1 대화</button><button type="button" role="tab" data-t="group">그룹 대화</button></div>`}
      <label class="msg-field" data-g="1"><span>대화방 이름 <small>(비워두면 참여자 이름으로 보여요)</small></span><input type="text" maxlength="50" data-k="name" placeholder="예) 12월 송년회 준비"></label>
      <div class="msg-chips" data-g="1"></div>
      <label class="msg-findp">${msgIc('search', 16)}<span class="sr-only">사람 찾기</span><input type="search" data-k="q" placeholder="이름 · 부서로 찾기" autocomplete="off"></label>
      <div class="msg-people" role="list"></div>
    </div>
    <div class="modal-footer"><span class="msg-nc-note">${inviting ? '초대된 사람은 초대 뒤의 대화부터 볼 수 있어요' : '만든 뒤에도 초대 · 나가기 · 이름 바꾸기가 돼요'}</span><button type="button" class="btn btn-secondary" data-a="x">취소</button><button type="button" class="btn btn-primary" data-a="go">대화 시작</button></div>
  </div>`;
  document.body.appendChild(bd);
  const $ = s => bd.querySelector(s);
  const people = () => (typeof EMPLOYEES !== 'undefined' ? EMPLOYEES : []).filter(e => e.uid !== msgMe() && !already.has(e.uid));
  const draw = () => {
    bd.querySelectorAll('.msg-seg button').forEach(b => { const on = b.dataset.t === st.type; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    bd.querySelectorAll('[data-g]').forEach(x => { x.hidden = st.type !== 'group'; });
    if (st.type === 'dm' && st.sel.size > 1) st.sel = new Set([...st.sel].slice(-1));
    $('.msg-chips').innerHTML = [...st.sel].map(u => `<button type="button" data-rm="${u}" aria-label="${esc(msgUser(u).name)} 빼기">${esc(msgUser(u).name)} ${msgIc('close', 12)}</button>`).join('') || '<small>아래에서 사람을 골라주세요</small>';
    const q = st.q.trim().toLowerCase();
    const list = people().filter(e => !q || (e.name || '').toLowerCase().includes(q) || (e.dept || '').toLowerCase().includes(q) || (e.position || '').toLowerCase().includes(q));
    const depts = (typeof getAllDepts === 'function' ? getAllDepts() : [...new Set(list.map(e => e.dept))]);
    const byDept = {};
    list.forEach(e => { (byDept[e.dept || '기타'] = byDept[e.dept || '기타'] || []).push(e); });
    const order = [...depts.filter(d => byDept[d]), ...Object.keys(byDept).filter(d => !depts.includes(d))];
    $('.msg-people').innerHTML = order.map(d => `<p class="msg-pd">${esc(d)}</p>` + byDept[d].map(e => `<label class="msg-prow" role="listitem"><input type="${st.type === 'dm' ? 'radio' : 'checkbox'}" name="msgpick" value="${e.uid}" ${st.sel.has(e.uid) ? 'checked' : ''}>${msgAvatar(e.uid, 36)}<span><b>${esc(e.name)}</b> <small>${esc(e.position || '')}${MSG.onLeave.has(e.uid) ? ' · 휴가 중' : ''}</small></span></label>`).join('')).join('') || '<p class="msg-empty sm">찾는 사람이 없어요</p>';
    const go = $('[data-a="go"]');
    const n = st.sel.size;
    go.disabled = n === 0;
    go.textContent = inviting ? (n ? `${n}명 초대` : '초대') : st.type === 'dm' ? '대화 시작' : (n ? `대화 시작 (${n + 1}명)` : '대화 시작');
  };
  const close = () => { bd.remove(); document.removeEventListener('keydown', key); };
  const key = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', key);
  bd.addEventListener('click', async e => {
    if (e.target === bd) { close(); return; }
    const t = e.target.closest('[data-t]'); if (t) { st.type = t.dataset.t; draw(); return; }
    const rm = e.target.closest('[data-rm]'); if (rm) { st.sel.delete(rm.dataset.rm); draw(); return; }
    const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'x') { close(); return; }
    if (a.dataset.a === 'go') {
      a.disabled = true;
      const ids = [...st.sel];
      let roomId = null, error = null;
      if (inviting) { ({ error } = await sb.rpc('msg_invite', { p_room: MSG.cur, p_users: ids })); roomId = MSG.cur; }
      else if (st.type === 'dm') { const res = await sb.rpc('msg_open_dm', { p_other: ids[0] }); error = res.error; roomId = res.data; }
      else { const res = await sb.rpc('msg_create_group', { p_name: ($('[data-k="name"]').value || '').trim(), p_members: ids }); error = res.error; roomId = res.data; }
      if (error) { a.disabled = false; toast(msgErr(error, '대화를 만들지 못했어요'), true); return; }
      close();
      await msgLoadRooms();
      if (inviting) { await msgLoadMembers(MSG.cur); await msgCatchUp(MSG.cur); msgRenderHeader(); toast('초대했어요'); if (MSG.side === 'info') msgOpenInfoRefresh(); }
      else msgOpenRoom(Number(roomId));
    }
  });
  bd.addEventListener('change', e => {
    const i = e.target; if (i.name !== 'msgpick') return;
    if (st.type === 'dm') st.sel = new Set([i.value]);
    else if (i.checked) st.sel.add(i.value); else st.sel.delete(i.value);
    draw();
  });
  $('[data-k="q"]').addEventListener('input', e => { st.q = e.target.value; draw(); });
  draw();
  setTimeout(() => { const q = $('[data-k="q"]'); if (q && !msgCoarse()) q.focus(); }, 50);
}

// ───────── 업무 알림 방 (알림 목록을 카드로) ─────────
function msgAlertKind(n) {
  const l = String(n.link || ''), t = String(n.type || '');
  if (t === 'approval_request') return ['결재 요청', 'req'];
  if (t === 'approval_result' || /결재.*(승인|반려|완료)/.test(n.title || '')) return ['결재 결과', 'done'];
  if (/^(raise|punk):/.test(l) || t.startsWith('field_')) return [t === 'field_remind' ? '마감 알림' : '현장', 'field'];
  if (t === 'notice' || t === 'broadcast') return ['공지', 'notice'];
  if (/reminder/.test(t)) return ['마감 알림', 'due'];
  return ['알림', 'etc'];
}
function msgRenderAlerts(el) {
  const notes = (typeof NOTIFICATIONS !== 'undefined' ? NOTIFICATIONS : []).slice().reverse();
  const unread = notes.filter(n => !n.read_at).length;
  el.innerHTML = `<header class="msg-room-head"><button type="button" class="msg-ib msg-only-m" aria-label="대화 목록으로" onclick="msgBack()">${msgIc('back', 22)}</button>${msgRoomIcon({ kind: 'alerts' }, 40)}<div class="msg-room-title"><h2>업무 알림</h2><p>결재 · 현장 · 마감 알림이 여기로 모여요</p></div>${unread ? `<button type="button" class="msg-pill" onclick="msgAlertsReadAll()">모두 읽음</button>` : ''}</header>
    <div class="msg-tl-wrap"><div class="msg-tl alerts" id="msgAlertTl">${notes.length ? '' : '<div class="msg-empty">아직 받은 알림이 없어요</div>'}${notes.map((n, i) => {
      const prev = notes[i - 1]; const k = msgAlertKind(n);
      return (!prev || msgDayKey(prev.created_at) !== msgDayKey(n.created_at) ? `<div class="msg-day"><span>${esc(msgDayLabel(n.created_at))}</span></div>` : '') +
        `<div class="msg-alert-row"><article class="msg-alert${n.read_at ? '' : ' new'}"><span class="msg-akind ${k[1]}">${esc(k[0])}</span><p class="t">${esc(n.title || '')}</p>${n.message ? `<p class="m">${esc(n.message)}</p>` : ''}${n.link ? `<button type="button" class="msg-abtn" onclick="msgAlertOpen(${n.id})">${k[1] === 'req' ? '결재하러 가기' : '열어보기'}</button>` : (n.read_at ? '' : `<button type="button" class="msg-abtn" onclick="msgAlertOpen(${n.id})">읽음</button>`)}</article><span class="msg-meta"><span>${msgClock(n.created_at)}</span></span></div>`;
    }).join('')}</div></div>
    <div class="msg-composer locked">${msgIc('lock', 16)}<span>알림 전용 방이라 메시지를 보낼 수 없어요</span></div>`;
  const tl = document.getElementById('msgAlertTl'); if (tl) tl.scrollTop = tl.scrollHeight;
}
async function msgAlertOpen(id) {
  if (typeof onNotificationClick === 'function') await onNotificationClick(id);
  msgRenderList();
  if (MSG.cur === 'alerts' && S.view === 'chat') msgRenderAlerts(document.getElementById('msgRoom'));
}
async function msgAlertsReadAll() {
  if (typeof markAllNotificationsRead === 'function') await markAllNotificationsRead();
  msgRenderList();
  if (MSG.cur === 'alerts') msgRenderAlerts(document.getElementById('msgRoom'));
}

// ───────── 실시간 ─────────
function msgSubscribe() {
  if (MSG.chan) return;
  try {
    MSG.chan = sb.channel('msg-live')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'msg_messages' }, p => msgOnInsert(p.new))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'msg_messages' }, p => msgOnUpdate(p.new))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'msg_members' }, p => msgOnMember(p))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'msg_rooms' }, p => msgOnRoom(p.new))
      .subscribe(status => {
        MSG.realtimeOk = status === 'SUBSCRIBED';
        if (status === 'SUBSCRIBED') { if (MSG.poll) { clearInterval(MSG.poll); MSG.poll = null; } }
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') msgStartPoll();
      });
  } catch (e) { msgStartPoll(); }
}
function msgStartPoll() {
  if (MSG.poll) return;
  MSG.poll = setInterval(() => {
    if (document.hidden || !S.user) return;
    msgLoadRooms();
    if (typeof MSG.cur === 'number') msgCatchUp(MSG.cur);
  }, 12000);
}
function msgOnInsert(m) {
  if (!m || !S.user) return;
  m.id = Number(m.id); m.room_id = Number(m.room_id);
  if (m.parent_id != null) m.parent_id = Number(m.parent_id);
  const r = MSG.byId[m.room_id];
  if (!r) { msgScheduleList(); return; }
  const inTl = m.parent_id == null || m.also_in_room;
  const already = (MSG.msgs[m.room_id] || []).some(x => x.id === m.id) || MSG.threadMsgs.some(x => x.id === m.id);
  msgUpsert(m);
  if (inTl && !already) {
    r.last_message_id = m.id; r.last_message_at = m.created_at; r.last_sender_id = m.sender_id;
    r.last_message_preview = m.kind === 'system' ? String(m.body || '').slice(0, 80) : msgPreviewOf(m);
    const viewing = S.view === 'chat' && MSG.cur === m.room_id && !document.hidden && msgNearBottom();
    if (m.kind === 'text' && m.sender_id !== msgMe() && !viewing) {
      r.unread = (r.unread || 0) + 1;
      if (S.view !== 'chat' && (!r.muted || (m.mentions || []).includes(msgMe()))) {
        toast(`💬 ${msgRoomName(r)} · ${msgUser(m.sender_id).name}: ${msgPreviewOf(m).slice(0, 40)}`);
      }
    }
    if (r._typing) { r._typing = null; }
    const mem = (MSG.members[m.room_id] || []).find(x => x.user_id === m.sender_id);
    if (mem) mem.last_read_id = Math.max(mem.last_read_id, m.id);
  }
  if (MSG.cur === m.room_id && inTl) { msgRenderTimeline({}); msgMarkReadSoon(); msgClearTyping(m.sender_id); }
  if (MSG.thread && m.parent_id === MSG.thread) msgRenderThread(true);
  msgRenderList(); msgUpdateBadge();
}
function msgOnUpdate(m) {
  if (!m) return;
  m.id = Number(m.id); m.room_id = Number(m.room_id);
  if (m.parent_id != null) m.parent_id = Number(m.parent_id);
  const known = (MSG.msgs[m.room_id] || []).some(x => x.id === m.id) || MSG.threadMsgs.some(x => x.id === m.id);
  if (!known) return;
  msgUpsert(m);
  msgRerender(m);
  const r = MSG.byId[m.room_id];
  if (r && r.last_message_id === m.id) { r.last_message_preview = msgPreviewOf(m); msgRenderList(); }
}
let _msgMemT = null;
function msgOnMember(p) {
  const me = msgMe();
  const n = p.new || {}, o = p.old || {};
  const rid = Number(n.room_id || o.room_id); const uid = n.user_id || o.user_id;
  if (p.eventType === 'INSERT') {
    if (uid === me) { msgScheduleList(); return; }
    if (MSG.members[rid] && !MSG.members[rid].some(x => x.user_id === uid)) MSG.members[rid].push({ user_id: uid, last_read_id: Number(n.last_read_id) || 0, cleared_before_id: Number(n.cleared_before_id) || 0, joined_at: n.joined_at });
    if (MSG.byId[rid]) MSG.byId[rid].member_count = (MSG.byId[rid].member_count || 0) + 1;
  } else if (p.eventType === 'DELETE') {
    if (uid === me) { msgScheduleList(); return; }
    if (MSG.members[rid]) MSG.members[rid] = MSG.members[rid].filter(x => x.user_id !== uid);
    if (MSG.byId[rid]) MSG.byId[rid].member_count = Math.max(0, (MSG.byId[rid].member_count || 1) - 1);
  } else if (p.eventType === 'UPDATE') {
    if (uid === me) {
      const r = MSG.byId[rid];
      if (!r || n.hidden || r.muted !== n.muted || r.pinned !== n.pinned) msgScheduleList();
      else if (r && Number(n.last_read_id) >= (r.last_message_id || 0) && r.unread) { r.unread = 0; msgRenderList(); msgUpdateBadge(); }
    }
    const mem = (MSG.members[rid] || []).find(x => x.user_id === uid);
    if (mem) { mem.last_read_id = Number(n.last_read_id) || mem.last_read_id; mem.cleared_before_id = Number(n.cleared_before_id) || 0; }
  }
  if (MSG.cur === rid) { clearTimeout(_msgMemT); _msgMemT = setTimeout(() => msgRenderTimeline({}), 250); }
}
function msgOnRoom(n) {
  if (!n) return;
  const r = MSG.byId[Number(n.id)];
  if (!r) return;
  ['name', 'last_message_id', 'last_message_at', 'last_message_preview', 'last_sender_id', 'notice_message_id'].forEach(k => { if (k in n) r[k] = n[k]; });
  if (r.last_message_id != null) r.last_message_id = Number(r.last_message_id);
  msgRenderList();
  if (MSG.cur === r.id) msgRenderHeader();
}

// 입력 중 표시 (대화방을 연 사람끼리만)
function msgJoinTyping(id) {
  msgLeaveTyping();
  try {
    MSG.typingChan = sb.channel('msg-typing-' + id).on('broadcast', { event: 't' }, p => {
      const d = p.payload || {}; if (!d.u || d.u === msgMe()) return;
      MSG.typing[d.u] = Date.now();
      msgShowTyping();
    }).subscribe();
  } catch (e) {}
}
function msgLeaveTyping() {
  if (MSG.typingChan) { try { sb.removeChannel(MSG.typingChan); } catch (e) {} MSG.typingChan = null; }
  MSG.typing = {};
  msgShowTyping();
}
let _msgTypeSent = 0;
function msgSendTyping() {
  if (!MSG.typingChan || Date.now() - _msgTypeSent < 2500) return;
  _msgTypeSent = Date.now();
  try { MSG.typingChan.send({ type: 'broadcast', event: 't', payload: { u: msgMe() } }); } catch (e) {}
}
function msgClearTyping(u) { delete MSG.typing[u]; msgShowTyping(); }
function msgShowTyping() {
  const el = document.getElementById('msgTyping'); if (!el) return;
  const now = Date.now();
  const who = Object.keys(MSG.typing).filter(u => now - MSG.typing[u] < 5000).map(u => msgUser(u).name);
  el.textContent = who.length ? `${who.slice(0, 2).join(', ')}${who.length > 2 ? ` 외 ${who.length - 2}명` : ''} 님이 입력 중…` : '';
  if (who.length) { clearTimeout(MSG._typeT); MSG._typeT = setTimeout(msgShowTyping, 5200); }
}

// ───────── 바깥과 연결 ─────────
// navigate('chat:12') → 메신저 열고 12번 대화방 (푸시 알림 · 다른 화면에서 이동)
(function () {
  const orig = navigate;
  navigate = function (view) {
    if (typeof view === 'string' && /^chat:(\d+|ai|alerts)$/.test(view)) {
      const id = view.slice(5);
      orig('chat');
      msgOpenRoom(/^\d+$/.test(id) ? Number(id) : id);
      return;
    }
    document.body.classList.toggle('view-chat', view === 'chat');
    if (view !== 'chat') document.body.classList.remove('msg-full');
    return orig(view);
  };
})();
// 화면 크기가 바뀌면 (가로 ↔ 세로) 칸 다시 맞춤
window.addEventListener('resize', () => {
  const app = document.getElementById('msgApp'); if (!app) return;
  document.body.classList.toggle('msg-full', msgMobile() && app.dataset.pane !== 'list' && S.view === 'chat');
});

(function () {
  const orig = updateNotifBadge;
  updateNotifBadge = function () {
    orig();
    if (!MSG.inited) return;
    msgRenderList();
    if (MSG.cur === 'alerts' && S.view === 'chat' && !document.querySelector('.msg-menu')) {
      const tl = document.getElementById('msgAlertTl');
      const atBottom = !tl || tl.scrollHeight - tl.scrollTop - tl.clientHeight < 80;
      if (atBottom) msgRenderAlerts(document.getElementById('msgRoom'));
    }
  };
})();
