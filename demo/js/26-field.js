// SCV NET v2 · 26-field — 현장: 근무자 급여 인상(→ 인사팀) · 펑크율(→ 기획팀)
//   업장 담당자가 표에 바로 입력(엑셀 붙여넣기 가능) → 제출(받는 곳 고정 + 참조)
//   마감 매달 10일 (지나도 제출 가능 · '늦은 제출' 표시)
//   받는 팀: 검수/확인 완료 · 수정 요청 · 원래 엑셀 양식 그대로 내려받기 (건별 · 월 전체 · 펑크율은 올해 누적)
//   DB: field_reports (sql/field_reports.sql)

const FR_CONF = {
  raise: {
    label: '근무자 급여 인상', short: '급여 인상', to: '인사팀', doneWord: '검수 완료', inboxWord: '받은 요청',
    file: '시급인상표', template: 'templates/raise.xlsx',
    defaultPeriod: () => frMonthKey(new Date()),                     // 이번 달 인상분 → 이번 달 10일 마감
    deadline: p => frDeadlineOf(p, 0),
  },
  punk: {
    label: '펑크율', short: '펑크율', to: '기획팀', doneWord: '확인 완료', inboxWord: '받은 보고',
    file: '펑크율', template: 'templates/punk.xlsx',
    defaultPeriod: () => frAddMonths(frMonthKey(new Date()), -1),    // 지난달 실적 → 이번 달 10일 마감
    deadline: p => frDeadlineOf(p, 1),
  },
};

// 표 칸 정의 (t: text·int·date·ox(O/X)·oxd(O/X/-)·digits6·venue, auto: 자동 계산)
const FR_COLS = {
  raise: [
    { k: 'venue', l: '업장', g: '기본 정보', t: 'text', w: 150, req: true },
    { k: 'manager', l: '업장 담당자', g: '기본 정보', t: 'text', w: 90 },
    { k: 'name', l: '이름', g: '기본 정보', t: 'text', w: 84, req: true },
    { k: 'position', l: '포지션', g: '기본 정보', t: 'text', w: 72 },
    { k: 'rrn6', l: '주민번호 앞자리', g: '기본 정보', t: 'digits6', w: 100 },
    { k: 'biz', l: '사업소득', g: '기본 정보', t: 'ox', w: 66 },
    { k: 'curBill', l: '청구시급', g: '현재', t: 'int', w: 78 },
    { k: 'curReal', l: '실제 시급', g: '현재', t: 'int', w: 78 },
    { k: 'curPay', l: '지급 시급', g: '현재', t: 'int', w: 78 },
    { k: 'curIrr', l: '비정기', g: '현재', auto: r => frIrr(r.curReal, r.curPay) },
    { k: 'newBill', l: '청구시급', g: '인상 요청', t: 'int', w: 78 },
    { k: 'newReal', l: '실제 시급', g: '인상 요청', t: 'int', w: 78 },
    { k: 'newPay', l: '지급 시급', g: '인상 요청', t: 'int', w: 78 },
    { k: 'newIrr', l: '비정기', g: '인상 요청', auto: r => frIrr(r.newReal, r.newPay) },
    { k: 'irrChg', l: '비정기 변동', g: '자동 계산', auto: r => frIrrChange(r) },
    { k: 'raiseAmt', l: '인상 시급', g: '자동 계산', auto: r => frRaiseAmtText(r) },
    { k: 'docParent', l: '부·동', g: '서류', t: 'oxd', w: 58 },
    { k: 'docHealth', l: '보건증', g: '서류', t: 'oxd', w: 58 },
    { k: 'docContract', l: '계약서', g: '서류', t: 'oxd', w: 58 },
    { k: 'reason', l: '사유', g: '기타', t: 'text', w: 170 },
    { k: 'startDate', l: '인상 시작일', g: '기타', t: 'date', w: 136 },
    { k: 'prevDate', l: '이전 인상일', g: '기타', t: 'text', w: 104, ph: '- 또는 날짜' },
  ],
  punk: [
    { k: 'date', l: '근무 날짜', t: 'date', w: 132, req: true },
    { k: 'venue', l: '업장', t: 'venue', w: 170, req: true },
    { k: 'order', l: '수주 (추가 포함)', t: 'int', w: 92, req: true },
    { k: 'input', l: '투입 인원', t: 'int', w: 80, req: true },
    { k: 'week', l: '주차', auto: r => { const w = frWeekOfMonth(r.date); return w ? w + '주차' : ''; } },
    { k: 'over', l: '오버', auto: r => (r.order === '' || r.input === '' || r.order == null || r.input == null) ? '' : String(Math.max(frNum(r.input) - frNum(r.order), 0)) },
    { k: 'punkN', l: '펑크', auto: r => (r.order === '' || r.input === '' || r.order == null || r.input == null) ? '' : String(Math.max(frNum(r.order) - frNum(r.input), 0)) },
  ],
};
// 엑셀에서 한 줄을 통째로 복사해 붙여넣을 때의 칸 순서 (null = 엑셀의 자동 칸, 건너뜀)
const FR_PASTE_ORDER = {
  raise: ['venue', 'manager', 'name', 'position', 'rrn6', 'biz', 'curBill', 'curReal', 'curPay', null, 'newBill', 'newReal', 'newPay', null, null, null, 'docParent', 'docHealth', 'docContract', 'reason', 'startDate', null, 'prevDate'],
  punk: ['date', 'venue', 'order', 'input'],
};

// ── 작은 도우미 ──
function frMonthKey(d) { return `${d.getFullYear()}-${padN(d.getMonth() + 1)}`; }
function frAddMonths(key, n) { const [y, m] = key.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return frMonthKey(d); }
function frDeadlineOf(period, addM) { const [y, m] = frAddMonths(period, addM).split('-').map(Number); return new Date(y, m - 1, 10, 23, 59, 59); }
function frPeriodLabel(p) { const [y, m] = p.split('-').map(Number); return `${y}년 ${m}월분`; }
function frNum(v) { if (v === null || v === undefined || v === '') return 0; const n = Number(String(v).replace(/[^0-9.-]/g, '')); return isNaN(n) ? 0 : n; }
function frFmt(n) { return Number(n || 0).toLocaleString('ko-KR'); }
function frHas(v) { return !(v === null || v === undefined || String(v).trim() === ''); }
function frIrr(real, pay) { if (!frHas(real) && !frHas(pay)) return ''; return frNum(real) - frNum(pay) === 0 ? 'X' : 'O'; }
function frIrrChange(r) { const a = frIrr(r.curReal, r.curPay), b = frIrr(r.newReal, r.newPay); if (!a && !b) return ''; return a === b ? '변동없음' : '변동'; }
function frRaiseAmt(r) { return frNum(r.newReal) - frNum(r.curReal); }   // 인상 시급 = 인상 후 실제 − 현재 실제
function frRaiseAmtText(r) { if (!frHas(r.newReal) && !frHas(r.curReal)) return ''; const n = frRaiseAmt(r); return (n > 0 ? '+' : '') + frFmt(n); }
// 엑셀: WEEKNUM(d,2) − WEEKNUM(그 달 1일,2) + 1  (월요일 시작)
function frWeekOfMonth(ds) {
  const d = frParseDate(ds); if (!d) return 0;
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const off = (first.getDay() + 6) % 7;     // 월=0 … 일=6
  return Math.floor((d.getDate() - 1 + off) / 7) + 1;
}
function frParseDate(v) {
  if (!frHas(v)) return null;
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if (m) { const d = new Date(+m[1], +m[2] - 1, +m[3]); return isNaN(d) ? null : d; }
  if (/^\d{5}$/.test(s)) { const d = new Date(Math.round((+s - 25569) * 864e5)); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); }  // 엑셀 날짜 숫자
  return null;
}
function frDateKey(d) { return d ? dKey(d.getFullYear(), d.getMonth() + 1, d.getDate()) : ''; }
function frNormDate(v, period) {
  if (!frHas(v)) return '';
  const s = String(v).trim();
  const md = s.match(/^(\d{1,2})[./-](\d{1,2})$/);            // "11/7" → 그 기간의 연도
  if (md && period) return dKey(+period.slice(0, 4), +md[1], +md[2]);
  const d = frParseDate(s); return d ? frDateKey(d) : s;
}
function frNormalize(col, v, period) {
  if (v === null || v === undefined) return '';
  let s = String(v).replace(/\r/g, '').trim();
  if (col.t === 'int') return s.replace(/[^0-9-]/g, '');
  if (col.t === 'digits6') return s.replace(/\D/g, '').slice(0, 6);
  if (col.t === 'ox' || col.t === 'oxd') { s = s.toUpperCase(); if (s === 'Ｏ' || s === '○') s = 'O'; if (s === 'Ｘ' || s === '×') s = 'X'; if (col.t === 'ox' && s === '-') s = ''; return ['O', 'X', '-'].includes(s) ? s : ''; }
  if (col.t === 'date') return frNormDate(s, period);
  return s;
}
function frIsReviewer(kind) {
  const u = S.user; if (!u) return false;
  return u.role === 'ADMIN' || u.dept === FR_CONF[kind].to || (kind === 'raise' && u.role === 'HR');
}
function frEmpName(uid) { const e = EMPLOYEES.find(x => x.uid === uid); return e ? e.name : '(알 수 없음)'; }
function frEmpDept(uid) { const e = EMPLOYEES.find(x => x.uid === uid); return e ? e.dept : ''; }
function frStatusChip(r) {
  const m = { draft: '작성 중', submitted: '검토 대기', returned: '수정 요청', done: FR_CONF[r.kind].doneWord };
  return `<span class="fr-st ${r.status}">${m[r.status] || r.status}</span>` + (r.is_late ? ' <span class="fr-st late">늦은 제출</span>' : '');
}
function frBlankRow(kind) {
  const r = {}; FR_COLS[kind].filter(c => !c.auto).forEach(c => r[c.k] = '');
  if (kind === 'raise') r.manager = S.user ? S.user.name : '';
  return r;
}
function frRowEmpty(kind, r) { return FR_COLS[kind].filter(c => !c.auto && c.k !== 'manager').every(c => !frHas(r[c.k])); }

