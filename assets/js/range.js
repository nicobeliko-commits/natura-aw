/* ── _kit.js ── */
/* NATURA range kit (5 Dec 2026): shared helpers for the sections between the experience cards and the closing film.
   Plain JS, no dependency. Every section script is its own IIFE and reads window.NX.
   Rules: scroll-driven motion always runs (also with Reduce Motion on); only autonomous motion (loops, timers, autoplaying
   decoration) stops when NX.rm is true. Nothing here may throw on a page that lacks a section. */
(function (w, d) {
  'use strict';
  if (w.NX) return;
  var rmq = w.matchMedia('(prefers-reduced-motion: reduce)');
  var fineq = w.matchMedia('(hover: hover) and (pointer: fine)');
  var NX = (w.NX = {
    rm: rmq.matches,
    fine: fineq.matches,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    // 0..1 inside [a,b] of p, clamped: the slice of a stage that one beat owns
    seg: function (p, a, b) { return p <= a ? 0 : p >= b ? 1 : (p - a) / (b - a); },
    easeOut: function (t) { return 1 - Math.pow(1 - t, 3); },
    easeInOut: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    $: function (s, r) { return (r || d).querySelector(s); },
    $$: function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); }
  });
  var on = function (m, f) { if (m.addEventListener) m.addEventListener('change', f); else if (m.addListener) m.addListener(f); };
  on(rmq, function () { NX.rm = rmq.matches; });
  on(fineq, function () { NX.fine = fineq.matches; });

  /* one scroll frame for everybody: read in the callbacks, write in the same frame, never more than once per refresh */
  var subs = [], queued = false;
  function frame() { queued = false; var y = w.scrollY || w.pageYOffset, vh = w.innerHeight; for (var i = 0; i < subs.length; i++) subs[i](y, vh); }
  function ask() { if (!queued) { queued = true; w.requestAnimationFrame(frame); } }
  w.addEventListener('scroll', ask, { passive: true });
  w.addEventListener('resize', ask, { passive: true });
  w.addEventListener('orientationchange', ask, { passive: true });
  w.addEventListener('load', ask);
  NX.onScroll = function (fn) { subs.push(fn); ask(); return fn; };
  NX.refresh = ask;

  /* A tall section with a sticky stage inside (CSS does the pinning): fn(p, el) with p = 0 when the section's top reaches
     the top of the screen and 1 when its bottom reaches the bottom. Called only while the section is near the screen. */
  NX.progress = function (el, fn) {
    if (!el) return;
    var last = -1;
    NX.onScroll(function (y, vh) {
      var r = el.getBoundingClientRect();
      if (r.bottom < -vh || r.top > 2 * vh) return;
      var run = Math.max(1, r.height - vh);
      var p = NX.clamp(-r.top / run, 0, 1);
      if (p !== last) { last = p; fn(p, el); }
    });
  };

  /* How far an element has travelled through the screen: 0 when its top meets the bottom edge, 1 when its bottom leaves the top. */
  NX.through = function (el, fn) {
    if (!el) return;
    NX.onScroll(function (y, vh) {
      var r = el.getBoundingClientRect();
      if (r.bottom < -vh * 0.5 || r.top > vh * 1.5) return;
      fn(NX.clamp((vh - r.top) / (vh + r.height), 0, 1), el);
    });
  };

  /* Reveal once, one screen ahead of arrival, so nothing is seen half drawn (a draw-in from empty reads as "not loaded"). */
  NX.inView = function (els, fn, margin) {
    els = els && els.length !== undefined ? Array.prototype.slice.call(els) : els ? [els] : [];
    if (!els.length) return;
    if (!('IntersectionObserver' in w)) { els.forEach(function (e) { fn(e); }); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); fn(e.target); } });
    }, { rootMargin: margin || '0px 0px -8% 0px', threshold: 0.01 });
    els.forEach(function (e) { io.observe(e); });
  };
  /* On screen / off screen, both ways (films play only while visible). */
  NX.watch = function (el, fn, margin) {
    if (!el || !('IntersectionObserver' in w)) { if (el) fn(true, el); return; }
    new IntersectionObserver(function (es) { es.forEach(function (e) { fn(e.isIntersecting, e.target); }); }, { rootMargin: margin || '0px', threshold: 0.01 }).observe(el);
  };

  /* Touch twin of a hover: among els, the one whose centre is nearest the middle of the screen is "active".
     fn(activeEl, index) fires when it changes. Desktop hovers stay as they are; call this only when !NX.fine. */
  NX.centrePose = function (els, fn, band) {
    els = Array.prototype.slice.call(els || []);
    if (!els.length) return;
    var cur = -1;
    NX.onScroll(function (y, vh) {
      var mid = vh * (band || 0.5), best = -1, bd = 1e9;
      for (var i = 0; i < els.length; i++) {
        var r = els[i].getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) continue;
        var dd = Math.abs((r.top + r.bottom) / 2 - mid);
        if (dd < bd) { bd = dd; best = i; }
      }
      if (best !== cur) { cur = best; fn(best < 0 ? null : els[best], best); }
    });
  };

  /* A figure counts to its value: each digit is a column that turns from data-nx-from (or zero) to the real digit, once,
     as the figure enters the screen (1.4 s, columns in turn), so it always comes to rest on the real value wherever the
     scroll stops. It also runs with Reduce Motion on: Nico's iPhone has it on and his rule is that figures never sit
     static (a short count, no travel across the screen). The ten digits of a column are CSS content (::before), so the
     page text stays the figure itself. Without JS the plain figure shows. */
  NX.roll = function (el) {
    if (!el || el.dataset.nxRolled) return;
    el.dataset.nxRolled = '1';
    var txt = el.textContent.trim(), to = txt.replace(/\D/g, '');
    if (!to) return;
    var from = (el.getAttribute('data-nx-from') || '').replace(/\D/g, '');
    while (from.length < to.length) from = '0' + from;
    from = from.slice(-to.length);
    el.setAttribute('aria-label', txt);
    var html = '', di = 0;
    for (var i = 0; i < txt.length; i++) {
      var ch = txt[i];
      if (/\d/.test(ch)) { html += '<span class="nx-roll__d" aria-hidden="true"><span class="nx-roll__count" style="--from:' + from[di] + ';--to:' + ch + ';--i:' + di + '"></span></span>'; di++; }
      else html += '<span aria-hidden="true">' + ch.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</span>';
    }
    el.classList.add('nx-roll');
    el.innerHTML = html;
    NX.inView(el, function () { w.requestAnimationFrame(function () { w.requestAnimationFrame(function () { el.classList.add('is-on'); }); }); }, '0px 0px -10% 0px');
  };

  /* Buttons lean a little toward the pointer (fine pointers only; scroll does it on touch through CSS). */
  NX.lean = function (els, k) {
    if (!NX.fine) return;
    Array.prototype.forEach.call(els || [], function (b) {
      b.addEventListener('pointermove', function (e) {
        var r = b.getBoundingClientRect();
        b.style.transform = 'translate(' + ((e.clientX - r.left) / r.width - 0.5) * (k || 8) + 'px,' + ((e.clientY - r.top) / r.height - 0.5) * (k || 8) + 'px)';
      });
      b.addEventListener('pointerleave', function () { b.style.transform = ''; });
    });
  };

  /* shared reveals: .nx-in gets .is-in one screen ahead; figures roll when reached */
  function boot() {
    d.documentElement.classList.add('nx-js');
    NX.inView(d.querySelectorAll('.nx-in'), function (e) { e.classList.add('is-in'); }, '0px 0px 12% 0px');
    NX.$$('[data-nx-roll]').forEach(NX.roll);
    NX.lean(d.querySelectorAll('.nx [data-nx-lean]'));
    // touch twin of the pearl's hover: a range button in the middle band of the screen takes the lit pose.
    // The floating "Message Janine" pill (main.js) gives way while a range button sits in its strip, as it does over the closing CTA.
    var pearls = NX.$$('.nx .btn'), fab = d.querySelector('.wa-fab');
    if (pearls.length) NX.onScroll(function (y, vh) {
      if (NX.fine) return;
      var under = false;
      for (var i = 0; i < pearls.length; i++) {
        var r = pearls[i].getBoundingClientRect(), c = (r.top + r.bottom) / 2;
        pearls[i].classList.toggle('is-lit', r.height > 0 && c > vh * 0.3 && c < vh * 0.7);
        if (r.height > 0 && r.top < vh - 12 && r.bottom > vh - 96) under = true;
      }
      if (fab) fab.classList.toggle('nx-yield', under);
    });
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot); else boot();
})(window, document);

