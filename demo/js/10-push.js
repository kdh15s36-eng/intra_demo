// SCV NET v2 · 10-push — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ===== 웹 푸시 알림 =====// ★ 관리자: 발급받은 VAPID '공개키'를 아래 따옴표 안에 붙여넣으세요 (push_setup_guide.md 참고)
const VAPID_PUBLIC_KEY = 'BGRLoRNrD89TWJ__Co0Me67caDOgIxbULXiWZWc6IsutCf-fw29faL-x0bC2UJi90gAp5ZOxEz2BOVJaOjoaiUM';

function pushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}
async function getPushSubscription() {
  if (!pushSupported()) return null;
  try {
    // 서비스워커가 준비되지 않는 환경에서 화면이 멈추지 않도록 3초 제한
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 3000))]);
    if (!reg) return null;
    return await reg.pushManager.getSubscription();
  } catch (e) { return null; }
}
async function savePushSubscription(sub) {
  if (!S.user) return;
  const { error } = await sb.from('push_subscriptions').upsert(
    { user_uid: S.user.uid, endpoint: sub.endpoint, subscription: sub.toJSON() },
    { onConflict: 'endpoint' }
  );
  if (error) console.error('푸시 구독 저장 실패:', error);
  return !error;
}
async function enablePush() {
  if (!pushSupported()) { toast('이 브라우저는 푸시 알림을 지원하지 않아요', true); return; }
  if (!VAPID_PUBLIC_KEY) { toast('푸시가 아직 설정되지 않았어요 (관리자 VAPID 키 필요)', true); return; }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') { toast('알림 권한이 허용되지 않았어요', true); syncPushUI(); return; }
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) });
    const ok = await savePushSubscription(sub);
    toast(ok ? '푸시 알림을 켰어요 🔔' : '구독 저장에 실패했어요', !ok);
  } catch (e) { console.error(e); toast('푸시 구독에 실패했어요', true); }
  syncPushUI();
}
// 테스트 알림: 본인에게 알림을 넣어 푸시 발송 경로를 점검
// 신뢰 기기(사무실 고정 PC): 위치 확인 없이 출근 허용
const TRUSTED_DEVICE_KEY = 'scv-trusted-device';
function isTrustedDevice() {
  try { return localStorage.getItem(TRUSTED_DEVICE_KEY) === '1'; } catch (e) { return false; }
}
function toggleTrustedDevice(on) {
  try { if (on) localStorage.setItem(TRUSTED_DEVICE_KEY, '1'); else localStorage.removeItem(TRUSTED_DEVICE_KEY); } catch (e) {}
  toast(on ? '이 기기는 사무실 PC로 설정됐어요 (위치 확인 생략)' : '사무실 PC 설정을 해제했어요');
}
function syncTrustedDeviceUI() {
  const chk = document.getElementById('trustedDeviceChk');
  if (chk) chk.checked = isTrustedDevice();
}

async function sendTestPush() {
  if (!S.user) return;
  const sub = await getPushSubscription();
  if (!sub || Notification.permission !== 'granted') {
    toast('먼저 "푸시 알림 켜기"를 해주세요', true);
    return;
  }
  const { error } = await sb.from('notifications').insert({
    user_id: S.user.uid, type: 'test',
    title: '🧪 푸시 테스트', message: '이 알림이 폰/PC에 뜨면 정상이에요!', link: 'home',
  });
  if (error) { toast('테스트 실패: ' + error.message, true); return; }
  toast('테스트 알림을 보냈어요. 몇 초 안에 안 뜨면 서버 설정 문제예요');
  // 로컬에서도 즉시 한 번 띄워 브라우저 알림 자체가 되는지 확인
  try {
    const reg = await navigator.serviceWorker.ready;
    reg.showNotification('🧪 푸시 테스트 (로컬)', {
      body: '이건 기기에서 바로 띄운 알림이에요. 이게 뜨면 알림 표시는 정상.',
      icon: '/icon-192.png', tag: 'scv-test',
    });
  } catch (e) { /* 무시 */ }
}

async function disablePush() {  const sub = await getPushSubscription();
  if (sub) {
    try { await sb.from('push_subscriptions').delete().eq('endpoint', sub.endpoint); } catch (e) {}
    try { await sub.unsubscribe(); } catch (e) {}
  }
  toast('푸시 알림을 껐어요');
  syncPushUI();
}
async function togglePush() {
  const sub = await getPushSubscription();
  if (sub && Notification.permission === 'granted') return disablePush();
  return enablePush();
}
async function syncPushUI() {
  syncChatPushUI();
  const btn = document.getElementById('pushToggleBtn');
  const status = document.getElementById('pushStatus');
  if (!btn) return;
  if (!pushSupported()) {
    btn.disabled = true; btn.textContent = '🔔 푸시 알림 (미지원 기기)';
    if (status) status.textContent = '이 기기/브라우저는 웹 푸시를 지원하지 않아요';
    return;
  }
  const sub = await getPushSubscription();
  const on = !!sub && Notification.permission === 'granted';
  btn.textContent = on ? '🔕 푸시 알림 끄기' : '🔔 푸시 알림 켜기';
  if (status) status.textContent = on
    ? '켜짐 — 앱을 닫아도 폰으로 알림을 받아요'
    : (Notification.permission === 'denied' ? '차단됨 — 브라우저 사이트 설정에서 알림을 허용해주세요' : '꺼짐');
}
// 홈 '오늘 할 일'에서 알림 켜기 → 켠 뒤 목록 갱신
async function enablePushFromTodo() {
  await enablePush();
  renderHomeTodos().catch(() => {});
}
// 로그인 시: 이미 허용된 기기면 구독을 현재 사용자로 최신화
async function refreshPushOnLogin() {
  try {
    if (!pushSupported() || Notification.permission !== 'granted') return;
    const sub = await getPushSubscription();
    if (sub) await savePushSubscription(sub);
  } catch (e) {}
}

// ── 메신저 알림 (개인별 on/off) — 서버 push_prefs.chat_push ──
async function getChatPushPref() {
  if (!S.user) return true;
  try {
    const { data, error } = await sb.from('push_prefs')
      .select('chat_push').eq('user_uid', S.user.uid).maybeSingle();
    if (error) return true;
    return data ? data.chat_push !== false : true;
  } catch (e) { return true; }
}
async function toggleChatPush() {
  if (!S.user) { toast('로그인이 필요합니다', true); return; }
  const btn = document.getElementById('chatPushBtn');
  if (btn) btn.disabled = true;
  try {
    const next = !(await getChatPushPref());
    const { error } = await sb.from('push_prefs')
      .upsert({ user_uid: S.user.uid, chat_push: next }, { onConflict: 'user_uid' });
    if (error) { console.error('메신저 알림 설정 저장 실패:', error); toast('설정 저장에 실패했어요', true); }
    else toast(next ? '메신저 알림을 켰어요 💬' : '메신저 알림을 껐어요');
  } finally {
    if (btn) btn.disabled = false;
    syncChatPushUI();
  }
}
async function syncChatPushUI() {
  const btn = document.getElementById('chatPushBtn');
  if (!btn) return;
  const on = await getChatPushPref();
  btn.textContent = on ? '💬 메신저 알림 켜짐' : '🔕 메신저 알림 꺼짐';
}

