'use strict';
// =============================================================
//  เสียงเอฟเฟกต์ + การสั่น (สร้างเสียงในแอปเอง ไม่ต้องโหลดไฟล์)
//  เปิด/ปิดได้ใน ⚙  ·  เล่นเฉพาะตอนผู้ใช้กดเท่านั้น
// =============================================================
(() => {
  const K_SOUND = 'ut_sound', K_HAPTIC = 'ut_haptic';
  const on = (k) => { try { return localStorage.getItem(k) !== '0'; } catch (_) { return true; } };
  const setOn = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch (_) {} };

  // iPhone: ให้เสียงเงียบตามสวิตช์ปิดเสียงของเครื่อง
  try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (_) {}

  let ctx = null, master = null;
  function audio() {
    if (!on(K_SOUND)) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) { ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination); }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  ['pointerdown', 'touchend', 'keydown'].forEach((ev) => window.addEventListener(ev, () => { if (on(K_SOUND)) audio(); }, { passive: true, capture: true }));

  // โน้ตหนึ่งตัว: ความถี่เริ่ม → ความถี่จบ
  function tone(f0, f1, dur, opt) {
    const c = audio(); if (!c) return;
    opt = opt || {};
    const t = c.currentTime + (opt.at || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = opt.type || 'sine';
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    if (opt.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = opt.vib; lg.gain.value = f0 * 0.06; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur); }
    const v = opt.vol || 0.18;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + Math.min(0.012, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function whoosh(dur, at) {
    const c = audio(); if (!c) return;
    const t = c.currentTime + (at || 0);
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(2600, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur);
  }
  const N = { C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5, G6: 1568, C7: 2093 };

  const SOUNDS = {
    click: () => tone(1100, 900, 0.045, { vol: 0.09 }),
    tab: () => { tone(N.E5, N.E5, 0.06, { vol: 0.1 }); tone(N.A5, N.A5, 0.08, { vol: 0.1, at: 0.05 }); },
    open: () => tone(600, 900, 0.07, { vol: 0.09, type: 'triangle' }),
    check: () => tone(520, 1040, 0.09, { vol: 0.16, type: 'triangle' }),
    uncheck: () => tone(700, 330, 0.12, { vol: 0.13, type: 'triangle' }),
    done: () => { [N.C6, N.E6, N.G6].forEach((f, i) => tone(f, f, 0.22, { vol: 0.13, type: 'triangle', at: i * 0.075 })); },
    party: () => {
      [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone(f, f, 0.18, { vol: 0.14, type: 'square', at: i * 0.1 }));
      tone(N.C6, N.C6, 0.5, { vol: 0.12, type: 'triangle', at: 0.42 }); tone(N.E6, N.E6, 0.5, { vol: 0.08, type: 'triangle', at: 0.42 });
      [N.G6, N.C7, N.E6, N.C7].forEach((f, i) => tone(f, f, 0.06, { vol: 0.05, at: 0.6 + i * 0.07 }));
    },
    refresh: () => whoosh(0.35),
    // ท่าทางคุโระ
    think: () => { tone(N.C5, N.C5, 0.1, { vol: 0.12, type: 'triangle' }); tone(N.G5, 900, 0.16, { vol: 0.12, type: 'triangle', at: 0.11 }); },
    smile: () => { tone(N.E5, N.E5, 0.08, { vol: 0.12 }); tone(N.A5, N.A5, 0.12, { vol: 0.12, at: 0.08 }); },
    yawn: () => tone(520, 210, 0.7, { vol: 0.1, type: 'triangle', vib: 6 }),
    ponder: () => tone(330, 440, 0.32, { vol: 0.11, type: 'triangle', vib: 5 }),
    grin: () => { [N.G5, N.C6, N.E6].forEach((f, i) => tone(f, f, 0.07, { vol: 0.11, at: i * 0.06 })); },
    blink: () => tone(1500, 1800, 0.05, { vol: 0.08 }),
    boing: () => tone(180, 520, 0.28, { vol: 0.14, type: 'sine', vib: 14 }),
    wake: () => { tone(300, 900, 0.18, { vol: 0.13, type: 'triangle' }); tone(N.C6, N.C6, 0.08, { vol: 0.1, at: 0.17 }); },
    spam: () => tone(420, 260, 0.45, { vol: 0.12, type: 'sawtooth', vib: 16 }),
    quote: () => { [N.C6, N.G6, N.E6].forEach((f, i) => tone(f, f, 0.35, { vol: 0.06, at: i * 0.12 })); },
  };

  // ---------- การสั่น ----------
  const PATTERNS = { light: 8, tap: 14, medium: 22, success: [16, 40, 28], undo: [10, 30, 10], party: [30, 50, 30, 50, 70], spam: [10, 25, 10, 25, 10, 25, 30] };
  let iosSw = null;
  function iosTick() {
    // iPhone (iOS 18+) ไม่มี navigator.vibrate แต่สวิตช์ของระบบสั่นได้
    if (!iosSw) {
      iosSw = document.createElement('label');
      iosSw.setAttribute('aria-hidden', 'true');
      iosSw.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;opacity:0;overflow:hidden;pointer-events:none';
      const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
      iosSw.appendChild(i); document.body.appendChild(iosSw);
    }
    iosSw.click();
  }
  function buzz(kind) {
    if (!on(K_HAPTIC)) return;
    const p = PATTERNS[kind] || PATTERNS.tap;
    if (navigator.vibrate) { try { navigator.vibrate(p); } catch (_) {} return; }
    if (/iP(hone|ad|od)/.test(navigator.userAgent)) {
      iosTick();
      if (Array.isArray(p)) for (let i = 2; i < p.length; i += 2) setTimeout(iosTick, p.slice(0, i).reduce((a, b) => a + b, 0));
    }
  }

  function fx(sound, haptic) {
    try { if (sound && SOUNDS[sound]) SOUNDS[sound](); } catch (_) {}
    if (haptic) buzz(haptic);
  }
  window.UTFX = { fx, buzz, sound: (n) => fx(n), on, setOn, K_SOUND, K_HAPTIC };

  // ---------- เสียงปุ่มทั่วไปทั้งแอป ----------
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (!t || !t.closest || (iosSw && iosSw.contains(t))) return;
    if (t.closest('#kstage, #kparty, input.ck, .k-fx')) return;            // คุโระ / ติ๊กงาน มีเสียงของตัวเอง
    if (t.closest('.tab')) return fx('tab', 'light');
    if (t.closest('#btn-refresh')) return fx('refresh', 'tap');
    if (t.closest('summary')) return fx('open', 'light');
    if (t.closest('button, a.btn, .iconbtn, .totop, .tile, label.btn')) return fx('click', 'light');
  }, true);
  // ติ๊กถูก = เสียงทันที, บันทึกใน Asana สำเร็จ = เสียงฉลอง
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t && t.matches && t.matches('input.ck')) fx(t.checked ? 'check' : 'uncheck', t.checked ? 'tap' : 'light');
  }, true);
  document.addEventListener('ut-tick', (e) => {
    if (e.detail && e.detail.completed) fx('done', 'success'); else buzz('undo');
  });

  // ---------- สวิตช์ใน ⚙ ----------
  const sw = (id, key) => {
    const box = document.getElementById(id); if (!box) return;
    box.checked = on(key);
    box.addEventListener('change', () => {
      setOn(key, box.checked);
      if (box.checked) { if (key === K_SOUND) fx('done'); else buzz('success'); }
    });
  };
  sw('in-sound', K_SOUND); sw('in-haptic', K_HAPTIC);
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent);
  const hn = document.getElementById('haptic-note');
  if (hn && ios) hn.hidden = false;
})();
