'use strict';
// =============================================================
//  คุโระ (วิดีโอ): ท่าว่าง ๆ วนอยู่ แตะแล้วเล่นท่าสุ่ม + พูด
//  ไฟล์นี้อ่านแค่ตัวเลขที่แสดงบนหน้าจอ ไม่แตะข้อมูล Asana
// =============================================================
(() => {
  const hero = document.querySelector('.hero');
  const stage = $('kstage');
  const idleV = $('kv-idle');
  const actV = $('kv-act');
  const chip = $('kstate');
  const bubble = $('hello');
  if (!hero || !stage || !idleV || !actV || !bubble) return;

  const V = 'v=16';
  const src = (n) => 'img/k/' + n + '.mp4?' + V;
  const FX = (snd, hap) => { if (window.UTFX) window.UTFX.fx(snd, hap); };
  const SND = { think: 'think', smile: 'smile', yawn: 'yawn', ponder: 'ponder', grin: 'grin', blink: 'boing' };
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rand = (a) => a[Math.floor(Math.random() * a.length)];
  const lastSaid = new Map();
  const pickLine = (key, arr) => { let s; do { s = rand(arr); } while (arr.length > 1 && s === lastSaid.get(key)); lastSaid.set(key, s); return s; };

  // ---------- ท่าทางทั้งหมด ----------
  const ACTS = {
    think: { state: t('กำลังคิด'), lines: [t('อืม… งานไหนก่อนดีนะ'), t('เดี๋ยวนะ… คิดออกแล้ว!'), t('ขอเช็กอีกรอบก่อนนะ'), t('อ๊ะ! นึกขึ้นได้ว่ามีงานต้องตาม')] },
    smile: { state: t('อารมณ์ดี'), lines: [t('กราฟขึ้นแล้ว ดีใจจัง'), t('วันนี้ไปได้สวยนะ'), t('ทำงานด้วยกันสนุกดี'), t('ยิ้มหน่อย งานจะได้เบาลง 😊')] },
    yawn: { state: t('ง่วงนิดหน่อย'), lines: [t('หาววว… ขอกาแฟสักแก้ว ☕'), t('ง่วงจัง แต่ยังไหวอยู่'), t('พักสายตาสักนิดนะ'), t('ลุกไปยืดเส้นหน่อยไหม?')] },
    ponder: { state: t('ใช้ความคิด'), lines: [t('เอกสารนี้ถึงไหนแล้วน้า…'), t('ลองดูงานที่ใกล้กำหนดก่อนดีไหม'), t('คิดอยู่ว่าสถานีไหนต้องไปเช็ก'), t('ถ้าค้างนานไป ลองทักเจ้าของงานดูนะ')] },
    grin: { state: t('ดีใจ'), lines: [t('เยี่ยมไปเลย! 😁'), t('แบบนี้แหละ เก่งมาก'), t('ฮี่ ๆ งานลดลงแล้ว'), t('สู้ต่อ! อีกนิดเดียว')] },
    blink: { state: t('ทำงาน'), lines: [t('ว่าไง มีอะไรให้ช่วยไหม?'), t('อยู่ตรงนี้นะ ไม่ได้หลับ (มั้ง)'), t('แตะอีกทีสิ มีท่าอื่นด้วยนะ'), t('กำลังดูงานให้อยู่เลย')] },
    sleep: { state: t('หลับอยู่ 💤'), lines: [t('Zzz… (แตะเพื่อปลุกคุโระ)')] },
    wake: { state: t('เพิ่งตื่น'), lines: [t('ห๊ะ! ไม่ได้หลับนะ แค่พักสายตา'), t('ตื่นแล้ว ๆ ลุยงานต่อ!'), t('อ้าว… หลับไปตอนไหนเนี่ย'), t('ขอบคุณที่ปลุกนะ 😅')] },
  };
  const TAP_POOL = ['think', 'smile', 'yawn', 'ponder', 'grin', 'blink'];
  const DONE = [t('เยี่ยม! ปิดไปอีก 1 งาน ✓'), t('เก่งมาก! งานลดลงแล้ว'), t('อีกนิดเดียว สู้ ๆ!'), t('ปิดงานได้สวย ✨'), t('เย้! เคลียร์ไปอีกอัน'), t('ติ๊กแล้วรู้สึกดีใช่ไหมล่ะ 😁')];
  const UNDO = [t('อ้าว… เปิดงานนี้ใหม่เหรอ'), t('ไม่เป็นไร กลับมาทำต่อได้'), t('โอเค งานนี้กลับมาอยู่ในรายการแล้ว')];
  const SPAM = [t('พอแล้ว ๆ จิ้มรัวแบบนี้ ทำงานไม่ได้นะ 😵'), t('ใจเย็น ๆ คุโระเวียนหัวแล้ว 🌀'), t('ฮ่า ๆ จั๊กจี้นะ!')];
  const TAB = {
    'tab-mine': [t('มาดูงานของเรากัน'), t('เริ่มจากงานเลยกำหนดก่อนนะ')],
    'tab-team': [t('มาดูทีมกันหน่อย'), t('โปรเจกต์ไหนเสี่ยง จะขึ้นสีแดงนะ')],
    'tab-stations': [t('เช็กสถานีวันนี้หรือยัง?'), t('สถานีไหนมีปัญหา กดเปลี่ยนสถานะได้เลย')],
    'tab-od': [t('ไฟล์งานอยู่ตรงนี้'), t('กดแล้วเปิดในแอป OneDrive ได้เลย')],
  };
  const QUOTES = [
    t('งานใหญ่ทุกงาน เริ่มจากติ๊กงานเล็กงานแรก'),
    t('ทำทีละอย่าง ดีกว่าทำทุกอย่างพร้อมกันครึ่ง ๆ'),
    t('วันนี้ไม่ต้องสมบูรณ์แบบ แค่ดีกว่าเมื่อวานก็พอ'),
    t('อย่าลืมดื่มน้ำ ร่างกายก็เป็นอุปกรณ์สำคัญนะ'),
    t('งานที่ค้างนาน ลองแบ่งเป็นขั้นเล็ก ๆ ดู'),
    t('ทักเพื่อนร่วมงานสักคำ งานจะเดินเร็วขึ้น'),
    t('พักบ้างก็ได้ คุโระก็หลับบ่อยเหมือนกัน'),
    t('เช็กสถานีที่หน้างาน ปลอดภัยไว้ก่อนเสมอ'),
    t('เคลียร์อีเมลสำคัญก่อนเที่ยง บ่ายจะโล่งขึ้น'),
    t('ขอบคุณตัวเองที่ตั้งใจทำงานทุกวันนะ'),
  ];

  // ---------- คำพูด ----------
  let resting = bubble.textContent, sayTimer = null, ownWrite = false;
  function say(text, ms) {
    if (!sayTimer) resting = bubble.textContent;
    ownWrite = true; bubble.textContent = text; ownWrite = false;
    bubble.classList.remove('k-pop'); void bubble.offsetWidth; bubble.classList.add('k-pop');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => { ownWrite = true; bubble.textContent = resting; ownWrite = false; sayTimer = null; }, ms || 4000);
  }
  function setRest(text) { resting = text; if (!sayTimer) { ownWrite = true; bubble.textContent = text; ownWrite = false; } }
  function setChip(text) { if (chip) chip.textContent = text; }

  // ---------- เล่นวิดีโอ ----------
  let current = null, asleep = false, after = null;
  const safePlay = (v) => { const p = v.play(); if (p && p.catch) p.catch(() => {}); };
  if (!reduce) safePlay(idleV); else { idleV.removeAttribute('autoplay'); idleV.pause(); }

  // ---------- คุโระพูด (ใช้เสียงอ่านของเครื่อง) ----------
  const K_VOICE = 'ut_voice';
  const synth = window.speechSynthesis;
  const voiceOn = () => { try { return localStorage.getItem(K_VOICE) !== '0'; } catch (_) { return true; } };
  const SPEECH_LANG = { th: 'th-TH', lo: 'lo-LA', en: 'en-US' }[LANG] || 'th-TH';
  let voice = null, voiceIsMale = false;
  function pickVoice() {
    if (!synth) return;
    const code = SPEECH_LANG.slice(0, 2);
    const vs = synth.getVoices().filter((v) => (v.lang || '').toLowerCase().replace('_', '-').startsWith(code));
    // ชอบเสียงผู้ชายก่อน (ให้ใกล้เสียงต้นฉบับของคุโระ) ถ้าเครื่องมี
    const male = vs.find((v) => /\bmale\b|man\b|ชาย|niwat|pattara/i.test(v.name) && !/female/i.test(v.name));
    voice = male || vs.find((v) => v.localService) || vs[0] || null;
    voiceIsMale = !!male;
  }
  if (synth) { pickVoice(); try { synth.addEventListener('voiceschanged', pickVoice); } catch (_) { synth.onvoiceschanged = pickVoice; } }
  function speak(text) {
    if (!synth || !voiceOn() || !text) return false;
    const clean = String(text).replace(/[\p{Extended_Pictographic}\u200d\ufe0f✓✗✕×]/gu, '').replace(/…/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return false;
    if (!voice) pickVoice();
    if (!voice && LANG === 'lo') return false;          // ไม่มีเสียงลาว: ไม่อ่านด้วยเสียงภาษาอื่น
    try {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = voice ? voice.lang : SPEECH_LANG;
      if (voice) u.voice = voice;
      // เสียงต้นฉบับคุโระ ~180 Hz (เด็กหนุ่ม) · เสียงไทยในเครื่องส่วนใหญ่เป็นเสียงผู้หญิง จึงกดให้ต่ำลง
      u.pitch = voiceIsMale ? 1.1 : 0.82; u.rate = 1.0; u.volume = 1;
      synth.speak(u);
      return true;
    } catch (_) { return false; }
  }
  const vbox = $('in-voice');
  if (vbox) {
    vbox.checked = voiceOn();
    vbox.addEventListener('change', () => {
      try { localStorage.setItem(K_VOICE, vbox.checked ? '1' : '0'); } catch (_) {}
      if (vbox.checked && !speak(t('สวัสดีครับ ผมคุโระ'))) { const n = $('voice-note'); if (n) n.hidden = false; }
      if (!vbox.checked && synth) synth.cancel();
    });
  }
  if (!synth || (LANG === 'lo')) { const n = $('voice-note'); if (n) n.hidden = false; }

  function act(name, opts) {
    opts = opts || {};
    const a = ACTS[name]; if (!a) return;
    current = name; after = opts.then || null;
    setChip(a.state);
    if (opts.say !== false) { const line = opts.text || pickLine(name, a.lines); say(line, opts.ms); if (opts.voice) speak(line); }
    bop();
    if (reduce) { stage.classList.toggle('sleeping', name === 'sleep'); if (name === 'sleep') asleep = true; if (after) { const f = after; after = null; setTimeout(f, 600); } return; }
    actV.loop = false;
    const want = src('k-' + name);
    if (!actV.src.endsWith(want)) { stage.classList.remove('acting'); actV.src = want; }
    try { actV.currentTime = 0; } catch (_) {}
    safePlay(actV);
  }
  actV.addEventListener('playing', () => stage.classList.add('acting'));
  actV.addEventListener('ended', () => {
    if (current === 'sleep') { asleep = true; stage.classList.add('sleeping'); return; } // ค้างเฟรมสุดท้าย (หลับ)
    stage.classList.remove('acting');
    setChip(t('กำลังทำงาน'));
    current = null;
    if (after) { const f = after; after = null; f(); }
  });
  actV.addEventListener('error', () => { stage.classList.remove('acting'); current = null; });

  function bop() {
    if (reduce) return;
    stage.classList.remove('k-bop'); void stage.offsetWidth; stage.classList.add('k-bop');
  }
  function burst(emojis) {
    if (reduce) return;
    const r = stage.getBoundingClientRect(), h = hero.getBoundingClientRect();
    emojis.forEach((e, i) => {
      const s = el('span', 'k-fx', e);
      s.style.setProperty('left', (r.left - h.left + r.width * (0.25 + Math.random() * 0.55)) + 'px');
      s.style.setProperty('top', (r.top - h.top + r.height * (0.1 + Math.random() * 0.3)) + 'px');
      s.style.setProperty('--dx', (Math.random() * 60 - 30) + 'px');
      s.style.setProperty('animation-delay', (i * 90) + 'ms');
      hero.appendChild(s);
      setTimeout(() => s.remove(), 1600 + i * 90);
    });
  }

  // ---------- หลับเมื่อไม่มีใครแตะนาน ๆ ----------
  const SLEEP_AFTER = 50000;
  let idleTimer = null;
  function poke() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (document.visibilityState !== 'visible' || current || asleep) return poke();
      if (hero.getBoundingClientRect().bottom < 40) return poke();
      act('sleep', { ms: 999999 });
    }, SLEEP_AFTER);
  }
  function wakeUp(then, voice) {
    asleep = false; stage.classList.remove('sleeping');
    act('wake', { then, voice });
  }
  ['scroll', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, () => { if (!asleep) poke(); }, { passive: true }));
  poke();

  // ---------- แตะตัวคุโระ ----------
  stage.setAttribute('role', 'button'); stage.setAttribute('tabindex', '0');
  stage.setAttribute('aria-label', t('แตะเพื่อเล่นกับคุโระ (กดค้างเพื่อดูคำคมประจำวัน)'));
  let lastTap = null, taps = [], pressTimer = null, longFired = false;
  function tap() {
    poke();
    if (asleep || current === 'sleep') { FX('wake', 'medium'); return wakeUp(null, true); }
    const now = Date.now();
    taps = taps.filter((t) => now - t < 2500); taps.push(now);
    if (taps.length >= 5) { taps = []; FX('spam', 'spam'); burst(['💫', '😵', '🌀']); return act('yawn', { text: rand(SPAM), voice: true }); }
    let name;
    if (Math.random() < 0.04 && party(t('เซอร์ไพรส์! คุโระโชว์พลังข้อมูล ✨'), true, 30)) name = 'grin';
    else { do { name = rand(TAP_POOL); } while (name === lastTap); }
    lastTap = name;
    if (name !== 'grin' || !document.getElementById('kparty') || $('kparty').hidden) FX(SND[name], 'tap');
    act(name, { voice: true });
    burst(rand([['✨'], ['💜'], ['❓', '💭'], ['☕'], ['⭐', '✨'], ['💪']]));
  }
  stage.addEventListener('click', () => { if (longFired) { longFired = false; return; } tap(); });
  stage.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(); } });
  // กดค้าง = คำคมประจำวัน
  const dayQuote = () => { const d = new Date(); const k = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate(); return QUOTES[k % QUOTES.length]; };
  stage.addEventListener('pointerdown', () => { longFired = false; clearTimeout(pressTimer); pressTimer = setTimeout(() => { longFired = true; poke(); FX('quote', 'medium'); if (asleep) { asleep = false; stage.classList.remove('sleeping'); } act('ponder', { text: t('💬 คำคมวันนี้: ') + dayQuote(), ms: 7000, voice: true }); }, 650); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => stage.addEventListener(ev, () => clearTimeout(pressTimer)));
  stage.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- ฉลองใหญ่ (วิดีโอพลังข้อมูล) ----------
  const pv = $('kparty'), pvV = $('kv-party'), pvT = $('kparty-text');
  let partyTimer = null;
  // เว้นระยะไม่ให้ขึ้นบ่อย (นาที) — จำเวลาล่าสุดไว้ในเครื่อง
  const K_PARTY = 'ut_party_last';
  function partyReady(min) { let last = 0; try { last = +localStorage.getItem(K_PARTY) || 0; } catch (_) {} return Date.now() - last >= min * 60000; }
  function party(text, quiet, coolMin) {
    if (!pv || !pvV) return false;
    if (coolMin && !partyReady(coolMin)) return false;
    try { localStorage.setItem(K_PARTY, String(Date.now())); } catch (_) {}
    pvT.textContent = text;
    pv.hidden = false; pv.classList.remove('show'); void pv.offsetWidth; pv.classList.add('show');
    if (!reduce) { pvV.src = src('k-party'); try { pvV.currentTime = 0; } catch (_) {} safePlay(pvV); }
    FX('party', 'party');
    if (!quiet) burst(['🎉', '✨', '🚀', '📈']);
    clearTimeout(partyTimer);
    partyTimer = setTimeout(closeParty, reduce ? 3500 : 5500);
    return true;
  }
  function closeParty() { if (!pv) return; pv.classList.remove('show'); pv.hidden = true; if (pvV) pvV.pause(); clearTimeout(partyTimer); }
  if (pv) pv.addEventListener('click', closeParty);

  // ---------- คุโระตัวเล็กมุมจอ (ตอนเลื่อนลงไปจนไม่เห็นหัวแอป) ----------
  const pop = el('div', 'k-popup'); pop.hidden = true;
  const pvid = document.createElement('video');
  pvid.muted = true; pvid.playsInline = true; pvid.setAttribute('playsinline', ''); pvid.setAttribute('muted', ''); pvid.preload = 'none';
  pvid.poster = 'img/k/k-idle.jpg?' + V;
  const ptxt = el('span');
  pop.append(pvid, ptxt); document.body.appendChild(pop);
  let popTimer = null;
  function popUp(text, happy) {
    ptxt.textContent = text;
    pop.hidden = false; pop.classList.remove('show'); void pop.offsetWidth; pop.classList.add('show');
    if (!reduce) { pvid.src = src(happy ? 'k-grin' : 'k-ponder'); safePlay(pvid); }
    clearTimeout(popTimer);
    popTimer = setTimeout(() => { pop.classList.remove('show'); pop.hidden = true; pvid.pause(); }, 2600);
  }

  // ---------- ติ๊กปิดงาน / เปิดงานใหม่ ----------
  let ticks = 0;
  document.addEventListener('ut-tick', (e) => {
    poke();
    const done = !!(e.detail && e.detail.completed);
    const heroVisible = hero.getBoundingClientRect().bottom > 40;
    if (done) {
      ticks++;
      const text = ticks % 10 === 0 ? t('ปิดไปแล้ว ') + ticks + t(' งานรอบนี้! สุดยอด 🔥') : rand(DONE);
      if (ticks % 10 === 0) party(text, false, 10);
      if (heroVisible) {
        const go = () => { act('grin', { text, voice: true }); burst(['🎉', '✨', '✓']); };
        if (asleep) wakeUp(go); else go();
      } else { popUp(text, true); speak(text); }
    } else {
      const text = rand(UNDO);
      if (heroVisible) act('ponder', { text, voice: true }); else { popUp(text, false); speak(text); }
    }
  });

  // ---------- สลับแท็บ / กดรีเฟรช ----------
  document.addEventListener('ut-tab', (e) => {
    const lines = TAB[e.detail]; if (!lines) return;
    poke(); if (asleep) return wakeUp(() => say(rand(lines)));
    say(rand(lines), 3000);
  });
  let refreshing = false;
  document.addEventListener('ut-refresh', () => {
    poke(); refreshing = true;
    if (asleep) wakeUp(() => act('think', { text: t('กำลังดึงงานล่าสุดจาก Asana…') }));
    else act('think', { text: t('กำลังดึงงานล่าสุดจาก Asana…') });
  });

  // ---------- สรุปงานหลังโหลดเสร็จ (อ่านตัวเลขบนการ์ดเท่านั้น) ----------
  const num = (id) => { const n = $(id); const v = n ? parseInt(n.textContent, 10) : NaN; return isNaN(v) ? null : v; };
  let prevOver = null, sumTimer = null, firstSummary = true;
  function summary() {
    const over = num('n-overdue'), soon = num('n-soon');
    if (over === null) return;
    let text, name;
    if (prevOver !== null && prevOver > 0 && over === 0) {
      party(t('เคลียร์งานเลยกำหนดหมดแล้ว! 🎉'), false, 2);
      text = t('ไม่มีงานเลยกำหนดแล้ว เก่งที่สุด!'); name = 'grin';
    } else if (firstSummary || refreshing) {
      if (over === 0) { text = t('ไม่มีงานเลยกำหนดเลย เยี่ยมมาก ✨') + (soon ? t(' · ใกล้กำหนด ') + soon + t(' งาน') : ''); name = 'smile'; }
      else if (over <= 3) { text = t('มีงานเลยกำหนด ') + over + t(' งาน ค่อย ๆ เคลียร์นะ'); name = 'ponder'; }
      else { text = t('งานเลยกำหนด ') + over + t(' งาน… หายใจลึก ๆ แล้วเริ่มทีละงาน'); name = 'yawn'; }
    }
    prevOver = over; firstSummary = false; refreshing = false;
    if (text && !asleep) act(name, { text, ms: 5000 });
  }
  const ov = $('n-overdue');
  if (ov) new MutationObserver(() => { clearTimeout(sumTimer); sumTimer = setTimeout(summary, 700); })
    .observe(ov, { childList: true, characterData: true, subtree: true });

  // ---------- คำทักทายตามเวลา ----------
  function greeting(name) {
    const d = new Date(), h = d.getHours(), wd = d.getDay();
    const who = name ? ' ' + name : '';
    if (wd === 1 && h < 12) return t('วันจันทร์แล้ว') + who + t(' เริ่มสัปดาห์ใหม่กัน 💪');
    if (wd === 5 && h >= 15) return t('ศุกร์บ่ายแล้ว') + who + t(' อีกนิดเดียวก็หยุด 🎉');
    if (wd === 0 || wd === 6) return t('วันหยุดยังมาเช็กงาน') + who + t(' ขยันจริง ๆ');
    if (h >= 5 && h < 11) return t('อรุณสวัสดิ์') + who + t(' ☀️ งานวันนี้รออยู่แล้ว');
    if (h >= 11 && h < 13) return t('ใกล้เที่ยงแล้ว') + who + t(' อย่าลืมกินข้าวนะ 🍜');
    if (h >= 13 && h < 17) return t('บ่ายแล้ว') + who + t(' สู้ต่ออีกนิด ☕');
    if (h >= 17 && h < 22) return t('เย็นแล้ว') + who + t(' ปิดงานให้เรียบร้อยแล้วไปพักนะ');
    return t('ดึกแล้วนะ') + who + t(' 🌙 พักผ่อนบ้างนะ');
  }
  function applyGreeting() {
    setRest(greeting(bubble.dataset.name || ''));
  }
  new MutationObserver(() => applyGreeting()).observe(bubble, { attributes: true, attributeFilter: ['data-name'] });
  applyGreeting();
  const hr = new Date().getHours();
  if (hr >= 22 || hr < 5) setTimeout(() => { if (!current) act('yawn', { text: t('ดึกแล้ว… ทำเสร็จแล้วรีบไปนอนนะ 🌙') }); }, 7000);

  // ---------- ประหยัดแบต: หยุดเล่นเมื่อออกจากแอป ----------
  document.addEventListener('visibilitychange', () => {
    if (reduce) return;
    if (document.visibilityState === 'hidden') { idleV.pause(); actV.pause(); if (synth) synth.cancel(); }
    else { safePlay(idleV); if (stage.classList.contains('acting') && !asleep) safePlay(actV); poke(); }
  });

  // ---------- โหลดคลิปล่วงหน้าเงียบ ๆ ให้แตะแล้วเล่นทันที ----------
  if (!reduce) {
    const warm = () => ['k-think', 'k-smile', 'k-yawn', 'k-ponder', 'k-grin', 'k-blink', 'k-sleep', 'k-wake'].forEach((n) => {
      const l = document.createElement('link'); l.rel = 'prefetch'; l.as = 'video'; l.href = src(n); document.head.appendChild(l);
    });
    (window.requestIdleCallback || ((f) => setTimeout(f, 2500)))(warm);
  }
})();
