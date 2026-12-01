// A blank counselling form to print and fill by hand during the session, one
// per test. It has the same questions, options and order as the LIMS form
// (counselling-form.js), so the counsellor can type it in afterwards field by
// field. Fitness asks about sport and training; 360 asks about work.
// Optionally pre-fills the client's name, sample ID, age and gender.
const path = require('node:path');
const fs = require('node:fs');
const { Doc } = require('./pdfdoc');
const lib = require('./action-plan-library');
const { FIELDS, SECTIONS } = require('./counselling-form');

const ASSETS = path.join(__dirname, 'assets');
const LOGO = path.join(__dirname, 'web', 'static', 'logo-sm.png');
const C = { ink: '#1a1a1a', muted: '#555555', grey: '#888888', gold: '#F5A623', band: '#F0EDE8', soft: '#FAF8F4', line: '#BBBBBB' };
const M = { l: 45, r: 550, top: 40, bottom: 795 };
const W = M.r - M.l;

// Per-test wording and extra prompts (written into the notes fields).
const VARIANT = {
  fitness: {
    title: 'Counselling Form — MDP Fitness',
    sport: 'Sport, position and level (club / state / national)',
    extra: {
      sport: 'Training:   sessions a week ______    hours a week ______    phase  ☐ Off-season   ☐ Pre-season   ☐ In-season    next competition ______________',
    },
    textLines: { symptoms: 2, injuries: 3, medications: 2, areaNotes: 4 },
    hint: { symptoms: 'Fatigue, cramps, slow recovery, breathlessness, sleep after matches', injuries: 'What, when, how long out of play, still painful?', medications: 'Include protein, creatine, pre-workout, electrolytes, iron, vitamins' },
  },
  '360': {
    title: 'Counselling Form — MDP 360 Premium',
    sport: 'Occupation and work pattern (desk / field / shifts / travel)',
    extra: {},
    textLines: { symptoms: 2, injuries: 2, medications: 2, areaNotes: 4 },
    hint: { symptoms: 'Tiredness, acidity, headaches, joint pain, weight change, skin or hair issues', medications: 'Include vitamins, supplements and any regular medicines' },
  },
  cardiac: { title: 'Counselling Form — MDP Cardiac Health', sport: 'Occupation and work pattern', extra: {}, textLines: {}, hint: { symptoms: 'Chest pain, palpitations, breathlessness, swelling of feet, fainting' } },
  skin: { title: 'Counselling Form — MDP Skin Health', sport: 'Occupation and work pattern (indoor / outdoor)', extra: {}, textLines: {}, hint: { symptoms: 'Acne, pigmentation, dryness, sensitivity, hair fall' } },
};

const LINES = { conditionsNote: 2, symptoms: 2, injuries: 2, medications: 2, investigations: 3, familyNote: 2, reconciliation: 4, areaNotes: 3, priorities: 3, changes: 4, healthChecks: 3 };
const HINT = {
  investigations: 'Test, date and value (e.g. HbA1c 5.9% Oct 2026)',
  areaNotes: 'One per line as "Area: note" (e.g. "Iron: tires after 4 overs")',
  priorities: 'The first 3 go on the action summary, as "Label: action" (e.g. "Iron: CBC and ferritin this week")',
  changes: 'One per line as "Area | From (now) | To" (e.g. "Fruit | Once a day | 2–3 servings a day")',
  reconciliation: 'Where the genes and the history agree or differ',
};

