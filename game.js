'use strict';
// =============================================================
//  มินิเกม "คุโระเก็บงาน" — เล่นได้แม้ไม่มีเน็ต (ไฟล์เก็บไว้ในเครื่อง)
//  ไม่แตะข้อมูลงานใด ๆ  ·  เก็บแค่คะแนนสูงสุดไว้ในเครื่อง
// =============================================================
(() => {
  const K_BEST = 'ut_game_best';
  const root = $('game'), cv = $('game-cv'), panel = $('game-panel');
  const openBtn = $('btn-game');
  if (!root || !cv || !openBtn) return;
  const ctx = cv.getContext('2d');
  const FX = (s, h) => { if (window.UTFX) window.UTFX.fx(s, h); };
  const BUZZ = (h) => { if (window.UTFX) window.UTFX.buzz(h); };
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const getBest = () => { try { return +localStorage.getItem(K_BEST) || 0; } catch (_) { return 0; } };
  const setBest = (v) => { try { localStorage.setItem(K_BEST, String(v)); } catch (_) {} };

  // ---------- รูปคุโระ ----------
  const img = (s) => { const i = new Image(); i.src = s; return i; };
  const SPR = { normal: img('img/kuro-mine.png'), happy: img('img/kuro-team.png'), hurt: img('img/kuro-working.png') };

  // ---------- ของที่ตกลงมา ----------
  const ITEMS = [
    { e: '📄', w: 40, pts: 1, good: true },
    { e: '📋', w: 14, pts: 1, good: true },
    { e: '✅', w: 16, pts: 2, good: true },
    { e: '⭐', w: 3, pts: 5, good: true, star: true },
    { e: '☕', w: 5, pts: 0, good: true, coffee: true },
    { e: '💜', w: 2, pts: 0, good: true, heart: true },
    { e: '🐛', w: 13, bad: true, why: t('โดนบั๊ก!') },
    { e: '🔥', w: 11, bad: true, why: t('งานไฟลนก้น!') },
    { e: '⏰', w: 6, bad: true, why: t('เลยกำหนด!') },
  ];
  const TOTAL_W = ITEMS.reduce((a, b) => a + b.w, 0);
  const pickItem = () => { let r = Math.random() * TOTAL_W; for (const it of ITEMS) { if ((r -= it.w) < 0) return it; } return ITEMS[0]; };

  const LINES = {
    start: [t('ลุย! เก็บงานให้หมด 💪'), t('ระวังบั๊กนะ!'), t('พร้อมแล้วไปกัน')],
    combo: [t('คอมโบ! ×2 🔥'), t('มือไวมาก!'), t('ไม่พลาดเลย!')],
    milestone: [t('เก่งมาก!'), t('งานลดลงเรื่อย ๆ'), t('สุดยอด! ไปต่อ'), t('นี่สิตัวจริง ✨')],
    hurt: [t('โอ๊ย!'), t('เจ็บนะ…'), t('ระวังหน่อย!')],
    coffee: [t('กาแฟ! เวลาช้าลง ☕')],
    star: [t('⭐ ดาวพลัง! ล้างของไม่ดีทั้งหมด')],
    heart: [t('ได้หัวใจเพิ่ม 💜')],
  };
  const rand = (a) => a[Math.floor(Math.random() * a.length)];

  // ---------- สถานะเกม ----------
  let W = 0, H = 0, dpr = 1, raf = 0, last = 0, running = false, paused = false;
  let S = null;
  function resize() {
    const r = cv.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (S) { S.py = H - S.ph - 30; S.px = Math.min(Math.max(S.px, S.pw / 2), W - S.pw / 2); }
  }
  function fresh() {
    const pw = Math.min(110, W * 0.26), ph = pw * 0.92;
    return {
      score: 0, lives: 3, combo: 0, t: 0, spawnIn: 0.6, items: [], floats: [], parts: [],
      px: W / 2, tx: W / 2, pw, ph, py: H - ph - 30, mood: 'normal', moodT: 0, shake: 0,
      slow: 0, said: '', saidT: 0, nextMile: 25,
    };
  }
  const say = (t) => { S.said = t; S.saidT = 2.2; };

  // ---------- ปุ่มและหน้าจอ ----------
  const scoreEl = $('game-score'), livesEl = $('game-lives'), bestEl = $('game-best');
  function hud() {
    scoreEl.textContent = S ? S.score : 0;
    livesEl.textContent = S ? '💜'.repeat(S.lives) + '🖤'.repeat(Math.max(0, 3 - S.lives)) : '💜💜💜';
    bestEl.textContent = getBest();
  }
  function showPanel(kind) {
    const best = getBest();
    panel.hidden = false;
    panel.replaceChildren();
    const k = el('img', 'gp-kuro'); k.alt = ''; k.src = kind === 'over' ? 'img/kuro-working.png' : 'img/kuro-team.png';
    panel.appendChild(k);
    if (kind === 'start') {
      panel.append(el('h2', '', t('คุโระเก็บงาน')),
        el('p', 'gp-how', t('ลากนิ้วซ้าย-ขวาให้คุโระรับงานที่ตกลงมา')),
        el('p', 'gp-legend', t('📄📋 +1 · ✅ +2 · ⭐ +5 ล้างของไม่ดี · ☕ เวลาช้าลง · 💜 หัวใจ')),
        el('p', 'gp-legend bad', t('หลบ 🐛 บั๊ก · 🔥 งานไฟลนก้น · ⏰ เลยกำหนด')),
        el('p', 'gp-best', t('คะแนนสูงสุด: ') + best));
    } else if (kind === 'pause') {
      panel.append(el('h2', '', t('พักเกม')), el('p', 'gp-how', t('คะแนนตอนนี้ ') + S.score));
    } else {
      const nb = S.score > 0 && S.score >= best && S.newBest;
      panel.append(el('h2', '', nb ? t('🎉 สถิติใหม่!') : t('จบเกม')),
        el('p', 'gp-score', S.score + t(' คะแนน')),
        el('p', 'gp-best', t('คะแนนสูงสุด: ') + best),
        el('p', 'gp-how', overLine(S.score)));
    }
    const row = el('div', 'row gp-row');
    const go = el('button', 'btn', kind === 'pause' ? t('เล่นต่อ') : kind === 'over' ? t('เล่นอีกครั้ง') : t('เริ่มเล่น'));
    go.type = 'button';
    go.addEventListener('click', (e) => { e.stopPropagation(); kind === 'pause' ? resume() : start(); });
    const quit = el('button', 'btn ghost', t('ออก')); quit.type = 'button';
    quit.addEventListener('click', (e) => { e.stopPropagation(); close(); });
    row.append(go, quit); panel.appendChild(row);
    setTimeout(() => go.focus(), 50);
  }
  function overLine(s) {
    if (s >= 200) return t('ระดับหัวหน้าทีมเลยนะเนี่ย 👑');
    if (s >= 100) return t('เก่งมาก! งานไม่มีค้างแน่นอน');
    if (s >= 50) return t('ดีเลย! อีกนิดก็ทะลุร้อย');
    if (s >= 20) return t('กำลังมาแรง ลองอีกรอบ!');
    return t('อุ่นเครื่องก่อน รอบหน้าเอาใหม่ 💪');
  }

  // ---------- เริ่ม / หยุด ----------
  function start() {
    resize(); S = fresh(); panel.hidden = true; running = true; paused = false;
    say(rand(LINES.start)); hud(); FX('wake', 'tap');
    if (window.UT_kuroClip) window.UT_kuroClip('bouken');
    last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }
  function pause() { if (!running || paused) return; paused = true; showPanel('pause'); }
  function resume() { if (!running) return; paused = false; panel.hidden = true; last = performance.now(); raf = requestAnimationFrame(loop); }
  function gameOver() {
    running = false;
    const best = getBest();
    S.newBest = S.score > best;
    if (S.newBest) { setBest(S.score); FX('party', 'party'); if (window.UT_kuroClip) window.UT_kuroClip('waku'); } else { FX('yawn', 'undo'); }
    hud(); draw(); showPanel('over');
  }

  let opened = false;
  function open() {
    if (opened) return; opened = true;
    root.hidden = false; document.documentElement.classList.add('game-open');
    try { history.pushState({ utGame: 1 }, ''); } catch (_) {}
    resize(); S = null; hud(); drawIdle(); showPanel('start');
    FX('open', 'tap');
  }
  function close(fromPop) {
    if (!opened) return; opened = false;
    running = false; cancelAnimationFrame(raf);
    root.hidden = true; document.documentElement.classList.remove('game-open');
    if (!fromPop) { try { if (history.state && history.state.utGame) history.back(); } catch (_) {} }
  }
  window.addEventListener('popstate', () => { if (opened) close(true); });
  openBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  openBtn.addEventListener('click', (e) => { e.stopPropagation(); open(); });
  $('game-x').addEventListener('click', () => close());
  $('game-pause').addEventListener('click', () => { if (running && !paused) { FX('click', 'light'); pause(); } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') pause(); });
  window.addEventListener('resize', () => { if (opened) { resize(); if (!running) drawIdle(); } });

  // ---------- บังคับคุโระ ----------
  const setTarget = (clientX) => { if (!S) return; const r = cv.getBoundingClientRect(); S.tx = Math.min(Math.max(clientX - r.left, S.pw / 2), W - S.pw / 2); };
  cv.addEventListener('pointerdown', (e) => { setTarget(e.clientX); try { cv.setPointerCapture(e.pointerId); } catch (_) {} });
  cv.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) { setTarget(e.clientX); return; } setTarget(e.clientX); });
  const keys = {};
  window.addEventListener('keydown', (e) => {
    if (!opened) return;
    if (e.key === 'Escape') { running && !paused ? pause() : close(); return; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { keys[e.key] = true; e.preventDefault(); }
    if ((e.key === ' ' || e.key === 'Enter') && !running && document.activeElement === document.body) start();
  });
  window.addEventListener('keyup', (e) => { keys[e.key] = false; });

  // ---------- วนเกม ----------
  function loop(now) {
    if (!running || paused) return;
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    update(dt); draw();
    raf = requestAnimationFrame(loop);
  }
  function update(dt) {
    S.t += dt;
    const slowF = S.slow > 0 ? 0.5 : 1;
    if (S.slow > 0) S.slow -= dt;
    if (keys.ArrowLeft) S.tx = Math.max(S.pw / 2, S.tx - 520 * dt);
    if (keys.ArrowRight) S.tx = Math.min(W - S.pw / 2, S.tx + 520 * dt);
    S.px += (S.tx - S.px) * Math.min(1, dt * 16);
    if (S.moodT > 0 && (S.moodT -= dt) <= 0) S.mood = 'normal';
    if (S.saidT > 0) S.saidT -= dt;
    if (S.shake > 0) S.shake -= dt;

    // ยิ่งเล่นนาน ยิ่งเร็ว
    const lvl = 1 + S.t / 25 + S.score / 120;
    S.spawnIn -= dt * slowF;
    if (S.spawnIn <= 0) {
      const it = pickItem();
      const size = Math.max(30, Math.min(44, W * 0.1));
      S.items.push({ it, x: size / 2 + Math.random() * (W - size), y: -size, size, vy: H * (0.28 + Math.random() * 0.1) * Math.min(lvl, 3.2), rot: (Math.random() - 0.5) * 0.6, wob: Math.random() * 6 });
      S.spawnIn = Math.max(0.28, 0.85 / Math.sqrt(lvl)) * (0.7 + Math.random() * 0.6);
    }
    const top = S.py + S.ph * 0.18, left = S.px - S.pw * 0.42, right = S.px + S.pw * 0.42;
    for (let i = S.items.length - 1; i >= 0; i--) {
      const o = S.items[i];
      o.y += o.vy * dt * slowF; o.wob += dt * 3;
      const cx = o.x + Math.sin(o.wob) * 6;
      if (o.y + o.size * 0.35 >= top && o.y - o.size * 0.35 <= S.py + S.ph * 0.6 && cx >= left && cx <= right) {
        catchItem(o, cx); S.items.splice(i, 1); if (!running) return; continue;
      }
      if (o.y - o.size > H) { S.items.splice(i, 1); if (o.it.good && !o.it.coffee && !o.it.heart) S.combo = 0; }
    }
    for (let i = S.floats.length - 1; i >= 0; i--) { const f = S.floats[i]; f.y -= 40 * dt; f.a -= dt * 1.1; if (f.a <= 0) S.floats.splice(i, 1); }
    for (let i = S.parts.length - 1; i >= 0; i--) { const p = S.parts[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 600 * dt; p.a -= dt * 1.6; if (p.a <= 0) S.parts.splice(i, 1); }
  }
  function float(x, y, text, color) { S.floats.push({ x, y, text, color, a: 1 }); }
  function sparks(x, y, color, n) { if (reduce) return; for (let i = 0; i < n; i++) S.parts.push({ x, y, vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 280, a: 1, color }); }
  function catchItem(o, x) {
    if (!running) return;
    const it = o.it;
    if (it.bad) {
      S.lives--; S.combo = 0; S.mood = 'hurt'; S.moodT = 0.7; S.shake = 0.35;
      float(x, S.py, it.why, '#ff6f91'); sparks(x, S.py + 10, '#ff6f91', 10);
      say(rand(LINES.hurt)); FX('uncheck', 'undo'); hud();
      if (S.lives <= 0) gameOver();
      return;
    }
    if (it.coffee) { S.slow = 5; float(x, S.py, t('ช้าลง ☕'), '#ffc56b'); say(rand(LINES.coffee)); FX('smile', 'tap'); S.mood = 'happy'; S.moodT = 0.5; return; }
    if (it.heart) { S.lives = Math.min(5, S.lives + 1); float(x, S.py, '+💜', '#9b7bff'); say(rand(LINES.heart)); FX('grin', 'success'); hud(); return; }
    S.combo++;
    const mult = S.combo >= 10 ? 2 : 1;
    const pts = it.pts * mult;
    S.score += pts;
    if (it.star) {
      const n = S.items.filter((q) => q.it.bad).length;
      S.items.forEach((q) => { if (q.it.bad) sparks(q.x, q.y, '#ffd75e', 8); });
      S.items = S.items.filter((q) => !q.it.bad);
      say(rand(LINES.star) + (n ? ' (' + n + ')' : '')); FX('done', 'success');
    } else FX(S.combo % 5 === 0 ? 'grin' : 'check', 'light');
    if (S.combo === 10) say(rand(LINES.combo));
    float(x, S.py, '+' + pts, mult > 1 ? '#ffd75e' : '#5fe3a8'); sparks(x, S.py + 10, mult > 1 ? '#ffd75e' : '#5fe3a8', 6);
    S.mood = 'happy'; S.moodT = 0.35;
    if (S.score >= S.nextMile) { S.nextMile += 25; say(rand(LINES.milestone) + ' ' + S.score + '!'); FX('done', 'success'); }
    hud();
  }

  // ---------- วาด ----------
  const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  function bg() {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#12132a'); g.addColorStop(1, '#0b0c16');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(155,123,255,.06)';
    for (let x = 20; x < W; x += 40) ctx.fillRect(x, 0, 1, H);
    ctx.fillStyle = '#1d1e35'; ctx.fillRect(0, H - 10, W, 10);
  }
  function drawKuro() {
    const s = SPR[S.mood] && SPR[S.mood].complete ? SPR[S.mood] : SPR.normal;
    let x = S.px - S.pw / 2, y = S.py;
    if (S.shake > 0) x += Math.sin(S.shake * 60) * 5;
    const bob = S.mood === 'happy' ? -6 : Math.sin(S.t * 6) * 1.5;
    if (s.complete && s.naturalWidth) {
      const h = S.pw * s.naturalHeight / s.naturalWidth;
      ctx.save();
      if (S.mood === 'hurt') ctx.globalAlpha = 0.6 + 0.4 * Math.abs(Math.sin(S.t * 30));
      ctx.drawImage(s, x, y + S.ph - h + bob, S.pw, h);
      ctx.restore();
    }
    if (S.slow > 0) { ctx.font = '18px ' + EMOJI; ctx.textAlign = 'center'; ctx.fillText('☕', S.px + S.pw * 0.45, S.py + 6); }
  }
  function bubble(text) {
    ctx.font = '600 14px system-ui,-apple-system,"Noto Sans Thai","Noto Sans Lao","Lao Sangam MN",sans-serif';
    const w = Math.min(W - 24, ctx.measureText(text).width + 24), h = 30;
    let x = Math.min(Math.max(S.px - w / 2, 12), W - w - 12), y = S.py - h - 14;
    ctx.globalAlpha = Math.min(1, S.saidT * 2);
    ctx.fillStyle = '#1d1e35'; ctx.strokeStyle = '#34356a'; ctx.lineWidth = 1;
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, 14); else ctx.rect(x, y, w, h); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ecebf7'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x + w / 2, y + h / 2, w - 16);
    ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
  }
  function draw() {
    if (!S) return;
    bg();
    if (S.slow > 0) { ctx.fillStyle = 'rgba(255,197,107,.05)'; ctx.fillRect(0, 0, W, H); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const o of S.items) {
      ctx.save(); ctx.translate(o.x + Math.sin(o.wob) * 6, o.y); ctx.rotate(Math.sin(o.wob) * o.rot);
      if (o.it.bad) { ctx.shadowColor = 'rgba(255,111,145,.6)'; ctx.shadowBlur = 12; }
      else if (o.it.star) { ctx.shadowColor = 'rgba(255,215,94,.8)'; ctx.shadowBlur = 16; }
      ctx.font = Math.round(o.size) + 'px ' + EMOJI; ctx.fillText(o.it.e, 0, 0);
      ctx.restore();
    }
    for (const p of S.parts) { ctx.globalAlpha = Math.max(0, p.a); ctx.fillStyle = p.color; ctx.fillRect(p.x - 2, p.y - 2, 4, 4); }
    ctx.globalAlpha = 1;
    drawKuro();
    for (const f of S.floats) {
      ctx.globalAlpha = Math.max(0, f.a); ctx.fillStyle = f.color;
      ctx.font = '700 18px system-ui,-apple-system,"Noto Sans Thai","Noto Sans Lao","Lao Sangam MN",sans-serif'; ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    if (S.combo >= 5) {
      ctx.font = '700 13px system-ui,-apple-system,sans-serif'; ctx.fillStyle = S.combo >= 10 ? '#ffd75e' : '#9b7bff';
      ctx.textAlign = 'left'; ctx.fillText('คอมโบ ' + S.combo + (S.combo >= 10 ? ' ×2' : ''), 12, 18); ctx.textAlign = 'center';
    }
    if (S.saidT > 0 && S.said) bubble(S.said);
    ctx.textBaseline = 'alphabetic';
  }
  function drawIdle() {
    S = S || fresh(); bg();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ['📄', '✅', '🐛', '📋', '⭐', '🔥', '☕'].forEach((e, i) => {
      ctx.globalAlpha = 0.18; ctx.font = '34px ' + EMOJI;
      ctx.fillText(e, (W / 8) * (i + 1), 60 + ((i * 97) % Math.max(120, H * 0.35)));
    });
    ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
  }

  // ---------- ชวนเล่นตอนไม่มีเน็ต ----------
  function offlineHint() {
    openBtn.classList.add('pulse');
    const b = $('hello');
    if (b) b.textContent = t('ไม่มีเน็ตอยู่… เล่นเกมรอกับคุโระไหม? 🎮');
  }
  window.addEventListener('offline', offlineHint);
  window.addEventListener('online', () => openBtn.classList.remove('pulse'));
  if (navigator.onLine === false) setTimeout(offlineHint, 1200);
})();
