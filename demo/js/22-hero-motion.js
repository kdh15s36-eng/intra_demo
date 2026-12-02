// SCV NET v2 · 22-hero-motion — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== v105 홈 히어로 · 모션 ==============
// 화면 분위기: 화려하게(character 테마) = 계절 캐릭터 그림·말풍선·축하 효과 / 은은하게 = 요약 칩·은은한 효과
const motionReduced = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const isFancyTheme = () => document.documentElement.getAttribute('data-fx') === 'fancy';

// ── 계절: 회사(관리자)가 정한 시작일 기준으로 자동 결정 (기본 3·6·9·12월 1일) ──
const SEASON_DEFAULT = { enabled: true, spring: '03-01', summer: '06-01', autumn: '09-01', winter: '12-01' };
const SEASON_ORDER = ['spring', 'summer', 'autumn', 'winter'];
const SEASON_INFO = {
  spring: { label: '봄', icon: '🌸', who: '깨비', hello: '벚꽃이 활짝! 🌸' },
  summer: { label: '여름', icon: '☀️', who: '앤티', hello: '시원하게 출발! 🌊' },
  autumn: { label: '가을', icon: '🍁', who: '티노', hello: '단풍 구경 딱 좋은 날 🍁' },
  winter: { label: '겨울', icon: '❄️', who: '깨비', hello: '눈사람 완성 ☃️' },
};
function normSeasonCfg(c) {
  const out = Object.assign({}, SEASON_DEFAULT);
  if (c && typeof c === 'object') {
    if (typeof c.enabled === 'boolean') out.enabled = c.enabled;
    SEASON_ORDER.forEach(k => { if (/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(c[k] || '')) out[k] = c[k]; });
  }
  return out;
}
let SEASON_CFG = (() => { try { return normSeasonCfg(JSON.parse(localStorage.getItem('scv-season-cfg') || 'null')); } catch (e) { return normSeasonCfg(null); } })();
// 반환: { key, end(Date: 마지막 날) } · 꺼져 있으면 null
function seasonOf(date, cfg) {
  cfg = cfg || SEASON_CFG;
  if (!cfg.enabled) return null;
  const d0 = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const starts = [];
  [-1, 0, 1].forEach(dy => SEASON_ORDER.forEach(k => {
    const [mm, dd] = cfg[k].split('-').map(Number);
    starts.push({ key: k, at: new Date(date.getFullYear() + dy, mm - 1, dd) });
  }));
  starts.sort((a, b) => a.at - b.at);
  let cur = null, next = null;
  for (let i = 0; i < starts.length; i++) {
    if (starts[i].at <= d0) { cur = starts[i]; next = starts[i + 1] || null; }
  }
  if (!cur) return null;
  const end = next ? new Date(next.at.getFullYear(), next.at.getMonth(), next.at.getDate() - 1) : null;
  return { key: cur.key, end };
}
async function loadSeasonConfig() {
  try {
    const { data, error } = await sb.from('app_settings').select('value').eq('key', 'season_theme').maybeSingle();
    if (error || !data) return;   // 표가 없거나 설정 전 → 기본값
    const cfg = normSeasonCfg(data.value);
    const changed = JSON.stringify(cfg) !== JSON.stringify(SEASON_CFG);
    SEASON_CFG = cfg;
    try { localStorage.setItem('scv-season-cfg', JSON.stringify(cfg)); } catch (e) {}
    if (changed) { _heroLineShown = ''; renderHero(); }
  } catch (e) { /* 무시: 기본값 사용 */ }
}

