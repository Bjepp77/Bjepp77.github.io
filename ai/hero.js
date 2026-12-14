// Scroll-told hero: one line at a time while the hero is pinned (CSS sticky), then the buttons.
// Passive scroll listener + rAF only; the wheel is never locked. Without JS or with
// reduced motion, the class is never added and the stacked layout stays.
(function () {
  var root = document.documentElement;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.add('hero-scroll');
  var STEP = 1.4; // viewport heights of scroll per step (4 lines, then buttons); section = 100 + 5*STEP*100 = 800vh
  var HYST = 0.02; // fraction of a step: scroll must pass a boundary by this much before the frame flips back or forth
  var hero, frames, jump, cur = 0, ticking = false;
  // Scroll only picks WHICH frame is active; the fade itself is a timed CSS transition (see ai.css),
  // so a line can never rest half-faded however fast or wherever the reader stops.
  function update() {
    ticking = false;
    var d = -hero.getBoundingClientRect().top / (innerHeight * STEP);
    d = Math.max(0, Math.min(5, d));
    while (cur < 4 && d > cur + 1 + HYST) cur++;
    while (cur > 0 && d < cur - HYST) cur--;
    for (var k = 0; k < frames.length; k++) {
      var on = k === Math.min(cur, 3);
      frames[k].classList.toggle('on', on);
      frames[k].classList.toggle('past', k < Math.min(cur, 3));
    }
    jump.classList.toggle('on', cur >= 4);
  }
  function req() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  document.addEventListener('DOMContentLoaded', function () {
    hero = document.querySelector('.hero');
    frames = hero.querySelectorAll('.fr');
    jump = hero.querySelector('.jump');
    addEventListener('scroll', req, { passive: true });
    addEventListener('resize', req);
    update();
  });
})();