// ── 상태 ──
const FR = {
  raise: { tab: 'write', period: null, ed: null, mine: [], inbox: [], prevInbox: [], sel: null, loaded: false, busy: false },
  punk: { tab: 'write', period: null, ed: null, mine: [], inbox: [], prevInbox: [], sel: null, loaded: false, busy: false },
};
let FR_VENUES = [];

async function frEnter(kind) {
  const st = FR[kind];
  if (!st.period) st.period = FR_CONF[kind].defaultPeriod();
  frRender(kind, true);
  try {
    if (kind === 'punk' && !FR_VENUES.length) await frLoadVenues();
    await frLoadMine(kind);
    if (!st.ed || st.ed.period !== st.period) frOpenEditor(kind, st.period);
    if (frIsReviewer(kind)) await frLoadInbox(kind);
    st.loaded = true;
  } catch (e) {
    console.error('현장 자료 불러오기 실패:', e);
    const msg = String((e && (e.message || e.code)) || e);
    if (/field_reports|does not exist|42P01|PGRST20[0-9]|schema cache/i.test(msg)) toast('DB 준비가 안 됐어요. 관리자가 field_reports.sql 을 먼저 실행해야 해요', true);
    else toast('자료를 불러오지 못했어요: ' + msg, true);
  }
  frRender(kind);
  frRefreshBadges();
}

async function frLoadVenues() {
  try {
    const { data } = await sb.from('app_settings').select('value').eq('key', 'punk_venues').maybeSingle();
    if (data && Array.isArray(data.value)) FR_VENUES = data.value.map(String);
  } catch (e) { console.warn('업장 목록 불러오기 실패:', e); }
}
async function frLoadMine(kind) {
  const uid = S.user.uid;
  const { data, error } = await sb.from('field_reports').select('*').eq('kind', kind)
    .or(`author_id.eq.${uid},cc_ids.cs.{${uid}}`).order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  FR[kind].mine = data || [];
}
async function frLoadInbox(kind) {
  const st = FR[kind];
  const prev = frAddMonths(st.period, -1);
  const { data, error } = await sb.from('field_reports').select('*').eq('kind', kind)
    .in('period', [st.period, prev]).neq('status', 'draft').order('submitted_at', { ascending: false });
  if (error) throw error;
  st.inbox = (data || []).filter(r => r.period === st.period);
  st.prevInbox = (data || []).filter(r => r.period === prev);
  if (st.sel && !st.inbox.some(r => r.id === st.sel)) st.sel = null;
}

// 배지: 받는 팀은 '검토 대기' 수, 작성자는 '수정 요청' 받은 수
async function frRefreshBadges() {
  if (!S.user) return;
  try {
    const { data, error } = await sb.from('field_reports').select('id,kind,status,author_id').in('status', ['submitted', 'returned']);
    if (error) return;
    ['raise', 'punk'].forEach(kind => {
      const rows = (data || []).filter(r => r.kind === kind);
      const n = (frIsReviewer(kind) ? rows.filter(r => r.status === 'submitted').length : 0)
        + rows.filter(r => r.status === 'returned' && r.author_id === S.user.uid).length;
      const el = document.getElementById(kind === 'raise' ? 'navBadgeRaise' : 'navBadgePunk');
      if (el) { el.textContent = n; el.style.display = n > 0 ? '' : 'none'; }
    });
  } catch (e) {}
}

// ── 작성 중인 문서 ──
function frBackupKey(kind, period) { return `scv-fr-${kind}-${period}-${S.user ? S.user.uid : ''}`; }
function frOpenEditor(kind, period, report) {
  const st = FR[kind];
  const mineDraft = report || st.mine.find(r => r.author_id === S.user.uid && r.period === period && (r.status === 'draft' || r.status === 'returned'));
  const ed = { kind, period, id: null, status: 'draft', rows: [], cc: [], memo: '', review_comment: null, dirty: false, savedAt: 0 };
  if (mineDraft) {
    Object.assign(ed, { id: mineDraft.id, status: mineDraft.status, rows: (mineDraft.rows || []).map(r => Object.assign(frBlankRow(kind), r)), cc: mineDraft.cc_ids || [], memo: mineDraft.memo || '', review_comment: mineDraft.review_comment, savedAt: Date.parse(mineDraft.updated_at) || 0 });
  }
  // 이 기기에 저장된 더 최근 작성분이 있으면 이어서
  try {
    const b = JSON.parse(localStorage.getItem(frBackupKey(kind, period)) || 'null');
    if (b && b.at > ed.savedAt + 2000 && Array.isArray(b.rows) && b.rows.some(r => !frRowEmpty(kind, r)) && (!mineDraft || b.id === mineDraft.id)) {
      ed.rows = b.rows.map(r => Object.assign(frBlankRow(kind), r)); ed.cc = b.cc || ed.cc; ed.memo = b.memo ?? ed.memo; ed.dirty = true;
      setTimeout(() => toast('이 기기에서 작성하던 내용을 불러왔어요'), 300);
    }
  } catch (e) {}
  if (!ed.rows.length) ed.rows = [frBlankRow(kind)];
  st.ed = ed;
}
let _frBackupTimer = null;
function frTouch(kind) {
  const ed = FR[kind].ed; if (!ed) return;
  ed.dirty = true;
  clearTimeout(_frBackupTimer);
  _frBackupTimer = setTimeout(() => {
    try { localStorage.setItem(frBackupKey(kind, ed.period), JSON.stringify({ at: Date.now(), id: ed.id, rows: ed.rows, cc: ed.cc, memo: ed.memo })); } catch (e) {}
  }, 400);
}

