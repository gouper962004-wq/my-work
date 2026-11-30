'use strict';
// =============================================================
//  คุโระ: ท่าทางเมื่อแตะตัวละคร และเมื่อติ๊กปิดงาน
// =============================================================
(() => {
  const hero = document.querySelector('.hero');
  const img = document.querySelector('.hero .kuro');
  const bubble = $('hello');
  if (!hero || !img || !bubble) return;
  let resting = bubble.textContent;

  const TAP = [
    { anim: 'k-jump', say: 'ว้าย! ตกใจหมด… ตื่นแล้ว ๆ', fx: ['❗', '💦'] },
    { anim: 'k-shake', say: 'ง่วงจัง… ขอพักอีก 5 นาทีนะ', fx: ['💤', '💤', '😪'] },
    { anim: 'k-wiggle', say: 'อย่าจิ้มสิ… กำลังเช็กงานให้อยู่', fx: ['💢', '✨'] },
    { anim: 'k-stretch', say: 'ยืดเส้นยืดสายหน่อย… ลุยงานต่อ!', fx: ['✨', '💪'] },
    { anim: 'k-spin', say: 'งานเยอะจัง… แต่เราทำได้!', fx: ['📋', '✨', '⭐'] },
    { anim: 'k-jump', say: 'สู้ ๆ นะ วันนี้ก็ทำดีแล้ว', fx: ['💜', '✨'] },
  ];
  const DONE = ['เยี่ยม! ปิดไปอีก 1 งาน ✓', 'เก่งมาก! งานลดลงแล้ว', 'อีกนิดเดียว สู้ ๆ!', 'ปิดงานได้สวย ✨', 'เย้! เคลียร์ไปอีกอัน'];
  const UNDO = 'อ้าว… เปิดงานนี้ใหม่เหรอ';
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = -1, sayTimer = null, animTimer = null, wakeTimer = null;

  const pick = (arr, avoid) => { let i; do { i = Math.floor(Math.random() * arr.length); } while (arr.length > 1 && i === avoid); return i; };

  function say(text) {
    if (!sayTimer) resting = bubble.textContent;
    bubble.textContent = text;
    bubble.classList.remove('k-pop'); void bubble.offsetWidth; bubble.classList.add('k-pop');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => { bubble.textContent = resting; sayTimer = null; }, 3500);
  }
  function play(anim) {
    if (reduce) return;
    img.classList.remove('k-jump', 'k-shake', 'k-wiggle', 'k-stretch', 'k-spin', 'k-cheer');
    void img.offsetWidth;
    img.classList.add(anim);
    clearTimeout(animTimer);
    animTimer = setTimeout(() => img.classList.remove(anim), 1100);
  }
  // ตื่น: เงยหน้า ลืมตา ตัว Z หายไปสักพัก แล้วค่อยกลับไปสัปหงกใหม่
  function wake(ms) {
    if (reduce) return;
    img.classList.remove('awake'); void img.offsetWidth; img.classList.add('awake');
    clearTimeout(wakeTimer);
    wakeTimer = setTimeout(() => img.classList.remove('awake'), ms || 3200);
  }
  function burst(emojis) {
    if (reduce) return;
    const r = img.getBoundingClientRect(), h = hero.getBoundingClientRect();
    emojis.forEach((e, i) => {
      const s = el('span', 'k-fx', e);
      const x = r.left - h.left + r.width * (0.3 + Math.random() * 0.5);
      const y = r.top - h.top + r.height * (0.15 + Math.random() * 0.3);
      s.style.setProperty('left', x + 'px'); s.style.setProperty('top', y + 'px');
      s.style.setProperty('--dx', (Math.random() * 60 - 30) + 'px');
      s.style.setProperty('animation-delay', (i * 90) + 'ms');
      hero.appendChild(s);
      setTimeout(() => s.remove(), 1600 + i * 90);
    });
  }

  // แตะที่ตัวคุโระ
  img.setAttribute('role', 'button'); img.setAttribute('tabindex', '0');
  img.setAttribute('aria-label', 'แตะเพื่อคุยกับคุโระ');
  const tap = () => { last = pick(TAP, last); const t = TAP[last]; wake(); play(t.anim); burst(t.fx); say(t.say); };
  img.addEventListener('click', tap);
  img.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(); } });

  // คุโระตัวเล็กเด้งที่มุมจอ (ตอนเลื่อนลงไปจนไม่เห็นหัวแอป)
  const pop = el('div', 'k-popup'); pop.hidden = true;
  const pimg = el('img'); pimg.src = 'img/kuro-team.png'; pimg.alt = '';
  const ptxt = el('span');
  pop.append(pimg, ptxt);
  document.body.appendChild(pop);
  let popTimer = null;
  function popUp(text, happy) {
    ptxt.textContent = text;
    pimg.src = happy ? 'img/kuro-team.png' : 'img/kuro-mine.png';
    pop.hidden = false;
    pop.classList.remove('show'); void pop.offsetWidth; pop.classList.add('show');
    clearTimeout(popTimer);
    popTimer = setTimeout(() => { pop.classList.remove('show'); pop.hidden = true; }, 2200);
  }

  // ติ๊กปิดงาน / เปิดงานใหม่
  document.addEventListener('ut-tick', (e) => {
    const done = !!(e.detail && e.detail.completed);
    const heroVisible = hero.getBoundingClientRect().bottom > 40;
    if (done) {
      const text = DONE[Math.floor(Math.random() * DONE.length)];
      if (heroVisible) { wake(4000); play('k-cheer'); burst(['🎉', '✨', '✓']); say(text); }
      else popUp(text, true);
    } else {
      if (heroVisible) { wake(); play('k-shake'); say(UNDO); }
      else popUp(UNDO, false);
    }
  });
})();
