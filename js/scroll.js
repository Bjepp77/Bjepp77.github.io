/* scroll.js: smooth scroll and scroll effects for the homepage.
 *
 * Rules this file keeps:
 * - One requestAnimationFrame loop drives Lenis and every effect.
 * - Effects write only CSS variables (and the transforms CSS builds from them).
 * - Layout is measured on resize, load and font load, never inside the loop.
 * - Reduced motion: no Lenis, no effects, everything visible.
 * - Narrow screens (760px and under): native scroll, no parallax, reveals stay on.
 * - Without JS none of this runs, and the page is fully visible.
 */
(() => {
  const root = document.documentElement;
  root.classList.add('has-js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wide = matchMedia('(min-width: 761px)');

  /* ---------- Reveals (.rv) ----------
   * Reduced motion: all shown now. Otherwise the loop below adds .in once an element's
   * cached top passes 90% of the viewport. (An IntersectionObserver cannot do this here:
   * the screenshots start fully clipped by clip-path, and Chrome then never reports them.) */
  const rv = [...document.querySelectorAll('.rv')];
  if (reduce) {
    rv.forEach(e => e.classList.add('in'));
    document.querySelectorAll('.bgv').forEach(v => { v.removeAttribute('autoplay'); v.pause(); });
  }

  /* ---------- Folio counter ("III / VII") ---------- */
  const folio = document.getElementById('folio'), fn = document.getElementById('fn');
  const fo = new IntersectionObserver(es => es.forEach(x => {
    if (x.isIntersecting) { fn.textContent = x.target.dataset.n; folio.classList.add('on'); }
  }), { rootMargin: '-45% 0px -45% 0px' });
  document.querySelectorAll('.spread').forEach(s => fo.observe(s));
  const eo = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) folio.classList.remove('on'); }), { threshold: .2 });
  document.querySelectorAll('.hero,.colo,footer').forEach(s => eo.observe(s));

  if (reduce) return; // nothing below runs for reduced motion

  /* ---------- Elements the effects touch ---------- */
  const bar = document.querySelector('.sprog');           // progress hairline
  const hero = document.querySelector('.hero');           // hero exit
  const colo = document.querySelector('.colo');           // experience path (scrubbed in place, no pin)
  const spreads = [...document.querySelectorAll('.spread')]; // parallax + number drift
  const ease = t => Math.min(1, 1.001 - Math.pow(2, -10 * t)); // ease-out-expo for anchor jumps

  let lenis = null, fx = false, y = 0, vh = innerHeight, max = 1, dirty = true;
  let heroH = 1, lastHero = '', hidden = [], stage = { top: 0, len: 1 }, boxes = [];

  /* Measure once per layout change. These cached numbers are all the loop reads. */
  function measure() {
    vh = innerHeight;
    y = scrollY; // Lenis keeps the real window scroll in step, so rect.top + scrollY is page position
    max = Math.max(1, root.scrollHeight - vh);
    heroH = hero.offsetHeight;
    const r = colo.getBoundingClientRect();
    // Path progress runs from "section top at 85% of the viewport" to "section top at 15%": no pin, no runway.
    stage = { top: r.top + y - vh * 0.85, len: vh * 0.7 };
    hidden = rv.filter(e => !e.classList.contains('in'))
      .map(e => ({ e, top: e.closest('[hidden]') ? Infinity : e.getBoundingClientRect().top + y }));
    boxes = spreads.map(el => { const b = el.getBoundingClientRect(); return { el, top: b.top + y, h: b.height, p: null }; });
    dirty = true;
  }

  /* Turn smooth scroll and effects on for wide screens, off for narrow ones. */
  function mode() {
    fx = wide.matches;
    root.classList.toggle('fx', fx);
    if (fx && !lenis) {
      // Mouse wheel and trackpad are smoothed; touch stays native (syncTouch off).
      lenis = new Lenis({ lerp: .1, smoothWheel: true, syncTouch: false, autoRaf: false });
      lenis.on('scroll', () => { y = lenis.scroll; dirty = true; });
      window.lenis = lenis;
    } else if (!fx && lenis) {
      lenis.destroy(); lenis = null; window.lenis = undefined;
      // clear what the effects wrote so narrow screens get the plain layout
      hero.style.removeProperty('--hero'); lastHero = '';
      colo.style.removeProperty('--progress');
      spreads.forEach(s => { s.style.removeProperty('--p'); s.classList.remove('act'); });
    }
    measure();
  }

  addEventListener('scroll', () => { if (!lenis) { y = scrollY; dirty = true; } }, { passive: true });
  addEventListener('resize', measure);
  addEventListener('load', measure);
  document.fonts && document.fonts.ready.then(measure);
  new ResizeObserver(measure).observe(document.body); // late images or a hidden spread change the page height
  wide.addEventListener('change', mode);

  /* ---------- Anchor links: eased scroll, hash kept, focus moved for the skip link ---------- */
  const OFFSET = 0; // the masthead is not sticky, so no header offset is needed; set it here if that changes
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || !lenis || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    const target = document.querySelector(a.getAttribute('href'));
    if (!target) return;
    e.preventDefault();
    lenis.scrollTo(target, { offset: OFFSET, duration: 1.4, easing: ease });
    history.pushState(null, '', a.getAttribute('href'));
    if (a.classList.contains('skip')) { target.tabIndex = -1; target.focus({ preventScroll: true }); }
  });

  /* ---------- The one loop ---------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function frame(t) {
    requestAnimationFrame(frame);
    if (lenis) lenis.raf(t);
    if (!dirty) return;
    dirty = false;

    // 0. Reveals, on every width. Anything above the viewport (a reload halfway down) shows too.
    if (hidden.length) hidden = hidden.filter(h => {
      if (h.top < y + vh * .9) { h.e.classList.add('in'); return false; }
      return true;
    });

    // 1. Progress hairline: scaleX(0..1), on every width.
    bar.style.setProperty('--sp', (clamp(y / max, 0, 1)).toFixed(4));
    if (!fx) return;

    // 2. Hero exit: 0 at the top, 1 once the hero has scrolled away.
    const hp = clamp(y / heroH, 0, 1).toFixed(4);
    if (hp !== lastHero) { lastHero = hp; hero.style.setProperty('--hero', hp); }

    // 3. Experience stage: --progress 0..1 while the stage is held. CSS draws the path from it.
    colo.style.setProperty('--progress', clamp((y - stage.top) / stage.len, 0, 1).toFixed(4));

    // 4 and 5. Per spread: --p is -1 (spread below centre) to 1 (above centre).
    // Screenshots and outlined numbers read it. Only spreads near the viewport are written,
    // and only they carry .act (which turns on will-change).
    for (const b of boxes) {
      const raw = (y + vh / 2 - (b.top + b.h / 2)) / (vh / 2 + b.h / 2);
      const near = raw > -1.1 && raw < 1.1;
      if (near !== b.el.classList.contains('act')) b.el.classList.toggle('act', near);
      if (!near) continue;
      const p = clamp(raw, -1, 1).toFixed(3);
      if (p !== b.p) { b.p = p; b.el.style.setProperty('--p', p); }
    }
  }

  mode();
  requestAnimationFrame(frame);
})();
