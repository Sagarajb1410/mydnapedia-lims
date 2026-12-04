// Module 5: counselling screens (work list, booking, form, case file, action plan).
const { html, raw, field, select, statusPill } = require('./views');
const counselling = require('../counselling');
const { head: centreHead } = require('./pages-studio');
const form = require('../counselling-form');
const actionPlan = require('../action-plan');
const reports = require('../reports');
const samples = require('../samples');
const { fmtDateTime, fmtDate, UserError, istDate } = require('../util');
// The action plan window can be opened from report release until the plan is approved.
const PLAN_OPEN = ['REPORT_RELEASED', 'COUNSELLING_SCHEDULED', 'COUNSELLING_DONE', 'ACTION_PLAN_DRAFTED'];

const PLAN_STATUS = { blocked: 'Blocked', pending: 'Waiting for approval', rejected: 'Sent back', approved: 'Approved', delivered: 'Sent to client', superseded: 'Replaced' };
const PLAN_TONE = { blocked: 'bad', rejected: 'bad', pending: 'warn', approved: 'good', delivered: 'good' };

function allowed(ctx) {
  if (!['admin', 'counsellor'].includes(ctx.user.role)) throw new UserError('This page is for counsellors and the admin.');
}

function checkBox(check) {
  if (!check) return '';
  return html`${check.problems.length ? html`<div class="flash error" style="margin:8px 0"><b>Blocked.</b> <ul style="margin:4px 0 0 18px;padding:0">${check.problems.map((p) => html`<li>${p}</li>`)}</ul></div>`
    : html`<div class="flash ok" style="margin:8px 0">Passed the check: no partner names, partner reference or other client's details found.</div>`}
${check.warnings.length ? html`<div class="flash warn" style="margin:8px 0"><ul style="margin:0 0 0 18px;padding:0">${check.warnings.map((w) => html`<li>${w}</li>`)}</ul></div>` : ''}`;
}

module.exports = function (router, { db, storage }, h) {
  const loadSample = (ctx) => {
    const s = samples.load(db, ctx.user, ctx.params.id);
    return { s, p: db.get('SELECT * FROM patients WHERE id = ?', s.patient_id), t: db.get('SELECT * FROM tests WHERE id = ?', s.test_id) };
  };

  // ---------- The counselling card on the sample page ----------
  h.counsellingCard = (user, s, t) => {
    if (!['admin', 'counsellor'].includes(user.role) || !counselling.STAGES.includes(s.status)) return '';
    const mayAct = counselling.canActOn(user, s);
    const session = counselling.currentSession(db, s.id);
    const f = counselling.loadForm(db, s.id);
    const plans = counselling.plansFor(db, s.id);
    const pending = plans.find((r) => r.status === 'pending');
    const approved = plans.find((r) => r.status === 'approved');
    const released = db.get("SELECT id FROM reports WHERE sample_pk = ? AND kind = 'branded' AND status = 'released' ORDER BY version DESC LIMIT 1", s.id);
    const source = db.get("SELECT id FROM reports WHERE sample_pk = ? AND kind = 'source' ORDER BY version DESC LIMIT 1", s.id);
    const cs = counselling.counsellors(db);
    const now = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 16);
    const bookForm = html`<form method="post" action="/samples/${s.sample_id}/counselling/book" class="noprint" style="margin-top:12px">
<div class="grid">${field('Date and time', 'when', '', { type: 'datetime-local', required: true, attrs: `min="${now}"` })}
${select('How', 'mode', counselling.MODES, 'Video call', { required: true })}
${field('Meeting link', 'link', session && session.status === 'scheduled' ? session.meeting_link || '' : '', { opt: true, attrs: 'placeholder="https://meet.google.com/…"' })}
${user.role === 'admin' ? select('Counsellor', 'counsellor', cs.map((c) => [c.id, c.name]), s.counsellor_id || (cs[0] && cs[0].id), { required: true }) : ''}</div>
<div class="actions"><button>${s.status === 'COUNSELLING_SCHEDULED' ? 'Rebook and message the client' : 'Book and message the client'}</button></div></form>`;
    const slots = counselling.openSlots(db, user.role === 'counsellor' ? { counsellor_id: user.id } : s);
    const slotLabel = (sl) => `${fmtDateTime(sl.starts_at)} · ${sl.minutes} min · ${sl.mode}${user.role === 'admin' ? ` · ${sl.counsellor_name}` : ''}`;
    const slotForm = slots.length ? html`<form method="post" action="/samples/${s.sample_id}/counselling/book" class="noprint" style="margin-top:12px">
<div class="grid">${select('Book an open slot', 'slot', slots.map((sl) => [sl.id, slotLabel(sl)]), '', { required: true })}
${field('Meeting link', 'link', '', { opt: true, attrs: 'placeholder="https://meet.google.com/…"' })}</div>
<div class="actions"><button>Book this slot and message the client</button></div></form>
<p class="muted" style="margin:10px 0 0">Or book any other time:</p>` : html`<p class="muted" style="margin:12px 0 0">No open slots. <a href="/counselling/availability">Add availability</a> so clients can choose a time themselves, or book a time below.</p>`;
    return html`<div class="card" id="counselling"><h2 style="margin-top:0">Counselling</h2><dl class="facts">
<dt>Report</dt><dd>${released ? html`<a href="/reports/${released.id}/file" target="_blank">Open the released report</a>` : '—'}${source && mayAct ? html` · <a href="/reports/${source.id}/file" target="_blank">partner's original</a>` : ''}</dd>
${session ? html`<dt>Session</dt><dd>${fmtDateTime(session.scheduled_at)} · ${session.mode} with ${session.counsellor_name}<br><span class="pill ${session.status === 'done' ? 'good' : session.status === 'no_show' ? 'bad' : ''}">${{ scheduled: 'Booked', done: 'Held', no_show: 'Did not attend', cancelled: 'Cancelled' }[session.status]}</span>${session.meeting_link ? html` <a href="${session.meeting_link}" target="_blank" rel="noopener">Meeting link</a>` : ''}</dd>` : ''}
<dt>Counselling form</dt><dd>${f && f.data.skipped ? html`<span class="pill">No form</span> ${f.data.reason}` : f ? html`<span class="pill ${f.status === 'complete' ? 'good' : 'warn'}">${f.status === 'complete' ? 'Complete' : 'Draft'}</span> · updated ${fmtDateTime(f.updated_at)}` : 'Not started'}</dd></dl>
${!mayAct ? html`<p class="muted">This client is booked with another counsellor.</p>` : ''}
${mayAct && s.status === 'REPORT_RELEASED' ? html`${slotForm}${bookForm}` : ''}
${mayAct && s.status === 'COUNSELLING_SCHEDULED' ? html`<details class="noprint" style="margin-top:10px"><summary style="cursor:pointer;font-weight:600">Change the booking</summary>${slotForm}${bookForm}</details>` : ''}
${mayAct && s.status === 'COUNSELLING_SCHEDULED' ? html`<form method="post" action="/samples/${s.sample_id}/counselling/outcome" class="noprint" style="margin-top:12px;border-top:1px solid var(--line);padding-top:12px">
<b>After the session</b><div style="margin-top:6px">${field('Note', 'note', '', { opt: true })}</div>
<div class="actions"><button name="outcome" value="done">Session held</button><button class="light" name="outcome" value="no_show">Client did not attend</button></div></form>` : ''}
${mayAct && PLAN_OPEN.includes(s.status) && !counselling.FORM_OPEN.includes(s.status) ? html`<div class="actions noprint">${h.studioButton('Open action plan', s.sample_id, 'plan', '')}</div>` : ''}
${mayAct && counselling.FORM_OPEN.includes(s.status) ? html`<div class="actions noprint"><a class="btn ${f && f.status === 'complete' ? 'light' : ''}" href="/samples/${s.sample_id}/counselling/form">${f ? 'Open the counselling form' : 'Fill the counselling form'}</a><a class="btn light" href="/samples/${s.sample_id}/counselling/blank-form" target="_blank" rel="noopener">Print a blank form</a>${f ? html`<a class="btn light" href="/samples/${s.sample_id}/plan/preview" target="_blank" rel="noopener">Preview the action plan</a>` : ''}${h.studioButton('Action plan window', s.sample_id, 'plan', 'light')}</div>
${['COUNSELLING_DONE', 'ACTION_PLAN_DRAFTED'].includes(s.status) && f && f.status === 'complete' ? html`<form method="post" action="/samples/${s.sample_id}/plan/make" class="noprint" style="margin-top:8px"><button>Make the action plan</button> <span class="muted">Builds the Summarised Actionable Report (Act / Watch / Maintain) for ${t ? t.name : 'this test'}, checks it and sends it for approval.</span></form>` : ''}
<p class="muted" style="margin:6px 0 0">Fill the form here during or after the session. The action plan reads the results from the converted report and the answers from this form; Preview shows it before you make it. The older action plan window in Report Centre is still there if needed. You can also <a href="/studio?sample=${s.sample_id}&step=form" target="_blank" rel="noopener">fill the form in Report Centre</a>.</p>` : ''}
${mayAct && counselling.SKIP_FROM.includes(s.status) && !(f && f.status === 'complete') ? html`<details class="noprint" style="margin-top:10px"><summary style="cursor:pointer;font-weight:600">No counselling form for this client?</summary>
<form method="post" action="/samples/${s.sample_id}/counselling/skip-form" style="margin-top:8px"><p class="muted" style="margin:0 0 6px">For early clients who have no form. The action plan is then made from the report alone, without their lifestyle answers. Filling the form later replaces this.</p>
${field('Why there is no form', 'skip_reason', '', { required: true, attrs: 'placeholder="Early sample, counselled before the form was used"' })}
<div class="actions"><button class="light">Make the action plan without a form</button></div></form></details>` : ''}
${plans.length ? html`<h3 style="margin:16px 0 6px;font-size:15px">Action plan</h3><div class="table-wrap"><table><tr><th>File</th><th>Uploaded</th><th>Status</th></tr>
${plans.map((r) => html`<tr><td><a href="/plans/${r.id}/file">Action plan v${r.version}</a> <span class="muted">(${r.file_type === 'docx' ? 'Word' : 'PDF'})</span></td><td>${fmtDateTime(r.uploaded_at)}<br><span class="muted">${r.uploaded_by_name || ''}</span></td>
<td><span class="pill ${PLAN_TONE[r.status] || ''}">${PLAN_STATUS[r.status]}</span>${r.review_note ? html`<br><span class="muted">${r.reviewed_by_name}: ${r.review_note}</span>` : ''}</td></tr>`)}</table></div>
${['blocked', 'pending'].includes(plans[0].status) ? checkBox(plans[0].check) : ''}` : ''}
${mayAct && ['COUNSELLING_DONE', 'ACTION_PLAN_DRAFTED'].includes(s.status) ? html`<form method="post" action="/samples/${s.sample_id}/plan" enctype="multipart/form-data" class="noprint" style="margin-top:12px">
<label for="plan-file">Or upload the action plan by hand (Word or PDF)</label><input id="plan-file" type="file" name="file" accept=".docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required>
<p class="muted" style="margin:4px 0 0">${f && f.status === 'complete' ? 'It is checked for partner names and the client\'s details before the admin approves it.' : 'Complete the counselling form before uploading the plan.'}</p>
<div class="actions"><button>Upload and check</button></div></form>` : ''}
${pending && user.role === 'admin' ? html`<form method="post" action="/plans/${pending.id}/review" class="noprint" style="margin-top:14px;border-top:1px solid var(--line);padding-top:12px">
<b>Approve the action plan</b><p class="muted" style="margin:4px 0"><a href="/plans/${pending.id}/file">Download it</a> and read it in full.</p>
<label style="font-weight:400;display:flex;gap:8px;align-items:center"><input type="checkbox" name="pages_checked" value="yes" style="width:auto"> I read the whole plan; the advice is right for this client and names no partner lab.</label>
<div style="margin-top:8px"><label for="plan-note">Note <span class="opt">(needed to send it back)</span></label><input id="plan-note" name="note"></div>
<div class="actions"><button name="do" value="approve">Approve</button><button class="danger" name="do" value="reject">Send back</button></div></form>` : ''}
${pending && user.role !== 'admin' ? html`<p class="muted">Waiting for the admin to approve the plan.</p>` : ''}
${approved && mayAct && s.status === 'ACTION_PLAN_APPROVED' ? html`<form method="post" action="/plans/${approved.id}/deliver" class="noprint" style="margin-top:14px">
<p class="muted" style="margin:0">Sending checks the file once more and puts the client's email (with the plan to attach) and WhatsApp in the outbox.</p>
<div class="actions"><button>Send the plan to the client</button></div></form>` : ''}
${s.status === 'DELIVERED' && user.role === 'admin' ? html`<form method="post" action="/samples/${s.sample_id}/close" class="noprint" style="margin-top:14px"><div class="grid">${field('Closing note', 'note', '', { opt: true })}</div>
<div class="actions"><button class="light">Close the case</button></div></form>` : ''}
</div>`;
  };

  // ---------- Work list ----------
  router.get('/counselling', (ctx) => {
    allowed(ctx);
    const q = counselling.queues(db, ctx.user);
    const table = (rows, empty, col) => html`<div class="table-wrap"><table><tr><th>Client</th><th>Test</th><th>Counsellor</th><th>${col[0]}</th></tr>
${rows.map((r) => html`<tr><td><a href="/samples/${r.sample_id}">${r.full_name}</a><br><span class="mono muted">${r.sample_id}</span> · <span class="muted">${r.mobile}</span></td><td>${r.test_name}</td>
<td>${r.counsellor_name || html`<span class="muted">Not assigned</span>`}</td><td>${col[1](r)}</td></tr>`)}
${rows.length ? '' : html`<tr><td colspan="4" class="muted">${empty}</td></tr>`}</table></div>`;
    const formPill = (r) => html`<span class="pill ${r.form_status === 'complete' ? 'good' : 'warn'}">${r.form_status === 'complete' ? 'Form complete' : r.form_status === 'draft' ? 'Form in draft' : 'Form not started'}</span>`;
    const mine = ctx.user.role === 'counsellor' ? 'Your clients and clients not yet assigned.' : 'All clients from report release to the action plan.';
    h.send(ctx, 'Counselling', html`${centreHead(ctx.user, '/counselling', `Counselling: book the session and fill in the counselling form. ${mine}`)}
<div class="stats"><div class="stat"><b>${q.toBook.length}</b><span>To book</span></div><div class="stat"><b>${q.booked.length}</b><span>Sessions booked</span></div>
<div class="stat"><b>${q.planToDo.length}</b><span>Action plans to prepare</span></div></div>
<h2>Book a session (${q.toBook.length})</h2>${table(q.toBook, 'Nobody is waiting.', ['Report released', (r) => fmtDate(r.released_at)])}
<h2>Booked (${q.booked.length})</h2>${table(q.booked, 'No sessions booked.', ['Session', (r) => html`${fmtDateTime(r.session_at)}<br>${formPill(r)}`])}`);
  });

  router.get('/plans', (ctx) => {
    allowed(ctx);
    const q = counselling.queues(db, ctx.user);
    const table = (rows, empty, col) => html`<div class="table-wrap"><table><tr><th>Client</th><th>Test</th><th>Counsellor</th><th>${col[0]}</th><th></th></tr>
${rows.map((r) => html`<tr><td><a href="/samples/${r.sample_id}">${r.full_name}</a><br><span class="mono muted">${r.sample_id}</span></td><td>${r.test_name}</td>
<td>${r.counsellor_name || html`<span class="muted">Not assigned</span>`}</td><td>${col[1](r)}</td>
<td>${PLAN_OPEN.includes(r.status) ? h.studioButton('Open action plan', r.sample_id, 'plan') : ''}</td></tr>`)}
${rows.length ? '' : html`<tr><td colspan="5" class="muted">${empty}</td></tr>`}</table></div>`;
    const formPill = (r) => html`<span class="pill ${r.form_status === 'complete' ? 'good' : 'warn'}">${r.form_status === 'complete' ? 'Form complete' : r.form_status === 'draft' ? 'Form in draft' : 'Form not started'}</span>`;
    const st = (r) => statusPill(r.status, samples.STATUSES[r.status]);
    h.send(ctx, 'Action plans', html`${centreHead(ctx.user, '/plans', 'Action plans: drafted in Report Centre from the genes and the counselling form, approved by the admin, then sent to the client.')}
<div class="stats"><div class="stat"><b>${q.planToDo.length}</b><span>To prepare</span></div><div class="stat"><b>${q.awaitingApproval.length}</b><span>Waiting for approval</span></div>
<div class="stat"><b>${q.toSend.length}</b><span>To send</span></div><div class="stat"><b>${q.delivered.length}</b><span>Delivered</span></div></div>
<h2>Prepare the action plan (${q.planToDo.length})</h2>${table(q.planToDo, 'Nothing to prepare.', ['Form', formPill])}
<h2>Waiting for approval (${q.awaitingApproval.length})</h2>${table(q.awaitingApproval, 'Nothing waiting.', ['Status', st])}
<h2>Approved, send to client (${q.toSend.length})</h2>${table(q.toSend, 'Nothing to send.', ['Status', st])}
<h2>Delivered (${q.delivered.length})</h2>${table(q.delivered, 'None yet.', ['Status', st])}`);
  });

  // ---------- Availability ----------
  const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  router.get('/counselling/availability', (ctx) => {
    allowed(ctx);
    const u = ctx.user;
    const cs = counselling.counsellors(db);
    const who = u.role === 'counsellor' ? u.id : Number(ctx.query.c) || null;
    const list = counselling.upcomingSlots(db, who);
    const days = new Map();
    for (const sl of list) { const d = counselling.istDay(sl.starts_at); if (!days.has(d)) days.set(d, []); days.get(d).push(sl); }
    const today = istDate();
    const time = (iso) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(iso));
    const open = list.filter((x) => x.status === 'open').length;
    h.send(ctx, 'Availability', html`${centreHead(u, '/counselling/availability', u.role === 'counsellor' ? 'Add the times you are free. Clients choose from them on their tracking page once their report is out.' : "Counsellors' free times. Clients choose from them on their tracking page once their report is out.")}
<div class="card"><h2 style="margin-top:0">Add free times</h2>
<form method="post" action="/counselling/availability">
${u.role === 'admin' ? html`<div class="grid">${select('Counsellor', 'counsellor', cs.map((c) => [c.id, c.name]), who || (cs[0] && cs[0].id), { required: true })}</div>` : ''}
<div class="grid">${field('Starting from', 'start', today, { type: 'date', required: true, attrs: `min="${today}"` })}
${select('For', 'weeks', [['1', 'This week only'], ['2', '2 weeks'], ['3', '3 weeks'], ['4', '4 weeks']], '1', { required: true })}</div>
<label style="margin-top:6px">Days</label><div style="display:flex;gap:14px;flex-wrap:wrap;margin:4px 0 10px">${WEEKDAYS.map((d, i) => html`<label style="font-weight:500;display:flex;gap:6px;align-items:center"><input type="checkbox" name="day[]" value="${i}" style="width:auto" ${i < 5 ? raw('checked') : ''}>${d}</label>`)}</div>
<div class="grid">${field('From', 'from', '10:00', { type: 'time', required: true })}${field('To', 'to', '13:00', { type: 'time', required: true })}
${select('Each session', 'minutes', counselling.SLOT_MINUTES.map((m) => [String(m), `${m} minutes`]), '45', { required: true })}
${select('How', 'mode', counselling.MODES, 'Video call', { required: true })}</div>
<div class="actions"><button>Add these times</button></div></form></div>
<div class="card"><div class="head" style="margin-bottom:8px"><div><h2 style="margin:0">Coming up</h2><p class="sub">${open} open · ${list.length - open} booked</p></div>
${u.role === 'admin' ? html`<form method="get" style="margin:0;min-width:220px">${select('Show', 'c', [['', 'All counsellors'], ...cs.map((c) => [String(c.id), c.name])], who ? String(who) : '', {})}<noscript><button class="light small">Show</button></noscript></form>` : ''}</div>
${days.size ? [...days].map(([d, slots]) => html`<h3 style="margin:16px 0 8px;font-size:14px">${fmtDate(d)} · ${new Intl.DateTimeFormat('en-IN', { weekday: 'long', timeZone: 'Asia/Kolkata' }).format(new Date(slots[0].starts_at))}</h3>
<div style="display:flex;flex-wrap:wrap;gap:8px">${slots.map((sl) => sl.status === 'booked'
    ? html`<span class="pill good" title="${sl.mode}">${time(sl.starts_at)} · <a href="/samples/${sl.sample_id}">${sl.full_name || 'Booked'}</a>${u.role === 'admin' && !who ? ` · ${sl.counsellor_name}` : ''}</span>`
    : html`<form method="post" action="/counselling/availability/${sl.id}/remove" style="margin:0"><span class="pill" title="${sl.mode}">${time(sl.starts_at)} · ${sl.minutes} min${u.role === 'admin' && !who ? ` · ${sl.counsellor_name}` : ''}
<button class="linkbtn" title="Remove this time" aria-label="Remove this time" style="background:none;border:0;padding:0 0 0 4px;color:var(--quiet);cursor:pointer;min-height:0;font-weight:700">×</button></span></form>`)}</div>`)
    : html`<div class="empty">No free times added yet.</div>`}</div>
<script>document.querySelectorAll('select[name=c]').forEach(function(s){s.onchange=function(){s.form.submit()}})</script>`);
  });
  router.post('/counselling/availability', (ctx) => {
    allowed(ctx);
    const b = ctx.body;
    const picked = [].concat(b.day || []).map(Number);
    const weeks = Math.min(Math.max(Number(b.weeks) || 1, 1), 4);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.start || '')) throw new UserError('Choose the starting date.');
    const dates = [];
    for (let i = 0; i < weeks * 7; i++) {
      const d = new Date(Date.parse(`${b.start}T00:00:00Z`) + i * 86400000);
      if (picked.includes((d.getUTCDay() + 6) % 7)) dates.push(d.toISOString().slice(0, 10));
    }
    const n = counselling.addSlots(db, ctx.user, { counsellorId: b.counsellor, dates, from: b.from, to: b.to, minutes: b.minutes, mode: b.mode });
    h.redirect(ctx, `/counselling/availability${ctx.user.role === 'admin' && b.counsellor ? `?c=${b.counsellor}` : ''}`, { type: n ? 'ok' : 'warn', text: n ? `${n} free ${n === 1 ? 'time' : 'times'} added.` : 'No new times were added (they were already there, or in the past).' });
  });
  router.post('/counselling/availability/:slot/remove', (ctx) => {
    allowed(ctx);
    counselling.removeSlot(db, ctx.user, ctx.params.slot);
    h.redirect(ctx, '/counselling/availability', { type: 'ok', text: 'That time was removed.' });
  });

  // ---------- Booking and outcome ----------
  router.post('/samples/:id/counselling/book', (ctx) => {
    loadSample(ctx);
    counselling.schedule(db, ctx.user, ctx.params.id, { slotId: ctx.body.slot, when: ctx.body.when, mode: ctx.body.mode, link: ctx.body.link, counsellorId: ctx.body.counsellor });
    h.redirect(ctx, `/samples/${ctx.params.id}`, { type: 'ok', text: 'Session booked. The client\'s WhatsApp and email are waiting in the outbox.' });
  });
  router.post('/samples/:id/counselling/outcome', (ctx) => {
    const { s } = loadSample(ctx);
    counselling.sessionOutcome(db, ctx.user, ctx.params.id, { outcome: ctx.body.outcome, note: ctx.body.note });
    const f = counselling.loadForm(db, s.id);
    const formDone = f && f.status === 'complete';
    if (ctx.body.outcome !== 'done') return h.redirect(ctx, `/samples/${ctx.params.id}`, { type: 'ok', text: 'Marked as not attended. Book the session again.' });
    h.redirect(ctx, formDone ? `/samples/${ctx.params.id}` : `/samples/${ctx.params.id}/counselling/form`,
      { type: 'ok', text: formDone ? 'Session marked as held. Prepare the action plan in Report Centre.' : 'Session marked as held. Complete the counselling form.' });
  });

  // ---------- Counselling form ----------
  function formPage(ctx, data, flash) {
    const { s, p, t } = loadSample(ctx);
    if (flash) ctx.flash = flash;
    const v = (k) => form.get(data, k) ?? '';
    const bmi = form.bmi(data);
    const bySec = {};
    for (const f of form.FIELDS) (bySec[f.sec] ||= []).push(f);
    const input = (f) => {
      const name = f.key;
      if (f.type === 'select') return select(f.label + (f.opt ? '' : ' *'), name, f.options, v(name));
      if (f.type === 'textarea') return html`<div style="grid-column:1/-1"><label for="${name}">${f.label}${f.opt ? html` <span class="opt">(optional)</span>` : ' *'}</label><textarea id="${name}" name="${name}" rows="3">${v(name)}</textarea></div>`;
      if (f.type === 'checks') {
        const on = new Set(v(name) || []);
        return html`<div style="grid-column:1/-1"><label>${f.label}</label><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:4px 16px">
${f.options.map(([k, l]) => html`<label style="font-weight:400;display:flex;gap:8px;align-items:center"><input type="checkbox" name="${name}[]" value="${k}" ${on.has(k) ? raw('checked') : ''} style="width:auto">${l}</label>`)}</div></div>`;
      }
      return field(f.label + (f.opt ? '' : ' *'), name, v(name), { opt: false, attrs: [f.type === 'number' ? 'inputmode="decimal"' : '', f.placeholder ? `placeholder="${f.placeholder}"` : ''].join(' ') });
    };
    h.send(ctx, 'Counselling form', html`<p class="noprint"><a href="/samples/${s.sample_id}">← ${s.sample_id}</a></p>
<h1>Counselling form</h1><p class="sub">${p.full_name} · ${p.gender} · ${t.name} · <span class="mono">${s.sample_id}</span></p>
<form method="post" action="/samples/${s.sample_id}/counselling/form">
${Object.entries(form.SECTIONS).map(([sec, title]) => html`<div class="card"><h2 style="margin-top:0">${title}</h2>
${sec === 'A1' ? html`<p class="muted" style="margin-top:-4px">BMI: <b>${bmi == null ? '—' : bmi}</b>${bmi == null ? '' : ` (${form.bmiLabel(bmi)}, Asian cut-offs)`}. It is worked out from height and weight when you save.</p>` : ''}
<div class="grid">${(bySec[sec] || []).map(input)}</div></div>`)}
<p class="muted">* needed before the form can be completed. Save a draft at any time.</p>
<div class="actions"><button name="do" value="save" class="light">Save draft</button><button name="do" value="complete">Save and mark complete</button></div></form>`);
  }

  router.get('/samples/:id/counselling/form', (ctx) => {
    allowed(ctx);
    const { s } = loadSample(ctx);
    if (!counselling.canActOn(ctx.user, s)) throw new UserError('This client is booked with another counsellor.');
    const f = counselling.loadForm(db, s.id);
    formPage(ctx, f ? f.data : { life: {} });
  });
  router.post('/samples/:id/counselling/form', (ctx) => {
    allowed(ctx);
    loadSample(ctx);
    ctx.retry = (msg) => formPage(ctx, form.rawFromBody(ctx.body), { type: 'error', text: msg });
    const complete = ctx.body.do === 'complete';
    counselling.saveForm(db, ctx.user, ctx.params.id, ctx.body, { complete });
    h.redirect(ctx, complete ? `/samples/${ctx.params.id}` : `/samples/${ctx.params.id}/counselling/form`,
      { type: 'ok', text: complete ? 'Counselling form complete. Make the action plan from the Counselling card.' : 'Draft saved.' });
  });

  router.post('/samples/:id/counselling/skip-form', (ctx) => {
    allowed(ctx);
    loadSample(ctx);
    counselling.skipForm(db, ctx.user, ctx.params.id, { reason: ctx.body.skip_reason });
    h.redirect(ctx, `/samples/${ctx.params.id}#counselling`, { type: 'ok', text: 'Noted: no counselling form. Make the action plan from the report with "Make the action plan".' });
  });

  router.get('/samples/:id/counselling/case-file', (ctx) => {
    allowed(ctx);
    const { s } = loadSample(ctx);
    if (!counselling.canActOn(ctx.user, s)) throw new UserError('This client is booked with another counsellor.');
    const c = counselling.caseFile(db, ctx.user, s.sample_id);
    h.raw(ctx, 'application/json; charset=utf-8', JSON.stringify(c, null, 2), { 'Content-Disposition': `attachment; filename="${s.sample_id}_case.json"` });
  });

  // A blank form for this test to print and fill during the session, with
  // the client's details already on it.
  router.get('/samples/:id/counselling/blank-form', (ctx) => {
    allowed(ctx);
    const { s, p, t } = loadSample(ctx);
    const age = p.dob ? Math.floor((Date.now() - Date.parse(p.dob)) / 31557600000) : '';
    const pdf = require('../counselling-form-print').render(t.name, { name: p.full_name, sampleId: s.sample_id, age, gender: p.gender, contact: p.mobile });
    h.raw(ctx, 'application/pdf', pdf, { 'Content-Disposition': `inline; filename="${s.sample_id}_Counselling_Form.pdf"` });
  });

  // ---------- Action plan ----------
  // The action plan in the team's layout, made by the LIMS from the converted
  // report's results and this counselling form. Preview downloads it; Make
  // stores it as the next version, checked like an uploaded plan.
  const templatePlan = (ctx) => {
    const { s, t } = loadSample(ctx);
    if (!counselling.canActOn(ctx.user, s)) throw new UserError('This client is booked with another counsellor.');
    const json = require('../studio').caseFor(db, storage, ctx.user, s);
    let kase = null;
    try { kase = json && JSON.parse(json); } catch { kase = null; }
    if (!kase || !kase.clinical || !Array.isArray(kase.clinical.rows) || !kase.clinical.rows.length) {
      throw new UserError('The LIMS has no results saved for this client (the report was not converted in this LIMS). Click "Action plan window", add the white-labelled report there and make the plan: it reads the results from the report.');
    }
    return { s, ...actionPlan.make(kase, { test: t.name }) };
  };
  router.get('/samples/:id/plan/preview', (ctx) => {
    allowed(ctx);
    const r = templatePlan(ctx);
    h.raw(ctx, 'application/pdf', r.pdf, { 'Content-Disposition': `inline; filename="${r.name}"` });
  });
  router.post('/samples/:id/plan/make', (ctx) => {
    allowed(ctx);
    const r = templatePlan(ctx);
    const up = counselling.uploadPlan(db, storage, ctx.user, ctx.params.id, { filename: r.name, type: 'application/pdf', data: r.pdf });
    h.redirect(ctx, `/samples/${ctx.params.id}`, up.check.ok
      ? { type: 'ok', text: `Action plan v${up.version} made and checked. It is waiting for the admin to approve it.` }
      : { type: 'error', text: 'The action plan was made but blocked by the check. See what was found below.' });
  });

  router.post('/samples/:id/plan', (ctx) => {
    allowed(ctx);
    loadSample(ctx);
    const r = counselling.uploadPlan(db, storage, ctx.user, ctx.params.id, ctx.files.file);
    h.redirect(ctx, `/samples/${ctx.params.id}`, r.check.ok
      ? { type: 'ok', text: 'The action plan passed the check and is waiting for the admin to approve it.' }
      : { type: 'error', text: 'The action plan was blocked. See what was found below, fix it and upload it again.' });
  });
  const planSample = (id) => {
    const r = counselling.plan(db, id);
    return { r, s: db.get('SELECT * FROM samples WHERE id = ?', r.sample_pk) };
  };
  router.post('/plans/:id/review', (ctx) => {
    const { r, s } = planSample(ctx.params.id);
    const approve = ctx.body.do === 'approve';
    counselling.reviewPlan(db, storage, ctx.user, r.id, { approve, note: ctx.body.note, pagesChecked: ctx.body.pages_checked === 'yes' });
    h.redirect(ctx, `/samples/${s.sample_id}`, { type: 'ok', text: approve ? 'Approved. The counsellor can now send it to the client.' : 'Sent back to the counsellor with your note.' });
  });
  router.post('/plans/:id/deliver', (ctx) => {
    const { r, s } = planSample(ctx.params.id);
    counselling.deliver(db, storage, ctx.user, r.id);
    h.redirect(ctx, `/samples/${s.sample_id}`, { type: 'ok', text: 'Sent. The client\'s email (with the plan to attach) and WhatsApp are waiting in the outbox.' });
  });
  router.get('/plans/:id/file', (ctx) => {
    const { r, s } = planSample(ctx.params.id);
    if (!counselling.canOpenPlan(ctx.user, r, s)) throw new UserError('File not found.');
    const type = r.file_type === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    h.raw(ctx, type, storage.get(r.file_key), { 'Content-Disposition': `attachment; filename="${s.sample_id}-action-plan-v${r.version}.${r.file_type}"`, 'X-Content-Type-Options': 'nosniff' });
  });
  router.post('/samples/:id/close', (ctx) => {
    counselling.closeCase(db, ctx.user, ctx.params.id, ctx.body.note);
    h.redirect(ctx, `/samples/${ctx.params.id}`, { type: 'ok', text: 'Case closed.' });
  });
};