// ── 오늘 휴가 인원 (동료 포함 · leave_calendar 함수, 없으면 내가 볼 수 있는 결재로) ──
let _todayLeave = { key: '', n: 0, loading: false };
function todayKeyStr() { const n = new Date(); return `${n.getFullYear()}-${padN(n.getMonth() + 1)}-${padN(n.getDate())}`; }
function todayLeaveCount() {
  const k = todayKeyStr();
  if (_todayLeave.key === k) return _todayLeave.n;
  if (!_todayLeave.loading && !_calLeaveRpcMissing && S.user) {
    _todayLeave.loading = true;
    sb.rpc('leave_calendar', { p_from: k, p_to: k }).then(({ data, error }) => {
      _todayLeave.loading = false;
      if (error) { if (error.code === 'PGRST202' || error.code === '42883') _calLeaveRpcMissing = true; return; }
      _todayLeave = { key: k, n: new Set((data || []).map(r => r.requester_id)).size, loading: false };
      refreshHeroText();
    }, () => { _todayLeave.loading = false; });
  }
  const mine = (buildLeaveCalendarMap()[k] || []).length;
  return mine;
}
function heroStats() {
  const mmdd = todayKeyStr().slice(5);
  const bdays = (typeof EMPLOYEES !== 'undefined' ? EMPLOYEES : []).filter(e => e.birthDate && e.birthDate.slice(5) === mmdd).map(e => e.name);
  const unread = (typeof READ_NOTICE_IDS !== 'undefined' && typeof NOTICES !== 'undefined') ? NOTICES.filter(n => !READ_NOTICE_IDS.has(n.id)).length : 0;
  return {
    apv: (typeof INBOX_APPROVALS !== 'undefined') ? INBOX_APPROVALS.length : 0,
    leave: todayLeaveCount(),
    unread,
    bday: bdays[0] || '',
  };
}

// ── 말풍선 (항상 한 줄: 넘치면 글자 크기 → 이름표 순으로 줄여 맞춤) ──
let _heroTypeTimer = null, _heroLineShown = '', _heroLineIdx = 0;
function fitHeroBubble(txt) {
  const b = document.getElementById('hhBubble'), spk = document.getElementById('hhSpeaker');
  if (!b || !spk) return;
  b.style.fontSize = ''; spk.style.display = '';
  const box = b.parentElement;
  if (!box || !box.clientWidth || getComputedStyle(b).display === 'none') return;
  const probe = b.cloneNode(true);
  probe.removeAttribute('id'); probe.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
  probe.style.cssText = 'position:absolute;visibility:hidden;max-width:none;overflow:visible;left:0;top:0';
  probe.children[1].textContent = txt;
  box.appendChild(probe);
  let size = parseFloat(getComputedStyle(b).fontSize); const avail = box.clientWidth;
  while (probe.offsetWidth > avail && size > 11) { size -= 0.5; probe.style.fontSize = size + 'px'; }
  const hideSpk = probe.offsetWidth > avail;
  if (hideSpk) { probe.children[0].style.display = 'none'; while (probe.offsetWidth > avail && size > 10) { size -= 0.5; probe.style.fontSize = size + 'px'; } }
  probe.remove();
  spk.style.display = hideSpk ? 'none' : '';
  b.style.fontSize = size + 'px';
}
function heroSay(txt) {
  const el = document.getElementById('hhBubbleTxt');
  if (!el) return;
  clearInterval(_heroTypeTimer);
  _heroLineShown = txt;
  fitHeroBubble(txt);
  if (motionReduced() || !isFancyTheme() || S.view !== 'home') { el.textContent = txt; return; }
  const chars = Array.from(txt); let i = 0; el.textContent = '';
  _heroTypeTimer = setInterval(() => { el.textContent = chars.slice(0, ++i).join(''); if (i >= chars.length) clearInterval(_heroTypeTimer); }, 38);
}
function heroMainLine() {
  const st = heroStats(), se = seasonOf(new Date());
  const head = se ? SEASON_INFO[se.key].hello : '좋은 하루예요 ☀️';
  const tail = st.bday ? `오늘 ${st.bday}님 생일 🎂`
    : st.apv ? `결재 ${st.apv}건 있어요`
    : st.leave ? `오늘 휴가 ${st.leave}명`
    : '오늘도 화이팅!';
  return `${head} ${tail}`;
}
function heroExtraLines() {
  const st = heroStats();
  return [
    `오늘 휴가 ${st.leave}명 · 결재 ${st.apv}건`,
    '점심 맛있게 드세요 🍚',
    '이번 주 스케줄 등록 잊지 마세요 📅',
    '오늘도 화이팅이에요! 💪',
    st.apv ? '결재함 비우면 축하해 드릴게요 🎉' : '결재함이 깨끗해요 ✨',
  ];
}
function heroNextLine() { const L = heroExtraLines(); _heroLineIdx = (_heroLineIdx + 1) % L.length; heroSay(L[_heroLineIdx]); }
// 숫자(결재·휴가 등)가 바뀌면 말풍선·요약 칩만 다시
function refreshHeroText() {
  const st = heroStats();
  const sum = document.getElementById('hhSummary');
  if (sum) sum.innerHTML =
    `<span class="sc" onclick="navigate('schedule')">🏖️ 오늘 휴가 <b>${st.leave}명</b></span>` +
    `<span class="sc" onclick="navigate('approval')">✅ 결재 대기 <b>${st.apv}건</b></span>` +
    `<span class="sc" onclick="navigate('notice')">📢 안 읽은 공지 <b>${st.unread}건</b></span>`;
  const line = heroMainLine();
  if (isFancyTheme() && line !== _heroLineShown && !/^(출근 완료|수고했어요|결재함 정리)/.test(_heroLineShown)) heroSay(line);
}