/* ── steps.js ── */
/* steps (#how-it-works): the doorway follows the scroll (also with Reduce Motion), the sentence words roll on tap. */
(function (w, d) {
  'use strict';
  var NX = w.NX, sec = d.querySelector('.nx-steps');
  if (!NX || !sec) return;

  /* ── the pinned doorway: acts 0-.33-.66-1; each wipe runs within .07 of its boundary ── */
  var pin = NX.$('.nx-steps__pin', sec);
  var pics = NX.$$('.nx-steps__pic', sec);
  var imgs = pics.map(function (p) { return p.querySelector('img'); });
  var items = NX.$$('.nx-steps__item', sec);
  var rail = NX.$('.nx-steps__rail i', sec);
  var bars = NX.$$('.nx-steps__bar b', sec);
  var B = [1 / 3, 2 / 3], W = 0.07, act = 0;
  NX.progress(pin, function (p) {
    var tin = [1], i;
    for (i = 0; i < B.length; i++) tin.push(NX.easeInOut(NX.seg(p, B[i] - W, B[i] + W)));
    for (i = 0; i < pics.length; i++) {
      var a = tin[i], out = i + 1 < tin.length ? tin[i + 1] : 0;
      if (i) pics[i].style.clipPath = 'inset(' + ((1 - a) * 100).toFixed(2) + '% 0 0 0)';
      if (imgs[i]) imgs[i].style.transform = 'translate3d(0,' + (-6 * out).toFixed(2) + '%,0) scale(' + (1.08 - 0.08 * a).toFixed(4) + ')';
    }
    if (rail) rail.style.transform = 'scaleY(' + p.toFixed(4) + ')';
    bars.forEach(function (b, k) { b.style.transform = 'scaleX(' + NX.seg(p, k / 3, (k + 1) / 3).toFixed(4) + ')'; });
    var n = p < B[0] ? 0 : p < B[1] ? 1 : 2;
    if (n !== act) { act = n; items.forEach(function (it, k) { it.classList.toggle('is-on', k === n); }); }
  });

  /* ── the message line: each word rolls to its next option; the WhatsApp message is the old flow's ── */
  var send = NX.$('.nx-steps__send', sec), note = NX.$('.nx-steps__note', sec), live = NX.$('[data-live]', sec);
  var sentence = NX.$('.nx-steps__sentence', sec);
  var words = NX.$$('.nx-steps__word', sec);
  var state = {};
  words.forEach(function (b) {
    var opts = [];
    try { opts = JSON.parse(b.dataset.opts); } catch (e) { /* the word stays as built */ }
    state[b.dataset.k] = { b: b, opts: opts, i: 0 };
  });
  function chars(t) {
    var s = d.createElement('span');
    s.className = 'nx-steps__wi';
    Array.prototype.forEach.call(t, function (ch, i) {
      var c = d.createElement('span'); c.style.setProperty('--c', i); c.textContent = ch; s.appendChild(c);
    });
    return s;
  }
  function update() {
    var keys = ['intention', 'place', 'party'], parts = [];
    keys.forEach(function (k) { var s = state[k]; if (s && s.opts[s.i]) parts.push(s.opts[s.i].s); });
    if (send && parts.length) {
      var text = [send.dataset.greeting].concat(parts, [send.dataset.closing]).join(' ');
      send.href = send.dataset.wa + '?text=' + encodeURIComponent(text);
    }
  }
  function say() { if (live && sentence) live.textContent = live.dataset.live + ': ' + sentence.textContent.replace(/\s+/g, ' ').trim(); }
  function roll(st) {
    if (!st.opts.length) return;
    st.i = (st.i + 1) % st.opts.length;
    var word = st.opts[st.i].w, box = st.b.querySelector('.nx-steps__w');
    var nu = chars(word);
    st.b.setAttribute('aria-label', st.b.dataset.label + ': ' + word);
    if (NX.rm) { box.textContent = ''; box.appendChild(nu); update(); say(); return; }
    NX.$$('.nx-steps__wi:not(.is-leave)', box).forEach(function (old) {
      old.classList.add('is-leave');
      w.setTimeout(function () { if (old.parentNode) old.parentNode.removeChild(old); }, 520);
    });
    nu.classList.add('is-enter');
    box.appendChild(nu);
    nu.getBoundingClientRect();
    w.requestAnimationFrame(function () { nu.classList.remove('is-enter'); });
    update();
    w.setTimeout(say, 560);
  }
  words.forEach(function (b) { b.addEventListener('click', function () { roll(state[b.dataset.k]); }); });
  if (!NX.fine) NX.centrePose(words, function (el) { words.forEach(function (b) { b.classList.toggle('is-pose', b === el); }); }, 0.55);
  update();

  if (send && note) send.addEventListener('click', function () {
    if (note.classList.contains('is-done')) return;
    note.querySelector('span').textContent = note.dataset.reward;
    note.classList.add('is-done');
  });
})(window, document);

/* ── menu.js ── */
/* menu (#menu): one row open at a time; the stage shows the group nearest the screen centre, or the row being pointed at
   or focused. Up/Down/Home/End move between rows. Touch: the row nearest the centre takes the hover pose (NX.centrePose). */
