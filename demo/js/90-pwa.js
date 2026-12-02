// SCV NET v2 · 90-pwa — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// 새 버전 안내 배너
function showUpdateBanner() {
  if (document.getElementById('updateBanner')) return;
  var b = document.createElement('div');
  b.id = 'updateBanner';
  b.className = 'update-banner';
  b.setAttribute('role', 'status');
  b.innerHTML = '<span>🔄 새 버전이 있어요</span>' +
    '<button class="btn btn-sm" type="button" data-act="reload">새로고침</button>' +
    '<button class="update-banner-x" type="button" data-act="close" aria-label="닫기">✕</button>';
  b.querySelector('[data-act="reload"]').onclick = function () { location.reload(); };
  b.querySelector('[data-act="close"]').onclick = function () { b.remove(); };
  document.body.appendChild(b);
}

// PWA 서비스워커 등록 (https 또는 localhost 에서만 동작)
if ('serviceWorker' in navigator) {
  // 이미 서비스워커가 붙은 상태에서 열렸는지 (첫 설치와 '업데이트'를 구분)
  var _hadSwController = !!navigator.serviceWorker.controller;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      // 새 버전 확인: 앱을 다시 볼 때 + 30분마다
      var check = function () { reg.update().catch(function () {}); };
      setInterval(check, 30 * 60 * 1000);
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') check();
      });
    }).catch(function (e) {
      console.log('서비스워커 등록 건너뜀:', e.message);
    });
  });
  // 새 버전이 배포되어 서비스워커가 교체되면 → 새로고침 안내 (자동 새로고침은 하지 않음: 작성 중 내용 보호)
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (!_hadSwController) { _hadSwController = true; return; }
    showUpdateBanner();
  });
  // 알림 클릭 시 서비스워커가 보내는 이동 메시지 처리
  navigator.serviceWorker.addEventListener('message', function (e) {
    if (e.data && e.data.type === 'notification-navigate' && e.data.view) {
      const v = e.data.view;
      if (v && v !== './' && !String(v).startsWith('http')) {
        try { navigate(v); } catch (err) {}
      }
    }
  });
}

// 카카오맵 SDK 초기화 (주소→좌표 변환용)
if (typeof kakao !== 'undefined' && kakao.maps && kakao.maps.load) {
  initKakaoMap();
} else {
  window.addEventListener('load', () => {
    if (typeof kakao !== 'undefined' && kakao.maps && kakao.maps.load) initKakaoMap();
  });
}
