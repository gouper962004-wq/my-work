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

const state = { tasks: [], loading: 0, loadedAt: null, pending: new Map(), expanded: new Set() };

// ---------- เรียก Asana ----------
class AsanaError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

async function asana(path, opts = {}) {
  const token = store.get(K_TOKEN);
  if (!token) throw new AsanaError(401, 'ยังไม่ได้ใส่ token');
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
    throw new AsanaError(0, 'ต่อ Asana ไม่ได้ (เช็กอินเทอร์เน็ต)');
  }
  let json = null;
  try { json = await res.json(); } catch (e) { /* ignore */ }
  if (!res.ok) {
    const m = json && json.errors && json.errors[0] && json.errors[0].message;
    throw new AsanaError(res.status, m || ('Asana ตอบกลับ ' + res.status));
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
  if (!wss.length) throw new AsanaError(0, 'บัญชีนี้ไม่มี workspace ใน Asana');
  const saved = store.get(K_WS);
  const pick = wss.find((w) => w.gid === saved) || wss.find((w) => /uniqtek/i.test(w.name)) || wss[0];
  store.set(K_WS, pick.gid);
  if (me.data && me.data.gid) store.set(K_ME, String(me.data.gid));
  return { me: me.data, wss, ws: pick };
}

async function loadTasks() {
  const ws = store.get(K_WS);
  const fields = 'name,due_on,completed,completed_at,projects.name,permalink_url,num_subtasks';
  let path = '/tasks?assignee=me&workspace=' + encodeURIComponent(ws) + '&completed_since=' + encodeURIComponent(sinceIso()) + '&limit=100&opt_fields=' + fields;
  const rows = [];
  for (let page = 0; page < 10 && path; page++) {
    const j = await asana(path);
    (j.data || []).forEach((t) => rows.push({
      gid: String(t.gid), name: t.name || '(ไม่มีชื่อ)', due_on: t.due_on || null, done: !!t.completed, nsub: Number(t.num_subtasks) || 0, mineDone: false, waitingOn: '',
      project: (t.projects || []).map((p) => p.name).filter(Boolean).join(' · '),
      url: /^https:\/\/app\.asana\.com\//.test(t.permalink_url || '') ? t.permalink_url : null,
    }));
    const off = j.next_page && j.next_page.offset;
    path = off ? path.replace(/&offset=[^&]*/, '') + '&offset=' + encodeURIComponent(off) : null;
  }
  return rows;
}

async function refresh() {
  if (!store.get(K_TOKEN)) { openSettings(); renderAll(); return; }
  showMsg('');
  busy(+1);
  renderAll();
  try {
    if (!store.get(K_WS)) await chooseWorkspace();
    if (!store.get(K_ME)) await chooseWorkspace();
    state.tasks = await loadTasks();
    state.loadedAt = new Date();
    checkMyParts(state.tasks);
  } catch (e) {
    if (e.status === 401) { showMsg('token ของ Asana ใช้ไม่ได้หรือหมดอายุ — แตะ ⚙ เพื่อใส่ใหม่'); }
    else showMsg('โหลดงานไม่สำเร็จ: ' + e.message);
  } finally {
    busy(-1);
    renderAll();
  }
}

// ---------- งานที่ "ส่วนของฉันเสร็จแล้ว" ----------
// งานหลักยังไม่ปิด แต่งานย่อยทุกอันที่มอบหมายให้ฉันถูกติ๊กแล้ว (เช่น User / Head Department)
// → ไม่นับเป็นงานค้าง ย้ายไปหมวด "รอคนอื่น" และบอกว่าขั้นถัดไปรอใคร (อ่านอย่างเดียว)
async function checkMyParts(tasks) {
  const me = store.get(K_ME);
  if (!me) return;
  const todo = tasks.filter((t) => !t.done && t.nsub > 0);
  if (!todo.length) return;
  state.subLoading = true; busy(+1); renderAll();
  let i = 0;
  const worker = async () => {
    while (i < todo.length) {
      const t = todo[i++];
      try {
        const j = await asana('/tasks/' + encodeURIComponent(t.gid) + '/subtasks?limit=100&opt_fields=name,completed,assignee.name');
        const subs = j.data || [];
        const mine = subs.filter((s) => s.assignee && String(s.assignee.gid) === me);
        t.mineDone = mine.length > 0 && mine.every((s) => s.completed);
        const next = subs.find((s) => !s.completed);
        t.waitingOn = next ? (next.name || '').trim() + (next.assignee && next.assignee.name ? ' (' + next.assignee.name + ')' : '') : '';
      } catch (e) { /* ข้ามงานที่อ่านงานย่อยไม่ได้ */ }
    }
  };
  try { await Promise.all([worker(), worker(), worker(), worker()]); }
  finally { state.subLoading = false; busy(-1); renderAll(); }
}

