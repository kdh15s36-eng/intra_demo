// SCV NET v2 · 20-worksites-misc — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 근무지 관리 (GPS 출근) ==============
const WORKSITES = [];
let editingWorksiteId = null; // null=추가, 숫자=수정 중인 id
let pendingWsLat = null, pendingWsLng = null; // 주소검색/현재위치로 입력된 좌표
let kakaoGeocoder = null;

// 카카오 SDK 로드 (페이지 시작 시 한 번)
function initKakaoMap() {
  if (typeof kakao === 'undefined' || !kakao.maps) {
    console.warn('카카오 SDK가 로드되지 않았습니다 - 주소 검색 기능 비활성화');
    return;
  }
  kakao.maps.load(() => {
    kakaoGeocoder = new kakao.maps.services.Geocoder();
  });
}

async function loadWorksites() {
  const { data, error } = await sb.from('worksites')
    .select('*').eq('is_active', true).order('id');
  if (error) { console.error('근무지 로드 실패:', error); return; }
  WORKSITES.length = 0;
  (data || []).forEach(w => WORKSITES.push(w));
}

function renderWorksites() {
  const tbody = document.getElementById('worksiteList');
  if (!tbody) return;
  if (WORKSITES.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-dim);padding:18px">등록된 근무지가 없습니다 · GPS 체크 없이 자유롭게 출근됩니다</td></tr>';
    return;
  }
  tbody.innerHTML = WORKSITES.map(w => `
    <tr>
      <td><b>${esc(w.name)}</b></td>
      <td style="color:var(--text-dim);font-size:12px">${esc(w.address || '-')}</td>
      <td style="font-size:11px;color:var(--text-faint);font-family:monospace">${w.latitude.toFixed(5)}, ${w.longitude.toFixed(5)}</td>
      <td class="num">${w.radius_meters}m</td>
      <td style="white-space:nowrap">
        <button class="btn btn-secondary btn-sm" onclick="openWorksiteEdit(${w.id})">수정</button>
        <button class="btn btn-danger btn-sm" onclick="deleteWorksite(${w.id})">삭제</button>
      </td>
    </tr>`).join('');
}

function resetWorksiteCoordsDisplay() {
  const el = document.getElementById('wsCoordsDisplay');
  if (!el) return;
  el.textContent = '주소를 검색하면 좌표가 자동 입력됩니다';
  el.style.color = 'var(--text-dim)';
}

function showWorksiteCoords(lat, lng, src) {
  const el = document.getElementById('wsCoordsDisplay');
  if (!el) return;
  el.textContent = `✓ 좌표: ${lat.toFixed(5)}, ${lng.toFixed(5)}${src ? ' · ' + src : ''}`;
  el.style.color = '#059669';
}

function openWorksiteAdd() {
  editingWorksiteId = null;
  pendingWsLat = null; pendingWsLng = null;
  document.getElementById('worksiteModalTitle').textContent = '📍 근무지 등록';
  document.getElementById('wsName').value = '';
  document.getElementById('wsAddress').value = '';
  document.getElementById('wsRadius').value = '100';
  resetWorksiteCoordsDisplay();
  openModal('worksiteModal');
}

function openWorksiteEdit(id) {
  const w = WORKSITES.find(x => x.id === id);
  if (!w) return;
  editingWorksiteId = id;
  pendingWsLat = w.latitude;
  pendingWsLng = w.longitude;
  document.getElementById('worksiteModalTitle').textContent = '📍 근무지 수정';
  document.getElementById('wsName').value = w.name || '';
  document.getElementById('wsAddress').value = w.address || '';
  document.getElementById('wsRadius').value = w.radius_meters;
  showWorksiteCoords(w.latitude, w.longitude, '기존 등록 좌표');
  openModal('worksiteModal');
}

// 다음 우편번호 팝업으로 주소 검색
function openAddressSearch() {
  if (typeof daum === 'undefined' || !daum.Postcode) {
    toast('주소 검색 서비스를 불러오는 중입니다. 잠시 후 다시 시도해주세요', true);
    return;
  }
  new daum.Postcode({
    oncomplete: function (data) {
      const addr = data.roadAddress || data.address;
      document.getElementById('wsAddress').value = addr;
      geocodeAddressToCoords(addr);
    }
  }).open();
}

