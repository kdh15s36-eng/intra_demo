// SCV NET 체험판 · 가상 서버 (실제 Supabase 대신 이 브라우저 안에서만 동작)
;
// SCV NET 체험판 · 가상 회사 데이터 (실제 직원 · 업장 · 개인정보 없음)
// 매일 새로 만들어지고, 그날 안에서는 체험한 내용이 이 브라우저에 남아요.
(function () {
  const DEMO_VER = 'demo-v1';
  window.__MOCK_SKIP_MSG_SEED = true;
  window.__DEMO_PERSONAS = [
    { emp: 'SCV-002', name: '정하늘', who: '관리팀 대리 · 관리자', desc: '결재함 · 관리자 화면 · 전체공지 쓰기까지 모두' },
    { emp: 'SCV-006', name: '박지훈', who: '영업팀 대리 · 현장 담당', desc: '근무자 급여 인상 · 펑크율 작성과 제출' },
    { emp: 'SCV-008', name: '강민재', who: '인사팀 대리 · 인사', desc: '들어온 급여 인상 요청 검수' },
    { emp: 'SCV-007', name: '윤서아', who: '영업팀 사원 · 일반 직원', desc: '일반 직원이 보는 화면 그대로' },
  ];

  window.__MOCK_DB_INIT = function (h) {
    const { uid, dk, now } = h;
    const todayKey = dk(now);
    try {
      const saved = JSON.parse(localStorage.getItem('db') || 'null');
      if (saved && saved.v === DEMO_VER && saved.day === todayKey && saved.DB) return saved.DB;
    } catch (e) {}
    return build(h);
  };

  function build({ uid, dk, now }) {
    const pad = n => String(n).padStart(2, '0');
    const day = n => { const d = new Date(now); d.setDate(d.getDate() + n); return d; };
    const ymd = n => dk(day(n));
    const at = (n, hh, mm) => { const d = day(n); d.setHours(hh, mm || 0, 0, 0); return d.toISOString(); };
    const today = ymd(0);
    const wd = now.getDay();
    const mon = ymd(-((wd + 6) % 7));
    const nextFri = (() => { let k = (5 - wd + 7) % 7; if (k < 2) k += 7; return k; })();
    const label = n => { const d = day(n); return `${d.getMonth() + 1}월 ${d.getDate()}일(${'일월화수목금토'[d.getDay()]})`; };
    const ym = today.slice(0, 7);
    const prevYm = (() => { const d = new Date(now.getFullYear(), now.getMonth() - 1, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; })();
    const isWeekday = n => { const g = day(n).getDay(); return g !== 0 && g !== 6; };

    // ── 직원 (가상) ──
    const P = (n, emp, name, dept, position, role, hire, leave) => ({
      id: uid(n), employee_id: emp, name, email: emp.toLowerCase() + '@demo.local', dept, position,
      phone: '010-0000-' + pad(n).padStart(4, '0'), hire_date: hire, birth_date: '1992-0' + ((n % 9) + 1) + '-1' + (n % 9),
      avatar_url: null, work_type: '사무직', annual_leave_days: leave, role, is_active: true,
    });
    const profiles = [
      P(1, 'SCV-001', '문태호', '경영진', '대표이사', 'ADMIN', '2016-03-02', 0),
      P(2, 'SCV-002', '정하늘', '관리팀', '대리', 'ADMIN', '2021-04-01', 16),
      P(3, 'SCV-003', '최유진', '관리팀', '사원', 'EMPLOYEE', ymd(-150), 15),
      P(4, 'SCV-004', '한도윤', '관리팀', '주임', 'EMPLOYEE', '2023-02-13', 15),
      P(5, 'SCV-005', '오세린', '영업팀', '팀장', 'LEAD', '2017-09-01', 19),
      P(6, 'SCV-006', '박지훈', '영업팀', '대리', 'EMPLOYEE', '2020-11-02', 17),
      P(7, 'SCV-007', '윤서아', '영업팀', '사원', 'EMPLOYEE', '2024-03-04', 15),
      P(8, 'SCV-008', '강민재', '인사팀', '대리', 'HR', '2019-05-20', 17),
      P(9, 'SCV-009', '서지우', '인사팀', '사원', 'EMPLOYEE', '2024-09-02', 15),
      P(10, 'SCV-010', '이준호', '기획팀', '과장', 'EMPLOYEE', '2018-06-11', 18),
      P(11, 'SCV-011', '김나래', '회계팀', '대리', 'EMPLOYEE', '2020-02-03', 16),
      P(12, 'SCV-012', '장예린', '총무팀', '사원', 'EMPLOYEE', '2025-01-06', 15),
      P(13, 'SCV-013', '송하람', '마케팅팀', '사원', 'EMPLOYEE', '2023-10-16', 15),
    ];
    const U = {}; profiles.forEach(p => { U[p.name] = p.id; });

    // ── 결재 ──
    let aid = 0, fid = 0;
    const approvals = [], approval_flow = [];
    const doc = (who, template, type, title, form, status, steps, extra) => {
      const id = ++aid;
      const cur = steps.findIndex(s => s[1] === 'pending');
      approvals.push(Object.assign({ id, doc_no: `D-${today.slice(2, 4)}${pad(id)}`, template, type, title, requester_id: U[who], form_data: form, status, current_step: cur >= 0 ? cur + 1 : steps.length, total_steps: steps.length, amount: null, submitted_at: at(-(extra && extra.ago || 1), 10), attachments: [], reference_ids: [] }, extra || {}));
      steps.forEach((s, i) => approval_flow.push({ id: ++fid, approval_id: id, step_order: i + 1, approver_id: U[s[0]], action: s[1], comment: s[2] || null, acted_at: s[1] === 'pending' ? null : at(-(extra && extra.ago || 1) + 0, 15) }));
      return id;
    };
    doc('윤서아', 'leave', '휴가신청서', '연차', { type: '연차', days: '1', start: ymd(6), end: ymd(6), reason: '개인 사유' }, 'pending', [['오세린', 'pending'], ['정하늘', 'pending']]);
    const A2 = doc('박지훈', 'leave', '휴가신청서', '반차(오후)', { type: '반차(오후)', days: '0.5', start: ymd(2), end: ymd(2), reason: '주말 현장 준비' }, 'pending', [['정하늘', 'pending']], { ago: 0 });
    const A3 = doc('한도윤', 'purchase', '비품구매요청서', '프린터 토너', { item: '프린터 토너(검정)', qty: '2', price: '30000', amount: '60000', vendor: '사무용품몰', urgency: '일반', reason: '재고 소진' }, 'pending', [['정하늘', 'pending']], { amount: 60000 });
    const A4 = doc('최유진', 'sales_support', '영업지원금신청서', '업장 미팅 다과', { title: 'B컨벤션 담당자 미팅 다과', amount: '35000', usedate: ymd(3), reason: '연말 미팅' }, 'pending', [['정하늘', 'pending']], { amount: 35000 });
    doc('정하늘', 'leave', '휴가신청서', '연차', { type: '연차', days: '2', start: ymd(-33), end: ymd(-32), reason: '가족 여행' }, 'approved', [['문태호', 'approved']], { ago: 40 });
    doc('정하늘', 'purchase', '비품구매요청서', '회의실 모니터 케이블', { item: 'HDMI 케이블', qty: '3', price: '12000', amount: '36000', urgency: '일반', reason: '회의실 교체' }, 'pending', [['문태호', 'pending']], { amount: 36000, ago: 2 });
    const A7 = doc('박지훈', 'leave', '휴가신청서', '연차', { type: '연차', days: '1', start: ymd(-20), end: ymd(-20), reason: '병원' }, 'approved', [['오세린', 'approved']], { ago: 25 });
    doc('오세린', 'leave', '휴가신청서', '반차(오전)', { type: '반차(오전)', days: '0.5', start: today, end: today, reason: '개인 사유' }, 'approved', [['정하늘', 'approved']], { ago: 3 });
    doc('강민재', 'leave', '휴가신청서', '연차', { type: '연차', days: '3', start: ymd(-50), end: ymd(-48), reason: '휴식' }, 'approved', [['정하늘', 'approved']], { ago: 55 });
    doc('윤서아', 'leave', '휴가신청서', '연차', { type: '연차', days: '1', start: ymd(-12), end: ymd(-12), reason: '이사' }, 'approved', [['오세린', 'approved'], ['정하늘', 'approved']], { ago: 15 });

    // ── 출퇴근 (이번 달 평일) ──
    const attendance = []; let atid = 0;
    const start = 1 - now.getDate();
    ['정하늘', '박지훈', '강민재', '윤서아', '최유진', '한도윤', '오세린', '이준호'].forEach((nm, k) => {
      for (let n = start; n <= 0; n++) {
        if (!isWeekday(n)) continue;
        if (n === 0 && ['정하늘', '박지훈', '강민재', '윤서아'].includes(nm)) continue; // 체험하는 사람은 오늘 직접 출근해 보기
        const inM = 48 + ((n * 7 + k * 3) % 20) - 8; const late = inM > 60;
        const ci = at(n, 8, 0); const c = new Date(ci); c.setMinutes(c.getMinutes() + inM);
        const co = n === 0 ? null : (() => { const d = new Date(at(n, 18, 0)); d.setMinutes(d.getMinutes() + ((n + k) % 4) * 10); return d.toISOString(); })();
        attendance.push({ id: ++atid, user_id: U[nm], work_date: ymd(n), check_in_at: c.toISOString(), check_out_at: co, work_minutes: co ? Math.round((new Date(co) - c) / 60000) - 60 : 0, att_type: '근무', checked: true, is_late: late ? 1 : 0 });
      }
    });

    // ── 이번 주 배치 ──
    const weekly_schedules = [];
    const plan = { '관리팀': ['office', 'office', 'office', 'office', 'office', 'off', 'off'], '영업팀': ['office', 'field', 'office', 'office', 'off', 'field', 'field'], '인사팀': ['office', 'office', 'office', 'office', 'office', 'off', 'off'], '기획팀': ['office', 'office', 'field', 'office', 'office', 'off', 'off'] };
    profiles.forEach((p, k) => {
      const pl = plan[p.dept] || ['office', 'office', 'office', 'office', 'office', 'off', 'off'];
      pl.forEach((t, i) => weekly_schedules.push({ user_id: p.id, week_start: mon, day_index: i, type: p.name === '오세린' && i === (wd + 6) % 7 ? 'leave' : t, detail: t === 'field' ? (i >= 5 ? 'A웨딩홀 본관' : 'B컨벤션') : null }));
    });

    // ── 회사 일정 · 공휴일 ──
    const monthly_schedules = [
      { id: 1, schedule_date: ymd(nextFri), type: 'meeting', title: '정기 회의 (오후 4시)', description: '부서별 이번 달 실적 공유' },
      { id: 2, schedule_date: ymd(nextFri + 7), type: 'event', title: '송년회', description: '장소: 투표로 결정' },
      { id: 3, schedule_date: ymd(3), type: 'meeting', title: 'B컨벤션 담당자 미팅', description: '영업팀' },
      { id: 4, schedule_date: ymd(-5), type: 'meeting', title: '현장 안전 교육', description: '동절기 안전' },
    ];
    const holidays = [{ date: `${now.getFullYear()}-12-25`, name: '성탄절', is_substitute: false }, { date: `${now.getFullYear() + 1}-01-01`, name: '신정', is_substitute: false }];

    // ── 공지 ──
    const notices = [
      { id: 1, category: '공지', title: `${label(nextFri)} 정기 회의 안내`, body: `<p>${label(nextFri)} 오후 4시 대회의실에서 정기 회의가 있습니다.</p><p>부서별 이번 달 실적과 다음 달 계획을 준비해 주세요.</p>`, excerpt: `${label(nextFri)} 오후 4시 대회의실 · 부서별 실적 준비`, important: true, created_at: at(-1, 17, 30), author_id: U['문태호'], attachments: [] },
      { id: 2, category: '안내', title: '새 메신저 · SCV AI 체험판 안내', body: '<p>이번 주부터 새 메신저와 SCV AI를 체험판으로 먼저 써 봅니다.</p><p>써 보시고 불편한 점이나 좋은 점을 관리팀 채널에 남겨 주세요.</p>', excerpt: '새 메신저 · SCV AI 체험판 · 의견은 관리팀 채널로', important: true, created_at: at(-2, 9), author_id: U['정하늘'], attachments: [] },
      { id: 3, category: '공지', title: '동절기 현장 안전 수칙', body: '<p>눈 · 결빙이 잦은 계절입니다. 현장 출입로 미끄럼 주의, 난방기 주변 정리를 꼭 지켜 주세요.</p>', excerpt: '출입로 미끄럼 주의 · 난방기 주변 정리', important: false, created_at: at(-4, 10), author_id: U['오세린'], attachments: [] },
      { id: 4, category: '안내', title: '연말정산 서류 제출 안내', body: '<p>연말정산 서류는 다음 달 15일까지 인사팀에 제출해 주세요. 자세한 목록은 자료실에 있어요.</p>', excerpt: '다음 달 15일까지 인사팀 제출', important: false, created_at: at(-6, 14), author_id: U['강민재'], attachments: [] },
      { id: 5, category: '이벤트', title: '송년회 참석 조사', body: '<p>송년회 참석 여부를 메신저 투표방에 남겨 주세요 🎉</p>', excerpt: '참석 여부를 메신저에 남겨 주세요', important: false, created_at: at(-8, 11), author_id: U['정하늘'], attachments: [] },
    ];
    const notice_reads = [];
    ['박지훈', '강민재', '윤서아'].forEach(nm => [3, 4, 5].forEach(n => notice_reads.push({ id: notice_reads.length + 1, notice_id: n, user_id: U[nm] })));
    [1, 2, 3, 4, 5].forEach(n => notice_reads.push({ id: notice_reads.length + 1, notice_id: n, user_id: U['정하늘'] }));

    // ── 지출 ──
    const expense_items = []; let eid = 0;
    const ex = (nm, n, card, cat, desc, amt) => expense_items.push({ id: ++eid, user_id: U[nm], spent_date: ymd(n), card_type: card, category: cat, description: desc, amount: amt, status: 'draft', receipt_path: null, created_at: at(n, 19) });
    ['정하늘', '박지훈', '강민재', '윤서아'].forEach((nm, k) => {
      ex(nm, Math.max(start, -9 + k), 'company', '식대', '팀 점심', 48000 + k * 3000);
      ex(nm, Math.max(start, -6 + k), 'personal', '교통비', '현장 이동 택시', 12400 + k * 900);
      ex(nm, Math.max(start, -2), 'company', '소모품', '현장용 장갑 · 핫팩', 23000 + k * 1500);
    });

    // ── 알림 ──
    const notifications = []; let nid = 0;
    const nt = (nm, type, title, message, link, n, read) => notifications.push({ id: ++nid, user_id: U[nm], type, title, message, link, read_at: read ? at(n, 18) : null, created_at: at(n, 11) });

    // ── 현장 보고 ──
    const venues = ['A웨딩홀 본관', 'A웨딩홀 별관', 'B컨벤션', 'C호텔 그랜드볼룸', 'D채플'];
    const raiseRows = [
      { venue: 'A웨딩홀 본관', manager: '박지훈', name: '김하윤', position: '서빙', rrn6: '010203', biz: 'O', curBill: 12500, curReal: 11000, curPay: 11000, newBill: 13000, newReal: 11500, newPay: 11500, docParent: 'O', docHealth: 'O', docContract: 'O', reason: '1년 근속 · 근무 평가 우수', startDate: `${ym}-16`, prevDate: '-' },
      { venue: 'A웨딩홀 본관', manager: '박지훈', name: '이도현', position: '서빙', rrn6: '000815', biz: 'O', curBill: 12500, curReal: 11000, curPay: 10500, newBill: 13000, newReal: 11500, newPay: 11000, docParent: 'O', docHealth: 'D', docContract: 'O', reason: '주말 고정 근무', startDate: `${ym}-16`, prevDate: `${now.getFullYear() - 1}-06-01` },
      { venue: 'B컨벤션', manager: '박지훈', name: '최서연', position: '연회', rrn6: '990427', biz: 'O', curBill: 13000, curReal: 11500, curPay: 11500, newBill: 13500, newReal: 12000, newPay: 12000, docParent: 'O', docHealth: 'O', docContract: 'O', reason: '팀장 대행 업무', startDate: `${ym}-16`, prevDate: '-' },
    ];
    const punkRows = [];
    for (let i = 1; i <= 12; i++) {
      const v = venues[i % 4]; const order = 6 + (i * 3) % 9; const punk = (i % 5 === 0) ? 2 : (i % 3 === 0 ? 1 : 0);
      punkRows.push({ date: `${prevYm}-${pad(Math.min(i * 2, 28))}`, venue: v, order, input: order - punk });
    }
    const field_reports = [
      { id: 1, kind: 'raise', period: ym, author_id: U['박지훈'], to_dept: '인사팀', cc_ids: [U['정하늘']], memo: '이번 달 3명 요청드려요', rows: raiseRows, status: 'submitted', submitted_at: at(-1, 16), is_late: false, reviewed_by: null, reviewed_at: null, review_comment: null, created_at: at(-2, 10), updated_at: at(-1, 16) },
      { id: 2, kind: 'punk', period: prevYm, author_id: U['박지훈'], to_dept: '기획팀', cc_ids: [], memo: '', rows: punkRows, status: 'draft', submitted_at: null, is_late: false, reviewed_by: null, reviewed_at: null, review_comment: null, created_at: at(-1, 11), updated_at: at(-1, 11) },
    ];
    nt('정하늘', 'approval_request', '결재 요청', '박지훈님의 휴가신청서 (반차 오후)', 'approval:' + A2, 0, false);
    nt('정하늘', 'approval_request', '결재 요청', '한도윤님의 비품구매요청서 (60,000원)', 'approval:' + A3, -1, false);
    nt('정하늘', 'approval_request', '결재 요청', '최유진님의 영업지원금신청서 (35,000원)', 'approval:' + A4, -1, false);
    nt('정하늘', 'field_submit', '근무자 급여 인상 제출 (참조)', '박지훈님이 이번 달 급여 인상 3명을 인사팀에 제출했어요', 'raise:1', -1, true);
    nt('박지훈', 'field_remind', '펑크율 마감 알림', `지난달 펑크율을 이번 달 10일까지 기획팀에 제출해 주세요`, 'punk:2', 0, false);
    nt('박지훈', 'approval_result', '결재 승인', '연차 1일이 승인됐어요', 'approval:' + A7, -20, true);
    nt('강민재', 'field_submit', '근무자 급여 인상 요청', '박지훈님이 이번 달 급여 인상 3명을 제출했어요', 'raise:1', -1, false);
    nt('윤서아', 'notice', '새 공지', '새 메신저 · SCV AI 체험판 안내', 'notice', -2, false);

    // ── 메신저 ──
    const msg_rooms = [], msg_members = [], msg_messages = [];
    let rid = 0, mid = 0;
    const room = o => { const r = Object.assign({ id: ++rid, name: null, dept: null, dm_key: null, created_by: null, created_at: at(-10, 9), last_message_id: null, last_message_at: null, last_message_preview: null, last_sender_id: null, notice_message_id: null }, o); msg_rooms.push(r); return r; };
    const join = (r, nm) => msg_members.push({ room_id: r.id, user_id: U[nm], joined_at: at(-10, 9), last_read_id: 0, cleared_before_id: 0, hidden: false, muted: false, pinned: false });
    const prev = m => { const t = String(m.body || '').replace(/\s+/g, ' ').trim(); if (t) return t.slice(0, 80); const fs = m.files; const img = fs.filter(f => /^image/.test(f.mime)).length; return img === fs.length ? (fs.length === 1 ? '사진' : `사진 ${fs.length}장`) : (fs.length === 1 ? '파일: ' + fs[0].name : `파일 ${fs.length}개`); };
    const say = (r, nm, body, n, hh, mm, extra) => {
      const m = Object.assign({ id: ++mid, room_id: r.id, sender_id: nm ? U[nm] : null, kind: nm ? 'text' : 'system', body, files: [], mentions: [], parent_id: null, also_in_room: false, reply_count: 0, last_reply_at: null, reactions: {}, edited_at: null, deleted_at: null, created_at: at(n, hh, mm) }, extra || {});
      if (m.files.length) m.files = m.files.map(f => Object.assign({ path: `${r.id}/${m.sender_id}/${mid}-${f.name}` }, f));
      msg_messages.push(m);
      if (!m.parent_id) Object.assign(r, { last_message_id: m.id, last_message_at: m.created_at, last_message_preview: m.kind === 'system' ? body : prev(m), last_sender_id: m.sender_id });
      else { const p = msg_messages.find(x => x.id === m.parent_id); p.reply_count++; p.last_reply_at = m.created_at; }
      return m;
    };
    const img = (name, w, h) => ({ name, size: 380000 + name.length * 1000, mime: 'image/jpeg', w: w || 1200, h: h || 900 });
    const file = (name, size, mime) => ({ name, size, mime: mime || 'application/octet-stream' });
    const R = (nm, ...ks) => { const o = {}; ks.forEach(([k, list]) => { o[k] = list.map(x => U[x]); }); return o; };

    const notice = room({ kind: 'notice', name: '전체공지' }), lounge = room({ kind: 'lounge', name: '라운지' });
    const depts = {};
    profiles.forEach(p => { join(notice, p.name); join(lounge, p.name); if (!depts[p.dept]) depts[p.dept] = room({ kind: 'dept', name: p.dept, dept: p.dept }); join(depts[p.dept], p.name); });
    say(notice, null, '전체공지 채널이에요. 관리자만 글을 쓸 수 있어요.', -3, 9);
    say(lounge, null, '새 메신저가 시작됐어요. 이전 라운지 대화는 옮기지 않았어요.', -3, 9);
    const n1 = say(notice, '정하늘', '이번 주부터 새 메신저를 시범 운영해요. 써 보시고 의견은 관리팀 채널에 남겨 주세요 🙏', -2, 9, 5);
    notice.notice_message_id = n1.id;
    say(notice, '문태호', `${label(nextFri)} 오후 4시 정기 회의 있습니다. 부서별 이번 달 실적 정리해서 와 주세요.`, -1, 17, 30, { reactions: R(0, ['check', ['정하늘', '오세린', '이준호', '강민재']]) });

    say(lounge, '송하람', '회사 앞에 국밥집 새로 열었대요 🍲', -1, 12, 10);
    say(lounge, '장예린', '오 내일 가볼래요!', -1, 12, 12);
    say(lounge, '윤서아', '출근길 눈 엄청 와요 ❄️ 다들 조심하세요', 0, 8, 55, { files: [img('출근길.jpg')] });
    say(lounge, '한도윤', '주차장 입구 미끄러워요. 천천히 들어오세요!', 0, 9, 2, { reactions: R(0, ['like', ['윤서아', '최유진', '송하람', '이준호', '김나래']]) });
    say(lounge, '이준호', '@정하늘 대리님 회의실 오늘 오후 4시로 예약해 뒀어요', 0, 11, 40, { mentions: [U['정하늘']] });

    const mg = depts['관리팀'];
    say(mg, '최유진', '12월 스케줄 초안 올렸어요. 금요일까지 확인 부탁드려요.', -1, 16, 20, { files: [file('12월_스케줄_초안.xlsx', 48200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')] });
    say(mg, '한도윤', '확인할게요!', -1, 16, 25);
    const t1 = say(mg, '최유진', '@정하늘 대리님, 이번 달 법인카드 영수증 다 모았어요. 정산 확인 부탁드립니다.', 0, 10, 40, { mentions: [U['정하늘']] });
    say(mg, '정하늘', '확인했어요. 오늘 오후에 정산 올릴게요.', 0, 10, 52, { parent_id: t1.id });
    say(mg, '한도윤', '출장 택시 영수증 2건 추가로 올렸어요.', 0, 11, 15, { parent_id: t1.id });
    say(mg, '최유진', '감사합니다!', 0, 11, 31, { parent_id: t1.id });

    const sales = depts['영업팀'];
    say(sales, '오세린', '이번 주말 예식 배치 공유드려요. 토 A웨딩홀 본관 3건, 일 B컨벤션 2건입니다.', -1, 18, 5, { files: [file('주말_예식_배치.pdf', 214000, 'application/pdf')] });
    say(sales, '박지훈', 'A웨딩홀 토요일 서빙 인원 2명 부족해요. 인력 더 구해볼게요.', -1, 18, 10);
    say(sales, '윤서아', 'B컨벤션 담당자님이 주차 안내 다시 보내 달라고 하셨어요.', 0, 9, 30);
    say(sales, '오세린', '@박지훈 대리님 지난달 펑크율 이번 주에 제출 부탁해요.', 0, 9, 35, { mentions: [U['박지훈']] });

    const hr = depts['인사팀'];
    say(hr, '강민재', '급여 인상 요청 들어오는 대로 검수할게요.', -1, 15, 0);
    say(hr, '서지우', '연말정산 안내 공지 초안 작성했어요. 확인 부탁드려요.', 0, 9, 10, { files: [file('연말정산_안내_초안.docx', 31000, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')] });
    say(depts['기획팀'], '이준호', '지난달 펑크율 집계표 준비 중이에요.', -1, 10, 0);
    say(depts['회계팀'], '김나래', '법인카드 마감은 매달 말일이에요.', -2, 10, 0);

    const dm = (a, b) => { const r = room({ kind: 'dm', dm_key: [U[a], U[b]].sort().join(':'), created_by: U[a] }); join(r, a); join(r, b); return r; };
    const d1 = dm('박지훈', '정하늘');
    say(d1, '박지훈', '대리님, 반차 결재 올렸어요. 확인 부탁드려요 🙏', 0, 10, 5);
    say(d1, '박지훈', '토요일 현장 준비 때문에 오후에 일찍 나가봐야 해서요.', 0, 10, 6);
    const d2 = dm('정하늘', '최유진');
    say(d2, '정하늘', '유진님 스케줄 초안 잘 봤어요 👍', -1, 17, 50);
    say(d2, '최유진', '감사합니다!', -1, 17, 52);
    const d3 = dm('강민재', '박지훈');
    say(d3, '강민재', '지훈님, 급여 인상 요청 잘 받았어요. 이도현 님 보건증만 확인해 주세요.', 0, 11, 0);
    const d4 = dm('오세린', '윤서아');
    say(d4, '오세린', '서아님 오늘 B컨벤션 미팅 같이 가요. 10시 출발!', 0, 8, 40);

    const g1 = room({ kind: 'group', name: '송년회 준비', created_by: U['정하늘'] });
    ['정하늘', '박지훈', '최유진', '한도윤', '윤서아'].forEach(nm => join(g1, nm));
    say(g1, null, '정하늘 님이 박지훈, 윤서아, 최유진, 한도윤 님을 초대했습니다.', -1, 13, 55);
    const gp = say(g1, '정하늘', '송년회 장소 후보 정리해서 올려요. 골라 주세요!', -1, 14, 0, { files: [file('송년회_장소후보.pdf', 2400000, 'application/pdf')], reactions: R(0, ['like', ['박지훈', '윤서아']]) });
    say(g1, '최유진', '2번 좋아요! 주차도 편하대요', -1, 14, 20, { parent_id: gp.id });
    say(g1, '한도윤', '저도 2번이요', -1, 14, 25, { parent_id: gp.id });
    say(g1, '박지훈', `날짜는 ${label(nextFri + 7)} 저녁 어떠세요?`, 0, 9, 40);
    say(g1, '윤서아', '좋아요 🙌', 0, 9, 45, { reactions: R(0, ['heart', ['최유진']]) });

    const g2 = room({ kind: 'group', name: '주말 현장 지원', created_by: U['오세린'] });
    ['오세린', '박지훈', '윤서아', '한도윤'].forEach(nm => join(g2, nm));
    say(g2, null, '오세린 님이 박지훈, 윤서아, 한도윤 님을 초대했습니다.', 0, 13, 0);
    say(g2, '오세린', '토요일 A웨딩홀 본관 서빙 2명 지원 가능하신 분 계실까요?', 0, 13, 10);
    say(g2, '한도윤', '저 오전 가능해요!', 0, 13, 15);
    say(g2, '오세린', '홀 세팅은 이렇게 돼요', 0, 13, 16, { files: [img('홀세팅_1.jpg', 1200, 900), img('홀세팅_2.jpg', 900, 1200)] });

    // 읽음: 기본은 다 읽음, 체험하는 사람은 일부 안 읽음
    const maxIn = r => Math.max(0, ...msg_messages.filter(m => m.room_id === r.id && !m.parent_id).map(m => m.id));
    const nth = (r, k) => { const ids = msg_messages.filter(m => m.room_id === r.id && !m.parent_id).map(m => m.id); return ids[Math.max(0, ids.length - 1 - k)] || 0; };
    msg_members.forEach(m => { m.last_read_id = maxIn(msg_rooms.find(r => r.id === m.room_id)); });
    const unread = (r, nm, k) => { const m = msg_members.find(x => x.room_id === r.id && x.user_id === U[nm]); if (m) m.last_read_id = nth(r, k); };
    unread(lounge, '정하늘', 2); unread(d1, '정하늘', 2); unread(g1, '정하늘', 2); unread(mg, '정하늘', 1);
    unread(sales, '박지훈', 2); unread(d3, '박지훈', 1); unread(g2, '박지훈', 3); unread(lounge, '박지훈', 3); unread(notice, '박지훈', 1);
    unread(hr, '강민재', 1); unread(lounge, '강민재', 4); unread(notice, '강민재', 1);
    unread(d4, '윤서아', 1); unread(g2, '윤서아', 3); unread(lounge, '윤서아', 1); unread(notice, '윤서아', 2);
    // 다른 사람들도 마지막 한두 개는 아직 안 읽음 (안 읽은 사람 수가 보이도록)
    ['송하람', '장예린', '김나래', '서지우', '이준호'].forEach((nm, k) => unread(lounge, nm, k % 3));
    unread(g1, '한도윤', 1); unread(g2, '윤서아', 3); unread(sales, '오세린', 0);

    return {
      profiles, approvals, approval_flow, attendance, weekly_schedules, monthly_schedules, notices, notice_reads, expense_items, notifications,
      chat_messages: [],
      folders: [{ id: 1, name: '양식', icon: '📁', sort_order: 1, allowed_roles: null, allowed_depts: null }, { id: 2, name: '현장 안내', icon: '📁', sort_order: 2, allowed_roles: null, allowed_depts: null }],
      files: [
        { id: 1, folder_id: 1, filename: '휴가신청서_양식.docx', storage_path: 'files/demo1.docx', size_bytes: 24576, mime_type: 'application/msword', download_count: 12, description: '휴가 신청 양식', password_hash: null, created_at: at(-60, 10), uploader_id: U['정하늘'] },
        { id: 2, folder_id: 1, filename: '지출결의서_양식.xlsx', storage_path: 'files/demo2.xlsx', size_bytes: 18432, mime_type: 'application/vnd.ms-excel', download_count: 30, description: '', password_hash: null, created_at: at(-60, 10), uploader_id: U['김나래'] },
        { id: 3, folder_id: 2, filename: '동절기_현장_안전수칙.pdf', storage_path: 'files/demo3.pdf', size_bytes: 512000, mime_type: 'application/pdf', download_count: 8, description: '현장 안전 교육 자료', password_hash: null, created_at: at(-5, 10), uploader_id: U['오세린'] },
      ],
      incidents: [
        { id: 1, occurred_at: at(-3, 14), category: '파손', venue: 'A웨딩홀 본관', manager: '박지훈', worker: '김하윤', content: '연회 중 와인잔 2개 파손', action: '현장 교체 · 업장 보고', result: '완료', cost: 8000, created_by: U['박지훈'], attachments: [] },
        { id: 2, occurred_at: at(-9, 11), category: '안전', venue: 'B컨벤션', manager: '오세린', worker: '최서연', content: '주방 앞 바닥 미끄러짐 (부상 없음)', action: '미끄럼 방지 매트 요청', result: '완료', cost: 0, created_by: U['오세린'], attachments: [] },
      ],
      weekly_reports: [{ id: 1, week_start: mon, dept: '영업팀', uploader_id: U['오세린'], filename: '영업팀_주간업무.xlsx', storage_path: 'weekly/demo.xlsx', size_bytes: 22000, mime_type: 'application/vnd.ms-excel', download_count: 2, created_at: at(-1, 17) }],
      holidays, worksites: [], login_popups: [], login_popup_dismissals: [],
      reminder_settings: [], push_prefs: [], push_subscriptions: [], audit_log: [], error_reports: [],
      app_settings: [{ key: 'punk_venues', value: venues }],
      field_reports, msg_rooms, msg_members, msg_messages, ai_messages: [], ai_usage: [],
    };
  }
  window.__DEMO_VER = DEMO_VER;
})();

;
// 테스트용 메모리 Supabase (브라우저에 주입) — 실제 서버 대신 쿼리를 흉내 내어 화면·기능을 실행해 보기 위함
(function () {
  const pad = n => String(n).padStart(2, '0');
  const dk = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const now = new Date();
  const today = dk(now);
  const addDays = (n) => { const d = new Date(now); d.setDate(d.getDate() + n); return dk(d); };
  const uid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
  const iso = (daysAgo, h) => { const d = new Date(now); d.setDate(d.getDate() - daysAgo); d.setHours(h || 10, 0, 0, 0); return d.toISOString(); };
  const mon = (() => { const d = new Date(now); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dk(d); })();

  const P = (n, emp, name, dept, position, role, hire, extra) => Object.assign({
    id: uid(n), employee_id: emp, name, email: emp.toLowerCase() + '@thescv.kr', dept, position, phone: '010-0000-00' + pad(n),
    hire_date: hire, birth_date: '1990-0' + ((n % 9) + 1) + '-1' + (n % 9), avatar_url: null, work_type: '사무직',
    annual_leave_days: 15, role, is_active: true,
  }, extra || {});
  const profiles = [
    P(1, 'SCV-001', '대표', '경영진', '대표이사', 'ADMIN', '2018-08-01', { annual_leave_days: 0 }),
    P(7, 'SCV-007', '테스트직원', '관리팀', '대리', 'ADMIN', '2022-06-01', { annual_leave_days: 16, birth_date: '1993-' + today.slice(5) }),
    P(2, 'SCV-002', '팀장A', '영업팀', '과장', 'LEAD', '2018-08-01', { annual_leave_days: 18 }),
    P(3, 'SCV-003', '직원B', '영업팀', '과장', 'EMPLOYEE', '2019-06-01', { annual_leave_days: 17 }),
    P(4, 'SCV-004', '인사C', '인사팀', '대리', 'HR', '2019-01-01', { annual_leave_days: 16 }),
    P(5, 'SCV-005', '직원D', '영업팀', '사원', 'EMPLOYEE', '2024-01-01'),
    P(6, 'SCV-006', '신입E', '기획팀', '사원', 'EMPLOYEE', '2025-12-01', { annual_leave_days: 11 }),
    P(8, 'SCV-008', '회계F', '회계팀', '사원', 'EMPLOYEE', '2023-03-01'),
    P(9, 'SCV-009', '퇴사자', '영업팀', '사원', 'EMPLOYEE', '2020-03-01', { is_active: false }),
  ];
  const ME = uid(7), LEAD = uid(2), EMP = uid(5);

  const DB = (window.__MOCK_DB_INIT && window.__MOCK_DB_INIT({ uid, iso, addDays, today, mon, dk, now })) || {
    profiles,
    approvals: [
      { id: 1, doc_no: 'A-1', template: 'leave', type: '휴가신청서', title: '연차', requester_id: EMP, form_data: { type: '연차', days: '1', start: addDays(3), end: addDays(3), reason: '개인 사유' }, status: 'pending', current_step: 1, total_steps: 2, amount: null, submitted_at: iso(1), attachments: [], reference_ids: [] },
      { id: 2, doc_no: 'A-2', template: 'expense', type: '지출결의서', title: '택시비', requester_id: uid(3), form_data: { date: today, amount: '18400', purpose: '미팅' }, status: 'pending', current_step: 1, total_steps: 1, amount: 18400, submitted_at: iso(0, 8), attachments: [], reference_ids: [] },
      { id: 3, doc_no: 'A-3', template: 'leave', type: '휴가신청서', title: '연차', requester_id: ME, form_data: { type: '연차', days: '2', start: addDays(-14), end: addDays(-13), reason: '휴식' }, status: 'approved', current_step: 1, total_steps: 1, submitted_at: iso(20), attachments: [], reference_ids: [] },
      { id: 4, doc_no: 'A-4', template: 'purchase', type: '비품구매요청서', title: '토너', requester_id: ME, form_data: { item: '토너', qty: '2', price: '30000', amount: '60000' }, status: 'pending', current_step: 1, total_steps: 1, amount: 60000, submitted_at: iso(2), attachments: [], reference_ids: [] },
      { id: 5, doc_no: 'A-5', template: 'leave', type: '휴가신청서', title: '반차', requester_id: LEAD, form_data: { type: '반차(오전)', days: '0.5', start: today, end: today }, status: 'approved', current_step: 1, total_steps: 1, submitted_at: iso(5), attachments: [], reference_ids: [] },
    ],
    approval_flow: [
      { id: 1, approval_id: 1, step_order: 1, approver_id: ME, action: 'pending', comment: null, acted_at: null },
      { id: 2, approval_id: 1, step_order: 2, approver_id: uid(1), action: 'pending', comment: null, acted_at: null },
      { id: 3, approval_id: 2, step_order: 1, approver_id: ME, action: 'pending' },
      { id: 4, approval_id: 3, step_order: 1, approver_id: LEAD, action: 'approved', acted_at: iso(19) },
      { id: 5, approval_id: 4, step_order: 1, approver_id: uid(1), action: 'pending' },
      { id: 6, approval_id: 5, step_order: 1, approver_id: ME, action: 'approved', acted_at: iso(4) },
    ],
    attendance: [
      { id: 1, user_id: ME, work_date: addDays(-1), check_in_at: iso(1, 9), check_out_at: iso(1, 18), work_minutes: 480, att_type: '근무', checked: true, is_late: 0 },
      { id: 2, user_id: EMP, work_date: today, check_in_at: iso(0, 9), check_out_at: null, work_minutes: 0, att_type: '근무', checked: true },
      { id: 3, user_id: uid(3), work_date: addDays(-2), check_in_at: iso(2, 9), check_out_at: null, att_type: '근무' },
    ],
    weekly_schedules: [
      { user_id: ME, week_start: mon, day_index: 0, type: 'office', detail: null },
      { user_id: EMP, week_start: mon, day_index: 5, type: 'off', detail: null },
    ],
    monthly_schedules: [{ id: 1, schedule_date: today, type: 'meeting', title: '주간 회의', description: '' }],
    notices: [
      { id: 1, category: '공지', title: '근무 안내', body: '<p>본문</p>', excerpt: '본문', important: true, created_at: iso(1), author_id: ME, attachments: [] },
      { id: 2, category: '이벤트', title: '이벤트', body: '이벤트', excerpt: '이벤트', important: false, created_at: iso(10), author_id: uid(1), attachments: [] },
    ],
    notice_reads: [{ id: 1, notice_id: 2, user_id: ME }],
    expense_items: [
      { id: 1, user_id: ME, spent_date: addDays(-3), card_type: 'personal', category: '교통비', description: '택시', amount: 12000, status: 'draft', receipt_path: null, created_at: iso(3) },
      { id: 2, user_id: ME, spent_date: addDays(-2), card_type: 'company', category: '식대', description: '점심', amount: 45000, status: 'draft', receipt_path: null, created_at: iso(2) },
      { id: 3, user_id: EMP, spent_date: addDays(-1), card_type: 'company', category: '식대', description: '간식', amount: 32000, status: 'draft', created_at: iso(1) },
    ],
    notifications: [
      { id: 1, user_id: ME, type: 'approval_request', title: '결재 요청', message: '직원D님의 휴가신청서', link: 'approval:1', read_at: null, created_at: iso(1) },
    ],
    chat_messages: [{ id: 1, user_uid: EMP, user_name: '직원D', user_dept: '영업팀', content: '안녕하세요', created_at: iso(0, 9), media_url: null }],
    folders: [{ id: 1, name: '양식', icon: '📁', sort_order: 1, allowed_roles: null, allowed_depts: null }],
    files: [{ id: 1, folder_id: 1, filename: '휴가신청서.docx', storage_path: 'files/a.docx', size_bytes: 2048, mime_type: 'application/msword', download_count: 0, description: '', password_hash: null, created_at: iso(30), uploader_id: ME }],
    incidents: [{ id: 1, occurred_at: iso(3, 14), category: '파손', venue: 'A홀', manager: '팀장A', worker: '직원D', content: '컵 파손', action: '교체', result: '완료', cost: 5000, created_by: LEAD, attachments: [] }],
    weekly_reports: [{ id: 1, week_start: mon, dept: '영업팀', uploader_id: LEAD, filename: 'report.xlsx', storage_path: 'weekly/r.xlsx', size_bytes: 1000, mime_type: 'application/vnd.ms-excel', download_count: 0, created_at: iso(1) }],
    holidays: [{ date: addDays(10), name: '테스트공휴일', is_substitute: false }],
    worksites: [],
    login_popups: [], login_popup_dismissals: [],
    reminder_settings: [], push_prefs: [], push_subscriptions: [],
    audit_log: [], error_reports: [],
    app_settings: [{ key: 'punk_venues', value: ['A웨딩홀 홀', 'A웨딩홀 주방', 'B컨벤션', 'C호텔'] }],
    field_reports: [],
    msg_rooms: [], msg_members: [], msg_messages: [], ai_messages: [], ai_usage: [],
  };
  window.__DB = DB; window.__CALLS = [];
  let seq = 5000;
  Object.values(DB).forEach(T => Array.isArray(T) && T.forEach(r => { if (typeof r.id === 'number' && r.id >= seq) seq = r.id + 10; }));

  function splitTop(str) {
    const out = []; let depth = 0, cur = '';
    for (const ch of str) {
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  function parseSel(str) {
    return splitTop(str || '*').map(item => {
      const i = item.indexOf('(');
      if (i < 0) return { col: item };
      const head = item.slice(0, i), inner = item.slice(i + 1, item.lastIndexOf(')'));
      let alias = null, rest = head;
      if (head.includes(':')) [alias, rest] = head.split(':');
      let [table, fk] = rest.split('!');
      return { embed: true, alias: alias || table, table, fk, cols: parseSel(inner) };
    });
  }
  const singular = t => t.replace(/_flow$/, '').replace(/s$/, '');
  function project(baseTable, row, sel) {
    const out = Object.assign({}, row);
    sel.filter(s => s.embed).forEach(s => {
      const T = DB[s.table] || [];
      if (s.fk && s.fk in row) { const t = T.find(r => String(r.id) === String(row[s.fk])); out[s.alias] = t ? project(s.table, t, s.cols) : null; return; }
      const fkName = singular(baseTable) + '_id';
      if (T.length && fkName in T[0]) { out[s.alias] = T.filter(r => String(r[fkName]) === String(row.id)).map(r => project(s.table, r, s.cols)); return; }
      const own = singular(s.table) + '_id';
      if (own in row) { const t = T.find(r => String(r.id) === String(row[own])); out[s.alias] = t ? project(s.table, t, s.cols) : null; return; }
      out[s.alias] = null;
    });
    return out;
  }
  function getv(row, col) {
    if (col.includes('->>')) { const [a, b] = col.split('->>'); const o = row[a] || {}; return o[b] == null ? null : String(o[b]); }
    if (col.includes('->')) { const [a, b] = col.split('->'); const o = row[a] || {}; return o[b]; }
    return row[col];
  }
  const cmp = (a, b) => { const na = Number(a), nb = Number(b); if (a !== null && b !== null && a !== '' && b !== '' && !isNaN(na) && !isNaN(nb) && typeof a !== 'boolean') return na - nb; return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0; };
  const likeRe = (p, ci) => new RegExp('^' + String(p).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '%').replace(/%/g, '.*') + '$', ci ? 'i' : '');
  function opTest(op, v, val) {
    switch (op) {
      case 'eq': return v != null && String(v) === String(val);
      case 'neq': return (v && typeof v === 'object' ? JSON.stringify(v) : String(v)) !== String(val);
      case 'gt': return v != null && cmp(v, val) > 0;
      case 'gte': return v != null && cmp(v, val) >= 0;
      case 'lt': return v != null && cmp(v, val) < 0;
      case 'lte': return v != null && cmp(v, val) <= 0;
      case 'in': { const arr = Array.isArray(val) ? val : String(val).replace(/^\(|\)$/g, '').split(','); return arr.map(String).includes(String(v)); }
      case 'is': return val === null || val === 'null' ? v == null : String(v) === String(val);
      case 'like': return v != null && likeRe(val).test(String(v));
      case 'ilike': return v != null && likeRe(val, true).test(String(v));
      case 'contains': return Array.isArray(v) ? [].concat(val).every(x => v.includes(x)) : true;
      case 'cs': { const want = Array.isArray(val) ? val : String(val).replace(/^\{|\}$/g, '').split(',').filter(Boolean); return Array.isArray(v) && want.every(x => v.map(String).includes(String(x))); }
      default: return true;
    }
  }
  function parseOr(str) {
    const parts = splitTop(str);
    return row => parts.some(p => {
      const m = p.match(/^([^.]+)\.(not\.)?([a-z]+)\.(.*)$/);
      if (!m) return true;
      const r = opTest(m[3], getv(row, m[1]), m[3] === 'in' ? m[4].replace(/^\(|\)$/g, '').split(',') : m[4]);
      return m[2] ? !r : r;
    });
  }

  function Q(table) {
    if (!DB[table]) DB[table] = [];
    const st = { table, op: 'select', sel: parseSel('*'), filters: [], order: [], limit: null, range: null, single: null, count: null, head: false, values: null, opts: {}, returning: false };
    const b = {
      select(cols, o) { if (st.op === 'select') { st.sel = parseSel(cols); if (o) { st.count = o.count || null; st.head = !!o.head; } } else st.returning = true; return b; },
      insert(v, o) { st.op = 'insert'; st.values = [].concat(v); st.opts = o || {}; return b; },
      upsert(v, o) { st.op = 'upsert'; st.values = [].concat(v); st.opts = o || {}; return b; },
      update(v) { st.op = 'update'; st.values = v; return b; },
      delete() { st.op = 'delete'; return b; },
      eq(c, v) { st.filters.push(r => opTest('eq', getv(r, c), v)); return b; },
      neq(c, v) { st.filters.push(r => opTest('neq', getv(r, c), v)); return b; },
      gt(c, v) { st.filters.push(r => opTest('gt', getv(r, c), v)); return b; },
      gte(c, v) { st.filters.push(r => opTest('gte', getv(r, c), v)); return b; },
      lt(c, v) { st.filters.push(r => opTest('lt', getv(r, c), v)); return b; },
      lte(c, v) { st.filters.push(r => opTest('lte', getv(r, c), v)); return b; },
      in(c, v) { st.filters.push(r => opTest('in', getv(r, c), v)); return b; },
      is(c, v) { st.filters.push(r => opTest('is', getv(r, c), v)); return b; },
      like(c, v) { st.filters.push(r => opTest('like', getv(r, c), v)); return b; },
      ilike(c, v) { st.filters.push(r => opTest('ilike', getv(r, c), v)); return b; },
      contains(c, v) { st.filters.push(r => opTest('contains', getv(r, c), v)); return b; },
      not(c, op, v) { st.filters.push(r => !opTest(op, getv(r, c), v)); return b; },
      filter(c, op, v) { st.filters.push(r => opTest(op, getv(r, c), v)); return b; },
      match(o) { Object.entries(o).forEach(([c, v]) => st.filters.push(r => opTest('eq', getv(r, c), v))); return b; },
      or(s) { st.filters.push(parseOr(s)); return b; },
      order(c, o) { st.order.push([c, !(o && o.ascending === false)]); return b; },
      limit(n) { st.limit = n; return b; },
      range(a, z) { st.range = [a, z]; return b; },
      single() { st.single = 'single'; return b; },
      maybeSingle() { st.single = 'maybe'; return b; },
      abortSignal() { return b; },
      then(res, rej) { let out; try { out = run(); } catch (e) { out = { data: null, error: { message: String(e && e.message || e) } }; } return Promise.resolve(out).then(res, rej); },
    };
    function frGuard(row, old) {
      if (table !== 'field_reports') return;
      row.to_dept = row.kind === 'raise' ? '인사팀' : row.kind === 'punk' ? '기획팀' : '';
      row.updated_at = new Date().toISOString();
      if (row.status === 'submitted' && (!old || old.status !== 'submitted')) {
        row.submitted_at = new Date().toISOString();
        const [y, m] = row.period.split('-').map(Number);
        const dl = new Date(y, m - 1 + (row.kind === 'punk' ? 1 : 0), 10, 23, 59, 59);
        row.is_late = new Date() > dl;
      }
      if (row.cc_ids == null) row.cc_ids = [];
      if (row.author_id == null && session) row.author_id = session.user.id;
    }
    function run() {
      const T = DB[table];
      window.__CALLS.push(table + ':' + st.op);
      const match = r => st.filters.every(f => f(r));
      let rows;
      if (st.op === 'select') {
        rows = T.filter(match);
        st.order.slice().reverse().forEach(([c, asc]) => rows.sort((a, z) => (asc ? 1 : -1) * cmp(getv(a, c) ?? '', getv(z, c) ?? '')));
        const count = rows.length;
        if (st.range) rows = rows.slice(st.range[0], st.range[1] + 1);
        if (st.limit != null) rows = rows.slice(0, st.limit);
        rows = rows.map(r => project(table, r, st.sel));
        if (st.head) return { data: null, error: null, count };
        return finish(rows, count);
      }
      if (st.op !== 'select' && window.__MOCK_ON_WRITE) setTimeout(window.__MOCK_ON_WRITE, 0);
      if (st.op === 'insert' || st.op === 'upsert') {
        const conflict = (st.opts.onConflict || 'id').split(',').map(s => s.trim());
        const res = [];
        st.values.forEach(v => {
          let ex = st.op === 'upsert' ? T.find(r => conflict.every(c => v[c] !== undefined && String(r[c]) === String(v[c]))) : null;
          if (ex) { Object.assign(ex, v); res.push(ex); return; }
          const row = Object.assign({}, v);
          frGuard(row, null);
          const hb = msgHookBefore(table, row, null); if (hb) throw new Error(hb);
          if (row.id == null && table !== 'weekly_schedules' && table !== 'holidays' && table !== 'app_settings') row.id = ++seq;
          if (!row.created_at) row.created_at = new Date().toISOString();
          T.push(row); res.push(row);
          msgHookAfter(table, 'INSERT', row, null);
        });
        return finish(st.returning ? res.map(r => project(table, r, st.sel)) : null, res.length);
      }
      if (st.op === 'update') {
        rows = T.filter(match);
        for (const r of rows) { const old = Object.assign({}, r); Object.assign(r, st.values); frGuard(r, old); const hb = msgHookBefore(table, r, old); if (hb) { Object.assign(r, old); return { data: null, error: { message: hb } }; } msgHookAfter(table, 'UPDATE', r, old); }
        return finish(st.returning ? rows.map(r => project(table, r, st.sel)) : null, rows.length);
      }
      if (st.op === 'delete') {
        rows = T.filter(match); rows.forEach(r => { T.splice(T.indexOf(r), 1); msgHookAfter(table, 'DELETE', r, r); });
        return finish(st.returning ? rows : null, rows.length);
      }
    }
    function finish(rows, count) {
      if (st.single) {
        const arr = rows || [];
        if (st.single === 'single' && arr.length !== 1) return { data: null, error: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' } };
        return { data: arr[0] || null, error: null, count };
      }
      return { data: rows, error: null, count: st.count ? count : null };
    }
    return b;
  }


  // ───────── v2.0 메신저 · AI 흉내 (sql/messenger.sql · scv_ai.sql 규칙을 간단히 따라함) ─────────
  const nowIso = () => new Date().toISOString();
  const chans = [];
  function msgVisibleTo(uid, row, table) {
    if (!uid) return false;
    const rid = table === 'msg_rooms' ? row.id : row.room_id;
    const m = DB.msg_members.find(x => x.room_id === rid && x.user_id === uid);
    if (!m) return table === 'msg_members' && row.user_id === uid;
    if (table === 'msg_messages') return row.id > (m.cleared_before_id || 0);
    return true;
  }
  function emit(table, ev, row, old) {
    if (window.__MOCK_ON_WRITE) setTimeout(window.__MOCK_ON_WRITE, 0);
    const me = session && session.user.id;
    chans.forEach(c => c.h.forEach(h => {
      if (h.type !== 'postgres_changes' || h.table !== table || !(h.event === '*' || h.event === ev)) return;
      if (ev !== 'DELETE' && !msgVisibleTo(me, row, table)) return;
      if (ev === 'DELETE' && table === 'msg_members' && !(old.user_id === me || DB.msg_members.some(x => x.room_id === old.room_id && x.user_id === me))) return;
      const payload = { eventType: ev, new: ev === 'DELETE' ? {} : JSON.parse(JSON.stringify(row)), old: ev === 'DELETE' ? { room_id: old.room_id, user_id: old.user_id, id: old.id } : {} };
      setTimeout(() => h.cb(payload), 30);
    }));
  }
  window.__mockEmit = emit;
  const nameOfUid = u => (DB.profiles.find(p => p.id === u) || {}).name || '알 수 없음';
  function msgPreviewRow(m) {
    if (m.deleted_at) return '삭제된 메시지입니다.';
    const t = String(m.body || '').replace(/\s+/g, ' ').trim(); if (t) return t.slice(0, 80);
    const fs = m.files || []; if (!fs.length) return '';
    const img = fs.filter(f => /^image\//.test(f.mime || '')).length;
    if (img === fs.length) return fs.length === 1 ? '사진' : `사진 ${fs.length}장`;
    return fs.length === 1 ? '파일: ' + fs[0].name : `파일 ${fs.length}개`;
  }
  let sysMode = false;
  function msgHookBefore(table, row, old) {
    if (table === 'msg_messages') {
      if (old) {
        if (sysMode) return null;
        if (old.kind === 'system') return '시스템 메시지는 바꿀 수 없어요';
        if (old.deleted_at) return '이미 삭제된 메시지예요';
        const me = session && session.user.id; const admin = (DB.profiles.find(p => p.id === me) || {}).role === 'ADMIN';
        if (row.deleted_at) { if (old.sender_id !== me && !admin) return '내가 보낸 메시지만 삭제할 수 있어요'; row.deleted_at = nowIso(); row.body = ''; row.files = []; row.mentions = []; return null; }
        if (old.sender_id !== me) return '내가 보낸 메시지만 수정할 수 있어요';
        if (row.body !== old.body) row.edited_at = nowIso();
        return null;
      }
      if (row.kind === 'system' && !sysMode) return '시스템 메시지는 직접 넣을 수 없어요';
      if (row.kind !== 'system') {
        if (session && !sysMode) row.sender_id = session.user.id;
        const room = DB.msg_rooms.find(r => r.id === row.room_id);
        const mem = DB.msg_members.find(m => m.room_id === row.room_id && m.user_id === row.sender_id);
        if (!room || !mem) return 'new row violates row-level security policy for table "msg_messages"';
        if (room.kind === 'notice' && (DB.profiles.find(p => p.id === row.sender_id) || {}).role !== 'ADMIN') return 'new row violates row-level security policy for table "msg_messages"';
        if (!String(row.body || '').trim() && !(row.files || []).length) return '빈 메시지는 보낼 수 없어요';
        if ((row.files || []).some(f => f.size > 52428800)) return '파일은 한 개 최대 50MB까지 보낼 수 있어요';
      }
      row.kind = row.kind || 'text'; row.files = row.files || []; row.mentions = (row.mentions || []).filter(u => DB.msg_members.some(m => m.room_id === row.room_id && m.user_id === u));
      row.reactions = {}; row.reply_count = 0; row.last_reply_at = null; row.edited_at = null; row.deleted_at = null;
      row.parent_id = row.parent_id == null ? null : row.parent_id; row.also_in_room = !!row.also_in_room && row.parent_id != null;
      row.created_at = row.created_at || nowIso();
    }
    if (table === 'ai_messages' && !old) { row.user_id = row.user_id || (session && session.user.id); row.meta = row.meta || {}; }
    return null;
  }
  function msgHookAfter(table, ev, row, old) {
    if (table === 'msg_messages') {
      if (ev === 'INSERT') {
        const room = DB.msg_rooms.find(r => r.id === row.room_id);
        if (row.parent_id == null || row.also_in_room) {
          Object.assign(room, { last_message_id: row.id, last_message_at: row.created_at, last_message_preview: row.kind === 'system' ? row.body.slice(0, 80) : msgPreviewRow(row), last_sender_id: row.sender_id || null });
          DB.msg_members.filter(m => m.room_id === row.room_id && m.hidden).forEach(m => { m.hidden = false; emit('msg_members', 'UPDATE', m); });
          const sm = DB.msg_members.find(m => m.room_id === row.room_id && m.user_id === row.sender_id);
          if (sm) { sm.last_read_id = Math.max(sm.last_read_id, row.id); emit('msg_members', 'UPDATE', sm); }
          emit('msg_rooms', 'UPDATE', room);
        }
        if (row.parent_id != null) {
          const p = DB.msg_messages.find(x => x.id === row.parent_id);
          if (p) { p.reply_count = (p.reply_count || 0) + 1; p.last_reply_at = row.created_at; emit('msg_messages', 'UPDATE', p); }
        }
      } else if (ev === 'UPDATE') {
        const room = DB.msg_rooms.find(r => r.id === row.room_id);
        if (row.deleted_at && room && room.notice_message_id === row.id) room.notice_message_id = null;
        if (room && room.last_message_id === row.id) { room.last_message_preview = msgPreviewRow(row); emit('msg_rooms', 'UPDATE', room); }
      }
    }
    if (/^msg_/.test(table)) emit(table, ev, row, old);
  }
  function sysPost(roomId, text) { sysMode = true; try { Q('msg_messages').insert({ room_id: roomId, kind: 'system', body: text, sender_id: null }).then(() => {}); } finally { sysMode = false; } }
  window.__mockSay = (uid, roomId, body, extra) => { sysMode = true; let out; Q('msg_messages').insert(Object.assign({ room_id: roomId, sender_id: uid, body, kind: 'text' }, extra || {})).select().single().then(r => { out = r.data; }); sysMode = false; return out; };
  window.__mockRead = (uid, roomId) => { const m = DB.msg_members.find(x => x.room_id === roomId && x.user_id === uid); const last = Math.max(0, ...DB.msg_messages.filter(x => x.room_id === roomId).map(x => x.id)); if (m) { m.last_read_id = last; emit('msg_members', 'UPDATE', m); } };
  // 처음 데이터
  (function seed() {
    if (window.__MOCK_SKIP_MSG_SEED) return;
    let rid = 0, mid = 0;
    const room = (o) => { const r = Object.assign({ id: ++rid, name: null, dept: null, dm_key: null, created_by: null, created_at: iso(30), last_message_id: null, last_message_at: null, last_message_preview: null, last_sender_id: null, notice_message_id: null }, o); DB.msg_rooms.push(r); return r; };
    const join = (r, u, lr) => DB.msg_members.push({ room_id: r.id, user_id: u, joined_at: iso(30), last_read_id: lr || 0, cleared_before_id: 0, hidden: false, muted: false, pinned: false });
    const say = (r, u, body, daysAgo, h, extra) => { const m = Object.assign({ id: ++mid, room_id: r.id, sender_id: u, kind: u ? 'text' : 'system', body, files: [], mentions: [], parent_id: null, also_in_room: false, reply_count: 0, last_reply_at: null, reactions: {}, edited_at: null, deleted_at: null, created_at: iso(daysAgo, h) }, extra || {}); DB.msg_messages.push(m); Object.assign(r, { last_message_id: m.id, last_message_at: m.created_at, last_message_preview: m.kind === 'system' ? body : msgPreviewRow(m), last_sender_id: u }); return m; };
    const active = DB.profiles.filter(p => p.is_active);
    const notice = room({ kind: 'notice', name: '전체공지' }), lounge = room({ kind: 'lounge', name: '라운지' });
    const depts = {};
    active.forEach(p => { join(notice, p.id); join(lounge, p.id); if (!depts[p.dept]) depts[p.dept] = room({ kind: 'dept', name: p.dept, dept: p.dept }); join(depts[p.dept], p.id); });
    say(notice, null, '전체공지 채널이에요. 관리자만 글을 쓸 수 있어요.', 3, 9);
    say(lounge, null, '새 메신저가 시작됐어요. 이전 라운지 대화는 옮기지 않았어요.', 3, 9);
    const n1 = say(notice, ME, '12월 정기 회의는 12일(금) 오후 4시입니다.', 1, 17);
    say(lounge, uid(3), '오늘 점심 메뉴 추천 받아요 🍜', 0, 11);
    const l2 = say(lounge, EMP, '@테스트직원 대리님 국밥 어떠세요?', 0, 11, { mentions: [ME] });
    say(lounge, LEAD, '저는 냉면이요', 0, 12);
    const mg = depts['관리팀'];
    say(mg, ME, '관리팀 채널이에요', 2, 9);
    const dm = room({ kind: 'dm', dm_key: [ME, EMP].sort().join(':'), created_by: ME });
    join(dm, ME); join(dm, EMP);
    say(dm, EMP, '대리님, 이번 달 정산 확인 부탁드려요.', 0, 10);
    const d2 = say(dm, EMP, '', 0, 10, { files: [{ path: dm.id + '/' + EMP + '/a.png', name: '영수증.png', size: 182000, mime: 'image/png', w: 800, h: 600 }, { path: dm.id + '/' + EMP + '/b.png', name: '영수증2.png', size: 120000, mime: 'image/png', w: 600, h: 800 }] });
    say(dm, EMP, '', 0, 10, { files: [{ path: dm.id + '/' + EMP + '/c.xlsx', name: '11월_정산.xlsx', size: 48000, mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }] });
    const grp = room({ kind: 'group', name: '12월 송년회 준비', created_by: ME });
    [ME, LEAD, EMP, uid(3)].forEach(u => join(grp, u));
    say(grp, null, '테스트직원 님이 팀장A, 직원B, 직원D 님을 초대했습니다.', 1, 15);
    const g1 = say(grp, LEAD, '장소 후보 3곳 정리했어요. 골라주세요!', 0, 9, { reactions: { like: [EMP, uid(3)], heart: [ME] } });
    say(grp, EMP, '2번 좋아요! 주차도 편하대요', 0, 9, { parent_id: g1.id });
    say(grp, uid(3), '저도 2번', 0, 9, { parent_id: g1.id });
    g1.reply_count = 2; g1.last_reply_at = iso(0, 9);
    say(grp, ME, '그럼 2번으로 예약할게요', 0, 10);
    // 읽음: 동현은 공지·라운지 일부만 읽음
    DB.msg_members.forEach(m => { if (m.user_id !== ME) m.last_read_id = Math.max(...DB.msg_messages.filter(x => x.room_id === m.room_id).map(x => x.id), 0) - (m.room_id === grp.id && m.user_id === EMP ? 1 : 0); });
    DB.msg_members.forEach(m => { if (m.user_id === ME) m.last_read_id = (m.room_id === lounge.id) ? l2.id - 2 : (m.room_id === dm.id ? d2.id - 2 : (m.room_id === notice.id ? n1.id : Math.max(...DB.msg_messages.filter(x => x.room_id === m.room_id && x.sender_id === ME).map(x => x.id), 0))); });
    DB.ai_messages.push({ id: 1, user_id: ME, role: 'user', content: '내 연차 며칠 남았어?', meta: {}, created_at: iso(1, 14) }, { id: 2, user_id: ME, role: 'assistant', content: '**연차 16일 중 2일을 쓰셔서 14일 남았어요.**\n- 사용: 연차 2일 (지난달)\n- 결재 중인 휴가 신청은 없어요', meta: { tools: ['get_my_leave'] }, created_at: iso(1, 14) });
    seq = Math.max(seq, mid, rid) + 10;
  })();
  function myRooms() {
    const me = session.user.id; const admin = (DB.profiles.find(p => p.id === me) || {}).role === 'ADMIN';
    return DB.msg_members.filter(m => m.user_id === me && !m.hidden).map(m => {
      const r = DB.msg_rooms.find(x => x.id === m.room_id);
      const unread = DB.msg_messages.filter(g => g.room_id === r.id && g.id > Math.max(m.last_read_id, m.cleared_before_id) && g.kind === 'text' && (g.parent_id == null || g.also_in_room) && g.sender_id !== me).length;
      const peers = (r.kind === 'dm' || r.kind === 'group') ? DB.msg_members.filter(x => x.room_id === r.id && x.user_id !== me).slice(0, 4).map(x => x.user_id) : null;
      return Object.assign({}, r, { muted: m.muted, pinned: m.pinned, last_read_id: m.last_read_id, member_count: DB.msg_members.filter(x => x.room_id === r.id).length, unread, peer_ids: peers, can_post: r.kind !== 'notice' || admin });
    }).sort((a, b) => (b.pinned - a.pinned) || String(b.last_message_at || b.created_at).localeCompare(String(a.last_message_at || a.created_at)));
  }
  function msgRpc(name, a) {
    const me = session && session.user.id;
    const ok = d => Promise.resolve({ data: d === undefined ? null : d, error: null });
    const bad = m => Promise.resolve({ data: null, error: { message: m } });
    const isMem = rid => DB.msg_members.some(m => m.room_id === rid && m.user_id === me);
    if (name === 'msg_my_rooms') return ok(myRooms());
    if (name === 'msg_open_dm') {
      if (!a.p_other || a.p_other === me) return bad('대화 상대를 골라주세요');
      const k = [me, a.p_other].sort().join(':');
      let r = DB.msg_rooms.find(x => x.kind === 'dm' && x.dm_key === k);
      if (!r) { r = { id: ++seq, kind: 'dm', dm_key: k, name: null, created_by: me, created_at: nowIso(), last_message_id: null, last_message_at: null, last_message_preview: null, last_sender_id: null, notice_message_id: null }; DB.msg_rooms.push(r); }
      [me, a.p_other].forEach(u => { if (!DB.msg_members.some(m => m.room_id === r.id && m.user_id === u)) { const m = { room_id: r.id, user_id: u, joined_at: nowIso(), last_read_id: 0, cleared_before_id: 0, hidden: false, muted: false, pinned: false }; DB.msg_members.push(m); emit('msg_members', 'INSERT', m); } });
      const mine = DB.msg_members.find(m => m.room_id === r.id && m.user_id === me); mine.hidden = false;
      return ok(r.id);
    }
    if (name === 'msg_create_group') {
      const ids = [...new Set(a.p_members || [])].filter(u => u !== me && DB.profiles.some(p => p.id === u && p.is_active));
      if (!ids.length) return bad('초대할 사람을 한 명 이상 골라주세요');
      const r = { id: ++seq, kind: 'group', name: (a.p_name || '').trim() || null, dm_key: null, created_by: me, created_at: nowIso(), last_message_id: null, last_message_at: null, last_message_preview: null, last_sender_id: null, notice_message_id: null };
      DB.msg_rooms.push(r);
      [...ids, me].forEach(u => { const m = { room_id: r.id, user_id: u, joined_at: nowIso(), last_read_id: 0, cleared_before_id: 0, hidden: false, muted: false, pinned: false }; DB.msg_members.push(m); emit('msg_members', 'INSERT', m); });
      sysPost(r.id, `${nameOfUid(me)} 님이 ${ids.map(nameOfUid).sort().join(', ')} 님을 초대했습니다.`);
      return ok(r.id);
    }
    if (name === 'msg_invite') {
      const r = DB.msg_rooms.find(x => x.id === a.p_room);
      if (!r || !isMem(r.id)) return bad('대화방을 찾을 수 없어요');
      if (r.kind !== 'group') return bad('그룹 대화에서만 초대할 수 있어요');
      const ids = (a.p_users || []).filter(u => !DB.msg_members.some(m => m.room_id === r.id && m.user_id === u));
      const last = Math.max(0, ...DB.msg_messages.filter(x => x.room_id === r.id).map(x => x.id));
      ids.forEach(u => { const m = { room_id: r.id, user_id: u, joined_at: nowIso(), last_read_id: last, cleared_before_id: last, hidden: false, muted: false, pinned: false }; DB.msg_members.push(m); emit('msg_members', 'INSERT', m); });
      if (ids.length) sysPost(r.id, `${nameOfUid(me)} 님이 ${ids.map(nameOfUid).sort().join(', ')} 님을 초대했습니다.`);
      return ok(ids.length);
    }
    if (name === 'msg_leave') {
      const r = DB.msg_rooms.find(x => x.id === a.p_room);
      if (!r || !isMem(r.id)) return bad('대화방을 찾을 수 없어요');
      if (['notice', 'lounge', 'dept'].includes(r.kind)) return bad('기본 채널은 나갈 수 없어요. 알림만 끌 수 있어요');
      const m = DB.msg_members.find(x => x.room_id === r.id && x.user_id === me);
      if (r.kind === 'dm') { const last = Math.max(0, ...DB.msg_messages.filter(x => x.room_id === r.id).map(x => x.id)); Object.assign(m, { hidden: true, cleared_before_id: last, last_read_id: last, pinned: false }); emit('msg_members', 'UPDATE', m); return ok(); }
      DB.msg_members.splice(DB.msg_members.indexOf(m), 1); emit('msg_members', 'DELETE', m, m);
      sysPost(r.id, `${nameOfUid(me)} 님이 나갔습니다.`);
      return ok();
    }
    if (name === 'msg_rename') {
      const r = DB.msg_rooms.find(x => x.id === a.p_room);
      if (!r || r.kind !== 'group') return bad('그룹 대화만 이름을 바꿀 수 있어요');
      r.name = (a.p_name || '').trim() || null; emit('msg_rooms', 'UPDATE', r);
      sysPost(r.id, `${nameOfUid(me)} 님이 대화방 이름을 ${r.name ? `'${r.name}'(으)로 바꿨습니다.` : '기본 이름으로 바꿨습니다.'}`);
      return ok();
    }
    if (name === 'msg_set_pref') { const m = DB.msg_members.find(x => x.room_id === a.p_room && x.user_id === me); if (m) { if (a.p_muted != null) m.muted = a.p_muted; if (a.p_pinned != null) m.pinned = a.p_pinned; } return ok(); }
    if (name === 'msg_mark_read') { const m = DB.msg_members.find(x => x.room_id === a.p_room && x.user_id === me); const mx = Math.max(0, ...DB.msg_messages.filter(x => x.room_id === a.p_room).map(x => x.id)); if (m && m.last_read_id < Math.min(a.p_upto, mx)) { m.last_read_id = Math.min(a.p_upto, mx); emit('msg_members', 'UPDATE', m); } return ok(); }
    if (name === 'msg_react') {
      const g = DB.msg_messages.find(x => x.id === a.p_msg); if (!g || !isMem(g.room_id)) return bad('메시지를 찾을 수 없어요');
      const r = Object.assign({}, g.reactions || {}); const arr = [...(r[a.p_emoji] || [])]; const i = arr.indexOf(me);
      if (i >= 0) arr.splice(i, 1); else arr.push(me);
      if (arr.length) r[a.p_emoji] = arr; else delete r[a.p_emoji];
      g.reactions = r; emit('msg_messages', 'UPDATE', g); return ok(r);
    }
    if (name === 'msg_set_notice') {
      const r = DB.msg_rooms.find(x => x.id === a.p_room); if (!r || !isMem(r.id)) return bad('대화방을 찾을 수 없어요');
      if ((r.kind === 'notice' || r.kind === 'lounge') && (DB.profiles.find(p => p.id === me) || {}).role !== 'ADMIN') return bad('이 채널의 공지는 관리자만 바꿀 수 있어요');
      r.notice_message_id = a.p_msg; emit('msg_rooms', 'UPDATE', r);
      if (a.p_msg) sysPost(r.id, `${nameOfUid(me)} 님이 공지를 등록했습니다.`);
      return ok();
    }
    return null;
  }
  const svgImg = (path) => { const h = [...path].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7) % 360; return 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="hsl(${h},45%,80%)"/><circle cx="400" cy="300" r="110" fill="hsl(${h},45%,65%)"/></svg>`); };
  function aiFake(body) {
    if (window.__MOCK_AI) return window.__MOCK_AI(body);
    const me = session.user.id;
    if (body.mode === 'summarize') return { reply: '**송년회 장소는 2번 후보로 정해졌어요.**\n- 팀장A님이 장소 후보 3곳을 올렸어요\n- 직원D·직원B님이 2번을 골랐어요 (주차 편함)\n- 할 일: 테스트직원 대리님이 2번 장소 예약\n- 결정: 12월 송년회 장소 = 2번', tools: [] };
    const q = String(body.message || '');
    const reply = /연차/.test(q) ? '**연차 16일 중 2일을 쓰셔서 14일 남았어요.**\n- 사용: 연차 2일\n- 결재 중인 휴가 신청은 없어요' : /결재/.test(q) ? '지금 결재할 문서가 **2건** 있어요.\n- 휴가신청서 · 직원D (연차 1일)\n- 지출결의서 · 직원B (18,400원)\n업무 > 결재 > 결재함 에서 처리할 수 있어요.' : '네, 확인했어요. 체험용 답변이에요.';
    DB.ai_messages.push({ id: ++seq, user_id: me, role: 'user', content: q, meta: {}, created_at: nowIso() }, { id: ++seq, user_id: me, role: 'assistant', content: reply, meta: { tools: /연차/.test(q) ? ['get_my_leave'] : /결재/.test(q) ? ['list_my_approvals'] : [] }, created_at: nowIso() });
    return { reply, tools: /연차/.test(q) ? ['get_my_leave'] : /결재/.test(q) ? ['list_my_approvals'] : [] };
  }

  let session = null;
  const listeners = [];
  const client = {
    from: Q,
    rpc(name, args) {
      window.__CALLS.push('rpc:' + name);
      if (/^msg_/.test(name)) { const r = msgRpc(name, args || {}); if (r) return r; }
      if (name === 'leave_calendar') {
        const rows = DB.approvals.filter(a => a.template === 'leave' && a.status === 'approved').map(a => {
          const p = DB.profiles.find(x => x.id === a.requester_id) || {};
          return { approval_id: a.id, requester_id: a.requester_id, emp_name: p.name, emp_position: p.position, emp_dept: p.dept, leave_kind: a.form_data.type, start_date: a.form_data.start, end_date: a.form_data.end || a.form_data.start };
        }).filter(r => r.start_date <= args.p_to && r.end_date >= args.p_from);
        return Promise.resolve({ data: rows, error: null });
      }
      if (name === 'field_report_review') {
        const r = DB.field_reports.find(x => x.id === args.p_id);
        if (!r) return Promise.resolve({ data: null, error: { message: '보고서를 찾을 수 없어요' } });
        if (r.status !== 'submitted') return Promise.resolve({ data: null, error: { message: '제출된 상태에서만 처리할 수 있어요' } });
        r.status = args.p_action === 'done' ? 'done' : 'returned';
        r.reviewed_by = session.user.id; r.reviewed_at = new Date().toISOString(); r.review_comment = args.p_comment || null;
        return Promise.resolve({ data: [{ author_id: r.author_id, status: r.status }], error: null });
      }
      return Promise.resolve({ data: null, error: null });
    },
    auth: {
      async getSession() { return { data: { session }, error: null }; },
      async getUser() { return { data: { user: session && session.user }, error: null }; },
      async signInWithPassword({ email }) {
        const emp = email.split('@')[0].toUpperCase();
        const p = DB.profiles.find(x => x.employee_id === emp);
        if (!p) return { data: {}, error: { message: 'Invalid login credentials' } };
        session = { user: { id: p.id, email, user_metadata: { employee_id: emp } }, access_token: 'x' };
        return { data: { user: session.user, session }, error: null };
      },
      async signOut() { session = null; return { error: null }; },
      async updateUser() { return { data: { user: session && session.user }, error: null }; },
      onAuthStateChange(cb) { listeners.push(cb); return { data: { subscription: { unsubscribe() {} } } }; },
      async refreshSession() { return { data: { session }, error: null }; },
    },
    storage: { from(bucket) { return {
      async upload(path, file) { window.__CALLS.push('storage:upload'); if (window.__MOCK_STORE) window.__MOCK_STORE.put(bucket, path, file); return { data: { path }, error: null }; },
      async remove() { return { data: [], error: null }; },
      async download() { return { data: new Blob(['x']), error: null }; },
      async createSignedUrl(p, sec, opt) { const u = window.__MOCK_STORE && window.__MOCK_STORE.url(bucket, p, opt); return { data: { signedUrl: u || (bucket === 'msg-files' ? svgImg(p) : 'about:blank#' + p) }, error: null }; },
      async createSignedUrls(ps) { return { data: (ps || []).map(p => ({ path: p, signedUrl: (window.__MOCK_STORE && window.__MOCK_STORE.url(bucket, p)) || svgImg(p), error: null })), error: null }; },
      getPublicUrl(p) { return { data: { publicUrl: 'about:blank#' + p } }; },
    }; } },
    functions: { async invoke(name, opt) { window.__CALLS.push('fn:' + name); if (name === 'scv-ai') { await new Promise(r => setTimeout(r, 300)); return { data: aiFake((opt && opt.body) || {}), error: null }; } return { data: { ok: true, tempPassword: 'temp1234' }, error: null }; } },
    channel(name) { const c = { name, h: [], on(type, f, cb) { c.h.push({ type, event: f && f.event, table: f && f.table, cb }); return c; }, subscribe(cb) { chans.push(c); if (typeof cb === 'function') setTimeout(() => cb('SUBSCRIBED'), 0); return c; }, send() { return Promise.resolve('ok'); }, unsubscribe() { const i = chans.indexOf(c); if (i >= 0) chans.splice(i, 1); }, track() {}, presenceState() { return {}; } }; return c; },
    removeChannel(c) { if (c && c.unsubscribe) c.unsubscribe(); },
  };
  window.__mock = { DB, Q, emit, sysPost, chans, nameOfUid, msgPreviewRow, getSession: () => session, setSys: v => { sysMode = v; }, client: () => client };
  window.supabase = { createClient: () => client };
})();

;
// SCV NET 체험판 · 가상 동료 답장 · SCV AI(규칙 답변) · 올린 사진 보관 · 체험 내용 저장
(function () {
  const M = window.__mock;
  if (!M) return;
  const DB = M.DB;
  const me = () => { const s = M.getSession(); return s && s.user.id; };
  const prof = id => DB.profiles.find(p => p.id === id) || {};
  const pad = n => String(n).padStart(2, '0');
  const dk = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayKey = () => dk(new Date());
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const won = n => Number(n || 0).toLocaleString('ko-KR') + '원';

  // ── 체험 내용 저장 (그날 안에서만) ──
  let saveT = null;
  window.__MOCK_ON_WRITE = function () {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      try { localStorage.setItem('db', JSON.stringify({ v: window.__DEMO_VER, day: todayKey(), DB })); } catch (e) {}
    }, 700);
  };

  // ── 올린 사진 · 파일: 이 화면을 연 동안만 보관 ──
  const blobs = new Map();
  window.__MOCK_STORE = {
    put(bucket, path, file) { try { if (file && typeof file === 'object' && 'size' in file) blobs.set(bucket + '/' + path, URL.createObjectURL(file)); } catch (e) {} },
    url(bucket, path) { return blobs.get(bucket + '/' + path) || null; },
    has(bucket, path) { return blobs.has(bucket + '/' + path); },
  };

  // ── 가상 동료: 내가 보내면 읽고 · 입력 중 · 답장 ──
  const REPLY = {
    ask: ['확인해 보고 바로 알려드릴게요!', '잠시만요, 찾아볼게요 🙂', '제가 알아보고 답드릴게요', '네 괜찮아요! 그렇게 해요 👍'],
    thanks: ['별말씀을요 😊', '언제든지요!', '저야말로 감사해요 🙏'],
    photo: ['사진 잘 받았어요 👍', '오 잘 나왔네요!', '확인했습니다 📸'],
    file: ['파일 확인했어요!', '받았습니다. 검토해 볼게요', '열어 볼게요 👀'],
    hi: ['안녕하세요! 👋', '반갑습니다 😄', '네 안녕하세요~'],
    food: ['저도 같이 가요!', '좋아요 🍚', '오 맛있겠다 😋'],
    mention: ['네, 확인했어요!', '넵 바로 볼게요', '알겠습니다 🙆'],
    plain: ['네 알겠습니다!', '좋아요 👍', '확인했어요!', '넵 👍', '오케이입니다 🙆', '그렇게 할게요!'],
  };
  function replyFor(m) {
    const t = String(m.body || '');
    if ((m.files || []).length && !t.trim()) return pick((m.files || []).every(f => /^image/.test(f.mime || '')) ? REPLY.photo : REPLY.file);
    if (/감사|고마|땡큐/.test(t)) return pick(REPLY.thanks);
    if (/안녕|하이|반가/.test(t)) return pick(REPLY.hi);
    if (/점심|밥|커피|간식|국밥/.test(t)) return pick(REPLY.food);
    if (/\?|언제|어디|몇 |몇시|어떻게|어때요|될까요/.test(t)) return pick(REPLY.ask);
    if (/가능해요|할게요|갈게요|하겠습니다/.test(t)) return pick(['감사해요! 🙏', '좋아요, 그럼 부탁드려요!', '오 다행이다 👍']);
    return pick(REPLY.plain);
  }
  function typing(roomId, u) {
    M.chans.filter(c => c.name === 'msg-typing-' + roomId).forEach(c => c.h.forEach(h => { if (h.type === 'broadcast') try { h.cb({ payload: { u } }); } catch (e) {} }));
  }
  function readBy(roomId, ids, uptoId) {
    ids.forEach((u, i) => setTimeout(() => {
      const mm = DB.msg_members.find(x => x.room_id === roomId && x.user_id === u);
      if (mm && mm.last_read_id < uptoId) { mm.last_read_id = uptoId; M.emit('msg_members', 'UPDATE', mm); }
    }, 900 + i * (700 + Math.random() * 900)));
  }
  const busy = new Set();
  const botChan = { name: 'demo-bot', h: [{ type: 'postgres_changes', event: 'INSERT', table: 'msg_messages', cb: p => onMine(p.new) }] };
  M.chans.push(botChan);
  function onMine(m) {
    if (!m || m.kind !== 'text' || m.sender_id !== me() || m.__bot) return;
    const r = DB.msg_rooms.find(x => x.id === m.room_id); if (!r) return;
    const others = DB.msg_members.filter(x => x.room_id === r.id && x.user_id !== m.sender_id).map(x => x.user_id);
    if (!others.length) return;
    // 읽기: 1:1 · 그룹은 다 읽음, 채널은 몇 명만
    const readers = (r.kind === 'dm' || r.kind === 'group') ? others : others.filter(() => Math.random() < 0.55);
    if (!m.parent_id || m.also_in_room) readBy(r.id, readers.sort(() => Math.random() - 0.5), m.id);
    if (r.kind === 'notice' || busy.has(r.id)) return;
    if (r.kind !== 'dm' && r.kind !== 'group' && Math.random() < 0.35 && !(m.mentions || []).length) return;
    const mentioned = (m.mentions || []).filter(u => others.includes(u));
    const who = mentioned[0] || (r.kind === 'dm' ? others[0] : pick(readers.length ? readers : others));
    busy.add(r.id);
    setTimeout(() => typing(r.id, who), 1400);
    setTimeout(() => typing(r.id, who), 3600);
    setTimeout(() => {
      busy.delete(r.id);
      const body = mentioned.length ? pick(REPLY.mention) : replyFor(m);
      const extra = m.parent_id ? { parent_id: m.parent_id } : {};
      window.__mockSay(who, r.id, body, extra);
      if (Math.random() < 0.4) {
        const g = DB.msg_messages.find(x => x.id === m.id);
        if (g && !g.deleted_at) { const k = pick(['like', 'heart', 'check']); g.reactions = Object.assign({}, g.reactions || {}); g.reactions[k] = [...new Set([...(g.reactions[k] || []), who])]; M.emit('msg_messages', 'UPDATE', g); }
      }
    }, 4200 + Math.random() * 1800);
  }
  // 로그인하고 조금 뒤, 라운지에 새 글 하나 (실시간으로 오는 느낌)
  let ambient = false;
  window.__DEMO_AMBIENT = function () {
    if (ambient) return; ambient = true;
    setTimeout(() => {
      const lounge = DB.msg_rooms.find(r => r.kind === 'lounge'); if (!lounge) return;
      const cand = DB.profiles.filter(p => p.id !== me() && ['장예린', '김나래', '송하람'].includes(p.name));
      const who = pick(cand); if (!who) return;
      window.__mockSay(who.id, lounge.id, '탕비실에 간식 왔어요 🍩 오후에 드세요!');
    }, 25000);
  };

  // ── SCV AI (체험판: 미리 만든 규칙으로 가상 데이터를 찾아 답함) ──
  function leaveInfo(uid) {
    const p = prof(uid); const y = new Date().getFullYear(); const today = todayKey();
    const hd = p.hire_date || '';
    const tn = (() => { if (!/^\d{4}-\d{2}-\d{2}/.test(hd)) return 999; const [a, b, c] = hd.split('-').map(Number); const [x, y2, z] = today.split('-').map(Number); return (x - a) * 12 + (y2 - b) - (z < c ? 1 : 0); })();
    const monthly = tn < 12;
    const anniv = /^\d{4}-/.test(hd) ? `${Number(hd.slice(0, 4)) + 1}${hd.slice(4, 10)}` : '';
    let annual = 0, mon = 0; const items = [], pending = [];
    DB.approvals.filter(a => a.template === 'leave' && a.requester_id === uid).forEach(a => {
      const fd = a.form_data || {}; const t = fd.type || ''; let d = parseFloat(fd.days); if (isNaN(d)) d = t.includes('반차') ? 0.5 : 1;
      if (a.status === 'pending') { pending.push(`${t} ${d}일 (${fd.start})`); return; }
      if (a.status !== 'approved') return;
      if (t === '월차' || ((!t || t === '연차' || t.includes('반차')) && anniv && fd.start < anniv)) { mon += d; items.push(`${t} ${d}일 (${fd.start})`); return; }
      if (!String(fd.start || '').startsWith(String(y))) return;
      if (['병가', '경조사', '특별휴가'].includes(t)) return;
      annual += d; items.push(`${t} ${d}일 (${fd.start}${fd.end && fd.end !== fd.start ? ' ~ ' + fd.end : ''})`);
    });
    const total = monthly ? Math.min(Math.max(tn, 0), 11) : (p.annual_leave_days ?? 15);
    const used = monthly ? mon : annual;
    return { monthly, total, used, left: Math.max(0, total - used), items, pending };
  }
  const SCH = { office: '사무실', field: '현장', off: 'D.O(휴무)', leave: '휴가', standby: '현장대기' };
  function answer(q, uid) {
    const p = prof(uid); const today = todayKey();
    if (/연차|월차|휴가.*(남|며칠|몇)|남은.*휴가/.test(q)) {
      const L = leaveInfo(uid);
      return { tools: ['get_my_leave'], reply: `**${L.monthly ? '월차' : '연차'} ${L.total}일 중 ${L.used}일을 써서 ${L.left}일 남았어요.**\n` + (L.items.length ? L.items.slice(0, 4).map(x => '- 사용: ' + x).join('\n') + '\n' : '- 올해 쓴 휴가는 아직 없어요\n') + (L.pending.length ? `- 결재 중: ${L.pending.join(', ')}` : '- 결재 중인 휴가 신청은 없어요') + (L.monthly ? '\n입사 1년 미만이라 월차(매달 1개)로 계산했어요.' : '') };
    }
    if (/결재/.test(q)) {
      const mine = DB.approval_flow.filter(f => f.approver_id === uid && f.action === 'pending').map(f => DB.approvals.find(a => a.id === f.approval_id && a.status === 'pending' && a.current_step === f.step_order)).filter(Boolean);
      const my = DB.approvals.filter(a => a.requester_id === uid && a.status === 'pending');
      let r = mine.length ? `지금 **내가 결재할 문서가 ${mine.length}건** 있어요.\n` + mine.map(a => `- ${a.type} · ${prof(a.requester_id).name}${a.amount ? ' (' + won(a.amount) + ')' : a.form_data && a.form_data.start ? ` (${a.form_data.type || ''} ${a.form_data.start})` : ''}`).join('\n') : '지금 내가 결재할 문서는 없어요.';
      if (my.length) r += `\n\n내가 올린 문서 중 **진행 중 ${my.length}건**: ` + my.map(a => a.title).join(', ');
      return { tools: ['list_my_approvals'], reply: r + '\n결재는 업무 > 결재 > 결재함 에서 할 수 있어요.' };
    }
    if (/휴가인|휴가 중|쉬는 사람|누가.*휴가|오늘.*휴가/.test(q)) {
      const list = DB.approvals.filter(a => a.template === 'leave' && a.status === 'approved' && a.form_data.start <= today && (a.form_data.end || a.form_data.start) >= today);
      return { tools: ['get_leave_calendar'], reply: list.length ? `오늘 휴가인 사람은 **${list.length}명**이에요.\n` + list.map(a => `- ${prof(a.requester_id).name} (${prof(a.requester_id).dept}) · ${a.form_data.type}`).join('\n') : '오늘 휴가인 사람은 없어요.' };
    }
    if (/스케줄|배치|근무표|이번 주.*(어디|근무)/.test(q)) {
      const d = new Date(); const monK = dk(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)));
      const rows = DB.weekly_schedules.filter(s => s.user_id === uid && s.week_start === monK).sort((a, b) => a.day_index - b.day_index);
      if (!rows.length) return { tools: ['get_my_schedule'], reply: '이번 주 배치가 아직 없어요. 업무 > 스케줄 에서 확인해 주세요.' };
      const md = new Date(monK + 'T00:00:00');
      return { tools: ['get_my_schedule'], reply: '**이번 주 내 배치예요.**\n' + rows.map(s => { const x = new Date(md); x.setDate(md.getDate() + s.day_index); return `- ${x.getMonth() + 1}/${x.getDate()}(${'일월화수목금토'[x.getDay()]}) ${SCH[s.type] || s.type}${s.detail ? ' · ' + s.detail : ''}`; }).join('\n') };
    }
    if (/펑크|급여 인상|인상|현장 보고|마감/.test(q)) {
      const d = new Date(); const ym = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; const pv = new Date(d.getFullYear(), d.getMonth() - 1, 1); const pym = `${pv.getFullYear()}-${pad(pv.getMonth() + 1)}`;
      const mine = DB.field_reports.filter(r => r.author_id === uid || (r.cc_ids || []).includes(uid) || (p.dept === r.to_dept && r.status !== 'draft'));
      const st = { draft: '작성 중', submitted: '제출됨', returned: '수정 요청', done: '완료' };
      return { tools: ['get_field_reports'], reply: `**마감은 둘 다 이번 달 10일이에요.**\n- 근무자 급여 인상: ${ym}분 → ${d.getMonth() + 1}월 10일까지 인사팀\n- 펑크율: ${pym}분(지난달) → ${d.getMonth() + 1}월 10일까지 기획팀\n- 마감이 지나도 '늦은 제출'로 낼 수 있어요` + (mine.length ? '\n\n내가 볼 수 있는 보고:\n' + mine.map(r => `- ${r.kind === 'raise' ? '근무자 급여 인상' : '펑크율'} ${r.period} · ${prof(r.author_id).name} · ${st[r.status] || r.status}`).join('\n') : '') };
    }
    if (/지출|법인카드|정산|경비/.test(q)) {
      const ym = todayKey().slice(0, 7);
      const rows = DB.expense_items.filter(e => e.user_id === uid && String(e.spent_date).startsWith(ym));
      const sum = f => rows.filter(f).reduce((a, e) => a + Number(e.amount || 0), 0);
      return { tools: ['get_my_expenses'], reply: rows.length ? `**이번 달 지출 ${rows.length}건, 합계 ${won(sum(() => true))}이에요.**\n- 법인카드: ${won(sum(e => e.card_type === 'company'))}\n- 개인 지출: ${won(sum(e => e.card_type !== 'company'))}\n정산은 업무 > 비용 > 월말 정산 에서 해요.` : '이번 달 지출 내역이 없어요.' };
    }
    if (/출근|퇴근|출퇴근|근무 시간|지각/.test(q)) {
      const ym = todayKey().slice(0, 7);
      const rows = DB.attendance.filter(a => a.user_id === uid && String(a.work_date).startsWith(ym));
      const mins = rows.reduce((a, r) => a + (Number(r.work_minutes) || 0), 0);
      const late = rows.filter(r => Number(r.is_late) > 0).length;
      return { tools: ['get_my_attendance'], reply: `**이번 달 ${rows.filter(r => r.check_in_at).length}일 출근, 총 ${Math.floor(mins / 60)}시간 ${mins % 60}분 근무했어요.**\n- 지각: ${late}번\n` + (rows.some(r => r.work_date === todayKey()) ? '- 오늘은 출근 기록이 있어요' : '- 오늘은 아직 출근 기록이 없어요. 홈에서 출근하기를 눌러 보세요') };
    }
    const person = DB.profiles.find(x => x.is_active && x.name && q.includes(x.name));
    if (person && /연락|전화|번호|메일|누구|어느 부서|부서/.test(q)) {
      return { tools: ['find_employee'], reply: `**${person.name}** ${person.position} · ${person.dept}\n- 전화: ${person.phone}\n- 이메일: ${person.email}\n(체험판이라 가상 연락처예요)` };
    }
    if (/일정|회의|행사|송년회/.test(q) && !/초안|써/.test(q)) {
      const up = DB.monthly_schedules.filter(s => s.schedule_date >= today).sort((a, b) => a.schedule_date.localeCompare(b.schedule_date)).slice(0, 5);
      return { tools: ['get_company_events'], reply: up.length ? '**다가오는 회사 일정이에요.**\n' + up.map(s => `- ${s.schedule_date.slice(5).replace('-', '/')} ${s.title}`).join('\n') : '다가오는 일정이 없어요.' };
    }
    if (/공지/.test(q) && !/초안|써|작성/.test(q)) {
      const ns = [...DB.notices].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 3);
      return { tools: ['search_notices'], reply: '**최근 공지 3개예요.**\n' + ns.map(n => `- ${n.important ? '[중요] ' : ''}${n.title} · ${n.excerpt}`).join('\n') };
    }
    if (/초안|써 ?줘|작성해|문구/.test(q)) {
      const topic = (q.replace(/(공지|메시지|안내문|초안|써 ?줘|작성해 ?줘|좀|문구|를|을)/g, ' ').replace(/\s+/g, ' ').trim()) || '안내';
      return { tools: [], reply: `**[안내] ${topic}**\n\n안녕하세요, ${p.dept || ''} ${p.name}입니다.\n${topic} 관련해서 안내드립니다.\n\n- 일시: (날짜 · 시간)\n- 장소: (장소)\n- 준비물 · 참고: (내용)\n\n문의는 메신저로 편하게 주세요. 감사합니다.\n\n(체험판 예시 초안이에요. 실제 버전에서는 Claude가 내용에 맞게 다듬어 써요)` };
    }
    if (/메신저|대화|메시지.*찾|찾아/.test(q)) {
      const kw = (q.match(/['"“‘]([^'"”’]+)['"”’]/) || [])[1] || (q.replace(/(메신저|에서|대화|메시지|찾아 ?줘|찾아|얘기|좀|를|을)/g, ' ').trim().split(/\s+/)[0] || '');
      const rooms = DB.msg_members.filter(x => x.user_id === uid).map(x => x.room_id);
      const hits = kw.length >= 2 ? DB.msg_messages.filter(m => rooms.includes(m.room_id) && m.kind === 'text' && !m.deleted_at && String(m.body).includes(kw)).slice(-5) : [];
      return { tools: ['search_messages'], reply: hits.length ? `**'${kw}' 이(가) 나온 메시지 ${hits.length}개예요.**\n` + hits.map(m => `- ${prof(m.sender_id).name}: ${String(m.body).slice(0, 60)}`).join('\n') : `'${kw || '(검색어)'}' 이(가) 나온 메시지를 찾지 못했어요. 찾을 말을 따옴표로 감싸 주세요. 예) "정산" 메신저에서 찾아줘` };
    }
    if (/안녕|뭐 할 수|뭘 할 수|도움|사용법/.test(q)) {
      return { tools: [], reply: `안녕하세요 ${p.name}님! 저는 SCV AI예요.\n- 내 연차 · 스케줄 · 결재 · 출퇴근 · 지출 알려드려요\n- 공지 요약, 회사 일정, 오늘 휴가인 사람을 찾아드려요\n- 현장 보고 마감과 제출 상태를 알려드려요\n- 공지 · 메시지 초안을 써 드려요` };
    }
    return { tools: [], reply: '체험판 SCV AI는 미리 정해 둔 질문 위주로 답해요. 아래처럼 물어봐 주세요.\n- 내 연차 며칠 남았어?\n- 나한테 온 결재 뭐 있어?\n- 이번 주 내 스케줄 알려줘\n- 오늘 휴가인 사람 누구야?\n- 펑크율 마감 언제야?\n- 연말 대청소 공지 초안 써줘\n(실제 버전에서는 Claude가 더 자유롭게 답해요)' };
  }
  function summarize(roomId) {
    const list = DB.msg_messages.filter(m => m.room_id === roomId && m.kind === 'text' && !m.deleted_at).slice(-40);
    if (list.length < 3) return '요약할 대화가 아직 많지 않아요.';
    const people = [...new Set(list.map(m => prof(m.sender_id).name))];
    const asks = list.filter(m => /부탁|까지|해 ?주세요|확인/.test(m.body)).slice(-3);
    const last = list.slice(-4);
    return `**${people.slice(0, 3).join(' · ')}${people.length > 3 ? ` 외 ${people.length - 3}명` : ''} 님이 최근 ${list.length}개 메시지를 주고받았어요.**\n` +
      last.map(m => `- ${prof(m.sender_id).name}: ${String(m.body || '(파일)').slice(0, 50)}`).join('\n') +
      (asks.length ? '\n할 일: ' + asks.map(m => `${prof(m.sender_id).name} 님 요청 "${String(m.body).slice(0, 30)}"`).join(' / ') : '') +
      '\n\n(체험판 예시 요약이에요. 실제 버전에서는 Claude가 대화를 읽고 정리해요)';
  }
  // AI 답은 조금 생각하는 시간을 두고
  const cl = M.client(); const inv = cl.functions.invoke.bind(cl.functions);
  cl.functions.invoke = async (name, opt) => { if (name === 'scv-ai') await new Promise(r => setTimeout(r, 700 + Math.random() * 900)); return inv(name, opt); };
  window.__MOCK_AI = function (body) {
    const uid = me();
    if (body.mode === 'summarize') return { reply: summarize(Number(body.room_id)), tools: [] };
    const q = String(body.message || '');
    const a = answer(q, uid);
    const now = new Date().toISOString();
    DB.ai_messages.push({ id: Date.now(), user_id: uid, role: 'user', content: q, meta: {}, created_at: now }, { id: Date.now() + 1, user_id: uid, role: 'assistant', content: a.reply, meta: { tools: a.tools }, created_at: now });
    window.__MOCK_ON_WRITE();
    return a;
  };
})();