(function (w, d) {
  'use strict';
  var NX = w.NX, root = d.querySelector('.nx-menu');
  if (!NX || !root) return;
  var groups = NX.$$('.nx-menu__group', root);
  var rows = NX.$$('.nx-menu__row', root);
  var btns = NX.$$('.nx-menu__btn', root);
  var figs = NX.$$('.nx-menu__fig', root);
  var stage = NX.$('.nx-menu__stage', root);
  var cap = NX.$('.nx-menu__cap', root);
  var capN = NX.$('[data-nxm-n]', root), capL = NX.$('[data-nxm-l]', root);
  var wide = w.matchMedia('(min-width: 900px)');
  var labels = groups.map(function (g) { var k = NX.$('.nx-menu__label .nx-kicker', g); return k ? k.textContent : ''; });
  var shown = 0, scrollG = 0, pointG = -1, timer = 0, capT = 0;

  function show(i) {
    if (i < 0 || i === shown || !figs[i]) return;
    var prev = figs[shown];
    figs.forEach(function (f) { f.classList.remove('was-on'); });
    if (prev) { prev.classList.remove('is-on'); prev.classList.add('was-on'); }
    figs[i].classList.add('is-on');
    shown = i;
    clearTimeout(timer);
    timer = setTimeout(function () { if (prev) prev.classList.remove('was-on'); }, 560);
    if (cap) {
      clearTimeout(capT);
      cap.classList.add('is-swap');
      capT = setTimeout(function () {
        capN.textContent = (i < 9 ? '0' : '') + (i + 1);
        capL.textContent = labels[i];
        cap.classList.remove('is-swap');
      }, NX.rm ? 0 : 300);
    }
  }
  function sync() { show(pointG >= 0 ? pointG : scrollG); }
  var gOf = function (el) { return groups.indexOf(el.closest('.nx-menu__group')); };

  // desktop: the group nearest the screen centre; under 900 px: the group being read just under the band (62 % down)
  NX.centrePose(groups, function (el, i) { if (i >= 0 && wide.matches) { scrollG = i; sync(); } }, 0.5);
  var bandPose = -1;
  NX.onScroll(function (y, vh) {
    if (wide.matches) return;
    var mid = vh * 0.62, best = -1, bd = 1e9;
    for (var i = 0; i < groups.length; i++) {
      var r = groups[i].getBoundingClientRect();
      if (r.bottom < vh * 0.42 || r.top > vh) continue;
      var dd = r.top <= mid && r.bottom >= mid ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid));
      if (dd < bd) { bd = dd; best = i; }
    }
    if (best >= 0 && best !== bandPose) { bandPose = best; scrollG = best; sync(); }
  });

  // pointer and focus lead the stage on desktop
  root.addEventListener('pointerover', function (e) {
    if (e.pointerType !== 'mouse' || !wide.matches) return;
    var b = e.target instanceof Element && e.target.closest('.nx-menu__row');
    if (b) { pointG = gOf(b); sync(); }
  });
  var list = NX.$('.nx-menu__list', root);
  if (list) list.addEventListener('pointerleave', function () { pointG = -1; sync(); });
  root.addEventListener('focusin', function (e) {
    var b = e.target.closest && e.target.closest('.nx-menu__row');
    if (b && wide.matches) { pointG = gOf(b); sync(); }
  });
  root.addEventListener('focusout', function (e) {
    if (!e.relatedTarget || !root.contains(e.relatedTarget)) { pointG = -1; sync(); }
  });

  // one row open at a time; keep the pressed row where it was when a row above it closes
  function set(row, open) {
    row.classList.toggle('is-open', open);
    NX.$('.nx-menu__btn', row).setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  btns.forEach(function (b, i) {
    b.addEventListener('click', function () {
      var row = rows[i];
      var open = !row.classList.contains('is-open');
      if (!open) { set(row, false); return; }
      var shift = 0;
      rows.forEach(function (r, k) {
        if (r !== row && r.classList.contains('is-open')) {
          if (k < i) shift += NX.$('.nx-menu__panel', r).offsetHeight;
          set(r, false);
        }
      });
      set(row, true);
      if (wide.matches) { pointG = gOf(row); sync(); }
      if (shift) w.scrollBy({ top: -shift, behavior: NX.rm ? 'auto' : 'smooth' });
    });
    b.addEventListener('keydown', function (e) {
      var k = e.key, n = btns.length;
      var j = k === 'ArrowDown' ? (i + 1) % n : k === 'ArrowUp' ? (i - 1 + n) % n : k === 'Home' ? 0 : k === 'End' ? n - 1 : -1;
      if (j < 0) return;
      e.preventDefault();
      btns[j].focus();
    });
  });

  // "Read more": the rest of the row's own sentences
  NX.$$('.nx-menu__more', root).forEach(function (m) {
    m.addEventListener('click', function () {
      var row = m.closest('.nx-menu__row');
      var on = !row.classList.contains('is-more');
      row.classList.toggle('is-more', on);
      m.setAttribute('aria-expanded', on ? 'true' : 'false');
      m.textContent = on ? m.dataset.less : m.dataset.more;
    });
  });

  // touch twin of the hover pose
  if (!NX.fine) {
    var near = null;
    NX.centrePose(rows, function (el) {
      if (near) near.classList.remove('is-near');
      near = el;
      if (el) el.classList.add('is-near');
    }, wide.matches ? 0.5 : 0.71);
  }

  // the first picture wipes in when its stage is half way up the screen
  // (the pin is observed, not the picture: a fully clipped picture never counts as intersecting)
  var pin = NX.$('.nx-menu__pin', root);
  if (stage && pin) NX.inView(pin, function () { stage.classList.add('is-in'); }, '0px 0px -50% 0px');
  if (cap) cap.setAttribute('aria-hidden', 'true');
})(window, document);

/* ── manifesto.js ── */
/* manifesto: the words light from 26 % to full one by one as the sentence travels up the screen (scroll-driven, so it runs
   on every device and with Reduce Motion on). Without the script every word is simply at full light. */
(function () {
  'use strict';
  var NX = window.NX;
  var host = NX && NX.$('.nx-manifesto__text');
  if (!host) return;
  var words = NX.$$('.nx-manifesto__w', host);
  var n = words.length;
  if (!n) return;
  var FLOOR = 0.26, SPREAD = 3, A = 0.1, B = 0.45; // the sentence is whole by the time it reaches the upper half
  var last = [];
  NX.through(host, function (p) {
    var head = NX.seg(p, A, B) * (n + SPREAD);
    for (var i = 0; i < n; i++) {
      var o = Math.round((FLOOR + (1 - FLOOR) * NX.clamp((head - i) / SPREAD, 0, 1)) * 100) / 100;
      if (o !== last[i]) { last[i] = o; words[i].style.opacity = o; }
    }
  });
})();

/* ── band.js ── */
/* band: ARUBA, the sand cover grows about a point inside the letter U until the photograph fills the screen.
   Ported from main.js block u5 (with Nico's 19 Nov fix: "goes in through the letter U"). The cover is a canvas redrawn on
   every scroll frame (sand, then the word cut out with destination-out, scaled by the zoom), so the letters stay sharp at
   any scale and the U is measured with the very same text drawing. The zoom point is the centre of the largest rectangle
   with the screen's proportions that lies wholly inside the U; the scale that makes that rectangle the whole screen ends the
   zoom. It runs over the first 75 % of the runway, then holds. Scroll-driven: every device, Reduce Motion on or off. */