// 주소 → 좌표 변환 (카카오 지오코더)
function geocodeAddressToCoords(addr) {
  const el = document.getElementById('wsCoordsDisplay');
  if (!kakaoGeocoder) {
    if (el) { el.textContent = '⚠️ 좌표 변환 서비스 준비 중... 잠시 후 다시 시도해주세요'; el.style.color = '#dc2626'; }
    // 재시도
    setTimeout(() => { if (kakaoGeocoder) geocodeAddressToCoords(addr); }, 800);
    return;
  }
  if (el) { el.textContent = '좌표 변환 중...'; el.style.color = 'var(--text-dim)'; }
  kakaoGeocoder.addressSearch(addr, (result, status) => {
    if (status === kakao.maps.services.Status.OK && result[0]) {
      pendingWsLat = parseFloat(result[0].y);
      pendingWsLng = parseFloat(result[0].x);
      showWorksiteCoords(pendingWsLat, pendingWsLng, '주소 변환');
    } else {
      pendingWsLat = null; pendingWsLng = null;
      if (el) {
        el.textContent = '⚠️ 이 주소의 좌표를 찾을 수 없습니다. 다른 주소를 검색해주세요';
        el.style.color = '#dc2626';
      }
    }
  });
}

function useCurrentLocation() {
  if (!navigator.geolocation) { toast('이 브라우저에서는 위치 기능을 사용할 수 없습니다', true); return; }
  toast('위치 가져오는 중...');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      pendingWsLat = pos.coords.latitude;
      pendingWsLng = pos.coords.longitude;
      showWorksiteCoords(pendingWsLat, pendingWsLng, `현재 위치 · ±${Math.round(pos.coords.accuracy)}m`);
      const addrEl = document.getElementById('wsAddress');
      if (!addrEl.value) addrEl.value = '(현재 위치)';
      toast(`✓ 현재 위치로 좌표 입력됨`);
    },
    (err) => {
      console.error(err);
      toast('위치 가져오기 실패: 브라우저에서 위치 권한을 허용해주세요', true);
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
  );
}

async function saveWorksite() {
  const name = document.getElementById('wsName').value.trim();
  const address = document.getElementById('wsAddress').value.trim();
  const radius = parseInt(document.getElementById('wsRadius').value, 10);
  if (!name) { toast('근무지 이름을 입력해주세요', true); return; }
  if (!pendingWsLat || !pendingWsLng) {
    toast('주소 검색 또는 현재 위치로 좌표를 먼저 입력해주세요', true); return;
  }
  if (isNaN(radius) || radius < 20 || radius > 2000) {
    toast('반경은 20m ~ 2000m 사이로 입력해주세요', true); return;
  }
  const payload = {
    name, address: address || null,
    latitude: pendingWsLat, longitude: pendingWsLng,
    radius_meters: radius,
    updated_at: new Date().toISOString(),
  };
  let error;
  if (editingWorksiteId) {
    ({ error } = await sb.from('worksites').update(payload).eq('id', editingWorksiteId));
  } else {
    payload.created_by = S.user.uid;
    ({ error } = await sb.from('worksites').insert(payload));
  }
  if (error) { console.error(error); toast('저장 실패: ' + error.message, true); return; }
  closeModal('worksiteModal');
  await loadWorksites();
  renderWorksites();
  const card = document.getElementById('worksiteCard');
  if (card) { card.open = true; card.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  toast(editingWorksiteId ? '✓ 근무지가 수정되었습니다' : '✓ 근무지가 등록되었습니다');
  editingWorksiteId = null;
  pendingWsLat = null; pendingWsLng = null;
}

async function deleteWorksite(id) {
  const w = WORKSITES.find(x => x.id === id);
  if (!w) return;
  if (!confirm(`"${w.name}" 근무지를 삭제하시겠습니까?`)) return;
  const { error } = await sb.from('worksites').delete().eq('id', id);
  if (error) { toast('삭제 실패: ' + error.message, true); return; }
  await loadWorksites();
  renderWorksites();
  toast('삭제되었습니다');
}

// ============== 생일 배너 ==============
function renderBirthdayBanner() {
  const el = document.getElementById('birthdayBanner');
  if (!el || !S.user) return;
  const now = new Date();
  const mmdd = `${padN(now.getMonth() + 1)}-${padN(now.getDate())}`;
  const items = [];

  // 본인 생일
  if (S.user.birthDate && S.user.birthDate.slice(5) === mmdd) {
    items.push(`<div style="background:linear-gradient(135deg,#fef3c7,#fde68a);border:1px solid rgba(217,119,6,0.35);border-radius:8px;padding:10px 14px;display:flex;align-items:center;gap:10px">
      <span style="font-size:22px">🎉</span>
      <div style="font-weight:600;color:var(--warning)">생일을 진심으로 축하합니다, ${esc(S.user.name)}님!</div>
    </div>`);
  }

  // 다른 직원 생일
  const others = EMPLOYEES.filter(e =>
    e.uid !== S.user.uid && e.birthDate && e.birthDate.slice(5) === mmdd
  );
  others.forEach(e => {
    items.push(`<div style="background:linear-gradient(135deg,#dbeafe,#bfdbfe);border:1px solid rgba(37,99,235,0.30);border-radius:8px;padding:10px 14px;display:flex;align-items:center;gap:10px">
      <span style="font-size:22px">🎂</span>
      <div style="color:var(--info)"><b>${esc(e.name)}</b>님이 오늘 생일이에요. 함께 축하해주세요!</div>
    </div>`);
  });

  if (items.length === 0) {
    el.style.display = 'none';
    el.innerHTML = '';
  } else {
    el.style.display = 'flex';
    el.style.flexDirection = 'column';
    el.style.gap = '8px';
    el.innerHTML = items.join('');
  }
}

// 두 좌표 간 거리 계산 (미터) - Haversine
function distanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// 현재 위치 가져와서 근무지 검증 - 통과 시 가장 가까운 근무지 반환, 실패 시 throw
async function checkWorksiteLocation() {
  if (WORKSITES.length === 0) return null; // 근무지 미등록 시 체크 안함
  if (!navigator.geolocation) throw new Error('이 기기는 위치 기능을 지원하지 않습니다');
  const pos = await new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject,
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }).catch(() => { throw new Error('위치를 가져올 수 없습니다. 브라우저 위치 권한을 허용해주세요'); });
  const lat = pos.coords.latitude, lon = pos.coords.longitude;
  let nearest = null, minDist = Infinity;
  for (const w of WORKSITES) {
    const d = distanceMeters(lat, lon, w.latitude, w.longitude);
    if (d < minDist) { minDist = d; nearest = w; }
  }
  if (!nearest || minDist > nearest.radius_meters) {
    const err = new Error(`근무지에서 너무 멀리 있습니다 (가장 가까운 "${nearest?.name || '근무지'}"까지 ${Math.round(minDist)}m)`);
    err.outOfRange = true;
    err.lat = lat; err.lon = lon;
    err.worksite = nearest;
    err.distance = Math.round(minDist);
    throw err;
  }
  return { worksite: nearest, distance: Math.round(minDist), lat, lon };
}

