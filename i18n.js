'use strict';
// =============================================================
//  หลายภาษา: ไทย (ค่าเริ่มต้น) · ລາວ · English
//  ข้อความต้นฉบับเป็นภาษาไทย ใช้เป็นคีย์ค้นคำแปลใน I18N
// =============================================================
const UT_LANGS = { th: 'ไทย', lo: 'ລາວ', en: 'English' };
const K_LANG = 'ut_lang';
const LANG = (() => { try { const v = localStorage.getItem(K_LANG); return UT_LANGS[v] ? v : 'th'; } catch (_) { return 'th'; } })();
const I18N = {};   // คีย์ภาษาไทย → [ລາວ, English]  (เติมจาก i18n-dict.js)

function t(s, vars) {
  let out = s;
  if (LANG !== 'th') {
    const e = I18N[s];
    if (e) { const v = e[LANG === 'lo' ? 0 : 1]; if (v != null) out = v; }
  }
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  return out;
}

// แปลข้อความที่เขียนไว้ใน index.html
function i18nDom(root) {
  if (LANG === 'th' || !root) return;
  const TH = /[฀-๿]/;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentNode && /^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
  nodes.forEach((n) => {
    const raw = n.nodeValue, k = raw.trim();
    if (!k || !TH.test(k)) return;
    const v = t(k); if (v !== k) n.nodeValue = raw.replace(k, v);
  });
  root.querySelectorAll('[placeholder],[aria-label],[title],[alt]').forEach((e) => {
    ['placeholder', 'aria-label', 'title', 'alt'].forEach((a) => {
      const v = e.getAttribute(a); if (v && TH.test(v)) e.setAttribute(a, t(v.trim()));
    });
  });
}

// ตัวเลือกภาษาในหน้าตั้งค่า (เลือกแล้วโหลดหน้าใหม่ทันที)
document.querySelectorAll('#langs input[name=lang]').forEach((r) => {
  r.checked = r.value === LANG;
  r.addEventListener('change', () => {
    if (!r.checked || r.value === LANG) return;
    try { localStorage.setItem(K_LANG, r.value); } catch (_) {}
    location.reload();
  });
});