(function (w, d) {
  'use strict';
  var NX = w.NX;
  var band = NX && NX.$('.nx-band');
  var stage = band && NX.$('.nx-band__stage', band);
  var cover = stage && NX.$('canvas.nx-band__cover', stage);
  var photo = stage && NX.$('.nx-band__photo', stage);
  var ctx = cover && cover.getContext && cover.getContext('2d');
  if (!ctx) return;
  var word = cover.dataset.word || 'ARUBA';
  var W = 0, H = 0, dpr = 1, fs = 0, base = 0, family = 'serif', sand = '#F3EADB', fit = null, last = '';
  // the caption turns shell when the photograph, not sand, is behind it: inside the cut-out word (mapped back through the zoom)
  var chip = NX.$('.nx-band__chip', stage), inWord = null, pts = [], onPhoto = null;
  function chipPoints() {
    pts = [];
    if (!chip) return;
    var cr = chip.getBoundingClientRect(), sr = stage.getBoundingClientRect(), y = cr.top - sr.top + cr.height / 2;
    for (var k = 0; k < 3; k++) pts.push([cr.left - sr.left + cr.width * (0.15 + 0.35 * k), y]);
  }

  function draw(s, tx, ty) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = sand;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * tx, dpr * ty);
    ctx.font = '400 ' + fs + 'px ' + family;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#000';
    ctx.fillText(word, W / 2, base);
    ctx.globalCompositeOperation = 'source-over';
  }

  function locate() {
    W = stage.clientWidth;
    H = stage.clientHeight;
    if (!W || !H) return;
    var cs = w.getComputedStyle(stage);
    family = cs.getPropertyValue('--display').trim() || 'serif';
    sand = cs.getPropertyValue('--sand').trim() || sand;
    dpr = Math.min(w.devicePixelRatio || 1, 2);
    cover.width = Math.round(W * dpr);
    cover.height = Math.round(H * dpr);
    var cv = d.createElement('canvas');
    cv.width = W;
    cv.height = H;
    var mc = cv.getContext('2d', { willReadFrequently: true });
    if (!mc) return;
    mc.font = '400 100px ' + family;
    var m = mc.measureText(word);
    var capR = (m.actualBoundingBoxAscent || 70) / 100;
    fs = Math.min((W * 0.88) / (m.width / 100), (H * 0.46) / capR);
    var cap = fs * capR;
    base = Math.round(H * 0.47 + cap / 2);
    mc.font = '400 ' + fs + 'px ' + family;
    mc.textAlign = 'center';
    mc.textBaseline = 'alphabetic';
    mc.fillStyle = '#000';
    mc.fillText(word, W / 2, base);
    var px = mc.getImageData(0, 0, W, H).data;
    // summed-area table of filled pixels: any rectangle is checked in O(1)
    var S = new Uint32Array((W + 1) * (H + 1));
    for (var y = 0; y < H; y++) {
      var row = 0;
      for (var x = 0; x < W; x++) {
        row += px[(y * W + x) * 4 + 3] > 200 ? 1 : 0;
        S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row;
      }
    }
    function full(x0, y0, x1, y1) {
      if (x0 < 0 || y0 < 0 || x1 > W || y1 > H) return false;
      return S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0] === (x1 - x0) * (y1 - y0);
    }
    // Nico, 19 Nov 2026: the zoom goes in through the letter U. Search only inside that glyph's own span.
    var xa = 1, xb = W - 1, ui = word.indexOf('U');
    if (ui >= 0) {
      var start = W / 2 - mc.measureText(word).width / 2;
      xa = Math.max(1, Math.floor(start + mc.measureText(word.slice(0, ui)).width));
      xb = Math.min(W - 1, Math.ceil(start + mc.measureText(word.slice(0, ui + 1)).width));
    }
    var best = null, y0 = Math.max(1, Math.round(base - cap));
    for (var yy = y0; yy < base; yy += 2) {
      for (var xx = xa; xx < xb; xx += 2) {
        if (!full(xx, yy, xx + 1, yy + 1)) continue;
        // one pixel to spare on every side (anti-aliased edges)
        var fits = (function (cx, cy) {
          return function (k) {
            var hx = Math.max(1, Math.round((k * W) / 2)), hy = Math.max(1, Math.round((k * H) / 2));
            return full(cx - hx - 1, cy - hy - 1, cx + hx + 1, cy + hy + 1);
          };
        })(xx, yy);
        if (best && !fits(best.k)) continue;
        var lo = best ? best.k : 0, hi = 0.5;
        for (var it = 0; it < 12; it++) { var mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
        if (lo > 0 && (!best || lo > best.k)) best = { k: lo, x: xx, y: yy };
      }
    }
    fit = best ? { s: 1.04 / best.k, ox: best.x + 0.5, oy: best.y + 0.5 } : null;
    inWord = function (x, y) { x = Math.floor(x); y = Math.floor(y); return x >= 0 && y >= 0 && x < W && y < H && full(x, y, x + 1, y + 1); };
    chipPoints();
    band.dataset.nxU = best ? Math.round(best.x) + ',' + Math.round(best.y) + ',' + Math.round(xa) + '-' + Math.round(xb) : 'none'; // for the proof script
    last = '';
    draw(1, 0, 0);
    NX.refresh();
  }

  NX.onScroll(function (y, vh) {
    if (stage.clientWidth !== W || Math.abs(stage.clientHeight - H) > 60) locate();
    if (!fit) return;
    var r = band.getBoundingClientRect();
    if (r.bottom < -vh || r.top > 2 * vh) return;
    var runway = Math.max(1, band.offsetHeight - stage.offsetHeight);
    var p = NX.clamp(-r.top / runway, 0, 1);
    var z = NX.clamp(p / 0.75, 0, 1);
    var e = z * z * (3 - 2 * z);
    var s = Math.exp(Math.log(fit.s) * e);
    var f = (s - 1) / (fit.s - 1);
    var tx = fit.ox + (W / 2 - fit.ox) * f - fit.ox * s;
    var ty = fit.oy + (H / 2 - fit.oy) * f - fit.oy * s;
    var key = s.toFixed(4) + ',' + tx.toFixed(1) + ',' + ty.toFixed(1);
    if (key === last) return;
    last = key;
    draw(s, tx, ty);
    if (photo) photo.style.setProperty('--ps', (1.12 - 0.12 * e).toFixed(4));
    if (inWord && pts.length) {
      var n = 0;
      for (var k = 0; k < pts.length; k++) if (inWord((pts[k][0] - tx) / s, (pts[k][1] - ty) / s)) n++;
      var ph = n >= 2;
      if (ph !== onPhoto) { onPhoto = ph; band.classList.toggle('is-photo', ph); }
    }
  });
  // the word is drawn with the display face: measure again once it has loaded
  if (d.fonts && d.fonts.load) d.fonts.load('400 100px Boska').then(locate, locate);
  else locate();
})(window, document);

/* ── partner.js ── */
/* partner (#radisson-blu): parallax inside the photograph's frame, the seal turning with the scroll (0 to 140 deg) while its
   award year counts up once on arrival, and the booking code that copies itself. The parallax and the seal are scroll-linked,
   so they also run with Reduce Motion on. */