// ── 그리기 ──
function frRoot(kind) { return document.querySelector(`#view-${kind} .fr-root`); }
function frRender(kind, loading) {
  const root = frRoot(kind); if (!root) return;
  const st = FR[kind], conf = FR_CONF[kind];
  const reviewer = frIsReviewer(kind);
  if (st.tab === 'inbox' && !reviewer) st.tab = 'write';
  const dl = conf.deadline(st.period);
  const days = Math.ceil((dl - new Date()) / 864e5);
  const dlTxt = days >= 0 ? `마감 ${dl.getMonth() + 1}월 10일 · ${days === 0 ? '오늘' : 'D-' + days}` : `마감 지남 · 늦게라도 제출할 수 있어요`;
  const pending = st.inbox.filter(r => r.status === 'submitted').length;
  const mineCnt = st.mine.filter(r => r.status === 'returned' && r.author_id === S.user.uid).length;
  const periods = [];
  for (let i = -12; i <= 2; i++) periods.push(frAddMonths(conf.defaultPeriod(), i));
  if (!periods.includes(st.period)) periods.push(st.period);
  periods.sort().reverse();
  root.innerHTML = `
    <div class="fr-head">
      <div style="flex:1 1 280px">
        <p class="fr-sub">현장 · 매달 10일까지 ${conf.to}에 제출 (마감 뒤에도 제출 가능)</p>
        <h2>${conf.label} · ${frPeriodLabel(st.period)}</h2>
      </div>
      <span class="fr-dl ${days < 0 ? 'late' : ''}">${dlTxt}</span>
      <select class="fr-period" aria-label="기간" onchange="frSetPeriod('${kind}', this.value)">
        ${periods.map(p => `<option value="${p}" ${p === st.period ? 'selected' : ''}>${frPeriodLabel(p)}</option>`).join('')}
      </select>
    </div>
    <div class="fr-tabs" role="tablist">
      <button type="button" role="tab" class="${st.tab === 'write' ? 'on' : ''}" onclick="frSetTab('${kind}','write')">작성하기</button>
      <button type="button" role="tab" class="${st.tab === 'mine' ? 'on' : ''}" onclick="frSetTab('${kind}','mine')">내 제출 · 참조${mineCnt ? `<span class="cnt">${mineCnt}</span>` : ''}</button>
      ${reviewer ? `<button type="button" role="tab" class="${st.tab === 'inbox' ? 'on' : ''}" onclick="frSetTab('${kind}','inbox')">${conf.inboxWord} · ${conf.to}${pending ? `<span class="cnt">${pending}</span>` : ''}</button>` : ''}
    </div>
    <div class="fr-body">${loading && !st.loaded ? '<div class="fr-card fr-note">불러오는 중…</div>' : (st.tab === 'write' ? frWriteHtml(kind) : st.tab === 'mine' ? frMineHtml(kind) : frInboxHtml(kind))}</div>`;
  if (st.tab === 'write') frBindGrid(kind);
}
function frSetTab(kind, tab) { FR[kind].tab = tab; FR[kind].sel = null; frRender(kind); }
async function frSetPeriod(kind, p) {
  const st = FR[kind];
  st.period = p; st.sel = null;
  frOpenEditor(kind, p);
  frRender(kind);
  if (frIsReviewer(kind)) { try { await frLoadInbox(kind); } catch (e) {} frRender(kind); }
}

// ── 작성 탭 ──
function frWriteHtml(kind) {
  const st = FR[kind], ed = st.ed, conf = FR_CONF[kind];
  if (!ed) return '';
  const banner = ed.status === 'returned' ? `<div class="fr-banner"><b>${conf.to}에서 수정 요청이 왔어요.</b> ${esc(ed.review_comment || '')}<br><span class="fr-note">고친 뒤 다시 제출해 주세요.</span></div>` : '';
  const submittedSame = st.mine.filter(r => r.author_id === S.user.uid && r.period === ed.period && (r.status === 'submitted' || r.status === 'done'));
  const already = submittedSame.length && !ed.id ? `<div class="fr-note" style="margin-bottom:10px">이 기간에 이미 ${submittedSame.length}건 제출했어요. 여기서 쓰는 건 추가 제출로 따로 들어가요.</div>` : '';
  const tools = kind === 'raise'
    ? `<button type="button" class="btn btn-primary btn-sm" onclick="frAddRow('raise')">+ 행 추가</button>
       <button type="button" class="btn btn-ghost btn-sm" onclick="frPasteHelp('raise')">엑셀에서 붙여넣기</button>
       <button type="button" class="btn btn-ghost btn-sm" onclick="frLoadLastNames()">지난 제출 명단 불러오기</button>`
    : `<button type="button" class="btn btn-primary btn-sm" onclick="frAddRow('punk')">+ 날짜 추가</button>
       <button type="button" class="btn btn-ghost btn-sm" onclick="frPasteHelp('punk')">엑셀에서 붙여넣기</button>`;
  return `${banner}${already}
    ${kind === 'punk' ? `<div class="fr-kpis" id="frSum-punk">${frPunkKpiHtml(ed.rows)}</div>` : ''}
    <div class="fr-two">
      <section class="fr-card" style="flex:3 1 560px">
        <div class="fr-tools">${tools}<span class="sp"></span><span class="fr-note" id="frSumLine-${kind}">${frSumLine(kind)}</span></div>
        <p class="fr-note" style="margin:0 0 8px">칸을 눌러 바로 입력해요. 엑셀에서 여러 칸을 복사해 붙여넣을 수 있고, 회색 칸은 자동으로 계산돼요.</p>
        <div class="fr-grid-wrap">${frGridHtml(kind, ed.rows, false)}</div>
      </section>
      ${kind === 'punk' ? `<section class="fr-card" style="flex:2 1 300px"><h3 style="margin:0 0 10px;font-size:15px">주차별 합계 <span class="fr-note">(엑셀 월 시트와 같음)</span></h3><div class="fr-grid-wrap" id="frWeekly-punk">${frWeeklyHtml(ed.rows)}</div></section>` : ''}
    </div>
    <section class="fr-card fr-submit">
      <div class="rows">
        <div class="fr-line"><span class="lb">받는 곳</span><span class="fr-chip fixed">${conf.to} (고정)</span></div>
        <div class="fr-line"><span class="lb">참조</span>${ed.cc.map(uid => `<span class="fr-chip">${esc(frEmpName(uid))} · ${esc(frEmpDept(uid))}<button type="button" aria-label="참조 빼기" onclick="frRemoveCc('${kind}','${uid}')">×</button></span>`).join('')}<button type="button" class="fr-add" onclick="frPickCc('${kind}')">+ 참조 추가</button></div>
        <div class="fr-line"><label class="lb" for="frMemo-${kind}">메모</label><input id="frMemo-${kind}" class="fr-memo" maxlength="300" placeholder="${conf.to}에 남길 말 (선택)" value="${esc(ed.memo || '')}" oninput="FR['${kind}'].ed.memo=this.value;frTouch('${kind}')"></div>
      </div>
      <div class="fr-actions">
        ${ed.id && ed.status === 'draft' ? `<button type="button" class="btn btn-ghost" onclick="frDeleteDraft('${kind}')">지우기</button>` : ''}
        <button type="button" class="btn btn-ghost" onclick="frSaveDraft('${kind}')">임시 저장</button>
        <button type="button" class="btn btn-primary" onclick="frSubmit('${kind}')">${ed.status === 'returned' ? '다시 제출하기' : '제출하기'}</button>
      </div>
    </section>`;
}