// ── 계절 그림 (화려하게일 때만, 그 계절 한 장만 내려받음) ──
const _artState = {};   // url → 'ok' | 'fail' | 'loading'
function seasonArtUrl(key) { return `season-${key}${window.innerWidth <= 768 ? '-m' : ''}.webp`; }
function loadSeasonArt(key, cb) {
  const url = seasonArtUrl(key);
  if (_artState[url] === 'ok') return cb(url);
  if (_artState[url] === 'fail' || _artState[url] === 'loading') return;
  _artState[url] = 'loading';
  const img = new Image();
  img.onload = () => { _artState[url] = 'ok'; cb(url, true); };
  img.onerror = () => { _artState[url] = 'fail'; renderHero(); };
  img.src = url;
}
let _heroMascotLoaded = false;
function renderHero() {
  const hero = document.getElementById('homeHero');
  if (!hero || !S.user) return;
  const se = seasonOf(new Date()), fancy = isFancyTheme();
  hero.setAttribute('data-season', se ? se.key : 'none');
  // 계절 칩: "🍁 가을 테마 · 11월 30일까지"
  const chip = document.getElementById('hhChip');
  if (chip) {
    if (se) { const info = SEASON_INFO[se.key]; chip.textContent = `${info.icon} ${info.label} 테마` + (se.end ? ` · ${se.end.getMonth() + 1}월 ${se.end.getDate()}일까지` : ''); chip.style.display = ''; }
    else chip.style.display = 'none';
  }
  document.getElementById('hhSpeaker').textContent = se ? SEASON_INFO[se.key].who : '티노';
  // 그림: 화려하게 + 계절 켜짐 + 파일 있음
  const wantArt = fancy && se && _artState[seasonArtUrl(se.key)] !== 'fail';
  if (wantArt) {
    loadSeasonArt(se.key, (url, fresh) => {
      const img = document.getElementById('hhImg');
      const prev = img.getAttribute('data-url');
      img.style.backgroundImage = `url("${url}")`; img.setAttribute('data-url', url);
      const was = hero.classList.contains('has-art');
      hero.classList.add('has-art');
      if ((fresh || prev !== url) && !motionReduced()) { const a = document.getElementById('hhArt'); a.classList.remove('swap'); void a.offsetWidth; a.classList.add('swap'); setTimeout(() => a.classList.remove('swap'), 820); }
      if (!was) { sizeHeroFx(); fitHeroBubble(_heroLineShown || heroMainLine()); }
    });
  } else {
    hero.classList.remove('has-art');
  }
  // 그림이 없을 때(화려하게): 티노 캐릭터
  const m = document.getElementById('hhMascot');
  if (fancy && !hero.classList.contains('has-art') && !_heroMascotLoaded && m) {
    _heroMascotLoaded = true;
    m.onload = () => { m.classList.add('ready'); if (!motionReduced()) { m.classList.add('enter'); setTimeout(() => { m.classList.remove('enter'); m.classList.add('idle'); }, 950); } else m.classList.add('idle'); };
    m.onerror = () => { m.remove(); };
    m.src = 'mascot-tino.webp';
  }
  refreshHeroText();
  renderHeroWork();
  startHeroFx();
}
function heroArtClick(e) {
  if (e.target.closest('button')) return;
  const r = document.getElementById('homeHero').getBoundingClientRect();
  heroBurst(e.clientX - r.left, e.clientY - r.top);
  heroNextLine();
}
function heroMascotClick() { heroJump(); heroNextLine(); }
function heroJump() {
  const m = document.getElementById('hhMascot');
  if (!m || motionReduced()) return;
  m.classList.remove('idle', 'enter', 'jump'); void m.offsetWidth; m.classList.add('jump');
  setTimeout(() => { m.classList.remove('jump'); m.classList.add('idle'); }, 620);
}

