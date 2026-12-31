'use strict';
const $ = id => document.getElementById(id);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// text/plain keeps this a "simple" request, which Apps Script needs (it cannot answer a CORS preflight).
async function callApi(payload) {
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch(window.WISHES_API, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload), signal: ctrl.signal
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } finally { clearTimeout(timer); }
}

/* ---------- opening page ---------- */
const video = $('heroVideo'), motion = $('motion');
if (video && motion) {
  const loopSource = document.querySelector('#opening .media source'), poster = loopSource.srcset;
  let paused = reducedMotion, useLoop = false;
  const show = () => {
    motion.textContent = paused ? '▶' : 'Ⅱ';
    motion.setAttribute('aria-label', paused ? 'הפעלת הסרטון' : 'השהיית הסרטון');
  };
  const play = () => {
    if (paused) return;
    if (useLoop) { loopSource.srcset = 'assets/suites-loop.webp'; return; }
    video.muted = true;
    const p = video.play();
    // Phones in battery-saving mode refuse to autoplay video, but still play an animated image.
    if (p) p.catch(err => {
      if (err.name !== 'NotAllowedError' || paused) return;
      if (innerWidth < innerHeight) { useLoop = true; video.hidden = true; play(); }
      else addEventListener('pointerup', () => video.play().catch(() => {}), { once: true });
    });
  };
  const pause = () => { video.pause(); if (useLoop) loopSource.srcset = poster; };
  if (paused) { video.autoplay = false; video.pause(); }
  show(); play();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) play(); });
  addEventListener('pageshow', e => { if (e.persisted) play(); });
  motion.addEventListener('click', () => { paused = !paused; if (paused) pause(); else play(); show(); });
}

/* ---------- writing page ---------- */
const form = $('wishForm');
if (form) {
  const wish = $('wishText'), email = $('email'), phone = $('phone'), err = $('formError'), btn = $('sealWish');
  const typos = { 'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gnail.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.co.il': 'gmail.com', 'hotmial.com': 'hotmail.com', 'hotmail.con': 'hotmail.com', 'yaho.com': 'yahoo.com', 'walla.co.i': 'walla.co.il', 'walla.com': 'walla.co.il' };
  // Same id on a retry, so a lost response never stores the wish twice.
  const submissionId = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
  const openPolicy = () => { if (location.hash === '#privacy') { $('privacy').open = true; $('privacy').scrollIntoView(); } };
  addEventListener('hashchange', openPolicy); openPolicy();
  const count = () => { $('count').textContent = wish.value.length; };
  wish.addEventListener('input', () => { count(); err.textContent = ''; });
  count();

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const fail = (msg, el) => { err.textContent = msg; if (el) el.focus(); };
    err.textContent = '';
    const address = email.value.trim(), domain = address.split('@').pop().toLowerCase();
    if (!wish.value.trim()) return fail('כתבו משאלה לפני ששולחים.', wish);
    if (phone.value.trim() && !/^(\+?972|0)5\d{8}$/.test(phone.value.replace(/[\s\-()]/g, ''))) return fail('בדקו את מספר הטלפון שהקלדתם.', phone);
    if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[a-z]{2,}$/i.test(address)) return fail('בדקו את כתובת האימייל שהקלדתם.', email);
    if (typos[domain]) return fail('כתבתם ' + domain + '. אולי התכוונתם ל־' + typos[domain] + '?', email);
    if (!$('consent').checked) return fail('יש לסמן את האישור לשליחת המשאלה.', $('consent'));

    btn.disabled = true; $('sealLabel').textContent = 'שומרים את המשאלה...';
    try {
      const r = await callApi({
        action: 'submit', id: submissionId, wish: wish.value.trim(), name: $('firstName').value.trim(),
        phone: phone.value.trim(), email: address, consent: true, website: $('website').value
      });
      if (!r.ok) return fail(r.message || 'לא הצלחנו לשמור. נסו שוב.');
      $('sentTo').textContent = address;
      form.reset(); $('writingForm').hidden = true; $('confirmation').hidden = false;
      $('confirmation').scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
    } catch (_) {
      fail('המשאלה עוד לא נשמרה. בדקו את החיבור לאינטרנט ולחצו שוב.');
    } finally {
      btn.disabled = false; $('sealLabel').textContent = 'לבקש משאלה';
    }
  });
}

/* ---------- opening the wish ---------- */
const openBtn = $('openLetter');
if (openBtn) {
  const state = (title, text) => { $('revealTitle').textContent = title; $('revealText').textContent = text; openBtn.hidden = true; };
  const showEnvelope = () => {
    $('beforeReveal').hidden = false;
    ['afterReveal', 'closeLetter', 'returnInvite'].forEach(id => { $(id).hidden = true; });
    $('revealEnvelope').classList.remove('open'); openBtn.disabled = false;
  };
  openBtn.addEventListener('click', () => {
    openBtn.disabled = true; $('revealEnvelope').classList.add('open');
    setTimeout(() => {
      $('beforeReveal').hidden = true;
      ['afterReveal', 'closeLetter', 'returnInvite'].forEach(id => { $(id).hidden = false; });
      $('afterReveal').scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
    }, reducedMotion ? 0 : 520);
  });
  $('closeLetter').addEventListener('click', showEnvelope);

  // The personal key travels after '#', so it never reaches the hosting server's logs.
  const key = location.hash.slice(1);
  if (!key) state('המשאלה שלכם שמורה.', 'כדי לפתוח אותה, היכנסו דרך הקישור האישי שנשלח אליכם באימייל.');
  else callApi({ action: 'open', key }).then(r => {
    if (r.ok) {
      $('wishContent').textContent = r.wish;
      $('letterName').textContent = r.name ? r.name + ', מכתב לעצמי.' : 'מכתב לעצמי.';
      $('letterDate').textContent = r.date;
      openBtn.disabled = false;
    } else if (r.code === 'early') state('עוד קצת סבלנות.', 'המשאלה שלכם שמורה. נפתח אותה יחד רגע לפני השנה החדשה.');
    else state('לא מצאנו את המשאלה.', 'ייתכן שהקישור לא הועתק במלואו, או שהמשאלה כבר נמחקה לפי מדיניות הפרטיות.');
  }).catch(() => state('לא הצלחנו לטעון את המשאלה.', 'בדקו את החיבור לאינטרנט ורעננו את הדף.'));
}
