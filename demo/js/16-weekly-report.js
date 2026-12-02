// SCV NET v2 · 16-weekly-report — index.html 에서 순서대로 불러옴 (순서 바꾸지 말 것)
// ============== 📋 주간 업무 ==============
let WEEKLY_REPORTS = [];           // 현재 주차의 보고서 목록
let _weeklyOffset = 0;             // 0=이번 주, -1=지난 주
let _weeklyFiles = [];             // 업로드 대기 파일 배열
let _weeklyUploadDept = null;      // 업로드 모달의 부서

// 해당 주의 월요일 0시 Date 반환
function getWeekStartDate(offset) {
  const now = new Date();
  const dow = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() + (dow === 0 ? -6 : 1 - dow) + (offset * 7));
  monday.setHours(0, 0, 0, 0);
  return monday;
}

function dateToYMD(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function fmtWeekRange(monday) {
  const sun = new Date(monday); sun.setDate(monday.getDate() + 6);
  return `${monday.getMonth()+1}/${monday.getDate()} ~ ${sun.getMonth()+1}/${sun.getDate()}`;
}

function getWeeklyTargetDepts() {
  // 모든 부서 (경영진 제외)
  return getAllDepts().filter(d => d && d !== '경영진');
}

async function loadWeeklyReports() {
  const monday = getWeekStartDate(_weeklyOffset);
  const wk = dateToYMD(monday);
  const { data, error } = await sb.from('weekly_reports')
    .select('*, uploader:profiles!uploader_id(name, position)')
    .eq('week_start', wk)
    .order('dept').order('created_at');
  if (error) { console.error('주간 업무 로드 실패:', error); toast('주간 업무 로드 실패', true); return; }
  WEEKLY_REPORTS = data || [];
  renderWeeklyReports();
}

function moveWeeklyWeek(delta) {
  _weeklyOffset += delta;
  loadWeeklyReports();
}

function resetWeeklyWeek() {
  _weeklyOffset = 0;
  loadWeeklyReports();
}

function renderWeeklyReports() {
  const monday = getWeekStartDate(_weeklyOffset);
  const lbl = document.getElementById('weeklyRangeLabel');
  if (lbl) {
    let prefix = '이번 주';
    if (_weeklyOffset === -1) prefix = '지난 주';
    else if (_weeklyOffset === 1) prefix = '다음 주';
    else if (_weeklyOffset < 0) prefix = `${Math.abs(_weeklyOffset)}주 전`;
    else if (_weeklyOffset > 0) prefix = `${_weeklyOffset}주 후`;
    lbl.textContent = `${prefix} · ${fmtWeekRange(monday)}`;
  }
  const todayBtn = document.getElementById('weeklyTodayBtn');
  if (todayBtn) todayBtn.style.display = (_weeklyOffset !== 0) ? '' : 'none';

  const grid = document.getElementById('weeklyGrid');
  if (!grid) return;
  const depts = getWeeklyTargetDepts();

  // 부서별로 파일 그룹화
  const byDept = {};
  WEEKLY_REPORTS.forEach(r => {
    if (!byDept[r.dept]) byDept[r.dept] = [];
    byDept[r.dept].push(r);
  });

  let completedDepts = 0;
  grid.innerHTML = depts.map(dept => {
    const files = byDept[dept] || [];
    const myDept = S.user && S.user.dept === dept;
    const isLeadOfDept = S.user && (S.user.role === 'LEAD' && myDept);
    const isAdmin = S.user && (S.user.role === 'ADMIN' || S.user.role === 'HR');
    const canUpload = isLeadOfDept || isAdmin;

    if (files.length > 0) {
      completedDepts++;
      const totalSize = files.reduce((s, f) => s + (f.size_bytes || 0), 0);
      const totalKB = Math.round(totalSize / 1024);
      const fileListHtml = files.map(r => {
        const sizeKB = Math.round((r.size_bytes || 0) / 1024);
        const created = r.created_at ? new Date(r.created_at) : null;
        const createdStr = created ? `${created.getMonth()+1}/${created.getDate()} ${String(created.getHours()).padStart(2,'0')}:${String(created.getMinutes()).padStart(2,'0')}` : '';
        return `<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:8px 0;border-top:1px solid rgba(16,185,129,0.30);font-size:12px">
          <div style="flex:1;min-width:0">
            <div style="font-weight:600;color:var(--success);word-break:break-all">📎 ${esc(r.filename)}</div>
            <div style="color:var(--text-dim);font-size:10px">${esc(r.uploader ? r.uploader.name : '?')} · ${sizeKB}KB · ${createdStr}</div>
          </div>
          <div style="display:flex;gap:4px;flex-shrink:0">
            <button class="btn btn-sm" onclick="previewWeeklyReport(${r.id})" style="padding:4px 12px;background:var(--accent);color:#fff;font-weight:600;border:none;border-radius:6px" title="미리보기">👁 보기</button>
            <button class="btn btn-ghost btn-sm" onclick="downloadWeeklyReport(${r.id})" style="padding:4px 8px" title="다운로드">📥</button>
            ${canUpload ? `<button class="btn btn-ghost btn-sm" onclick="deleteWeeklyReport(${r.id})" style="padding:4px 8px;color:#dc2626" title="삭제">✕</button>` : ''}
          </div>
        </div>`;
      }).join('');
      return `<div class="card" style="padding:14px;border:1px solid rgba(16,185,129,0.30);background:rgba(16,185,129,0.12)">
        <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:8px">
          <div style="font-size:14px;font-weight:700">${deptIcon(dept)} ${esc(dept)}</div>
          <span style="background:#10b981;color:white;padding:2px 8px;border-radius:10px;font-size:10px;font-weight:600">${files.length}건 · ${totalKB}KB</span>
        </div>
        ${fileListHtml}
        ${canUpload ? `<button class="btn btn-secondary btn-sm" onclick="openWeeklyUpload('${dept}')" style="margin-top:10px;width:100%">+ 파일 추가</button>` : ''}
      </div>`;
    } else {
      return `<div class="card" style="padding:14px;border:1px dashed #fca5a5;background:rgba(220,38,38,0.10)">
        <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:8px">
          <div style="font-size:14px;font-weight:700;color:#7f1d1d">${deptIcon(dept)} ${esc(dept)}</div>
          <span style="background:#dc2626;color:white;padding:2px 8px;border-radius:10px;font-size:10px;font-weight:600">미제출</span>
        </div>
        <div style="font-size:12px;color:#7f1d1d;margin-bottom:10px;line-height:1.5">아직 등록된 보고서가 없습니다</div>
        ${canUpload
          ? `<button class="btn btn-primary btn-sm" onclick="openWeeklyUpload('${dept}')" style="background:#dc2626;width:100%">+ 업로드</button>`
          : '<div style="font-size:11px;color:var(--text-faint)">팀장만 등록 가능</div>'}
      </div>`;
    }
  }).join('');

  const sum = document.getElementById('weeklyStatusSummary');
  if (sum) sum.textContent = `${completedDepts} / ${depts.length} 부서 등록 (${WEEKLY_REPORTS.length}개 파일)`;
  const zipBtn = document.getElementById('weeklyZipBtn');
  if (zipBtn) zipBtn.style.display = (completedDepts === depts.length && depts.length > 0) ? '' : 'none';
}

function openWeeklyUpload(dept) {
  _weeklyUploadDept = dept;
  _weeklyFiles = [];
  const monday = getWeekStartDate(_weeklyOffset);
  document.getElementById('weeklyUploadWeek').textContent = fmtWeekRange(monday) + ` (월요일 ${dateToYMD(monday)})`;
  document.getElementById('weeklyUploadDept').textContent = dept;
  document.getElementById('weeklyFile').value = '';
  document.getElementById('weeklyFileInfo').textContent = '';
  openModal('weeklyUploadModal');
}

function onWeeklyFileChange() {
  const fs = document.getElementById('weeklyFile').files;
  _weeklyFiles = Array.from(fs);
  const info = document.getElementById('weeklyFileInfo');
  if (_weeklyFiles.length === 0) { info.innerHTML = ''; return; }
  info.innerHTML = _weeklyFiles.map((f, i) =>
    `<div style="padding:2px 0">${i+1}. ${esc(f.name)} · ${Math.round(f.size/1024)}KB</div>`
  ).join('') + `<div style="margin-top:4px;font-weight:600;color:var(--accent)">총 ${_weeklyFiles.length}개 파일</div>`;
}

async function submitWeeklyReport() {
  if (!_weeklyFiles || _weeklyFiles.length === 0) { toast('파일을 선택해주세요', true); return; }
  if (!_weeklyUploadDept) { toast('부서 정보가 없습니다', true); return; }
  const monday = getWeekStartDate(_weeklyOffset);
  const wk = dateToYMD(monday);

  let okCount = 0, failCount = 0;
  for (let i = 0; i < _weeklyFiles.length; i++) {
    const file = _weeklyFiles[i];
    toast(`업로드 중... (${i+1}/${_weeklyFiles.length}) ${file.name}`);
    const ext = file.name.includes('.') ? '.' + file.name.split('.').pop() : '';
    const path = `weekly/${wk}/${Date.now()}_${i}${ext}`;
    const { error: upErr } = await sb.storage.from('documents').upload(path, file);
    if (upErr) { console.error(upErr); failCount++; continue; }
    const { error: insErr } = await sb.from('weekly_reports').insert({
      week_start: wk,
      dept: _weeklyUploadDept,
      uploader_id: S.user.uid,
      filename: file.name,
      storage_path: path,
      size_bytes: file.size,
      mime_type: file.type || null,
    });
    if (insErr) {
      console.error(insErr);
      await sb.storage.from('documents').remove([path]).catch(() => {});
      failCount++;
    } else {
      okCount++;
    }
  }
  if (okCount > 0) toast(`✓ ${okCount}개 파일 업로드 완료${failCount > 0 ? ` (${failCount}개 실패)` : ''}`);
  else toast(`업로드 실패 (${failCount}개)`, true);
  closeModal('weeklyUploadModal');
  await loadWeeklyReports();
}

// 주간보고 미리보기: 시트 탭 전환
function switchPreviewSheet(btn) {
  const idx = btn.dataset.sheetIdx;
  const root = btn.closest('.modal-body');
  if (!root) return;
  root.querySelectorAll('.wr-sheet-tab').forEach(t => t.classList.toggle('active', t.dataset.sheetIdx === idx));
  root.querySelectorAll('.wr-sheet-panel').forEach(p => { p.style.display = p.dataset.sheetIdx === idx ? 'block' : 'none'; });
}

// 주간보고 미리보기 (xlsx→표 / 이미지 / pdf / 기타는 다운로드 안내)
async function previewWeeklyReport(id) {
  const r = WEEKLY_REPORTS.find(x => x.id === id);
  if (!r) return;
  const ext = (r.filename.split('.').pop() || '').toLowerCase();
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.style.display = 'flex';
  backdrop.innerHTML = `<div class="modal" style="max-width:900px;width:94vw;max-height:90vh;display:flex;flex-direction:column">
    <div class="modal-header">
      <div class="modal-title" style="font-size:15px;word-break:break-all">👁 ${esc(r.filename)}</div>
      <div style="display:flex;gap:8px;align-items:center">
        <button class="btn btn-secondary btn-sm" onclick="downloadWeeklyReport(${r.id})">📥 다운로드</button>
        <button class="modal-close">✕</button>
      </div>
    </div>
    <div class="modal-body" id="wrPreviewBody" style="flex:1;overflow:auto"><div style="text-align:center;padding:40px;color:var(--text-dim)">불러오는 중…</div></div>
  </div>`;
  backdrop.querySelector('.modal-close').onclick = () => backdrop.remove();
  backdrop.onclick = (e) => { if (e.target === backdrop) backdrop.remove(); };
  document.body.appendChild(backdrop);
  const body = backdrop.querySelector('#wrPreviewBody');

  try {
    const { data, error } = await sb.storage.from('documents').download(r.storage_path);
    if (error || !data) throw error || new Error('다운로드 실패');

    if (['xlsx', 'xls', 'csv'].includes(ext)) {
      const buf = await data.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array', cellStyles: true });
      const names = wb.SheetNames;
      // 각 시트를 표 HTML로 미리 렌더 (범위 제한 포함)
      const sheetTable = (name) => {
        const ws = wb.Sheets[name];
        const ref = ws['!ref'] || 'A1';
        const range = XLSX.utils.decode_range(ref);
        const maxRows = Math.min(range.e.r, range.s.r + 300);
        const maxCols = Math.min(range.e.c, range.s.c + 40);
        // 병합 정보 → 조회 맵 구성 (앵커 셀엔 rowspan/colspan, 나머지 셀은 skip)
        const merges = ws['!merges'] || [];
        const anchor = {};   // "r,c" → {rs, cs}
        const skip = {};     // "r,c" → true (병합에 흡수된 셀)
        merges.forEach(m => {
          anchor[`${m.s.r},${m.s.c}`] = { rs: m.e.r - m.s.r + 1, cs: m.e.c - m.s.c + 1 };
          for (let r = m.s.r; r <= m.e.r; r++) for (let c = m.s.c; c <= m.e.c; c++) {
            if (r !== m.s.r || c !== m.s.c) skip[`${r},${c}`] = true;
          }
        });
        // 실제 내용(값 or 병합)이 있는 마지막 행·열을 찾아 빈 영역 잘라내기
        let lastRow = range.s.r, lastCol = range.s.c;
        for (let r = range.s.r; r <= maxRows; r++) {
          for (let c = range.s.c; c <= maxCols; c++) {
            const cell = ws[XLSX.utils.encode_cell({ r, c })];
            const hasVal = cell && (cell.v != null && String(cell.v) !== '');
            if (hasVal) { if (r > lastRow) lastRow = r; if (c > lastCol) lastCol = c; }
          }
        }
        // 병합 끝 지점도 포함
        merges.forEach(m => { if (m.e.r > lastRow) lastRow = m.e.r; if (m.e.c > lastCol) lastCol = m.e.c; });
        lastRow = Math.min(lastRow, maxRows);
        lastCol = Math.min(lastCol, maxCols);
        // 원본 열 너비(!cols) 수집
        const cols = ws['!cols'] || [];
        const colPx = [];
        for (let c = range.s.c; c <= lastCol; c++) {
          const cw = cols[c];
          let px = 46;
          if (cw) { if (cw.wpx) px = cw.wpx; else if (cw.wch) px = Math.round(cw.wch * 7 + 5); }
          colPx.push(px);
        }
        // 표 전체 폭이 모달 폭을 넘으면 비율 유지하며 축소 → 가로 스크롤 제거
        const AVAIL = 840;   // 모달 내부 가용 폭(px)
        const totalPx = colPx.reduce((s, p) => s + p, 0);
        const scale = totalPx > AVAIL ? AVAIL / totalPx : 1;
        let colgroup = '<colgroup>';
        colPx.forEach(px => {
          colgroup += `<col style="width:${Math.max(Math.round(px * scale), 6)}px">`;
        });
        colgroup += '</colgroup>';
        let rows = '';
        for (let r = range.s.r; r <= lastRow; r++) {
          let cells = '';
          for (let c = range.s.c; c <= lastCol; c++) {
            if (skip[`${r},${c}`]) continue;
            const cell = ws[XLSX.utils.encode_cell({ r, c })];
            let v = '';
            let alignStyle = '';
            if (cell) {
              v = cell.w != null ? cell.w : (cell.v != null ? String(cell.v) : '');
              const al = cell.s && cell.s.alignment;
              if (al && al.horizontal) alignStyle = `text-align:${al.horizontal};`;
            }
            const a = anchor[`${r},${c}`];
            let rs = a ? a.rs : 1, cs = a ? a.cs : 1;
            rs = Math.min(rs, lastRow - r + 1);
            cs = Math.min(cs, lastCol - c + 1);
            // 병합 없는 셀인데 내용이 열 폭보다 길면, 오른쪽 빈 칸들을 흡수해 넓게 표시
            // (엑셀에서 좁은 셀 글자가 옆으로 넘쳐 보이는 동작 재현)
            if (!a && v && v.length > 4) {
              const colW = (cols[c] && cols[c].wpx) ? cols[c].wpx : 46;
              let need = v.length * 13;
              let acc = colW, spanCnt = 1;
              let cc = c + 1;
              while (acc < need && cc <= lastCol && spanCnt < 12) {
                const nextCell = ws[XLSX.utils.encode_cell({ r, cc })];
                const nextEmpty = !(nextCell && nextCell.v != null && String(nextCell.v) !== '');
                if (!nextEmpty || skip[`${r},${cc}`] || anchor[`${r},${cc}`]) break;
                acc += (cols[cc] && cols[cc].wpx) ? cols[cc].wpx : 46;
                spanCnt++; cc++;
              }
              if (spanCnt > 1) { cs = spanCnt; for (let k = c + 1; k < c + spanCnt; k++) skip[`${r},${k}`] = true; }
            }
            const spanAttr = `${rs > 1 ? ` rowspan="${rs}"` : ''}${cs > 1 ? ` colspan="${cs}"` : ''}`;
            cells += `<td${spanAttr} style="${alignStyle}">${esc(String(v).slice(0, 500))}</td>`;
          }
          if (cells) rows += `<tr>${cells}</tr>`;
        }
        const truncNote = (range.e.r > maxRows || range.e.c > maxCols)
          ? `<div style="font-size:11px;color:var(--text-faint);margin-bottom:6px">※ 큰 표라 일부만 표시됩니다. 전체는 다운로드해서 확인하세요.</div>` : '';
        return `${truncNote}<div class="wr-preview-sheet"><table>${colgroup}${rows}</table></div>`;
      };

      if (names.length === 0) {
        body.innerHTML = '<div style="padding:20px;color:var(--text-dim)">빈 파일입니다.</div>';
      } else if (names.length === 1) {
        body.innerHTML = sheetTable(names[0]);
      } else {
        // 여러 시트 → 탭으로 전환
        const tabs = names.map((nm, i) =>
          `<button class="wr-sheet-tab${i === 0 ? ' active' : ''}" data-sheet-idx="${i}" onclick="switchPreviewSheet(this)">${esc(nm)}</button>`
        ).join('');
        const panels = names.map((nm, i) =>
          `<div class="wr-sheet-panel" data-sheet-idx="${i}" style="display:${i === 0 ? 'block' : 'none'}">${sheetTable(nm)}</div>`
        ).join('');
        body.innerHTML = `<div class="wr-sheet-tabs">${tabs}</div>${panels}`;
      }
    } else if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) {
      const url = URL.createObjectURL(data);
      body.innerHTML = `<img src="${url}" style="max-width:100%;height:auto;display:block;margin:0 auto">`;
    } else if (ext === 'pdf') {
      const url = URL.createObjectURL(data);
      body.innerHTML = `<iframe src="${url}" style="width:100%;height:70vh;border:none"></iframe>`;
    } else {
      body.innerHTML = `<div style="text-align:center;padding:40px;color:var(--text-dim)">
        이 형식(.${esc(ext)})은 미리보기를 지원하지 않아요.<br>다운로드해서 확인해주세요.</div>`;
    }
  } catch (e) {
    console.error('미리보기 실패:', e);
    body.innerHTML = `<div style="text-align:center;padding:40px;color:#dc2626">미리보기를 불러오지 못했습니다.<br><span style="font-size:12px;color:var(--text-dim)">${esc(e.message || '')}</span></div>`;
  }
}

