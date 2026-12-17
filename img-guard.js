// img-guard.js — no photo ever stays a blur placeholder on an iPhone (Nico, 22 Nov 2026: "This needs to be fixed in every site…
// They all need to load extremely well and fast"). Same-origin, no inline code (works under strict CSP), ~1 KB.
// Include once, near the end of <body>:  <script src="/img-guard.js" defer></script>   (copy this file to the site root)
//
// 1. iOS Safari often never fires native loading="lazy" for images inside pinned (sticky/fixed), clipped (clip-path / overflow)
//    or transformed stages, so wave-wipe stacks and scroll galleries stay blurred. Every such image is switched to eager loading
//    as soon as its section comes within two screens; plain page images keep native lazy loading.
// 2. Watchdog: a picture seen on screen that still has no picture gets a fresh copy (?r=n) fetched beside it, up to three, while
//    its own request keeps going (restarts doubled a 600 KB photo on slow 4G, Moorebida 24 Nov; never arrived, corax360 2 Dec 2026).
//    First copy: 3 s after its request ended with nothing; 6 s while nothing has arrived (a request that never ends: iPhone Safari
//    over HTTP/3, Joel Films 2 Dec); 12 s for a format whose size shows only at the last byte (SVG; WebP on iPhones; AVIF in
//    Firefox); 30 s while bytes visibly arrive. Then 12 s and 20 s (30 s for those formats), none while a copy's bytes arrive (60 s).
//    High priority only for a picture in view that nothing is filling (in Safari for every copy: it holds any other one behind the
//    picture's own request); a copy whose bytes may be arriving is never cut. The clock keeps running off screen (in Safari the copy
//    waits until the picture shows); a picture still not drawn after its third copy is reported as 'stuck' when it is in view.
(() => {
  if (typeof window !== 'undefined') { if (window.__igRun) return; window.__igRun = 1; }   // v8: runs once per page, even when a page's own retry adds a second copy
  const pinned = (img) => {
    for (let e = img.parentElement; e && e !== document.body; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.position === 'sticky' || s.position === 'fixed' || (s.clipPath && s.clipPath !== 'none') || s.transform !== 'none' || s.willChange.includes('transform')) return e.closest('section') || e;
    }
    return null;
  };
  const eager = (img) => { if (img.loading === 'lazy') img.loading = 'eager'; };
  const start = () => {
    const near = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) { near.unobserve(e.target); (e.target.__imgs || []).forEach(eager); }
    }, { rootMargin: '200% 0px' });
    // sites often add their clip/transform classes after first paint, so scan again at load and a little later
    const scan = () => {
      for (const img of document.querySelectorAll('img[loading="lazy"]')) {
        if (img.__g) continue;
        const host = pinned(img);
        if (!host) continue;
        img.__g = 1;
        (host.__imgs = host.__imgs || []).push(img);
        near.observe(host);
      }
    };
    scan(); addEventListener('load', scan); setTimeout(scan, 1500); setTimeout(scan, 4000);
    const seen = new Map();
    // a copy's address: ?r=n (an earlier r= is replaced); an address without an image extension is left as it is
    const bust = (u, n) => u && u.replace(/(\.(?:avif|webp|jpe?g|png|svg))(\?[^ ,]*)?/g, (m, ext, q) => ext + '?' + (q || '').slice(1).split('&').filter(x => x && !/^r=\d+$/.test(x)).concat('r=' + n).join('&'));
    // formats whose size the browser gives only at the last byte (probe, 2 Dec 2026): SVG everywhere, WebP in Safari and every iPhone
    // browser (WebKit), AVIF in Firefox, and an address with no image extension. For them "no size yet" does not mean "nothing is
    // arriving": their first copy waits 12 s, the next 30 s, and none is ever cut (reviewer, 2 Dec 2026)
    const apple = /Apple/.test(navigator.vendor || ''), fox = /Firefox\//.test(navigator.userAgent || '');
    const late = (u) => /\.svg(?:[?#]|$)/i.test(u) || (apple && /\.webp(?:[?#]|$)/i.test(u)) || (fox && /\.avif(?:[?#]|$)/i.test(u)) || !/\.(?:jpe?g|png|gif|webp|avif)(?:[?#]|$)/i.test(u);
    // kept hidden by the page: visibility hidden, or opacity 0 on it or a parent (a hover preview, a slide waiting its turn)
    const hidden = (img) => { let e = img, hid = getComputedStyle(e).visibility === 'hidden'; for (; e && !hid; e = e.parentElement) hid = getComputedStyle(e).opacity === '0'; return hid; };
    // copies still on their way are cancelled; keep 1 spares a copy whose bytes visibly arrive, keep 2 spares every copy
    const drop = (img, keep) => {
      const hs = (img.__hs || []).filter((h) => { if (h.complete) return false; if (keep > 1 || (keep && h.naturalWidth > 0)) return true; h.onload = h.onerror = null; h.removeAttribute('src'); return false; });
      img.__hs = hs.length ? hs : null;
    };
    const reportImage = (img, src, kind) => {
      if (img.__reported || (img.complete && img.naturalWidth)) return;
      img.__reported = 1; img.__report = src; report(src, kind);
    };
    // A retry never cuts a download: a copy (?r=n) is fetched beside the picture. Whichever arrives first is shown: when a copy wins,
    // the picture is pointed at the copy's address, which the browser serves from memory with no second request (checked in Chrome,
    // Safari and Firefox, even for no-store), and the other copies are cancelled. A site that changed the picture meanwhile wins.
    const retry = (img, n, hi, lt) => {
      const pic = img.parentElement && img.parentElement.tagName === 'PICTURE' ? img.parentElement : null;
      // every address the picture can choose from is pointed at ?r=n: the browser then picks the one it would have picked anyway
      // v11: the number in a copy's address (__rn) only ever goes up for one picture, and starts past a number already in its address.
      // After a re-arm the count of copies starts again at 1, and a picture already pointed at ?r=1 while the line was down (by this
      // file, or by the site's own loader: Aruba Cigars retries once at ?r=1) was 'asked again' at the very same address: nothing was
      // sent (2-engine trace, 11 Dec 2026)
      const at = img.currentSrc || img.getAttribute('src') || img.srcset || '', cur = +((at.match(/[?&]r=(\d+)(?:[&\s,]|$)/) || [])[1] || 0);
      const m = img.__rn = Math.max(n, cur + 1, (img.__rn || 0) + 1);
      const point = () => { for (const s of pic ? pic.querySelectorAll('source') : []) s.srcset = bust(s.srcset, m); if (img.srcset) img.srcset = bust(img.srcset, m); if (img.getAttribute('src')) img.src = bust(img.src, m); };
      img.__rt = performance.now();
      // Chrome gives a picture no address (currentSrc) until its size is known: which candidate of a srcset or <picture> it asked for is
      // unknown, and nothing of it has arrived, so such a picture is pointed at a fresh address at once (no bytes to lose; 3-engine test)
      if (!img.currentSrc && (pic || img.srcset)) { drop(img); point(); img.__u = img.currentSrc || img.src; return; }
      const from = img.currentSrc || img.src, u = bust(from, m); drop(img, lt ? 2 : 1);
      if (!u || u === from) return;
      const h = new Image(); if (hi) h.fetchPriority = 'high';   // never 'low' (Safari would hold it until the page's other downloads end)
      if (img.crossOrigin !== null) h.crossOrigin = img.crossOrigin;
      if (img.referrerPolicy) h.referrerPolicy = img.referrerPolicy;
      h.onload = () => {
        if ((img.complete && img.naturalWidth) || (img.currentSrc || img.src) !== from) return;
        img.__keep = h; img.__u = u; drop(img); point();       // __keep: held until the picture is drawn, so the copy stays in memory
      };
      const cycle = img.__cycle;
      h.onerror = () => { if (n >= 3 && img.__cycle === cycle && (img.currentSrc || img.src) === from) reportImage(img, from); };   // the third copy failed too: reported at once
      (img.__hs = img.__hs || []).push(h); h.src = u;
    };
    const scanImages = () => {
      const now = performance.now();
      for (const [img] of seen) if (!img.isConnected) { seen.delete(img); drop(img); }   // a picture taken off the page: its copies stop
      for (const img of document.images) {
        if (img.complete && img.naturalWidth) { seen.delete(img); img.__keep = null; if (img.__hs) drop(img); continue; }
        const su = img.currentSrc || img.src;
        // the site put another picture in this element (a slideshow, a hover preview): its count starts again and the old picture's
        // copies stop (a picture that had used its three copies left the next one none; reviewer, 2 Dec 2026)
        if (img.__u !== su) { if (img.__u) { seen.delete(img); delete img.dataset.retried; img.__rn = 0; img.__stuck = 0; img.__reported = 0; img.__keep = null; drop(img); } img.__u = su; }
        // an SVG with no width/height of its own reads naturalWidth 0 even when drawn (Firefox, per spec): decode() tells drawn from
        // broken, once per address, so such a logo is never retried or reported as stuck (Page load issues review, 2 Dec 2026)
        if (img.complete && /\.svg(?:[?#]|$)/i.test(su)) { if (img.__sv === su) { seen.delete(img); if (img.__hs) drop(img); continue; } if (img.__svq !== su && img.decode) { img.__svq = su; img.decode().then(() => { img.__sv = su; }, () => {}); } }
        const r = img.getBoundingClientRect();
        // a picture that has started counting keeps its clock when it leaves the screen: one scrolled past while its request hangs is
        // still retried and is there when the visitor comes back (sr-delgado posters, Page load issues stall test, 2 Dec 2026)
        const off = r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth || r.width < 40;
        if (off && !seen.has(img)) continue;
        // a picture with no source yet is never touched (setting src="" left it black for good: both if(!img.src) and hasAttribute('src')
        // loaders then skip it; Page load issues, 2 Dec 2026). It is reported once as 'nosrc' after 12 s shown with no source; seconds
        // while the page keeps it hidden do not count and do not restart the count (marea menu preview false alarm, PERFORMANCE, 2 Dec).
        if (!img.currentSrc && !img.getAttribute('src')) {
          if (!hidden(img) && (img.__nsv = (img.__nsv || 0) + 1) > 12 && !img.__nsr) { img.__nsr = 1; report(img.dataset.src || (img.dataset.srcset || '').trim().split(/[\s,]+/)[0] || location.href, 'nosrc'); }
          seen.delete(img); continue;
        }
        eager(img);
        const t = seen.get(img);
        if (t === undefined) { seen.set(img, now); continue; }
        // bytes visibly arriving: the size is known before the picture is complete, on the picture itself (own) or on a copy (cmov)
        const broken = img.complete && !img.naturalWidth, lt = late(su), own = !img.complete && img.naturalWidth > 0;
        const alive = (img.__hs || []).filter((h) => !h.complete), cmov = alive.some((h) => h.naturalWidth > 0);
        const busy = own || cmov || (lt && !(broken && !alive.length));   // something may still be arriving
        // up to three copies (FarmaCure, 2 Dec 2026: "we cannot afford something not loading"); see the header for the timing.
        // A picture still not drawn 12 s (30 s if something may be arriving) after its third copy is reported as 'stuck' when in view.
        const n = +img.dataset.retried || 0, since = now - (n ? img.__rt || t : t);   // a copied node keeps data-retried, not __rt
        if (n >= 3) { if (since > (busy ? 30000 : 12000) && !img.__stuck && !off && !hidden(img)) { img.__stuck = 1; reportImage(img, su, 'stuck'); } continue; }
        // v11: when every request for a picture ENDED in an error (nothing hangs, nothing is arriving) the next copy follows after 4 s,
        // the third after 10 s: a line that drops answers at once, so waiting 12 and 20 s only kept the picture blank
        const gone = broken && !alive.length;
        if (since > (cmov ? 60000 : own ? 30000 : n === 0 ? (broken ? 3000 : lt ? 12000 : 6000) : busy ? 30000 : gone ? (n === 1 ? 4000 : 10000) : n === 1 ? 12000 : 20000)) {
          // Safari holds a copy that is not high priority behind the picture's own request, which never ends when it hangs, and never
          // cancels a copy (3-engine test, 2 Dec 2026): there every copy of a picture in view is high, and one out of view or hidden waits
          // until it shows. Elsewhere high only for a picture in view that nothing is filling: one scrolled past, kept hidden, or whose
          // bytes may be arriving never jumps ahead of the pictures in view (Joel Films, 2 Dec 2026: a low-priority retry took 12.7 s)
          const vis = !off && !hidden(img);
          // v11: a picture whose own request ended in an error holds nothing back, so in Safari its copy is fetched off screen too
          if (!vis && ((apple && !broken) || (img.__q && n >= 2))) continue;
          img.dataset.retried = String(n + 1);
          retry(img, n + 1, vis && (apple || !busy), lt);
        }
      }
    };
    // 3 Dec 2026: re-arm failed pictures after an outage/BFCache return; moving and late-format requests keep their clock.
    let rearmed = -Infinity;
    const rearm = (force) => {
      const now = performance.now();
      if (force !== 1 && now - rearmed < 10000) return;
      rearmed = now;
      for (const img of document.images) {
        const su = img.currentSrc || img.src, alive = (img.__hs || []).filter(h => !h.complete);
        // v11 (11 Dec 2026, Nico: "I do not want to hear from clients saying that something is not loading"; second live audit of
        // Aruba Cigars: after a drop 14 to 19 pictures stayed blank until the visitor reached each one and waited 3 s). A picture whose
        // download ENDED in an error is asked for again now, wherever it is (below the screen, in a closed menu). Its third copy, the
        // one whose failure is reported, still waits until the picture shows (__q). An SVG keeps the old path (drawn ones read as empty).
        const dead = img.complete && !img.naturalWidth && !!(img.currentSrc || img.getAttribute('src')) && !/\.svg(?:[?#]|$)|^(?:data|blob):/i.test(su);
        if ((img.complete && img.naturalWidth) || img.__sv === su || (hidden(img) && !dead) || (!img.currentSrc && !img.getAttribute('src'))) continue;
        if ((!img.complete && img.naturalWidth > 0) || alive.some(h => h.naturalWidth > 0) || (late(su) && (!img.complete || alive.length))) continue;
        seen.delete(img); delete img.dataset.retried; img.__rt = now; img.__stuck = 0;
        img.__cycle = (img.__cycle || 0) + 1; img.__reported = 0;
        if (img.__report) sent.delete(img.__report);
        drop(img, 1);
        if (dead) { seen.set(img, now - 3001); img.__q = 1; }
      }
      scanImages();
    };
    // v11: a line is often announced a moment before it carries anything, so the re-arm follows 1.5 s later (scripts and style sheets
    // wait the same 1.5 s), and it always runs: a re-arm a few seconds earlier, when the screen came back on, does not cancel it
    addEventListener('online', () => setTimeout(rearm, 1500, 1));
    addEventListener('pageshow', e => { if (e.persisted) rearm(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') rearm(); });
    setInterval(() => {
      scanImages();
    }, 1000);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  // 3. Reporter (2 Dec 2026, Nico: "I do not want to get a single call saying something is not loading"): a picture, film,
  //    font, stylesheet or script of this site that fails in a real visitor's browser is reported to the site watchdog,
  //    (v: the kit version; the watchdog mails 'nosrc' only from v >= 6, whose guards skip hidden pictures, PERFORMANCE 2 Dec 2026)
  //    which re-checks that file from Cloudflare at once and mails Nico if it is broken for everyone. At most 5 per page,
  //    no cookies; sends only the browser name/version and HTTP version (h2/h3) to tell a broken file from a stalled
//    connection. A picture in view still not drawn after its third copy is reported as 'stuck' (no error event ever fires
//    when a request never ends: the iOS 26 HTTP/3 stall). text/plain beacon, so no preflight and no effect on loading.
  // 3 Dec 2026: corax360 lost five Next chunks on phones. Retry a failed same-origin script/style once after 1.5 s
  // with a fresh element (all attributes and nonce), wait online if offline, and drain the optional early-head catcher.
  // v9 (9 Dec 2026): an automated browser says so (wd), and the watchdog counts it as a test, not as a visitor (Playwright's iPhone looked
  // real). The number in the report stays 8: precheck, live-check and the release guard look for it.
  const sent = new Set();
  let reports = 0;
  const proto = () => { try { return (performance.getEntriesByType('navigation')[0] || {}).nextHopProtocol || ''; } catch (e) { return ''; } };
  // No personal data leaves the page: a record id in an address (a UUID; in the page path also any run of 4+ digits) is sent as
  // ':id', and a file address goes without its ?query or #part (2 Dec 2026: app routes like /coach/clients/<uuid> hold health data).
  // The site's CSP must allow connect-src https://site-watchdog.nicobeliko.workers.dev (guard-upgrade.py adds it to _headers).
  const anon = (p) => p.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id');
  const report = (src, kind) => {
    try {
      if (!src || reports >= 5 || sent.has(src)) return;
      const u = new URL(src, location.href);
      if (u.host !== location.host) return;
      if (kind !== 'nosrc' && u.href.split('#')[0] === location.href.split('#')[0]) return;   // the page itself is never a broken file
      sent.add(src); reports++;
      navigator.sendBeacon && navigator.sendBeacon('https://site-watchdog.nicobeliko.workers.dev/r', JSON.stringify({ src: u.origin + anon(u.pathname), page: anon(location.pathname).replace(/\d{4,}/g, ':id'), kind: kind || 'error', v: 8, wd: navigator.webdriver ? 1 : undefined, proto: proto(), ua: navigator.userAgent }));
    } catch (e) {}
  };
  // Resource URLs need a separate buster: the image helper deliberately handles image candidates only.
  const bust = (url, n) => { const u = new URL(url, location.href); u.searchParams.set('r', n); return u.href; };
  // A failed style sheet keeps an empty sheet whose rules are unreadable in Chromium (3-engine test, 3 Dec 2026): a same-origin
  // sheet arrived only when its rules can be read and there are some.
  const ruled = (l) => { try { return !!(l.sheet && l.sheet.cssRules.length); } catch (e) { return false; } };
  const failed = (e) => {
    const t = e.target; if (!t || !t.tagName || t.__again) return;   // an element whose copy is on the way: only a failed copy is reported
    const tag = t.tagName, src = tag === 'LINK' ? t.href : t.src;
    const style = tag === 'LINK' && (/(^|\s)stylesheet(\s|$)/i.test(t.rel) || (/(^|\s)preload(\s|$)/i.test(t.rel) && String(t.as).toLowerCase() === 'style'));
    if (src && (tag === 'SCRIPT' || style) && !t.__again) {
      const u = new URL(src, location.href);
      if (u.origin === new URL(location.href).origin && !u.searchParams.getAll('r').some(n => /^\d+$/.test(n))) {
        t.__again = 1;
        const copy = () => {
          if (tag === 'LINK' && ruled(t)) return;                // the sheet arrived meanwhile: no copy
          if (navigator.onLine === false) { addEventListener('online', schedule, { once: true }); return; }
          const c = document.createElement(tag);
          for (const a of t.attributes) c.setAttribute(a.name, a.value);
          if (t.nonce) c.nonce = t.nonce;
          if (tag === 'SCRIPT') c.async = t.async;
          c[tag === 'LINK' ? 'href' : 'src'] = bust(src, 1);
          if (t.isConnected && t.parentNode) t.parentNode.insertBefore(c, t.nextSibling); else document.head.appendChild(c);
        };
        const schedule = () => setTimeout(copy, 1500);
        if (navigator.onLine === false) addEventListener('online', schedule, { once: true }); else schedule();
        return;
      }
    }
    // v10 (10 Dec 2026, Nico: "Many sites that I open do not load properly"): films were the files that failed most for real visitors
    // (the watch's records of 4-10 Dec: corax360's home film, Lizeth, the dental clinic) and a failed film was only reported, never asked
    // for again, so it stayed a dead poster. A film that fails while it still has an address is loaded again after 1.5, 4 and 10 s (when
    // online), from where it stood, and plays on if it was playing; only the failure after the third try is reported. A <source> that
    // fails is retried only when no other source of that film took over, and a film whose page took its address off is left alone.
    if (tag === 'VIDEO' || tag === 'SOURCE') {
      const v = tag === 'SOURCE' ? t.parentNode : t;
      if (v && v.tagName === 'VIDEO') {
        const has = () => !!(tag === 'SOURCE' ? t.getAttribute('src') : v.getAttribute('src')) && v.isConnected;
        if (!has()) return;
        if (v.__frt) return;
        const n = v.__fr || 0;
        if (n < 3) {
          const at = v.currentTime || 0, play = v.autoplay || !v.paused;
          const again = () => {
            v.__frt = 0;
            if (!has() || (tag === 'SOURCE' ? v.networkState !== 3 : !v.error)) return;      // taken off, or it plays after all
            if (navigator.onLine === false) { v.__frt = 1; addEventListener('online', () => { v.__frt = setTimeout(again, 1500); }, { once: true }); return; }
            v.__fr = n + 1;
            try { v.load(); if (at) v.addEventListener('loadedmetadata', () => { try { v.currentTime = at; } catch (e) {} }, { once: true }); if (play) { const p = v.play(); p && p.catch && p.catch(() => {}); } } catch (e) {}
          };
          v.__frt = setTimeout(again, [1500, 4000, 10000][n]);
          return;
        }
      }
    }
    if (tag === 'IMG') { if (+t.dataset.retried >= 3 && !t.__reported) { t.__reported = 1; t.__report = t.currentSrc || t.src; report(t.__report); } }
    else if (tag === 'VIDEO' || tag === 'SOURCE' || tag === 'SCRIPT') report(t.currentSrc || t.src);
    else if (tag === 'LINK') report(t.href);
  };
  addEventListener('error', failed, true);
  if (typeof window !== 'undefined' && window.__igFailed) {
    const queued = window.__igFailed; window.__igFailed = null;
    queued.forEach(t => failed({ target: t }));
  }
  // A deferred guard starts once the page's own style sheets are done (they hold deferred scripts back), so a sheet that applies to
  // this screen and still has no rules failed before the guard listened (Beliko, 2 Dec 2026: a failed style.css left a page unstyled).
  for (const l of document.querySelectorAll('link[rel~="stylesheet" i]')) {
    if (!l.__again && new URL(l.href, location.href).origin === location.origin && !ruled(l) && !l.disabled && !/(^|\s)alternate(\s|$)/i.test(l.rel) && (!l.media || matchMedia(l.media).matches)) failed({ target: l });
  }
  // v11 (11 Dec 2026, Nico: "So I never ever have to complain about quality images, about loading times, about things not loading").
  // A font whose download failed stayed the fallback face for the whole visit: no browser asks for a font twice. Its @font-face rule
  // is written again at the end of its own style sheet with a fresh address (?r=n), which the browser then loads for the text that
  // needs it: 1.5, 5 and 12 s after a failure (when online), three times at most per face, and only while no twin of that face has
  // loaded (a healthy face is never touched: rewriting it would flash the fallback). Only rules this page may read (its own style
  // sheets) and only addresses on this site; nothing is added to the page itself, so a strict CSP allows it. Safari tells a page
  // nothing (no loadingerror) and keeps a face whose <link rel=preload> failed as 'unloaded': after the page has loaded such a face
  // is asked for once, which settles it as an error without a request (2-engine probe, 11 Dec 2026).
  if (document.fonts && document.fonts.forEach && document.styleSheets) {
    const tried = {}, done = new Set(), urlRe = /url\(\s*(["']?)([^"')]+)\1\s*\)/g;
    const norm = (v) => String(v || '').replace(/["'\s]/g, '').toLowerCase().replace(/^normal$/, '400').replace(/^bold$/, '700');
    const range = (v) => String(v || 'U+0-10FFFF').toLowerCase().replace(/\s/g, '').split(',').map((t) => t.replace(/^u\+/, '').split('-').map((h) => h.replace(/^0+(?=.)/, '')).join('-')).join(',');
    const key = (fam, w, st, ur) => [norm(fam), norm(w || '400'), norm(st || 'normal'), range(ur)].join('|');
    const fkey = (f) => key(f.family, f.weight, f.style, f.unicodeRange);
    const rkey = (r) => { const g = (q) => r.style.getPropertyValue(q); return key(g('font-family'), g('font-weight'), g('font-style'), g('unicode-range')); };
    const faces = function* (list) { for (const r of list) { if (r.type === 5) yield r; else if (r.type !== 1) { let c = null; try { c = r.styleSheet ? r.styleSheet.cssRules : r.cssRules; } catch (e) {} if (c) yield* faces(c); } } };
    const rules = () => { const out = []; for (const sh of document.styleSheets) { let rs = null; try { rs = sh.cssRules; } catch (e) {} if (rs) for (const r of faces(rs)) out.push(r); } return out; };
    const has = (k, states) => { let y = false; try { document.fonts.forEach((f) => { if (states.indexOf(f.status) >= 0 && fkey(f) === k) y = true; }); } catch (e) {} return y; };
    const well = (k) => has(k, ['loaded', 'loading']);
    const again = (k) => {
      const n = tried[k] || 0;
      if (n >= 3 || tried[k + '!']) return;
      tried[k + '!'] = 1;                                         // one try at a time per face
      const go = () => {
        if (navigator.onLine === false) { addEventListener('online', () => setTimeout(go, 1500), { once: true }); return; }
        tried[k + '!'] = 0;
        if (well(k)) return;
        tried[k] = n + 1;
        for (const r of rules()) {
          if (rkey(r) !== k) continue;
          try {
            const sh = r.parentStyleSheet, base = sh.href || document.baseURI;
            const css = r.cssText.replace(urlRe, (m, q, u) => { if (/^data:/i.test(u)) return m; const x = new URL(u, base); if (x.origin !== location.origin) return m; x.searchParams.set('r', n + 1); return 'url("' + x.href + '")'; });
            if (css !== r.cssText && !done.has(css)) { done.add(css); sh.insertRule(css, sh.cssRules.length); }
          } catch (e) {}
        }
        setTimeout(sweep, 4000); setTimeout(sweep, 15000);         // did the fresh copy arrive?
      };
      setTimeout(go, [1500, 5000, 12000][n]);
    };
    const sweep = () => { try { document.fonts.forEach((f) => { if (f.status === 'error') { const k = fkey(f); if (!well(k)) again(k); } }); } catch (e) {} };
    const settle = () => {
      try {
        const pre = [...document.querySelectorAll('link[rel~="preload" i][as="font" i]')].map((l) => { try { const u = new URL(l.href); return u.origin + u.pathname; } catch (e) { return ''; } }), asks = [];
        for (const r of pre.length ? rules() : []) {
          const k = rkey(r), base = r.parentStyleSheet.href || document.baseURI; let m = false;
          r.cssText.replace(urlRe, (x, q, u) => { try { const y = new URL(u, base); if (pre.indexOf(y.origin + y.pathname) >= 0) m = true; } catch (e) {} return x; });
          if (!m || well(k) || !has(k, ['unloaded'])) continue;
          const g = (q) => r.style.getPropertyValue(q);
          asks.push(document.fonts.load((g('font-style') || 'normal') + ' ' + ((g('font-weight') || '400').trim().split(/\s+/)[0]) + ' 16px "' + g('font-family').replace(/["']/g, '') + '"').catch(() => {}));
        }
        Promise.all(asks).then(sweep);
      } catch (e) { sweep(); }
    };
    if (document.fonts.addEventListener) document.fonts.addEventListener('loadingerror', sweep);
    addEventListener('online', () => setTimeout(sweep, 1500));    // Safari is silent about a font that failed later in the visit
    sweep();
    if (document.fonts.ready) document.fonts.ready.then(sweep);
    const late = () => setTimeout(/Apple/.test(navigator.vendor || '') ? settle : sweep, 1500);
    if (document.readyState === 'complete') late(); else addEventListener('load', late);
  }
})();