// ---------- ติ๊กปิด/เปิดงาน (เขียนลง Asana เฉพาะตอนกดเท่านั้น) ----------
async function setCompleted(t, completed) {
  state.pending.set(t.gid, completed);
  renderAll();
  try {
    await asana('/tasks/' + encodeURIComponent(t.gid), { method: 'PUT', body: { data: { completed } } });
    t.done = completed;
    toast(completed ? 'ปิดงานใน Asana แล้ว ✓' : 'เปิดงานใหม่ใน Asana แล้ว');
  } catch (e) {
    toast(e.status === 403 ? 'ไม่มีสิทธิ์แก้งานนี้ใน Asana' : 'บันทึกใน Asana ไม่สำเร็จ ลองอีกครั้ง');
  } finally {
    state.pending.delete(t.gid);
    renderAll();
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
  box.setAttribute('aria-label', (r.shownDone ? 'เปิดงานใหม่: ' : 'ปิดงาน: ') + r.name);
  box.addEventListener('change', () => { const t = state.tasks.find((x) => x.gid === r.gid); if (t) setCompleted(t, box.checked); });
  const mid = el('div');
  const nm = el('div', 'tname');
  if (r.url) { const a = el('a', null, r.name); a.href = r.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; nm.appendChild(a); } else nm.textContent = r.name;
  mid.append(nm, el('div', 'proj', r.project || '—'));
  if (r.mineDone && !r.shownDone) mid.appendChild(el('div', 'waitnote', '✓ ส่วนของฉันเสร็จแล้ว' + (r.waitingOn ? ' · รอ ' + r.waitingOn : '')));
  const due = el('div', 'due');
  due.appendChild(el('div', null, fmtDate(r.due_on)));
  let st = '', cls = '';
  if (r.shownDone) { st = 'เสร็จแล้ว'; cls = 'ok'; }
  else if (r.days !== null && r.days < 0) { st = 'เลยมา ' + (-r.days) + ' วัน'; cls = 'late'; }
  else if (r.days === 0) { st = 'วันนี้'; cls = 'soon'; }
  else if (r.days !== null && r.days <= 30) { st = 'อีก ' + r.days + ' วัน'; cls = r.days <= 14 ? 'soon' : ''; }
  if (r.mineDone && !r.shownDone) cls = '';
  if (st) due.appendChild(el('span', 'pill ' + cls, st));
  row.append(box, mid, due);
  return row;
}

function fillList(id, rows, emptyText) {
  const box = $(id);
  box.replaceChildren();
  if (state.loading && !state.loadedAt) { box.appendChild(emptyEl('กำลังโหลด…', true)); return; }
  if (!store.get(K_TOKEN)) { box.appendChild(emptyEl('ยังไม่ได้เชื่อม Asana — แตะ ⚙ ด้านบน')); return; }
  if (!rows.length) { box.appendChild(emptyEl(emptyText)); return; }
  const all = state.expanded.has(id);
  (all ? rows : rows.slice(0, SHOW_FIRST)).forEach((r) => box.appendChild(taskEl(r)));
  if (rows.length > SHOW_FIRST) {
    const b = el('button', 'btn ghost more', all ? 'แสดงน้อยลง' : 'แสดงทั้งหมด (' + rows.length + ')');
    b.type = 'button';
    b.addEventListener('click', () => { if (all) state.expanded.delete(id); else state.expanded.add(id); renderAll(); });
    box.appendChild(b);
  }
}

function renderAll() {
  const v = view();
  const open = v.filter((r) => !r.done && !r.mineDone);
  const waiting = v.filter((r) => !r.done && r.mineDone);
  const count = (b) => open.filter((r) => r.bucket === b).length;
  const ready = !!state.loadedAt;
  const set = (id, n) => { $(id).textContent = ready ? String(n) : '—'; };
  set('n-overdue', count('overdue')); set('n-soon', count('soon')); set('n-total', open.length);
  set('n-nodate', count('nodate')); set('n-done', v.filter((r) => r.done).length); set('n-waiting', waiting.length);

  const projects = new Map();
  open.forEach((r) => (r.project ? r.project.split(' · ') : ['(ไม่มีโปรเจกต์)']).forEach((p) => {
    const o = projects.get(p) || { name: p, open: 0, overdue: 0, soon: 0, next: null };
    o.open++; if (r.bucket === 'overdue') o.overdue++; if (r.bucket === 'soon') o.soon++;
    if (r.days !== null && r.days >= 0 && (!o.next || r.due_on < o.next)) o.next = r.due_on;
    projects.set(p, o);
  }));

  const lede = $('lede');
  lede.replaceChildren();
  if (!store.get(K_TOKEN)) lede.textContent = 'เริ่มต้น: แตะ ⚙ แล้วใส่ Personal Access Token ของ Asana';
  else if (!ready) lede.textContent = 'กำลังโหลดงานจาก Asana…';
  else {
    const b = (n) => el('b', null, String(n));
    lede.append('ตอนนี้คุณมีงานที่เลยกำหนด ', b(count('overdue')), ' งาน และครบกำหนดใน 14 วันข้างหน้า ', b(count('soon')), ' งาน กระจายอยู่ใน ', b(projects.size), ' โปรเจกต์');
    if (waiting.length) lede.append(' · ส่วนของคุณเสร็จแล้วรอคนอื่นอีก ', b(waiting.length), ' งาน');
    if (state.subLoading) lede.append(' · กำลังเช็กงานย่อย…');
  }

  const byDays = (a, b) => (a.days - b.days) || a.gid.localeCompare(b.gid);
  fillList('list-overdue', open.filter((r) => r.bucket === 'overdue').sort((a, b) => (b.days - a.days) || a.gid.localeCompare(b.gid)), 'ไม่มีงานเลยกำหนด 🎉');
  fillList('list-upcoming', open.filter((r) => r.bucket === 'soon' || r.bucket === 'month').sort(byDays), 'ไม่มีงานที่ครบกำหนดใน 30 วันข้างหน้า');
  fillList('list-nodate', open.filter((r) => r.bucket === 'nodate'), 'ทุกงานมีวันครบกำหนดแล้ว');
  fillList('list-later', open.filter((r) => r.bucket === 'later').sort(byDays), 'ไม่มีงานที่ครบกำหนดหลัง 30 วัน');
  fillList('list-waiting', waiting.sort((a, b) => ((a.days ?? 1e9) - (b.days ?? 1e9)) || a.gid.localeCompare(b.gid)), state.subLoading ? 'กำลังเช็กงานย่อย…' : 'ไม่มีงานที่รอคนอื่น');
  fillList('list-done', v.filter((r) => r.done).sort((a, b) => (b.due_on || '').localeCompare(a.due_on || '')), 'ยังไม่มีงานที่ปิดใน 14 วันที่ผ่านมา');

  const pl = $('list-projects');
  pl.replaceChildren();
  if (!ready) pl.appendChild(emptyEl(state.loading ? 'กำลังโหลด…' : '—', !!state.loading));
  else if (!projects.size) pl.appendChild(emptyEl('ไม่มีงานค้าง'));
  else Array.from(projects.values()).sort((a, b) => (b.overdue - a.overdue) || (b.soon - a.soon) || (b.open - a.open) || a.name.localeCompare(b.name)).forEach((p) => {
    const row = el('div', 'proj-row');
    const l = el('div'); l.append(el('div', null, p.name), el('div', 'meta', p.next ? 'ครบกำหนดถัดไป ' + fmtDate(p.next) : ''));
    const hit = window.UT_odFind ? window.UT_odFind(p.name) : null;
    if (hit) { const b = el('button', 'link', '📁 เปิดโฟลเดอร์งานใน OneDrive (' + hit.group + ')'); b.type = 'button'; b.addEventListener('click', () => window.UT_odJump(hit)); l.appendChild(b); }
    const r = el('div', 'cnt');
    r.append(el('div', null, 'ค้าง ' + p.open));
    if (p.overdue) r.appendChild(el('span', 'pill late', 'เลย ' + p.overdue));
    else if (p.soon) r.appendChild(el('span', 'pill soon', '14 วัน ' + p.soon));
    row.append(l, r); pl.appendChild(row);
  });

  $('updated').textContent = APP_VERSION + ' · ' + (state.loadedAt ? 'อัปเดต ' + pad(state.loadedAt.getHours()) + ':' + pad(state.loadedAt.getMinutes()) + ' น.' : '');
}

// ---------- ข้อความ ----------
function showMsg(text) { const m = $('msg'); m.textContent = text; m.hidden = !text; }
let toastTimer = null;
function toast(text) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2600); }