// ============== 데모 버튼 재배선 (HTML 변경 없이 alert를 새 함수로 교체) ==============

// ============== 시간대별 인사말 & 공지 카테고리 색상 ==============
function getGreeting() {
  const h = new Date().getHours();
  if (h < 6) return '늦은 시간이네요';
  if (h < 12) return '좋은 아침이에요';
  if (h < 18) return '좋은 오후예요';
  if (h < 22) return '좋은 저녁이에요';
  return '늦은 시간이네요';
}

const CAT_BADGE = {
  '공지': 'badge-gray',
  '배치': 'badge-orange',
  'HR': 'badge-blue',
  '복지': 'badge-green',
  'IT': 'badge-purple',
};

// refreshUserUI 재정의 - 시간대별 인사말 적용
function refreshUserUI() {
  const u = S.user;
  applyAvatar('userAvatar', u);
  document.getElementById('userChipName').textContent = u.name;
  applyAvatar('myAvatar', u);
  document.getElementById('myName').textContent = u.name;
  document.getElementById('myDept').textContent = u.position ? `${esc(u.dept)} · ${u.position}` : u.dept;
  document.getElementById('myId').textContent = u.id;
  document.getElementById('myEmail').textContent = u.email || '—';
  document.getElementById('myPhone').textContent = u.phone || '—';
  const birthEl = document.getElementById('myBirth');
  if (birthEl) birthEl.textContent = u.birthDate || '—';
  const hireEl = document.getElementById('myHireDate');
  if (hireEl) hireEl.textContent = u.hireDate || '—';
  const wtEl = document.getElementById('myWorkType');
  if (wtEl) wtEl.textContent = u.workType || '사무직';
  document.getElementById('greeting').textContent = `${getGreeting()}, ${u.name} 님`;
  document.getElementById('navAdmin').style.display = (u.role === 'ADMIN' || u.role === 'HR' || u.role === 'LEAD') ? 'flex' : 'none';
  // 공지 작성 버튼은 ADMIN/HR만
  const ntcBtn = document.getElementById('noticeWriteBtn');
  if (ntcBtn) ntcBtn.style.display = (u.role === 'ADMIN' || u.role === 'HR') ? 'inline-flex' : 'none';
  // 월간 일정 등록 버튼은 ADMIN/HR/LEAD만
  const schBtn = document.getElementById('schAddBtn');
  if (schBtn) schBtn.style.display = (u.role === 'ADMIN' || u.role === 'HR' || u.isLead) ? 'inline-flex' : 'none';
  // 직원 권한 관리 카드는 ADMIN/HR
  const roleCard = document.getElementById('rolemgmtCard');
  if (roleCard) roleCard.style.display = (u.role === 'ADMIN' || u.role === 'HR') ? 'block' : 'none';
  const quickRoleBtn = document.getElementById('quickRoleBtn');
  if (quickRoleBtn) quickRoleBtn.style.display = (u.role === 'ADMIN' || u.role === 'HR') ? 'inline-flex' : 'none';
  // 근무지 관리 카드는 ADMIN/HR만
  const wsCard = document.getElementById('worksiteCard');
  if (wsCard) wsCard.style.display = (u.role === 'ADMIN' || u.role === 'HR') ? 'block' : 'none';
  // 직원 정보 관리 카드는 ADMIN/HR만
  const emCard = document.getElementById('empMgmtCard');
  if (emCard) emCard.style.display = (u.role === 'ADMIN' || u.role === 'HR') ? 'block' : 'none';
  const lgCard = document.getElementById('leaveGrantCard');
  if (lgCard) lgCard.style.display = (u.role === 'ADMIN' || u.role === 'HR') ? 'block' : 'none';
  // 폴더 권한 관리 카드는 ADMIN/HR만
  const fpCard = document.getElementById('folderPermCard');
  if (fpCard) fpCard.style.display = (u.role === 'ADMIN' || u.role === 'HR') ? 'block' : 'none';
  // 공휴일 관리 카드는 ADMIN/HR만
  const hdCard = document.getElementById('holidayCard');
  if (hdCard) hdCard.style.display = (u.role === 'ADMIN' || u.role === 'HR') ? 'block' : 'none';
  const ssCard = document.getElementById('seasonCard');
  if (ssCard) ssCard.style.display = (u.role === 'ADMIN' || u.role === 'HR') ? 'block' : 'none';
  if (u.role === 'ADMIN' || u.role === 'HR') renderSeasonAdmin();
  // 전체 알림 보내기 카드는 ADMIN/HR만
  const bcCard = document.getElementById('broadcastCard');
  if (bcCard) bcCard.style.display = (u.role === 'ADMIN' || u.role === 'HR') ? 'block' : 'none';
  const bcBtn = document.getElementById('quickBroadcastBtn');
  if (bcBtn) bcBtn.style.display = (u.role === 'ADMIN' || u.role === 'HR') ? 'inline-flex' : 'none';
  // 정기 알림 설정 카드/버튼은 ADMIN/HR만
  const isAdminHR = (u.role === 'ADMIN' || u.role === 'HR');
  // 로그인 팝업 공지는 팀장(LEAD) 이상
  const isLeadUp = (u.role === 'LEAD' || u.role === 'HR' || u.role === 'ADMIN');
  const popupCard = document.getElementById('popupCard');
  if (popupCard) popupCard.style.display = isLeadUp ? 'block' : 'none';
  if (isLeadUp) loadPopups();
  // 관리자 전용 영역(통계·직원관리·백업 등)은 ADMIN/HR만 — 팀장에겐 숨김
  const z1 = document.getElementById('adminOnlyZone');
  const z2 = document.getElementById('adminOnlyZone2');
  if (z1) z1.style.display = isAdminHR ? 'block' : 'none';
  if (z2) z2.style.display = isAdminHR ? 'block' : 'none';
  // 관리자 패널 설명/배지 (팀장은 팝업 공지만)
  const adminDesc = document.querySelector('#view-admin .page-desc');
  const adminBadge = document.querySelector('#view-admin .page-header .badge');
  if (!isAdminHR && isLeadUp) {
    if (adminDesc) adminDesc.textContent = '로그인 팝업 공지를 등록·관리하세요';
    if (adminBadge) adminBadge.textContent = '팀장 전용';
  } else {
    if (adminDesc) adminDesc.textContent = '시스템 운영과 통계를 관리하세요';
    if (adminBadge) adminBadge.textContent = 'HR · ADMIN 전용';
  }
  const rmCard = document.getElementById('reminderCard');
  if (rmCard) rmCard.style.display = isAdminHR ? 'block' : 'none';
  const rmBtn = document.getElementById('quickReminderBtn');
  if (rmBtn) rmBtn.style.display = isAdminHR ? 'inline-flex' : 'none';
  if (isAdminHR) loadReminders();
  const auCard = document.getElementById('auditCard');
  if (auCard) auCard.style.display = isAdminHR ? 'block' : 'none';
  if (isAdminHR) loadAuditLog();
  const errCard = document.getElementById('errorCard');
  if (errCard) errCard.style.display = isAdminHR ? 'block' : 'none';
  if (isAdminHR) loadErrorReports();
  renderBroadcastDepts();
  renderWorksites();
  renderEmpMgmt();
  if (isAdminHR) renderLeaveGrant().catch(e => console.warn('연차 부여 미리보기 실패:', e));
  renderFolderPerm();
  renderHolidays();
  // ADMIN/HR이면 직원별 연차 사용량 로드 (잔여연차 표시용)
  if (u.role === 'ADMIN' || u.role === 'HR') loadAnnualUsageForAll();
}