(function (w, d) {
  'use strict';
  var s = d.querySelector('.nx-partner');
  if (!s || !w.NX) return;
  var NX = w.NX;
  var frame = NX.$('.nx-partner__frame', s), pan = NX.$('.nx-partner__pan', s), ring = NX.$('.nx-partner__ring', s);

  // the seal turns as the section crosses the screen
  NX.through(s, function (p) { if (ring) ring.setAttribute('transform', 'rotate(' + (p * 140).toFixed(2) + ' 100 100)'); });
  // the award year inside it counts up once (2010 -> 2024, 1.6 s) as the seal enters, and always rests on 2024. Like the figures
  // it runs with Reduce Motion on (a short count, nothing travels).
  var yr = NX.$('.nx-partner__year', s), y1 = yr ? +yr.getAttribute('data-count') : 0, y0 = yr ? +(yr.getAttribute('data-from') || y1) : 0;
  if (y1 && y0 && y0 !== y1) {
    yr.textContent = String(y0);
    NX.inView(NX.$('.nx-partner__seal', s), function () {
      var t0 = 0;
      w.requestAnimationFrame(function tick(t) {
        if (!t0) t0 = t;
        var k = Math.min(1, (t - t0) / 1600);
        yr.textContent = String(Math.round(y0 + (y1 - y0) * NX.easeOut(k)));
        if (k < 1) w.requestAnimationFrame(tick);
      });
    }, '0px 0px -10% 0px');
  }

  // the picture (108 % of its frame, anchored at the bottom where the guest's head is) rises 8 % of the frame as the frame
  // comes up, and rests with its bottom edge whole once the frame's bottom is on screen
  if (frame && pan) {
    NX.onScroll(function (y, vh) {
      var r = frame.getBoundingClientRect();
      if (r.bottom < -vh * 0.5 || r.top > vh * 1.5 || !r.height) return;
      var k = NX.clamp((vh - r.top) / r.height, 0, 1);
      pan.style.transform = 'translate3d(0,' + ((8 / 1.08) * (1 - NX.easeOut(k))).toFixed(3) + '%,0)';
    });
  }

  // LNATUR: copy, then the label reads "Copied" with a check that draws itself, for 2.4 s
  var btn = NX.$('.nx-partner__copy', s), lab = NX.$('.nx-partner__label', s);
  if (!btn || !lab) return;
  var idle = NX.$('[data-idle]', lab), done = NX.$('[data-done]', lab), timer = 0;
  function fallback(text) {
    var ta = d.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    d.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = d.execCommand('copy'); } catch (e) { ok = false; }
    d.body.removeChild(ta);
    return ok;
  }
  function show() {
    w.clearTimeout(timer);
    lab.classList.remove('is-copied');
    idle.hidden = true; done.hidden = false;
    w.requestAnimationFrame(function () { w.requestAnimationFrame(function () { lab.classList.add('is-copied'); }); });
    timer = w.setTimeout(function () { lab.classList.remove('is-copied'); done.hidden = true; idle.hidden = false; }, 2400);
  }
  function select() { // nothing could copy: leave the code selected so a long press or Cmd+C does it
    var r = d.createRange(); r.selectNodeContents(NX.$('.nx-partner__lnatur', btn));
    var sel = w.getSelection(); sel.removeAllRanges(); sel.addRange(r);
  }
  btn.addEventListener('click', function () {
    var code = btn.getAttribute('data-code');
    if (navigator.clipboard && w.isSecureContext) {
      navigator.clipboard.writeText(code).then(show, function () { if (fallback(code)) show(); else select(); });
    } else if (fallback(code)) show(); else select();
  });
})(window, document);

/* ── about.js ── */
/* about (#janine): parallax inside the portrait frame (scroll-linked, so it runs with Reduce Motion too) and the phone story fold. */
(function () {
  'use strict';
  var NX = window.NX, sec = document.querySelector('.nx-about');
  if (!NX || !sec) return;

  var frame = NX.$('.nx-about__frame', sec), pan = NX.$('.nx-about__pan', sec);
  // the picture is 112 % of its frame: it travels from +5 % to 0 of its own height as the frame crosses the screen (one way, so her hair keeps its air: 13 Dec)
  NX.through(frame, function (p) { pan.style.transform = 'translate3d(0,' + ((1 - p) * 5).toFixed(2) + '%,0)'; });

  var btn = NX.$('.nx-about__toggle', sec), more = NX.$('.nx-about__more', sec);
  if (!btn || !more) return;
  var label = btn.firstElementChild;
  btn.addEventListener('click', function () {
    var open = !more.classList.contains('is-open');
    more.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    label.textContent = open ? label.getAttribute('data-open') : label.getAttribute('data-closed');
    if (open) NX.$$('.nx-in', more).forEach(function (e) { e.classList.add('is-in'); });
  });
})();

/* ── purpose.js ── */
/* purpose (#companies): the photograph drifts inside its frame with the scroll, from the seated group (fully in view at the
   start) toward the rocks and the sea. Desktop: over the whole section while the panel is sticky; phones: from the photo's
   arrival until the words, sliding up over the pinned photo, have covered it. Scroll-linked, so it also runs with Reduce Motion on. The picture is 120 % of its frame and (13 Dec: 3 %, not 12 %) moves at
   most 12 % of its own height, so the group stays whole at every point. */
(function (w, d) {
  'use strict';
  var s = d.querySelector('.nx-purpose');
  if (!s || !w.NX) return;
  var NX = w.NX;
  // the site's floating WhatsApp pill is terracotta: over this terracotta section it turns shell, as main.js does over the old .purpose
  var fab = d.querySelector('.wa-fab'), onT = false;
  if (fab) NX.onScroll(function (y, vh) {
    var r = s.getBoundingClientRect(), over = r.top < vh - 12 && r.bottom > vh - 96;
    if (over !== onT) { onT = over; fab.classList.toggle('on-terra', over); }
  });
  var frame = NX.$('.nx-purpose__frame', s), pan = NX.$('.nx-purpose__pan', s);
  if (!frame || !pan) return;
  var desk = w.matchMedia('(min-width: 900px)');
  NX.onScroll(function (y, vh) {
    var r = s.getBoundingClientRect();
    if (r.bottom < -vh * 0.5 || r.top > vh * 1.5) return;
    var p;
    if (desk.matches) p = NX.clamp(-r.top / Math.max(1, r.height - vh), 0, 1); // the sticky run of the section
    else { var fh = frame.offsetHeight || vh; p = NX.clamp((vh - r.top) / (vh + fh), 0, 1); }
    pan.style.transform = 'translate3d(0,' + (-3 * NX.easeInOut(p)).toFixed(3) + '%,0)';
  });
})(window, document);

/* ── moments.js ── */
/* moments (#moments): the pinned focus reel. The page scroll is the one source of truth: p (0..1 along the pin) picks a
   position f along the ten photographs; each one rests in focus for the middle of its slice, then the track glides to the
   next. A click on a neighbour, the arrow keys on the stage, a keyboard focus on a photograph and a sideways drag or swipe
   all move the PAGE scroll. Runs at every width and with Reduce Motion on (it is driven by the visitor). */
