'use strict';
// =============================================================
//  เฟส 3 · แท็บ OneDrive: เปิดดูโฟลเดอร์ Main Department › Operation › operation 2026 (อ่านอย่างเดียว)
//  ล็อกอิน Microsoft แบบ Authorization Code + PKCE (ไม่มี client secret ไม่เก็บรหัสผ่าน)
//  Client ID / Tenant ID ได้จาก IT แล้วใส่ใน ⚙ (ไม่ได้เขียนไว้ในโค้ด)
//  token ของ Microsoft เก็บใน localStorage ของเครื่องนี้เท่านั้น
// =============================================================

const K_MSCFG = 'ut_ms_cfg';
const K_MSTOK = 'ut_ms_tok';
const K_MSPKCE = 'ut_ms_pkce';
const OD_DRIVE = 'b!6g1BrSBjB0-AJZTsueO2Pd1O-3yNkdhHuO9uD5x58Wpet4YoOhyQTbBsCV9sZyAZ';
const OD_ROOT = ['Main Department', 'Operation', 'operation 2026'];
const OD_SCOPES = 'openid profile offline_access User.Read Files.Read.All';
const OD_SELECT = '$select=id,name,folder,file,size,webUrl,lastModifiedDateTime&$top=200';
const GRAPH = 'https://graph.microsoft.com/v1.0';

const od = { crumbs: [], items: [], loading: false, error: '', me: null, index: null, indexLoading: false, indexError: '' };

const jget = (k) => { try { return JSON.parse(store.get(k) || 'null'); } catch (e) { return null; } };
const msCfg = () => jget(K_MSCFG) || {};
const isGuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v || '');
const odRedirect = () => location.origin + location.pathname.replace(/index\.html$/, '');
const authBase = () => 'https://login.microsoftonline.com/' + encodeURIComponent(msCfg().tenantId) + '/oauth2/v2.0/';

// ---------- PKCE ----------
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randStr = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));

