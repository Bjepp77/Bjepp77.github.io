// Scroll-told hero: one line at a time while the hero is pinned (CSS sticky), then the buttons.
// Passive scroll listener + rAF only; the wheel is never locked. Without JS or with
// reduced motion, the class is never added and the stacked layout stays.
(function () {
  var root = document.documentElement;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.add('hero-scroll');
  var STEP = 1.4; // viewport heights of scroll per step (4 lines, then buttons); section = 100 + 5*STEP*100 = 800vh
  var EDGE = 0.2; // crossfade width centred on each step boundary; the rest of a step is a full-opacity hold
  var hero, frames, jump, ticking = false;
  function ramp(t) { return Math.max(0, Math.min(1, t)); }
  function update() {
    ticking = false;
    var d = -hero.getBoundingClientRect().top / (innerHeight * STEP);
    d = Math.max(0, Math.min(5, d));
    for (var k = 0; k < frames.length; k++) {
      // in = 0..1 across boundary k, out = 0..1 across boundary k+1; out = 1 - in of the next line,
      // so the two never sit above 0.5 together
      var inn = k === 0 ? 1 : ramp((d - k) / EDGE + 0.5);
      var out = k === 3 ? 0 : ramp((d - k - 1) / EDGE + 0.5) * 0.9999; // 0.9999 breaks the exact 0.5/0.5 tie
      var y = 14 * (1 - inn) - 14 * out;
      frames[k].style.opacity = inn * (1 - out);
      frames[k].style.transform = y ? 'translateY(' + y + 'px)' : '';
    }
    jump.classList.toggle('on', d >= 4);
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