(function (w, d) {
  'use strict';
  var sec = d.querySelector('.nx-moments');
  var NX = w.NX;
  if (!sec || !NX) return;
  var pin = NX.$('.nx-moments__pin', sec), view = NX.$('.nx-moments__view', sec), track = NX.$('.nx-moments__track', sec);
  var slides = NX.$$('.nx-moments__slide', sec), caps = NX.$$('.nx-moments__cap', sec);
  var btns = slides.map(function (s) { return NX.$('.nx-moments__btn', s); });
  var noEl = NX.$('[data-nx-mo-no]', sec), srEl = NX.$('[data-nx-mo-sr]', sec);
  var n = slides.length;
  if (!pin || !view || !track || n < 2) return;
  var root = d.documentElement, centers = [], active = 0, lastP = 0, HOLD = 0.18;
  var pad = function (i) { return (i < 9 ? '0' : '') + (i + 1); };
  var off = function () { return root.classList.contains('no-js'); };

  // the counter rolls digit by digit
  var cols = [];
  if (noEl) {
    var txt = noEl.textContent.trim(), html = '';
    for (var i = 0; i < txt.length; i++) {
      var col = '';
      for (var k = 0; k <= 9; k++) col += '<span>' + k + '</span>';
      html += '<span class="nx-moments__d"><span class="nx-moments__c" style="--v:' + txt[i] + '">' + col + '</span></span>';
    }
    noEl.innerHTML = html;
    cols = NX.$$('.nx-moments__c', noEl);
  }
  var srTpl = srEl ? srEl.textContent.replace(/^\d+/, '') : '';

  function setActive(i) {
    if (i === active) return;
    active = i;
    for (var k = 0; k < n; k++) {
      slides[k].classList.toggle('is-on', k === i);
      if (caps[k]) caps[k].classList.toggle('is-on', k === i);
    }
    var s = pad(i);
    cols.forEach(function (c, j) { c.style.setProperty('--v', s[j] || 0); });
    if (srEl) srEl.textContent = s + srTpl;
  }

  function measure() { centers = slides.map(function (s) { return s.offsetLeft + s.offsetWidth / 2; }); }

  function draw(p) {
    lastP = p;
    if (off()) { track.style.removeProperty('--tx'); slides.forEach(function (s) { s.style.transform = s.style.opacity = ''; }); return; }
    if (!centers.length) measure();
    var x = p * (n - 1), i = Math.min(n - 2, Math.floor(x));
    var e = NX.easeInOut(NX.seg(x - i, HOLD, 1 - HOLD));
    var f = i + e;
    track.style.setProperty('--tx', (-(NX.lerp(centers[i], centers[i + 1], e) - centers[0])).toFixed(1) + 'px');
    for (var k = 0; k < n; k++) {
      var dd = k - f, foc = NX.clamp(1 - Math.abs(dd), 0, 1);
      // neighbours rest turned a few degrees away, like pieces on a rail; the centred one faces you
      slides[k].style.transform = foc > 0.999 ? 'none' :
        'perspective(1600px) rotateY(' + (NX.clamp(dd, -1, 1) * -6).toFixed(2) + 'deg) scale(' + (0.9 + 0.1 * foc).toFixed(4) + ')';
      slides[k].style.opacity = (0.34 + 0.66 * foc).toFixed(3);
    }
    sec.style.setProperty('--mp', p.toFixed(4));
    setActive(Math.round(f));
  }

  function geo() {
    var r = pin.getBoundingClientRect();
    return { top: r.top + (w.scrollY || w.pageYOffset), run: Math.max(1, pin.offsetHeight - w.innerHeight) };
  }
  function scrollToY(y, instant) {
    var L = w.NATURA && w.NATURA.lenis;
    y = Math.max(0, Math.round(y));
    if (L) L.scrollTo(y, instant || NX.rm ? { immediate: true, force: true } : { duration: 0.9, force: true });
    else w.scrollTo({ top: y, behavior: instant || NX.rm ? 'auto' : 'smooth' });
  }
  function go(i) {
    i = NX.clamp(i, 0, n - 1);
    var g = geo();
    scrollToY(g.top + (i / (n - 1)) * g.run);
  }

  NX.progress(pin, draw);
  var remeasure = function () { measure(); draw(lastP); };
  w.addEventListener('resize', remeasure, { passive: true });
  w.addEventListener('load', remeasure);
  d.addEventListener('DOMContentLoaded', function () { if (off()) draw(lastP); });

  // a click on a neighbour, a keyboard focus on a photograph: bring it to the centre
  var swallowUntil = 0;
  btns.forEach(function (b, i) {
    b.addEventListener('click', function (e) {
      if (Date.now() < swallowUntil) { e.preventDefault(); return; }
      if (!off() && i !== active) go(i);
    });
    b.addEventListener('focus', function () {
      var fv = true;
      try { fv = b.matches(':focus-visible'); } catch (err) { /* older engines */ }
      if (fv && !off() && i !== active) go(i);
    });
  });
  view.addEventListener('keydown', function (e) {
    if (off()) return;
    var k = e.key === 'ArrowRight' ? active + 1 : e.key === 'ArrowLeft' ? active - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -9;
    if (k === -9) return;
    e.preventDefault();
    go(k);
  });

  // drag or swipe sideways moves the page scroll (vertical swipes stay native through touch-action: pan-y)
  var drag = null;
  view.addEventListener('pointerdown', function (e) {
    if (off() || e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sy: 0, on: false };
  });
  view.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
      drag.on = true; drag.x = e.clientX; drag.sy = w.scrollY || w.pageYOffset;
      view.classList.add('is-drag');
      try { view.setPointerCapture(e.pointerId); } catch (err) { /* optional */ }
      return;
    }
    var g = geo(), span = Math.max(1, centers[n - 1] - centers[0]);
    scrollToY(NX.clamp(drag.sy - (e.clientX - drag.x) * (g.run / span) * 1.6, g.top, g.top + g.run), true);
  });
  var end = function (e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    if (drag.on) swallowUntil = Date.now() + 400;
    drag = null;
    view.classList.remove('is-drag');
  };
  view.addEventListener('pointerup', end);
  view.addEventListener('pointercancel', end);
  view.addEventListener('lostpointercapture', end);
  view.addEventListener('dragstart', function (e) { e.preventDefault(); });
})(window, document);

/* ── concierge.js ── */
/* concierge (#questions, #preguntas on /es/): a question goes to /api/concierge (Workers AI, the site's own facts) and the answer is
   written as it arrives. Any failure, 429, 503 or 4 s without a first byte: the page answers from its nine questions with the matcher
   ported from the old FAQ script; no match shows the no-match lines. Cards for the experiences an answer names; "Show me" opens that
   row in the menu. One WhatsApp button always carries the last question. Same-origin fetch only; nothing is stored. */