// ── 출퇴근 연출: 출근 도장 · 퇴근 링 ──
function heroWorkMinutes() {
  if (S.todayWorkMin != null) return S.todayWorkMin;
  if (!S.checkInAt || !S.checkOutAt) return 0;
  let w = Math.round((S.checkOutAt - S.checkInAt) / 60000);
  if (w >= 360) w -= 60;
  return Math.max(0, w);
}
function heroCheckAction() {
  if (S.checkOutAt) return;
  if (S.checkedIn) checkOut(); else checkIn();
}
// anim: 'in'(방금 출근) · 'out'(방금 퇴근) · 없음(상태만 표시)
function renderHeroWork(anim) {
  const btn = document.getElementById('hhCheckBtn'), st = document.getElementById('hhStamp'), done = document.getElementById('hhDone');
  if (!btn || !st || !done) return;
  const reduce = motionReduced();
  if (S.checkInAt) document.getElementById('hhStampTime').textContent = formatTime(S.checkInAt);
  if (S.checkOutAt) {
    btn.style.display = 'none';
    st.classList.toggle('on', !!S.checkInAt);
    const wm = heroWorkMinutes();
    document.getElementById('hhDoneT1').textContent = `오늘 ${Math.floor(wm / 60)}시간 ${wm % 60}분 근무`;
    const fg = document.getElementById('hhRingFg'), target = 176 * (1 - Math.min(1, wm / 480));
    done.classList.add('on');
    if (anim === 'out' && !reduce) {
      done.classList.remove('in'); void done.offsetWidth; done.classList.add('in');
      fg.style.transition = 'none'; fg.style.strokeDashoffset = 176; void fg.getBoundingClientRect();
      fg.style.transition = ''; setTimeout(() => { fg.style.strokeDashoffset = target; }, 60);
      if (isFancyTheme()) { heroSay('수고했어요! 내일 또 만나요 👋'); heroJump(); setTimeout(() => fxConfetti(70), 900); }
    } else {
      fg.style.transition = 'none'; fg.style.strokeDashoffset = target;
    }
  } else if (S.checkedIn && S.checkInAt) {
    btn.style.display = ''; btn.textContent = '🏠 퇴근하기'; btn.classList.add('out'); btn.classList.remove('pulse');
    st.classList.add('on'); done.classList.remove('on', 'in');
    if (anim === 'in' && !reduce) {
      st.classList.remove('in'); void st.offsetWidth; st.classList.add('in');
      const h = document.getElementById('homeHero'); h.classList.remove('shake'); void h.offsetWidth; h.classList.add('shake');
      if (isFancyTheme()) { heroSay('출근 완료! 오늘도 화이팅 ☀️'); heroJump(); }
    }
  } else {
    btn.style.display = ''; btn.textContent = '⏰ 출근하기'; btn.classList.remove('out'); btn.classList.toggle('pulse', !reduce);
    st.classList.remove('on', 'in'); done.classList.remove('on', 'in');
  }
}

