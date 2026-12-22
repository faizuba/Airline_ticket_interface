/* ==========================================================
   Nimbus Air — dotted globe with great-circle route + altitude profile
   ========================================================== */
(function () {
  const NB = window.NB;

  // Very coarse coastlines [lon, lat]. Rendered as a dot-matrix so roughness reads as style.
  const LAND = [
    // North America
    [[-166,68.9],[-156,71.3],[-140,69.6],[-125,69.8],[-110,68.5],[-95,71.5],[-85,69.5],[-82,66],[-88,64],[-94,59],[-92,57],[-85,55.2],[-80,51.5],[-79,55],[-77,60.5],[-73,62],[-65,60],[-61,56],[-56,52],[-60,47],[-66,45],[-70,43.5],[-70.5,41.7],[-74,40.5],[-76,37],[-75.5,35.2],[-81,31.5],[-80,27],[-80.5,25.2],[-82,27],[-83,29.8],[-89,30.2],[-94,29.6],[-97.5,26],[-97.7,21.5],[-96,19],[-91,18.5],[-90.5,21],[-87,21.5],[-88,16],[-84,15.5],[-83.5,11],[-79.5,9.2],[-77.5,8.5],[-80,7.3],[-85.5,10],[-87.5,13],[-91.5,14],[-96,15.7],[-105,19.8],[-106,23],[-109.5,27],[-112.7,31.5],[-114.8,31.8],[-112,28.5],[-110,23],[-112,24.5],[-114,27.5],[-117,32.5],[-120.6,34.5],[-122.5,37.5],[-124.3,40.5],[-124,46],[-124.7,48.4],[-123,49],[-127.5,51],[-130,54.5],[-134,58],[-140,59.8],[-146,60.5],[-152,59],[-158,57],[-164,55],[-158,58.5],[-162,60],[-165,62.5],[-164.5,64.5],[-168,65.6]],
    // Greenland
    [[-73,78],[-60,82],[-35,83.5],[-20,82],[-18,77],[-22,70],[-30,68],[-40,65],[-43,60],[-48,61],[-52,65],[-54,69],[-58,75],[-68,76.5]],
    // South America
    [[-77.5,8.5],[-75,11],[-71.5,12.4],[-68,10.6],[-62,10.7],[-60,8.5],[-57,6],[-52,5],[-50,1.5],[-48,-1],[-44,-2.5],[-38.5,-4],[-35,-7],[-35,-9],[-37,-12],[-39,-15],[-39.5,-19],[-41,-22.5],[-44,-23],[-48,-25.5],[-48.5,-28.5],[-51,-31],[-53.5,-34],[-57,-35],[-57.5,-38],[-62,-39],[-65,-41],[-64.5,-42.5],[-67,-46],[-66,-48],[-69,-50.5],[-68.5,-52.5],[-70,-55],[-74,-52],[-75.5,-47],[-73.5,-42],[-73.5,-37],[-71.5,-30],[-70.3,-23],[-70.3,-18.5],[-75,-15.5],[-77,-12],[-79.5,-7.5],[-81.2,-5],[-80,-2],[-80,1],[-78.7,2.5],[-77.3,4],[-77.4,6.5]],
    // Eurasia
    [[-9.5,38.8],[-9.3,43],[-8,43.7],[-1.8,43.4],[-1.2,46],[-4.5,48],[-1.6,48.7],[1.5,50.2],[4,51.5],[5,53.3],[8.5,53.8],[8.2,56.8],[10.5,57.6],[10.5,54.5],[14,54],[18.5,54.7],[21,56],[21.5,57.5],[24,58.4],[24,59.4],[30,60],[32,64],[33,69.3],[41,67.5],[44,68.5],[53,68.5],[60,69],[68,68.5],[69,72.5],[73,72.8],[80,72.5],[87,74.5],[100,77.5],[105,77.6],[113,74],[128,73],[140,72.5],[150,71.5],[160,70],[170,70],[180,69],[178,64.5],[170,60],[163,58],[162,54],[158,51],[156.5,57],[151,59],[143,59.3],[137,54],[141,52.5],[140.5,48],[135,43.5],[131,42.5],[129.5,41],[128.3,38.5],[129.4,35.5],[126.5,34.4],[126.3,37.5],[125,39.5],[121.5,39],[122,40.5],[119,39.2],[118,38.5],[119,37],[122.5,37.4],[120.3,36],[119.2,34.6],[121,32],[122,30],[120.5,27.5],[119.5,25.5],[117,23.5],[114,22.3],[110.5,21],[108,21.5],[106,20],[105.7,18.5],[108,15.5],[109.3,12],[107,10.5],[105,8.6],[104.8,10.4],[103,10.6],[100.5,13.5],[99.2,10],[100.5,7],[103.4,4],[104.2,1.4],[101,2.8],[98.3,7.8],[98.6,10],[97.7,16.5],[94.5,17],[94,19.5],[92,21.5],[90,21.8],[87,21.5],[86.5,20],[80.3,15.5],[80.2,13],[79.8,10.3],[77.5,8],[76.4,9.5],[74.8,12.8],[73,18],[72.6,21.5],[70,22.5],[67,24.8],[62,25.2],[57.7,25.7],[56.3,27.1],[52,27.6],[50.5,29.5],[48.5,30],[49,27.5],[50.2,25.8],[51.6,24.4],[54.5,24.2],[56.2,26.2],[56.5,24.5],[58.5,23.6],[59.8,22.4],[57.8,19],[55,17.2],[52,16],[48.5,14],[45,12.8],[43.3,12.7],[42.8,15.5],[41,19],[39,21.5],[38,24],[35.2,28],[34.5,29.5],[34.3,31.3],[35,33],[36,35.8],[32,36.3],[30,36.3],[27.5,37],[26.3,39.5],[26.5,40.6],[29,41.2],[32,41.9],[36,41.7],[41.5,41.5],[40,43.5],[37.5,45],[38,47],[35,45.3],[33.5,44.5],[30.5,46.5],[29.7,45.2],[28.6,44],[28,41.8],[26,40.8],[23.5,40.3],[23,38.2],[21.5,36.8],[21,38.5],[19.5,40.5],[19.5,42],[15.5,44],[13.6,45.7],[12.3,45.3],[12.5,44],[14,42.5],[16,41.4],[18.5,40.2],[16.6,38.5],[15.7,38],[16,40],[12.5,41.6],[10.5,43],[8.7,44.4],[6,43.1],[3.2,43.3],[3.2,41.9],[0.9,41],[-0.3,39.5],[0.2,38.7],[-0.7,37.6],[-2.1,36.7],[-4.5,36.6],[-5.6,36],[-6.3,36.8],[-7.4,37.2],[-8.9,37]],
    // Scandinavia
    [[5,58],[5,62],[8,63.5],[11,64.8],[14,67.5],[15.5,68.6],[18,69.8],[21,70.2],[25,71],[28,71],[30,69.8],[29,68],[30,65],[29.8,63],[27,61],[22.5,60.2],[21.5,61],[21.2,63.5],[24,64.9],[25.4,65.4],[22,65.8],[21,64.5],[19.5,63.5],[17.5,62.3],[17.4,60.7],[18.8,60],[18,59.3],[16.5,57],[16,56.2],[14.2,55.4],[12.8,55.6],[12,57.6],[11,58.9],[10.6,59.9],[8,58.1],[6,58.1]],
    // Africa
    [[-17,21],[-16.5,24.5],[-13,27.8],[-9.8,30],[-9.6,32.5],[-6.8,34],[-5.9,35.8],[-2,35.1],[2,36.6],[10.3,37.2],[11,35],[10.3,33.6],[15,32.3],[19,30.3],[20,32],[23,32.6],[25,31.6],[29,30.9],[32.3,31.3],[34.2,31.3],[34.5,29.5],[33.5,27.5],[35.5,23.9],[37.3,21],[38.5,18],[39.7,15.2],[41.6,13.5],[43.3,12],[44,10.4],[51.2,11.8],[51,10.4],[49,6],[46,2],[42,-1],[40.2,-3],[39.3,-5],[39.7,-7.5],[40.5,-10.7],[40.6,-15],[37,-17.5],[35,-20],[35.5,-24],[32.8,-25.8],[32.5,-28.5],[30.8,-30.5],[27.5,-33.5],[25,-34],[20,-34.8],[18.4,-34],[18,-32],[16.5,-28.6],[15,-26.5],[14.4,-22.5],[12,-18],[11.8,-15.8],[13.5,-12],[13.2,-9],[12,-5],[9.5,-1.2],[9.8,2.5],[9.6,4],[8.5,4.5],[6,4.3],[4.5,6.3],[1.5,6.1],[-2,4.8],[-4.3,5.2],[-7.5,4.4],[-9.5,5.5],[-11.5,7],[-13.3,9],[-15,10.9],[-16.7,12.5],[-17.4,14.7],[-16.4,16.5],[-16.3,19.3]],
    // Australia
    [[113.5,-22],[114,-26],[115,-31.5],[115,-34.3],[118,-35],[123.5,-33.9],[126,-32.3],[131,-31.5],[134,-32.7],[136,-34.8],[138,-35.5],[140,-37.8],[143.5,-38.8],[146.3,-39.1],[150,-37.5],[151.3,-33.8],[153,-31],[153.6,-28],[153,-25.3],[150.8,-22.6],[149,-20.5],[146.2,-18.5],[145.3,-15],[143.5,-14],[142.5,-10.7],[141.6,-13],[141.6,-16.5],[140.6,-17.5],[139,-16.8],[136,-15.5],[135.5,-13.2],[137,-12.2],[136.5,-11.5],[132.6,-11.5],[131,-12.2],[129.5,-14.8],[128,-14.8],[126,-13.8],[124.5,-16.4],[122.3,-17.5],[121.5,-19.5],[118.5,-20.4],[116.7,-20.6]],
    // Great Britain, Ireland, Iceland
    [[-5.7,50],[-3,50.6],[1.3,51.2],[1.7,52.7],[0.2,53.5],[-0.5,54.5],[-1.6,55.6],[-2.1,57.7],[-3.8,57.6],[-3.3,58.6],[-5,58.6],[-5.6,57],[-6.2,56.5],[-5.5,55.3],[-4.7,54.8],[-3.2,54.9],[-3,53.4],[-4.6,53.3],[-4.3,52.2],[-5.3,51.8],[-3.2,51.4],[-5.5,50.1]],
    [[-6,52.2],[-6.3,54.1],[-7.3,55.3],[-8.5,54.6],[-10,54.2],[-9.6,53.3],[-10.3,51.9],[-9.4,51.5],[-8,51.8]],
    [[-22.5,64],[-24,65.5],[-21,66.2],[-16,66.5],[-13.6,65.2],[-15,64.3],[-18.7,63.4],[-21.7,63.8]],
    // Japan
    [[130,31.3],[131.4,31.5],[132,33.8],[135,33.5],[136.9,34.3],[138.8,34.6],[140,35],[140.9,36.9],[141,38.3],[142,39.6],[141.4,41.4],[143.2,42],[145.5,43.3],[144,44.2],[141.8,45.4],[141.3,43.2],[140,42.4],[140.3,41.2],[140,40],[139.8,38.3],[138.5,37.3],[136.8,37.3],[135.9,35.6],[133.3,35.5],[131,34.4],[129.7,33.2]],
    // Indonesia, New Guinea, Philippines, Taiwan, Sri Lanka
    [[95.3,5.6],[97.5,5.2],[100.4,2.2],[103.5,-1],[106,-3.2],[105.8,-5.8],[104.5,-5.9],[101.5,-3],[99.2,0],[97.9,2.2]],
    [[105.2,-6.8],[108.5,-6.6],[112.5,-6.9],[114.5,-7.8],[110.5,-8.2],[106.4,-7.4]],
    [[109,1.5],[109.6,-1],[110.2,-2.9],[114.5,-3.5],[116.5,-2.5],[117.5,0.8],[118.9,4.9],[117,6.9],[115.5,5.2],[113,3.1],[111,1.8]],
    [[131,-1.4],[134,-0.9],[138,-1.6],[141,-2.6],[145,-4.5],[147.5,-6.2],[150.5,-10.4],[147,-10.1],[144,-7.8],[141.2,-9.2],[138.2,-8.3],[137.6,-5.3],[133.5,-4],[132,-2.8]],
    [[120,14.5],[120.5,18.5],[122.3,18.5],[122,16],[124.2,13],[121.5,13.8]],
    [[120.1,23],[121.5,25.2],[121.9,24.6],[120.8,22]],
    [[79.8,6.3],[80,9.6],[81.9,7.5],[81.2,6.2]],
    // Madagascar, New Zealand, Cuba
    [[49.3,-12],[50.5,-15.5],[49.5,-17],[47.1,-24.9],[45.2,-25.5],[43.7,-23.5],[44.3,-20],[44.2,-16.5],[46.5,-15.8],[48,-13.5]],
    [[172.7,-34.5],[174.5,-36.5],[175.9,-37.5],[178.5,-37.7],[177,-39.2],[175,-41.5],[173,-41],[174.3,-41.7],[172.7,-43.5],[171.2,-44.5],[170.8,-45.9],[168.4,-46.6],[166.5,-45.8],[168.2,-44],[170.5,-43],[172.1,-40.6],[173,-40.5],[174.6,-39.6],[173.8,-39.2],[174.6,-37.5]],
    [[-85,21.8],[-81,23.1],[-77,21.8],[-74.2,20.2],[-77.5,19.9],[-80,21.7]],
  ];

  function inPoly(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  let dots = null;
  function buildDots() {
    const boxes = LAND.map((p) => {
      let a = 999, b = -999, c = 999, d = -999;
      p.forEach(([x, y]) => { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); });
      return [a, b, c, d];
    });
    dots = [];
    const S = 2.0;
    for (let lat = -56; lat <= 84; lat += S) {
      const step = S / Math.max(0.2, Math.cos(NB.rad(lat)));
      for (let lon = -180; lon < 180; lon += step) {
        for (let i = 0; i < LAND.length; i++) {
          const bx = boxes[i];
          if (lon < bx[0] || lon > bx[1] || lat < bx[2] || lat > bx[3]) continue;
          if (inPoly(lon, lat, LAND[i])) { dots.push([NB.rad(lon), NB.rad(lat)]); break; }
        }
      }
    }
  }

  /* ---------- Globe ---------- */
  const G = (NB.Globe = {});
  let cv, ctx, W, H, dpr, route = null, arc = [], center = { lam: 0, phi: 0 }, R = 100, t0 = performance.now(), running = false;
  let onProgress = null;

  G.init = (canvas, progressCb) => {
    cv = canvas; ctx = cv.getContext('2d'); onProgress = progressCb;
    buildDots();
    resize();
    window.addEventListener('resize', resize);
  };
  function resize() {
    if (!cv) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = cv.getBoundingClientRect();
    W = Math.max(10, r.width); H = Math.max(10, r.height);
    cv.width = W * dpr; cv.height = H * dpr;
    fitRadius();
  }
  function fitRadius() {
    const base = Math.min(W, H) * 0.46;
    if (!route) { R = base; return; }
    const half = route.angle / 2;
    R = NB.clamp((Math.min(W, H) * 0.34) / Math.max(0.01, Math.sin(Math.min(half, Math.PI / 2))), base, base * 7);
  }

  G.setRoute = (A, B) => {
    const pts = NB.gcPoints(A, B, 96);
    const mid = pts[48];
    const angle = NB.distanceKm(A, B) / 6371;
    route = { A, B, angle };
    arc = pts.map((p) => [NB.rad(p.lon), NB.rad(p.lat)]);
    center = { lam: NB.rad(mid.lon), phi: NB.rad(NB.clamp(mid.lat, -60, 60)) };
    t0 = performance.now();
    fitRadius();
    if (!running) { running = true; requestAnimationFrame(loop); }
  };

  function project(lam, phi, c) {
    const cosc = Math.sin(c.phi) * Math.sin(phi) + Math.cos(c.phi) * Math.cos(phi) * Math.cos(lam - c.lam);
    const x = R * Math.cos(phi) * Math.sin(lam - c.lam);
    const y = R * (Math.cos(c.phi) * Math.sin(phi) - Math.sin(c.phi) * Math.cos(phi) * Math.cos(lam - c.lam));
    return [W / 2 + x, H / 2 - y, cosc];
  }

  function loop(now) {
    if (!running) return;
    requestAnimationFrame(loop);
    if (!cv.offsetParent || document.body.dataset.step === 'search') return;
    // `now` is when this frame started, which can be a few ms *before* setRoute read
    // performance.now() into t0. A negative t would put the plane at arc point -1 and
    // throw in drawRoute, so the route clock starts at 0, never below.
    const t = Math.max(0, (now - t0) / 1000);
    const sway = NB.reducedMotion ? 0 : 1;
    const c = { lam: center.lam + Math.sin(t * 0.25) * 0.08 * sway, phi: center.phi + Math.cos(t * 0.2) * 0.03 * sway };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // atmosphere + sphere
    const cx = W / 2, cy = H / 2;
    const glow = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.18);
    glow.addColorStop(0, 'rgba(111,227,255,0.18)');
    glow.addColorStop(1, 'rgba(111,227,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.18, 0, Math.PI * 2); ctx.fill();
    const sph = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
    sph.addColorStop(0, '#173764');
    sph.addColorStop(1, '#060f22');
    ctx.fillStyle = sph;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();

    // graticule
    ctx.strokeStyle = 'rgba(111,227,255,0.08)';
    ctx.lineWidth = 0.6;
    for (let lon = -180; lon < 180; lon += 20) drawLine((s) => [NB.rad(lon), NB.rad(-80 + 160 * s)], c);
    for (let lat = -60; lat <= 60; lat += 20) drawLine((s) => [NB.rad(-180 + 360 * s), NB.rad(lat)], c);

    // land dots
    const ds = Math.max(1.1, Math.min(2.2, R / 70));
    for (let i = 0; i < dots.length; i++) {
      const p = project(dots[i][0], dots[i][1], c);
      if (p[2] <= 0.02 || p[0] < -2 || p[0] > W + 2 || p[1] < -2 || p[1] > H + 2) continue;
      ctx.fillStyle = `rgba(190,215,255,${0.18 + p[2] * 0.42})`;
      ctx.fillRect(p[0] - ds / 2, p[1] - ds / 2, ds, ds);
    }

    if (route) drawRoute(c, t);
    ctx.restore();
  }

  function drawLine(fn, c) {
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i <= 72; i++) {
      const [lam, phi] = fn(i / 72);
      const p = project(lam, phi, c);
      if (p[2] > 0) { pen ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); pen = true; } else pen = false;
    }
    ctx.stroke();
  }

  function drawRoute(c, t) {
    const pts = arc.map((a) => project(a[0], a[1], c));
    // reduced motion: draw the whole route once, plane parked just short of arrival
    const prog = NB.reducedMotion ? 0.999 : (t % 7) / 7;
    const ease = NB.easeInOut(prog);
    const k = Math.floor(ease * (pts.length - 1));

    // full dashed path
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.stroke();
    ctx.setLineDash([]);

    // flown part with glow
    ctx.shadowColor = 'rgba(255,181,71,0.9)';
    ctx.shadowBlur = 10;
    const grad = ctx.createLinearGradient(pts[0][0], pts[0][1], pts[pts.length - 1][0], pts[pts.length - 1][1]);
    grad.addColorStop(0, '#ffb547'); grad.addColorStop(1, '#ff7a45');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i <= k; i++) (i ? ctx.lineTo(pts[i][0], pts[i][1]) : ctx.moveTo(pts[i][0], pts[i][1]));
    ctx.stroke();
    ctx.shadowBlur = 0;

    // airports
    [[pts[0], route.A.code, -1], [pts[pts.length - 1], route.B.code, 1]].forEach(([p, code, side]) => {
      ctx.fillStyle = 'rgba(255,181,71,0.25)';
      ctx.beginPath(); ctx.arc(p[0], p[1], 7 + Math.sin(t * 3) * 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(p[0], p[1], 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.font = '600 11px ui-monospace, SF Mono, Menlo, monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.textAlign = 'center';
      const above = p[1] > H * 0.25;
      ctx.fillText(code, p[0], p[1] + (above ? -11 : 18));
    });

    // the plane
    const i2 = Math.min(pts.length - 1, k + 1);
    const p = pts[k], q = pts[i2];
    const ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(ang + Math.PI / 2);
    ctx.fillStyle = '#fff';
    ctx.shadowColor = 'rgba(255,181,71,1)';
    ctx.shadowBlur = 8;
    planeGlyph(ctx, 7);
    ctx.restore();
    if (onProgress) onProgress(ease);
  }

  function planeGlyph(c, s) {
    c.beginPath();
    c.moveTo(0, -s);
    c.lineTo(s * 0.18, -s * 0.55);
    c.lineTo(s * 0.18, -s * 0.15);
    c.lineTo(s, s * 0.25);
    c.lineTo(s, s * 0.42);
    c.lineTo(s * 0.18, s * 0.2);
    c.lineTo(s * 0.15, s * 0.7);
    c.lineTo(s * 0.42, s * 0.92);
    c.lineTo(s * 0.42, s);
    c.lineTo(0, s * 0.88);
    c.lineTo(-s * 0.42, s);
    c.lineTo(-s * 0.42, s * 0.92);
    c.lineTo(-s * 0.15, s * 0.7);
    c.lineTo(-s * 0.18, s * 0.2);
    c.lineTo(-s, s * 0.42);
    c.lineTo(-s, s * 0.25);
    c.lineTo(-s * 0.18, -s * 0.15);
    c.lineTo(-s * 0.18, -s * 0.55);
    c.closePath();
    c.fill();
  }

  /* ---------- Altitude profile ---------- */
  const Prof = (NB.Profile = {});
  let profSvg, profDot, profGeom = null;
  Prof.init = (svg) => { profSvg = svg; };
  Prof.set = (flight) => {
    const total = flight.blockMin;
    const climb = Math.min(28, total * 0.2), desc = Math.min(34, total * 0.22);
    const x1 = 300 * (climb / total), x2 = 300 * (1 - desc / total);
    const yC = 14, yG = 62;
    const d = `M0,${yG} C${x1 * 0.45},${yG} ${x1 * 0.55},${yC} ${x1},${yC} L${x2},${yC} C${x2 + (300 - x2) * 0.45},${yC} ${x2 + (300 - x2) * 0.6},${yG} 300,${yG}`;
    profSvg.innerHTML = `
      <defs><linearGradient id="pf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(255,181,71,.35)"/><stop offset="1" stop-color="rgba(255,181,71,0)"/></linearGradient></defs>
      <line x1="0" y1="${yG + 0.5}" x2="300" y2="${yG + 0.5}" stroke="rgba(255,255,255,.12)"/>
      <line x1="0" y1="${yC}" x2="300" y2="${yC}" stroke="rgba(111,227,255,.15)" stroke-dasharray="2 4"/>
      <path d="${d} L300,${yG} L0,${yG}Z" fill="url(#pf)"/>
      <path id="pfLine" d="${d}" fill="none" stroke="#ffb547" stroke-width="1.6" vector-effect="non-scaling-stroke"/>
      <text x="${x1 + 6}" y="${yC - 4}" fill="rgba(111,227,255,.85)" font-size="9" font-family="ui-monospace, Menlo, monospace">FL${flight.fl}</text>
      <circle id="pfDot" r="3.2" fill="#fff" stroke="#ffb547" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
    profDot = profSvg.querySelector('#pfDot');
    profGeom = profSvg.querySelector('#pfLine');
  };
  Prof.progress = (t) => {
    if (!profGeom || !profDot) return;
    const len = profGeom.getTotalLength();
    // walk the path to find x ≈ t*300
    let lo = 0, hi = len;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      if (profGeom.getPointAtLength(mid).x < t * 300) lo = mid; else hi = mid;
    }
    const p = profGeom.getPointAtLength(lo);
    profDot.setAttribute('cx', p.x);
    profDot.setAttribute('cy', p.y);
  };
})();