(function (w, d) {
  'use strict';
  var sec = d.querySelector('.nx-concierge');
  if (!sec) return;
  var NX = w.NX || { rm: true, fine: true };
  var $ = function (s) { return sec.querySelector(s); };
  var form = $('.nxc__ask'), field = $('.nxc__field'), input = $('.nxc__in'), ph = $('.nxc__ph'), out = $('.nxc__out');
  var qEl = $('.nxc__q'), aEl = $('.nxc__a'), cards = $('.nxc__cards'), wa = $('.nxc__wa'), waL = wa.querySelector('span[data-ask]');
  var tpls = [].slice.call(sec.querySelectorAll('.nxc__tpl')), lang = sec.dataset.lang === 'es' ? 'es' : 'en';
  var parse = function (s) { try { return JSON.parse(s || '[]'); } catch (e) { return []; } };
  var X = parse(sec.dataset.x);

  /* the old matcher, as it was (stop words, accent folding, plural trim, 3 points a key, 1 an answer word, 2 a shared 5-letter stem) */
  var STOP = {};
  ('the and for are you your can what which who how does need with this that there have from about into when where will would ' +
    'que los las una uno del por para con como cual cuál quien donde cuando esta este estas estos tengo puedo hay son mas muy ' +
    'the una unos unas sus nuestra nuestro necesito').split(' ').forEach(function (s) { STOP[s] = 1; });
  function norm(s) {
    return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').split(' ')
      .filter(function (t) { return t.length > 2 && !STOP[t]; })
      .map(function (t) { return t.length > 4 && t.charAt(t.length - 1) === 's' ? t.slice(0, -1) : t; });
  }
  var set = function (a) { var o = {}; a.forEach(function (t) { o[t] = 1; }); return o; };
  var items = [].slice.call(sec.querySelectorAll('.nxc__item')).map(function (it) {
    var q = it.querySelector('h3').textContent, a = it.querySelector('p').textContent;
    return { q: q, a: a, key: set(norm(q + ' ' + (it.dataset.keys || ''))), ans: set(norm(a)) };
  });
  function match(q) {
    var toks = norm(q), best = -1, top = 0;
    items.forEach(function (it, i) {
      var sc = 0;
      toks.forEach(function (t) {
        if (it.key[t]) sc += 3;
        else if (it.ans[t]) sc += 1;
        else if (t.length >= 5) for (var k in it.key) if (k.length >= 5 && (k.indexOf(t.slice(0, 5)) === 0 || t.indexOf(k.slice(0, 5)) === 0)) { sc += 2; break; }
      });
      if (sc > top) { top = sc; best = i; }
    });
    return top >= 3 ? best : -1;
  }

  /* writing: each fragment is a text node in a word span; streamed words rise in (at once with Reduce Motion) */
  var timers = [], run = 0, ctl = null;
  var noUrl = function (s) { return s.replace(/https?:\/\/\S*|www\.\S*/gi, ''); };
  function stop() { timers.forEach(clearTimeout); timers = []; if (ctl) { try { ctl.abort(); } catch (e) {} ctl = null; } }
  function put(text) {
    text.split(/(\s+)/).forEach(function (tok) {
      if (!tok) return;
      if (/^\s+$/.test(tok)) { aEl.appendChild(d.createTextNode(tok)); return; }
      var s = d.createElement('span'); s.className = 'nxc__w is-new'; s.appendChild(d.createTextNode(tok)); aEl.appendChild(s);
    });
  }
  // words arrive one by one on every device; with Reduce Motion on they fade in place instead of rising (concierge.css)
  function stream(text, done) {
    var words = text.split(/(\s+)/), i = 0;
    sec.classList.add('is-stream');
    var step = Math.max(12, Math.min(34, 900 / words.length));
    (function tick() { if (i >= words.length) { done(); return; } put(words[i++] + (words[i] && /^\s+$/.test(words[i]) ? words[i++] : '')); timers.push(setTimeout(tick, step)); })();
  }
  function setWa(q, nomatch) {
    wa.href = sec.dataset.wa + '?text=' + encodeURIComponent(sec.dataset.greeting + (q ? ' ' + q : ''));
    waL.textContent = nomatch ? waL.dataset.send : waL.dataset.ask;
  }
  function begin(q) {
    stop(); run++;
    out.classList.add('is-on'); out.setAttribute('aria-busy', 'true');
    qEl.textContent = q; aEl.textContent = ''; cards.hidden = true; cards.textContent = '';
    setWa(q, false);
    return run;
  }
  /* cards: the experiences the answer names (5 a name in the answer, 3 a keyword in the question, 1 in the answer), one per page */
  function showCards(q, a) {
    var Q = set(norm(q)), A = set(norm(a)), fa = ' ' + norm(a).join(' ') + ' ', seen = {};
    X.map(function (x, i) {
      var sc = fa.indexOf(' ' + norm(x.n).join(' ') + ' ') >= 0 ? 5 : 0;
      x.k.split(' ').forEach(function (k) { if (Q[k]) sc += 3; if (A[k]) sc += 1; });
      return { x: x, sc: sc, i: i };
    }).filter(function (r) { return r.sc > 0; }).sort(function (p, o) { return o.sc - p.sc || p.i - o.i; })
      .filter(function (r) { if (seen[r.x.u]) return false; seen[r.x.u] = 1; return true; }).slice(0, 2)
      .forEach(function (r) { if (tpls[r.i]) cards.appendChild(d.importNode(tpls[r.i].content, true)); });
    cards.hidden = !cards.children.length;
  }
  function finish(id, q, a) {
    if (id !== run) return;
    sec.classList.remove('is-wait'); out.setAttribute('aria-busy', 'false');
    showCards(q, a);
  }
  function answerLocal(id, q, i) {
    if (id !== run) return;
    sec.classList.remove('is-wait'); aEl.textContent = '';
    if (i < 0) {
      var t = d.createElement('span'); t.className = 'nxc__nt'; t.textContent = out.dataset.nomatchTitle; aEl.appendChild(t);
      setWa(q, true);
      stream(out.dataset.nomatchText, function () { if (id === run) out.setAttribute('aria-busy', 'false'); });
      return;
    }
    stream(items[i].a, function () { finish(id, q, items[i].a); });
  }

  /* a question: the guide first, the page's own answers when it cannot answer */
  function ask(q) {
    var id = begin(q), ac = 'AbortController' in w ? new AbortController() : null, first = false, text = '', gone = false;
    sec.classList.add('is-wait'); ctl = ac;
    var sr = d.createElement('span'); sr.className = 'vh'; sr.textContent = out.dataset.wait; aEl.appendChild(sr);
    var local = function () { if (id !== run || gone) return; gone = true; answerLocal(id, q, match(q)); };
    var wait = setTimeout(function () { if (!first) { if (ac) ac.abort(); local(); } }, 4000);
    timers.push(wait);
    fetch('https://natura-holistic-aruba-v2.corax360.com/api/concierge', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q: q, lang: lang }), credentials: 'same-origin', signal: ac ? ac.signal : undefined })
      .then(function (r) {
        if (!r.ok || !r.body || !/^text\/plain/.test(r.headers.get('content-type') || '')) throw new Error('fallback');
        var rd = r.body.getReader(), dec = new TextDecoder();
        return (function pump() {
          return rd.read().then(function (c) {
            if (id !== run) { rd.cancel(); return; }
            if (c.done) { if (text.trim().length < 2) throw new Error('empty'); finish(id, q, text); return; }
            var t = noUrl(dec.decode(c.value, { stream: true }));
            if (t) {
              if (!first) { first = true; clearTimeout(wait); sec.classList.remove('is-wait'); sec.classList.add('is-stream'); aEl.textContent = ''; t = t.replace(/^\s+/, ''); }
              text += t; put(t);
            }
            return pump();
          });
        })();
      })
      .catch(function () { if (id !== run) return; if (!first || text.trim().length < 2) { clearTimeout(wait); local(); } else finish(id, q, text); });
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var q = input.value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240);
    if (q.length < 2) { input.focus(); return; }
    ask(q);
  });

  /* "Show me": up to that row in the menu, opened */
  cards.addEventListener('click', function (e) {
    var b = e.target.closest('.nxc__show'); if (!b) return;
    var want = norm(b.dataset.name).join(' '), row = null;
    [].slice.call(d.querySelectorAll('#menu button[aria-expanded]')).some(function (x) {
      var n = x.querySelector('[class*="name"]') || x;
      if (norm(n.textContent).join(' ').indexOf(want) === 0) { row = x; return true; } return false;
    });
    var target = row || d.getElementById('menu'); if (!target) return;
    target.scrollIntoView({ block: 'center', behavior: NX.rm ? 'auto' : 'smooth' });
    if (row) { if (row.getAttribute('aria-expanded') !== 'true') row.click(); try { row.focus({ preventScroll: true }); } catch (err) { row.focus(); } }
  });

  /* "All answers": the drawer */
  var allB = $('.nxc__allb'), allP = $('.nxc__allp');
  allB.addEventListener('click', function () {
    var open = !allP.classList.contains('is-open');
    allP.classList.toggle('is-open', open); allB.setAttribute('aria-expanded', String(open));
    allB.textContent = open ? allB.dataset.close : allB.dataset.open;
  });

  /* the greeting types itself in once it is reached; the placeholder turns through example questions (both only with motion) */
  var sync = function () { field.classList.toggle('has-v', !!input.value); };
  input.addEventListener('input', sync); sync();
  // the photograph settles as the guide arrives: 1.08 to its true size between the section's entry and its top reaching the top of
  // the screen, phones and desktop alike. Scroll-linked, so it also runs with Reduce Motion on; at rest it is drawn 1:1.
  var pic = $('.nxc__photo img');
  if (pic && w.NX && NX.onScroll) NX.onScroll(function (y, vh) {
    var r = sec.getBoundingClientRect();
    if (r.top > vh * 1.1 || r.bottom < 0) return;
    var p = NX.clamp((vh - r.top) / vh, 0, 1);
    pic.style.transform = p >= 1 ? '' : 'scale(' + (1 + 0.08 * (1 - NX.easeOut(p))).toFixed(4) + ')';
  });
  // the greeting types itself in and the example questions turn, also with Reduce Motion on (his iPhone has it on): typing is
  // text appearing in place, and the turn is a plain crossfade there (concierge.css)
  var hit = $('.nxc__hit'), full = $('.nxc__hig').textContent;
  sec.classList.add('is-typing', 'is-caret');
  var typed = false, type = function () {
    if (typed) return; typed = true;
    var i = 0;
    (function step() { i = Math.min(full.length, i + 2); hit.textContent = full.slice(0, i); if (i < full.length) w.requestAnimationFrame(step); else timers.push(setTimeout(function () { sec.classList.remove('is-caret'); }, 1400)); })();
  };
  if (NX.inView) NX.inView($('.nxc__hi'), type, '0px 0px -18% 0px'); else type();
  var list = parse(sec.dataset.examples), k = 0, seen = false;
  if (list.length < 2) return;
  ph.textContent = list[0]; field.classList.add('has-ph');
  if (NX.watch) NX.watch(field, function (v) { seen = v; }); else seen = true;
  setInterval(function () {
    if (!seen || d.hidden || input.value || d.activeElement === input) return;
    ph.classList.add('is-out');
    setTimeout(function () { k = (k + 1) % list.length; ph.textContent = list[k]; ph.classList.remove('is-out'); }, 420);
  }, 3400);
})(window, document);