async function msLogin() {
  const cfg = msCfg();
  if (!isGuid(cfg.clientId) || !isGuid(cfg.tenantId)) { openSettings(); return; }
  const verifier = randStr(48);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const state = randStr(16);
  store.set(K_MSPKCE, JSON.stringify({ verifier, state, at: Date.now() }));
  const q = new URLSearchParams({ client_id: cfg.clientId, response_type: 'code', redirect_uri: odRedirect(), response_mode: 'query', scope: OD_SCOPES, state, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account' });
  location.assign(authBase() + 'authorize?' + q.toString());
}

async function tokenRequest(params) {
  const res = await fetch(authBase() + 'token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(Object.assign({ client_id: msCfg().clientId, scope: OD_SCOPES }, params)).toString(), referrerPolicy: 'no-referrer' });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw new Error(j.error_description ? j.error_description.split('\r\n')[0] : t('ล็อกอิน Microsoft ไม่สำเร็จ'));
  store.set(K_MSTOK, JSON.stringify({ access: j.access_token, refresh: j.refresh_token || '', exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 }));
}

// กลับมาจากหน้าล็อกอิน Microsoft: ?code=…&state=…
async function msHandleRedirect() {
  const p = new URLSearchParams(location.search);
  if (!p.has('code') && !p.has('error')) return false;
  history.replaceState(null, '', odRedirect());
  const saved = jget(K_MSPKCE) || {};
  store.del(K_MSPKCE);
  showTab('tab-od');
  if (p.has('error')) { od.error = t('ล็อกอิน Microsoft ไม่สำเร็จ: ') + (p.get('error_description') || p.get('error')).split('\r\n')[0]; odRender(); return true; }
  if (!saved.verifier || saved.state !== p.get('state')) { od.error = t('ล็อกอินหมดเวลาหรือไม่ตรงกัน ลองกด “ล็อกอิน Microsoft” อีกครั้ง'); odRender(); return true; }
  busy(+1);
  try {
    await tokenRequest({ grant_type: 'authorization_code', code: p.get('code'), redirect_uri: odRedirect(), code_verifier: saved.verifier });
    toast('ล็อกอิน Microsoft แล้ว');
    od.error = '';
    odStart(true);
  } catch (e) { od.error = e.message; odRender(); }
  finally { busy(-1); }
  return true;
}

async function msAccess() {
  const t = jget(K_MSTOK);
  if (!t) return null;
  if (t.exp > Date.now() + 60e3) return t.access;
  if (!t.refresh) return null;
  try { await tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh }); return jget(K_MSTOK).access; }
  catch (e) { store.del(K_MSTOK); return null; }
}

class GraphError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
async function graph(pathOrUrl) {
  const tok = await msAccess();
  if (!tok) throw new GraphError(401, t('ต้องล็อกอิน Microsoft'));
  const url = /^https:\/\/graph\.microsoft\.com\//.test(pathOrUrl) ? pathOrUrl : GRAPH + pathOrUrl;
  let res;
  try { res = await fetch(url, { headers: { Authorization: 'Bearer ' + tok }, cache: 'no-store', referrerPolicy: 'no-referrer' }); }
  catch (e) { throw new GraphError(0, t('ต่อ Microsoft ไม่ได้ (เช็กอินเทอร์เน็ต)')); }
  const j = await res.json().catch(() => ({}));
  if (res.status === 401) store.del(K_MSTOK);
  if (!res.ok) throw new GraphError(res.status, (j.error && j.error.message) || (t('Microsoft ตอบกลับ ') + res.status));
  return j;
}
async function graphAll(path) {
  const out = [];
  let next = path;
  for (let i = 0; i < 10 && next; i++) { const j = await graph(next); (j.value || []).forEach((x) => out.push(x)); next = j['@odata.nextLink'] || null; }
  return out;
}
const rootPath = () => '/drives/' + encodeURIComponent(OD_DRIVE) + '/root:/' + OD_ROOT.map(encodeURIComponent).join('/') + ':/children?' + OD_SELECT;
const childPath = (id) => '/drives/' + encodeURIComponent(OD_DRIVE) + '/items/' + encodeURIComponent(id) + '/children?' + OD_SELECT;
const odErr = (e) => e.status === 403 || e.status === 404 ? t('บัญชีนี้ไม่มีสิทธิ์เปิดโฟลเดอร์นี้ หรือโฟลเดอร์ถูกย้าย') : e.status === 401 ? t('การล็อกอิน Microsoft หมดอายุ — กด “ล็อกอิน Microsoft” อีกครั้ง') : e.message;

// ---------- เปิดโฟลเดอร์ ----------
async function odOpen(crumbs) {
  od.crumbs = crumbs; od.loading = true; od.error = ''; od.items = [];
  odRender(); busy(+1);
  try {
    const last = crumbs[crumbs.length - 1];
    const list = await graphAll(last.id ? childPath(last.id) : rootPath());
    od.items = list.map((x) => ({ id: x.id, name: x.name || '', folder: !!x.folder, count: x.folder ? x.folder.childCount : null, size: x.size || 0, url: /^https:\/\//.test(x.webUrl || '') ? x.webUrl : null, modified: x.lastModifiedDateTime || null }))
      .sort((a, b) => (a.folder === b.folder ? 0 : a.folder ? -1 : 1) || a.name.localeCompare(b.name));
  } catch (e) { od.error = odErr(e); }
  finally { od.loading = false; busy(-1); odRender(); }
}

// รายชื่อโฟลเดอร์งานทุกกลุ่ม + เลข ID Work (สำหรับค้นหา และลิงก์จากโปรเจกต์)
async function odLoadIndex() {
  if (od.indexLoading) return;
  od.indexLoading = true; od.indexError = ''; odRenderIndex(); busy(+1);
  try {
    const groups = (await graphAll(rootPath())).filter((g) => g.folder);
    const rows = [];
    await pool(groups, 3, async (g) => {
      const kids = await graphAll(childPath(g.id));
      kids.filter((k) => k.folder).forEach((k) => {
        const m = (k.name || '').match(/(?:^|\D)(\d{2}-\d{5})(?!\d)/);
        rows.push({ group: g.name, groupId: g.id, id: k.id, name: k.name, idWork: m && !/-0{5}$/.test(m[1]) ? m[1] : null, url: /^https:\/\//.test(k.webUrl || '') ? k.webUrl : null });
      });
    });
    rows.sort((a, b) => String(b.idWork || '').localeCompare(String(a.idWork || '')) || a.name.localeCompare(b.name));
    od.index = rows;
    const sel = $('od-group');
    const cur = sel.value;
    sel.replaceChildren(el('option', null, t('ทุกกลุ่ม')), ...[...new Set(rows.map((r) => r.group))].sort().map((g) => { const o = el('option', null, g); o.value = g; return o; }));
    sel.firstChild.value = ''; sel.value = cur;
    if (typeof renderAll === 'function') renderAll();
  } catch (e) { od.indexError = odErr(e); }
  finally { od.indexLoading = false; busy(-1); odRenderIndex(); }
}

// ใช้ในแท็บงานของฉัน: หาโฟลเดอร์จากเลข ID Work ในชื่อโปรเจกต์
window.UT_odFind = (text) => {
  if (!od.index) return null;
  const re = /(?:^|\D)(\d{2}-\d{5})(?!\d)/g; let m;
  while ((m = re.exec(String(text || '')))) { const hit = od.index.find((r) => r.idWork === m[1]); if (hit) return hit; }
  return null;
};
window.UT_odJump = (hit) => {
  showTab('tab-od');
  odOpen([{ name: 'operation 2026', id: null }, { name: hit.group, id: hit.groupId }, { name: hit.name, id: hit.id, url: hit.url }]);
  setTimeout(() => { const t = $('od-explorer'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
};


// ---------- เปิดในแอป OneDrive / Office แทนเบราว์เซอร์ ----------
// iPhone: เปิดโฟลเดอร์ตรง ๆ ในแอป OneDrive ไม่ได้ (Microsoft ไม่รองรับ) → เปิดแอปที่หน้า Files
//         ไฟล์ Word / Excel / PowerPoint เปิดในแอป Office ได้โดยตรง
// Android: ส่งลิงก์ให้แอป OneDrive เปิด (ถ้าไม่มีแอป จะเปิดในเบราว์เซอร์แทน)
const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IS_ANDROID = /Android/i.test(navigator.userAgent);
const OFFICE_APP = { doc: 'ms-word', docx: 'ms-word', xls: 'ms-excel', xlsx: 'ms-excel', csv: 'ms-excel', ppt: 'ms-powerpoint', pptx: 'ms-powerpoint' };
const OD_WEB_ROOT = 'https://uniqtek-my.sharepoint.com/personal/admin_unt_uniqtek_onmicrosoft_com/Documents/Main%20Department/Operation/operation%202026';
function androidIntent(url) {
  const u = new URL(url);
  return 'intent://' + u.host + u.pathname + u.search + '#Intent;scheme=https;package=com.microsoft.skydrive;S.browser_fallback_url=' + encodeURIComponent(url) + ';end';
}
function openInOneDrive(url, name, isFolder) {
  if (!/^https:\/\//.test(url || '')) return;
  const ext = (String(name || '').split('.').pop() || '').toLowerCase();
  if (IS_IOS && !isFolder && OFFICE_APP[ext]) { location.href = OFFICE_APP[ext] + ':ofv|u|' + url; return; }
  if (IS_ANDROID) { location.href = androidIntent(url); return; }
  if (IS_IOS && isFolder) { location.href = 'ms-onedrive://files'; return; }
  window.open(url, '_blank', 'noopener');
}
function openOneDriveApp() {
  if (IS_ANDROID) location.href = androidIntent(OD_WEB_ROOT);
  else if (IS_IOS) location.href = 'ms-onedrive://files';
  else window.open(OD_WEB_ROOT, '_blank', 'noopener');
}

// ---------- แสดงผล ----------
const odSize = (b) => !b ? '' : b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(0) + ' KB' : b < 1073741824 ? (b / 1048576).toFixed(1) + ' MB' : (b / 1073741824).toFixed(2) + ' GB';
const odIcon = (name) => ({ pdf: '📕', doc: '📘', docx: '📘', xls: '📗', xlsx: '📗', csv: '📗', ppt: '📙', pptx: '📙', png: '🖼', jpg: '🖼', jpeg: '🖼', dwg: '📐', dxf: '📐', zip: '🗜', txt: '📄' })[(String(name).split('.').pop() || '').toLowerCase()] || '📄';

function odRender() {
  const cfg = msCfg();
  const ready = isGuid(cfg.clientId) && isGuid(cfg.tenantId);
  const signed = !!jget(K_MSTOK);
  const st = $('od-status');
  st.replaceChildren();
  if (!ready) {
    st.append(el('p', 'hint', t('ยังไม่ได้ตั้งค่าการเชื่อม Microsoft — รอ IT ส่ง Client ID และ Tenant ID มา แล้วใส่ใน ⚙ (หัวข้อ OneDrive)')));
    const b = el('button', 'btn ghost', t('เปิดหน้าตั้งค่า')); b.type = 'button'; b.addEventListener('click', openSettings); st.appendChild(b);
  } else if (!signed) {
    st.append(el('p', 'hint', t('ล็อกอินด้วยบัญชี Microsoft ของบริษัท (@uniqtek.onmicrosoft.com) เพื่อเปิดโฟลเดอร์ในแอป')));
    const b = el('button', 'btn', t('ล็อกอิน Microsoft')); b.type = 'button'; b.addEventListener('click', msLogin); st.appendChild(b);
  } else {
    const who = el('p', 'hint', t('เชื่อม Microsoft แล้ว') + (od.me ? ' · ' + od.me : ''));
    const out = el('button', 'link', t('ออกจากระบบ Microsoft')); out.type = 'button';
    out.addEventListener('click', () => { store.del(K_MSTOK); od.items = []; od.index = null; od.me = null; odRender(); odRenderIndex(); toast('ออกจากระบบ Microsoft ในแอปแล้ว'); });
    st.append(who, out);
  }
  const appBtn = el('button', 'btn ghost', IS_IOS ? t('เปิดแอป OneDrive') : IS_ANDROID ? t('เปิด operation 2026 ในแอป OneDrive') : t('เปิด operation 2026 ในเว็บ OneDrive ↗'));
  appBtn.type = 'button'; appBtn.addEventListener('click', openOneDriveApp);
  st.appendChild(appBtn);
  if (IS_IOS) st.appendChild(el('p', 'meta', t('iPhone เปิดแอป OneDrive ได้ที่หน้า Files เท่านั้น — เพิ่มทางลัด operation 2026 ไว้ใน My files แล้วจะแตะเข้าได้ทันที')));
  if (od.error) st.appendChild(el('p', 'msg', od.error));

  const exp = $('od-explorer');
  exp.hidden = !(ready && signed);
  const cr = $('od-crumbs');
  cr.replaceChildren();
  od.crumbs.forEach((c, i) => {
    if (i) cr.appendChild(el('span', 'meta', '›'));
    if (i === od.crumbs.length - 1) cr.appendChild(el('b', null, c.name));
    else { const b = el('button', 'crumb', c.name); b.type = 'button'; b.addEventListener('click', () => odOpen(od.crumbs.slice(0, i + 1))); cr.appendChild(b); }
  });
  const box = $('od-items');
  box.replaceChildren();
  if (od.loading) { box.appendChild(emptyEl(t('กำลังเปิดโฟลเดอร์…'), true)); return; }
  if (!od.crumbs.length) return;
  if (!od.items.length && !od.error) { box.appendChild(emptyEl(t('โฟลเดอร์นี้ว่าง'))); return; }
  od.items.forEach((x) => {
    const row = el('button', 'od-row'); row.type = 'button';
    row.append(el('span', 'od-ic', x.folder ? '📁' : odIcon(x.name)), el('span', 'od-name', x.name), el('span', 'meta', x.folder ? (x.count != null ? x.count + t(' รายการ') : t('โฟลเดอร์')) : odSize(x.size)));
    row.addEventListener('click', () => {
      if (x.folder) odOpen(od.crumbs.concat([{ name: x.name, id: x.id, url: x.url }]));
      else if (x.url) openInOneDrive(x.url, x.name, false);
    });
    box.appendChild(row);
  });
  if (od.crumbs.length) {
    const cur = od.crumbs[od.crumbs.length - 1];
    const folderUrl = cur.id ? (cur.url || null) : OD_WEB_ROOT;
    if (folderUrl) {
      const b = el('button', 'link', IS_IOS ? t('เปิดแอป OneDrive') : t('เปิดโฟลเดอร์นี้ในแอป OneDrive'));
      b.type = 'button'; b.addEventListener('click', () => openInOneDrive(folderUrl, cur.name, true)); box.appendChild(b);
    }
  }
}

function odRenderIndex() {
  const card = $('od-index-card');
  card.hidden = !jget(K_MSTOK) || !isGuid(msCfg().clientId);
  $('od-count').textContent = od.index ? String(od.index.length) : '—';
  const box = $('od-index');
  box.replaceChildren();
  if (od.indexError) { box.appendChild(emptyEl(od.indexError)); return; }
  if (!od.index) { box.appendChild(emptyEl(od.indexLoading ? t('กำลังโหลดรายชื่อโฟลเดอร์งาน…') : '—', od.indexLoading)); return; }
  const g = $('od-group').value;
  const q = $('od-q').value.trim().toLowerCase();
  const rows = od.index.filter((r) => (!g || r.group === g) && (!q || r.name.toLowerCase().includes(q)));
  if (!rows.length) { box.appendChild(emptyEl(t('ไม่พบโฟลเดอร์ที่ตรงกับคำค้น'))); return; }
  rows.slice(0, 100).forEach((r) => {
    const row = el('button', 'od-row'); row.type = 'button';
    const mid = el('span', 'od-name'); mid.append(el('span', null, r.name), el('span', 'meta', ' · ' + r.group));
    row.append(el('span', 'od-ic', '📁'), mid, el('span', 'meta', r.idWork || ''));
    row.addEventListener('click', () => window.UT_odJump(r));
    box.appendChild(row);
  });
  if (rows.length > 100) box.appendChild(el('p', 'meta', t('แสดง 100 รายการแรก — พิมพ์ค้นหาให้แคบลง')));
}

async function odStart(force) {
  odRender(); odRenderIndex();
  if (!jget(K_MSTOK) || !isGuid(msCfg().clientId)) return;
  if (force || !od.me) graph('/me?$select=displayName,mail').then((m) => { od.me = m.mail || m.displayName || ''; odRender(); }).catch(() => {});
  if (force || !od.crumbs.length) odOpen([{ name: 'operation 2026', id: null }]);
  if (force || !od.index) odLoadIndex();
}

// ---------- ตั้งค่า Microsoft ใน ⚙ ----------
function msFillSettings() {
  const c = msCfg();
  $('in-ms-client').value = c.clientId || '';
  $('in-ms-tenant').value = c.tenantId || '';
  $('ms-redirect').textContent = odRedirect();
}
$('btn-settings').addEventListener('click', msFillSettings);
$('btn-ms-save').addEventListener('click', () => {
  const clientId = $('in-ms-client').value.trim();
  const tenantId = $('in-ms-tenant').value.trim();
  const msg = $('ms-msg');
  if (!clientId && !tenantId) { store.del(K_MSCFG); store.del(K_MSTOK); msg.hidden = true; toast('ลบการตั้งค่า Microsoft แล้ว'); odRender(); return; }
  if (!isGuid(clientId) || !isGuid(tenantId)) { msg.textContent = t('Client ID และ Tenant ID ต้องเป็นรหัสรูปแบบ xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx'); msg.hidden = false; return; }
  const old = msCfg();
  store.set(K_MSCFG, JSON.stringify({ clientId, tenantId }));
  if (old.clientId !== clientId || old.tenantId !== tenantId) store.del(K_MSTOK);
  msg.hidden = true;
  $('settings').close();
  toast('บันทึกการตั้งค่า Microsoft แล้ว');
  showTab('tab-od');
});

document.addEventListener('ut-tab', (e) => { if (e.detail === 'tab-od') odStart(false); });
document.addEventListener('ut-refresh', () => { if (!$('tab-od').hidden) odStart(true); });
$('od-home').addEventListener('click', () => odOpen([{ name: 'operation 2026', id: null }]));
$('od-group').addEventListener('change', odRenderIndex);
$('od-q').addEventListener('input', odRenderIndex);

msHandleRedirect().then((handled) => { if (!handled) { odRender(); odRenderIndex(); } });
