/* ==========================================================
   Nimbus Air — bird's-eye aircraft + x-ray seat map + camera
   World units are metres. Nose at y=0, tail at y=length, centreline x=0.
   ========================================================== */
(function () {
  const NB = window.NB;
  const NS = 'http://www.w3.org/2000/svg';
  const P = (NB.Plane = {});

  let svg, world, planeG, cabinWrap, xrClipRect, scanG, dimsG, ring, fxG = [];
  let ac = null, map = null, mode = 'hidden', flight = null;
  const cam = { x: 0, y: 0, ppm: 4 }, tgt = { x: 0, y: 0, ppm: 4 };
  const insets = { left: 0, right: 0, top: 64, bottom: 0 };
  let xray = 0, xrayT = 0, depart = 0, departV = 0, wob = 0, clock = 0, last = performance.now();
  let zoomRate = 2.2, handlers = {}, drag = null, selected = null, geo = null;
  let W = window.innerWidth, H = window.innerHeight;

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  // Text drawn at font-size 10 and scaled, which renders reliably at metre scale.
  function text(parent, x, y, str, sizeM, cls, rot) {
    const t = el('text', { class: cls || '', 'font-size': 10, transform: `translate(${x},${y})${rot ? ` rotate(${rot})` : ''} scale(${sizeM / 10})` }, parent);
    t.textContent = str;
    return t;
  }

  /* ---------- init ---------- */
  P.init = (svgEl, h) => {
    svg = svgEl;
    handlers = h || {};
    svg.innerHTML = `
      <defs>
        <linearGradient id="gFus" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stop-color="#8f9bab"/><stop offset=".16" stop-color="#d9e0e8"/>
          <stop offset=".46" stop-color="#ffffff"/><stop offset=".72" stop-color="#eef2f6"/><stop offset="1" stop-color="#8794a5"/>
        </linearGradient>
        <linearGradient id="gWingR" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#c9d1db"/><stop offset=".6" stop-color="#e8edf2"/><stop offset="1" stop-color="#d6dde5"/></linearGradient>
        <linearGradient id="gEng" x1="0" x2="1"><stop offset="0" stop-color="#58616d"/><stop offset=".45" stop-color="#c2cad4"/><stop offset="1" stop-color="#4a525d"/></linearGradient>
        <linearGradient id="gTail" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc067"/><stop offset="1" stop-color="#ff6a3d"/></linearGradient>
        <linearGradient id="gTrail" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".06" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <linearGradient id="gScan" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fe3ff" stop-opacity="0"/><stop offset="1" stop-color="#6fe3ff" stop-opacity=".35"/></linearGradient>
        <filter id="seatGlow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="0.09" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        <filter id="trailBlur" x="-50%" y="-5%" width="200%" height="110%"><feGaussianBlur stdDeviation="0.5"/></filter>
        <filter id="shadowBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.1"/></filter>
        <pattern id="hatch" width="0.36" height="0.36" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="0.36" height="0.36" fill="#12233a"/><rect width="0.09" height="0.36" fill="rgba(111,227,255,.16)"/>
        </pattern>
        <clipPath id="fusClip"><path id="fusClipPath"/></clipPath>
        <clipPath id="xrClip"><rect id="xrClipRect" x="-200" y="-10" width="400" height="0"/></clipPath>
      </defs>
      <g id="world"></g>`;
    world = svg.querySelector('#world');
    xrClipRect = svg.querySelector('#xrClipRect');

    svg.addEventListener('wheel', onWheel, { passive: false });
    svg.addEventListener('pointerdown', onDown);
    svg.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerup', onUp);
    svg.addEventListener('pointercancel', () => { drag = null; svg.classList.remove('dragging'); });
    svg.addEventListener('pointerleave', () => handlers.hover && handlers.hover(null));
    window.addEventListener('resize', () => {
      W = window.innerWidth; H = window.innerHeight;
      if (mode === 'reveal') revealTarget();
    });
    requestAnimationFrame(loop);
  };
  P.setInsets = (o) => { Object.assign(insets, o); if (mode === 'reveal') revealTarget(); };

  /* ---------- geometry ---------- */
  function computeGeo() {
    const L = ac.length, r = ac.fusW / 2, semi = ac.span / 2, wg = ac.wing;
    const nose = ac.fusW * 1.55, tailStart = L * 0.77;
    const halfW = (y) => (y < tailStart ? r : r * (1 - Math.pow((y - tailStart) / (L - tailStart), 1.5) * 0.82));
    const fus = `M0,0 C${r * 0.62},0 ${r},${nose * 0.4} ${r},${nose} L${r},${tailStart} C${r},${tailStart + (L - tailStart) * 0.55} ${r * 0.42},${L - 0.5} ${r * 0.16},${L} L${-r * 0.16},${L} C${-r * 0.42},${L - 0.5} ${-r},${tailStart + (L - tailStart) * 0.55} ${-r},${tailStart} L${-r},${nose} C${-r},${nose * 0.4} ${-r * 0.62},0 0,0Z`;

    const tan = Math.tan(NB.rad(wg.sweep));
    const yLE = L * wg.rootLE, x0 = r * 0.9;
    const le = (x) => yLE + (x - x0) * tan;
    const xk = r + (semi - r) * wg.kink;
    const kChord = wg.root * 0.55 + wg.tip * 0.25;
    const rake = wg.tipStyle === 'raked' || wg.tipStyle === 'curved';
    const xb = rake ? semi * 0.9 : semi;
    const tipLEy = rake ? le(xb) + (semi - xb) * tan * (wg.tipStyle === 'raked' ? 2.1 : 1.7) : le(semi);
    const tipTEy = tipLEy + wg.tip * (rake ? 0.55 : 1);
    const kinkTE = le(xk) + kChord;
    const rootTE = yLE + wg.root;
    let wing = `M${x0},${yLE} L${xb},${le(xb)} `;
    if (wg.tipStyle === 'curved') wing += `Q${semi - 0.2},${le(xb) + (semi - xb) * tan * 0.6} ${semi},${tipLEy} `;
    else if (rake) wing += `L${semi},${tipLEy} `;
    wing += `L${semi},${tipTEy} L${xk},${kinkTE} L${x0},${rootTE}Z`;
    const teAt = (x) => (x < xk ? NB.lerp(rootTE, kinkTE, (x - x0) / (xk - x0)) : NB.lerp(kinkTE, tipTEy, (x - xk) / (semi - xk)));
    const flap = `M${x0 + 0.2},${rootTE - wg.root * 0.2} L${xk},${kinkTE - kChord * 0.24} L${semi * 0.93},${teAt(semi * 0.93) - wg.tip * 0.45}`;
    const ticks = [xk, semi * 0.68].map((x) => `M${x},${teAt(x) - 0.05} L${x},${teAt(x) - (x === xk ? kChord : wg.tip * 1.6) * 0.26}`).join(' ');

    const ex = r + (semi - r) * wg.eng;
    const nacFront = le(ex) - wg.nacL * 0.58, nacBack = nacFront + wg.nacL;
    const nw = wg.nacW;

    const yH = L * 0.845, hr = halfW(yH + 1) * 0.85, semiH = ac.span * 0.165;
    const hsRoot = L * 0.085, hsTip = hsRoot * 0.38, tanH = Math.tan(NB.rad(34));
    const hsTipLE = yH + (semiH - hr) * tanH;
    const hs = `M${hr},${yH} L${semiH},${hsTipLE} L${semiH},${hsTipLE + hsTip} L${hr},${yH + hsRoot}Z`;

    const vt0 = L * 0.79, vt1 = L * 0.99, vtw = ac.fusW * 0.07;
    const vt = `M0,${vt0} C${vtw},${vt0 + 2} ${vtw},${vt1 - 3} 0,${vt1} C${-vtw},${vt1 - 3} ${-vtw},${vt0 + 2} 0,${vt0}Z`;
    return { L, r, semi, nose, tailStart, fus, wing, flap, ticks, ex, nacFront, nacBack, nw, hs, vt, tipLEy, tipTEy, yLE, le, halfW };
  }

  /* ---------- build ---------- */
  P.build = (aircraft, seatMap, fl) => {
    ac = aircraft; map = seatMap; flight = fl; selected = null;
    geo = computeGeo();
    const g = geo, L = g.L, r = g.r;
    world.innerHTML = '';
    svg.querySelector('#fusClipPath').setAttribute('d', g.fus);

    planeG = el('g', { class: 'plane' }, world);

    // soft shadow cast on the clouds far below
    const sh = el('g', { transform: `translate(${ac.span * 0.09},${ac.span * 0.16})`, opacity: 0.26, filter: 'url(#shadowBlur)', fill: '#021428' }, planeG);
    fxG = [sh];
    el('path', { d: g.fus }, sh);
    el('path', { d: g.wing }, sh);
    el('path', { d: g.wing, transform: 'scale(-1,1)' }, sh);
    el('path', { d: g.hs }, sh);
    el('path', { d: g.hs, transform: 'scale(-1,1)' }, sh);

    // contrails
    const trails = el('g', { class: 'contrail', filter: 'url(#trailBlur)' }, planeG);
    fxG.push(trails);
    [1, -1].forEach((s) => {
      const x = g.ex * s, y0 = g.nacBack + 2;
      el('path', { d: `M${x - 0.35},${y0} L${x + 0.35},${y0} L${x + 2.6},${y0 + L * 3.2} L${x - 2.6},${y0 + L * 3.2}Z`, fill: 'url(#gTrail)' }, trails);
    });

    // engines (under the wing) then wings, both sides
    [1, -1].forEach((s) => {
      const side = el('g', { transform: `scale(${s},1)` }, planeG);
      const ex = g.ex, nw = g.nw;
      el('rect', { x: ex - nw / 2, y: g.nacFront, width: nw, height: g.nacBack - g.nacFront, rx: nw * 0.42, fill: 'url(#gEng)' }, side);
      el('rect', { x: ex - nw / 2 + 0.08, y: g.nacFront, width: nw - 0.16, height: 0.32, rx: 0.16, fill: '#262c35' }, side);
      el('path', { d: `M${ex - nw * 0.22},${g.nacBack - 0.1} L${ex},${g.nacBack + nw * 0.45} L${ex + nw * 0.22},${g.nacBack - 0.1}Z`, fill: '#6d7581' }, side);
      el('path', { d: g.wing, fill: 'url(#gWingR)', stroke: 'rgba(60,75,95,.35)', 'stroke-width': 0.06 }, side);
      el('path', { d: g.flap + ' ' + g.ticks, fill: 'none', stroke: 'rgba(40,55,75,.28)', 'stroke-width': 0.07 }, side);
      if (ac.wing.tipStyle === 'sharklet') el('rect', { x: g.semi - 0.18, y: g.tipLEy + 0.1, width: 0.3, height: ac.wing.tip * 0.8, rx: 0.12, fill: '#ff8a4a' }, side);
      el('path', { d: g.hs, fill: 'url(#gWingR)', stroke: 'rgba(60,75,95,.35)', 'stroke-width': 0.05 }, side);
      el('path', { d: `M${g.halfW(L * 0.88) * 0.9},${L * 0.845 + L * 0.06} L${ac.span * 0.15},${L * 0.845 + (ac.span * 0.15 - g.halfW(L * 0.88)) * 0.67 + L * 0.03}`, stroke: 'rgba(40,55,75,.25)', 'stroke-width': 0.05, fill: 'none' }, side);
    });

    // fuselage skin
    const skin = el('g', {}, planeG);
    el('path', { d: g.fus, fill: 'url(#gFus)', stroke: 'rgba(60,75,95,.4)', 'stroke-width': 0.06 }, skin);
    const liv = el('g', { 'clip-path': 'url(#fusClip)' }, skin);
    el('rect', { x: -r, y: L * 0.82, width: r * 2, height: L * 0.2, fill: 'url(#gTail)', opacity: 0.92 }, liv);
    el('rect', { x: -r * 0.07, y: g.nose * 1.3, width: r * 0.14, height: L * 0.75, fill: '#ffb547', opacity: 0.55 }, liv);
    el('path', { d: `M${-r * 0.62},${g.nose * 0.44} Q0,${g.nose * 0.3} ${r * 0.62},${g.nose * 0.44} L${r * 0.74},${g.nose * 0.6} Q0,${g.nose * 0.49} ${-r * 0.74},${g.nose * 0.6}Z`, fill: '#1b2433' }, skin);
    const wm = text(skin, -r * 0.42, L * 0.3, 'NIMBUS', ac.fusW * 0.26, '', -90);
    wm.setAttribute('fill', '#13233b'); wm.setAttribute('font-weight', 800); wm.setAttribute('letter-spacing', 3); wm.setAttribute('text-anchor', 'middle'); wm.setAttribute('dominant-baseline', 'central');
    wm.setAttribute('transform', `translate(0,${L * 0.3}) rotate(-90) scale(${(ac.fusW * 0.26) / 10})`);
    el('path', { d: g.vt, fill: 'url(#gTail)' }, skin);

    // lights
    el('circle', { cx: -g.semi + 0.15, cy: g.tipLEy + 0.3, r: 0.32, fill: '#ff3b3b' }, planeG);
    el('circle', { cx: g.semi - 0.15, cy: g.tipLEy + 0.3, r: 0.32, fill: '#33ff8a' }, planeG);
    [[-g.semi + 0.1, g.tipTEy - 0.2], [g.semi - 0.1, g.tipTEy - 0.2], [0, L - 0.1]].forEach(([x, y], i) => {
      el('circle', { cx: x, cy: y, r: 0.55, fill: '#fff', class: 'blink' + (i === 2 ? ' b2' : '') }, planeG);
    });
    el('circle', { cx: 0, cy: L * 0.42, r: 0.3, fill: '#ff3b3b', class: 'beacon' }, planeG);

    buildCabin();
    dimsG = el('g', { opacity: 0, style: 'transition: opacity .8s ease' }, planeG);
    ring = null;
  };

  /* ---------- x-ray cabin ---------- */
  function buildCabin() {
    const g = geo, L = g.L, r = g.r, wi = map.wi;
    cabinWrap = el('g', { 'clip-path': 'url(#xrClip)' }, planeG);
    const inner = el('g', { 'clip-path': 'url(#fusClip)' }, cabinWrap);
    el('rect', { x: -r - 1, y: -1, width: r * 2 + 2, height: L + 2, fill: '#0a1628' }, inner);
    el('rect', { x: -wi / 2, y: 0, width: wi, height: L, fill: 'rgba(111,227,255,.035)' }, inner);

    // flight deck
    [-1, 1].forEach((s) => el('rect', { x: s * r * 0.3 - 0.28, y: g.nose * 0.62, width: 0.56, height: 0.6, rx: 0.12, fill: '#33465f' }, inner));
    // galleys
    map.galleys.forEach((gl) => {
      if (gl.y1 - gl.y0 < 0.4) return;
      el('rect', { x: -wi / 2 + 0.1, y: gl.y0, width: wi - 0.2, height: gl.y1 - gl.y0, rx: 0.12, fill: 'url(#hatch)' }, inner);
    });
    // aisles
    map.cabins.forEach((c) => c.aisles.forEach((ax) => {
      el('rect', { x: ax - 0.2, y: c.y0, width: 0.4, height: c.y1 - c.y0, fill: 'rgba(111,227,255,.06)' }, inner);
    }));
    // windows along the walls
    const win = el('g', { fill: 'rgba(111,227,255,.5)' }, inner);
    for (let y = map.start - 0.4; y < map.end + 0.6; y += 0.53) {
      if (map.doors.some((d) => Math.abs(d - y) < 0.75)) continue;
      el('rect', { x: r - 0.2, y, width: 0.09, height: 0.3 }, win);
      el('rect', { x: -r + 0.11, y, width: 0.09, height: 0.3 }, win);
    }
    // cabin labels, letters, row numbers
    map.cabins.forEach((c) => {
      text(inner, 0, c.y0 - 0.42, `${c.name.toUpperCase()} · ${c.cfg}`, 0.3, 'cab-label');
      const first = map.rows.find((rw) => rw.cabin === c.id);
      first.seats.forEach((s) => text(inner, s.x, first.y - first.pitch * 0.55, s.letter, 0.22, 'col-let'));
    });
    const aisleOf = {};
    map.cabins.forEach((c) => (aisleOf[c.id] = c.aisles[0]));
    // seats
    const seatsG = el('g', {}, inner);
    map.rows.forEach((row) => {
      if (aisleOf[row.cabin] !== undefined) text(seatsG, aisleOf[row.cabin], row.y + 0.02, String(row.num), 0.2, 'row-num');
      row.seats.forEach((s) => {
        const cls = ['seat', s.yours ? 'taken yours' : s.taken ? 'taken' : s.extra ? 'extra' : s.prem ? 'prem' : ''].join(' ');
        const sg = el('g', { class: cls, 'data-id': s.id, transform: `translate(${s.x},${s.y})` }, seatsG);
        if (s.cabin === 'J') el('rect', { x: -s.w * 0.68, y: -s.l * 0.58, width: s.w * 1.36, height: s.l * 1.16, rx: 0.14, class: 'pod', 'stroke-width': 0.03 }, sg);
        el('rect', { x: -s.w / 2, y: -s.l / 2, width: s.w, height: s.l, rx: Math.min(s.w, s.l) * 0.24, class: 'sb' }, sg);
        el('rect', { x: -s.w * 0.42, y: s.l * 0.2, width: s.w * 0.84, height: s.l * 0.24, rx: s.w * 0.1, class: 'sk' }, sg);
      });
    });
    // hull outline + doors (outside the hull clip)
    el('path', { d: g.fus, fill: 'none', stroke: 'rgba(160,220,255,.55)', 'stroke-width': 0.07 }, cabinWrap);
    map.doors.forEach((d) => {
      [-1, 1].forEach((s) => {
        el('rect', { x: s > 0 ? r - 0.16 : -r - 0.04, y: d - 0.45, width: 0.2, height: 0.9, rx: 0.05, fill: '#ffb547' }, cabinWrap);
        const t = text(cabinWrap, s * (r + 0.3), d + 0.1, 'EXIT', 0.24, 'col-let');
        t.style.fill = '#ffb547';
        t.setAttribute('text-anchor', s > 0 ? 'start' : 'end');
      });
    });
    // scan line
    scanG = el('g', { opacity: 0 }, planeG);
    el('rect', { x: -r * 1.5, y: -2.2, width: r * 3, height: 2.2, fill: 'url(#gScan)' }, scanG);
    el('rect', { x: -r * 1.7, y: -0.04, width: r * 3.4, height: 0.08, fill: '#bff4ff' }, scanG);
  }

  /* ---------- annotations shown in the reveal shot ---------- */
  function buildDims() {
    dimsG.innerHTML = '';
    const g = geo, L = g.L, px = 1 / tgt.ppm, fs = 11 * px;
    const tick = 6 * px;
    const ln = (d) => el('path', { d, class: 'dim-line', 'stroke-width': px }, dimsG);
    // wingspan
    const yS = g.tipTEy + 26 * px;
    ln(`M${-g.semi},${yS} L${g.semi},${yS} M${-g.semi},${yS - tick} L${-g.semi},${yS + tick} M${g.semi},${yS - tick} L${g.semi},${yS + tick}`);
    const tS = text(dimsG, g.semi * 0.55, yS + fs * 1.5, `WINGSPAN ${ac.span.toFixed(1)} m`, fs, 'dim-text');
    tS.setAttribute('text-anchor', 'middle');
    // length
    const xL = -g.semi - 30 * px;
    ln(`M${xL},0 L${xL},${L} M${xL - tick},0 L${xL + tick},0 M${xL - tick},${L} L${xL + tick},${L}`);
    const tL = text(dimsG, xL - fs * 0.7, L / 2, `LENGTH ${ac.length.toFixed(1)} m`, fs, 'dim-text', -90);
    tL.setAttribute('text-anchor', 'middle');
    // engine callout
    const ex = g.ex, ey = g.nacFront;
    ln(`M${ex},${ey - 0.3} L${ex + 40 * px},${ey - 46 * px} L${ex + 150 * px},${ey - 46 * px}`);
    el('circle', { cx: ex, cy: ey - 0.3, r: 2.5 * px, fill: '#6fe3ff' }, dimsG);
    text(dimsG, ex + 42 * px, ey - 52 * px, ac.engines.toUpperCase(), fs * 0.92, 'dim-text');
    // nose title
    ln(`M0,${-8 * px} L0,${-36 * px}`);
    const t1 = text(dimsG, 0, -62 * px, `${ac.maker} ${ac.name}${ac.nick ? ' ' + ac.nick : ''}`, fs * 1.9, 'dim-text lg');
    t1.setAttribute('text-anchor', 'middle');
    const t2 = text(dimsG, 0, -44 * px, `${flight.number} · ${flight.from.code} → ${flight.to.code} · FL${flight.fl} · M${ac.mach.toFixed(2)}`, fs, 'dim-text');
    t2.setAttribute('text-anchor', 'middle');
  }

  /* ---------- camera ---------- */
  function free() {
    const l = insets.left, r = W - insets.right, t = insets.top, b = H - insets.bottom;
    return { cx: (l + r) / 2, cy: (t + b) / 2, w: Math.max(200, r - l), h: Math.max(200, b - t) };
  }
  function revealTarget() {
    if (!ac) return;
    const f = free();
    tgt.ppm = Math.min(f.w * 0.84 / (ac.span + 16), f.h * 0.8 / (ac.length + 14));
    tgt.x = 0;
    tgt.y = ac.length * 0.5 - 4;
  }
  function cabinPpm() {
    const f = free();
    return NB.clamp((f.w * 0.62) / ac.fusW, 28, 78);
  }
  function clampTgt() {
    if (!map) return;
    tgt.y = NB.clamp(tgt.y, map.start - 1, map.end + 1);
    tgt.ppm = NB.clamp(tgt.ppm, 14, 140);
  }

  P.setMode = (m, opts = {}) => {
    if (!ac && m !== 'hidden') return;
    mode = m;
    svg.classList.toggle('on', m !== 'hidden');
    svg.classList.toggle('interactive', m === 'cabin');
    if (dimsG) dimsG.setAttribute('opacity', m === 'reveal' ? 1 : 0);
    // blurred shadow + contrails are expensive at cabin zoom and off-screen anyway
    fxG.forEach((n) => n.setAttribute('display', m === 'cabin' ? 'none' : 'inline'));
    if (m === 'hidden') { xray = xrayT = 0; depart = 0; return; }
    if (m === 'arrive') {
      revealTarget();
      cam.x = 0; cam.y = tgt.y; cam.ppm = tgt.ppm * (NB.reducedMotion ? 1 : 0.14);
      depart = 0; departV = 0; xray = xrayT = 0;
      zoomRate = 1.25;
      buildDims();
      mode = 'reveal';
      setTimeout(() => { if (mode === 'reveal') dimsG.setAttribute('opacity', 1); }, 900);
      dimsG.setAttribute('opacity', 0);
      return;
    }
    if (m === 'reveal') {
      revealTarget(); zoomRate = 2.2; xrayT = 0;
      buildDims();
    }
    if (m === 'cabin') {
      zoomRate = 2.4; xrayT = 1;
      tgt.ppm = cabinPpm(); tgt.x = 0;
      const f = free();
      if (opts.seat && map.seats[opts.seat]) tgt.y = map.seats[opts.seat].y;
      else if (opts.cabin) {
        const c = map.cabins.find((k) => k.id === opts.cabin) || map.cabins[0];
        tgt.y = c.y0 + (f.h / 2) / tgt.ppm - 1.2;
      }
      clampTgt();
    }
    if (m === 'depart') {
      xrayT = 0; zoomRate = 1.4; departV = 0;
      revealTarget(); tgt.ppm *= 0.7;
      if (dimsG) dimsG.setAttribute('opacity', 0);
    }
  };
  P.focusSeat = (id) => { if (map && map.seats[id]) { tgt.y = map.seats[id].y; clampTgt(); } };
  P.focusCabin = (cid) => {
    const c = map && map.cabins.find((k) => k.id === cid);
    if (c) { tgt.y = c.y0 + (free().h / 2) / cam.ppm - 1.2; clampTgt(); }
  };

  /** Dim every seat that is taken or fails the test. Pass null to clear. */
  P.filter = (test) => {
    if (!map) return;
    world.querySelectorAll('.seat').forEach((node) => {
      const s = map.seats[node.getAttribute('data-id')];
      node.classList.toggle('dim', !!test && (s.taken || !test(s)));
    });
  };

  P.select = (id) => {
    if (!map) return;
    world.querySelectorAll('.seat.sel').forEach((e) => e.classList.remove('sel'));
    if (ring) { ring.remove(); ring = null; }
    selected = id;
    if (!id) return;
    const node = world.querySelector(`.seat[data-id="${id}"]`);
    if (node) node.classList.add('sel');
    const s = map.seats[id];
    ring = el('circle', { cx: s.x, cy: s.y, r: 0.3, fill: 'none', stroke: '#ffb547', 'stroke-width': 0.06 }, cabinWrap);
    ring.innerHTML = '<animate attributeName="r" values="0.3;1.1" dur="1.4s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0" dur="1.4s" repeatCount="indefinite"/>';
  };

  /* ---------- input ---------- */
  function onWheel(e) {
    if (mode !== 'cabin') return;
    e.preventDefault();
    if (e.ctrlKey) tgt.ppm *= Math.exp(-e.deltaY * 0.01);
    else tgt.y += (e.deltaY * 0.9) / cam.ppm;
    clampTgt();
  }
  function seatFrom(target) {
    const n = target && target.closest && target.closest('.seat');
    return n ? map.seats[n.getAttribute('data-id')] : null;
  }
  function onDown(e) {
    if (mode !== 'cabin') return;
    drag = { y0: e.clientY, ty: tgt.y, moved: false, seat: seatFrom(e.target) };
    svg.setPointerCapture(e.pointerId);
  }
  function onMove(e) {
    if (mode !== 'cabin') return;
    if (drag) {
      const dy = e.clientY - drag.y0;
      if (Math.abs(dy) > 5) { drag.moved = true; svg.classList.add('dragging'); }
      if (drag.moved) { tgt.y = drag.ty - dy / cam.ppm; clampTgt(); }
      if (handlers.hover) handlers.hover(null);
      return;
    }
    const s = seatFrom(e.target);
    if (handlers.hover) handlers.hover(s, e.clientX, e.clientY);
  }
  function onUp(e) {
    if (!drag) return;
    const d = drag;
    drag = null;
    svg.classList.remove('dragging');
    try { svg.releasePointerCapture(e.pointerId); } catch (_) {}
    if (!d.moved && d.seat && !d.seat.taken && handlers.pick) handlers.pick(d.seat);
  }

  /* ---------- frame ---------- */
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now; clock += dt;
    if (!ac || mode === 'hidden') return;
    const L = ac.length;

    const still = NB.reducedMotion;
    const kz = still ? 1 : 1 - Math.exp(-dt * zoomRate);
    cam.ppm = Math.exp(NB.lerp(Math.log(cam.ppm), Math.log(tgt.ppm), kz));
    const kp = still ? 1 : 1 - Math.exp(-dt * (drag ? 22 : 6));
    cam.x += (tgt.x - cam.x) * kp;
    cam.y += (tgt.y - cam.y) * kp;
    if (zoomRate < 2 && Math.abs(Math.log(cam.ppm / tgt.ppm)) < 0.02) zoomRate = 2.2;

    // x-ray sweep from nose to tail
    const rate = xrayT > xray ? 0.62 : 1.8;
    xray = still ? xrayT : xrayT > xray ? Math.min(xrayT, xray + dt * rate) : Math.max(xrayT, xray - dt * rate);
    const e = NB.easeInOut(xray);
    xrClipRect.setAttribute('height', e * (L + 14));
    scanG.setAttribute('transform', `translate(0,${e * (L + 4) - 10})`);
    scanG.setAttribute('opacity', xray > 0.005 && xray < 0.995 ? 1 : 0);

    // gentle cruise motion in the wide shot
    const wobT = mode === 'reveal' && !still ? Math.sin(clock * 0.5) * 0.9 : 0;
    wob += (wobT - wob) * (1 - Math.exp(-dt * 2));
    if (mode === 'depart' && !still) { departV += dt * 55; depart -= departV * dt; }
    planeG.setAttribute('transform', `translate(0,${depart}) rotate(${wob} 0 ${L / 2})`);

    const f = free();
    const vw = W / cam.ppm, vh = H / cam.ppm;
    svg.setAttribute('viewBox', `${cam.x - f.cx / cam.ppm} ${cam.y - f.cy / cam.ppm} ${vw} ${vh}`);
  }
})();