/* the guide's aura (12 Dec 2026, see concierge.css). Reads the guide's own states (is-wait, the answer text, the field's focus),
   so the guide itself is unchanged. Runs only while on screen. Reduce Motion: the same light, a smaller and slower breath. */
(function () {
  var sec = document.querySelector('.nx-concierge');
  var host = sec && sec.querySelector('.nxc__aura');
  if (!host) return;
  var cv = document.createElement('canvas');
  var x = cv.getContext && cv.getContext('2d');
  if (!x) return;
  host.appendChild(cv);
  var rm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var input = sec.querySelector('.nxc__in'), ans = sec.querySelector('.nxc__a');
  var seen = false, on = false, raf = 0, last = 0, ph = 0, near = 0, nearT = 0, listen = 0, swirl = 0, glow = 0;
  // colour, field radius and alpha, orbit radius (all of R), orbit speed (rad/s), phase
  var F = [['216,165,72', .66, .5, .1, .13, 0], ['197,104,63', .52, .4, .22, .09, 2.1], ['184,116,92', .5, .34, .24, -.11, 4.2],
    ['39,89,92', .42, .2, .3, .07, 1], ['86,95,67', .36, .12, .28, -.06, 3.3]];
  function fit() {
    var px = Math.round(cv.clientWidth * Math.min(2, window.devicePixelRatio || 1));
    if (px && cv.width !== px) cv.width = cv.height = px;
  }
  function field(cx, cy, r, rgb, a) {
    var g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
    g.addColorStop(.5, 'rgba(' + rgb + ',' + a * .45 + ')');
    g.addColorStop(1, 'rgba(' + rgb + ',0)');
    x.fillStyle = g;
    x.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  function draw(t) {
    raf = on ? requestAnimationFrame(draw) : 0;
    var dt = last ? Math.min(64, t - last) : 16;
    last = t;
    nearT += (near - nearT) * .06;
    listen += ((document.activeElement === input ? 1 : 0) - listen) * .05;
    swirl += ((sec.classList.contains('is-wait') ? 1 : 0) - swirl) * .04;
    glow *= Math.pow(.93, dt / 16);
    ph += dt / 1000 * (1 + swirl * 3) * (rm ? .5 : 1);
    var W = cv.width, c = W / 2, R = W * .3;
    var k = 1 + (rm ? .025 : .06) * Math.sin(t * Math.PI / 5000) + .05 * nearT + .04 * listen + .05 * glow;
    x.clearRect(0, 0, W, W);
    field(c, c, R * 1.55 * k, '216,165,72', .1 + .05 * glow + .04 * nearT);
    for (var i = 0; i < F.length; i++) {
      var f = F[i], a = ph * f[4] + f[5], o = R * f[3] * (1 + .25 * nearT) * (rm ? .6 : 1);
      field(c + Math.cos(a) * o, c + Math.sin(a * 1.3) * o * .8, R * f[1] * 1.25 * k, f[0], f[2] * (1 + .25 * glow + .1 * listen));
    }
    field(c, c, R * .36 * k, '255,246,227', .88 + .12 * glow);
  }
  function run() {
    var want = seen && !document.hidden;
    if (want === on) return;
    on = want;
    if (on) { fit(); last = 0; raf = requestAnimationFrame(draw); } else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; run(); }).observe(host);
  else seen = true;
  document.addEventListener('visibilitychange', run);
  addEventListener('resize', fit, { passive: true });
  addEventListener('pointermove', function (e) {
    var r = host.getBoundingClientRect();
    near = Math.max(0, Math.min(1, 1.5 - Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) / (r.width * 1.4)));
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', function () { near = 0; });
  if (ans && 'MutationObserver' in window) new MutationObserver(function () { glow = Math.min(1, glow + .3); })
    .observe(ans, { childList: true, characterData: true, subtree: true });
  run();
})();