async function downloadWeeklyReport(id) {
  const r = WEEKLY_REPORTS.find(x => x.id === id);
  if (!r) return;
  toast('다운로드 중...');
  const { data, error } = await sb.storage.from('documents').download(r.storage_path);
  if (error || !data) { console.error(error); toast('다운로드 실패', true); return; }
  await sb.from('weekly_reports').update({ download_count: (r.download_count || 0) + 1 }).eq('id', id);
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = r.filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

async function deleteWeeklyReport(id) {
  const r = WEEKLY_REPORTS.find(x => x.id === id);
  if (!r) return;
  if (!confirm(`"${esc(r.filename)}" 파일을 삭제하시겠습니까?`)) return;
  await sb.storage.from('documents').remove([r.storage_path]).catch(() => {});
  const { error } = await sb.from('weekly_reports').delete().eq('id', id);
  if (error) { console.error(error); toast('삭제 실패: ' + error.message, true); return; }
  toast('삭제되었습니다');
  await loadWeeklyReports();
}

async function downloadAllWeeklyReports() {
  if (typeof JSZip === 'undefined') { toast('ZIP 라이브러리 로드 실패', true); return; }
  if (WEEKLY_REPORTS.length === 0) { toast('다운로드할 파일이 없습니다', true); return; }
  toast(`${WEEKLY_REPORTS.length}개 파일 압축 중...`);
  const zip = new JSZip();
  for (const r of WEEKLY_REPORTS) {
    try {
      const { data, error } = await sb.storage.from('documents').download(r.storage_path);
      if (error || !data) { console.warn('다운로드 실패:', r.dept, error); continue; }
      const safeName = r.filename.replace(/[/\\?%*:|"<>]/g, '_');
      const folder = zip.folder(r.dept);
      // 같은 부서에 같은 파일명이 있을 경우를 대비해 충돌 처리
      let fileName = safeName;
      let counter = 1;
      while (folder.file(fileName)) {
        const dotIdx = safeName.lastIndexOf('.');
        if (dotIdx > 0) {
          fileName = safeName.substring(0, dotIdx) + `(${counter})` + safeName.substring(dotIdx);
        } else {
          fileName = safeName + `(${counter})`;
        }
        counter++;
      }
      folder.file(fileName, data);
    } catch (e) {
      console.warn(e);
    }
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const monday = getWeekStartDate(_weeklyOffset);
  const fname = `주간업무_${dateToYMD(monday)}.zip`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fname;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(a.href);
  toast('✓ 압축 파일 다운로드 완료');
}

async function loadFiles() {
  if (FOLDERS.length === 0) await loadFolders();
  const { data, error } = await sbFetchAll(() => sb.from('files')
    .select('id, folder_id, filename, storage_path, size_bytes, mime_type, download_count, description, password_hash, created_at, uploader:profiles!uploader_id(name)')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false }));
  if (error) { console.error('파일 로드 실패:', error); return; }
  FILES.length = 0;
  (data || []).forEach(r => {
    const folder = FOLDERS.find(f => f.id === r.folder_id);
    FILES.push({
      id: r.id,
      folderId: r.folder_id,
      folderName: folder ? folder.name : '기타',
      filename: r.filename,
      storagePath: r.storage_path,
      sizeBytes: r.size_bytes,
      uploader: r.uploader ? r.uploader.name : '?',
      downloadCount: r.download_count || 0,
      description: r.description || '',
      passwordHash: r.password_hash || null,
      date: localDateOf(r.created_at),
    });
  });
}

function renderFolderTabs() {
  const el = document.getElementById('folderTabs');
  if (!el) return;
  const active = el.querySelector('.chip.active')?.dataset.folder || '';
  const visible = getAccessibleFolders();
  el.innerHTML = `<div class="chip ${active===''?'active':''}" data-folder="">📂 전체</div>`
    + visible.map(f => `<div class="chip ${String(active)===String(f.id)?'active':''}" data-folder="${f.id}">📁 ${esc(f.name)}${folderPermBadge(f)}</div>`).join('');
  el.querySelectorAll('.chip').forEach(c => {
    c.addEventListener('click', () => {
      el.querySelectorAll('.chip').forEach(x => x.classList.toggle('active', x === c));
      renderFiles(c.dataset.folder);
    });
  });
}

function renderFiles(folderId = '') {
  const el = document.getElementById('fileList');
  if (!el) return;
  const list = folderId ? FILES.filter(f => String(f.folderId) === String(folderId)) : FILES;
  if (list.length === 0) {
    el.innerHTML = emptyState('이 폴더에 파일이 없습니다', 'kkebi');
    return;
  }
  el.innerHTML = list.map(f => `
    <div class="file-row" onclick="openFileDetail(${f.id})" style="cursor:pointer">
      <div class="file-icon">${fileIcon(f.filename)}</div>
      <div style="flex:1;min-width:0">
        <div class="file-name">${esc(f.filename)}</div>
        <div class="file-meta">📁 ${f.folderName} · ${f.uploader} · 다운로드 ${f.downloadCount}회</div>
      </div>
      <div class="file-size file-meta-extra">${formatBytes(f.sizeBytes)}</div>
      <div class="file-date file-meta-extra">${f.date}</div>
      <div style="font-size:15px;color:var(--text-dim)">›</div>
    </div>`).join('');
}

let currentFileId = null;
function openFileDetail(id) {
  const f = FILES.find(x => x.id === id);
  if (!f) return;
  currentFileId = id;
  document.getElementById('fdModalTitle').textContent = `${fileIcon(f.filename)} ${esc(f.filename)}`;
  document.getElementById('fdModalBody').innerHTML = `
    <div style="display:flex;flex-direction:column;gap:10px;font-size:13px">
      <div><span style="color:var(--text-dim);width:80px;display:inline-block">폴더</span> ${f.folderName}</div>
      <div><span style="color:var(--text-dim);width:80px;display:inline-block">크기</span> ${formatBytes(f.sizeBytes)}</div>
      <div><span style="color:var(--text-dim);width:80px;display:inline-block">업로더</span> ${f.uploader}</div>
      <div><span style="color:var(--text-dim);width:80px;display:inline-block">등록일</span> ${f.date}</div>
      <div><span style="color:var(--text-dim);width:80px;display:inline-block">다운로드</span> ${f.downloadCount}회</div>
      ${f.description
        ? `<div style="margin-top:6px;padding:12px;background:var(--bg-2);border-radius:8px"><div style="color:var(--text-dim);font-size:12px;margin-bottom:4px">📝 설명</div><div style="line-height:1.6">${f.description.replace(/\n/g, '<br>')}</div></div>`
        : '<div style="margin-top:6px;color:var(--text-faint);font-size:12px">등록된 설명이 없습니다</div>'}
    </div>`;
  const canDelete = S.user && (S.user.role === 'ADMIN' || S.user.role === 'HR');
  document.getElementById('fdModalFooter').innerHTML = `
    <button class="btn btn-secondary" onclick="closeModal('fileDetailModal')">닫기</button>
    ${canDelete ? `<button class="btn btn-danger" onclick="deleteFileFromModal()">🗑️ 삭제</button>` : ''}
    <button class="btn btn-primary" onclick="downloadFile(${id})">📥 다운로드</button>`;
  openModal('fileDetailModal');
}

function deleteFileFromModal() {
  if (currentFileId == null) return;
  const id = currentFileId;
  closeModal('fileDetailModal');
  deleteFile(id);
}

function openFileUpload() {
  selectedUploadFile = null;
  document.getElementById('fileInput').value = '';
  document.getElementById('fileName').value = '';
  document.getElementById('fileSize').value = '';
  const desc = document.getElementById('fileDesc');
  if (desc) desc.value = '';
  const pwd = document.getElementById('filePassword');
  if (pwd) pwd.value = '';
  const sel = document.getElementById('fileFolder');
  sel.innerHTML = getAccessibleFolders().map(f => `<option value="${f.id}">📁 ${esc(f.name)}</option>`).join('');
  openModal('fileUploadModal');
}

// SHA-256 해시 (Web Crypto API)
async function sha256(text) {
  const buf = new TextEncoder().encode(text);
  const hashBuf = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hashBuf))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

function handleFileSelect(event) {
  const file = event.target.files[0];
  if (!file) { selectedUploadFile = null; return; }
  selectedUploadFile = file;
  document.getElementById('fileName').value = file.name;
  document.getElementById('fileSize').value = formatBytes(file.size);
}

async function submitFile() {
  if (!selectedUploadFile) { toast('업로드할 파일을 선택해주세요', true); return; }
  const displayName = document.getElementById('fileName').value.trim() || selectedUploadFile.name;
  const folderId = parseInt(document.getElementById('fileFolder').value, 10);
  if (!folderId) { toast('폴더를 선택해주세요', true); return; }
  const description = document.getElementById('fileDesc').value.trim();
  const passwordRaw = document.getElementById('filePassword').value;
  const passwordHash = passwordRaw ? await sha256(passwordRaw) : null;
  const ext = selectedUploadFile.name.includes('.') ? '.' + selectedUploadFile.name.split('.').pop() : '';
  const storagePath = `${S.user.uid}/${Date.now()}${ext}`;
  toast('파일 업로드 중...');
  // 1. Storage 업로드
  const { error: upErr } = await sb.storage.from('documents').upload(storagePath, selectedUploadFile);
  if (upErr) { console.error('업로드 실패:', upErr); toast('업로드 실패: ' + upErr.message, true); return; }
  // 2. files 테이블 INSERT
  const { error: dbErr } = await sb.from('files').insert({
    folder_id: folderId,
    filename: displayName,
    storage_path: storagePath,
    size_bytes: selectedUploadFile.size,
    mime_type: selectedUploadFile.type || null,
    uploader_id: S.user.uid,
    download_count: 0,
    description: description || null,
    password_hash: passwordHash,
  });
  if (dbErr) {
    console.error('파일 등록 실패:', dbErr);
    toast('파일 등록 실패: ' + dbErr.message, true);
    await sb.storage.from('documents').remove([storagePath]); // 롤백
    return;
  }
  closeModal('fileUploadModal');
  selectedUploadFile = null;
  await loadFiles();
  const activeFolder = document.querySelector('#folderTabs .chip.active')?.dataset.folder || '';
  renderFiles(activeFolder);
  toast(`✓ "${displayName}"이(가) 업로드되었습니다`);
}

