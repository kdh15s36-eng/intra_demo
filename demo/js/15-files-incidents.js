// SCV NET v2 · 15-files-incidents — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 자료실 (Supabase Storage) ==============
let selectedUploadFile = null; // 업로드 대기 중인 File 객체

function fileIcon(name) {
  const ext = (name.split('.').pop() || '').toLowerCase();
  const map = {
    docx:'📄',doc:'📄',txt:'📄',hwp:'📄',
    xlsx:'📊',xls:'📊',csv:'📊', pptx:'📊',ppt:'📊',
    pdf:'📕', zip:'🗜️',rar:'🗜️','7z':'🗜️',
    jpg:'🖼️',jpeg:'🖼️',png:'🖼️',gif:'🖼️',webp:'🖼️',
  };
  return map[ext] || '📎';
}
function formatBytes(b) {
  if (b === null || b === undefined) return '-';
  if (b > 1048576) return (b/1048576).toFixed(1) + ' MB';
  if (b > 1024) return Math.round(b/1024) + ' KB';
  return b + ' B';
}

async function loadFolders() {
  const { data, error } = await sb.from('folders').select('id, name, visibility, allowed_depts, allowed_roles').order('id');
  if (error) { console.error('폴더 로드 실패:', error); return; }
  FOLDERS.length = 0;
  (data || []).forEach(f => FOLDERS.push({
    id: f.id, name: f.name,
    visibility: f.visibility || 'all',
    allowedDepts: f.allowed_depts || [],
    allowedRoles: f.allowed_roles || [],
  }));
}

// 폴더 접근 권한 체크
function canAccessFolder(folder, user) {
  if (!folder || !user) return false;
  if (user.role === 'ADMIN' || user.role === 'HR') return true;
  if (folder.visibility === 'all') return true;
  if (folder.visibility === 'dept') return (folder.allowedDepts || []).includes(user.dept);
  if (folder.visibility === 'role') return (folder.allowedRoles || []).includes(user.role);
  return false;
}

// 접근 가능 폴더만 반환
function getAccessibleFolders() {
  return FOLDERS.filter(f => canAccessFolder(f, S.user));
}

// 폴더 권한 뱃지 (자료실 폴더 칩에 표시)
function folderPermBadge(folder) {
  if (folder.visibility === 'all') return '';
  if (folder.visibility === 'dept') return ` <span style="font-size:9px;background:rgba(59,130,246,0.15);color:var(--info);padding:1px 5px;border-radius:8px">🔒 ${(folder.allowedDepts || []).join(',') || '제한'}</span>`;
  if (folder.visibility === 'role') return ` <span style="font-size:9px;background:rgba(168,85,247,0.15);color:#7c3aed;padding:1px 5px;border-radius:8px">🔑 ${(folder.allowedRoles || []).map(roleLabel).join(',') || '제한'}</span>`;
  return '';
}

// ============== 🚨 사고 기록부 ==============
let INCIDENTS = [];
let _incEditingId = null;
let _incPendingFiles = [];

function clearIncidentFilters() {
  const f = document.getElementById('incFilterFrom');
  const t = document.getElementById('incFilterTo');
  const c = document.getElementById('incFilterCat');
  if (f) f.value = '';
  if (t) t.value = '';
  if (c) c.value = '';
  loadIncidents();
}

async function loadIncidents() {
  const from = document.getElementById('incFilterFrom')?.value;
  const to = document.getElementById('incFilterTo')?.value;
  const cat = document.getElementById('incFilterCat')?.value;
  const build = (sel) => {
    let q = sb.from('incidents').select(sel).order('occurred_at', { ascending: false }).order('id', { ascending: false });
    if (from) q = q.gte('occurred_at', from + 'T00:00:00+09:00');   // 한국 시간 기준
    if (to) q = q.lte('occurred_at', to + 'T23:59:59+09:00');
    if (cat) q = q.eq('category', cat);
    return q;
  };
  // 1차: 등록자(creator) 조인 포함
  let { data, error } = await sbFetchAll(() => build('*, creator:profiles!created_by(name, dept)'));
  if (error) {
    // 조인(FK) 문제 등으로 실패하면 기본 조회로 재시도 → 표는 정상 표시
    console.warn('사고 기록 조인 조회 실패, 기본 조회로 재시도:', error.message);
    ({ data, error } = await sbFetchAll(() => build('*')));
  }
  if (error) { console.error('사고 기록 로드 실패:', error); toast('사고 기록 로드 실패: ' + error.message, true); return; }
  INCIDENTS = data || [];
  console.log(`[사고기록] ${INCIDENTS.length}건 로드됨` + (from || to || cat ? ` (필터: ${from||'-'}~${to||'-'} ${cat||'전체'})` : ' (전체)'));
  renderIncidents();
}

