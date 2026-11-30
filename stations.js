'use strict';
// =============================================================
//  เฟส 2 · แท็บสถานี: บันทึกในเครื่องนี้ (localStorage) ใช้คู่กับ KISTERS datasphere
//  สำรอง/ย้ายเครื่องด้วยไฟล์ .json (ปุ่ม "สำรองข้อมูล" / "นำเข้า")
// =============================================================

const K_ST = 'ut_stations_v1';
const ST_STATUS = { ok: [t('ปกติ'), 'ok'], issue: [t('มีปัญหา'), 'late'], offline: [t('ขาดการส่งข้อมูล'), 'late'], repair: [t('รอซ่อม / กำลังซ่อม'), 'soon'], unknown: [t('ยังไม่ได้เช็ก'), ''] };
const ST_RANK = { offline: 0, issue: 1, repair: 2, unknown: 3, ok: 4 };
const st = { list: [], confirmDel: new Set() };

const stToday = () => { const n = new Date(); return n.getFullYear() + '-' + pad(n.getMonth() + 1) + '-' + pad(n.getDate()); };
const stLoad = () => { try { const v = JSON.parse(store.get(K_ST) || '[]'); return Array.isArray(v) ? v.filter((x) => x && typeof x.sname === 'string') : []; } catch (e) { return []; } };
const stSave = () => { store.set(K_ST, JSON.stringify(st.list)); };
const stId = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clean = (v, max) => String(v == null ? '' : v).trim().slice(0, max);

function stRender() {
  const t0 = todayMs();
  const stale = st.list.filter((s) => !s.checked || (t0 - Date.parse(s.checked)) / 864e5 > 7).length;
  $('s-total').textContent = String(st.list.length);
  $('s-ok').textContent = String(st.list.filter((s) => s.status === 'ok').length);
  $('s-problem').textContent = String(st.list.filter((s) => s.status === 'issue' || s.status === 'offline' || s.status === 'repair').length);
  $('s-stale').textContent = String(stale);

  const box = $('s-list');
  box.replaceChildren();
  if (!st.list.length) { box.appendChild(emptyEl(t('ยังไม่มีสถานี — เพิ่มสถานีแรกจากฟอร์มด้านล่าง'))); return; }
  st.list.slice().sort((a, b) => ((ST_RANK[a.status] ?? 3) - (ST_RANK[b.status] ?? 3)) || a.project.localeCompare(b.project) || a.sname.localeCompare(b.sname)).forEach((s) => {
    const card = el('div', 'st-row');
    const head = el('div', 'st-head');
    const left = el('div');
    left.append(el('div', 'st-name', s.sname), el('div', 'meta', [s.project, s.stype, s.note].filter(Boolean).join(' · ') || '—'));
    if (/^https:\/\//.test(s.link || '')) { const a = el('a', 'meta', t('เปิดใน datasphere ↗')); a.href = s.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; left.appendChild(a); }
    const stt = ST_STATUS[s.status] || ST_STATUS.unknown;
    head.append(left, el('span', 'pill ' + stt[1], stt[0]));
    const ctl = el('div', 'st-ctl');
    const sel = el('select'); sel.setAttribute('aria-label', t('สถานะของ ') + s.sname);
    Object.keys(ST_STATUS).forEach((k) => { const o = el('option', null, ST_STATUS[k][0]); o.value = k; o.selected = k === s.status; sel.appendChild(o); });
    sel.addEventListener('change', () => { s.status = sel.value; s.checked = stToday(); stSave(); stRender(); toast('บันทึกสถานะแล้ว'); });
    const chk = el('button', 'btn ghost sm', t('เช็กแล้ววันนี้')); chk.type = 'button';
    chk.addEventListener('click', () => { s.checked = stToday(); stSave(); stRender(); toast('บันทึกว่าเช็กแล้ว'); });
    const del = el('button', 'link danger', st.confirmDel.has(s.id) ? t('ยืนยันลบ?') : t('ลบ')); del.type = 'button';
    del.addEventListener('click', () => {
      if (!st.confirmDel.has(s.id)) { st.confirmDel.add(s.id); stRender(); setTimeout(() => { if (st.confirmDel.delete(s.id)) stRender(); }, 4000); return; }
      st.confirmDel.delete(s.id); st.list = st.list.filter((x) => x.id !== s.id); stSave(); stRender(); toast('ลบสถานีแล้ว');
    });
    ctl.append(sel, chk, del);
    card.append(head, el('div', 'meta', t('เช็กล่าสุด: ') + (s.checked ? fmtDate(s.checked) : t('ยังไม่เคยเช็ก'))), ctl);
    box.appendChild(card);
  });
}

$('st-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const f = ev.target;
  const v = (n) => clean(f.elements.namedItem(n).value, n === 'link' ? 500 : 120);
  const sname = v('sname');
  if (!sname) return;
  const link = v('link');
  st.list.push({ id: stId(), sname, project: v('project'), stype: v('stype'), link: /^https:\/\//.test(link) ? link : '', note: v('note'), status: 'unknown', checked: null, added: stToday() });
  stSave(); stRender();
  ['sname', 'project', 'link', 'note'].forEach((n) => { f.elements.namedItem(n).value = ''; });
  toast('เพิ่มสถานีแล้ว');
});

// สำรองข้อมูลเป็นไฟล์ / นำเข้าจากไฟล์
$('st-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ app: 'uniqtek-my-work', kind: 'stations', exported: new Date().toISOString(), stations: st.list }, null, 2)], { type: 'application/json' });
  const a = el('a'); a.href = URL.createObjectURL(blob); a.download = 'stations-' + stToday() + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
$('st-import').addEventListener('change', async (ev) => {
  const file = ev.target.files && ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  try {
    const j = JSON.parse(await file.text());
    const rows = (Array.isArray(j) ? j : j.stations) || [];
    const ok = ['ok', 'issue', 'offline', 'repair', 'unknown'];
    const add = rows.filter((x) => x && x.sname).map((x) => ({ id: stId(), sname: clean(x.sname, 120), project: clean(x.project, 120), stype: clean(x.stype, 120), link: /^https:\/\//.test(x.link || '') ? clean(x.link, 500) : '', note: clean(x.note, 120), status: ok.includes(x.status) ? x.status : 'unknown', checked: /^\d{4}-\d{2}-\d{2}$/.test(x.checked || '') ? x.checked : null, added: stToday() }));
    const names = new Set(st.list.map((s) => s.sname.toLowerCase() + '|' + s.project.toLowerCase()));
    const fresh = add.filter((x) => !names.has(x.sname.toLowerCase() + '|' + x.project.toLowerCase()));
    st.list = st.list.concat(fresh); stSave(); stRender();
    toast('นำเข้า ' + fresh.length + t(' สถานี') + (add.length > fresh.length ? t(' (ข้ามที่ซ้ำ ') + (add.length - fresh.length) + ')' : ''));
  } catch (e) { toast('อ่านไฟล์ไม่ได้ — ต้องเป็นไฟล์ .json ที่สำรองจากแอปนี้'); }
});

st.list = stLoad();
stRender();