// ── 계절 효과 (단풍·눈·벚꽃·비눗방울) — 홈이 보일 때만 움직임 ──
let _fx = { raf: null, parts: [], key: '' };
function sizeHeroFx() {
  const cv = document.getElementById('hhFx'); if (!cv) return;
  const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
  cv.width = Math.max(1, r.width * d); cv.height = Math.max(1, r.height * d);
  cv.getContext('2d').setTransform(d, 0, 0, d, 0, 0);
}
function fxPart(season, w, h, top) {
  const small = w < 500;
  const p = { x: Math.random() * w, y: top ? -10 - Math.random() * h * .5 : Math.random() * h, r: 4 + Math.random() * 5, vy: .35 + Math.random() * .6, vx: -.2 + Math.random() * .4, a: Math.random() * 6.28, va: -.03 + Math.random() * .06, sw: Math.random() * 6.28 };
  if (season === 'autumn') { p.e = Math.random() < .6 ? '🍁' : '🍂'; p.r = (13 + Math.random() * 9) * (small ? .72 : 1); p.vy = .45 + Math.random() * .55; }
  if (season === 'winter') { p.c = '#a9c8e6'; p.r = 2 + Math.random() * 3; p.vy = .4 + Math.random() * .5; }
  if (season === 'spring') { p.c = ['#f7b6c8', '#f39bb6', '#fbd3df'][Math.floor(Math.random() * 3)]; if (Math.random() < .25) { p.e = '🌸'; p.r = (12 + Math.random() * 6) * (small ? .8 : 1); } }
  if (season === 'summer') { p.up = true; p.y = top ? h + 10 + Math.random() * 40 : Math.random() * h; p.r = 3 + Math.random() * 7; p.vy = -(.35 + Math.random() * .55); p.va = 0; if (Math.random() < .18) { p.e = Math.random() < .5 ? '🍉' : '🌻'; p.r = (14 + Math.random() * 6) * (small ? .75 : 1); p.va = -.01 + Math.random() * .02; } }
  return p;
}
function stopHeroFx() { if (_fx.raf) cancelAnimationFrame(_fx.raf); _fx.raf = null; }
function startHeroFx() {
  const cv = document.getElementById('hhFx'); if (!cv) return;
  const se = seasonOf(new Date());
  const active = se && S.view === 'home' && !document.hidden && !motionReduced();
  const key = (se ? se.key : '') + '|' + (isFancyTheme() ? 'f' : 's');
  if (!active) { stopHeroFx(); const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height); return; }
  if (_fx.raf && _fx.key === key) return;   // 이미 돌고 있음
  stopHeroFx(); sizeHeroFx();
  const cx = cv.getContext('2d'), w = cv.clientWidth, h = cv.clientHeight;
  let n = se.key === 'autumn' ? (isFancyTheme() ? 16 : 8) : (isFancyTheme() ? 26 : 12);
  n = Math.round(n * Math.min(1.8, Math.max(.65, w / 800)));   // 넓은 PC 화면은 더 많이
  _fx.key = key; _fx.season = se.key; _fx.parts = [];
  for (let i = 0; i < n; i++) _fx.parts.push(fxPart(se.key, w, h, false));
  const emo = p => { cx.save(); cx.translate(p.x, p.y); cx.rotate(p.a); cx.globalAlpha = .9; cx.font = Math.round(p.r) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(p.e, 0, 0); cx.restore(); };
  const petal = p => { cx.save(); cx.translate(p.x, p.y); cx.rotate(p.a); cx.fillStyle = p.c; cx.beginPath(); cx.ellipse(0, 0, p.r, p.r * .58, 0, 0, Math.PI * 2); cx.fill(); cx.restore(); };
  const bubble = p => { cx.save(); cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, Math.PI * 2); cx.fillStyle = 'rgba(120,200,235,0.16)'; cx.fill(); cx.lineWidth = 1.2; cx.strokeStyle = 'rgba(70,170,220,0.55)'; cx.stroke(); cx.beginPath(); cx.arc(p.x - p.r * .35, p.y - p.r * .35, Math.max(1, p.r * .25), 0, Math.PI * 2); cx.fillStyle = 'rgba(255,255,255,0.9)'; cx.fill(); cx.restore(); };
  const snow = p => { cx.beginPath(); cx.fillStyle = p.c; cx.globalAlpha = .9; cx.arc(p.x, p.y, p.r, 0, Math.PI * 2); cx.fill(); cx.globalAlpha = 1; };
  const loop = () => {
    if (S.view !== 'home' || document.hidden) { stopHeroFx(); return; }
    const w2 = cv.clientWidth, h2 = cv.clientHeight; cx.clearRect(0, 0, w2, h2);
    _fx.parts = _fx.parts.filter(p => !(p.tmp && (p.y > h2 + 24 || p.y < -40 || p.x < -40 || p.x > w2 + 40)));
    _fx.parts.forEach((p, i) => {
      if (p.g) { p.vy += p.g; if ((!p.up && p.vy > p.vmax) || (p.up && p.vy < p.vmax)) { p.vy = p.vmax; p.g = 0; } p.vx *= .97; }
      p.sw += .02; p.y += p.vy; p.x += p.vx + Math.sin(p.sw) * .35; p.a += p.va;
      if (!p.tmp && ((!p.up && p.y > h2 + 12) || (p.up && p.y < -24))) _fx.parts[i] = fxPart(_fx.season, w2, h2, true);
      if (p.e) emo(p); else if (_fx.season === 'spring') petal(p); else if (_fx.season === 'summer') bubble(p); else snow(p);
    });
    _fx.raf = requestAnimationFrame(loop);
  };
  loop();
}
// 그림을 누르면 그 자리에서 계절 효과가 퍼짐
function heroBurst(x, y) {
  if (!_fx.raf || motionReduced()) return;
  const cv = document.getElementById('hhFx'), w = cv.clientWidth, h = cv.clientHeight;
  for (let i = 0; i < 12; i++) {
    const p = fxPart(_fx.season, w, h, false), ang = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 3.5;
    p.x = x; p.y = y; p.vx = Math.cos(ang) * sp; p.tmp = true;
    if (p.up) { p.vy = Math.sin(ang) * sp - 1; p.vmax = -(.5 + Math.random() * .5); p.g = -.06; }
    else { p.vy = Math.sin(ang) * sp - 2.5; p.vmax = .6 + Math.random() * .6; p.g = .12; }
    _fx.parts.push(p);
  }
}

