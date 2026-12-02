// SCV NET v2 · 04-clock-home — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 시계 ==============
function tickClock() {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const t = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const el = document.getElementById('liveTime');
  if (el) el.textContent = t;
  const days = ['일','월','화','수','목','금','토'];
  const d = `${now.getFullYear()}년 ${now.getMonth()+1}월 ${now.getDate()}일 ${days[now.getDay()]}요일`;
  const dt = document.getElementById('liveDate');
  if (dt) dt.textContent = d;
  const td = document.getElementById('todayDesc');
  if (td) td.textContent = d;
  // 근무시간 업데이트
  if (S.checkedIn && S.checkInAt) {
    const diff = (now - S.checkInAt) / 1000;
    const h = Math.floor(diff/3600), m = Math.floor((diff%3600)/60);
    document.getElementById('atndWork').textContent = `${pad(h)}:${pad(m)}`;
    document.getElementById('homeWorkTime').textContent = `${h}시간 ${m}분`;
  }
  updateAtndProgress();
  // 앱을 켜둔 채 날짜가 바뀌면 오늘 출퇴근 상태를 새로 불러옴 (어제 퇴근 상태가 남아 출근 버튼이 막히던 문제)
  const dayK = now.getDate();
  if (_clockDayK !== null && _clockDayK !== dayK && S.user) {
    fetchTodayAttendance().catch(() => {});
    try { renderHome(); } catch (e) {}
  }
  _clockDayK = dayK;
}
let _clockDayK = null;
// 출퇴근 화면: 오늘 근무 진행 막대 (8시간 + 점심 1시간 기준)
function updateAtndProgress() {
  const box = document.getElementById('atndProg');
  if (!box) return;
  if (!S || !S.checkInAt) { box.style.display = 'none'; return; }
  let mins, done = false;
  if (S.checkOutAt) {
    done = true;
    mins = (S.todayWorkMin != null) ? S.todayWorkMin : Math.max(0, Math.round((S.checkOutAt - S.checkInAt) / 60000) - 60);
  } else {
    const el = Math.round((Date.now() - S.checkInAt) / 60000);
    mins = Math.max(0, el >= 360 ? el - 60 : el);
  }
  const pct = Math.min(100, Math.round(mins / 480 * 100));
  box.style.display = '';
  document.getElementById('atndProgFill').style.width = pct + '%';
  document.getElementById('atndProgT').textContent = done
    ? `오늘 ${Math.floor(mins / 60)}시간 ${mins % 60}분 근무 완료 · 수고했어요!`
    : pct >= 100 ? '오늘 근무 시간을 다 채웠어요 🎉' : `오늘 근무 ${pct}% · 퇴근까지 약 ${Math.max(0, Math.ceil((480 - mins) / 60))}시간`;
}
setInterval(tickClock, 1000); tickClock();

// ============== 출퇴근 ==============
// checkIn / checkOut 함수는 하단에 Supabase 연동 버전으로 정의됨
function quickCheckIn() {
  navigate('attendance');
  if (!S.checkedIn && !S.checkOutAt) setTimeout(checkIn, 200);
}
function formatTime(d) { return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`; }

// ============== 홈 ==============
function schTypeIcon(t) { return {meeting:'🟡 회의', event:'🟠 이벤트', accounting:'🔵 회계', sales:'🟣 영업', etc:'⚪ 기타', leave:'🟢 휴가'}[t] || '⚪ 기타'; }

// ============== 공지 ==============
document.getElementById('noticeFilter').addEventListener('click', e => {
  if (!e.target.classList.contains('chip')) return;
  document.querySelectorAll('#noticeFilter .chip').forEach(c => c.classList.toggle('active', c === e.target));
  renderNotice(e.target.dataset.cat);
});
let currentNoticeId = null;

function openNotice(id) {
  const n = NOTICES.find(x => x.id === id);
  if (!n) return;
  currentNoticeId = id;
  document.getElementById('ntcModalTitle').textContent = n.title;
  document.getElementById('ntcModalBody').innerHTML = `
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px">
      ${n.important ? '<span class="badge badge-orange">중요</span>' : ''}
      <span class="badge badge-gray">${esc(n.cat)}</span>
      <span style="font-size:12px;color:var(--text-faint)">${n.author} · ${n.date}</span>
    </div>
    <div style="white-space:pre-line;line-height:1.7;font-size:14px">${esc(n.body)}</div>
    ${attachmentListHTML(n.attachments)}`;
  // 수정/삭제 버튼은 ADMIN/HR만
  const footer = document.getElementById('ntcModalFooter');
  if (footer) {
    const canEdit = S.user && (S.user.role === 'ADMIN' || S.user.role === 'HR');
    footer.style.display = canEdit ? 'flex' : 'none';
  }
  openModal('noticeModal');
  // 읽음 처리
  markNoticeRead(id);
}

