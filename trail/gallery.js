import * as THREE from 'three';
const root = document.querySelector('.peaks'), $ = s => root.querySelector(s);
const BASE = new URL('.', import.meta.url).href; // data files sit next to this script

// gallery order; fields missing from a peak's json fall back to these
const PEAKS = [
  {slug: 'sundance', label: "Sundance · Bishop's Bowl to Pipeline · Amy's Ridge to Wildwood"},
  {slug: 'sneffels', peak: {name: 'Mount Sneffels', ft: 14155}, routeName: 'South Slopes', label: 'Mount Sneffels · 14,155 ft · South Slopes'},
  {slug: 'shasta', label: 'Mount Shasta · 14,179 ft · Hotlum-Bolam'},
  {slug: 'timpanogos', label: 'Mount Timpanogos · 11,752 ft · Timpooneke'},
  {slug: 'imogen', label: 'Imogene Pass · 13,114 ft · Camp Bird to Tomboy'},
  {slug: 'nebo', label: 'Mount Nebo · 11,933 ft · North Peak trail'},
  {slug: 'pfeifferhorn', label: 'Pfeifferhorn · 11,326 ft · Red Pine'},
];
const SIZE = 1700, DRAW = 6000, TURN = 90000, EX = 1.6; // EX: vertical exaggeration

const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 4/3, 10, 20000);
let tilt = .42; // camera elevation angle, radians; vertical drag changes it
const view = () => new THREE.Vector3(Math.cos(.6) * Math.cos(tilt), Math.sin(tilt), Math.sin(.6) * Math.cos(tilt));

// look: 'map' (navy elevation ramp) or 'sat' (aerial imagery). Set by data-look on .peaks, or ?look=sat.
let look = new URLSearchParams(location.search).get('look') || root.dataset.look || 'map';
const vert = `uniform vec2 dim; varying float vh; varying vec3 vn; varying vec2 vuv;
  void main(){ vh = position.y; vn = normal; vuv = vec2(position.x/dim.x+.5, .5-position.z/dim.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`;
const frag = `uniform float step; uniform float top; uniform float sat; uniform float wall; uniform sampler2D tex; varying float vh; varying vec3 vn; varying vec2 vuv;
  vec3 ramp(float e){ vec3 a=vec3(.933,.949,.965), b=vec3(.725,.800,.878), c=vec3(.369,.522,.682), d=vec3(0.,.180,.365);
    return e<.33 ? mix(a,b,e/.33) : e<.66 ? mix(b,c,(e-.33)/.33) : mix(c,d,(e-.66)/.34); }
  void main(){ float t = vh/step; float d = abs(fract(t-.5)-.5)/max(fwidth(t),.002);
    float line = 1. - smoothstep(.6, 1.6, d);
    float shade = .5 + .55*clamp(dot(normalize(vn), normalize(vec3(-.6,.8,.4))),0.,1.);
    vec3 col = ramp(clamp(vh/top,0.,1.))*shade; float lum = dot(col, vec3(.3,.59,.11));
    vec3 lc = lum < .35 ? mix(col, vec3(1.), .4) : col*.7;
    if (sat > .5) { float l = clamp(dot(normalize(vn), normalize(vec3(-.6,.8,.4))),0.,1.);
      vec3 im = texture2D(tex, clamp(vuv,0.,1.)).rgb * (.8 + .35*l);
      gl_FragColor = vec4(wall > .5 ? vec3(.36,.33,.29)*(.7+.4*l) : im, 1.); return; } // walls: flat earth tone
    gl_FragColor = vec4(mix(col, lc, line*.8), 1.); }`;
const niceStep = r => [20, 40, 50, 100, 200].find(s => r / s <= 22) || 250;