// ── 축하 꽃가루 (화면 전체, 끝나면 사라짐) ──
let _cfRaf = null, _cfBits = [];
function fxConfetti(n) {
  if (motionReduced()) return;
  let cv = document.getElementById('fxConfetti');
  if (!cv) { cv = document.createElement('canvas'); cv.id = 'fxConfetti'; document.body.appendChild(cv); }
  const W = window.innerWidth, H = window.innerHeight, d = window.devicePixelRatio || 1;
  cv.width = W * d; cv.height = H * d;
  const cc = cv.getContext('2d'); cc.setTransform(d, 0, 0, d, 0, 0);
  const cols = ['#F5822A', '#ffd23f', '#3bb273', '#4f86f7', '#e84a5f', '#b46cf0'];
  for (let i = 0; i < n; i++) _cfBits.push({ x: W / 2 + (Math.random() - .5) * 160, y: H * .35, vx: (Math.random() - .5) * 12, vy: -4 - Math.random() * 9, w: 5 + Math.random() * 5, h: 8 + Math.random() * 6, a: Math.random() * 6, va: (Math.random() - .5) * .3, c: cols[i % cols.length], life: 0 });
  if (_cfRaf) return;
  const loop = () => {
    cc.clearRect(0, 0, W, H);
    _cfBits = _cfBits.filter(b => b.y < H + 20 && b.life < 260);
    _cfBits.forEach(b => { b.life++; b.vy += .28; b.vx *= .99; b.x += b.vx; b.y += b.vy; b.a += b.va; cc.save(); cc.translate(b.x, b.y); cc.rotate(b.a); cc.fillStyle = b.c; cc.fillRect(-b.w / 2, -b.h / 2, b.w, b.h * Math.abs(Math.cos(b.a * 2))); cc.restore(); });
    if (_cfBits.length) _cfRaf = requestAnimationFrame(loop);
    else { _cfRaf = null; cv.remove(); }
  };
  _cfRaf = requestAnimationFrame(loop);
}