function renderIncidents() {
  renderIncidentStats();
  // KPI
  const fmt = n => (n || 0).toLocaleString('ko-KR');
  const totalCost = INCIDENTS.reduce((s, r) => s + (r.cost || 0), 0);
  const byCat = {};
  INCIDENTS.forEach(r => { byCat[r.category] = (byCat[r.category] || 0) + 1; });
  const catSummary = Object.entries(byCat).map(([c, n]) => `${c} ${n}`).join(' · ') || '-';
  let topCat = '-', topCnt = 0;
  Object.entries(byCat).forEach(([c, n]) => { if (n > topCnt) { topCat = c; topCnt = n; } });
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.innerHTML = v; };
  setTxt('incTotalCount', INCIDENTS.length + '<span style="font-size:14px;color:var(--text-dim)">건</span>');
  setTxt('incCatSummary', catSummary);
  setTxt('incTotalCost', fmt(totalCost) + '<span style="font-size:14px;color:var(--text-dim)">원</span>');
  setTxt('incTopCat', topCat);
  setTxt('incTopCatCount', topCnt > 0 ? `${topCnt}건 발생` : '-');

  // 표
  const tbody = document.getElementById('incidentsBody');
  if (!tbody) return;
  if (INCIDENTS.length === 0) {
    tbody.innerHTML = `<tr><td colspan="11">${emptyState('등록된 사고 기록이 없습니다', 'tino', '오늘도 무사고! 👍')}</td></tr>`;
    return;
  }
  const catColor = { '세탁':'#0891b2', '화상':'#dc2626', '베임':'#ea580c', '골절':'#7c3aed', '도난':'#1e40af', '기타':'#6b7280' };
  tbody.innerHTML = INCIDENTS.map(r => {
    const dt = r.occurred_at ? new Date(r.occurred_at) : null;
    const p = n => String(n).padStart(2, '0');
    const dtStr = dt ? `${dt.getFullYear()}-${p(dt.getMonth()+1)}-${p(dt.getDate())}${(dt.getHours()||dt.getMinutes())?` ${p(dt.getHours())}:${p(dt.getMinutes())}`:''}` : '-';
    const color = catColor[r.category] || '#6b7280';
    const canEdit = r.created_by === S.user.uid || S.user.role === 'ADMIN' || S.user.role === 'HR';
    const atts = Array.isArray(r.attachments) ? r.attachments : [];
    const attHtml = atts.length > 0
      ? atts.map((a, i) => `<button class="btn btn-ghost btn-sm" onclick="downloadIncAttachment(${r.id}, ${i})" style="padding:1px 6px;font-size:11px" title="${esc(a.name||'')}">📎</button>`).join('')
      : '-';
    return `<tr>
      <td style="font-size:12px;white-space:nowrap">${dtStr}</td>
      <td><span style="background:${color}1a;color:${color};padding:2px 8px;border-radius:10px;font-size:11px;font-weight:600">${r.category}</span></td>
      <td style="font-size:12px">${esc(r.worksite) || '-'}</td>
      <td style="font-size:12px">${esc(r.manager_name) || '-'}</td>
      <td style="font-size:12px">${esc(r.worker_name) || '-'}</td>
      <td style="font-size:12px;max-width:180px">${esc(r.incident_desc) || '-'}</td>
      <td style="font-size:12px;max-width:150px">${esc(r.action_taken) || '-'}</td>
      <td style="font-size:12px;max-width:150px">${esc(r.result_desc) || '-'}</td>
      <td class="num" style="font-size:12px"><b>${fmt(r.cost)}</b>원</td>
      <td>${attHtml}</td>
      <td style="white-space:nowrap">${canEdit ? `<button class="btn btn-ghost btn-sm" onclick="openIncidentEdit(${r.id})" style="padding:2px 6px;font-size:11px">수정</button><button class="btn btn-ghost btn-sm" onclick="deleteIncident(${r.id})" style="padding:2px 6px;font-size:11px;color:#dc2626">삭제</button>` : ''}</td>
    </tr>`;
  }).join('');
}