function frGridHtml(kind, rows, ro) {
  const cols = FR_COLS[kind];
  const groups = [];
  cols.forEach(c => { const g = c.g || ''; const last = groups[groups.length - 1]; if (last && last.g === g) last.n++; else groups.push({ g, n: 1, auto: !!c.auto }); });
  const hasGroups = cols.some(c => c.g);
  const head = (hasGroups ? `<tr>${ro ? '' : '<th></th>'}${groups.map(g => `<th colspan="${g.n}" class="${g.g === '자동 계산' ? 'auto' : ''}">${esc(g.g)}</th>`).join('')}${ro ? '' : '<th></th>'}</tr>` : '')
    + `<tr>${ro ? '' : '<th>#</th>'}${cols.map(c => `<th class="${c.auto ? 'auto' : ''}" style="${c.w ? `min-width:${c.w}px` : 'min-width:64px'}">${esc(c.l)}</th>`).join('')}${ro ? '' : '<th></th>'}</tr>`;
  const body = rows.map((r, i) => `<tr data-r="${i}">${ro ? '' : `<td class="num">${i + 1}</td>`}${cols.map(c => frCellHtml(kind, c, r, i, ro)).join('')}${ro ? '' : `<td class="rowx"><button type="button" aria-label="${i + 1}번째 줄 지우기" onclick="frDelRow('${kind}',${i})">×</button></td>`}</tr>`).join('');
  const add = ro ? '' : `<tr class="addrow"><td colspan="${cols.length + 2}" onclick="frAddRow('${kind}')">+ 여기를 눌러 한 줄 더 추가</td></tr>`;
  return `<table class="fr-grid"><thead>${head}</thead><tbody>${body}${add}</tbody></table>${kind === 'punk' ? `<datalist id="frVenueList">${frVenueOptions().map(v => `<option value="${esc(v)}">`).join('')}</datalist>` : ''}`;
}
function frVenueOptions() {
  const set = new Set(FR_VENUES);
  FR.punk.mine.forEach(r => (r.rows || []).forEach(x => x.venue && set.add(x.venue)));
  return [...set];
}
function frCellBad(kind, c, r) {
  const v = r[c.k];
  if (c.t === 'digits6' && frHas(v) && !/^\d{6}$/.test(v)) return true;
  if ((c.t === 'oxd') && v === 'X') return true;   // 서류 미비
  if (c.t === 'date' && frHas(v) && !frParseDate(v)) return true;
  if (kind === 'punk' && c.k === 'date' && frHas(v) && frParseDate(v) && frMonthKey(frParseDate(v)) !== FR.punk.period) return true;
  if (kind === 'punk' && c.k === 'punkN' && frNum(c.auto(r)) > 0) return true;
  if (kind === 'raise' && c.k === 'irrChg' && c.auto(r) === '변동') return true;
  return false;
}
function frCellHtml(kind, c, r, i, ro) {
  const bad = frCellBad(kind, c, r) ? ' bad' : '';
  if (c.auto) return `<td class="auto${bad}" data-k="${c.k}">${esc(c.auto(r))}</td>`;
  const v = r[c.k] == null ? '' : String(r[c.k]);
  if (ro) {
    const shown = c.t === 'int' && frHas(v) ? frFmt(v) : v;
    return `<td class="ro${bad}">${esc(shown)}</td>`;
  }
  const attrs = `data-r="${i}" data-k="${c.k}" aria-label="${i + 1}번째 줄 ${esc(c.l)}"`;
  if (c.t === 'ox' || c.t === 'oxd') {
    const opts = c.t === 'ox' ? ['', 'O', 'X'] : ['', 'O', 'X', '-'];
    return `<td class="${bad.trim()}"><select ${attrs}>${opts.map(o => `<option value="${o}" ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select></td>`;
  }
  const type = c.t === 'date' ? 'date' : 'text';
  const mode = (c.t === 'int' || c.t === 'digits6') ? ' inputmode="numeric"' : '';
  const list = c.t === 'venue' ? ' list="frVenueList"' : '';
  const max = c.t === 'digits6' ? ' maxlength="6"' : '';
  return `<td class="${bad.trim()}"><input type="${type}" ${attrs} value="${esc(v)}"${mode}${list}${max}${c.ph ? ` placeholder="${esc(c.ph)}"` : ''}></td>`;
}

function frBindGrid(kind) {
  const root = frRoot(kind); if (!root) return;
  const grid = root.querySelector('.fr-grid'); if (!grid) return;
  const onEdit = e => {
    const el = e.target; if (!el.dataset || el.dataset.k == null) return;
    const ed = FR[kind].ed; const i = +el.dataset.r; const c = FR_COLS[kind].find(x => x.k === el.dataset.k);
    if (!ed.rows[i] || !c) return;
    let v = el.value;
    if (c.t === 'int') { const nv = v.replace(/[^0-9-]/g, ''); if (nv !== v) { v = nv; el.value = v; } }
    if (c.t === 'digits6') { const nv = v.replace(/\D/g, '').slice(0, 6); if (nv !== v) { v = nv; el.value = v; } }
    ed.rows[i][c.k] = v;
    frTouch(kind);
    frRefreshRow(kind, i);
  };
  grid.addEventListener('input', onEdit);
  grid.addEventListener('change', onEdit);
  grid.addEventListener('paste', e => frOnPaste(kind, e));
  grid.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing) return;
    const el = e.target; if (!el.dataset || el.dataset.k == null) return;
    e.preventDefault();
    const i = +el.dataset.r, k = el.dataset.k;
    if (i + 1 >= FR[kind].ed.rows.length) frAddRow(kind, true);
    const next = frRoot(kind).querySelector(`.fr-grid [data-r="${i + 1}"][data-k="${k}"]`);
    if (next) next.focus();
  });
}
// 한 줄만 다시 계산 (자동 칸 · 경고 색 · 합계)
function frRefreshRow(kind, i) {
  const root = frRoot(kind), r = FR[kind].ed.rows[i];
  const tr = root.querySelector(`.fr-grid tbody tr[data-r="${i}"]`);
  if (tr) FR_COLS[kind].forEach(c => {
    if (c.auto) { const td = tr.querySelector(`td[data-k="${c.k}"]`); if (td) { td.textContent = c.auto(r); td.classList.toggle('bad', frCellBad(kind, c, r)); } }
    else { const el = tr.querySelector(`[data-k="${c.k}"]`); if (el && el.parentElement) el.parentElement.classList.toggle('bad', frCellBad(kind, c, r)); }
  });
  const line = document.getElementById('frSumLine-' + kind); if (line) line.textContent = frSumLine(kind);
  if (kind === 'punk') {
    const k = document.getElementById('frSum-punk'); if (k) k.innerHTML = frPunkKpiHtml(FR.punk.ed.rows);
    const w = document.getElementById('frWeekly-punk'); if (w) w.innerHTML = frWeeklyHtml(FR.punk.ed.rows);
  }
}
function frSumLine(kind) {
  const rows = (FR[kind].ed ? FR[kind].ed.rows : []).filter(r => !frRowEmpty(kind, r));
  if (kind === 'raise') {
    const miss = rows.filter(r => ['docParent', 'docHealth', 'docContract'].some(k => r[k] === 'X')).length;
    return `${rows.length}명` + (miss ? ` · 서류 미비 ${miss}건` : '');
  }
  return `${rows.length}줄`;
}
function frPunkTotals(rows) {
  let order = 0, input = 0, over = 0, punk = 0;
  rows.forEach(r => {
    if (!frHas(r.order) && !frHas(r.input)) return;
    const o = frNum(r.order), n = frNum(r.input);
    order += o; input += n; over += Math.max(n - o, 0); punk += Math.max(o - n, 0);
  });
  return { order, input, over, punk, rate: order ? punk / order * 100 : 0 };
}
function frRateText(t) { return t.order ? (Math.round(t.rate * 10) / 10).toFixed(1) + '%' : '-'; }
function frPunkKpiHtml(rows) {
  const t = frPunkTotals(rows);
  return `<div class="fr-kpi"><p>수주 (추가 포함)</p><b>${frFmt(t.order)}</b></div>
    <div class="fr-kpi"><p>투입 인원</p><b>${frFmt(t.input)}</b></div>
    <div class="fr-kpi"><p>오버</p><b>${frFmt(t.over)}</b></div>
    <div class="fr-kpi hot"><p>펑크</p><b>${frFmt(t.punk)}</b></div>
    <div class="fr-kpi dark"><p>펑크율 (펑크 ÷ 수주)</p><b>${frRateText(t)}</b></div>`;
}
function frWeeklyHtml(rows) {
  const map = new Map();
  rows.forEach(r => {
    const w = frWeekOfMonth(r.date); if (!w || !frHas(r.venue)) return;
    const key = w + '\u0000' + r.venue;
    const m = map.get(key) || { w, venue: r.venue, order: 0, input: 0, punk: 0 };
    const o = frNum(r.order), n = frNum(r.input);
    m.order += o; m.input += n; m.punk += Math.max(o - n, 0);
    map.set(key, m);
  });
  const list = [...map.values()].sort((a, b) => a.w - b.w || a.venue.localeCompare(b.venue));
  if (!list.length) return '<p class="fr-note" style="padding:12px">날짜와 업장을 넣으면 주차별로 모여요.</p>';
  return `<table class="fr-grid"><thead><tr><th>주차</th><th>업장</th><th>수주</th><th>투입</th><th>펑크</th></tr></thead><tbody>${list.map(m => `<tr><td class="ro">${m.w}주차</td><td class="ro" style="text-align:left">${esc(m.venue)}</td><td class="ro">${frFmt(m.order)}</td><td class="ro">${frFmt(m.input)}</td><td class="ro${m.punk ? ' bad' : ''}">${frFmt(m.punk)}</td></tr>`).join('')}</tbody></table>`;
}

function frAddRow(kind, noFocus) {
  const ed = FR[kind].ed; if (!ed) return;
  if (ed.rows.length >= 400) { toast('한 번에 400줄까지 넣을 수 있어요', true); return; }
  const r = frBlankRow(kind);
  const last = ed.rows[ed.rows.length - 1];
  if (kind === 'punk' && last) { r.venue = last.venue || ''; r.date = last.date || ''; }
  if (kind === 'punk' && !r.date) r.date = ed.period + '-01';
  if (kind === 'raise' && last) { r.venue = last.venue || ''; r.manager = last.manager || r.manager; }
  ed.rows.push(r);
  frTouch(kind);
  frRender(kind);
  if (!noFocus) {
    const first = FR_COLS[kind].find(c => !c.auto && !(kind === 'punk' && c.k === 'date'));
    const el = frRoot(kind).querySelector(`.fr-grid [data-r="${ed.rows.length - 1}"][data-k="${first.k}"]`);
    if (el) el.focus();
  }
}
function frDelRow(kind, i) {
  const ed = FR[kind].ed; if (!ed) return;
  if (!frRowEmpty(kind, ed.rows[i]) && !confirm(`${i + 1}번째 줄을 지울까요?`)) return;
  ed.rows.splice(i, 1);
  if (!ed.rows.length) ed.rows.push(frBlankRow(kind));
  frTouch(kind); frRender(kind);
}
function frPasteHelp(kind) {
  toast(kind === 'raise'
    ? '엑셀에서 업장~이전 인상일 칸을 줄째로 복사한 뒤, 표의 업장 칸을 누르고 Ctrl+V 하세요'
    : '엑셀 투입 시트에서 근무날짜~투입인원 칸을 복사한 뒤, 표의 근무 날짜 칸을 누르고 Ctrl+V 하세요');
}
function frOnPaste(kind, e) {
  const el = e.target; if (!el.dataset || el.dataset.k == null) return;
  const text = (e.clipboardData || window.clipboardData).getData('text');
  if (!text || (!text.includes('\t') && !text.includes('\n'))) return;   // 한 칸짜리는 그냥 붙여넣기
  e.preventDefault();
  const ed = FR[kind].ed;
  const lines = text.replace(/\r/g, '').split('\n');
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
  const order = FR_PASTE_ORDER[kind];
  let start = order.indexOf(el.dataset.k); if (start < 0) start = 0;
  const startRow = +el.dataset.r;
  let added = 0;
  lines.forEach((line, li) => {
    const cells = line.split('\t');
    const ri = startRow + li;
    if (ri >= 400) return;
    while (ed.rows.length <= ri) { ed.rows.push(frBlankRow(kind)); added++; }
    cells.forEach((v, ci) => {
      const key = order[start + ci]; if (!key) return;
      const col = FR_COLS[kind].find(c => c.k === key); if (!col || col.auto) return;
      ed.rows[ri][key] = frNormalize(col, v, ed.period);
    });
  });
  frTouch(kind); frRender(kind);
  toast(`${lines.length}줄을 붙여넣었어요`);
}

// 급여 인상: 지난번에 제출한 명단을 불러와 '현재 = 지난번 인상 후' 로 채움
function frLoadLastNames() {
  const st = FR.raise, ed = st.ed;
  const last = st.mine.filter(r => r.author_id === S.user.uid && r.id !== ed.id && (r.status === 'submitted' || r.status === 'done'))
    .sort((a, b) => (b.period.localeCompare(a.period)) || (Date.parse(b.submitted_at || 0) - Date.parse(a.submitted_at || 0)))[0];
  if (!last) { toast('불러올 지난 제출이 없어요', true); return; }
  const rows = (last.rows || []).map(r => Object.assign(frBlankRow('raise'), {
    venue: r.venue, manager: r.manager || S.user.name, name: r.name, position: r.position, rrn6: r.rrn6, biz: r.biz,
    curBill: r.newBill, curReal: r.newReal, curPay: r.newPay,
    docParent: r.docParent, docHealth: r.docHealth, docContract: r.docContract,
    prevDate: r.startDate || '',
  }));
  ed.rows = ed.rows.filter(r => !frRowEmpty('raise', r)).concat(rows);
  frTouch('raise'); frRender('raise');
  toast(`${frPeriodLabel(last.period)} 명단 ${rows.length}명을 불러왔어요. 인상 요청 칸을 채워 주세요`);
}

// ── 참조 고르기 ──
function frPickCc(kind) {
  const ed = FR[kind].ed;
  const sel = new Set(ed.cc);
  let modal = document.getElementById('frCcModal');
  if (modal) modal.remove();
  modal = document.createElement('div');
  modal.className = 'modal-backdrop show'; modal.id = 'frCcModal';
  const people = EMPLOYEES.filter(e => e.uid !== S.user.uid);
  const draw = q => {
    const list = q ? people.filter(e => (e.name + e.dept + e.position).includes(q)) : people;
    const depts = getAllDepts().filter(d => list.some(e => e.dept === d));
    const others = list.filter(e => !depts.includes(e.dept));
    return depts.map(d => `<div class="fr-pick-dept">${esc(d)}</div>` + list.filter(e => e.dept === d).map(row).join('')).join('')
      + (others.length ? `<div class="fr-pick-dept">부서 없음</div>` + others.map(row).join('') : '')
      || '<p class="fr-note" style="padding:14px">찾는 직원이 없어요</p>';
  };
  const row = e => `<label class="fr-pick-row"><input type="checkbox" value="${e.uid}" ${sel.has(e.uid) ? 'checked' : ''}><span style="flex:1">${esc(e.name)} <span class="fr-note">${esc(e.position || '')}</span></span><span class="fr-note">${esc(e.dept || '')}</span></label>`;
  modal.innerHTML = `<div class="modal" style="max-width:440px">
    <div class="modal-header"><div class="modal-title">참조할 사람</div><button class="modal-close" aria-label="닫기">✕</button></div>
    <div class="modal-body">
      <input type="search" class="fr-memo" style="width:100%;margin-bottom:10px" placeholder="이름·부서로 찾기" aria-label="이름·부서로 찾기">
      <div class="fr-pick-list">${draw('')}</div>
      <p class="fr-note" style="margin:10px 0 0">받는 곳(${FR_CONF[kind].to})은 고정이고, 참조한 사람도 보고서를 볼 수 있어요.</p>
    </div>
    <div style="display:flex;gap:8px;padding:14px 20px;border-top:1px solid var(--border)"><button class="btn btn-ghost" data-act="cancel" style="flex:1">취소</button><button class="btn btn-primary" data-act="ok" style="flex:1">참조 정하기</button></div>
  </div>`;
  document.body.appendChild(modal);
  const listEl = modal.querySelector('.fr-pick-list');
  listEl.addEventListener('change', e => { if (e.target.type === 'checkbox') { e.target.checked ? sel.add(e.target.value) : sel.delete(e.target.value); } });
  modal.querySelector('input[type=search]').addEventListener('input', e => { listEl.innerHTML = draw(e.target.value.trim()); });
  const close = () => modal.remove();
  modal.querySelector('.modal-close').onclick = close;
  modal.querySelector('[data-act=cancel]').onclick = close;
  modal.onclick = e => { if (e.target === modal) close(); };
  modal.querySelector('[data-act=ok]').onclick = () => { ed.cc = [...sel]; frTouch(kind); close(); frRender(kind); };
}
function frRemoveCc(kind, uid) { const ed = FR[kind].ed; ed.cc = ed.cc.filter(x => x !== uid); frTouch(kind); frRender(kind); }

// ── 저장 · 제출 ──
function frCleanRows(kind) { return FR[kind].ed.rows.filter(r => !frRowEmpty(kind, r)).map(r => { const o = {}; FR_COLS[kind].filter(c => !c.auto).forEach(c => o[c.k] = r[c.k] == null ? '' : String(r[c.k]).trim()); return o; }); }
async function frPersist(kind, status) {
  const st = FR[kind], ed = st.ed;
  const payload = { kind, period: ed.period, rows: frCleanRows(kind), cc_ids: ed.cc, memo: (ed.memo || '').trim() || null, status };
  let res;
  if (ed.id) res = await sb.from('field_reports').update(payload).eq('id', ed.id).select().maybeSingle();
  else res = await sb.from('field_reports').insert(payload).select().maybeSingle();
  if (res.error) throw res.error;
  if (!res.data) throw new Error('저장 권한이 없거나 이미 제출된 문서예요. 새로고침 후 다시 해주세요');
  try { localStorage.removeItem(frBackupKey(kind, ed.period)); } catch (e) {}
  return res.data;
}
async function frSaveDraft(kind) {
  const st = FR[kind]; if (st.busy) return;
  st.busy = true;
  try {
    const keep = st.ed.status === 'returned' ? 'returned' : 'draft';
    const row = await frPersist(kind, keep);
    st.ed.id = row.id; st.ed.status = row.status; st.ed.dirty = false; st.ed.savedAt = Date.parse(row.updated_at) || Date.now();
    await frLoadMine(kind);
    toast('임시 저장했어요');
    frRender(kind);
  } catch (e) { console.error(e); toast('저장하지 못했어요: ' + (e.message || e), true); }
  finally { st.busy = false; }
}
async function frDeleteDraft(kind) {
  const st = FR[kind], ed = st.ed;
  if (!ed.id || !confirm('작성 중인 내용을 지울까요?')) return;
  const { error } = await sb.from('field_reports').delete().eq('id', ed.id);
  if (error) { toast('지우지 못했어요: ' + error.message, true); return; }
  try { localStorage.removeItem(frBackupKey(kind, ed.period)); } catch (e) {}
  await frLoadMine(kind);
  frOpenEditor(kind, ed.period);
  frRender(kind);
  toast('지웠어요');
}
function frValidate(kind) {
  const rows = FR[kind].ed.rows;
  const errs = [];
  const filled = rows.map((r, i) => ({ r, i })).filter(x => !frRowEmpty(kind, x.r));
  if (!filled.length) errs.push('한 줄 이상 입력해 주세요');
  filled.forEach(({ r, i }) => {
    FR_COLS[kind].filter(c => c.req && !frHas(r[c.k])).forEach(c => errs.push(`${i + 1}번째 줄: ${c.l}을(를) 입력해 주세요`));
    if (kind === 'raise' && frHas(r.rrn6) && !/^\d{6}$/.test(r.rrn6)) errs.push(`${i + 1}번째 줄: 주민번호 앞자리는 숫자 6자리예요`);
    FR_COLS[kind].filter(c => c.t === 'date' && frHas(r[c.k]) && !frParseDate(r[c.k])).forEach(c => errs.push(`${i + 1}번째 줄: ${c.l} 날짜 형식을 확인해 주세요`));
  });
  return errs;
}
async function frSubmit(kind) {
  const st = FR[kind], ed = st.ed, conf = FR_CONF[kind];
  if (st.busy) return;
  const errs = frValidate(kind);
  if (errs.length) { toast(errs[0] + (errs.length > 1 ? ` 외 ${errs.length - 1}건` : ''), true); return; }
  if (kind === 'punk') {
    const outside = frCleanRows('punk').filter(r => frParseDate(r.date) && frMonthKey(frParseDate(r.date)) !== ed.period).length;
    if (outside && !confirm(`${frPeriodLabel(ed.period)}이 아닌 날짜가 ${outside}줄 있어요. 그대로 제출할까요?`)) return;
  }
  if (kind === 'raise') {
    const miss = frCleanRows('raise').filter(r => ['docParent', 'docHealth', 'docContract'].some(k => r[k] === 'X')).length;
    if (miss && !confirm(`서류가 X인 사람이 ${miss}명 있어요. 그대로 제출할까요?`)) return;
  }
  const ccNames = ed.cc.map(frEmpName).join(', ');
  const late = new Date() > conf.deadline(ed.period);
  if (!confirm(`${conf.label} ${frPeriodLabel(ed.period)}을 ${conf.to}에 제출할까요?` + (ccNames ? `\n참조: ${ccNames}` : '') + (late ? '\n(마감이 지나 늦은 제출로 표시돼요)' : ''))) return;
  st.busy = true;
  try {
    const row = await frPersist(kind, 'submitted');
    const n = (row.rows || []).length;
    const reviewers = EMPLOYEES.filter(e => e.role === 'ADMIN' || e.dept === conf.to || (kind === 'raise' && e.role === 'HR')).map(e => e.uid);
    const targets = [...new Set([...reviewers, ...(row.cc_ids || [])])].filter(uid => uid !== S.user.uid);
    const what = kind === 'raise' ? `${n}명` : `${n}줄 · 펑크율 ${frRateText(frPunkTotals(row.rows || []))}`;
    await createNotifications(targets, 'field_submit', `[${conf.short}] ${frPeriodLabel(row.period)} 제출${row.is_late ? ' (늦은 제출)' : ''}`, `${S.user.name} · ${what}`, `${kind}:${row.id}`);
    toast(`${conf.to}에 제출했어요`);
    await frLoadMine(kind);
    frOpenEditor(kind, ed.period, { id: null, status: 'draft', rows: [], cc_ids: [], memo: '', period: ed.period });
    st.ed.id = null;
    st.tab = 'mine'; st.sel = row.id;
    if (frIsReviewer(kind)) { try { await frLoadInbox(kind); } catch (e) {} }
    frRender(kind);
    frRefreshBadges();
  } catch (e) { console.error(e); toast('제출하지 못했어요: ' + (e.message || e), true); }
  finally { st.busy = false; }
}

// ── 내 제출 · 참조 탭 ──
function frMineHtml(kind) {
  const st = FR[kind];
  const list = st.mine.filter(r => r.author_id === S.user.uid ? true : r.status !== 'draft');
  if (!list.length) return `<div class="fr-card">${emptyState('아직 제출한 문서가 없어요', 'tino', '작성하기 탭에서 표를 채우고 제출해 보세요', true)}</div>`;
  const sel = list.find(r => r.id === st.sel) || null;
  return `<div class="fr-two">
    <div class="fr-list">${list.map(r => `<div class="fr-item ${sel && sel.id === r.id ? 'sel' : ''}" role="button" tabindex="0" onclick="frSelect('${kind}',${r.id})">
      <div class="t"><b>${frPeriodLabel(r.period)}${r.author_id !== S.user.uid ? ` · ${esc(frEmpName(r.author_id))} <span class="fr-note">(참조)</span>` : ''}</b><span>${frListSub(kind, r)}</span></div>${frStatusChip(r)}</div>`).join('')}</div>
    ${sel ? frDetailHtml(kind, sel, false) : `<div class="fr-card fr-note">왼쪽에서 문서를 누르면 내용이 보여요.</div>`}
  </div>`;
}
function frListSub(kind, r) {
  const n = (r.rows || []).length;
  const when = r.submitted_at ? `${localDateOf(r.submitted_at).slice(5).replace('-', '/')} 제출` : '아직 제출 전';
  if (kind === 'punk') { const t = frPunkTotals(r.rows || []); return `수주 ${frFmt(t.order)} · 투입 ${frFmt(t.input)} · 펑크 ${frFmt(t.punk)} · ${frRateText(t)} · ${when}`; }
  return `${n}명 · ${when}` + ((r.cc_ids || []).length ? ` · 참조 ${(r.cc_ids || []).length}` : '');
}
function frSelect(kind, id) { FR[kind].sel = id; frRender(kind); }

// 상세 (읽기 전용 표 + 처리 버튼)
function frDetailHtml(kind, r, asReviewer) {
  const conf = FR_CONF[kind];
  const mineEditable = r.author_id === S.user.uid && (r.status === 'draft' || r.status === 'returned');
  const cc = (r.cc_ids || []).map(u => esc(frEmpName(u))).join(', ');
  const meta = `${r.submitted_at ? new Date(r.submitted_at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' 제출' : '작성 중'}${cc ? ' · 참조 ' + cc : ''}`;
  const summary = kind === 'punk'
    ? (() => { const t = frPunkTotals(r.rows || []); return `<div class="fr-kpis" style="margin:10px 0">${frPunkKpiHtml(r.rows || [])}</div>`; })()
    : (() => { const rows = r.rows || []; const miss = rows.filter(x => ['docParent', 'docHealth', 'docContract'].some(k => x[k] === 'X')); const chg = rows.filter(x => frIrrChange(x) === '변동'); return `<p style="margin:10px 0;font-size:14px">${rows.length}명 · 비정기 변동 ${chg.length}명${miss.length ? ` · <span class="fr-warn">서류 미비 ${miss.length}명 (${miss.map(x => esc(x.name)).join(', ')})</span>` : ''}</p>`; })();
  const review = r.review_comment ? `<div class="fr-note" style="margin:6px 0">${r.status === 'returned' ? '수정 요청' : '검토 의견'}: ${esc(r.review_comment)}${r.reviewed_by ? ` — ${esc(frEmpName(r.reviewed_by))}` : ''}</div>` : '';
  const canReview = asReviewer && r.status === 'submitted';
  return `<article class="fr-card fr-detail">
    <p class="meta">${meta}</p>
    <h3>${frPeriodLabel(r.period)} — ${esc(frEmpName(r.author_id))} ${frStatusChip(r)}</h3>
    ${r.memo ? `<div style="margin-top:8px;padding:10px 12px;border-radius:10px;background:var(--hover);font-size:14px">메모: ${esc(r.memo)}</div>` : ''}
    ${review}${summary}
    ${kind === 'punk' ? `<div class="fr-grid-wrap" style="margin-bottom:10px">${frWeeklyHtml(r.rows || [])}</div>` : ''}
    <details ${kind === 'raise' ? 'open' : ''} style="margin-bottom:12px"><summary style="cursor:pointer;font-size:13px;color:var(--text-dim)">입력한 표 보기 (${(r.rows || []).length}줄)</summary><div class="fr-grid-wrap" style="margin-top:8px">${frGridHtml(kind, r.rows || [], true)}</div></details>
    ${canReview ? `<label style="display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--text-dim);margin-bottom:10px">의견 (수정 요청 때는 꼭 적어 주세요)<textarea id="frReviewNote-${kind}" rows="2"></textarea></label>` : ''}
    <div class="fr-actions">
      ${r.status !== 'draft' ? `<button type="button" class="btn btn-ghost" onclick="frExportOne('${kind}',${r.id})">원본 양식 엑셀 받기</button>` : ''}
      <span class="sp"></span>
      ${mineEditable ? `<button type="button" class="btn btn-primary" onclick="frEditReport('${kind}',${r.id})">이어서 ${r.status === 'returned' ? '고치기' : '쓰기'}</button>` : ''}
      ${canReview ? `<button type="button" class="btn btn-ghost" onclick="frReview('${kind}',${r.id},'return')">수정 요청</button><button type="button" class="btn btn-primary" onclick="frReview('${kind}',${r.id},'done')">${conf.doneWord}</button>` : ''}
    </div>
  </article>`;
}
function frEditReport(kind, id) {
  const st = FR[kind]; const r = st.mine.find(x => x.id === id); if (!r) return;
  st.period = r.period; frOpenEditor(kind, r.period, r); st.tab = 'write'; frRender(kind);
}

// ── 받은 요청/보고 탭 (받는 팀) ──
function frInboxHtml(kind) {
  const st = FR[kind], conf = FR_CONF[kind];
  const list = st.inbox.slice();
  if (kind === 'punk') list.sort((a, b) => frPunkTotals(b.rows || []).rate - frPunkTotals(a.rows || []).rate);
  const submittedBy = new Set(list.map(r => r.author_id));
  const missing = [...new Set(st.prevInbox.map(r => r.author_id))].filter(uid => !submittedBy.has(uid));
  const pending = list.filter(r => r.status === 'submitted').length;
  let kpis;
  if (kind === 'punk') {
    const t = frPunkTotals(list.flatMap(r => r.rows || []));
    kpis = `<div class="fr-kpi dark"><p>전체 펑크율</p><b>${frRateText(t)}</b></div><div class="fr-kpi"><p>수주 · 투입</p><b>${frFmt(t.order)} · ${frFmt(t.input)}</b></div><div class="fr-kpi hot"><p>펑크 · 오버</p><b>${frFmt(t.punk)} · ${frFmt(t.over)}</b></div><div class="fr-kpi"><p>확인 대기</p><b>${pending}건</b></div>`;
  } else {
    const people = list.reduce((s, r) => s + (r.rows || []).length, 0);
    const miss = list.reduce((s, r) => s + (r.rows || []).filter(x => ['docParent', 'docHealth', 'docContract'].some(k => x[k] === 'X')).length, 0);
    kpis = `<div class="fr-kpi"><p>받은 요청</p><b>${list.length}건</b></div><div class="fr-kpi"><p>인상 인원</p><b>${people}명</b></div><div class="fr-kpi hot"><p>서류 미비</p><b>${miss}명</b></div><div class="fr-kpi dark"><p>검수 대기</p><b>${pending}건</b></div>`;
  }
  const sel = list.find(r => r.id === st.sel) || null;
  return `<div class="fr-tools">
      <span class="fr-note">${frPeriodLabel(st.period)} · 제출 ${list.length}건</span><span class="sp"></span>
      <button type="button" class="btn btn-primary btn-sm" onclick="frExportPeriod('${kind}')" ${list.length ? '' : 'disabled'}>${+st.period.slice(5)}월분 전체 엑셀 받기</button>
      ${kind === 'punk' ? `<button type="button" class="btn btn-ghost btn-sm" onclick="frExportYear()">${st.period.slice(0, 4)}년 누적 엑셀</button>` : ''}
    </div>
    <div class="fr-kpis">${kpis}</div>
    ${missing.length ? `<div class="fr-missing"><span>지난달엔 냈는데 아직 안 낸 사람: <b>${missing.map(u => esc(frEmpName(u))).join(', ')}</b></span><button type="button" class="btn btn-sm btn-primary" onclick="frRemind('${kind}')">알림 보내기</button></div>` : ''}
    ${list.length ? `<div class="fr-two">
      <div class="fr-list">${list.map(r => `<div class="fr-item ${sel && sel.id === r.id ? 'sel' : ''}" role="button" tabindex="0" onclick="frSelect('${kind}',${r.id})">
        <div class="t"><b>${esc(frEmpName(r.author_id))} <span class="fr-note">${esc(frEmpDept(r.author_id))}</span></b><span>${frListSub(kind, r)}</span></div>
        ${kind === 'punk' ? `<span class="rate">${frRateText(frPunkTotals(r.rows || []))}</span>` : ''}${frStatusChip(r)}</div>`).join('')}</div>
      ${sel ? frDetailHtml(kind, sel, true) : `<div class="fr-card fr-note">왼쪽에서 문서를 누르면 내용과 처리 버튼이 보여요.</div>`}
    </div>` : `<div class="fr-card">${emptyState(`${frPeriodLabel(st.period)}에 받은 ${conf.short} 문서가 아직 없어요`, 'anti', '', true)}</div>`}`;
}
async function frReview(kind, id, action) {
  const st = FR[kind], conf = FR_CONF[kind];
  const note = (document.getElementById('frReviewNote-' + kind) || {}).value || '';
  if (action === 'return' && !note.trim()) { toast('수정 요청 사유를 적어 주세요', true); return; }
  if (!confirm(action === 'done' ? `${conf.doneWord} 처리할까요?` : '작성자에게 수정 요청을 보낼까요?')) return;
  const { data, error } = await sb.rpc('field_report_review', { p_id: id, p_action: action, p_comment: note.trim() || null });
  if (error) { toast('처리하지 못했어요: ' + error.message, true); return; }
  const r = st.inbox.find(x => x.id === id);
  const author = (Array.isArray(data) ? data[0] : data)?.author_id || (r && r.author_id);
  if (author && author !== S.user.uid) {
    await createNotifications([author], 'field_review',
      action === 'done' ? `[${conf.short}] ${frPeriodLabel(r ? r.period : st.period)} ${conf.doneWord}` : `[${conf.short}] 수정 요청`,
      action === 'done' ? `${S.user.name} (${conf.to})${note.trim() ? ' · ' + note.trim() : ''}` : note.trim(),
      `${kind}:${id}`);
  }
  toast(action === 'done' ? `${conf.doneWord} 처리했어요` : '수정 요청을 보냈어요');
  await frLoadInbox(kind);
  frRender(kind);
  frRefreshBadges();
}
async function frRemind(kind) {
  const st = FR[kind], conf = FR_CONF[kind];
  const submittedBy = new Set(st.inbox.map(r => r.author_id));
  const targets = [...new Set(st.prevInbox.map(r => r.author_id))].filter(uid => !submittedBy.has(uid) && uid !== S.user.uid);
  if (!targets.length) return;
  if (!confirm(`${targets.map(frEmpName).join(', ')}님께 제출 알림을 보낼까요?`)) return;
  await createNotifications(targets, 'field_remind', `[${conf.short}] ${frPeriodLabel(st.period)} 제출 부탁드려요`, `마감: ${conf.deadline(st.period).getMonth() + 1}월 10일 · ${conf.to}`, kind);
  toast('알림을 보냈어요');
}

// 알림에서 바로 열기
async function frOpenReport(kind, id) {
  try {
    const { data, error } = await sb.from('field_reports').select('*').eq('id', id).maybeSingle();
    if (error || !data) { toast('문서를 찾을 수 없어요', true); return; }
    const st = FR[kind];
    st.period = data.period;
    if (data.author_id !== S.user.uid && frIsReviewer(kind)) { st.tab = 'inbox'; await frLoadInbox(kind); }
    else { st.tab = 'mine'; await frLoadMine(kind); }
    if (!st.ed || st.ed.period !== st.period) frOpenEditor(kind, st.period);
    st.sel = id;
    frRender(kind);
  } catch (e) { console.warn(e); }
}

// ═════════ 엑셀: 보내주신 원래 양식 그대로 채워서 내려받기 (ExcelJS) ═════════
let _frExcelJsP = null;
function frLoadExcelJS() {
  if (window.ExcelJS) return Promise.resolve();
  if (!_frExcelJsP) _frExcelJsP = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
    s.onload = () => res(); s.onerror = () => { _frExcelJsP = null; rej(new Error('엑셀 도구를 불러오지 못했어요 (인터넷 연결 확인)')); };
    document.head.appendChild(s);
  });
  return _frExcelJsP;
}
function frAssetVer() { const s = document.querySelector('script[src*="26-field"]'); const m = s && s.src.match(/[?&]v=([^&]+)/); return m ? m[1] : '1'; }
async function frLoadTemplate(kind) {
  await frLoadExcelJS();
  const res = await fetch(FR_CONF[kind].template + '?v=' + frAssetVer());
  if (!res.ok) throw new Error('엑셀 양식 파일을 찾을 수 없어요 (' + res.status + ')');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await res.arrayBuffer());
  return wb;
}
function frSaveWorkbook(wb, name) {
  wb.calcProperties = Object.assign({}, wb.calcProperties, { fullCalcOnLoad: true });
  return wb.xlsx.writeBuffer().then(buf => {
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  });
}
function frCopyRowStyle(ws, fromRow, toRow, maxCol) {
  const src = ws.getRow(fromRow), dst = ws.getRow(toRow);
  if (src.height) dst.height = src.height;
  for (let c = 1; c <= maxCol; c++) dst.getCell(c).style = JSON.parse(JSON.stringify(src.getCell(c).style || {}));
}
// 주의: 엑셀 양식에서 불러온 칸은 서식 객체를 여러 칸이 같이 씀 → 바꿀 때는 복사해서 (다른 칸까지 날짜 서식이 되는 문제 방지)
function frSetFmt(cell, fmt) { if (!cell.numFmt || cell.numFmt === 'General') cell.style = Object.assign({}, cell.style, { numFmt: fmt }); }
function frXDate(v) { const d = frParseDate(v); return d ? new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) : (frHas(v) ? String(v) : null); }
function frXNum(v) { return frHas(v) ? frNum(v) : null; }

// 급여 인상: 시급인상표 5행부터
async function frBuildRaise(reports) {
  const wb = await frLoadTemplate('raise');
  const ws = wb.getWorksheet('시급인상표') || wb.worksheets[0];
  const rows = [];
  reports.forEach(rep => (rep.rows || []).forEach(x => rows.push({ x, rep })));
  rows.forEach(({ x, rep }, i) => {
    const r = 5 + i;
    if (r > 43) frCopyRowStyle(ws, 43, r, 24);
    const set = (col, v) => { ws.getCell(col + r).value = v; };
    set('B', x.venue || null); set('C', x.manager || frEmpName(rep.author_id)); set('D', x.name || null); set('E', x.position || null);
    const f = ws.getCell('F' + r); f.style = Object.assign({}, f.style, { numFmt: '@' }); f.value = x.rrn6 ? String(x.rrn6) : null;
    set('G', x.biz || null);
    set('H', frXNum(x.curBill)); set('I', frXNum(x.curReal)); set('J', frXNum(x.curPay));
    set('K', { formula: `IF(I${r}-J${r}=0,"X","O")`, result: frIrr(x.curReal, x.curPay) || 'X' });
    set('L', frXNum(x.newBill)); set('M', frXNum(x.newReal)); set('N', frXNum(x.newPay));
    set('O', { formula: `IF(M${r}-N${r}=0,"X","O")`, result: frIrr(x.newReal, x.newPay) || 'X' });
    set('P', { formula: `IF(K${r}=O${r},"변동없음","변동")`, result: frIrrChange(x) || '변동없음' });
    set('Q', { formula: `M${r}-I${r}`, result: frRaiseAmt(x) });
    set('R', x.docParent || null); set('S', x.docHealth || null); set('T', x.docContract || null);
    set('U', x.reason || null);
    const v = ws.getCell('V' + r); v.value = frXDate(x.startDate); if (v.value instanceof Date) frSetFmt(v, 'yyyy-mm-dd');
    const w = ws.getCell('W' + r); w.value = rep.submitted_at ? frXDate(localDateOf(rep.submitted_at)) : null; if (w.value instanceof Date) frSetFmt(w, 'yyyy-mm-dd');
    const xx = ws.getCell('X' + r); const pd = frParseDate(x.prevDate); xx.value = pd ? frXDate(x.prevDate) : (x.prevDate || null); if (xx.value instanceof Date) frSetFmt(xx, 'yyyy-mm-dd');
  });
  return wb;
}

// 펑크율: '투입' 시트에 날짜별 줄, 1~12월 시트는 업장 × 주차 합계(공식 + 계산값)
async function frBuildPunk(reports) {
  if (!FR_VENUES.length) await frLoadVenues();
  const wb = await frLoadTemplate('punk');
  const inp = wb.getWorksheet('투입');
  const data = [];
  reports.forEach(rep => (rep.rows || []).forEach(x => { const d = frParseDate(x.date); if (d && frHas(x.venue)) data.push({ d, venue: String(x.venue).trim(), order: frNum(x.order), input: frNum(x.input) }); }));
  data.sort((a, b) => a.d - b.d || a.venue.localeCompare(b.venue));
  const lastRow = Math.max(497, data.length + 1);
  for (let r = 2; r <= lastRow; r++) {
    if (r > 497) frCopyRowStyle(inp, 497, r, 6);
    const x = data[r - 2];
    const a = inp.getCell('A' + r);
    a.value = x ? new Date(Date.UTC(x.d.getFullYear(), x.d.getMonth(), x.d.getDate())) : null;
    if (x) frSetFmt(a, 'yyyy-mm-dd');
    inp.getCell('B' + r).value = x ? x.venue : null;
    inp.getCell('C' + r).value = x ? x.order : null;
    inp.getCell('D' + r).value = x ? x.input : null;
    inp.getCell('E' + r).value = { formula: `IF($A${r}="","",MONTH($A${r}))`, result: x ? x.d.getMonth() + 1 : '' };
    inp.getCell('F' + r).value = { formula: `IF($A${r}="","",WEEKNUM($A${r},2)-WEEKNUM(DATE(YEAR($A${r}),MONTH($A${r}),1),2)+1)`, result: x ? frWeekOfMonth(frDateKey(x.d)) : '' };
  }
  const venues = FR_VENUES.slice();
  data.forEach(x => { if (!venues.includes(x.venue)) venues.push(x.venue); });
  const sheetOf = m => wb.getWorksheet(m === 1 ? '1 월' : m + '월') || wb.getWorksheet(m + '월');
  for (let m = 1; m <= 12; m++) {
    const ws = sheetOf(m); if (!ws) continue;
    const rowsNeeded = Math.max(17, venues.length);
    for (let i = 0; i < rowsNeeded; i++) {
      const r = 4 + i;
      if (r > 20) frCopyRowStyle(ws, 20, r, 16);
      const v = venues[i];
      ws.getCell('B' + r).value = v ? m : null;
      ws.getCell('C' + r).value = v || null;
      for (let w = 1; w <= 6; w++) {
        const sum = k => data.filter(x => x.venue === v && x.d.getMonth() + 1 === m && frWeekOfMonth(frDateKey(x.d)) === w).reduce((s, x) => s + x[k], 0);
        const f = col => `SUMIFS(투입!$${col}$2:$${col}$${lastRow},투입!$E$2:$E$${lastRow},${m},투입!$B$2:$B$${lastRow},$C${r},투입!$F$2:$F$${lastRow},${w})`;
        ws.getCell(r, 5 + (w - 1) * 2).value = { formula: f('C'), result: v ? sum('order') : 0 };
        ws.getCell(r, 6 + (w - 1) * 2).value = { formula: f('D'), result: v ? sum('input') : 0 };
      }
    }
  }
  return wb;
}
async function frExport(kind, reports, name) {
  if (!reports.length) { toast('내려받을 문서가 없어요', true); return; }
  toast('엑셀을 만드는 중이에요…');
  try {
    const wb = kind === 'raise' ? await frBuildRaise(reports) : await frBuildPunk(reports);
    await frSaveWorkbook(wb, name);
  } catch (e) { console.error(e); toast('엑셀을 만들지 못했어요: ' + (e.message || e), true); }
}
function frSafeName(s) { return String(s || '').replace(/[\\/:*?"<>|]/g, '').trim(); }
function frExportOne(kind, id) {
  const st = FR[kind];
  const r = st.inbox.find(x => x.id === id) || st.mine.find(x => x.id === id);
  if (!r) return;
  frExport(kind, [r], `${FR_CONF[kind].file}_${r.period}_${frSafeName(frEmpName(r.author_id))}.xlsx`);
}
function frExportPeriod(kind) {
  const st = FR[kind];
  frExport(kind, st.inbox, `${FR_CONF[kind].file}_${st.period}_전체.xlsx`);
}
async function frExportYear() {
  const y = FR.punk.period.slice(0, 4);
  const { data, error } = await sb.from('field_reports').select('*').eq('kind', 'punk').like('period', y + '-%').neq('status', 'draft');
  if (error) { toast('불러오지 못했어요: ' + error.message, true); return; }
  frExport('punk', data || [], `${FR_CONF.punk.file}_${y}_누적.xlsx`);
}