// ── 숫자 카운트업 (홈 KPI: 바뀌면 그 값까지 올라가며 살짝 튀어오름) ──
let _kpiAnimTimer = null;
function scheduleKpiAnim() { clearTimeout(_kpiAnimTimer); _kpiAnimTimer = setTimeout(animateKpiNumbers, 60); }
// 진짜 값(el._val)과 화면에 그리는 중간 숫자를 분리 — 올라가는 도중의 숫자를 진짜 값으로 착각하지 않게
function animateKpiNumbers() {
  if (S.view !== 'home') return;
  ['homeAnnualLeft', 'kpiInboxCount', 'homeNewNoticeCount'].forEach(id => {
    const el = document.getElementById(id); if (!el) return;
    const txt = el.textContent;
    // 지금 글자가 내가 그린 중간 숫자면 → 진짜 값은 그대로 / 다른 코드가 새로 쓴 값이면 → 그게 진짜 값
    const to = (el._anim && txt === el._drawn) ? el._val : parseFloat(txt);
    if (isNaN(to)) return;
    const from = el._anim ? parseFloat(el._drawn) : (el._shown == null ? to : el._shown);
    el._val = to;
    if (el._anim && to === el._animTo) return;          // 이미 그 값으로 가는 중
    if (from === to || motionReduced() || isNaN(from)) { el._anim = false; el._shown = to; el.textContent = String(to); el._drawn = el.textContent; return; }
    if (el._shownOnce) { const k = el.closest('.kpi'); if (k) { k.classList.remove('bump'); void k.offsetWidth; k.classList.add('bump'); } }
    el._shownOnce = true;
    const t0 = performance.now(), ms = 900, dec = String(to).includes('.') ? 1 : 0, token = {};
    el._anim = token; el._animTo = to;
    const step = t => {
      if (el._anim !== token) return;                     // 더 새 연출이 시작됨
      const p = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - p, 3);
      el.textContent = p < 1 ? (from + (to - from) * e).toFixed(dec).replace(/\.0$/, '') : String(to);
      el._drawn = el.textContent;
      if (p < 1) requestAnimationFrame(step); else { el._anim = false; el._shown = to; }
    };
    requestAnimationFrame(step);
  });
}
// 홈 등장 연출: 카드 순서대로 + 손 흔들기 · 숫자 0부터 올라가기는 로그인 직후 첫 등장 때만
function playHomeReveal(first) {
  const v = document.getElementById('view-home');
  if (!v || motionReduced()) return;
  v.classList.remove('hh-reveal'); void v.offsetWidth; v.classList.add('hh-reveal');
  setTimeout(() => v.classList.remove('hh-reveal'), 1400);
  const w = document.getElementById('hhWave'); if (w) { w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); }
  if (first) ['homeAnnualLeft', 'kpiInboxCount', 'homeNewNoticeCount'].forEach(id => { const el = document.getElementById(id); if (el && !el._anim) { el._shown = 0; el._shownOnce = false; } });
  scheduleKpiAnim();
  if (isFancyTheme()) setTimeout(() => heroSay(heroMainLine()), 500);
}
// 화면 이동 시: 홈이면 효과 시작(다른 화면에서 들어오면 등장 연출 다시), 아니면 멈춤 · 스케줄은 행이 순서대로
let _lastFxView = 'home';
function onViewChangedFx(view) {
  const cameBack = view === 'home' && _lastFxView !== 'home';
  _lastFxView = view;
  if (cameBack && S.user) setTimeout(playHomeReveal, 30);
  if (view === 'home') { startHeroFx(); scheduleKpiAnim(); } else stopHeroFx();
  if (view === 'schedule' && !motionReduced()) {
    const b = document.getElementById('schBody');
    if (b) { b.classList.remove('rows-in'); void b.offsetWidth; b.classList.add('rows-in'); setTimeout(() => b.classList.remove('rows-in'), 1500); }
  }
}
// 새 알림: 벨 흔들기 + 배지 톡
function ringBell() {
  if (motionReduced()) return;
  const bell = document.querySelector('.topbar-action[title="알림"]'), badge = document.getElementById('notifBadge');
  if (bell) { bell.classList.remove('ringing'); void bell.offsetWidth; bell.classList.add('ringing'); }
  if (badge) { badge.classList.remove('pop'); void badge.offsetWidth; badge.classList.add('pop'); }
}
// 결재 도장 (승인·반려) — 모달 위에 찍고 잠깐 보여준 뒤 진행
function showApvStamp(action) {
  return new Promise(resolve => {
    const modal = document.querySelector('#approvalDetailModal .modal');
    if (!modal || motionReduced()) return resolve();
    if (getComputedStyle(modal).position === 'static') modal.style.position = 'relative';
    const s = document.createElement('div');
    s.className = 'apv-stamp-fx' + (action === 'reject' ? ' reject' : '');
    s.innerHTML = `${action === 'reject' ? '반려' : '승인'}<small>${esc(S.user.name || '')}</small>`;
    modal.appendChild(s);
    setTimeout(() => { s.remove(); resolve(); }, 650);
  });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.view === 'home') startHeroFx(); });
// PC: 마우스를 따라 그림이 살짝 움직임 (입체감)
(function heroParallax() {
  const hero = document.getElementById('homeHero');
  if (!hero || !window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  let raf = null, tx = 0, ty = 0;
  hero.addEventListener('mousemove', e => {
    if (!isFancyTheme() || motionReduced()) return;
    const r = hero.getBoundingClientRect();
    tx = ((e.clientX - r.left) / r.width - .5) * 2; ty = ((e.clientY - r.top) / r.height - .5) * 2;
    if (!raf) raf = requestAnimationFrame(() => { raf = null; hero.style.setProperty('--px', tx.toFixed(3)); hero.style.setProperty('--py', ty.toFixed(3)); });
  });
  hero.addEventListener('mouseleave', () => { hero.style.setProperty('--px', 0); hero.style.setProperty('--py', 0); });
})();
// 캐릭터가 가끔 먼저 말을 걺 (홈을 보고 있을 때 16초마다, 손도 흔듦)
setInterval(() => {
  if (!S.user || S.view !== 'home' || document.hidden || !isFancyTheme() || motionReduced()) return;
  const el = document.getElementById('hhBubbleTxt');
  if (!el || el.textContent !== _heroLineShown) return;   // 아직 타이핑 중
  heroNextLine();
  const w = document.getElementById('hhWave'); if (w) { w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); }
}, 16000);
window.addEventListener('resize', () => {
  clearTimeout(window._hhResizeT);
  window._hhResizeT = setTimeout(() => {
    if (!document.getElementById('homeHero')) return;
    sizeHeroFx();
    if (_heroLineShown) fitHeroBubble(_heroLineShown);
    // 폰↔PC 크기가 바뀌면 그림 크기도 맞춰 다시
    const img = document.getElementById('hhImg'), se = seasonOf(new Date());
    if (se && isFancyTheme() && img && img.getAttribute('data-url') && img.getAttribute('data-url') !== seasonArtUrl(se.key)) renderHero();
  }, 200);
});


