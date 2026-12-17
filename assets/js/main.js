/* NATURA Holistic Experience — main.js (SPEC sections 4, 5, 6)
   Plain ES2020, no modules. GSAP, ScrollTrigger and Lenis are not in the page: this file loads them itself, only where they
   are used (GSAP + ScrollTrigger on the home page on EVERY device, for the pinned hero film; Lenis only on desktop fine
   pointers without Reduce Motion), and works without them.
   Phone parity (2026-10-03, ~/.claude/skills/phone-parity/SKILL.md): every scroll effect runs at every width and with
   Reduce Motion on; `motion` below means only "autonomous motion allowed" (loops, idle drift, tilt, magnets).
   Motion rules after Emil Kowalski: transform / opacity / clip-path only, custom ease-out, no bounce, everything interruptible.
   Scroll work is batched: one rAF per scroll frame, every layout read in a measure pass, every write in an update pass.
   The first statement must stay `window.NATURA = {}`: the inline head script falls back to the no-js state without it. */
window.NATURA = {};

(function (w, d) {
  'use strict';

  const N = w.NATURA;
  const root = d.documentElement;
  const $ = (sel, ctx) => (ctx || d).querySelector(sel);
  const $$ = (sel, ctx) => Array.from((ctx || d).querySelectorAll(sel));
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const mq = (q) => w.matchMedia(q);

  const MQ = {
    desktop: mq('(min-width: 1000px)'),
    fine: mq('(hover: hover) and (pointer: fine)'),
    burger: mq('(max-width: 1100px)'),
    side: mq('(max-width: 999px) and (orientation: landscape) and (max-height: 480px)'), // phones held sideways (main.css)
  };
  // inline head script: JS is on and reduced motion is not requested. It gates AUTONOMOUS motion only (never a scroll effect).
  const motion = root.classList.contains('motion');
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  const SELF = d.currentScript && d.currentScript.src ? d.currentScript.src : ''; // .../assets/js/main.js?v=…: the libraries sit beside it
  const hasGsap = () => !!(w.gsap && w.ScrollTrigger);
  const hasIO = 'IntersectionObserver' in w;
  const header = $('.site-header');
  const headerH = () => (header ? header.offsetHeight : 72);
  const easeOut = (t) => 1 - Math.pow(1 - t, 4);
  // a 100svh probe: a pixel height that does not move when the iOS URL bar shows or hides (phone-parity patterns §4)
  let probe = null;
  const svh = () => {
    if (!probe) {
      probe = d.createElement('div');
      probe.setAttribute('aria-hidden', 'true');
      probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:100vh;height:100svh;visibility:hidden;pointer-events:none';
      d.body.appendChild(probe);
    }
    return probe.offsetHeight || w.innerHeight;
  };

  N.errors = [];
  const run = (name, fn) => {
    try {
      return fn();
    } catch (err) {
      N.errors.push(name + ': ' + (err && err.message ? err.message : err));
      if (w.console && console.warn) console.warn('[natura] ' + name + ' failed', err);
      return undefined;
    }
  };

  /* ───────────── scroll frame: read, then write ───────────── */

  const view = { y: w.scrollY || 0, vh: w.innerHeight, vw: root.clientWidth };
  const measures = [];
  const updates = [];
  let queued = false;
  let stale = true;
  function tick() {
    queued = false;
    view.y = w.scrollY || 0;
    if (stale) {
      stale = false;
      view.vh = w.innerHeight;
      view.vw = root.clientWidth;
      for (const m of measures) m();
    }
    for (const u of updates) u(view.y);
  }
  const queue = () => {
    if (!queued) {
      queued = true;
      w.requestAnimationFrame(tick);
    }
  };
  const remeasure = () => {
    stale = true;
    queue();
  };
  const onFrame = (measure, update) => {
    if (measure) measures.push(measure);
    if (update) updates.push(update);
  };
  const docTop = (el) => el.getBoundingClientRect().top + view.y; // only call inside a measure pass
  const debounce = (fn, ms) => {
    let t = 0;
    return () => {
      w.clearTimeout(t);
      t = w.setTimeout(fn, ms);
    };
  };
  // Marks elements .is-live while they are near the viewport (CSS pauses their animation and drops will-change otherwise).
  function watchLive(els, margin) {
    if (!els.length) return;
    if (!hasIO) {
      els.forEach((el) => el.classList.add('is-live'));
      return;
    }
    const io = new IntersectionObserver((entries) => entries.forEach((e) => e.target.classList.toggle('is-live', e.isIntersecting)), { rootMargin: margin || '12% 0px' });
    els.forEach((el) => io.observe(el));
  }

  /* ───────────── 9a. Lenis: desktop fine pointers with motion allowed, wired to ScrollTrigger ─────────────
     Touch keeps native scroll (every scroll effect reads scrollY, so it runs the same without Lenis). */

  function initLenis() {
    if (hasGsap()) {
      w.gsap.registerPlugin(w.ScrollTrigger);
      w.ScrollTrigger.config({ ignoreMobileResize: true });
    }
    if (!motion || !w.Lenis || !MQ.fine.matches || N.lenis) return;
    const lenis = new w.Lenis({
      lerp: 0.1,
      smoothWheel: true,
      // sideways trackpad gestures over the finder's tab strip stay native
      virtualScroll: (e) => !(Math.abs(e.deltaX) > Math.abs(e.deltaY) && e.event.target instanceof Element && e.event.target.closest('.tabs__scroll')),
    });
    N.lenis = lenis;
    lenis.on('scroll', tick); // scroll-linked work runs in the same frame as the smoothed scroll position
    if (hasGsap()) {
      lenis.on('scroll', w.ScrollTrigger.update);
      w.gsap.ticker.add((time) => lenis.raf(time * 1000));
      w.gsap.ticker.lagSmoothing(0);
    } else {
      const loop = (time) => {
        lenis.raf(time);
        w.requestAnimationFrame(loop);
      };
      w.requestAnimationFrame(loop);
    }
  }

  // Vertical scroll helper: Lenis when it runs, the browser otherwise.
  function scrollToY(top, seconds) {
    const y = Math.max(0, Math.round(top));
    if (N.lenis) N.lenis.scrollTo(y, motion ? { duration: seconds || 1, easing: easeOut } : { immediate: true });
    else w.scrollTo({ top: y, behavior: motion ? 'smooth' : 'auto' });
  }

  /* ───────────── 1. reveals: IntersectionObserver adds .in once ───────────── */

  function initReveals() {
    const items = $$('[data-reveal], .lines, .clip');
    if (!items.length) return;
    if (!hasIO) {
      items.forEach((el) => el.classList.add('in'));
      return;
    }
    // A .clip element starts fully clipped, and a fully clipped box never reports an intersection:
    // its parent is watched in its place.
    const watched = new Map();
    items.forEach((el) => {
      const target = el.classList.contains('clip') && el.parentElement ? el.parentElement : el;
      if (!watched.has(target)) watched.set(target, []);
      watched.get(target).push(el);
    });
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          // also settle anything already above the viewport (reload or deep link half-way down the page)
          if (e.isIntersecting || e.boundingClientRect.bottom < 0) {
            watched.get(e.target).forEach((el) => el.classList.add('in'));
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.01 }
    );
    watched.forEach((els, target) => io.observe(target));
  }

  /* ───────────── 2. header: theme by section, solid after the hero, hide on the way down, mobile sheet ───────────── */

  function initHeader() {
    const api = { setHeroDark() {}, closeMenu() {}, isMenuOpen: () => false };
    if (!header) return api;
    const hero = $('.hero');
    const sections = $$('[data-theme]');
    const st = { theme: header.classList.contains('is-light') ? 'light' : '', current: null, heroDark: false, solid: false, hidden: false, held: false, solidAt: 24, lastY: view.y, down: 0, up: 0 };

    // theme: the section under the middle of the header decides (IntersectionObserver on a 1px line)
    const applyTheme = () => {
      if (!st.current) return;
      let theme = st.current.dataset.theme === 'dark' ? 'dark' : 'light';
      if (st.current === hero && st.heroDark) theme = 'dark';
      if (theme === st.theme) return;
      st.theme = theme;
      header.classList.toggle('is-dark', theme === 'dark');
      header.classList.toggle('is-light', theme === 'light');
    };
    api.setHeroDark = (on) => {
      if (on === st.heroDark) return;
      st.heroDark = on;
      applyTheme();
    };
    if (hasIO && sections.length) {
      const active = new Set();
      let io = null;
      const build = () => {
        if (io) io.disconnect();
        active.clear();
        const line = Math.round(headerH() / 2);
        const below = Math.max(0, w.innerHeight - line - 1);
        io = new IntersectionObserver(
          (entries) => {
            for (const e of entries) {
              if (e.isIntersecting) active.add(e.target);
              else active.delete(e.target);
            }
            let cur = null;
            for (const s of sections) if (active.has(s)) cur = s;
            if (cur) {
              st.current = cur;
              applyTheme();
            }
          },
          { rootMargin: '-' + line + 'px 0px -' + below + 'px 0px', threshold: 0 }
        );
        sections.forEach((s) => io.observe(s));
      };
      build();
      w.addEventListener('resize', debounce(build, 160), { passive: true });
    }

    // Solid background after the hero; hide on scroll down, return on scroll up (a fade instead of a slide under Reduce
    // Motion, main.css). The hero stage is pinned at every width (phone parity): nothing slides under the header, so it
    // stays clear until the hero ends; the film turns it light over the mangroves (initHero).
    const setHidden = (hide) => {
      if (hide === st.hidden) return;
      st.hidden = hide;
      header.classList.toggle('is-hidden', hide);
    };
    const stage = hero ? $('.hero__stage', hero) : null;
    let heroEnd = 0;
    let pinned = false;
    let latch = false; // the header has been away once: it returns with its background
    onFrame(
      () => {
        pinned = !!hero; // main.css pins the stage (sticky) at every width whenever JS runs
        heroEnd = hero ? docTop(hero) + hero.offsetHeight - headerH() : 0;
        // Pinned hero: the header is clear ink over the pale sky of the open window; once the stage is released and the
        // photograph slides up under it, it gains its frosted background so the ink keeps its contrast.
        const release = hero ? docTop(hero) + hero.offsetHeight - (stage ? stage.offsetHeight : view.vh) : 0;
        st.solidAt = pinned ? release : 24;
      },
      (y) => {
        if (y <= 8) latch = false;
        const solid = y > st.solidAt || (latch && y > 8);
        if (solid !== st.solid) {
          st.solid = solid;
          header.classList.toggle('is-solid', solid);
        }
        const dy = y - st.lastY;
        st.lastY = y;
        if (Math.abs(dy) > view.vh * 1.5) {
          // a jump, not a scroll (deep link, restored position, Home/End): arrive with the header in place
          st.down = 0;
          st.up = 0;
          setHidden(false);
        } else if (dy > 0) {
          st.down += dy;
          st.up = 0;
        } else if (dy < 0) {
          st.up -= dy;
          st.down = 0;
        }
        const inFreeHero = !!hero && !pinned && y < heroEnd; // a hero that scrolls: its text must not run under the header
        const canHide = !st.held && (solid || (inFreeHero && y > 8));
        if (!canHide) {
          setHidden(false);
        } else if (st.down > (inFreeHero ? 24 : 56)) {
          setHidden(true);
          latch = true;
        } else if (st.up > 18) {
          setHidden(false);
        }
      }
    );
    const hold = (on) => {
      st.held = on;
      if (on) setHidden(false);
    };
    header.addEventListener('focusin', () => hold(true));
    header.addEventListener('focusout', () => hold(api.isMenuOpen()));

    // mobile sheet: disclosure button, background inert, focus kept inside header + sheet, Escape closes, scroll locked
    const burger = $('.burger--btn', header);
    const sheet = d.getElementById('sheet');
    if (burger && sheet) {
      let open = false;
      const background = [$('main'), $('.site-footer'), $('.wa-fab'), $('.skip')].filter(Boolean);
      const focusables = () => $$('a[href], button:not([disabled])', header).concat($$('a[href], button:not([disabled])', sheet)).filter((el) => el.getClientRects().length > 0);
      const setMenu = (next, restoreFocus) => {
        if (next === open) return;
        open = next;
        root.classList.toggle('menu-open', open);
        burger.setAttribute('aria-expanded', open ? 'true' : 'false');
        burger.setAttribute('aria-label', open ? burger.dataset.labelClose : burger.dataset.labelOpen);
        background.forEach((el) => {
          el.inert = open;
        });
        sheet.inert = !open;
        if (N.lenis) {
          if (open) N.lenis.stop();
          else N.lenis.start();
        }
        hold(open || header.contains(d.activeElement));
        if (!open && restoreFocus) burger.focus({ preventScroll: true });
      };
      sheet.inert = true;
      api.isMenuOpen = () => open;
      api.closeMenu = () => setMenu(false, false);
      burger.addEventListener('click', () => setMenu(!open, false));
      d.addEventListener('keydown', (e) => {
        if (!open) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          setMenu(false, true);
          return;
        }
        if (e.key !== 'Tab') return;
        const f = focusables();
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && d.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && d.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      });
      const onWide = () => {
        if (!MQ.burger.matches) setMenu(false, false);
      };
      if (MQ.burger.addEventListener) MQ.burger.addEventListener('change', onWide);
      else if (MQ.burger.addListener) MQ.burger.addListener(onWide);
    }
    return api;
  }

  /* ───────────── 9b. in-page links: close the sheet, then scroll (Lenis on desktop, native smooth elsewhere) ───────────── */

  function initAnchors(headerApi) {
    d.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!a || a.target === '_blank') return;
      let url;
      try {
        url = new URL(a.href, w.location.href);
      } catch (err) {
        return;
      }
      if (url.origin !== w.location.origin || url.pathname !== w.location.pathname || url.search !== w.location.search || !url.hash) return;
      let id = url.hash.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch (err) {
        /* keep the raw id */
      }
      const target = d.getElementById(id);
      if (!target || id === 'sheet') return;
      if (headerApi.isMenuOpen()) headerApi.closeMenu();
      if (!N.lenis) return; // the browser scrolls: CSS scroll-behavior and scroll-margin-top do the rest
      e.preventDefault();
      const top = id === 'top' ? 0 : target.getBoundingClientRect().top + w.scrollY - (parseFloat(w.getComputedStyle(target).scrollMarginTop) || 0); // same offset as the CSS
      const distance = Math.abs(top - w.scrollY);
      scrollToY(top, clamp(distance / 2600, 0.7, 1.6));
      if (w.history && w.history.pushState) w.history.pushState(null, '', id === 'top' ? url.pathname + url.search : url.hash);
      // keep keyboard and screen-reader focus with the content that was just reached
      if (id !== 'top') {
        if (!target.hasAttribute('tabindex') && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
      }
    });
  }

  /* ───────────── 3. hero window expand: React Bits "ScrollExpand" + Codrops clip-path wipes ─────────────
     CSS interpolates the arch window and the picture from one custom property, --p (0 = arch, 1 = full bleed).
     ONE ScrollTrigger timeline scrubs it, the film frames and the copy over the extra scroll while .hero__stage is sticky,
     on every device and with Reduce Motion on (phone parity: the visitor's own scroll drives it). Breakpoints change only
     the window's geometry (main.css on desktop, fitArch below on phones) and the film tier (frameSequence). */

  // Phones and tablets (<1000px): the window is measured from the copy, so it adapts from a 320x568 SE to a Pro Max and to
  // a phone held sideways. Portrait: from under the headline to above the award line, 8px inside the gutter, the dome
  // ending above the first line of text. Sideways: right of the copy, as on desktop. The film's centre sits in the window's
  // centre (--img-x/--img-y), so frame 0 is framed the same way the desktop arch frames it. offsetTop/offsetHeight are
  // layout values, so the timeline's transforms never skew the measurement.
  const FLOAT_Y = 0.51; // the float's centre, as a fraction of the frame height (frame 0 of the aerial film, tier m)
  function initArch() {
    const hero = $('.hero');
    const stage = hero && $('.hero__stage', hero);
    const copy = hero && $('.hero__copy', hero);
    const head = hero && $('.hero__head', hero);
    const body = hero && $('.hero__body', hero);
    const foot = hero && $('.hero__foot', hero);
    if (!stage || !copy || !head || !body || !foot) return;
    const VARS = ['--win-t', '--win-r', '--win-b', '--win-l', '--win-rad', '--win-rad-b', '--img-x', '--img-y', '--copy-t'];
    let key = '';
    function fitArch() {
      if (MQ.desktop.matches) {
        if (key) VARS.concat('--foot-h').forEach((v) => hero.style.removeProperty(v)); // desktop values live in main.css
        key = '';
        return;
      }
      const W = stage.clientWidth;
      const H = stage.clientHeight;
      if (!W || !H) return;
      // the award line wraps to two lines on narrow phones: the copy keeps clear of it (main.css reads --foot-h)
      const fh = foot.offsetHeight;
      if (hero.style.getPropertyValue('--foot-h') !== fh + 'px') hero.style.setProperty('--foot-h', fh + 'px');
      const g = parseFloat(w.getComputedStyle(copy).paddingLeft) || 20;
      let t;
      let r;
      let b;
      let l;
      let rad;
      const bodyTop = copy.offsetTop + body.offsetTop;
      if (MQ.side.matches) {
        t = headerH() + 8;
        b = H - foot.offsetTop + 8;
        l = copy.offsetLeft + copy.offsetWidth + g / 2;
        r = g;
        rad = Math.min((W - l - r) / 2, (H - t - b) * 0.45);
      } else {
        t = copy.offsetTop + head.offsetTop + head.offsetHeight + 12;
        b = H - foot.offsetTop + 10;
        l = r = Math.max(8, g - 8);
        // The roundest dome whose curve stays clear of the text: at the first line of text (dome height D) the arch may
        // reach in by at most e px (the text starts g px in, the window l px in, 2px to spare). Solving
        // rad - sqrt(rad^2 - (rad - D)^2) <= e gives rad <= D + e + sqrt(2De): ~38-42 % of the window's width on an
        // iPhone 13 or SE, a real arch like desktop's instead of a rounded rectangle.
        const D = Math.max(0, bodyTop - t - 4);
        const e = Math.max(0, g - l - 2);
        rad = Math.max(24, Math.min((W - l - r) / 2, D + e + Math.sqrt(2 * D * e)));
      }
      // Where the film's centre goes: sideways, the window's centre (no text inside it); portrait, the float (FLOAT_Y of
      // the frame height, measured on frame 0 of tier m) in the middle of the clear dome above the text. Clamped so the
      // film, zoomed by 1 + --img-s around its centre, always covers the whole window.
      const s = parseFloat(w.getComputedStyle(hero).getPropertyValue('--img-s')) || 0.06;
      // The picture and the canvas fill the stage box (W x H) and cover-fit the frame inside it, so what shows is that box
      // zoomed by 1 + s; the float sits FLOAT_Y down the cover-fitted frame (frame height fh0, taller than H on most phones).
      const img = $('.hero__img', hero);
      const ar = img && img.naturalWidth ? img.naturalWidth / img.naturalHeight : 9 / 16;
      const fh0 = Math.max(H, W / ar);
      const cy = MQ.side.matches ? (t + H - b) / 2 : (t + Math.max(t, bodyTop)) / 2 - (FLOAT_Y - 0.5) * fh0 * (1 + s);
      const ix = clamp((l - r) / 2, -r - (s * W) / 2, l + (s * W) / 2);
      const iy = clamp(cy - H / 2, -b - (s * H) / 2, t + (s * H) / 2);
      const vals = [t, r, b, l, rad, 18, ix, iy, bodyTop].map((v) => Math.round(v));
      const next = vals.join();
      if (next === key) return;
      key = next;
      vals.forEach((v, i) => hero.style.setProperty(VARS[i], v + 'px'));
      hero.dataset.arch = next; // test hook
      // after the first fit the window may glide (main.css: opening the hero copy on phones); never on the first paint
      if (!hero.classList.contains('arch-ready')) w.requestAnimationFrame(() => w.requestAnimationFrame(() => hero.classList.add('arch-ready')));
    }
    onFrame(fitArch, null);
  }

  // Hero progress at which the header turns light over the open film (the dark mangrove band reaches the top of the frame
  // and the window has opened under the whole header on desktop and on phones). Tuned from header strips at pr .40-.80
  // (_shots/fix-r1/hdr): desktop's mangrove band reaches the logo at ~.47-.50; phones are over pale water there, so the
  // sea band is fully in before the switch.
  const HEADER_LIGHT_AT = 0.48;

  function initHero() {
    const hero = $('.hero');
    if (!hero || !hasGsap() || hero.dataset.timeline) return; // every device, Reduce Motion on or off (phone parity)
    hero.dataset.timeline = '1';
    const gsap = w.gsap;
    const stage = $('.hero__stage', hero);
    const head = $('.hero__head', hero);
    const body = $('.hero__body', hero);
    const foot = $('.hero__foot', hero);
    const chapters = $('.hero__chapters', hero);
    const words = $$('.hero__chapters span', hero);
    const video = saveData ? null : $('.hero__video[data-src]', hero);
    // v2: the aerial SoulWave film rises with the scroll, from the arch to the open sea. One sequence, two tiers from the same
    // cut and frame count (d 1600x900, m 720x1280); frameSequence picks the tier from the canvas box and re-picks on rotation.
    const seqCanvas = saveData ? null : $('.hero__seq', hero);
    const seq = seqCanvas ? frameSequence(seqCanvas, () => hero.classList.add('seq-on')) : null;
    if (seq) {
      // fetched once the page has loaded and the browser is idle, never in competition with the first paint
      // the whole film right after load (phone parity rule 8), never in competition with the first paint
      if (d.readyState === 'complete') seq.preload();
      else w.addEventListener('load', () => seq.preload(), { once: true });
    }
    let heroVisible = true;
    let videoWanted = false;
    const syncVideo = () => {
      if (!video) return;
      const play = videoWanted && heroVisible && !d.hidden;
      if (play) {
        if (!video.getAttribute('src')) {
          video.addEventListener('playing', () => video.classList.toggle('on', videoWanted), { once: true });
          video.src = video.dataset.src;
        }
        const p = video.play();
        if (p && p.catch) p.catch(() => {});
      } else if (!video.paused) {
        video.pause();
      }
      video.classList.toggle('on', videoWanted && video.readyState > 2);
    };
    if (video && hasIO) {
      new IntersectionObserver((entries) => {
        heroVisible = entries[entries.length - 1].isIntersecting;
        syncVideo();
      }).observe(hero);
      d.addEventListener('visibilitychange', syncVideo);
    }

    // The start values of --scrim, --scrim-t and --dk come from the .hero rule in main.css. A gsap.set here was undone by
    // ScrollTrigger.refresh() (inline value '' afterwards), so the tweens recorded an empty start and, scrolled back to the
    // top, left the phone's dark foot at 0: white copy on bright water (contrast 9-11:1 -> 1.7-1.9:1).
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      onUpdate: () => {
        const pr = tl.progress();
        // The header turns light as soon as the dark mangroves reach the top of the film, at every width and with Reduce
        // Motion on or off: by then the window has opened under the whole header (--p ~ .9) and the sea band below fades
        // in, so the light text keeps its contrast over the pale water on the right too.
        if (seq && N.header) N.header.setHeroDark(pr > HEADER_LIGHT_AT);
        hero.dataset.progress = pr.toFixed(3); // test hook
        const want = tl.time() >= 0.33; // --p >= 0.6
        if (want !== videoWanted) {
          videoWanted = want;
          syncVideo();
        }
      },
      scrollTrigger: {
        trigger: hero,
        start: 'top top',
        // exactly the scroll during which the stage is stuck (the stage is 100lvh on phones, 100svh on desktop)
        end: () => '+=' + Math.max(1, hero.offsetHeight - stage.offsetHeight),
        scrub: 0.25, // Lenis already smooths the wheel; a long scrub on top made the window trail the hand
        invalidateOnRefresh: true,
        onToggle: (self) => hero.classList.toggle('is-live', self.isActive),
        // the film reads the scroll position itself, every scroll update; the scrubbed timeline (window, copy) may glide
        onUpdate: (self) => seq && seq.set(self.progress),
      },
    });
    tl.to({}, { duration: 1 }, 0); // fixes the timeline length at 1 so positions read as scroll fractions
    tl.to(hero, { '--p': 1, duration: 0.55 }, 0); // the window opens, the picture settles
    // the text fades and drifts up in the first 12 %. The headline keeps visibility (opacity only), so the page never loses
    // its h1 for screen readers; the line, the buttons and the award line are hidden, so the invisible links are not focusable.
    // The drift is locked to the reader's scroll, so it stays with Reduce Motion on.
    const drift = -56;
    tl.to(head, { opacity: 0, y: drift, duration: 0.12 }, 0); // gone before the opening window reaches the headline
    tl.to([body, foot], { autoAlpha: 0, y: drift, duration: 0.12 }, 0);
    tl.to(hero, { '--dk': 0, duration: 0.16 }, 0.06); // phones: the dark foot under the text leaves once the text has gone
    // the sea band under the header fades in just before the header turns light; the soft corner scrim under the three
    // words follows from 55 %
    tl.to(hero, { '--scrim-t': 1, duration: 0.05 }, HEADER_LIGHT_AT - 0.05); // full by the time the header is light
    tl.to(hero, { '--scrim': 1, duration: 0.12 }, 0.55);
    words.forEach((el, i) => {
      const at = 0.48 + i * 0.17;
      tl.fromTo(el, { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, duration: 0.05 }, at);
      if (i < words.length - 1) tl.to(el, { autoAlpha: 0, y: -20, duration: 0.04 }, at + 0.13);
    });
    // once the stage is released the last word leaves with it: let it go before it slides under the header
    if (chapters) {
      gsap.to(chapters, { opacity: 0, ease: 'none', scrollTrigger: { trigger: hero, start: 'bottom bottom', end: 'bottom 42%', scrub: true } });
    }
    N.heroTimeline = tl;
  }

  /* ───────────── 4. manifesto: word-by-word scroll reveal (React Bits "ScrollReveal", Olivier Larose "Text gradient scroll opacity") ───────────── */

  // Wraps every word of the host's text nodes in span.w and keeps inline markup such as <em>. Words stay real text.
  function splitWords(host) {
    const out = [];
    const walker = d.createTreeWalker(host, w.NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((node) => {
      if (!node.nodeValue.trim()) return;
      const frag = d.createDocumentFragment();
      node.nodeValue.split(/(\s+)/).forEach((tok) => {
        if (!tok) return;
        if (/^\s+$/.test(tok)) {
          frag.appendChild(d.createTextNode(tok));
        } else {
          const span = d.createElement('span');
          span.className = 'w';
          span.textContent = tok;
          frag.appendChild(span);
          out.push(span);
        }
      });
      node.parentNode.replaceChild(frag, node);
    });
    return out;
  }

  function initManifesto() {
    const host = $('.manifesto__text[data-words]');
    if (!host) return;
    let words = $$('.w', host);
    if (!words.length) words = splitWords(host); // the build already wraps them; this covers hand-written markup
    if (!words.length) return; // scroll-driven: runs on every device and with Reduce Motion (phone parity)
    const FLOOR = 0.16;
    const SPREAD = 4; // how many words are lighting up at once
    const n = words.length;
    const last = new Array(n).fill(-1);
    let top = 0;
    let height = 1;
    onFrame(
      () => {
        top = docTop(host);
        height = host.offsetHeight;
      },
      (y) => {
        const start = top - view.vh * 0.84;
        const end = top + height - view.vh * 0.46;
        const t = clamp((y - start) / Math.max(1, end - start), 0, 1);
        const head = t * (n + SPREAD);
        for (let i = 0; i < n; i++) {
          const o = Math.round((FLOOR + (1 - FLOOR) * clamp((head - i) / SPREAD, 0, 1)) * 100) / 100;
          if (o !== last[i]) {
            last[i] = o;
            words[i].style.opacity = o;
          }
        }
      }
    );
  }

  /* palm shade (CSS-Tricks "dappled light" idea): the CSS sway (autonomous, .motion only) runs only while in view; on every
     device the layer also drifts a little slower than the page through the `translate` property (scroll-driven, so it
     stays with Reduce Motion), which composes with the sway transform. */
  function initShade() {
    const shades = $$('.shade');
    if (!shades.length) return;
    if (motion) watchLive(shades);
    if (!(w.CSS && CSS.supports && CSS.supports('translate', '0 1px'))) return;
    const items = shades.filter((el) => !el.closest('.hero')).map((el) => ({ el, host: el.parentNode, top: 0, h: 1, last: null }));
    if (!items.length) return;
    onFrame(
      () => {
        for (const it of items) {
          it.top = docTop(it.host);
          it.h = it.host.offsetHeight;
        }
      },
      (y) => {
        for (const it of items) {
          if (y + view.vh < it.top || y > it.top + it.h) continue;
          const p = (y + view.vh - it.top) / (view.vh + it.h);
          const v = Math.round((p - 0.5) * it.h * 0.09);
          if (v !== it.last) {
            it.last = v;
            it.el.style.setProperty('--sy', v + 'px');
          }
        }
      }
    );
  }

  /* ───────────── 5b. card stack (Olivier Larose "Cards Parallax"): every width, Reduce Motion on or off ─────────────
     Each card sticks under the header; every earlier card scales down by .03 as the next one arrives. A card taller than
     the screen (phones) sticks once its foot reaches the bottom of the screen, so it is read to the end before the next
     one covers it (phone parity: the stack is scroll-driven, so it is the same on every device). */

  function initCards() {
    const wrap = $('.cards');
    if (!wrap) return;
    const cards = $$('.card', wrap);
    const n = cards.length;
    if (!n) return;
    let stack = false;
    let live = false;
    let wrapTop = 0;
    let wrapBottom = 0;
    const tops = new Array(n).fill(0);
    const sticks = new Array(n).fill(0); // each card's sticky line (px from the top of the viewport), set by fit()
    const scales = new Array(n).fill(1);
    const covered = new Array(n).fill(false);
    const coverHooks = [];
    const STEP = 0.03; // each earlier card gives up 3 % of its size per card that arrives on top of it

    // Runs on load and on a real resize (width or small-viewport height), never on scroll or on a URL-bar resize.
    // Two small corrections keep the deck tidy: a later card is never shorter than what it has to cover (--stack-h),
    // and the bottom margins are tuned so that every card is released at the same scroll position (--stack-mb).
    function fit() {
      const want = n > 1;
      wrap.classList.remove('is-stack', 'is-live');
      cards.forEach((c) => {
        c.style.removeProperty('--stack-h');
        c.style.removeProperty('--stack-mb');
        c.style.removeProperty('--stack-top');
        if (stack) c.style.transform = '';
      });
      scales.fill(1);
      stack = false;
      live = false;
      if (!want) return;
      const hh = headerH();
      const vh = svh();
      const gap = parseFloat(w.getComputedStyle(cards[0]).marginBottom) || 0;
      const H = cards.map((c) => c.offsetHeight);
      // Desktop (>=1000px) keeps its own rule unchanged: every card sticks under the header, and the stack runs only when
      // every card fits under its sticky line (a laptop where a card would be cut off keeps the plain flow, so the card's
      // links stay clickable for its whole height). Phones and tablets (<1000px): a card taller than the screen sticks
      // where its foot meets the bottom of the screen, so the stack runs at every phone size (phone parity).
      const wide = MQ.desktop.matches;
      const line = () => cards.map((c, i) => (wide ? hh + 8 + i * 10 : Math.min(hh + 8 + i * 10, vh - H[i] - 12)));
      let T = line();
      for (let k = 1; k < n; k++) {
        const after = n - 1 - k; // cards that will still arrive on top of card k
        let need = 0;
        for (let i = 0; i < k; i++) {
          const now = T[i] + H[i] * (1 - STEP * (k - i)) - T[k];
          const later = (T[i] + H[i] * (1 - STEP * (k - i + after)) - T[k]) / (1 - STEP * after);
          need = Math.max(need, now, later);
        }
        if (H[k] < need + 1) H[k] = Math.ceil(need + 1);
      }
      T = line(); // a card made taller may now stick by its foot
      let release = 0;
      for (let i = 0; i < n; i++) {
        if (wide && H[i] + T[i] + 12 > vh) return; // desktop: a card would be cut off, keep the plain flow
        release = Math.max(release, T[i] + H[i]);
      }
      cards.forEach((c, i) => {
        sticks[i] = Math.round(T[i]);
        c.style.setProperty('--stack-top', sticks[i] + 'px'); // desktop: header + 8px + i x 10px, as before phone parity
        c.style.setProperty('--stack-h', H[i] + 'px');
        c.style.setProperty('--stack-mb', Math.round(gap + release - T[i] - H[i]) + 'px');
      });
      wrap.classList.add('is-stack');
      stack = true;
    }

    onFrame(
      () => {
        if (!stack) return;
        wrapTop = docTop(wrap);
        let acc = wrapTop;
        cards.forEach((c, i) => {
          tops[i] = acc; // natural position, as if nothing were stuck
          acc += c.offsetHeight + (parseFloat(w.getComputedStyle(c).marginBottom) || 0);
        });
        wrapBottom = acc;
      },
      (y) => {
        if (!stack) return;
        const inView = y + view.vh > wrapTop && y < wrapBottom;
        if (inView !== live) {
          live = inView;
          wrap.classList.toggle('is-live', live);
        }
        // arrival of card j: 0 while its top edge is at the bottom of the viewport, 1 once it reaches its sticky line
        let arrived = 0;
        for (let i = n - 1; i >= 0; i--) {
          const s = Math.round((1 - STEP * arrived) * 10000) / 10000;
          if (s !== scales[i]) {
            scales[i] = s;
            cards[i].style.transform = s < 1 ? 'scale(' + s + ')' : '';
          }
          // a card the next one has fully arrived on is hidden: its film pauses
          const cov = arrived >= 0.98;
          if (cov !== covered[i]) {
            covered[i] = cov;
            if (cov) cards[i].dataset.covered = '';
            else delete cards[i].dataset.covered;
            coverHooks.forEach((fn) => fn(cards[i]));
          }
          arrived += clamp((view.vh - (tops[i] - y)) / Math.max(1, view.vh - sticks[i]), 0, 1);
        }
      }
    );

    // Keyboard focus is never left under the next sticky card (WCAG 2.2, 2.4.11): bring the focused card to its own sticky
    // line, where the card after it is still below it.
    wrap.addEventListener('focusin', (e) => {
      if (!stack || !(e.target instanceof Element) || !e.target.matches(':focus-visible')) return;
      const i = cards.indexOf(e.target.closest('.card'));
      if (i < 0) return;
      w.requestAnimationFrame(() => scrollToY(tops[i] - sticks[i], 0.5));
    });

    fit();
    let lastW = w.innerWidth;
    let lastS = svh();
    const refit = () => {
      fit();
      remeasure();
    };
    const onResize = debounce(() => {
      const s = svh();
      if (w.innerWidth === lastW && s === lastS) return; // the URL bar moved: nothing to refit
      lastW = w.innerWidth;
      lastS = s;
      refit();
    }, 140);
    w.addEventListener('resize', onResize, { passive: true });
    w.addEventListener('load', refit);
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(refit);
    N.stack = () => stack;

    // optional looping films in the cards: the build emits them only when site/assets/video/<card id>.mp4 exists.
    // They play on every device and with Reduce Motion on (slow, ambient, no flashing; each card has a pause control,
    // WCAG 2.2.2); a refused autoplay (iOS Low Power Mode) turns the control into Play.
    const videos = saveData ? [] : $$('.card__video[data-src]', wrap);
    if (!videos.length || !hasIO) return;
    const state = new Map();
    const setBtn = (s) => {
      if (!s.btn) return;
      s.btn.hidden = false;
      s.btn.classList.toggle('is-paused', s.paused);
      s.btn.setAttribute('aria-label', s.paused ? s.btn.dataset.labelPlay : s.btn.dataset.labelPause);
    };
    const sync = (video) => {
      const s = state.get(video);
      const play = s.visible && !s.paused && !d.hidden && !('covered' in s.card.dataset); // phones play the 720 px encode
      if (play) {
        if (!video.getAttribute('src')) {
          video.addEventListener(
            'playing',
            () => {
              video.classList.add('on');
              if (s.btn) s.btn.hidden = false;
            },
            { once: true }
          );
          video.src = (!MQ.desktop.matches && video.dataset.srcM) || video.dataset.src;
        }
        const p = video.play();
        if (p && p.catch)
          p.catch((err) => {
            if (err && err.name === 'AbortError') return; // paused again before it started (scrolled past): not a refusal
            // autoplay refused (iOS Low Power Mode): offer Play instead of a still that never moves
            s.paused = true;
            setBtn(s);
          });
      } else if (!video.paused) {
        video.pause();
      }
    };
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          state.get(e.target).visible = e.isIntersecting;
          sync(e.target);
        }
      },
      { threshold: 0.35 }
    );
    videos.forEach((video) => {
      const card = video.closest('.card');
      const btn = $('.card__vtoggle', card);
      const s = { visible: false, paused: false, btn, card };
      state.set(video, s);
      if (btn) {
        btn.addEventListener('click', () => {
          s.paused = !s.paused;
          setBtn(s);
          sync(video); // a tap is a user gesture: play() is allowed now, even in Low Power Mode
        });
      }
      io.observe(video);
    });
    coverHooks.push((card) => videos.forEach((v) => state.get(v).card === card && sync(v)));
    d.addEventListener('visibilitychange', () => videos.forEach(sync));
  }

  /* ───────────── 6a. accordions: one open per group, panels closed while JS runs, arrow keys between headers ───────────── */

  function initAccordions() {
    const SEL = '.mrow__btn, .qa__btn';
    const buttons = $$(SEL);
    if (!buttons.length) return;
    const groupOf = (btn) => btn.closest('.menu__group, .faq__list');
    const panelOf = (btn) => d.getElementById(btn.getAttribute('aria-controls'));
    const set = (btn, open) => {
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      const item = btn.closest('.mrow, .qa');
      if (item) item.classList.toggle('is-open', open);
    };
    buttons.forEach((btn) => set(btn, false));

    d.addEventListener('click', (e) => {
      const btn = e.target instanceof Element ? e.target.closest(SEL) : null;
      if (!btn) return;
      const open = btn.getAttribute('aria-expanded') !== 'true';
      if (!open) {
        set(btn, false);
        return;
      }
      const group = groupOf(btn);
      const others = group ? $$('[aria-expanded="true"]', group).filter((b) => b !== btn) : [];
      // read first: a closing panel above this row will pull it up by its own height
      let shift = 0;
      for (const o of others) {
        const panel = panelOf(o);
        if (panel && o.compareDocumentPosition(btn) & w.Node.DOCUMENT_POSITION_FOLLOWING) shift += panel.offsetHeight;
      }
      const overshoot = shift ? btn.getBoundingClientRect().top - shift - (headerH() + 18) : 0;
      others.forEach((o) => set(o, false));
      set(btn, true);
      if (overshoot < 0) scrollToY(w.scrollY + overshoot, 0.6); // keep the row that was pressed in view
    });

    d.addEventListener('keydown', (e) => {
      const k = e.key;
      if (k !== 'ArrowDown' && k !== 'ArrowUp' && k !== 'Home' && k !== 'End') return;
      const btn = e.target instanceof Element ? e.target.closest(SEL) : null;
      const group = btn && groupOf(btn);
      if (!group) return;
      const list = $$(SEL, group);
      const i = list.indexOf(btn);
      const next = k === 'Home' ? 0 : k === 'End' ? list.length - 1 : (i + (k === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
      e.preventDefault();
      list[next].focus();
    });
  }

  /* ───────────── 7. intention picker: chips compose a WhatsApp message; nothing leaves the page ───────────── */

  function initPicker() {
    const el = $('[data-picker]');
    if (!el) return;
    const preview = $('[data-preview]', el);
    const send = $('[data-wa-send]', el);
    const groups = $$('fieldset[data-group]', el);
    if (!preview || !send || !groups.length) return;
    const ds = el.dataset;
    const joiner = ds.joiner || ' ';
    const render = (animate) => {
      const picked = groups.map((g) => $('input[type="radio"]:checked', g)).filter(Boolean).map((input) => input.dataset.sentence).filter(Boolean);
      const has = picked.length > 0;
      const message = has ? [ds.greeting].concat(picked, [ds.closing]).filter(Boolean).join(joiner) : ds.generic;
      const shown = has ? message : ds.placeholder;
      el.classList.toggle('has-choice', has);
      send.href = ds.wa + '?text=' + encodeURIComponent(message);
      if (preview.textContent === shown) return;
      preview.textContent = shown;
      if (animate && preview.animate) preview.animate({ opacity: [0.3, 1] }, { duration: 240, easing: 'cubic-bezier(.23,1,.32,1)' });
    };
    // a chosen chip can be tapped again to clear its group (radios cannot do that on their own)
    let armed = null;
    const radioOf = (t) => {
      const opt = t instanceof Element ? t.closest('.opt') : null;
      return opt ? $('input[type="radio"]', opt) : null;
    };
    const arm = (e) => {
      const input = radioOf(e.target);
      armed = input && input.checked ? input : null;
    };
    el.addEventListener('pointerdown', arm);
    el.addEventListener('keydown', (e) => {
      if (e.key !== ' ' && e.key !== 'Spacebar') return;
      const input = e.target instanceof w.HTMLInputElement && e.target.type === 'radio' ? e.target : null;
      if (!input || !input.checked) return;
      e.preventDefault(); // Space on the chosen chip clears it, the same as a second tap
      input.checked = false;
      render(true);
    });
    el.addEventListener('click', (e) => {
      if (!(e.target instanceof w.HTMLInputElement)) return; // a click on the label arrives again on its input
      if (e.target === armed) {
        e.target.checked = false;
        render(true);
      }
      armed = null;
    });
    el.addEventListener('change', () => {
      armed = null;
      render(true);
    });
    w.addEventListener('pageshow', () => render(false)); // the browser may restore earlier choices
    render(false);
  }


  /* ───────────── 5b. scroll-scrubbed films (canvas image sequence; GSAP imageSequence helper and Codrops "cinematic
     scroll" pattern). Frames are <data-base><tier>/f_0001.webp …: frame 0 first, then a coarse-to-fine pass, so any
     scroll position soon has a frame near it. set(p) chases p in [0, 1]; the still underneath stays until frame 0 is painted.
     Phone parity (phone-parity patterns §6): the build lists the tiers it exported (data-tiers="d:1600x900,m:720x1280");
     the tier whose aspect is closest to the canvas box is used (landscape box -> d, portrait box -> m) and re-picked when
     the box turns (rotation). Both tiers come from the same cut with the same frame count, so one progress is one moment.
     The backing store is the CSS size x min(DPR, 2) (never more than the tier's own pixels), capped at 2560 px wide, and is
     only reallocated when the box really changed (a URL-bar resize costs nothing). Frames are decoded off the main thread
     in a small window around the wanted frame (see WIN below). ───────────── */

  function frameSequence(canvas, onFirst) {
    const count = parseInt(canvas.dataset.count, 10) || 0;
    const pad = parseInt(canvas.dataset.pad, 10) || 4;
    const tiers = (canvas.dataset.tiers || 'd:1600x900')
      .split(',')
      .map((s) => {
        const [k, wh] = s.split(':');
        const [tw, th] = String(wh || '16x9').split('x').map(Number);
        return { k: k.trim(), w: tw, h: th, r: tw / th };
      })
      .filter((t) => t.k && t.r > 0);
    const ctx = canvas.getContext('2d', { alpha: false });
    const dprCap = () => Math.min(w.devicePixelRatio || 1, 2);
    // closest aspect; among tiers of (nearly) the same aspect, the smallest one that still covers the box
    const pick = () => {
      const bw0 = canvas.offsetWidth;
      const bh0 = canvas.offsetHeight;
      if (!bw0 || !bh0 || !tiers.length) return tiers.length ? tiers[0].k : 'd';
      const a = bw0 / bh0;
      const score = (t) => Math.abs(Math.log(t.r / a));
      const best = Math.min(...tiers.map(score));
      const near = tiers.filter((t) => score(t) <= best + 0.05).sort((x, y) => x.w - y.w);
      const needW = Math.min(bw0 * dprCap(), 2560);
      return (near.find((t) => t.w >= needW * 0.9) || near[near.length - 1]).k;
    };
    let tier = pick();
    // Frames are fetched as small WebP blobs (all of them, ~40-110 KB each) and decoded off the main thread
    // (createImageBitmap) only in a window of WIN frames either side of the wanted one. Drawing <img> frames made Chrome
    // decode each new frame synchronously while committing the canvas (40-60 ms tasks per frame on a 4x-throttled Pixel 7,
    // phone-qa trace); a ready bitmap draws in a few ms. The window keeps at most 2 x (WIN + 2) + 1 decoded frames
    // (~63 MB on the phone tier), never the whole film. Where createImageBitmap is missing or refuses a blob, the frame is
    // decoded through an <img> (img.decode()) and drawn the same way.
    // Decode window (phone parity rule 8, smooth.cjs): AHEAD frames in the direction of travel, BEHIND frames the other way,
    // at most INFLIGHT decodes at once; ~16 bitmaps kept (~60 MB on the phone tier), never the whole film.
    const AHEAD = 10;
    const BEHIND = 3;
    const INFLIGHT = 3;
    const WIN = AHEAD;
    let dir = 1; // +1 scrolling down the film, -1 back up
    let srcs = new Array(count); // per frame: its Blob once fetched
    let bmps = new Map(); // frame -> decoded drawable (ImageBitmap, or <img> as the fallback), only near the wanted frame
    let oldB = new Map(); // the previous tier's drawables keep drawing while a new tier loads (rotation)
    let pending = new Set();
    let gen = 0;
    let loading = false;
    let stage = 0;
    let target = 0;
    let current = 0;
    let drawn = -1;
    let raf = 0;
    let bw = 0;
    let bh = 0;
    let shown = false;
    let lastIm = null; // the drawable on the canvas now
    canvas.dataset.tier = tier; // test hook
    const canBitmap = typeof w.createImageBitmap === 'function';
    const drop = (b) => {
      if (b.close) b.close();
      else if (b.src && b.src.indexOf('blob:') === 0) w.URL.revokeObjectURL(b.src);
    };
    const viaImg = (blob) =>
      new Promise((ok, no) => {
        const im = new Image();
        im.decoding = 'async';
        im.src = w.URL.createObjectURL(blob);
        const done = () => ok(im);
        if (im.decode) im.decode().then(done, () => (im.naturalWidth ? done() : no()));
        else {
          im.onload = done;
          im.onerror = no;
        }
      });
    const decodeFrame = (blob) => (canBitmap ? w.createImageBitmap(blob).catch(() => viaImg(blob)) : viaImg(blob));
    function warm(center) {
      const lo = center - (dir > 0 ? BEHIND : AHEAD) - 2;
      const hi = center + (dir > 0 ? AHEAD : BEHIND) + 2;
      for (const [k, b] of bmps) {
        if (k < lo || k > hi) {
          drop(b);
          bmps.delete(k);
        }
      }
      // the wanted frame first, then outward, the travel side before the other
      const want = [center];
      for (let d0 = 1; d0 <= AHEAD; d0++) {
        want.push(center + d0 * dir);
        if (d0 <= BEHIND) want.push(center - d0 * dir);
      }
      for (const k of want) {
        if (pending.size >= INFLIGHT) break;
        const blob = srcs[k];
        if (!blob || bmps.has(k) || pending.has(k)) continue;
        const g = gen;
        pending.add(k);
        decodeFrame(blob).then(
          (b) => {
            if (g !== gen) return drop(b); // the tier changed meanwhile
            pending.delete(k);
            const now = Math.round(current);
            if (k < now - AHEAD - 2 || k > now + AHEAD + 2) drop(b); // scrolled far away meanwhile
            else {
              bmps.set(k, b);
              if (drawn !== now) draw(now, true); // the exact frame, or a nearer stand-in, is ready
            }
            warm(Math.round(current)); // keep the window filling, INFLIGHT at a time
          },
          () => {
            if (g !== gen) return;
            pending.delete(k);
            srcs[k] = undefined; // an undecodable frame is skipped (its neighbours stand in), never retried every frame
            warm(Math.round(current));
          }
        );
      }
    }
    function draw(i, force) {
      let im = bmps.get(i);
      const exact = !!im;
      for (let k = 1; !im && k < count; k++) im = bmps.get(i - k) || bmps.get(i + k);
      for (let k = 0; !im && k < count; k++) im = oldB.get(i - k) || oldB.get(i + k);
      if (!im || !bw || !bh || (!force && i === drawn) || (im === lastIm && i !== drawn && !exact)) return; // same stand-in: no redraw
      lastIm = im;
      const nw = im.naturalWidth || im.width;
      const nh = im.naturalHeight || im.height;
      if (nw === bw && nh === bh) ctx.drawImage(im, 0, 0); // the usual case: a 1:1 copy, CSS object-fit does the cover
      else {
        const s = Math.max(bw / nw, bh / nh); // a frame of the other tier standing in during a rotation
        const iw = nw * s;
        const ih = nh * s;
        ctx.drawImage(im, (bw - iw) / 2, (bh - ih) / 2, iw, ih);
      }
      drawn = exact ? i : -1; // a stand-in frame is replaced as soon as the exact one is decoded
      canvas.dataset.frame = String(i); // test hook
      if (exact && oldB.size) {
        oldB.forEach(drop); // the new tier draws: the old tier's frames can go
        oldB = new Map();
      }
      if (!shown) {
        shown = true; // the canvas fades in over the poster only once a real frame is on it
        if (onFirst) onFirst();
      }
    }
    // The backing store is the tier's own frame size and every frame is copied 1:1; the canvas element is scaled and
    // cover-cropped by CSS (object-fit:cover, like the poster picture under it). Scaling each frame in drawImage cost a
    // dropped refresh per new frame on a 4x-throttled Pixel 7 (smooth.cjs frame time p95 25.7 ms -> ~9 ms 1:1, as KedaKeto).
    const size = () => {
      const t = tiers.find((x) => x.k === tier);
      if (!t || !canvas.offsetWidth || !canvas.offsetHeight) return;
      if (t.w === bw && t.h === bh) return;
      canvas.width = bw = t.w;
      canvas.height = bh = t.h;
      lastIm = null; // a resized store is blank
      draw(Math.round(current), true);
    };
    // speed kit fetchFrame (2 Dec 2026): a request that never ends is cut after 15 s without a byte and retried once; a 4xx or a loss resolves like a missing frame
    function fetchFrame(url, signal, retry, prio) {
      const c = new AbortController(), stop = () => c.abort();
      let timer = 0; const arm = () => { clearTimeout(timer); timer = setTimeout(stop, 15000); };
      arm(); if (signal) signal.addEventListener('abort', stop, { once: true });
      const u = retry ? url + (url.includes('?') ? '&' : '?') + 'r=1' : url;
      const init = { signal: c.signal }; if (prio) init.priority = prio;
      return fetch(u, init).then((res) => {
        if (!res.ok) throw Object.assign(new Error('Frame unavailable ' + res.status), { gone: res.status < 500 });
        arm();
        const rd = res.body && res.body.getReader ? res.body.getReader() : null;
        if (!rd) return res.blob();
        const parts = [];
        const pump = () => rd.read().then(({ done, value }) => {
          if (done) return new Blob(parts, { type: res.headers.get('content-type') || '' });
          parts.push(value); arm(); return pump();
        });
        return pump();
      }).finally(() => { clearTimeout(timer); if (signal) signal.removeEventListener('abort', stop); })
        .catch((e) => { if (retry || (signal && signal.aborted)) throw e; return fetchFrame(url, signal, 1, prio); });
    }
    const load = (i, g) =>
      new Promise((res) => {
        if (i === undefined || i < 0 || i >= count || srcs[i]) {
          res();
          return;
        }
        // a missing frame must never stall the page
        fetchFrame(canvas.dataset.base + tier + '/f_' + String(i + 1).padStart(pad, '0') + '.webp')
          .then(
            (blob) => {
              if (blob && g === gen) {
                srcs[i] = blob;
                if (Math.abs(i - Math.round(current)) <= WIN) warm(Math.round(current)); // a frame near the wanted one
              }
              res();
            },
            () => res()
          );
      });
    // preload(): the whole tier as compressed Blobs, once: frames 0-11 and the last at once, then the rest in order, 6 at a
    // time (phone parity rule 8: the film never touches the network while the visitor scrolls). Frame 0 paints first.
    async function preload() {
      if (stage >= 2 || !count) return;
      const g = gen;
      stage = 2;
      const order = [];
      for (let i = 0; i < Math.min(12, count); i++) order.push(i);
      if (count > 12) order.push(count - 1);
      for (let i = 12; i < count - 1; i++) order.push(i);
      if (!loading) {
        loading = true;
        await load(order.shift(), g);
        if (g !== gen) return;
        size();
        warm(Math.round(current)); // frame 0 (or the nearest loaded one) is decoded, drawn, and the canvas fades in
      }
      await Promise.all(
        Array.from({ length: 6 }, async () => {
          while (order.length && g === gen) await load(order.shift(), g);
        })
      );
      if (g !== gen) return;
      drawn = -1;
      warm(Math.round(current));
      draw(Math.round(current));
    }
    // the box turned (rotation, a window dragged from wide to tall): switch tier, keep drawing the old frames meanwhile
    const reflow = () => {
      const t = pick();
      if (t !== tier) {
        const was = stage;
        oldB.forEach(drop);
        oldB = bmps;
        bmps = new Map();
        pending = new Set();
        srcs = new Array(count);
        tier = t;
        canvas.dataset.tier = t;
        gen += 1;
        stage = 0;
        loading = false;
        bw = 0; // the next size() reallocates for the new tier's density and redraws
        if (was) preload();
      }
      size();
    };
    if (count) {
      const later = debounce(reflow, 160);
      if ('ResizeObserver' in w) new w.ResizeObserver(later).observe(canvas);
      else w.addEventListener('resize', later, { passive: true });
    }
    return {
      count,
      preload,
      tier: () => tier,
      // the film frame is the scroll position, rounded: no smoothing (copy and window may glide, the film does not)
      set(p) {
        const i = Math.round(clamp(p, 0, 1) * (count - 1));
        if (i !== current) dir = i > current ? 1 : -1;
        target = current = i;
        warm(i);
        draw(i);
      },
    };
  }

  /* ───────────── 8b. closing film (the beach fire) behind "Your intention": plays only while on screen ───────────── */

  // Every device, Reduce Motion on or off (a slow, ambient film), with the same pause control as the card films; a refused
  // autoplay (iOS Low Power Mode) shows Play instead of a still that never moves.
  function initBeginFilm() {
    const video = $('.begin__video[data-src]');
    if (!video || saveData || !hasIO) return;
    const btn = $('.begin__vtoggle');
    let visible = false;
    let paused = false;
    const setBtn = () => {
      if (!btn) return;
      btn.hidden = false;
      btn.classList.toggle('is-paused', paused);
      btn.setAttribute('aria-label', paused ? btn.dataset.labelPlay : btn.dataset.labelPause);
    };
    const sync = () => {
      if (visible && !paused && !d.hidden) {
        if (!video.getAttribute('src')) {
          video.addEventListener(
            'playing',
            () => {
              video.classList.add('on');
              if (btn) btn.hidden = false;
            },
            { once: true }
          );
          video.src = (!MQ.desktop.matches && video.dataset.srcM) || video.dataset.src;
        }
        const p = video.play();
        if (p && p.catch)
          p.catch((err) => {
            if (err && err.name === 'AbortError') return; // paused again before it started: not a refusal
            paused = true;
            setBtn();
          });
      } else if (!video.paused) {
        video.pause();
      }
    };
    if (btn) {
      btn.addEventListener('click', () => {
        paused = !paused;
        setBtn();
        sync(); // a tap is a user gesture: play() is allowed now
      });
    }
    new IntersectionObserver(
      (entries) => {
        visible = entries[0].isIntersecting;
        sync();
      },
      { rootMargin: '200px 0px', threshold: 0 }
    ).observe(video.closest('.begin'));
    d.addEventListener('visibilitychange', sync);
  }

  /* ───────────── 8. smoke in .begin: one WebGL fragment shader, fbm domain warp after Inigo Quilez ─────────────
     Every device with motion allowed (not emitted while the closing film exists). Quarter resolution, capped DPR, about 30 fps,
     paused off-screen and in hidden tabs. If WebGL is not available the canvas is simply hidden. */

  function initSmoke() {
    const canvas = $('canvas.smoke');
    if (!canvas) return;
    const hide = () => {
      canvas.style.display = 'none';
    };
    // autonomous (it moves by itself): off with Reduce Motion; on phones too (phone parity), at the same quarter resolution
    if (!motion || !hasIO || !('ResizeObserver' in w)) {
      hide();
      return;
    }
    const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
    const FRAG = [
      '#ifdef GL_FRAGMENT_PRECISION_HIGH',
      'precision highp float;',
      '#else',
      'precision mediump float;',
      '#endif',
      'uniform vec2 uRes;uniform float uTime;',
      'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
      'float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);',
      'return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}',
      'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return v;}',
      'void main(){',
      'vec2 uv=gl_FragCoord.xy/uRes;',
      'vec2 s=vec2(uv.x*uRes.x/uRes.y,uv.y)*vec2(2.1,.8);', // finer across than along: the wisps stand tall
      'float t=uTime;',
      's.y-=t*.035;', // the field slides down under the pixels, so the wisps rise
      'vec2 q=vec2(fbm(s+vec2(0.,t*.016)),fbm(s+vec2(5.2,1.3)));',
      'vec2 r=vec2(fbm(s+2.4*q+vec2(1.7,9.2)+t*.024),fbm(s+2.4*q+vec2(8.3,2.8)-t*.02));',
      'float f=fbm(s+2.8*r);',
      'float wisp=smoothstep(.34,.8,f)*(.45+.55*r.x);',
      'float rise=smoothstep(0.,.14,uv.y)*(1.-smoothstep(.4,.98,uv.y));', // born low, gone before the top
      'float side=mix(1.,.38,smoothstep(.42,.6,uv.x));', // thinner behind the picker on the right, so its small print keeps AA contrast
      'float a=wisp*rise*side*.5;',
      'vec3 col=mix(vec3(.70,.65,.60),vec3(.94,.90,.84),f);', // warm grey
      'gl_FragColor=vec4(col*a,a);}',
    ].join('\n');
    const section = canvas.closest('.begin') || canvas.parentNode;
    const opts = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false };
    const OFF = 0;
    const COMPILING = 1;
    const READY = 2;
    const FAILED = 3;
    let phase = OFF;
    let gl = null;
    let par = null;
    let prog = null;
    let uRes = null;
    let uTime = null;
    let visible = false;
    let raf = 0;
    let lastDraw = 0;
    let elapsed = 0;
    let cssW = 0;
    let cssH = 0;
    let dirty = true;

    const fail = () => {
      phase = FAILED;
      hide();
    };
    // Step 1, in idle time after load: create the context and hand the shaders to the driver. Nothing is queried here,
    // so with KHR_parallel_shader_compile the compilation never blocks a frame.
    function begin() {
      if (phase !== OFF) return;
      try {
        gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
      } catch (err) {
        gl = null;
      }
      if (!gl) {
        fail();
        return;
      }
      par = gl.getExtension('KHR_parallel_shader_compile');
      const shader = (type, src) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        return sh;
      };
      prog = gl.createProgram();
      gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      phase = COMPILING;
      poll();
    }
    // Step 2: wait for the driver, then finish the set-up.
    function poll() {
      if (phase !== COMPILING || !gl || gl.isContextLost()) return;
      if (par && !gl.getProgramParameter(prog, par.COMPLETION_STATUS_KHR)) {
        w.setTimeout(poll, 80);
        return;
      }
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        fail();
        return;
      }
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); // one triangle covers the canvas
      const loc = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      uRes = gl.getUniformLocation(prog, 'uRes');
      uTime = gl.getUniformLocation(prog, 'uTime');
      gl.disable(gl.DEPTH_TEST);
      gl.clearColor(0, 0, 0, 0);
      dirty = true;
      phase = READY;
      kick();
    }
    function resize() {
      dirty = false;
      const scale = 0.25 * Math.min(w.devicePixelRatio || 1, 2); // quarter resolution, DPR capped at 2
      const bw = Math.max(2, Math.round(cssW * scale));
      const bh = Math.max(2, Math.round(cssH * scale));
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      gl.viewport(0, 0, bw, bh);
      gl.uniform2f(uRes, bw, bh);
    }
    const running = () => phase === READY && visible && !d.hidden && cssW > 0 && cssH > 0;
    function draw(now) {
      raf = 0;
      if (!running()) return;
      raf = w.requestAnimationFrame(draw);
      const dt = now - lastDraw;
      if (dt < 32) return; // about 30 fps
      lastDraw = now;
      elapsed += Math.min(dt, 100);
      if (dirty) resize();
      gl.uniform1f(uTime, elapsed / 1000);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function kick() {
      if (phase === OFF && visible) run('smoke', begin); // reached before the idle set-up ran
      if (!raf && running()) raf = w.requestAnimationFrame(draw);
    }
    const idle = w.requestIdleCallback ? (fn) => w.requestIdleCallback(fn, { timeout: 4000 }) : (fn) => w.setTimeout(fn, 1500);
    const prepare = () => idle(() => run('smoke', begin));
    if (d.readyState === 'complete') prepare();
    else w.addEventListener('load', prepare, { once: true });
    new w.ResizeObserver((entries) => {
      const r = entries[entries.length - 1].contentRect;
      cssW = r.width;
      cssH = r.height;
      dirty = true;
      kick();
    }).observe(canvas);
    new IntersectionObserver(
      (entries) => {
        visible = entries[entries.length - 1].isIntersecting;
        kick();
      },
      { rootMargin: '15% 0px' }
    ).observe(section);
    d.addEventListener('visibilitychange', kick);
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (phase !== FAILED) phase = OFF;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      if (phase === OFF) run('smoke', begin);
    });
  }

  /* ───────────── 9c. floating "Message Janine" pill (phones): after the first screen, away over .begin and the footer ───────────── */

  function initFab() {
    const fab = $('.wa-fab');
    if (!fab) return;
    const first = $('.hero, .xhead, .nf');
    const enders = $$('.begin, .xcta, .site-footer');
    const terras = $$('.card--terra, .purpose, .xcta--terra'); // the pill is terracotta: over these it turns shell so it keeps its shape
    let showAt = 200;
    let zones = [];
    let terraZones = [];
    let shown = false;
    let onTerra = false;
    onFrame(
      () => {
        // the home hero is pinned (phone parity): the pill arrives as the stage is released, not part-way through the film
        if (!first) showAt = 200;
        else if (first.classList.contains('hero')) showAt = docTop(first) + first.offsetHeight - view.vh;
        else showAt = docTop(first) + first.offsetHeight * 0.85;
        const span = (el) => {
          const t = docTop(el);
          return [t, t + el.offsetHeight];
        };
        zones = enders.map(span);
        terraZones = terras.map(span);
      },
      (y) => {
        const bandTop = y + view.vh - 96; // the strip of the viewport where the pill sits
        const bandBottom = y + view.vh - 12;
        const over = (z) => z[0] < bandBottom && z[1] > bandTop;
        const show = y > showAt && !zones.some(over);
        if (show !== shown) {
          shown = show;
          fab.classList.toggle('show', show);
        }
        const terra = terraZones.some(over);
        if (terra !== onTerra) {
          onTerra = terra;
          fab.classList.toggle('on-terra', terra);
        }
      }
    );
  }

  /* ───────────── touch equivalent of a hover reveal: press and hold (phone-parity patterns §10, ROOTS cards) ─────────────
     Prefetch at 120 ms, show at 250 ms while the finger stays down; a move of more than 10 px is a scroll and cancels; the
     click that ends a hold is swallowed for 700 ms (a hold is not a tap); a plain tap still does the primary action. */

  function holdToPreview(el, { show, hide, prefetch }) {
    let timer = 0;
    let pre = 0;
    let held = false;
    let touching = false;
    let x0 = 0;
    let y0 = 0;
    let quiet = 0;
    const release = () => {
      w.clearTimeout(timer);
      w.clearTimeout(pre);
      touching = false;
      if (held) {
        held = false;
        hide();
        quiet = w.performance.now() + 700;
      }
    };
    el.addEventListener(
      'touchstart',
      (e) => {
        quiet = 0;
        if (e.touches.length !== 1) {
          release();
          return;
        }
        touching = true;
        x0 = e.touches[0].clientX;
        y0 = e.touches[0].clientY;
        pre = w.setTimeout(() => prefetch && prefetch(), 120); // a swipe that starts here fetches nothing
        timer = w.setTimeout(() => {
          held = true;
          show();
        }, 250);
      },
      { passive: true }
    );
    el.addEventListener(
      'touchmove',
      (e) => {
        const p = e.touches[0];
        if (p && Math.hypot(p.clientX - x0, p.clientY - y0) > 10) release();
      },
      { passive: true }
    );
    el.addEventListener('touchend', release, { passive: true });
    el.addEventListener('touchcancel', release, { passive: true });
    el.addEventListener(
      'click',
      (e) => {
        if (w.performance.now() < quiet) {
          e.preventDefault();
          e.stopPropagation();
          quiet = 0;
        }
      },
      true
    );
    el.addEventListener('contextmenu', (e) => {
      if (touching || held || w.performance.now() < quiet) e.preventDefault();
    });
  }

  /* ───────────── v2. hero rail: hovering (fine pointer), holding (touch) or focusing an experience shows it in the arch ─────────────
     Every device (phone parity). The four layers live in a <template>; they are added (and their photos fetched) the first
     time the pointer reaches the rail or a finger rests on an experience. A tap still opens the experience's card. */

  function initRail() {
    const hero = $('.hero');
    const rail = hero && $('.rail', hero);
    const tpl = hero && $('template.hero__alts', hero);
    if (!rail || !tpl) return;
    const media = $('.hero__media', hero);
    let layers = null;
    const ensure = () => {
      if (layers) return;
      media.insertBefore(tpl.content.cloneNode(true), $('.hero__scrim', media));
      layers = $$('.hero__alt', media);
    };
    const show = (id) => {
      if (w.scrollY >= 40) return; // only over the closed window
      ensure();
      layers.forEach((l) => l.classList.toggle('on', l.dataset.alt === id));
    };
    const hide = () => layers && layers.forEach((l) => l.classList.remove('on'));
    const pick = (e) => (e.target instanceof Element ? e.target.closest('[data-rail]') : null);
    if (MQ.fine.matches) {
      rail.addEventListener('pointerenter', ensure);
      rail.addEventListener('pointerover', (e) => {
        const a = pick(e);
        if (a) show(a.dataset.rail);
      });
      rail.addEventListener('pointerleave', hide);
    }
    rail.addEventListener('focusin', (e) => {
      const a = pick(e);
      // keyboard focus only: a finger focuses the link too (Android), and that must not keep a preview on after a hold
      if (a && a.matches(':focus-visible')) show(a.dataset.rail);
    });
    rail.addEventListener('focusout', (e) => {
      if (!rail.contains(e.relatedTarget)) hide();
    });
    $$('[data-rail]', rail).forEach((a) => holdToPreview(a, { prefetch: ensure, show: () => show(a.dataset.rail), hide }));
    onFrame(null, (y) => {
      if (y > 40) hide(); // opening the arch always shows the main film
    });
  }

  /* ───────────── marquee: a finger resting on it pauses it, the touch twin of the hover pause (phone-parity §13) ───────────── */

  function initMarquee() {
    const bands = $$('.marquee');
    if (!bands.length) return;
    watchLive(bands);
    bands.forEach((m) => {
      const hold = (on) => () => m.classList.toggle('is-held', on);
      m.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse') hold(true)();
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => m.addEventListener(ev, hold(false)));
    });
  }

  /* ───────────── v2. magnetic buttons (Olivier Larose "Magnetic button"): the main calls to action lean toward the pointer ───────────── */

  function initMagnets() {
    if (!motion || !MQ.fine.matches) return;
    $$('.btn--hero, .site-header .btn, .partner .btn, .purpose .btn, .begin .btn').forEach((el) => {
      let r = null;
      el.classList.add('magnet');
      el.addEventListener('pointerenter', () => {
        r = el.getBoundingClientRect(); // measured at rest: the translate below never feeds back into it
      });
      el.addEventListener('pointermove', (e) => {
        if (!r) r = el.getBoundingClientRect();
        el.classList.add('pull');
        el.style.translate = `${((e.clientX - r.left - r.width / 2) * 0.22).toFixed(1)}px ${((e.clientY - r.top - r.height / 2) * 0.34).toFixed(1)}px`;
      });
      el.addEventListener('pointerleave', () => {
        r = null;
        el.classList.remove('pull');
        el.style.translate = '';
      });
    });
  }

  /* ───────────── phones: the quiet first screen (Nico, 2026-10-04) ─────────────
     Below 1000px the hero opens on the film, the headline and Message Janine. A tap on the hero (anywhere that is not a
     link or a control) or on the + button shows the line, the guide, the four experiences and the award line (main.css
     .is-more); tapping again hides them. fitArch then re-measures, and the window glides so the float stays above the text. */

  function initHeroMore() {
    const hero = $('.hero');
    const btn = hero && $('.hero__more', hero);
    const stage = hero && $('.hero__stage', hero);
    if (!btn || !stage) return;
    const set = (open) => {
      hero.classList.toggle('is-more', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? btn.dataset.labelClose : btn.dataset.labelOpen);
      remeasure();
    };
    btn.addEventListener('click', () => set(!hero.classList.contains('is-more')));
    stage.addEventListener('click', (e) => {
      if (MQ.desktop.matches || !(e.target instanceof Element) || e.target.closest('a, button, input, label, .rail')) return;
      set(!hero.classList.contains('is-more'));
    });
  }

  /* ───────────── phones: every hover becomes scroll animation (phone parity rule 7, Nico 2026-10-04) ─────────────
     On touch screens each element with a desktop hover pose gets --k, 0..1: 1 as it crosses the middle of the screen,
     easing to 0 towards the edges (k = 1 - c², c = distance from the middle over half a screen plus half the element),
     written once per scroll frame (all reads, then all writes). main.css turns --k into the pose desktop shows on hover.
     Rail items use their place across the rail, which scrolls sideways. Desktop (fine pointer) keeps its real hovers;
     a fine pointer appearing clears every --k. It follows the visitor's own scroll, so it also runs with Reduce Motion. */

  function initScrollPose() {
    const touch = mq('(hover: none) and (pointer: coarse)');
    const els = $$('.mrow__btn, .others a, .link, .btn--solid, .btn--light, .btn--terra, .footer__grid li a, .footer__contact a, .crumbs a, .card__vtoggle, .rail__item, .sv__open');
    if (!els.length || !hasIO) return;
    const live = new Set();
    let on = false;
    let raf = 0;
    const frame = () => {
      raf = 0;
      if (!on) return;
      const vh = w.innerHeight;
      const out = [];
      for (const el of live) {
        const r = el.getBoundingClientRect();
        let c;
        if (el.classList.contains('rail__item')) {
          const box = (el.closest('.rail__list') || el).getBoundingClientRect();
          c = (r.left + r.width / 2 - (box.left + box.width / 2)) / (box.width / 2 + r.width / 2);
        } else {
          c = (r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2);
        }
        c = clamp(c, -1, 1);
        out.push([el, 1 - c * c]);
      }
      for (const [el, k] of out) el.style.setProperty('--k', k.toFixed(3));
    };
    const queueFrame = () => {
      if (on && !raf) raf = w.requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) live.add(e.target);
          else {
            live.delete(e.target);
            e.target.style.setProperty('--k', '0');
          }
        }
        queueFrame();
      },
      { rootMargin: '12% 0px' }
    );
    const sync = () => {
      if (touch.matches && !on) {
        on = true;
        els.forEach((el) => io.observe(el));
      } else if (!touch.matches && on) {
        on = false;
        io.disconnect();
        live.clear();
        els.forEach((el) => el.style.removeProperty('--k'));
      }
      queueFrame();
    };
    w.addEventListener('scroll', queueFrame, { passive: true, capture: true }); // capture: the rail scrolls sideways
    w.addEventListener('resize', queueFrame, { passive: true });
    if (touch.addEventListener) touch.addEventListener('change', sync);
    else if (touch.addListener) touch.addListener(sync);
    sync();
  }

  /* ───────────── 0. motion libraries, on demand ─────────────
     Phone parity (2026-10-03): GSAP + ScrollTrigger (about 45 KB gzip) load on EVERY device that has the hero, Reduce Motion
     on or off: they drive the pinned scroll film, and a phone without them would get a static hero. The home page preloads
     them in <head>. Lenis (smooth wheel) loads only on desktop-size screens with a fine pointer and motion allowed; the screen
     size (not the window) decides, so a desktop window that starts narrow still has it when it is widened. */

  function loadMotionLibs(done) {
    if (!SELF) return;
    const names = [];
    if ($('.hero') && !hasGsap()) names.push('gsap.min.js', 'ScrollTrigger.min.js');
    const big = MQ.desktop.matches || Math.max(w.screen.width || 0, w.screen.height || 0) >= 1000;
    if (big && motion && MQ.fine.matches && !w.Lenis) names.push('lenis.min.js');
    if (!names.length) {
      done();
      return;
    }
    const base = SELF.replace(/[^/]*$/, ''); // ".../assets/js/main.js?v=…" -> ".../assets/js/"
    let left = names.length;
    const settle = () => {
      left -= 1;
      if (!left) done();
    };
    names.forEach((name) => {
      const el = d.createElement('script');
      el.src = base + name;
      el.async = false; // run in insertion order: GSAP before ScrollTrigger
      el.onload = settle;
      el.onerror = settle; // a missing library leaves the page in its plain, working state
      d.head.appendChild(el);
    });
  }

  /* ═════════════ SECTION UPGRADE 2026-11-18 (CURRENT-WORK.md) ═════════════
     How it works, experience finder, figure strip, ARUBA band, moments gallery, ask panel. Every effect the visitor drives
     (scroll, tap, hover, typing) runs at every width and with Reduce Motion on; only the count-up, the rotating placeholder
     and the word-by-word answer are autonomous, and without `motion` they show their final state at once. */

  /* ───────────── u1. how it works: the timeline line draws with the scroll; markers fill as it reaches them ───────────── */

  function initTimeline() {
    const tl = $('.tl');
    const rail = tl && $('.tl__rail', tl);
    if (!rail) return;
    const steps = $$('.tl__step', tl);
    const nums = steps.map((s) => $('.tl__num', s));
    let top = 0;
    let h = 1;
    let marks = [];
    let last = -1;
    onFrame(
      () => {
        top = docTop(rail);
        h = Math.max(1, rail.offsetHeight);
        marks = nums.map((n) => {
          const r = n.getBoundingClientRect();
          return r.top + view.y + r.height / 2 - top;
        });
      },
      (y) => {
        const p = clamp((y + view.vh * 0.62 - top) / h, 0, 1);
        const v = Math.round(p * 1000) / 1000;
        if (v === last) return;
        last = v;
        tl.style.setProperty('--tp', v);
        steps.forEach((s, i) => s.classList.toggle('is-reached', p * h >= marks[i] - 4));
      }
    );
  }

  /* ───────────── u2. how it works: intention -> place and party -> the arrival pass and its WhatsApp message ───────────── */

  function initFlow() {
    const el = $('[data-flow]');
    if (!el) return;
    const state = {};
    const reply = $('[data-flow-reply]', el);
    const replyText = $('[data-flow-reply-text]', el);
    const sum = $('[data-flow-summary]', el);
    const send = $('[data-flow-send]', el);
    const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
    const render = () => {
      const parts = ['intention', 'place', 'party'].map((k) => state[k]).filter(Boolean);
      if (sum) {
        const shaped = ['place', 'party'].some((k) => state[k]);
        sum.textContent = shaped ? cap(parts.map((p) => p.label).join(' · ')) : sum.dataset.empty;
        sum.classList.toggle('is-empty', !shaped);
      }
      $$('[data-pass]', el).forEach((dd) => {
        const s = state[dd.dataset.pass];
        dd.textContent = s ? cap(s.label) : dd.dataset.empty;
        dd.classList.toggle('is-empty', !s);
      });
      if (send) {
        const text = parts.length ? [el.dataset.greeting].concat(parts.map((p) => p.sentence), [el.dataset.closing]).join(' ') : el.dataset.generic;
        send.href = el.dataset.wa + '?text=' + encodeURIComponent(text);
      }
    };
    el.addEventListener('change', (e) => {
      const input = e.target;
      if (!(input instanceof HTMLInputElement) || input.type !== 'radio') return;
      const key = input.name.replace('flow-', '');
      state[key] = { label: input.dataset.label, sentence: input.dataset.sentence };
      const track = input.closest('.seg__track');
      if (track) {
        const i = $$('input', track).indexOf(input);
        const cols = parseInt(w.getComputedStyle(track).getPropertyValue('--cols'), 10) || 1;
        track.style.setProperty('--x', i % cols);
        track.style.setProperty('--y', Math.floor(i / cols));
        track.classList.add('is-set');
      }
      if (key === 'intention' && reply && replyText) {
        replyText.textContent = input.dataset.sentence;
        reply.hidden = false;
        reply.classList.remove('is-new');
        void reply.offsetWidth; // restart the short rise of the reply bubble
        reply.classList.add('is-new');
      }
      render();
    });
    render();
  }

  /* ───────────── u3. experience finder: tabs (roving tabindex, arrows), sliding pill, arch window ───────────── */

  function initFinder() {
    const f = $('[data-finder]');
    if (!f) return;
    const tabs = $$('[role="tab"]', f);
    const panels = tabs.map((t) => d.getElementById(t.getAttribute('aria-controls')));
    const scroller = $('.tabs__scroll', f);
    const track = $('.tabs__track', f);
    const list = $('.tabs__list', f);
    const pill = $('.tabs__pill', f);
    const note = $('[data-finder-note]', f);
    const views = $$('.fv', f);
    let active = Math.max(0, tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true'));
    let preview = null;

    const placePill = () => {
      const t = tabs[active];
      if (!pill || !t) return;
      const l = list.offsetLeft + t.offsetLeft;
      const tp = list.offsetTop + t.offsetTop;
      const r = track.clientWidth - l - t.offsetWidth;
      const b = track.clientHeight - tp - t.offsetHeight;
      pill.style.clipPath = `inset(${tp}px ${r}px ${b}px ${l}px round 999px)`;
    };
    const showView = () => {
      const panel = panels[active];
      if (!panel) return;
      const open = $('.mrow.is-open', panel);
      const row = preview && panel.contains(preview) ? preview : open || $('.mrow', panel);
      const key = row ? row.dataset.view : '';
      views.forEach((v) => v.classList.toggle('is-on', v.dataset.view === key));
    };
    const reveal = (t) => {
      if (!scroller) return;
      const s = scroller.getBoundingClientRect();
      const r = t.getBoundingClientRect();
      const pad = 16;
      const dx = r.left < s.left + pad ? r.left - s.left - pad : r.right > s.right - pad ? r.right - s.right + pad : 0;
      if (dx) scroller.scrollBy({ left: dx, behavior: motion ? 'smooth' : 'auto' });
    };
    const activate = (i, focus) => {
      active = i;
      tabs.forEach((t, k) => {
        t.setAttribute('aria-selected', k === i ? 'true' : 'false');
        t.tabIndex = k === i ? 0 : -1;
      });
      panels.forEach((p, k) => {
        if (p) p.hidden = k !== i;
      });
      if (note && panels[i]) note.textContent = panels[i].dataset.note || '';
      const first = panels[i] && $('.mrow__btn', panels[i]);
      if (first && !$('.mrow.is-open', panels[i])) first.click();
      preview = null;
      placePill();
      showView();
      reveal(tabs[i]);
      if (focus) tabs[i].focus();
      remeasure();
    };
    tabs.forEach((t, i) => t.addEventListener('click', () => activate(i, false)));
    f.addEventListener('keydown', (e) => {
      const i = tabs.indexOf(e.target);
      if (i < 0) return;
      const k = e.key;
      const n = tabs.length;
      const next = k === 'ArrowRight' ? (i + 1) % n : k === 'ArrowLeft' ? (i - 1 + n) % n : k === 'Home' ? 0 : k === 'End' ? n - 1 : -1;
      if (next < 0) return;
      e.preventDefault();
      activate(next, true);
    });
    // the arch window follows the row being pointed at or focused; otherwise the open row, otherwise the first row
    f.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse' || !(e.target instanceof Element)) return;
      const row = e.target.closest('.mrow');
      if (row && row !== preview) {
        preview = row;
        showView();
      }
    });
    const panelsBox = $('.finder__panels', f);
    if (panelsBox) panelsBox.addEventListener('pointerleave', () => {
      preview = null;
      showView();
    });
    f.addEventListener('focusin', (e) => {
      const row = e.target instanceof Element ? e.target.closest('.mrow') : null;
      if (row) {
        preview = row;
        showView();
      }
    });
    // the accordion (initAccordions, on document) runs after this listener: read the new state one frame later
    f.addEventListener('click', (e) => {
      if (e.target instanceof Element && e.target.closest('.mrow__btn')) w.requestAnimationFrame(showView);
    });
    activate(active, false);
    w.addEventListener('resize', debounce(placePill, 120), { passive: true });
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(placePill);
  }

  /* ───────────── u4. manifesto figures: count up once when reached (autonomous: final values without motion) ───────────── */

  function initFigures() {
    const vals = $$('.fig__v[data-count]');
    if (!vals.length || !motion || !hasIO) return;
    const run1 = (el) => {
      const to = parseInt(el.dataset.count, 10);
      const from = parseInt(el.dataset.from, 10) || 0;
      const t0 = w.performance.now();
      const ms = 1600;
      const step = (now) => {
        const t = clamp((now - t0) / ms, 0, 1);
        el.textContent = String(Math.round(from + (to - from) * easeOut(t)));
        if (t < 1) w.requestAnimationFrame(step);
      };
      w.requestAnimationFrame(step);
    };
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          run1(e.target);
        }
      },
      { rootMargin: '0px 0px -12% 0px' }
    );
    vals.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < view.vh && r.bottom > 0) return; // already on screen at load: leave the final value
      el.textContent = el.dataset.from || '0';
      io.observe(el);
    });
  }

  /* ───────────── u5. ARUBA: the sand cover grows about a point inside one letter's stem until the photo fills the screen ─────────────
     The cover is a canvas redrawn on every scroll frame (sand, then the word cut out with destination-out, scaled by the
     zoom), so the letters stay sharp at any scale in every engine and the stem is measured with the very same text drawing.
     The zoom point is the centre of the largest rectangle with the screen's proportions that lies wholly inside a letter;
     the scale that makes that rectangle the whole screen ends the zoom. It runs over the first 75 % of the runway, then holds.
     Scroll-driven: every device, Reduce Motion on or off. */

  function initBandWord() {
    const band = $('.band');
    const stage = band && $('.band__stage', band);
    const cover = stage && $('canvas.band__cover', stage);
    const photo = stage && $('.band__photo', stage);
    const ctx = cover && cover.getContext('2d');
    if (!ctx) return;
    const word = cover.dataset.word || 'ARUBA';
    let W = 0;
    let H = 0;
    let dpr = 1;
    let fs = 0;
    let base = 0;
    let family = 'serif';
    let sand = '#F3EADB';
    let fit = null;
    let top = 0;
    let runway = 1;
    let last = '';

    const draw = (s, tx, ty) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = sand;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * tx, dpr * ty);
      ctx.font = `400 ${fs}px ${family}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#000';
      ctx.fillText(word, W / 2, base);
      ctx.globalCompositeOperation = 'source-over';
    };

    const locate = () => {
      W = stage.clientWidth;
      H = stage.clientHeight;
      if (!W || !H) return;
      const cs = w.getComputedStyle(stage);
      family = cs.getPropertyValue('--display').trim() || 'serif';
      sand = cs.getPropertyValue('--sand').trim() || sand;
      dpr = Math.min(w.devicePixelRatio || 1, 2);
      cover.width = Math.round(W * dpr);
      cover.height = Math.round(H * dpr);
      const cv = d.createElement('canvas');
      cv.width = W;
      cv.height = H;
      const mc = cv.getContext('2d', { willReadFrequently: true });
      if (!mc) return;
      mc.font = `400 100px ${family}`;
      const m = mc.measureText(word);
      const capR = (m.actualBoundingBoxAscent || 70) / 100;
      fs = Math.min((W * 0.88) / (m.width / 100), (H * 0.46) / capR);
      const cap = fs * capR;
      base = Math.round(H * 0.47 + cap / 2);
      mc.font = `400 ${fs}px ${family}`;
      mc.textAlign = 'center';
      mc.textBaseline = 'alphabetic';
      mc.fillStyle = '#000';
      mc.fillText(word, W / 2, base);
      const px = mc.getImageData(0, 0, W, H).data;
      // summed-area table of filled pixels: any rectangle is checked in O(1)
      const S = new Uint32Array((W + 1) * (H + 1));
      for (let y = 0; y < H; y++) {
        let row = 0;
        for (let x = 0; x < W; x++) {
          row += px[(y * W + x) * 4 + 3] > 200 ? 1 : 0;
          S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row;
        }
      }
      const full = (x0, y0, x1, y1) => {
        if (x0 < 0 || y0 < 0 || x1 > W || y1 > H) return false;
        const n = S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0];
        return n === (x1 - x0) * (y1 - y0);
      };
      // Nico, 12 Dec 2026: "The thing I do like from the other one is that it goes in through the U." Search only inside the U
      // (same span limit as src/range/band.js).
      let xa = 1;
      let xb = W - 1;
      const ui = word.indexOf('U');
      if (ui >= 0) {
        const start = W / 2 - mc.measureText(word).width / 2;
        xa = Math.max(1, Math.floor(start + mc.measureText(word.slice(0, ui)).width));
        xb = Math.min(W - 1, Math.ceil(start + mc.measureText(word.slice(0, ui + 1)).width));
      }
      let best = null;
      const y0 = Math.max(1, Math.round(base - cap));
      for (let y = y0; y < base; y += 2) {
        for (let x = xa; x < xb; x += 2) {
          if (!full(x, y, x + 1, y + 1)) continue;
          // one pixel to spare on every side (anti-aliased edges)
          const fits = (k) => {
            const hx = Math.max(1, Math.round((k * W) / 2));
            const hy = Math.max(1, Math.round((k * H) / 2));
            return full(x - hx - 1, y - hy - 1, x + hx + 1, y + hy + 1);
          };
          if (best && !fits(best.k)) continue;
          let lo = best ? best.k : 0;
          let hi = 0.5;
          for (let it = 0; it < 12; it++) {
            const mid = (lo + hi) / 2;
            if (fits(mid)) lo = mid;
            else hi = mid;
          }
          if (lo > 0 && (!best || lo > best.k)) best = { k: lo, x, y };
        }
      }
      fit = best ? { s: 1.04 / best.k, ox: best.x + 0.5, oy: best.y + 0.5 } : null;
      last = '';
      draw(1, 0, 0);
      queue();
    };

    onFrame(
      () => {
        top = docTop(band);
        runway = Math.max(1, band.offsetHeight - stage.offsetHeight);
        if (stage.clientWidth !== W || Math.abs(stage.clientHeight - H) > 60) locate();
      },
      (y) => {
        if (!fit || y + view.vh < top || y > top + runway + view.vh) return;
        const p = clamp((y - top) / runway, 0, 1);
        const z = clamp(p / 0.75, 0, 1);
        const e = z * z * (3 - 2 * z);
        const s = Math.exp(Math.log(fit.s) * e);
        const f = (s - 1) / (fit.s - 1);
        const tx = fit.ox + (W / 2 - fit.ox) * f - fit.ox * s;
        const ty = fit.oy + (H / 2 - fit.oy) * f - fit.oy * s;
        const key = s.toFixed(4) + ',' + tx.toFixed(1) + ',' + ty.toFixed(1);
        if (key === last) return;
        last = key;
        draw(s, tx, ty);
        if (photo) photo.style.setProperty('--ps', (1.12 - 0.12 * e).toFixed(4));
      }
    );
    // the word is drawn with the display face: measure again once it has loaded
    if (d.fonts && d.fonts.load) d.fonts.load('400 100px Boska').then(locate, locate);
    else locate();
  }

  /* ───────────── u6. moments: pinned film strip (round 3, 19 Nov 2026; 21st.dev 24623 ported) ─────────────
     The section's runway drives the track one way: the first photo starts at the left margin and the last ends at the right
     margin at 85 % of the runway, holding for the last 15 % (no empty half-screen at either end). A focus point travels with
     it from the first photo's centre to the last one's; the photo under it is in focus and its line and tag show in the
     rail. Dragging or swiping sideways, a tap on a photo and the arrow keys all move the PAGE scroll, so the scroll position
     stays the one source of truth. Runs at every width and with Reduce Motion on (it is driven by the visitor). */

  function initFilm() {
    const film = $('[data-mfilm]');
    const stage = film && $('.mfilm__stage', film);
    const view = stage && $('.mfilm__view', stage);
    const track = view && $('.mfilm__track', view);
    if (!track) return;
    const items = $$('.mfilm__item', track);
    const btns = items.map((li) => $('.mfilm__btn', li));
    const caps = items.map((li) => $('.mfilm__cap', li));
    const noEl = $('[data-mfilm-no]', film);
    const lineEl = $('[data-mfilm-line]', film);
    const tagEl = $('[data-mfilm-tag]', film);
    const textBox = $('.mfilm__text', film);
    const n = items.length;
    const HOLD = 0.15;
    let top = 0;
    let runway = 1;
    let centers = [];
    let span = 1;
    let tx0 = 0;
    let dtx = 0;
    let fx0 = 0;
    let dfx = 0;
    let active = -1;
    let lastTx = '';

    // t at which photo i sits under the focus point: centers[i] + tx0 + t*dtx = fx0 + t*dfx
    const tFor = (i) => (dtx - dfx ? clamp((fx0 - centers[i] - tx0) / (dtx - dfx), 0, 1) : 0);
    const yFor = (i) => Math.round(top + tFor(i) * (1 - HOLD) * runway);
    const go = (i) => {
      if (!centers.length) return;
      scrollToY(yFor(clamp(i, 0, n - 1)), 0.9);
    };
    const setActive = (i) => {
      if (i === active) return;
      const first = active < 0;
      active = i;
      items.forEach((li, k) => li.classList.toggle('is-on', k === i));
      if (noEl) noEl.textContent = String(i + 1).padStart(2, '0');
      const cap = caps[i];
      if (!cap || !lineEl) return;
      const write = () => {
        lineEl.textContent = cap.dataset.line || '';
        if (tagEl) tagEl.textContent = cap.dataset.tag || '';
        if (textBox) textBox.classList.remove('is-out');
      };
      if (first || !textBox) write();
      else {
        textBox.classList.add('is-out');
        w.requestAnimationFrame(() => w.requestAnimationFrame(write));
      }
    };

    onFrame(
      () => {
        top = docTop(film);
        runway = Math.max(1, film.offsetHeight - stage.offsetHeight);
        const W = view.clientWidth;
        const railEl = $('.mfilm__rail', film);
        const g = (railEl && parseFloat(w.getComputedStyle(railEl).paddingLeft)) || 20;
        centers = items.map((li) => li.offsetLeft + li.offsetWidth / 2);
        const left0 = items[0].offsetLeft;
        const last = items[n - 1];
        const right = last.offsetLeft + last.offsetWidth;
        tx0 = g - left0;
        dtx = Math.min(0, W - g - right - tx0);
        fx0 = g + items[0].offsetWidth / 2;
        dfx = W - g - last.offsetWidth / 2 - fx0;
        span = Math.max(1, -dtx);
        lastTx = '';
      },
      (y) => {
        if (!centers.length || y + view.vh < top - view.vh || y > top + runway + view.vh) return;
        const p = clamp((y - top) / runway, 0, 1);
        const t = clamp(p / (1 - HOLD), 0, 1);
        const shift = tx0 + t * dtx;
        const tx = shift.toFixed(1);
        if (tx === lastTx) return;
        lastTx = tx;
        track.style.setProperty('--tx', tx + 'px');
        film.style.setProperty('--mp', t.toFixed(4));
        const fx = fx0 + t * dfx - shift;
        let best = 0;
        for (let k = 1; k < n; k++) if (Math.abs(centers[k] - fx) < Math.abs(centers[best] - fx)) best = k;
        setActive(best);
      }
    );

    // drag / swipe sideways -> page scroll (vertical swipes stay native: touch-action pan-y)
    let drag = null;
    let swallowUntil = 0;
    view.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sy: w.scrollY, on: false };
    });
    view.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!drag.on) {
        if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) return;
        drag.on = true;
        drag.x = e.clientX;
        drag.sy = w.scrollY;
        view.classList.add('is-drag');
        try {
          view.setPointerCapture(e.pointerId);
        } catch (err) {
          /* capture is optional */
        }
        return;
      }
      const k = ((1 - HOLD) * runway) / span;
      const yy = clamp(drag.sy - (e.clientX - drag.x) * k, top - 1, top + runway + 1);
      if (N.lenis) N.lenis.scrollTo(yy, { immediate: true, force: true });
      else w.scrollTo(0, yy);
    });
    const end = (e) => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      if (drag.on) swallowUntil = Date.now() + 400;
      drag = null;
      view.classList.remove('is-drag');
    };
    view.addEventListener('pointerup', end);
    view.addEventListener('pointercancel', end);
    view.addEventListener('lostpointercapture', end);
    view.addEventListener('dragstart', (e) => e.preventDefault());

    btns.forEach((b, i) => {
      b.addEventListener('click', (e) => {
        if (Date.now() < swallowUntil) {
          e.preventDefault();
          return;
        }
        go(i);
      });
      // Tab onto a photo centres it
      b.addEventListener('focus', () => {
        if (b.matches(':focus-visible') && i !== active) go(i);
      });
    });
    film.addEventListener('keydown', (e) => {
      if (!(e.target instanceof Element) || !view.contains(e.target)) return;
      const k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!k) return;
      e.preventDefault();
      go(Math.max(0, active) + k);
    });
    setActive(0);
  }

  /* ───────────── p1. events preview: kinds of gathering filter the rows (aria-pressed chips) ───────────── */

  function initEvents() {
    const bar = $('[data-evfilter]');
    const list = $('[data-evlist]');
    if (!bar || !list) return;
    const chips = $$('.chip', bar);
    const rows = $$('.ev', list);
    const count = $('[data-evcount]');
    chips.forEach((chip) =>
      chip.addEventListener('click', () => {
        const kind = chip.dataset.kind;
        chips.forEach((c) => c.setAttribute('aria-pressed', c === chip ? 'true' : 'false'));
        let shown = 0;
        rows.forEach((r) => {
          const on = kind === 'all' || r.dataset.kind === kind;
          r.classList.remove('is-new');
          if (on && r.hidden) r.classList.add('is-new');
          r.hidden = !on;
          if (on) shown += 1;
        });
        if (count) count.textContent = (count.dataset.template || '{n}').replace('{n}', shown);
        const r = list.getBoundingClientRect();
        if (r.top < 0) scrollToY(w.scrollY + bar.getBoundingClientRect().top - headerH() - 24, 0.8);
        remeasure();
      })
    );
  }

  /* ───────────── p2. souvenirs preview: category bar with a sliding pill, editorial spans, color swatches, quick look ───────────── */

  // spans on a 12-column grid: desktop rows of three in rotating widths (5/4/3), the narrowest set lower; tablets wide/narrow
  const SV_DESK = [[5, 4, 3], [3, 5, 4], [4, 3, 5]];
  const SV_TAB = [[7, 5], [5, 7]];
  const SV_PHONE = [[12], [6, 6]];
  const svSpans = (n, rows) => {
    const out = [];
    let r = 0;
    while (out.length < n) {
      const row = rows[r % rows.length];
      row.forEach((s, k) => out.length < n && out.push({ s, first: k === 0, row }));
      r += 1;
    }
    return out;
  };

  function initSouvenirs() {
    const listEl = $('[data-svlist]');
    if (!listEl) return;
    const tiles = $$('.sv', listEl);
    const bar = $('[data-svcats]');
    const tabs = bar ? $$('.tab', bar) : [];
    const pill = bar && $('.tabs__pill', bar);
    const trackEl = bar && $('.tabs__track', bar);
    const listTabs = bar && $('.tabs__list', bar);
    const count = $('[data-svcount]');
    let cat = 'all';

    const visible = () => tiles.filter((t) => !t.hidden);
    const layout = () => {
      const vis = visible();
      const d = svSpans(vis.length, SV_DESK);
      const t = svSpans(vis.length, SV_TAB);
      const p = svSpans(vis.length, SV_PHONE);
      vis.forEach((el, i) => {
        el.style.setProperty('--s', d[i].s);
        el.style.setProperty('--o', d[i].s === 3 ? 'clamp(48px,9vw,180px)' : d[i].s === 4 ? 'clamp(20px,3vw,56px)' : '0px');
        el.style.setProperty('--st', t[i].s);
        el.style.setProperty('--ot', t[i].s === 5 ? 'clamp(32px,8vw,90px)' : '0px');
        el.style.setProperty('--sp', p[i].s);
      });
    };
    const placePill = () => {
      const t = tabs.find((b) => b.getAttribute('aria-pressed') === 'true');
      if (!pill || !t || !trackEl || !listTabs) return;
      const l = listTabs.offsetLeft + t.offsetLeft;
      const tp = listTabs.offsetTop + t.offsetTop;
      pill.style.clipPath = `inset(${tp}px ${trackEl.clientWidth - l - t.offsetWidth}px ${trackEl.clientHeight - tp - t.offsetHeight}px ${l}px round 999px)`;
    };
    tabs.forEach((b) =>
      b.addEventListener('click', () => {
        cat = b.dataset.cat;
        tabs.forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
        tiles.forEach((t) => {
          const on = cat === 'all' || t.dataset.cat === cat;
          t.classList.remove('is-new');
          if (on) t.classList.add('is-new');
          t.hidden = !on;
        });
        layout();
        placePill();
        if (count) count.textContent = (count.dataset.template || '{n}').replace('{n}', visible().length);
        const sc = b.closest('.tabs__scroll');
        if (sc) {
          const s = sc.getBoundingClientRect();
          const r = b.getBoundingClientRect();
          const dx = r.left < s.left + 16 ? r.left - s.left - 16 : r.right > s.right - 16 ? r.right - s.right + 16 : 0;
          if (dx) sc.scrollBy({ left: dx, behavior: motion ? 'smooth' : 'auto' });
        }
        const lr = listEl.getBoundingClientRect();
        if (lr.top < 0) scrollToY(w.scrollY + lr.top - headerH() - (bar ? bar.offsetHeight : 0) - 24, 0.8);
        remeasure();
      })
    );

    // swatches: the first variant is the tile's own photo; the others load only when chosen, then crossfade in
    const wake = (pic) => {
      $$('[data-srcset]', pic).forEach((el) => {
        el.setAttribute('srcset', el.getAttribute('data-srcset'));
        el.removeAttribute('data-srcset');
      });
      const img = $('img[data-src]', pic);
      if (img) {
        img.src = img.getAttribute('data-src');
        img.removeAttribute('data-src');
      }
      return $('img', pic);
    };
    const choose = (tile, v) => {
      const pics = $$('.sv__media .sv__pic', tile);
      const btns = $$('.sw__b', tile);
      const pic = pics.find((p) => p.dataset.v === String(v));
      if (!pic) return Promise.resolve();
      btns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === String(v) ? 'true' : 'false'));
      const name = $('.sw__name', tile);
      const b = btns.find((x) => x.dataset.v === String(v));
      if (name && b) name.textContent = b.textContent.trim();
      const img = wake(pic);
      const show = () => pics.forEach((p) => p.classList.toggle('is-on', p === pic));
      if (img && !img.complete && img.decode) return img.decode().then(show, show);
      show();
      return Promise.resolve();
    };
    tiles.forEach((tile) => $$('.sw__b', tile).forEach((b) => b.addEventListener('click', () => choose(tile, b.dataset.v).then(() => ql.sync(tile)))));

    // quick look
    const dlg = $('[data-ql]');
    const ql = { sync() {} };
    if (dlg && typeof dlg.showModal === 'function') {
      const media = $('[data-ql-media]', dlg);
      const nameEl = $('[data-ql-name]', dlg);
      const catEl = $('[data-ql-cat]', dlg);
      const lineEl = $('[data-ql-line]', dlg);
      const swBox = $('[data-ql-sw]', dlg);
      const ask = $('[data-ql-ask]', dlg);
      const noEl = $('[data-ql-no]', dlg);
      let cur = null;
      let opener = null;
      const render = (tile) => {
        cur = tile;
        const on = $('.sv__media .sv__pic.is-on', tile) || $('.sv__media .sv__pic', tile);
        const clone = on.cloneNode(true);
        clone.classList.add('is-on');
        $$('source, img', clone).forEach((el) => el.setAttribute('sizes', '(min-width:821px) 62vw, 100vw'));
        const img = $('img', clone);
        if (img) img.loading = 'eager';
        media.replaceChildren(clone);
        nameEl.textContent = $('.sv__name', tile).textContent;
        catEl.textContent = $('.sv__cat', tile).textContent;
        lineEl.textContent = $('.sv__line', tile).textContent;
        const a = $('.sv__ask', tile);
        if (a && ask) ask.href = a.href;
        swBox.replaceChildren();
        const sw = $('.sw', tile);
        if (sw) {
          const c = sw.cloneNode(true);
          $$('.sw__b', c).forEach((b) => b.addEventListener('click', () => choose(tile, b.dataset.v).then(() => render(tile))));
          swBox.appendChild(c);
        }
        const vis = visible();
        if (noEl) noEl.textContent = `${String(vis.indexOf(tile) + 1).padStart(2, '0')}/${String(vis.length).padStart(2, '0')}`;
      };
      ql.sync = (tile) => {
        if (dlg.open && tile === cur) render(tile);
      };
      const step = (k) => {
        const vis = visible();
        if (!cur || !vis.length) return;
        const i = (vis.indexOf(cur) + k + vis.length) % vis.length;
        render(vis[i]);
      };
      tiles.forEach((tile) =>
        $('.sv__open', tile).addEventListener('click', (e) => {
          opener = e.currentTarget;
          render(tile);
          dlg.showModal();
          const close = $('[data-ql-close]', dlg);
          if (close) close.focus();
        })
      );
      $('[data-ql-prev]', dlg).addEventListener('click', () => step(-1));
      $('[data-ql-next]', dlg).addEventListener('click', () => step(1));
      $('[data-ql-close]', dlg).addEventListener('click', () => dlg.close());
      dlg.addEventListener('click', (e) => {
        if (e.target === dlg) dlg.close();
      });
      dlg.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') step(1);
        else if (e.key === 'ArrowLeft') step(-1);
        else return;
        e.preventDefault();
      });
      dlg.addEventListener('close', () => {
        if (cur && !cur.hidden) {
          const target = $('.sv__open', cur);
          if (target) target.focus();
        } else if (opener) opener.focus();
      });
      let sx = null;
      media.addEventListener('pointerdown', (e) => {
        sx = e.clientX;
      });
      media.addEventListener('pointerup', (e) => {
        if (sx === null) return;
        const dx = e.clientX - sx;
        sx = null;
        if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
      });
    }

    layout();
    placePill();
    w.addEventListener('resize', debounce(placePill, 120), { passive: true });
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(placePill);
  }

  /* ───────────── u7. ask before you arrive: local matching against the nine questions, no match -> WhatsApp ───────────── */

  const STOP = new Set(
    ('the and for are you your can what which who how does need with this that there have from about into when where will would ' +
      'que los las una uno del por para con como cual cuál quien donde cuando esta este estas estos tengo puedo hay son mas muy ' +
      'the una unos unas sus nuestra nuestro necesito')
      .split(' ')
  );
  const norm = (s) =>
    String(s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter((t) => t.length > 2 && !STOP.has(t))
      .map((t) => (t.length > 4 && t.endsWith('s') ? t.slice(0, -1) : t));

  function initAsk() {
    const el = $('[data-ask]');
    if (!el) return;
    const items = $$('.ask__src .ask__item').map((it) => {
      const q = $('h3', it).textContent;
      const a = $('p', it).textContent;
      return { q, a, key: new Set(norm(q + ' ' + (it.dataset.keys || ''))), ans: new Set(norm(a)) };
    });
    if (!items.length) return;
    const form = $('.ask__form', el);
    const input = $('.ask__input', el);
    const field = $('.ask__field', el);
    const ph = $('.ask__ph', el);
    const chips = $$('.ask__chip', el);
    const panel = $('.ask__panel', el);
    const qline = $('[data-ask-q]', el);
    const ans = $('[data-ask-a]', el);
    const more = $('[data-ask-more]', el);
    const sendP = $('[data-ask-send]', el);
    const sendA = sendP && $('a', sendP);
    let timers = [];

    const reveal = (text) => {
      timers.forEach((t) => w.clearTimeout(t));
      timers = [];
      ans.textContent = '';
      const words = text.split(/(\s+)/);
      const spans = [];
      words.forEach((tok) => {
        if (/^\s+$/.test(tok) || !tok) {
          ans.appendChild(d.createTextNode(tok));
          return;
        }
        const s = d.createElement('span');
        s.className = 'aw' + (motion ? '' : ' in');
        s.textContent = tok;
        ans.appendChild(s);
        spans.push(s);
      });
      if (motion) {
        void ans.offsetWidth;
        spans.forEach((s, i) => timers.push(w.setTimeout(() => s.classList.add('in'), Math.min(i * 22, 900))));
      }
    };
    const pressChip = (i) => chips.forEach((c, k) => c.setAttribute('aria-pressed', k === i ? 'true' : 'false'));
    const show = (i) => {
      qline.textContent = items[i].q;
      reveal(items[i].a);
      if (more) more.hidden = false;
      if (sendP) sendP.hidden = true;
      pressChip(i);
    };
    const noMatch = (q) => {
      qline.textContent = panel.dataset.nomatchTitle;
      reveal(panel.dataset.nomatchText);
      if (more) more.hidden = true;
      if (sendP && sendA) {
        sendA.href = el.dataset.wa + '?text=' + encodeURIComponent(el.dataset.greeting + ' ' + q);
        sendP.hidden = false;
      }
      pressChip(-1);
    };
    const match = (q) => {
      const toks = norm(q);
      let best = -1;
      let top = 0;
      items.forEach((it, i) => {
        let sc = 0;
        for (const t of toks) {
          if (it.key.has(t)) sc += 3;
          else if (it.ans.has(t)) sc += 1;
          else if (t.length >= 5) for (const k of it.key) if (k.length >= 5 && (k.startsWith(t.slice(0, 5)) || t.startsWith(k.slice(0, 5)))) { sc += 2; break; }
        }
        if (sc > top) {
          top = sc;
          best = i;
        }
      });
      return top >= 3 ? best : -1;
    };
    chips.forEach((c) =>
      c.addEventListener('click', () => {
        show(parseInt(c.dataset.q, 10));
        const r = panel.getBoundingClientRect();
        if (r.top < headerH() || r.top > view.vh * 0.7) scrollToY(w.scrollY + r.top - headerH() - 16, 0.8);
      })
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) {
        input.focus();
        return;
      }
      const i = match(q);
      if (i >= 0) show(i);
      else noMatch(q);
    });
    const sync = () => field.classList.toggle('has-value', !!input.value);
    input.addEventListener('input', sync);
    sync();

    // rotating placeholder (21st.dev 1420): autonomous, so it only turns with motion allowed, on screen, while the field is empty
    if (!ph) return;
    let list = [];
    try {
      list = JSON.parse(input.dataset.placeholders || '[]');
    } catch (err) {
      list = [];
    }
    let k = list.indexOf(input.getAttribute('placeholder'));
    if (k < 0) k = 0;
    ph.textContent = list[k] || input.getAttribute('placeholder') || '';
    if (!motion || list.length < 2) return;
    let visible = false;
    if (hasIO) new IntersectionObserver((es) => es.forEach((e) => (visible = e.isIntersecting))).observe(el);
    w.setInterval(() => {
      if (!visible || d.hidden || input.value || d.activeElement === input) return;
      ph.classList.add('is-out');
      w.setTimeout(() => {
        k = (k + 1) % list.length;
        ph.textContent = list[k];
        ph.classList.remove('is-out');
        ph.classList.add('is-in');
        void ph.offsetWidth;
        ph.classList.remove('is-in');
      }, 360);
    }, 3400);
  }

  /* ───────────── start ───────────── */

  run('lenis', initLenis);
  if (run('reveals', () => (initReveals(), true)) !== true) {
    // never leave content hidden: fall back to the complete no-JS state
    root.classList.remove('js', 'motion');
    root.classList.add('no-js');
  }
  const headerApi = run('header', initHeader) || { setHeroDark() {}, closeMenu() {}, isMenuOpen: () => false };
  N.header = headerApi;
  run('anchors', () => initAnchors(headerApi));
  run('arch', initArch); // the phone window is measured before the libraries arrive, so it never jumps
  run('heroMore', initHeroMore);
  run('scrollPose', initScrollPose);
  run('hero', initHero); // only if the libraries were already on the page; otherwise after they load, below
  run('manifesto', initManifesto);
  run('shade', initShade);
  run('cards', initCards);
  run('accordions', initAccordions);
  run('timeline', initTimeline);
  run('flow', initFlow);
  run('finder', initFinder);
  run('figures', initFigures);
  run('bandWord', initBandWord);
  run('film', initFilm);
  run('events', initEvents);
  run('souvenirs', initSouvenirs);
  run('ask', initAsk);
  run('picker', initPicker);
  run('smoke', initSmoke);
  run('beginFilm', initBeginFilm);
  run('fab', initFab);
  run('rail', initRail);
  run('magnets', initMagnets); // fine pointer, motion allowed: a flourish, not an interaction (ROOTS precedent)
  run('marquee', initMarquee);
  // iOS applies :active (the touch twin of every hover, main.css) only when the page listens for touchstart
  d.addEventListener('touchstart', () => {}, { passive: true });

  // one scroll listener, one resize listener; a ResizeObserver catches height changes (accordions, fonts, late images)
  w.addEventListener('scroll', queue, { passive: true });
  w.addEventListener('resize', remeasure, { passive: true });
  w.addEventListener('load', remeasure);
  w.addEventListener('pageshow', remeasure);
  if ('ResizeObserver' in w) new w.ResizeObserver(remeasure).observe(d.body);
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(remeasure);
  remeasure();

  run('motion-libs', () =>
    loadMotionLibs(() => {
      run('lenis', initLenis);
      run('hero', initHero);
      if (hasGsap()) w.ScrollTrigger.refresh();
      remeasure();
    })
  );

  // A deep link (#questions …) is resolved by the browser before the card stack equalises its heights: line it up again.
  run('hash', () => {
    const id = w.location.hash ? decodeURIComponent(w.location.hash.slice(1)) : '';
    const nav = w.performance && w.performance.getEntriesByType ? w.performance.getEntriesByType('navigation')[0] : null;
    if (!id || id === 'top' || id === 'sheet' || (nav && nav.type !== 'navigate')) return;
    const target = d.getElementById(id);
    if (!target || !(N.stack && N.stack())) return;
    w.requestAnimationFrame(() => {
      const top = Math.max(0, Math.round(target.getBoundingClientRect().top + w.scrollY - (parseFloat(w.getComputedStyle(target).scrollMarginTop) || 0)));
      if (N.lenis) N.lenis.scrollTo(top, { immediate: true, force: true });
      else w.scrollTo(0, top);
    });
  });

  N.ready = true;
})(window, document);