async function build(cfg) {
  const meta = {...cfg, ...await fetch(BASE + cfg.slug + '.json').then(r => r.json())};
  meta.peak = {...cfg.peak, ...meta.peak}; meta.routeName ??= cfg.routeName;
  const raw = new Uint16Array(await fetch(BASE + cfg.slug + '.bin').then(r => r.arrayBuffer()));
  const {w, h, mpp, scale} = meta;
  const E = (x, y) => raw[Math.min(h-1,Math.max(0,y)) * w + Math.min(w-1,Math.max(0,x))] * scale * EX; // exaggerated metres above base
  const Eb = (x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    return E(x0,y0)*(1-fx)*(1-fy) + E(x0+1,y0)*fx*(1-fy) + E(x0,y0+1)*(1-fx)*fy + E(x0+1,y0+1)*fx*fy; };
  let relief = 0; for (let i = 0; i < raw.length; i++) relief = Math.max(relief, raw[i]); relief *= scale;
  const W = (w-1) * mpp, D = (h-1) * mpp, floor = -Math.max(80, relief * .15) * EX;
  const toX = gx => gx * mpp - W/2, toZ = gy => gy * mpp - D/2;
  const uni = {step: {value: niceStep(relief) * EX}, top: {value: relief * EX}, dim: {value: new THREE.Vector2(W, D)}, sat: {value: 0}, wall: {value: 0}, tex: {value: null}};
  const mat = new THREE.ShaderMaterial({uniforms: uni, vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide});
  const wallMat = new THREE.ShaderMaterial({uniforms: {...uni, wall: {value: 1}}, vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide});
  const world = new THREE.Group();

  const g = new THREE.PlaneGeometry(W, D, w-1, h-1); g.rotateX(-Math.PI/2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, E(i % w, Math.floor(i / w)));
  g.computeVertexNormals();
  world.add(new THREE.Mesh(g, mat));

  const wall = pts => { const pos = [], idx = [];
    pts.forEach(([x, z, y], i) => { pos.push(x, floor, z, x, y, z); if (i) { const a = (i-1)*2; idx.push(a, a+1, a+2, a+1, a+3, a+2); } });
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setIndex(idx); wg.computeVertexNormals();
    world.add(new THREE.Mesh(wg, wallMat)); };
  const edge = (n, f) => Array.from({length: n}, (_, i) => f(i));
  wall(edge(w, i => [toX(i), toZ(0), E(i,0)])); wall(edge(w, i => [toX(i), toZ(h-1), E(i,h-1)]));
  wall(edge(h, i => [toX(0), toZ(i), E(0,i)])); wall(edge(h, i => [toX(w-1), toZ(i), E(w-1,i)]));

  // trails: resample every ~2 m of map distance (capped at 4000 pts), drape slightly above ground.
  // A peak has one route; a resort json may carry several in routes, plus faint context runs and lifts.
  const lift = 3 * Math.max(1, mpp / 7.5), f = SIZE / Math.max(W, D);
  const drape = (R, cap = 4000) => { const pts = [];
    let len = 0; for (let i = 1; i < R.length; i++) len += Math.hypot(R[i][0]-R[i-1][0], R[i][1]-R[i-1][1]) * mpp;
    const stepM = Math.max(2, len / cap);
    for (let i = 1; i < R.length; i++) {
      const [ax, ay] = R[i-1], [bx, by] = R[i], n = Math.max(1, Math.ceil(Math.hypot(bx-ax, by-ay) * mpp / stepM));
      for (let k = 0; k < n; k++) { const gx = ax + (bx-ax)*k/n, gy = ay + (by-ay)*k/n; pts.push(new THREE.Vector3(toX(gx), Eb(gx, gy) + lift, toZ(gy))); }
    }
    const L = R[R.length-1]; pts.push(new THREE.Vector3(toX(L[0]), Eb(L[0], L[1]) + lift, toZ(L[1]))); return pts; };
  const red = new THREE.MeshBasicMaterial({color: '#E4002B'});
  const tubes = (meta.routes ?? [meta.route]).map(R => { const pts = drape(R), segs = Math.min(pts.length * 2, 6000);
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, 7 / f, 6, false);
    world.add(new THREE.Mesh(geo, red)); return {geo, segs, perSeg: geo.index.count / segs, pts}; });
  const ctx = new THREE.MeshBasicMaterial({color: '#FFFFFF', transparent: true, opacity: .75});
  for (const R of meta.runs ?? []) { const pts = drape(R, 400); if (pts.length > 1) world.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length, 3 / f, 4, false), ctx)); }
  const cable = new THREE.MeshBasicMaterial({color: '#1B1B1B'});
  for (const [a, b] of meta.lifts ?? []) { const up = 12 * EX, A = new THREE.Vector3(toX(a[0]), Eb(a[0], a[1]) + up, toZ(a[1])), B = new THREE.Vector3(toX(b[0]), Eb(b[0], b[1]) + up, toZ(b[1]));
    world.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(A, B), 1, 2.5 / f, 4, false), cable)); }
  const pts = tubes[0].pts;

  world.scale.setScalar(f);
  // frame: fit the block's bounding sphere, so any shape stays in view while it turns
  const sph = new THREE.Box3().setFromObject(world).getBoundingSphere(new THREE.Sphere());
  const s = {uni, slug: cfg.slug};
  return Object.assign(s, {world, meta, tubes, elevAt: pts.map(v => (v.y - lift) / EX + meta.base), target: sph.center, dist: sph.radius / Math.sin(THREE.MathUtils.degToRad(15)) * .92});
}

// imagery loads only when the satellite look is on; one shared uniform object per peak feeds top and walls
const texLoader = new THREE.TextureLoader();
const applyLook = s => { s.uni.sat.value = look === 'sat' ? 1 : 0;
  if (look === 'sat' && !s.uni.tex.value) { const t = texLoader.load(BASE + s.slug + '.sat.jpg'); t.anisotropy = renderer.capabilities.getMaxAnisotropy(); s.uni.tex.value = t; } };
