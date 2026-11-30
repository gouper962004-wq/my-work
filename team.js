'use strict';
// =============================================================
//  เฟส 2 · แท็บทีม: Operation_Project Solution 26 (อ่านอย่างเดียว)
//  ใช้ฟังก์ชันกลางจาก app.js: asana, el, emptyEl, busy, fmtDate, todayMs, toast, $
// =============================================================

const SOL_PORTFOLIO = '1213076983078213';
const SOL_FIELDS = 'name,resource_type,current_status_update.status_type,owner.name,due_on,completed,permalink_url';
const SOL_STATUS = { on_track: [t('ตามแผน'), 'ok'], at_risk: [t('มีความเสี่ยง'), 'soon'], off_track: [t('ล่าช้า'), 'late'], on_hold: [t('พักไว้'), ''], complete: [t('เสร็จแล้ว'), 'ok'], none: [t('ยังไม่อัปเดต'), ''] };
const SOL_RANK = { off_track: 0, at_risk: 1, on_track: 2, none: 3, on_hold: 4, complete: 5 };

const team = { folders: [], projects: [], tasks: [], loaded: false, loading: false, error: '', open: new Set(), chartOpen: new Set(), filter: 'active' };

const safeUrl = (u) => (/^https:\/\/app\.asana\.com\//.test(u || '') ? u : null);
const stOf = (x) => (x && x.current_status_update && x.current_status_update.status_type) || 'none';

// เรียกงานหลายอันพร้อมกัน ทีละ n
async function pool(items, n, fn) {
  let i = 0;
  const worker = async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
}

async function allPages(path) {
  const out = [];
  for (let page = 0; page < 10 && path; page++) {
    const j = await asana(path);
    (j.data || []).forEach((x) => out.push(x));
    const off = j.next_page && j.next_page.offset;
    path = off ? path.replace(/&offset=[^&]*/, '') + '&offset=' + encodeURIComponent(off) : null;
  }
  return out;
}

async function loadTeam() {
  if (team.loading) return;
  team.loading = true; team.error = '';
  busy(+1); renderTeam();
  try {
    const top = await allPages('/portfolios/' + SOL_PORTFOLIO + '/items?limit=100&opt_fields=' + SOL_FIELDS);
    const folders = [];
    const projects = [];
    // แต่ละโฟลเดอร์ (portfolio ย่อย) → โปรเจกต์ย่อย
    await pool(top, 4, async (f) => {
      const folder = { gid: String(f.gid), name: (f.name || '').trim(), status: stOf(f), owner: (f.owner && f.owner.name) || '', url: safeUrl(f.permalink_url) };
      folders.push(folder);
      if (f.resource_type && f.resource_type !== 'portfolio') {
        projects.push(projItem(f, folder));
        return;
      }
      const kids = await allPages('/portfolios/' + encodeURIComponent(f.gid) + '/items?limit=100&opt_fields=' + SOL_FIELDS);
      kids.forEach((p) => projects.push(projItem(p, folder)));
    });
    // งานที่ยังไม่เสร็จ ของโปรเจกต์ย่อยที่ยังไม่เสร็จ
    const tasks = [];
    const t0 = todayMs();
    const openProjects = projects.filter((p) => p.state !== 'done' && p.kind === 'project');
    await pool(openProjects, 4, async (p) => {
      const list = await allPages('/projects/' + encodeURIComponent(p.gid) + '/tasks?completed_since=now&limit=100&opt_fields=name,due_on,assignee.name,permalink_url');
      list.forEach((t) => {
        const days = t.due_on ? Math.round((Date.parse(t.due_on) - t0) / 864e5) : null;
        tasks.push({ gid: String(t.gid), project_gid: p.gid, folder_gid: p.folder_gid, name: (t.name || '').trim(), assignee: (t.assignee && t.assignee.name) || '', due_on: t.due_on || null, days, url: safeUrl(t.permalink_url) });
      });
      p.open_tasks = list.length;
    });
    // สรุปต่อโฟลเดอร์
    folders.forEach((f) => {
      const kids = projects.filter((p) => p.folder_gid === f.gid);
      f.projects = kids.length;
      f.overdue = kids.filter((p) => p.state === 'overdue').length;
      f.active = kids.filter((p) => p.state === 'active').length;
      f.done = kids.filter((p) => p.state === 'done').length;
      f.next_due = kids.filter((p) => p.state !== 'done' && p.days !== null && p.days >= 0).map((p) => p.due_on).sort()[0] || null;
    });
    folders.sort((a, b) => ((SOL_RANK[a.status] ?? 3) - (SOL_RANK[b.status] ?? 3)) || (b.overdue - a.overdue) || a.name.localeCompare(b.name));
    Object.assign(team, { folders, projects, tasks, loaded: true, loadedAt: new Date() });
  } catch (e) {
    team.error = e.status === 402 || e.status === 403 ? t('บัญชีนี้ไม่มีสิทธิ์อ่านโฟลเดอร์ทีมใน Asana') : t('โหลดข้อมูลทีมไม่สำเร็จ: ') + e.message;
  } finally {
    team.loading = false;
    busy(-1); renderTeam();
  }
}

function projItem(p, folder) {
  const days = p.due_on ? Math.round((Date.parse(p.due_on) - todayMs()) / 864e5) : null;
  const status = stOf(p);
  const done = !!p.completed || status === 'complete' || folder.status === 'complete';
  return { gid: String(p.gid), folder_gid: folder.gid, kind: p.resource_type || 'project', name: (p.name || '').trim(), owner: (p.owner && p.owner.name) || '', due_on: p.due_on || null, days, status, state: done ? 'done' : (days !== null && days < 0 ? 'overdue' : 'active'), open_tasks: 0, url: safeUrl(p.permalink_url) };
}

// ---------- แสดงผล ----------
const dueText = (days) => days === null ? t('ไม่มีวันกำหนด') : days < 0 ? t('เลย ') + (-days) + t(' วัน') : days === 0 ? t('ครบวันนี้') : t('อีก ') + days + t(' วัน');
const dueCls = (days) => days === null ? '' : days < 0 ? 'late' : days <= 14 ? 'soon' : '';
const pillOf = (status) => { const s = SOL_STATUS[status] || [status || '—', '']; return el('span', 'pill ' + s[1], s[0]); };
const linkOf = (text, url) => { if (url) { const a = el('a', null, text); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; } return el('span', null, text); };
const solFiltered = () => team.folders.filter((f) => team.filter === 'all' ? true : team.filter === 'complete' ? f.status === 'complete' : f.status !== 'complete');

function renderTeam() {
  const ready = team.loaded;
  const set = (id, v) => { const n = $(id); if (n) n.textContent = ready ? String(v) : '—'; };
  const complete = team.folders.filter((f) => f.status === 'complete').length;
  const risk = team.folders.filter((f) => f.status === 'at_risk' || f.status === 'off_track').length;
  const pOver = team.projects.filter((p) => p.state === 'overdue').length;
  const pDue30 = team.projects.filter((p) => p.state === 'active' && p.days !== null && p.days >= 0 && p.days <= 30).length;
  set('t-active', team.folders.length - complete); set('t-complete', complete); set('t-overdue', pOver); set('t-due30', pDue30); set('t-risk', risk);

  const lede = $('t-lede');
  lede.replaceChildren();
  if (team.error) { lede.textContent = team.error; }
  else if (!ready) lede.textContent = t('กำลังโหลดโฟลเดอร์ทีม… (อ่านทีละโฟลเดอร์ อาจใช้เวลาสักครู่)');
  else { const b = (n) => el('b', null, String(n)); lede.append(t('โฟลเดอร์ที่ยังดำเนินการอยู่ '), b(team.folders.length - complete), t(' จาก '), b(team.folders.length), t(' โฟลเดอร์ · โปรเจกต์ย่อยที่เลยกำหนด '), b(pOver), t(' และครบกำหนดใน 30 วัน '), b(pDue30)); }

  renderChart();
  renderFolders();
}

function loadingOr(box, cols) {
  if (team.error) { box.appendChild(emptyEl(team.error)); return true; }
  if (!team.loaded) { box.appendChild(emptyEl(team.loading ? t('กำลังโหลด…') : t('แตะแท็บทีมเพื่อโหลด'), team.loading)); return true; }
  return false;
}

function renderChart() {
  const box = $('t-chart');
  box.replaceChildren();
  if (loadingOr(box)) return;
  const rows = solFiltered();
  if (!rows.length) { box.appendChild(emptyEl(t('ไม่มีโฟลเดอร์ในตัวกรองนี้'))); return; }
  const max = Math.max(1, ...rows.map((r) => r.projects));
  rows.forEach((f) => {
    const row = el('button', 'brow'); row.type = 'button';
    const isOpen = team.chartOpen.has(f.gid);
    row.setAttribute('aria-expanded', String(isOpen));
    const lab = el('div', 'blab');
    lab.append(el('span', 'bname', (isOpen ? '▾ ' : '▸ ') + f.name), el('span', 'bcnt', (f.overdue ? t('เลย ') + f.overdue + ' · ' : '') + t('ทำ ') + f.active + t(' · เสร็จ ') + f.done));
    const track = el('div', 'btrack');
    track.dataset.w = String(Math.max(8, Math.round((f.projects / max) * 100)));
    [['overdue', 'seg-bad'], ['active', 'seg-active'], ['done', 'seg-done']].forEach(([k, cls]) => {
      if (!f[k]) return;
      const s = el('span', cls); s.dataset.w = String(Math.round((f[k] / f.projects) * 1000) / 10); track.appendChild(s);
    });
    row.append(lab, track);
    row.addEventListener('click', () => { if (team.chartOpen.has(f.gid)) team.chartOpen.delete(f.gid); else team.chartOpen.add(f.gid); renderChart(); });
    box.appendChild(row);
    if (isOpen) box.appendChild(folderDetail(f));
  });
  applyWidths(box);
}

// ความกว้างแท่งกราฟ: ตั้งผ่าน JS (CSP อนุญาตการตั้ง style ด้วยสคริปต์ แต่ไม่อนุญาต style ใน HTML)
function applyWidths(root) {
  root.querySelectorAll('[data-w]').forEach((n) => { n.style.setProperty('width', n.dataset.w + '%'); });
}

function folderDetail(f) {
  const box = el('div', 'bdetail');
  const top = el('div', 'bd-top');
  top.append(pillOf(f.status), el('span', 'meta', [f.owner ? t('ผู้รับผิดชอบ ') + f.owner : '', f.next_due ? t('ครบกำหนดถัดไป ') + fmtDate(f.next_due) : ''].filter(Boolean).join(' · ')));
  box.appendChild(top);
  const kids = team.projects.filter((p) => p.folder_gid === f.gid).sort(projOrder);
  box.appendChild(el('div', 'bd-h', t('โปรเจกต์ย่อย (แตะชื่อเพื่อเปิดใน Asana)')));
  const ul = el('ul', 'bd-list');
  if (!kids.length) ul.appendChild(el('li', 'meta', t('ยังไม่มีโปรเจกต์ย่อย')));
  kids.forEach((p) => {
    const li = el('li');
    li.append(el('i', 'dot ' + (p.state === 'overdue' ? 'seg-bad' : p.state === 'done' ? 'seg-done' : 'seg-active')));
    const body = el('div');
    body.append(linkOf(p.name + ' ↗', p.url), el('div', 'meta ' + (p.state === 'overdue' ? 'late-t' : ''), p.state === 'done' ? t('เสร็จแล้ว') : dueText(p.days) + t(' · งานค้าง ') + p.open_tasks + t(' งาน') + (p.owner ? ' · ' + p.owner : '')));
    li.appendChild(body); ul.appendChild(li);
  });
  box.appendChild(ul);
  const late = team.tasks.filter((t) => t.folder_gid === f.gid && t.days !== null && t.days < 0).sort((a, b) => a.days - b.days);
  if (late.length) {
    box.appendChild(el('div', 'bd-h', t('งานที่เลยกำหนด (') + late.length + ')'));
    const ul2 = el('ul', 'bd-list');
    late.slice(0, 5).forEach((t) => {
      const li = el('li'); li.appendChild(el('i', 'dot seg-bad'));
      const body = el('div'); body.append(linkOf(t.name + ' ↗', t.url), el('div', 'meta late-t', dueText(t.days) + (t.assignee ? ' · ' + t.assignee : '')));
      li.appendChild(body); ul2.appendChild(li);
    });
    box.appendChild(ul2);
  }
  const act = el('div', 'bd-actions');
  const btn = el('button', 'btn ghost', t('ดูงานค้างทั้งหมดของโฟลเดอร์นี้ ›')); btn.type = 'button';
  btn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    team.open.add(f.gid);
    kids.forEach((p) => { if (p.state !== 'done') team.open.add(f.gid + ':' + p.gid); });
    renderFolders();
    setTimeout(() => { const t = $('sol-f-' + f.gid); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
  });
  act.append(btn, linkOf(t('เปิดโฟลเดอร์ใน Asana ↗'), f.url));
  box.appendChild(act);
  return box;
}

const projOrder = (a, b) => ({ overdue: 0, active: 1, done: 2 }[a.state] - { overdue: 0, active: 1, done: 2 }[b.state]) || (a.due_on || '9').localeCompare(b.due_on || '9');

function renderFolders() {
  const box = $('t-list');
  box.replaceChildren();
  if (loadingOr(box)) return;
  const rows = solFiltered();
  if (!rows.length) { box.appendChild(emptyEl(t('ไม่มีโฟลเดอร์ในตัวกรองนี้'))); return; }
  rows.forEach((f) => {
    const det = el('details', 'fold'); det.id = 'sol-f-' + f.gid; det.open = team.open.has(f.gid);
    det.addEventListener('toggle', () => { if (det.open) team.open.add(f.gid); else team.open.delete(f.gid); });
    const sm = el('summary');
    sm.append(el('span', 'fname', f.name), pillOf(f.status), el('span', 'fmeta', t('โปรเจกต์ย่อย ') + f.projects + (f.overdue ? t(' · เลยกำหนด ') + f.overdue : '') + t(' · ทำ ') + f.active + t(' · เสร็จ ') + f.done + (f.next_due ? t(' · ถัดไป ') + fmtDate(f.next_due) : '')));
    det.appendChild(sm);
    const lk = el('div', 'meta'); lk.appendChild(linkOf(t('เปิดโฟลเดอร์ใน Asana ↗'), f.url)); det.appendChild(lk);
    const kids = team.projects.filter((p) => p.folder_gid === f.gid).sort(projOrder);
    if (!kids.length) det.appendChild(emptyEl(t('ยังไม่มีโปรเจกต์ย่อยในโฟลเดอร์นี้')));
    kids.forEach((p) => {
      const key = f.gid + ':' + p.gid;
      const sub = el('details', 'subp' + (p.state === 'done' ? ' isdone' : '')); sub.open = team.open.has(key);
      sub.addEventListener('toggle', () => { if (sub.open) team.open.add(key); else team.open.delete(key); });
      const s2 = el('summary');
      s2.append(el('span', 'fname', p.name), el('span', 'pill ' + (p.state === 'done' ? 'ok' : dueCls(p.days)), p.state === 'done' ? t('เสร็จแล้ว') : (p.days === null ? t('กำลังทำ') : dueText(p.days))), el('span', 'fmeta', (p.state === 'done' ? '' : t('งานค้าง ') + p.open_tasks + ' · ') + t('ครบกำหนด ') + fmtDate(p.due_on) + (p.owner ? ' · ' + p.owner : '')));
      sub.appendChild(s2);
      const l2 = el('div', 'meta'); l2.appendChild(linkOf(t('เปิดโปรเจกต์นี้ใน Asana ↗'), p.url)); sub.appendChild(l2);
      const mine = team.tasks.filter((t) => t.project_gid === p.gid).sort((a, b) => ((a.days === null) - (b.days === null)) || ((a.days ?? 0) - (b.days ?? 0)) || a.name.localeCompare(b.name));
      if (p.state === 'done') sub.appendChild(emptyEl(t('โปรเจกต์ย่อยนี้เสร็จแล้ว')));
      else if (!mine.length) sub.appendChild(emptyEl(t('ไม่มีงานค้างในโปรเจกต์นี้')));
      else mine.forEach((t) => {
        const row = el('div', 'trow');
        const l = el('div'); l.append(linkOf(t.name + ' ↗', t.url), el('div', 'meta', t.assignee || '—'));
        const r = el('div', 'due'); r.appendChild(el('div', null, fmtDate(t.due_on)));
        if (t.days !== null) r.appendChild(el('span', 'pill ' + dueCls(t.days), dueText(t.days)));
        row.append(l, r); sub.appendChild(row);
      });
      det.appendChild(sub);
    });
    box.appendChild(det);
  });
}

// ---------- เชื่อมกับแท็บและปุ่ม ----------
document.addEventListener('ut-tab', (e) => { if (e.detail === 'tab-team' && !team.loaded && !team.loading && store.get(K_TOKEN)) loadTeam(); });
document.addEventListener('ut-refresh', () => { if (team.loaded || !$('tab-team').hidden) loadTeam(); });
$('t-filter').addEventListener('change', () => { team.filter = $('t-filter').value; renderTeam(); });
renderTeam();