// 사고 통계 (월별 막대 + 업장별 비용)
function renderIncidentStats() {
  const chartEl = document.getElementById('incMonthlyChart');
  const wsEl = document.getElementById('incWorksiteStats');
  if (!chartEl || !wsEl) return;
  const fmt = n => (n || 0).toLocaleString('ko-KR');

  // 월별 건수
  const byMonth = {};
  INCIDENTS.forEach(r => {
    if (!r.occurred_at) return;
    const ym = localDateOf(r.occurred_at).substring(0, 7);
    byMonth[ym] = (byMonth[ym] || 0) + 1;
  });
  const months = Object.keys(byMonth).sort();
  if (months.length === 0) {
    chartEl.innerHTML = '<div style="color:var(--text-dim);font-size:12px;align-self:center;width:100%;text-align:center">데이터 없음</div>';
  } else {
    const maxCnt = Math.max(...months.map(m => byMonth[m]));
    const multiYear = new Set(months.map(m => m.substring(0, 4))).size > 1;
    chartEl.innerHTML = months.map(m => {
      const cnt = byMonth[m];
      const h = Math.max(16, Math.round((cnt / maxCnt) * 84));
      const mo = parseInt(m.substring(5), 10);
      const yrCap = multiYear
        ? `<div style="font-size:11px;color:var(--text-faint);line-height:1;margin-top:1px">'${m.substring(2, 4)}</div>`
        : '';
      return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;min-width:38px">
        <div style="font-size:13px;font-weight:700;color:var(--accent)">${cnt}</div>
        <div style="width:100%;max-width:40px;height:${h}px;background:var(--accent);border-radius:5px 5px 0 0"></div>
        <div style="font-size:13px;font-weight:600;color:var(--text)">${mo}월</div>
        ${yrCap}
      </div>`;
    }).join('');
  }

  // 업장별 비용
  const byWs = {};
  INCIDENTS.forEach(r => {
    const w = r.worksite || '(미지정)';
    if (!byWs[w]) byWs[w] = { cnt: 0, cost: 0 };
    byWs[w].cnt++;
    byWs[w].cost += r.cost || 0;
  });
  const wsList = Object.entries(byWs).sort((a, b) => b[1].cost - a[1].cost);
  wsEl.innerHTML = wsList.length === 0
    ? '<div style="color:var(--text-dim)">데이터 없음</div>'
    : wsList.map(([w, v]) => `<div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--border);padding:2px 0">
        <span>${String(w).replace(/</g,'&lt;')} <span style="color:var(--text-dim)">(${v.cnt}건)</span></span>
        <b>${fmt(v.cost)}원</b>
      </div>`).join('');
}

function openIncidentAdd() {
  _incEditingId = null;
  _incPendingFiles = [];
  document.getElementById('incModalTitle').textContent = '🚨 사고 등록';
  const today = new Date();
  const p = n => String(n).padStart(2, '0');
  document.getElementById('incDate').value = `${today.getFullYear()}-${p(today.getMonth()+1)}-${p(today.getDate())}`;
  document.getElementById('incTime').value = '';
  document.getElementById('incCategory').value = '세탁';
  ['incWorksite','incManager','incWorker','incDesc','incAction','incResult','incCost'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('incFiles').value = '';
  document.getElementById('incFilesInfo').innerHTML = '';
  document.getElementById('incExistingFiles').innerHTML = '';
  openModal('incidentModal');
}

function openIncidentEdit(id) {
  const r = INCIDENTS.find(x => x.id === id);
  if (!r) return;
  _incEditingId = id;
  _incPendingFiles = [];
  document.getElementById('incModalTitle').textContent = '🚨 사고 수정';
  const dt = r.occurred_at ? new Date(r.occurred_at) : new Date();
  const p = n => String(n).padStart(2, '0');
  document.getElementById('incDate').value = `${dt.getFullYear()}-${p(dt.getMonth()+1)}-${p(dt.getDate())}`;
  document.getElementById('incTime').value = (dt.getHours() || dt.getMinutes()) ? `${p(dt.getHours())}:${p(dt.getMinutes())}` : '';
  document.getElementById('incCategory').value = r.category;
  document.getElementById('incWorksite').value = r.worksite || '';
  document.getElementById('incManager').value = r.manager_name || '';
  document.getElementById('incWorker').value = r.worker_name || '';
  document.getElementById('incDesc').value = r.incident_desc || '';
  document.getElementById('incAction').value = r.action_taken || '';
  document.getElementById('incResult').value = r.result_desc || '';
  document.getElementById('incCost').value = r.cost || '';
  document.getElementById('incFiles').value = '';
  document.getElementById('incFilesInfo').innerHTML = '';
  const atts = Array.isArray(r.attachments) ? r.attachments : [];
  document.getElementById('incExistingFiles').innerHTML = atts.length > 0
    ? '<b>기존 첨부:</b> ' + atts.map(a => `📎 ${esc(a.name||'')}`).join(' · ') + '<br><span style="color:var(--text-dim)">새 파일을 추가하면 기존 파일에 추가됩니다</span>'
    : '';
  openModal('incidentModal');
}

function onIncFilesChange() {
  const fs = document.getElementById('incFiles').files;
  _incPendingFiles = Array.from(fs);
  const info = document.getElementById('incFilesInfo');
  info.innerHTML = _incPendingFiles.map((f, i) => `${i+1}. ${esc(f.name)} · ${Math.round(f.size/1024)}KB`).join('<br>');
}

async function submitIncident() {
  const dateV = document.getElementById('incDate').value;
  const timeV = document.getElementById('incTime').value;
  const category = document.getElementById('incCategory').value;
  const desc = document.getElementById('incDesc').value.trim();
  if (!dateV) { toast('사고 일자를 입력해주세요', true); return; }
  if (!desc) { toast('사고 내용을 입력해주세요', true); return; }
  const occurredAt = `${dateV}T${timeV || '00:00'}:00+09:00`;
  const cost = parseInt(document.getElementById('incCost').value, 10) || 0;

  // 첨부 업로드
  let newAtts = [];
  if (_incPendingFiles.length > 0) {
    toast('첨부파일 업로드 중...');
    for (let i = 0; i < _incPendingFiles.length; i++) {
      const f = _incPendingFiles[i];
      const ext = f.name.includes('.') ? '.' + f.name.split('.').pop() : '';
      const path = `incidents/${Date.now()}_${i}${ext}`;
      const { error: upErr } = await sb.storage.from('documents').upload(path, f);
      if (upErr) { console.error(upErr); toast(`첨부 업로드 실패: ${esc(f.name)}`, true); return; }
      newAtts.push({ name: f.name, path, size: f.size });
    }
  }

  const row = {
    occurred_at: occurredAt,
    category,
    worksite: document.getElementById('incWorksite').value.trim() || null,
    manager_name: document.getElementById('incManager').value.trim() || null,
    worker_name: document.getElementById('incWorker').value.trim() || null,
    incident_desc: desc,
    action_taken: document.getElementById('incAction').value.trim() || null,
    result_desc: document.getElementById('incResult').value.trim() || null,
    cost,
  };

  if (_incEditingId) {
    const existing = INCIDENTS.find(x => x.id === _incEditingId);
    const existingAtts = existing && Array.isArray(existing.attachments) ? existing.attachments : [];
    row.attachments = [...existingAtts, ...newAtts];
    const { error } = await sb.from('incidents').update(row).eq('id', _incEditingId);
    if (error) { console.error(error); toast('수정 실패: ' + error.message, true); return; }
    toast('✓ 수정되었습니다');
  } else {
    row.created_by = S.user.uid;
    row.attachments = newAtts;
    const { error } = await sb.from('incidents').insert(row);
    if (error) { console.error(error); toast('등록 실패: ' + error.message, true); return; }
    toast('✓ 등록되었습니다');
  }
  closeModal('incidentModal');
  await loadIncidents();
}

async function deleteIncident(id) {
  const r = INCIDENTS.find(x => x.id === id);
  if (!r) return;
  if (!confirm('이 사고 기록을 삭제하시겠습니까?')) return;
  const atts = Array.isArray(r.attachments) ? r.attachments : [];
  if (atts.length > 0) {
    await sb.storage.from('documents').remove(atts.map(a => a.path)).catch(() => {});
  }
  const { error } = await sb.from('incidents').delete().eq('id', id);
  if (error) { console.error(error); toast('삭제 실패: ' + error.message, true); return; }
  toast('삭제되었습니다');
  await loadIncidents();
}

async function downloadIncAttachment(incId, attIdx) {
  const r = INCIDENTS.find(x => x.id === incId);
  if (!r) return;
  const atts = Array.isArray(r.attachments) ? r.attachments : [];
  const att = atts[attIdx];
  if (!att) return;
  toast('다운로드 중...');
  const { data, error } = await sb.storage.from('documents').download(att.path);
  if (error || !data) { toast('다운로드 실패', true); return; }
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = att.name;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function exportIncidentsExcel() {
  if (typeof XLSX === 'undefined') { toast('엑셀 라이브러리 로드 실패', true); return; }
  if (INCIDENTS.length === 0) { toast('다운로드할 데이터가 없습니다', true); return; }
  const p = n => String(n).padStart(2, '0');
  const rows = [['일자', '시간', '구분', '업장', '담당자', '근무자', '사고 내용', '조치', '결과', '발생 비용', '등록자']];
  let total = 0;
  INCIDENTS.forEach(r => {
    const dt = r.occurred_at ? new Date(r.occurred_at) : null;
    total += r.cost || 0;
    rows.push([
      dt ? `${dt.getFullYear()}-${p(dt.getMonth()+1)}-${p(dt.getDate())}` : '',
      dt && (dt.getHours() || dt.getMinutes()) ? `${p(dt.getHours())}:${p(dt.getMinutes())}` : '',
      r.category, r.worksite || '', r.manager_name || '', r.worker_name || '',
      r.incident_desc || '', r.action_taken || '', r.result_desc || '',
      r.cost || 0,
      r.creator ? r.creator.name : '',
    ]);
  });
  rows.push(['', '', '', '', '', '', '', '', '합계', total, '']);
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 11 }, { wch: 7 }, { wch: 7 }, { wch: 18 }, { wch: 9 }, { wch: 9 },
    { wch: 30 }, { wch: 24 }, { wch: 24 }, { wch: 11 }, { wch: 9 },
  ];
  const headerStyle = {
    font: { name: '맑은 고딕', sz: 11, bold: true },
    alignment: { horizontal: 'center', vertical: 'center' },
    fill: { patternType: 'solid', fgColor: { rgb: 'F2F2F2' } },
    border: { top: { style: 'thin' }, bottom: { style: 'thin' }, left: { style: 'thin' }, right: { style: 'thin' } },
  };
  for (let c = 0; c < 11; c++) {
    const addr = XLSX.utils.encode_cell({ r: 0, c });
    if (ws[addr]) ws[addr].s = headerStyle;
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '사고 기록부');
  const today = new Date();
  XLSX.writeFile(wb, `사고기록부_${today.getFullYear()}${p(today.getMonth()+1)}${p(today.getDate())}.xlsx`);
  toast('✓ 엑셀 다운로드 완료');
}

