// SCV NET 체험판 · 가장 먼저 실행: 저장 공간을 실제 인트라넷과 분리 + 서비스워커 끔
(function () {
  window.__DEMO = true;
  var real = window.localStorage, P = 'scvdemo:';
  function keys() { var out = []; for (var i = 0; i < real.length; i++) { var k = real.key(i); if (k && k.indexOf(P) === 0) out.push(k); } return out; }
  var store = {
    getItem: function (k) { return real.getItem(P + k); },
    setItem: function (k, v) { real.setItem(P + k, String(v)); },
    removeItem: function (k) { real.removeItem(P + k); },
    clear: function () { keys().forEach(function (k) { real.removeItem(k); }); },
    key: function (i) { var k = keys()[i]; return k ? k.slice(P.length) : null; },
    get length() { return keys().length; },
  };
  try { Object.defineProperty(window, 'localStorage', { value: store, configurable: true, enumerable: true }); } catch (e) {}
  window.__demoStore = store;
  try { if (navigator.serviceWorker) navigator.serviceWorker.register = function () { return Promise.reject(new Error('체험판에서는 앱 설치를 쓰지 않아요')); }; } catch (e) {}
})();
