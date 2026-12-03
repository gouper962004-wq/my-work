'use strict';
// =============================================================
//  งานของฉัน — UNIQTEK  · เฟส 1 (แท็บงานของฉัน) — แท็บทีมอยู่ใน team.js, สถานีอยู่ใน stations.js
//  ดึงงานที่มอบหมายให้ฉันจาก Asana ด้วย Personal Access Token
//  token เก็บใน localStorage ของเครื่องนี้เท่านั้น ไม่ส่งไปที่อื่นนอกจาก app.asana.com
//  การเขียนลง Asana มีอย่างเดียว: ปิด/เปิดงาน (completed) เมื่อผู้ใช้กดติ๊กเอง
// =============================================================

const API = 'https://app.asana.com/api/1.0';
const K_TOKEN = 'ut_asana_token';
const K_WS = 'ut_asana_ws';
const K_ME = 'ut_asana_me';
const SHOW_FIRST = 8;

const $ = (id) => document.getElementById(id);
const store = {
  get: (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
  del: (k) => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
};

const state = { tasks: [], loading: 0, loadedAt: null, pending: new Map(), expanded: new Set(), sticky: new Map() };
// งานที่เพิ่งติ๊ก: ค้างอยู่ที่เดิมก่อน (ติ๊กต่อกันได้หลายงาน) แล้วค่อยย้ายหมวดเมื่อหยุดติ๊ก 6 วินาที
let stickyTimer = null;
const STICKY_MS = 6000;
function flushSticky() { clearTimeout(stickyTimer); stickyTimer = null; if (state.sticky.size) { state.sticky.clear(); renderAll(); } }

// ---------- เรียก Asana ----------
class AsanaError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

async function asana(path, opts = {}) {
  const token = store.get(K_TOKEN);
  if (!token) throw new AsanaError(401, t('ยังไม่ได้ใส่ token'));
  let res;
  try {
    res = await fetch(API + path, {
      method: opts.method || 'GET',
      headers: Object.assign({ Authorization: 'Bearer ' + token, Accept: 'application/json' }, opts.body ? { 'Content-Type': 'application/json' } : {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
  } catch (e) {
    throw new AsanaError(0, t('ต่อ Asana ไม่ได้ (เช็กอินเทอร์เน็ต)'));
  }
  let json = null;
  try { json = await res.json(); } catch (e) { /* ignore */ }
  if (!res.ok) {
    const m = json && json.errors && json.errors[0] && json.errors[0].message;
    throw new AsanaError(res.status, m || (t('Asana ตอบกลับ ') + res.status));
  }
  return json;
}

function busy(delta) {
  state.loading = Math.max(0, state.loading + delta);
  $('kload').hidden = state.loading === 0;
}

// ---------- วันที่ ----------
const pad = (n) => String(n).padStart(2, '0');
const todayMs = () => { const n = new Date(); return Date.parse(n.getFullYear() + '-' + pad(n.getMonth() + 1) + '-' + pad(n.getDate())); };
const fmtDate = (s) => { if (!s) return '—'; const [y, m, d] = s.split('-'); return d + '/' + m + '/' + y; };
const sinceIso = () => { const d = new Date(Date.now() - 14 * 864e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) + 'T00:00:00Z'; };

// ---------- โหลดข้อมูล ----------
async function chooseWorkspace() {
  const me = await asana('/users/me?opt_fields=name,workspaces.name');
  const wss = (me.data && me.data.workspaces) || [];
  if (!wss.length) throw new AsanaError(0, t('บัญชีนี้ไม่มี workspace ใน Asana'));
  const saved = store.get(K_WS);
  const pick = wss.find((w) => w.gid === saved) || wss.find((w) => /uniqtek/i.test(w.name)) || wss[0];
  store.set(K_WS, pick.gid);
  if (me.data && me.data.gid) store.set(K_ME, String(me.data.gid));
  return { me: me.data, wss, ws: pick };
}

async function loadTasks() {
  const ws = store.get(K_WS);
  const fields = 'name,due_on,completed,completed_at,projects.name,permalink_url,num_subtasks,parent.name';
  let path = '/tasks?assignee=me&workspace=' + encodeURIComponent(ws) + '&completed_since=' + encodeURIComponent(sinceIso()) + '&limit=100&opt_fields=' + fields;
  const rows = [];
  for (let page = 0; page < 10 && path; page++) {
    const j = await asana(path);
    (j.data || []).forEach((x) => rows.push({
      gid: String(x.gid), name: x.name || t('(ไม่มีชื่อ)'), due_on: x.due_on || null, done: !!x.completed, nsub: Number(x.num_subtasks) || 0, mineDone: false, waitingOn: '', parentGid: x.parent && x.parent.gid ? String(x.parent.gid) : null, parentName: (x.parent && x.parent.name) || '',
      project: (x.projects || []).map((p) => p.name).filter(Boolean).join(' · '),
      projs: (x.projects || []).filter((p) => p && p.gid).map((p) => ({ gid: String(p.gid), name: p.name || '' })),
      url: /^https:\/\/app\.asana\.com\//.test(x.permalink_url || '') ? x.permalink_url : null,
    }));
    const off = j.next_page && j.next_page.offset;
    path = off ? path.replace(/&offset=[^&]*/, '') + '&offset=' + encodeURIComponent(off) : null;
  }
  return rows;
}

async function refresh() {
  state.sticky.clear(); clearTimeout(stickyTimer);
  if (!store.get(K_TOKEN)) { openSettings(); renderAll(); return; }
  showMsg('');
  busy(+1);
  renderAll();
  try {
    if (!store.get(K_WS)) await chooseWorkspace();
    if (!store.get(K_ME)) await chooseWorkspace();
    state.tasks = await loadTasks();
    state.loadedAt = new Date();
    loadDocs(state.tasks);
  } catch (e) {
    if (e.status === 401) { showMsg(t('token ของ Asana ใช้ไม่ได้หรือหมดอายุ — แตะ ⚙ เพื่อใส่ใหม่')); }
    else showMsg(t('โหลดงานไม่สำเร็จ: ') + e.message);
  } finally {
    busy(-1);
    renderAll();
  }
}

// ---------- ติดตามเอกสาร (ถึงไหนแล้ว) + "ส่วนของฉันเสร็จแล้ว" ----------
// เอกสาร = งานหลักที่มีงานย่อยเป็นขั้นตอน (Request → Approve → Submit) อ่านอย่างเดียว
// - งานของฉันที่มีงานย่อย → เอกสารคืองานนั้นเอง
// - งานของฉันที่เป็นงานย่อยของงานอื่น (ฉันถูกเพิ่มเป็นผู้อนุมัติ) → เอกสารคืองานแม่
// งานหลักที่งานย่อยทุกอันของฉันติ๊กแล้ว → ไม่นับเป็นงานค้าง ย้ายไปหมวด "รอคนอื่น"
const SUB_FIELDS = 'name,completed,assignee.name,is_rendered_as_separator,resource_subtype,approval_status';
state.docs = new Map();

function stepsOf(subs) {
  return subs.filter((s) => !s.is_rendered_as_separator).map((s) => {
    const rejected = s.resource_subtype === 'approval' && (s.approval_status === 'rejected' || s.approval_status === 'changes_requested');
    const done = !rejected && (!!s.completed || (s.resource_subtype === 'approval' && s.approval_status === 'approved'));
    return { name: (s.name || '').trim() || t('(ไม่มีชื่อ)'), who: (s.assignee && s.assignee.name) || '', whoGid: s.assignee ? String(s.assignee.gid) : '', done, rejected };
  });
}

async function loadDocs(tasks) {
  const me = store.get(K_ME);
  const jobs = new Map();   // doc gid → งานของฉันที่ผูกกับเอกสารนั้น
  tasks.forEach((t) => {
    if (t.parentGid) { if (!jobs.has(t.parentGid)) jobs.set(t.parentGid, { parent: true }); }
    else if (!t.done && t.nsub > 0) jobs.set(t.gid, { parent: false, task: t });
  });
  if (!jobs.size) return;
  state.subLoading = true; busy(+1); renderAll();
  const list = Array.from(jobs.entries());
  let i = 0;
  const worker = async () => {
    while (i < list.length) {
      const [gid, job] = list[i++];
      try {
        let info = job.task ? { name: job.task.name, url: job.task.url, completed: job.task.done } : null;
        if (!info) {
          const p = (await asana('/tasks/' + encodeURIComponent(gid) + '?opt_fields=name,completed,permalink_url,due_on,projects.name')).data || {};
          info = { name: p.name || '', url: /^https:\/\/app\.asana\.com\//.test(p.permalink_url || '') ? p.permalink_url : null, completed: !!p.completed, project: (p.projects || []).map((x) => x.name).join(' · '), due_on: p.due_on || null };
        }
        const subs = (await asana('/tasks/' + encodeURIComponent(gid) + '/subtasks?limit=100&opt_fields=' + SUB_FIELDS)).data || [];
        const steps = stepsOf(subs);
        const cur = steps.find((s) => !s.done) || null;
        state.docs.set(gid, Object.assign(info, { gid, steps, current: cur, passed: steps.filter((s) => s.done).length }));
        if (job.task) {
          const mine = steps.filter((s) => s.whoGid && s.whoGid === me);
          job.task.mineDone = mine.length > 0 && mine.every((s) => s.done);
          job.task.waitingOn = cur ? cur.name + (cur.who ? ' (' + cur.who + ')' : '') : '';
        }
      } catch (e) { /* ข้ามเอกสารที่อ่านไม่ได้ */ }
    }
  };
  try { await Promise.all([worker(), worker(), worker(), worker()]); }
  finally { state.subLoading = false; busy(-1); renderAll(); }
}

// เส้นทางเอกสาร: "ตอนนี้ถึง …" + แถบความคืบหน้า + รายชื่อทุกขั้น (แตะเพื่อดู)
function trailEl(doc) {
  const box = el('div', 'trail');
  const total = doc.steps.length;
  let head;
  if (doc.completed) head = el('div', 'trail-head ok', t('✓ เอกสารเสร็จครบทุกขั้นแล้ว'));
  else if (doc.current) head = el('div', 'trail-head' + (doc.current.rejected ? ' late' : ''), (doc.current.rejected ? t('✗ ถูกตีกลับที่: ') : t('📍 ตอนนี้ถึง: ')) + doc.current.name + (doc.current.who ? ' · ' + doc.current.who : ''));
  else head = el('div', 'trail-head ok', t('✓ ผ่านครบทุกขั้น รอปิดงาน'));
  const bar = el('div', 'trail-bar'); const fill = el('span'); fill.style.setProperty('width', (total ? Math.round((doc.passed / total) * 100) : 0) + '%'); bar.appendChild(fill);
  const det = el('details', 'trail-steps');
  det.appendChild(el('summary', null, t('ผ่านแล้ว ') + doc.passed + '/' + total + t(' ขั้น · ดูรายชื่อทุกขั้น')));
  const ol = el('ol');
  doc.steps.forEach((s) => {
    const st = s.done ? 'done' : s.rejected ? 'rej' : (s === doc.current ? 'cur' : 'todo');
    const li = el('li', st);
    li.append(el('span', 'ic', st === 'done' ? '✓' : st === 'rej' ? '✗' : st === 'cur' ? '●' : '○'), el('span', 'nm', s.name), el('span', 'who', s.who || '—'));
    ol.appendChild(li);
  });
  det.appendChild(ol);
  box.append(head, bar, det);
  return box;
}

// ---------- ติ๊กปิด/เปิดงาน (เขียนลง Asana เฉพาะตอนกดเท่านั้น) ----------
async function setCompleted(task, completed) {
  if (!state.sticky.has(task.gid)) state.sticky.set(task.gid, task.done);
  clearTimeout(stickyTimer);
  state.pending.set(task.gid, completed);
  renderAll();
  try {
    await asana('/tasks/' + encodeURIComponent(task.gid), { method: 'PUT', body: { data: { completed } } });
    task.done = completed;
    toast(completed ? t('ปิดงานใน Asana แล้ว ✓ · ติ๊กงานอื่นต่อได้เลย') : t('เปิดงานใหม่ใน Asana แล้ว'));
    document.dispatchEvent(new CustomEvent('ut-tick', { detail: { completed } }));
  } catch (e) {
    toast(e.status === 403 ? t('ไม่มีสิทธิ์แก้งานนี้ใน Asana') : t('บันทึกใน Asana ไม่สำเร็จ ลองอีกครั้ง'));
  } finally {
    state.pending.delete(task.gid);
    renderAll();
    if (!state.pending.size) { clearTimeout(stickyTimer); stickyTimer = setTimeout(flushSticky, STICKY_MS); }
  }
}

// ---------- แปลงข้อมูลเพื่อแสดง ----------
function view() {
  const t0 = todayMs();
  return state.tasks.map((t) => {
    const days = t.due_on ? Math.round((Date.parse(t.due_on) - t0) / 864e5) : null;
    const bucket = days === null ? 'nodate' : days < 0 ? 'overdue' : days <= 14 ? 'soon' : days <= 30 ? 'month' : 'later';
    const pend = state.pending.has(t.gid);
    return Object.assign({}, t, { days, bucket, shownDone: pend ? state.pending.get(t.gid) : t.done, busy: pend });
  });
}

// ---------- แสดงผล ----------
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

function emptyEl(text, loading) { return el('p', 'empty' + (loading ? ' loading' : ''), text); }

function taskEl(r) {
  const row = el('div', 'task' + (r.shownDone ? ' isdone' : ''));
  const box = el('input', 'ck');
  box.type = 'checkbox'; box.checked = !!r.shownDone; box.disabled = r.busy;
  box.setAttribute('aria-label', (r.shownDone ? t('เปิดงานใหม่: ') : t('ปิดงาน: ')) + r.name);
  box.addEventListener('change', () => { const t = state.tasks.find((x) => x.gid === r.gid); if (t) setCompleted(t, box.checked); });
  const mid = el('div');
  const nm = el('div', 'tname');
  if (r.url) { const a = el('a', null, r.name); a.href = r.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; nm.appendChild(a); } else nm.textContent = r.name;
  mid.append(nm, el('div', 'proj', r.project || '—'));
  if (r.parentGid && r.parentName) mid.appendChild(el('div', 'proj', t('↳ ในเอกสาร: ') + r.parentName));
  if (r.mineDone && !r.shownDone) mid.appendChild(el('div', 'waitnote', t('✓ ส่วนของฉันเสร็จแล้ว')));
  const doc = state.docs.get(r.parentGid || r.gid);
  if (doc && doc.steps.length) mid.appendChild(trailEl(doc));
  const due = el('div', 'due');
  due.appendChild(el('div', null, fmtDate(r.due_on)));
  let st = '', cls = '';
  if (r.shownDone) { st = t('เสร็จแล้ว'); cls = 'ok'; }
  else if (r.days !== null && r.days < 0) { st = t('เลยมา ') + (-r.days) + t(' วัน'); cls = 'late'; }
  else if (r.days === 0) { st = t('วันนี้'); cls = 'soon'; }
  else if (r.days !== null && r.days <= 30) { st = t('อีก ') + r.days + t(' วัน'); cls = r.days <= 14 ? 'soon' : ''; }
  if (r.mineDone && !r.shownDone) cls = '';
  if (st) due.appendChild(el('span', 'pill ' + cls, st));
  row.append(box, mid, due);
  return row;
}

function fillList(id, rows, emptyText) {
  const box = $(id);
  box.replaceChildren();
  if (state.loading && !state.loadedAt) { box.appendChild(emptyEl(t('กำลังโหลด…'), true)); return; }
  if (!store.get(K_TOKEN)) { box.appendChild(emptyEl(t('ยังไม่ได้เชื่อม Asana — แตะ ⚙ ด้านบน'))); return; }
  if (!rows.length) { box.appendChild(emptyEl(emptyText)); return; }
  const all = state.expanded.has(id);
  (all ? rows : rows.slice(0, SHOW_FIRST)).forEach((r) => box.appendChild(taskEl(r)));
  if (rows.length > SHOW_FIRST) {
    const b = el('button', 'btn ghost more', all ? t('แสดงน้อยลง') : t('แสดงทั้งหมด (') + rows.length + ')');
    b.type = 'button';
    b.addEventListener('click', () => { if (all) state.expanded.delete(id); else state.expanded.add(id); renderAll(); });
    box.appendChild(b);
  }
}

function renderAll() {
  const v = view();
  const placed = (r) => (state.sticky.has(r.gid) ? state.sticky.get(r.gid) : r.done);   // หมวดที่แสดง (งานที่เพิ่งติ๊กยังอยู่ที่เดิม)
  const open = v.filter((r) => !r.done && !r.mineDone);                                   // สำหรับนับตัวเลข
  const openP = v.filter((r) => !placed(r) && !r.mineDone);                               // สำหรับรายการ
  const waiting = v.filter((r) => !placed(r) && r.mineDone);
  const count = (b) => open.filter((r) => r.bucket === b).length;
  const ready = !!state.loadedAt;
  const set = (id, n) => { $(id).textContent = ready ? String(n) : '—'; };
  set('n-overdue', count('overdue')); set('n-soon', count('soon')); set('n-total', open.length);
  set('n-nodate', count('nodate')); set('n-done', v.filter((r) => r.done).length); set('n-waiting', waiting.length);

  const projects = new Map();
  openP.forEach((r) => ((r.projs && r.projs.length) ? r.projs : [{ gid: '', name: t('(ไม่มีโปรเจกต์)') }]).forEach((p) => {
    const key = p.gid || 'none';
    const o = projects.get(key) || { gid: p.gid, name: p.name, open: 0, overdue: 0, soon: 0, next: null, rows: [] };
    if (!r.done) { o.open++; if (r.bucket === 'overdue') o.overdue++; if (r.bucket === 'soon') o.soon++; }
    if (r.days !== null && r.days >= 0 && (!o.next || r.due_on < o.next)) o.next = r.due_on;
    o.rows.push(r);
    projects.set(key, o);
  }));

  const lede = $('lede');
  lede.replaceChildren();
  if (!store.get(K_TOKEN)) lede.textContent = t('เริ่มต้น: แตะ ⚙ แล้วใส่ Personal Access Token ของ Asana');
  else if (!ready) lede.textContent = t('กำลังโหลดงานจาก Asana…');
  else {
    const b = (n) => el('b', null, String(n));
    lede.append(t('ตอนนี้คุณมีงานที่เลยกำหนด '), b(count('overdue')), t(' งาน และครบกำหนดใน 14 วันข้างหน้า '), b(count('soon')), t(' งาน กระจายอยู่ใน '), b(projects.size), t(' โปรเจกต์'));
    if (waiting.length) lede.append(t(' · ส่วนของคุณเสร็จแล้วรอคนอื่นอีก '), b(waiting.length), t(' งาน'));
    if (state.subLoading) lede.append(t(' · กำลังเช็กงานย่อย…'));
  }

  const byDays = (a, b) => (a.days - b.days) || a.gid.localeCompare(b.gid);
  fillList('list-overdue', openP.filter((r) => r.bucket === 'overdue').sort((a, b) => (b.days - a.days) || a.gid.localeCompare(b.gid)), t('ไม่มีงานเลยกำหนด 🎉'));
  fillList('list-upcoming', openP.filter((r) => r.bucket === 'soon' || r.bucket === 'month').sort(byDays), t('ไม่มีงานที่ครบกำหนดใน 30 วันข้างหน้า'));
  fillList('list-nodate', openP.filter((r) => r.bucket === 'nodate'), t('ทุกงานมีวันครบกำหนดแล้ว'));
  fillList('list-later', openP.filter((r) => r.bucket === 'later').sort(byDays), t('ไม่มีงานที่ครบกำหนดหลัง 30 วัน'));
  // ติดตามเอกสาร: แบ่ง 3 กลุ่ม — กำลังดำเนินการ / ถูกตีกลับ (พับเก็บได้) / ผ่านครบแล้ว (พับเก็บได้)
  const me = store.get(K_ME);
  const allDocs = Array.from(state.docs.values()).filter((d) => d.steps.length);
  const isRejected = (d) => !d.completed && d.steps.some((s) => s.rejected);
  const isPassed = (d) => d.completed || !d.current || /^(done|completed?|finish(ed)?|close[d]?|เสร็จ|ສຳເລັດ)\b/i.test(d.current.name);
  const rejected = allDocs.filter(isRejected);
  const passedDocs = allDocs.filter((d) => !isRejected(d) && isPassed(d));
  const inProg = allDocs.filter((d) => !isRejected(d) && !isPassed(d));
  set('n-docs', inProg.length);
  const docRow = (d) => {
    const row = el('div', 'doc-row' + (d.current && d.current.whoGid === me && !d.completed ? ' mine' : ''));
    const nm = el('div', 'tname');
    if (d.url) { const a = el('a', null, d.name); a.href = d.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; nm.appendChild(a); } else nm.textContent = d.name;
    row.appendChild(nm);
    if (d.current && d.current.whoGid === me && !d.completed) row.appendChild(el('div', 'waitnote late-t', t('⚠ ขั้นนี้รอคุณอยู่')));
    row.appendChild(trailEl(d));
    return row;
  };
  const fillDocs = (box, list, key, emptyText) => {
    box.replaceChildren();
    if (!ready) { box.appendChild(emptyEl(state.loading ? t('กำลังโหลด…') : '—', !!state.loading)); return; }
    if (!list.length) { box.appendChild(emptyEl(state.subLoading ? t('กำลังเช็กเส้นทางเอกสาร…') : emptyText, state.subLoading)); return; }
    const all = state.expanded.has(key);
    (all ? list : list.slice(0, SHOW_FIRST)).forEach((d) => box.appendChild(docRow(d)));
    if (list.length > SHOW_FIRST) {
      const b = el('button', 'btn ghost more', all ? t('แสดงน้อยลง') : t('แสดงทั้งหมด (') + list.length + ')'); b.type = 'button';
      b.addEventListener('click', () => { if (all) state.expanded.delete(key); else state.expanded.add(key); renderAll(); });
      box.appendChild(b);
    }
  };
  const mineFirst = (a, b) => ((b.current && b.current.whoGid === me) - (a.current && a.current.whoGid === me)) || (a.passed / (a.steps.length || 1)) - (b.passed / (b.steps.length || 1)) || a.name.localeCompare(b.name);
  fillDocs($('list-docs'), inProg.sort(mineFirst), 'list-docs', t('ไม่มีเอกสารที่กำลังเดินเรื่อง'));
  fillDocs($('list-docs-rej'), rejected.sort(mineFirst), 'list-docs-rej', t('ไม่มีเอกสารที่ถูกตีกลับ'));
  fillDocs($('list-docs-done'), passedDocs.sort((a, b) => a.name.localeCompare(b.name)), 'list-docs-done', t('ยังไม่มีเอกสารที่ผ่านครบ'));
  $('n-docs-rej').textContent = ready ? String(rejected.length) : '—';
  $('n-docs-done').textContent = ready ? String(passedDocs.length) : '—';
  $('box-docs-rej').classList.toggle('has', rejected.length > 0);

  fillList('list-waiting', waiting.sort((a, b) => ((a.days ?? 1e9) - (b.days ?? 1e9)) || a.gid.localeCompare(b.gid)), state.subLoading ? t('กำลังเช็กงานย่อย…') : t('ไม่มีงานที่รอคนอื่น'));
  fillList('list-done', v.filter((r) => placed(r)).sort((a, b) => (b.due_on || '').localeCompare(a.due_on || '')), t('ยังไม่มีงานที่ปิดใน 14 วันที่ผ่านมา'));

  const pl = $('list-projects');
  pl.replaceChildren();
  if (!ready) pl.appendChild(emptyEl(state.loading ? t('กำลังโหลด…') : '—', !!state.loading));
  else if (!projects.size) pl.appendChild(emptyEl(t('ไม่มีงานค้าง')));
  else {
    const plist = Array.from(projects.values()).sort((a, b) => (b.overdue - a.overdue) || (b.soon - a.soon) || (b.open - a.open) || a.name.localeCompare(b.name));
    const allP = state.expanded.has('list-projects');
    (allP ? plist : plist.slice(0, SHOW_FIRST)).forEach((p) => {
      // แตะแถว = เปิดดูงานของฉันในโปรเจกต์นี้ · มีปุ่มเปิดโปรเจกต์ใน Asana
      const det = el('details', 'proj-row');
      const key = 'p:' + (p.gid || 'none');
      det.open = state.expanded.has(key);
      det.addEventListener('toggle', () => { if (det.open) state.expanded.add(key); else state.expanded.delete(key); });
      const sm = el('summary');
      const l = el('div'); l.append(el('div', 'pname', p.name), el('div', 'meta', p.next ? t('ครบกำหนดถัดไป ') + fmtDate(p.next) : ''));
      const r = el('div', 'cnt');
      r.append(el('div', null, t('ค้าง ') + p.open));
      if (p.overdue) r.appendChild(el('span', 'pill late', t('เลย ') + p.overdue));
      else if (p.soon) r.appendChild(el('span', 'pill soon', t('14 วัน ') + p.soon));
      sm.append(l, r);
      det.appendChild(sm);
      const body = el('div', 'proj-body');
      const acts = el('div', 'row');
      if (p.gid) { const a = el('a', 'btn ghost sm', t('เปิดโปรเจกต์ใน Asana ↗')); a.href = 'https://app.asana.com/0/' + encodeURIComponent(p.gid) + '/list'; a.target = '_blank'; a.rel = 'noopener noreferrer'; acts.appendChild(a); }
      const hit = window.UT_odFind ? window.UT_odFind(p.name) : null;
      if (hit) { const b = el('button', 'btn ghost sm', t('📁 โฟลเดอร์ใน OneDrive')); b.type = 'button'; b.addEventListener('click', () => window.UT_odJump(hit)); acts.appendChild(b); }
      if (acts.childNodes.length) body.appendChild(acts);
      p.rows.sort((x, y) => ((x.days ?? 1e9) - (y.days ?? 1e9)) || x.gid.localeCompare(y.gid)).forEach((t) => body.appendChild(taskEl(t)));
      det.appendChild(body);
      pl.appendChild(det);
    });
    if (plist.length > SHOW_FIRST) {
      const b = el('button', 'btn ghost more', allP ? t('แสดงน้อยลง') : t('แสดงทั้งหมด (') + plist.length + ')'); b.type = 'button';
      b.addEventListener('click', () => { if (allP) state.expanded.delete('list-projects'); else state.expanded.add('list-projects'); renderAll(); });
      pl.appendChild(b);
    }
  }

  renderSearch();
  $('updated').textContent = APP_VERSION + ' · ' + (state.loadedAt ? t('อัปเดต ') + pad(state.loadedAt.getHours()) + ':' + pad(state.loadedAt.getMinutes()) + t(' น.') : '');
}

// ---------- ค้นหา (ค้นจากงานที่โหลดไว้แล้วในเครื่อง ไม่ดึงข้อมูลจาก Asana เพิ่ม) ----------
let searchQ = '';
const norm = (s) => String(s || '').normalize('NFC').toLowerCase();
function haystack(r) {
  const parts = [r.name, r.project, r.parentName, fmtDate(r.due_on)];
  const doc = state.docs.get(r.parentGid || r.gid);
  if (doc) { parts.push(doc.name); doc.steps.forEach((s) => parts.push(s.name, s.who)); }
  return norm(parts.join(' \n '));
}
// ไฮไลต์คำที่ค้นในข้อความ (ทำงานกับ text node เท่านั้น ไม่แทรก HTML)
function markText(node, words) {
  if (!words.length) return;
  const re = new RegExp('(' + words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
  const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode);
  nodes.forEach((n) => {
    const parts = n.nodeValue.split(re);
    if (parts.length < 2) return;
    const frag = document.createDocumentFragment();
    parts.forEach((p, i) => { if (!p) return; frag.appendChild(i % 2 ? el('mark', null, p) : document.createTextNode(p)); });
    n.parentNode.replaceChild(frag, n);
  });
}
function renderSearch() {
  const on = !!searchQ.trim();
  $('tab-mine').classList.toggle('searching', on);
  $('sec-search').hidden = !on;
  $('q-x').hidden = !searchQ;
  if (!on) return;
  const words = norm(searchQ).split(/\s+/).filter(Boolean);
  const placed = (r) => (state.sticky.has(r.gid) ? state.sticky.get(r.gid) : r.done);
  const hits = view().filter((r) => { const h = haystack(r); return words.every((w) => h.includes(w)); })
    .sort((a, b) => (placed(a) - placed(b)) || ((a.days ?? 1e9) - (b.days ?? 1e9)) || a.name.localeCompare(b.name));
  $('n-search').textContent = state.loadedAt ? String(hits.length) : '';
  const box = $('list-search');
  box.replaceChildren();
  if (!store.get(K_TOKEN)) { box.appendChild(emptyEl(t('ยังไม่ได้เชื่อม Asana — แตะ ⚙ ด้านบน'))); return; }
  if (state.loading && !state.loadedAt) { box.appendChild(emptyEl(t('กำลังโหลด…'), true)); return; }
  if (!hits.length) { box.appendChild(emptyEl(t('ไม่พบงานที่ตรงกับ ') + '“' + searchQ.trim() + '”')); return; }
  hits.slice(0, 60).forEach((r) => {
    const row = taskEl(r);
    row.querySelectorAll('.tname, .proj').forEach((n) => markText(n, words));
    box.appendChild(row);
  });
  if (hits.length > 60) box.appendChild(emptyEl(t('แสดง 60 รายการแรก — พิมพ์คำค้นให้เจาะจงขึ้น')));
}

// ---------- ข้อความ ----------
function showMsg(text) { const m = $('msg'); m.textContent = text; m.hidden = !text; }
let toastTimer = null;
function toast(text) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2600); }

// ---------- ตั้งค่า ----------
function openSettings() {
  const d = $('settings');
  $('in-token').value = '';
  $('in-token').placeholder = store.get(K_TOKEN) ? t('•••••••• (ใส่ใหม่เพื่อเปลี่ยน)') : '2/1234…';
  $('set-msg').hidden = true;
  if (!d.open) { try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } }
}

async function saveSettings() {
  const v = $('in-token').value.trim();
  const msg = $('set-msg');
  if (v) { store.set(K_TOKEN, v); store.del(K_WS); }
  if (!store.get(K_TOKEN)) { msg.textContent = t('ใส่ token ก่อน'); msg.hidden = false; return; }
  const wsSel = $('in-ws');
  if (!v && wsSel.value) store.set(K_WS, wsSel.value);
  msg.hidden = true;
  busy(+1);
  try {
    const { me, wss, ws } = await chooseWorkspace();
    wsSel.replaceChildren(...wss.map((w) => { const o = el('option', null, w.name); o.value = w.gid; o.selected = w.gid === ws.gid; return o; }));
    $('ws-wrap').hidden = wss.length < 2;
    $('hello').textContent = t('…สวัสดี ') + (me.name || '') + t(' งานวันนี้รออยู่แล้ว');
    $('hello').dataset.name = me.name || '';
    $('settings').close();
    toast('เชื่อมต่อ Asana แล้ว');
    state.loadedAt = null;
    refresh();
  } catch (e) {
    msg.textContent = e.status === 401 ? t('token ไม่ถูกต้อง ลองคัดลอกใหม่') : t('เชื่อมต่อไม่สำเร็จ: ') + e.message;
    msg.hidden = false;
  } finally { busy(-1); }
}

function forgetToken() {
  store.del(K_TOKEN); store.del(K_WS);
  state.tasks = []; state.loadedAt = null;
  $('settings').close();
  toast('ลบ token ออกจากเครื่องนี้แล้ว');
  renderAll();
}

// ---------- แท็บ และปุ่ม ----------
function showTab(id) {
  document.querySelectorAll('.tab').forEach((b) => { const on = b.dataset.tab === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
  document.querySelectorAll('.pane').forEach((p) => { p.hidden = p.id !== id; });
  flushSticky();
  document.dispatchEvent(new CustomEvent('ut-tab', { detail: id }));
}

document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
document.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => { const t = $(b.dataset.goto); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
$('btn-refresh').addEventListener('click', () => { refresh(); document.dispatchEvent(new CustomEvent('ut-refresh')); });
$('btn-settings').addEventListener('click', openSettings);
$('btn-save').addEventListener('click', saveSettings);
$('btn-close').addEventListener('click', () => $('settings').close());
$('btn-forget').addEventListener('click', forgetToken);
$('in-ws').addEventListener('change', () => { store.set(K_WS, $('in-ws').value); });

// โหลดใหม่เมื่อกลับมาเปิดแอปหลังทิ้งไว้เกิน 5 นาที
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.loadedAt && Date.now() - state.loadedAt.getTime() > 5 * 60e3) refresh();
});

const APP_VERSION = 'v24';
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // มีเวอร์ชันใหม่ → service worker ตัวใหม่เข้ามาคุม → โหลดหน้าใหม่ 1 ครั้งอัตโนมัติ
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => { /* ไม่เป็นไร แอปยังใช้ได้ */ });
}

// กล่องพับเก็บ (เอกสารถูกตีกลับ / ผ่านครบแล้ว): จำว่าเปิดหรือปิดไว้
['box-docs-rej', 'box-docs-done'].forEach((id) => {
  const d = $(id);
  d.open = store.get('ut_open_' + id) === '1';
  d.addEventListener('toggle', () => store.set('ut_open_' + id, d.open ? '1' : '0'));
});

// ปุ่มลูกศรกลับขึ้นด้านบน: โผล่เมื่อเลื่อนลงมาไกล แตะครั้งเดียวขึ้นบนสุด
(() => {
  const btn = $('totop');
  let ticking = false;
  const check = () => { btn.hidden = window.scrollY < 600; ticking = false; };
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(check); } }, { passive: true });
  btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
})();

// ช่องค้นหา
(() => {
  const q = $('q');
  let timer = null;
  const run = () => { searchQ = q.value; renderSearch(); };
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 120); });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { q.value = ''; run(); q.blur(); }
    else if (e.key === 'Enter') q.blur();
  });
  $('q-x').addEventListener('click', () => { q.value = ''; run(); q.focus(); });
})();

renderAll();
refresh();