const cache = new Map(), load = i => { if (!cache.has(i)) cache.set(i, build(PEAKS[i]).then(s => (applyLook(s), s))); return cache.get(i); };
const lookBtn = $('.look');
const setLook = v => { look = v; root.dataset.look = v; if (lookBtn) lookBtn.textContent = v === 'sat' ? 'Map' : 'Satellite';
  for (const p of cache.values()) p.then(applyLook).catch(() => {}); };
if (lookBtn) lookBtn.onclick = () => setLook(look === 'sat' ? 'map' : 'sat');
setLook(look);
const nameEl = $('#name'), ftEl = $('#ft'), noteEl = $('#note'), dotsEl = $('#dots');
const dots = PEAKS.map((c, i) => { const b = document.createElement('button'); b.setAttribute('aria-label', 'Mountain ' + (i+1)); b.onclick = () => show(i); dotsEl.append(b); return b; });
let cur = null, idx = 0, t0 = null, visible = false, token = 0;

async function show(i) {
  idx = (i + PEAKS.length) % PEAKS.length; const my = ++token;
  dots.forEach((d, k) => d.setAttribute('aria-current', k === idx));
  let s; try { s = await load(idx); } catch (e) { nameEl.textContent = 'Data missing: ' + PEAKS[idx].slug; return; }
  if (my !== token) return;
  if (cur) scene.remove(cur.world);
  cur = s; scene.add(s.world);
  const m = s.meta;
  nameEl.textContent = m.label ?? `${m.peak.name} · ${m.peak.ft.toLocaleString()} ft · ${m.routeName}`;
  noteEl.textContent = m.approx ? ' Upper route approximated from terrain.' : '';
  t0 = visible ? performance.now() : null;
  load(idx + 1 < PEAKS.length ? idx + 1 : 0).catch(() => {});
}
$('.prev').onclick = () => show(idx - 1);
$('.next').onclick = () => show(idx + 1);
addEventListener('keydown', e => { if (!visible || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return; if (e.key === 'ArrowLeft') show(idx - 1); if (e.key === 'ArrowRight') show(idx + 1); });
// drag to turn (and tilt); flick to spin. A tap with no drag replays the route.
const IDLE = Math.PI * 2 / TURN; // rad per ms, counterclockwise seen from above
let yaw = 0, vel = IDLE, drag = null;
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); canvas.classList.add('drag');
  drag = {x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, v: 0}; vel = 0; });
canvas.addEventListener('pointermove', e => { if (!drag) return;
  const now = performance.now(), dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = Math.max(1, now - drag.t);
  yaw += dx * .008; tilt = Math.min(1.2, Math.max(.12, tilt + dy * .005));
  drag.v = drag.v * .5 + (dx * .008 / dt) * .5; drag.moved += Math.abs(dx) + Math.abs(dy);
  drag.x = e.clientX; drag.y = e.clientY; drag.t = now; });
const release = () => { if (!drag) return; canvas.classList.remove('drag');
  if (drag.moved < 6) { t0 = performance.now(); vel = IDLE; }
  else vel = performance.now() - drag.t > 80 ? 0 : Math.max(-.03, Math.min(.03, drag.v)); // held still before letting go: no throw
  drag = null; };
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
let last = performance.now();

function size() { const r = canvas.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); }
size(); addEventListener('resize', size);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = t => t < .5 ? 2*t*t : 1 - Math.pow(-2*t+2, 2)/2;
new IntersectionObserver(e => { visible = e[0].isIntersecting; if (visible && t0 === null) t0 = performance.now(); }).observe(canvas);

function frame(now) {
  requestAnimationFrame(frame);
  if (!visible || !cur) return;
  const k = reduce ? 1 : ease(Math.min(1, (now - (t0 ?? now)) / DRAW));
  for (const t of cur.tubes) t.geo.setDrawRange(0, Math.round(Math.max(1, Math.round(k * t.segs)) * t.perSeg));
  ftEl.textContent = cur.tubes.length > 1 ? cur.meta.km.reduce((a, b) => a + b, 0).toFixed(1) + ' km' // several runs: total length, not one elevation
    : Math.round(cur.elevAt[Math.round(k * (cur.elevAt.length-1))] * 3.28084).toLocaleString() + ' ft';
  const dt = Math.min(64, now - last); last = now;
  if (!drag) { yaw += vel * dt; const rest = reduce ? 0 : IDLE; vel = rest + (vel - rest) * Math.exp(-dt / 1500); } // a throw slows back to the idle turn
  cur.world.rotation.y = yaw;
  camera.position.copy(view()).multiplyScalar(cur.dist).add(cur.target); camera.lookAt(cur.target);
  renderer.render(scene, camera);
}
show(0); requestAnimationFrame(frame);
