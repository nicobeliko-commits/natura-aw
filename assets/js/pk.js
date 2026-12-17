/* NATURA events: the week follows the scroll (12 Dec 2026). Scroll position drives it, so it also runs with Reduce Motion on. */
(function () {
  var list = document.querySelector('[data-pk-days]');
  if (!list) return;
  var days = [].slice.call(list.children);
  var imgs = [].slice.call(document.querySelectorAll('.pk-stage__img'));
  var num = document.querySelector('[data-pk-n]');
  var stage = document.querySelector('.pk-stage__arch');
  var cur = -1, ticking = false;
  function frame() {
    ticking = false;
    var mid = innerHeight / 2, best = 0, bd = 1e9;
    days.forEach(function (d, i) {
      var r = d.getBoundingClientRect(), c = r.top + r.height / 2, dist = Math.abs(c - mid);
      if (dist < bd) { bd = dist; best = i; }
      var fig = d.querySelector('.pk-day__fig');
      if (fig && fig.offsetParent) {
        var p = Math.min(1, Math.max(0, 1 - (r.top + r.height * .3 - mid) / innerHeight));
        fig.style.setProperty('--pk-p', p.toFixed(3));
      }
    });
    if (best !== cur) {
      cur = best;
      days.forEach(function (d, i) { d.classList.toggle('is-on', i === best); });
      imgs.forEach(function (m, i) { m.classList.toggle('is-on', i === best); });
      if (num) num.textContent = ('0' + (best + 1)).slice(-2);
    }
    lit();
    if (stage) {
      var r0 = days[best].getBoundingClientRect();
      var q = Math.min(1, Math.max(0, (mid - r0.top) / Math.max(1, r0.height)));
      stage.style.setProperty('--pk-p', q.toFixed(3));
    }
  }
  var pearls = [].slice.call(document.querySelectorAll('.pk .btn'));
  function lit() { var vh = innerHeight; pearls.forEach(function (b) { var r = b.getBoundingClientRect(), c = r.top + r.height / 2; b.classList.toggle('is-lit', matchMedia('(hover: none)').matches && r.height > 0 && c > vh * .3 && c < vh * .7); }); }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  frame();
})();