// ── 관리자: 계절 테마 기간 ──
function renderSeasonAdmin() {
  const rows = document.getElementById('seasonRows');
  if (!rows) return;
  rows.innerHTML = SEASON_ORDER.map(k => {
    const info = SEASON_INFO[k], [mm, dd] = SEASON_CFG[k].split('-').map(Number);
    return `<div style="background:var(--card-2);border:1px solid var(--border);border-radius:10px;padding:10px 12px">
      <div style="font-weight:700;font-size:13px;margin-bottom:6px">${info.icon} ${info.label} <span style="font-size:11px;color:var(--text-dim);font-weight:500">· ${info.who}</span></div>
      <div style="display:flex;align-items:center;gap:4px;font-size:12px;color:var(--text-dim)">
        <input type="number" id="ssM_${k}" min="1" max="12" value="${mm}" oninput="updateSeasonPreview()" style="width:52px;padding:6px;border:1px solid var(--border);border-radius:6px;background:var(--bg-2);color:var(--text)">월
        <input type="number" id="ssD_${k}" min="1" max="31" value="${dd}" oninput="updateSeasonPreview()" style="width:52px;padding:6px;border:1px solid var(--border);border-radius:6px;background:var(--bg-2);color:var(--text)">일부터
      </div>
    </div>`;
  }).join('');
  document.getElementById('seasonEnabled').checked = !!SEASON_CFG.enabled;
  updateSeasonPreview();
}
function readSeasonForm() {
  const c = { enabled: document.getElementById('seasonEnabled').checked };
  for (const k of SEASON_ORDER) {
    const m = parseInt(document.getElementById('ssM_' + k).value, 10), d = parseInt(document.getElementById('ssD_' + k).value, 10);
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31) || d > new Date(2024, m, 0).getDate()) return { error: `${SEASON_INFO[k].label} 시작일이 올바르지 않습니다` };
    c[k] = `${padN(m)}-${padN(d)}`;
  }
  if (new Set(SEASON_ORDER.map(k => c[k])).size < 4) return { error: '계절 시작일이 서로 겹칩니다' };
  return c;
}
function updateSeasonPreview() {
  const el = document.getElementById('seasonPreview');
  if (!el) return;
  const c = readSeasonForm();
  if (c.error) { el.innerHTML = `<span style="color:var(--danger)">${c.error}</span>`; return; }
  const se = seasonOf(new Date(), normSeasonCfg(c));
  el.textContent = !c.enabled ? '오늘 기준: 계절 효과 꺼짐 (기본 화면)'
    : se ? `오늘 기준: ${SEASON_INFO[se.key].icon} ${SEASON_INFO[se.key].label} (${se.end.getMonth() + 1}월 ${se.end.getDate()}일까지)` : '';
}
async function saveSeasonConfig() {
  if (!S.user || (S.user.role !== 'ADMIN' && S.user.role !== 'HR')) { toast('ADMIN/HR 권한이 필요합니다', true); return; }
  const c = readSeasonForm();
  if (c.error) { toast(c.error, true); return; }
  const { error } = await sb.from('app_settings').upsert({ key: 'season_theme', value: c, updated_by: S.user.uid, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) {
    console.error('계절 테마 저장 실패:', error);
    toast(/app_settings/.test(error.message || '') || error.code === '42P01' || error.code === 'PGRST205' ? '먼저 app_settings.sql 을 실행해주세요' : '저장 실패: ' + error.message, true);
    return;
  }
  SEASON_CFG = normSeasonCfg(c);
  try { localStorage.setItem('scv-season-cfg', JSON.stringify(SEASON_CFG)); } catch (e) {}
  writeAudit('season_theme', 'setting', 'season_theme', '계절 테마 기간 변경', c);
  _heroLineShown = '';
  renderHero();
  toast('✓ 계절 테마를 저장했어요');
}

