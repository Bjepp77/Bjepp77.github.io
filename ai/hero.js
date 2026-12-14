// Scroll-told hero: one line at a time while the hero is pinned (CSS sticky), then the buttons.
// Passive scroll listener + rAF only; the wheel is never locked. Without JS or with
// reduced motion, the class is never added and the stacked layout stays.
(function () {
  var root = document.documentElement;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.add('hero-scroll');
  var STEP = 0.8; // viewport heights of scroll per step: 4 lines, then buttons
  var hero, frames, jump, cur = -1, ticking = false;
  function update() {
    ticking = false;
    var d = -hero.getBoundingClientRect().top;
    var i = Math.max(0, Math.min(4, Math.floor(d / (innerHeight * STEP))));
    if (i === cur) return;
    cur = i;
    for (var k = 0; k < frames.length; k++) {
      frames[k].classList.toggle('on', k === Math.min(i, 3));
      frames[k].classList.toggle('past', k < Math.min(i, 3));
    }
    jump.classList.toggle('on', i >= 4);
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
