// SCV NET v2 · 25-v2-nav — v2.0 메뉴: 왼쪽 검은 세로줄 + 업무 하위 메뉴 + 모바일 하단 탭/업무 칩
// (홈 본문은 그대로, 바깥 메뉴만 바뀜)

// 화면 → 큰 메뉴(세로줄) 묶음
const V2_GROUP = {
  home: 'home', chat: 'chat', notice: 'notice', files: 'files', directory: 'directory', admin: 'admin', mypage: 'mypage',
  attendance: 'work', schedule: 'work', leave: 'work', weekly: 'work', approval: 'work', expense: 'work',
  raise: 'work', punk: 'work', incidents: 'work',
};
const V2_WORK_VIEWS = Object.keys(V2_GROUP).filter(k => V2_GROUP[k] === 'work');

// 새 메뉴 아이콘 (기존 아이콘 묶음에 추가)
Object.assign(UI_ICONS, {
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M3 12h18"/>',
  raise: '<path d="M3 17l6-6 4 4 7-7"/><path d="M14 8h6v6"/>',
  punk: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5 6.5-5s5.7 1.5 6.5 5"/><path d="M16 9l5 5M21 9l-5 5"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z"/><path d="M9 8h6M9 12h6"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
});
Object.assign(EMOJI_TO_ICON, { '💼': 'briefcase', '💰': 'raise', '📉': 'punk', '✍️': 'pen', '✍': 'pen', '🧾': 'receipt', '⋯': 'more' });

function _v2LastWork() { try { return localStorage.getItem('scv-last-work') || 'attendance'; } catch (e) { return 'attendance'; } }
function goWork() {
  let v = _v2LastWork();
  if (!V2_WORK_VIEWS.includes(v) || !document.getElementById('view-' + v)) v = 'attendance';
  navigate(v);
}
function goNewDraft() {
  navigate('approval');
  const t = document.querySelector('#view-approval .tab[data-tab="new"]');
  if (t) t.click();
}
function goSettle() {
  navigate('expense');
  loadExpenses().then(() => openSettleModal()).catch(e => console.warn('정산 열기 실패:', e));
}

// navigate() 끝에서 불림
function onNavigateV2(view) {
  const group = V2_GROUP[view] || view;
  document.body.classList.toggle('grp-work', group === 'work');
  document.querySelectorAll('.v2nav .rail-item').forEach(b => b.classList.toggle('on', b.dataset.group === group));
  document.querySelectorAll('.mobile-tabbar .tab').forEach(t => t.classList.toggle('active', t.dataset.group === group));
  document.querySelectorAll('#workChips button').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  if (group === 'work') {
    try { localStorage.setItem('scv-last-work', view); } catch (e) {}
    const chip = document.querySelector(`#workChips button[data-view="${view}"]`);
    if (chip && chip.scrollIntoView) { try { chip.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {} }
  }
  if ((view === 'raise' || view === 'punk') && typeof frEnter === 'function') frEnter(view);
  if (view === 'home' && typeof frRefreshBadges === 'function') frRefreshBadges();
}

document.querySelectorAll('#workChips button').forEach(b => b.addEventListener('click', () => navigate(b.dataset.view)));

// 배지 옮겨 담기: 결재·현장 → 세로줄 '업무', 라운지·알림 → 하단 탭
function _v2Num(id) {
  const el = document.getElementById(id);
  if (!el || el.style.display === 'none') return 0;
  return parseInt(el.textContent, 10) || 0;
}
function _v2SetBadge(id, n) {
  const el = document.getElementById(id); if (!el) return;
  el.textContent = n > 99 ? '99+' : String(n);
  el.style.display = n > 0 ? '' : 'none';
}
function v2SyncBadges() {
  const work = _v2Num('navBadgeApproval') + _v2Num('navBadgeRaise') + _v2Num('navBadgePunk');
  _v2SetBadge('railBadgeWork', work);
  _v2SetBadge('tabBadgeWork', work);
  _v2SetBadge('tabBadgeChat', _v2Num('navBadgeChat'));
  _v2SetBadge('tabBadgeNotif', _v2Num('notifBadge'));
}
(function () {
  const ids = ['navBadgeApproval', 'navBadgeRaise', 'navBadgePunk', 'navBadgeChat', 'notifBadge'];
  const mo = new MutationObserver(() => v2SyncBadges());
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) mo.observe(el, { attributes: true, attributeFilter: ['style'], childList: true, characterData: true, subtree: true });
  });
})();

// 알림 누르기: "raise:12" · "punk:12" 는 해당 보고서를 바로 연다
(function () {
  const orig = window.onNotificationClick;
  window.onNotificationClick = async function (id) {
    const n = (typeof NOTIFICATIONS !== 'undefined') ? NOTIFICATIONS.find(x => x.id === id) : null;
    const m = n && typeof n.link === 'string' && n.link.match(/^(raise|punk):(\d+)$/);
    if (!m) return orig(id);
    if (!n.read_at) {
      const now = new Date().toISOString();
      try { await sb.from('notifications').update({ read_at: now }).eq('id', id); } catch (e) {}
      n.read_at = now;
      updateNotifBadge();
    }
    closeModal('notificationModal');
    navigate(m[1]);
    if (typeof frOpenReport === 'function') frOpenReport(m[1], parseInt(m[2], 10));
  };
})();