// ---------- ตั้งค่า ----------
function openSettings() {
  const d = $('settings');
  $('in-token').value = '';
  $('in-token').placeholder = store.get(K_TOKEN) ? '•••••••• (ใส่ใหม่เพื่อเปลี่ยน)' : '2/1234…';
  $('set-msg').hidden = true;
  if (!d.open) { try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } }
}

async function saveSettings() {
  const v = $('in-token').value.trim();
  const msg = $('set-msg');
  if (v) { store.set(K_TOKEN, v); store.del(K_WS); }
  if (!store.get(K_TOKEN)) { msg.textContent = 'ใส่ token ก่อน'; msg.hidden = false; return; }
  const wsSel = $('in-ws');
  if (!v && wsSel.value) store.set(K_WS, wsSel.value);
  msg.hidden = true;
  busy(+1);
  try {
    const { me, wss, ws } = await chooseWorkspace();
    wsSel.replaceChildren(...wss.map((w) => { const o = el('option', null, w.name); o.value = w.gid; o.selected = w.gid === ws.gid; return o; }));
    $('ws-wrap').hidden = wss.length < 2;
    $('hello').textContent = '…สวัสดี ' + (me.name || '') + ' งานวันนี้รออยู่แล้ว';
    $('settings').close();
    toast('เชื่อมต่อ Asana แล้ว');
    state.loadedAt = null;
    refresh();
  } catch (e) {
    msg.textContent = e.status === 401 ? 'token ไม่ถูกต้อง ลองคัดลอกใหม่' : 'เชื่อมต่อไม่สำเร็จ: ' + e.message;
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

const APP_VERSION = 'v7';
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

renderAll();
refresh();