function render(testName, client = {}) {
  const test = lib.testOf(testName);
  const V = VARIANT[test] || VARIANT['360'];
  const doc = new Doc({
    title: V.title, author: 'MyDNAPedia Genetic Counselling Team', subject: 'Counselling form',
    fonts: { regular: path.join(ASSETS, 'fonts', 'carlito-400.ttf'), bold: path.join(ASSETS, 'fonts', 'carlito-700.ttf'), italic: path.join(ASSETS, 'fonts', 'carlito-400i.ttf'), serif: path.join(ASSETS, 'fonts', 'caladea-700.ttf') },
  });
  const logo = fs.existsSync(LOGO) ? doc.png(fs.readFileSync(LOGO)) : null;
  let y = 0;
  const newPage = () => { doc.addPage(); y = M.top; };
  const room = (h) => { if (y + h > M.bottom) newPage(); };
  const box = (x, yy) => doc.rect(x, yy - 7, 7, 7, { stroke: C.ink, lineWidth: 0.6 });
  // Text; a "☐" (not in the PDF font) is drawn as a tick box.
  const T = (x, yy, t, o = {}) => {
    const opt = { size: 8.4, color: C.ink, ...o };
    if (!String(t).includes('☐')) return doc.text(x, yy, t, opt);
    let px = x;
    String(t).split('☐').forEach((part, i) => {
      if (i) { box(px, yy); px += 10; }
      if (part) { doc.text(px, yy, part, opt); px += doc.width(part, opt.size, opt.bold); }
    });
  };
  const writeLine = (x1, x2, yy) => doc.line(x1, yy, x2, yy, { color: C.line, lineWidth: 0.5 });

  // Options as tick boxes, wrapping to the next line when needed.
  const options = (opts, x0, maxX) => {
    let x = x0;
    for (const o of opts) {
      const w = 11 + doc.width(o, 8.2) + 12;
      if (x + w > maxX && x > x0) { x = x0; y += 13; room(14); }
      box(x, y + 9); T(x + 10, y + 9, o, { size: 8.2 });
      x += w;
    }
    y += 15;
  };

  newPage();
  if (logo) doc.image(logo, M.l, y, 110, 29.2);
  T(M.r, y + 12, 'CONFIDENTIAL', { size: 7, bold: true, color: C.grey, align: 'right' });
  y += 38;
  doc.line(M.l, y, M.r, y, { color: C.gold, lineWidth: 0.8 });
  y += 22;
  T(M.l, y, V.title, { size: 17, bold: 'serif' });
  y += 12;
  T(M.l, y, 'Fill during the session. Tick one box per question unless it says "tick all". Type it into the LIMS counselling form afterwards.', { size: 7.4, bold: 'italic', color: C.muted });
  y += 12;

  // Client details
  const det = [
    ['Name', client.name], ['MDP No.', client.sampleId], ['Age / Gender', [client.age, client.gender].filter(Boolean).join(' / ')], ['Contact No.', client.contact],
    ['Session date', ''], ['Mode', '☐ In person   ☐ Video call   ☐ Phone'], ['Counsellor', ''], ['Report date', client.reportDate],
  ];
  const cw = W / 2;
  for (let i = 0; i < det.length; i += 2) {
    for (let j = 0; j < 2; j++) {
      const [k, v] = det[i + j];
      const x = M.l + j * cw;
      doc.rect(x, y, cw * 0.32, 20, { fill: C.band, stroke: C.line, lineWidth: 0.4 });
      doc.rect(x + cw * 0.32, y, cw * 0.68, 20, { stroke: C.line, lineWidth: 0.4 });
      T(x + 5, y + 13, k, { bold: true });
      if (v) T(x + cw * 0.32 + 5, y + 13, String(v));
    }
    y += 20;
  }
  y += 8;

  const fieldHint = (f) => V.hint[f.key] || HINT[f.key];
  let sec = null;
  let group = null;
  for (const f of FIELDS) {
    if (f.sec !== sec) {
      sec = f.sec; group = null;
      room(60);
      y += 8;
      doc.rect(M.l, y, W, 18, { fill: C.soft });
      doc.rect(M.l, y, 2.6, 18, { fill: C.gold });
      T(M.l + 9, y + 12.5, SECTIONS[sec], { size: 10.5, bold: 'serif' });
      y += 26;
    }
    const label = f.key === 'sport' ? V.sport : f.label.replace(/, one per line.*$/, '').replace(/ \(one per line.*$/, '');
    const req = f.opt ? '' : ' *';
    if (f.type === 'select') {
      if (f.group !== group && f.group !== f.label) { room(30); T(M.l, y + 9, f.group, { bold: true, color: C.muted, size: 7.6 }); y += 12; }
      group = f.group;
      room(16);
      T(M.l + 6, y + 9, `${f.group === f.label ? f.label : f.label}${req}`, { bold: f.group === f.label });
      options(f.options, M.l + 160, M.r);
    } else if (f.type === 'checks') {
      room(40);
      T(M.l, y + 9, `${label} (tick all that apply)`, { bold: true });
      y += 14;
      const colW = W / 2;
      f.options.forEach(([, o], i) => {
        if (i % 2 === 0) room(14);
        const x = M.l + 6 + (i % 2) * colW;
        box(x, y + 9); T(x + 11, y + 9, o, { size: 8.2 });
        if (i % 2 === 1 || i === f.options.length - 1) y += 13;
      });
      y += 4;
    } else if (f.type === 'textarea') {
      const n = (V.textLines[f.key] || LINES[f.key] || 2);
      const hint = fieldHint(f);
      room(14 + n * 18 + (hint ? 10 : 0));
      T(M.l, y + 9, `${label}${req}`, { bold: true });
      y += 11;
      if (hint) { T(M.l, y + 8, hint, { size: 7.2, bold: 'italic', color: C.grey }); y += 9; }
      for (let i = 0; i < n; i++) { y += 16; writeLine(M.l, M.r, y); }
      y += 8;
    } else {
      room(20);
      const lab = `${label}${req}`;
      T(M.l, y + 12, lab, { bold: true });
      const x = Math.max(M.l + 160, M.l + doc.width(lab, 8.4, true) + 10);
      if (f.placeholder && f.key === 'bp') T(M.r, y + 10, 'e.g. 120/80', { size: 7, color: C.grey, align: 'right' });
      writeLine(x, f.key === 'bp' ? M.r - 50 : M.r, y + 14);
      y += 20;
      if (V.extra[f.key]) { room(18); T(M.l + 6, y + 8, V.extra[f.key], { size: 8.2 }); y += 16; }
    }
  }

  // Consent and sign-off
  y += 6;
  room(70);
  T(M.l, y, 'The client agreed the priorities above and knows the summary is for wellness guidance, not a medical diagnosis.', { size: 7.6, bold: 'italic', color: C.muted });
  y += 34;
  writeLine(M.l, M.l + 180, y); writeLine(M.l + W / 2, M.l + W / 2 + 180, y);
  T(M.l, y + 11, 'Client signature & date', { size: 7.6, color: C.muted });
  T(M.l + W / 2, y + 11, 'Genetic counsellor signature & date', { size: 7.6, color: C.muted });
  T(M.l, y + 26, '* needed before the LIMS marks the form complete', { size: 7, color: C.grey });

  const n = doc.pages.length;
  doc.pages.forEach((pg, i) => { doc.page = pg; T(doc.W / 2, 818, `${V.title}  •  ${client.sampleId || 'MDP No. ____________'}  •  Page ${i + 1} of ${n}`, { size: 6.4, color: C.grey, align: 'center' }); });
  return doc.save();
}

module.exports = { render, VARIANT };
