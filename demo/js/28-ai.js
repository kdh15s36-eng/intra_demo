// SCV NET v2 · 28-ai — v2.0 SCV AI (Claude API) — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// 메신저 안의 'SCV AI' 대화방 + 대화방 'AI 요약'
// 서버: supabase/functions/scv-ai (Claude API 키는 서버에만 · 질문한 사람 권한으로 조회)

const AI = { loaded: false, msgs: [], busy: false, err: null, usage: null };
const AI_SUGGEST = [
  '내 연차 며칠 남았어?',
  '이번 주 내 스케줄 알려줘',
  '나한테 온 결재 뭐 있어?',
  '최근 공지 요약해줘',
  '오늘 휴가인 사람 누구야?',
  '펑크율 마감 언제야?',
  '연말 대청소 공지 초안 써줘',
];
const AI_TOOL_LABEL = {
  get_my_leave: '연차', get_my_schedule: '스케줄', get_company_events: '회사 일정', list_my_approvals: '결재',
  search_notices: '공지', find_employee: '직원 정보', get_my_attendance: '출퇴근', get_my_expenses: '지출',
  get_field_reports: '현장 보고', get_leave_calendar: '휴가 일정', search_messages: '메신저', get_holidays: '공휴일',
};

function aiInit() { aiLoad(); }
async function aiLoad() {
  if (!S.user) return;
  const { data, error } = await sb.from('ai_messages').select('id, role, content, meta, created_at').eq('user_id', S.user.uid).order('id', { ascending: false }).limit(40);
  if (error) { AI.err = error; AI.loaded = true; return; }
  AI.msgs = (data || []).reverse();
  AI.loaded = true;
  if (typeof msgRenderList === 'function') msgRenderList();
  if (MSG.cur === 'ai' && S.view === 'chat') aiRenderTimeline(true);
}
function aiPreview() {
  const last = AI.msgs[AI.msgs.length - 1];
  if (!last) return '무엇이든 물어보세요 · 연차 · 결재 · 공지 · 초안 쓰기';
  return String(last.content || '').replace(/[#*`>_-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
}

// 안전한 짧은 마크다운 (굵게 · 목록 · 제목 · 코드 · 링크)
function aiMd(src) {
  const lines = String(src || '').replace(/\r/g, '').split('\n');
  let out = '', list = null;
  const inline = t => esc(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, a, u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${a}</a>`);
  const close = () => { if (list) { out += `</${list}>`; list = null; } };
  lines.forEach(raw => {
    const l = raw.trimEnd();
    let m;
    if ((m = l.match(/^\s*[-*•]\s+(.*)$/))) { if (list !== 'ul') { close(); out += '<ul>'; list = 'ul'; } out += `<li>${inline(m[1])}</li>`; return; }
    if ((m = l.match(/^\s*(\d+)[.)]\s+(.*)$/))) { if (list !== 'ol') { close(); out += '<ol>'; list = 'ol'; } out += `<li>${inline(m[2])}</li>`; return; }
    close();
    if ((m = l.match(/^#{1,4}\s+(.*)$/))) { out += `<p class="h">${inline(m[1])}</p>`; return; }
    if (!l.trim()) { out += '<div class="sp"></div>'; return; }
    out += `<p>${inline(l)}</p>`;
  });
  close();
  return out;
}

function aiRenderRoom(el) {
  el.innerHTML = `
    <header class="msg-room-head"><button type="button" class="msg-ib msg-only-m" aria-label="대화 목록으로" onclick="msgBack()">${msgIc('back', 22)}</button>${msgRoomIcon({ kind: 'ai' }, 40)}
      <div class="msg-room-title"><h2>SCV AI</h2><p>회사 자료를 내 권한 안에서 찾아서 답해요</p></div>
      <button type="button" class="msg-pill" onclick="aiClear()">대화 지우기</button></header>
    <div class="msg-tl-wrap"><div class="msg-tl ai-tl" id="aiTimeline" role="log" aria-live="polite"></div></div>
    <div class="msg-composer" id="aiComposer">
      <div class="ai-chips" id="aiChips"></div>
      <div class="msg-comp-row">
        <label class="msg-input"><span class="sr-only">SCV AI에게 질문</span><textarea id="aiInput" rows="1" placeholder="SCV AI에게 물어보기"></textarea></label>
        <button type="button" class="msg-send" id="aiSendBtn" onclick="aiSend()">보내기</button>
      </div>
      <p class="msg-hint ai-hint">AI 답변은 틀릴 수 있어요. 중요한 내용은 원래 화면에서 한 번 더 확인하세요.</p>
    </div>`;
  const ta = document.getElementById('aiInput');
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 150) + 'px'; });
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && !msgCoarse()) { e.preventDefault(); aiSend(); } });
  if (!AI.loaded) aiLoad();
  aiRenderTimeline(true);
  if (!msgCoarse()) ta.focus();
}
function aiRenderTimeline(toBottom) {
  const tl = document.getElementById('aiTimeline'); if (!tl) return;
  let h = '';
  if (!AI.msgs.length) {
    h += `<div class="ai-intro">${msgRoomIcon({ kind: 'ai' }, 56)}<p class="t">안녕하세요, SCV AI예요</p>
      <p class="s">내 연차 · 스케줄 · 결재 · 공지 · 직원 연락처 · 현장 보고처럼 <b>내가 볼 수 있는 자료</b>를 찾아서 답해요. 공지나 메시지 초안도 써 드려요.</p>
      <ul><li>다른 사람의 개인 자료는 내 권한으로 볼 수 있는 만큼만 답해요</li><li>결재 승인 · 글 올리기 같은 일은 하지 않아요. 초안만 만들어요</li></ul></div>`;
  }
  AI.msgs.forEach((m, i) => {
    const prev = AI.msgs[i - 1];
    if (!prev || msgDayKey(prev.created_at) !== msgDayKey(m.created_at)) h += `<div class="msg-day"><span>${esc(msgDayLabel(m.created_at))}</span></div>`;
    if (m.role === 'user') {
      h += `<div class="msg-row mine first"><div class="msg-stack"><div class="msg-line"><span class="msg-meta"><span>${msgClock(m.created_at)}</span></span><div class="msg-content"><div class="msg-bubble">${esc(m.content)}</div></div></div></div></div>`;
    } else {
      const tools = ((m.meta && m.meta.tools) || []).map(t => AI_TOOL_LABEL[t] || t);
      const uniq = [...new Set(tools)];
      h += `<div class="msg-row first ai-row${m.error ? ' err' : ''}">${msgRoomIcon({ kind: 'ai' }, 38)}<div class="msg-stack"><span class="msg-name">SCV AI</span><div class="msg-line"><div class="msg-content"><div class="msg-bubble ai-md">${aiMd(m.content)}${uniq.length ? `<p class="ai-src">${msgIc('search', 12)}찾아본 자료: ${esc(uniq.join(' · '))}</p>` : ''}</div></div><span class="msg-meta"><span>${msgClock(m.created_at)}</span></span><button type="button" class="msg-more" aria-label="답변 복사" title="복사" onclick="aiCopy(${i})">${msgIc('copy', 15)}</button></div></div></div>`;
    }
  });
  if (AI.busy) h += `<div class="msg-row first ai-row">${msgRoomIcon({ kind: 'ai' }, 38)}<div class="msg-stack"><span class="msg-name">SCV AI</span><div class="msg-bubble ai-wait" aria-label="답을 찾는 중"><i></i><i></i><i></i><span>${esc(AI.busyText || '자료를 찾는 중…')}</span></div></div></div>`;
  tl.innerHTML = h;
  const chips = document.getElementById('aiChips');
  if (chips) chips.innerHTML = AI.busy ? '' : AI_SUGGEST.map(q => `<button type="button" onclick="aiAsk(this.textContent)">${esc(q)}</button>`).join('');
  if (toBottom !== false) tl.scrollTop = tl.scrollHeight;
}
function aiAsk(q) { const ta = document.getElementById('aiInput'); if (ta) ta.value = q; aiSend(); }
async function aiCopy(i) {
  const m = AI.msgs[i]; if (!m) return;
  try { await navigator.clipboard.writeText(m.content || ''); toast('답변을 복사했어요'); } catch (e) { toast('복사하지 못했어요', true); }
}
async function aiErrText(error, data) {
  if (data && data.error) return data.error;
  try {
    if (error && error.context && typeof error.context.json === 'function') {
      const j = await error.context.json();
      if (j && j.error) return j.error;
    }
  } catch (e) {}
  const name = error && (error.name || '');
  if (/FetchError|RelayError/.test(name) || /Failed to send|not found|404/i.test(String(error && error.message))) return 'SCV AI가 아직 연결되지 않았어요. 관리자에게 AI 설정을 요청해 주세요.';
  return 'SCV AI가 답하지 못했어요. 잠시 뒤 다시 해 주세요.';
}
async function aiSend() {
  const ta = document.getElementById('aiInput');
  if (!ta || AI.busy) return;
  const text = ta.value.trim();
  if (!text) return;
  if (text.length > 2000) { toast('질문은 2,000자까지 쓸 수 있어요', true); return; }
  ta.value = ''; ta.style.height = 'auto';
  AI.msgs.push({ role: 'user', content: text, created_at: new Date().toISOString() });
  AI.busy = true; AI.busyText = '자료를 찾는 중…';
  aiRenderTimeline(true);
  const slow = setTimeout(() => { AI.busyText = '조금만 기다려 주세요. 여러 자료를 보고 있어요…'; aiRenderTimeline(); }, 7000);
  let reply, meta = {}, isErr = false;
  try {
    const { data, error } = await sb.functions.invoke('scv-ai', { body: { mode: 'chat', message: text } });
    if (error || !data || data.error) { reply = await aiErrText(error, data); isErr = true; }
    else { reply = data.reply; meta = { tools: data.tools || [] }; AI.usage = data.usage || null; }
  } catch (e) { reply = await aiErrText(e); isErr = true; }
  clearTimeout(slow);
  AI.busy = false;
  AI.msgs.push({ role: 'assistant', content: reply || '답을 만들지 못했어요.', meta, error: isErr, created_at: new Date().toISOString() });
  if (MSG.cur === 'ai') aiRenderTimeline(true);
  if (typeof msgRenderList === 'function') msgRenderList();
}
async function aiClear() {
  if (!AI.msgs.length) return;
  if (!confirm('SCV AI와 나눈 대화를 모두 지울까요?')) return;
  const { error } = await sb.from('ai_messages').delete().eq('user_id', S.user.uid);
  if (error) { toast('지우지 못했어요', true); return; }
  AI.msgs = [];
  aiRenderTimeline(true);
  if (typeof msgRenderList === 'function') msgRenderList();
  toast('대화를 지웠어요');
}

// 대화방 AI 요약 (오른쪽 칸)
async function aiSummarizeRoom(roomId) {
  if (typeof roomId !== 'number') return;
  const r = MSG.byId[roomId];
  const s = msgSideOpen('summary'); if (!s) return;
  const draw = (body) => { s.innerHTML = msgSideHead('AI 요약', r ? msgRoomName(r) : '') + `<div class="ai-sum">${body}</div>`; };
  draw(`<div class="msg-bubble ai-wait"><i></i><i></i><i></i><span>최근 대화를 읽는 중…</span></div>`);
  let txt, ok = false;
  try {
    const { data, error } = await sb.functions.invoke('scv-ai', { body: { mode: 'summarize', room_id: roomId } });
    if (error || !data || data.error) txt = await aiErrText(error, data);
    else { txt = data.reply; ok = true; }
  } catch (e) { txt = await aiErrText(e); }
  if (MSG.side !== 'summary' || MSG.cur !== roomId) return;
  AI.lastSummary = txt;
  draw(`<div class="ai-md ai-sum-card">${aiMd(txt)}</div>${ok ? `<div class="ai-sum-acts"><button type="button" class="msg-pill" onclick="aiCopySummary()">${msgIc('copy', 14)} 복사</button><button type="button" class="msg-pill" onclick="aiSummarizeRoom(${roomId})">다시 요약</button></div><p class="ai-sum-note">이 대화방의 최근 메시지(최대 200개)를 내 권한으로 읽어 요약했어요. 요약은 저장되지 않아요.</p>` : ''}`);
}
async function aiCopySummary() {
  try { await navigator.clipboard.writeText(AI.lastSummary || ''); toast('요약을 복사했어요'); } catch (e) { toast('복사하지 못했어요', true); }
}
