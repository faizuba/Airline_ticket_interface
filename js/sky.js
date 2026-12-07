/* ==========================================================
   Nimbus Air — sky canvas
   hero  : above a sea of clouds at golden hour (or night)
   dive  : camera pitches down and plunges through the deck
   top   : straight-down view, ocean + cloud layers scrolling below the plane
   ========================================================== */
(function () {
  const NB = window.NB;
  const Sky = (NB.Sky = {});
  let cv, ctx, W, H, dpr;
  let mode = 'hero';
  let last = performance.now(), clock = 0;
  const st = { pitch: 0, pitchT: 0, camH: 1, speed: 1, fog: 0, night: 0, nightT: 0, travel: 0, rush: 0, wisps: 0, topSpeed: 1, topSpeedT: 1 };
  let anim = null; // active timeline
  const sprites = { dusk: [], night: [], top: [], shadow: [] };
  let sea = [], topLayers = [], stars = [], rushers = [], oceanPat = null, oceanCanvas = null;
  let topOff = [0, 0, 0];

  /* ---------- sprite factories ---------- */
  function cloudSprite(rnd, w, h, tint, flat) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const n = 60 + Math.floor(rnd() * 30);
    g.filter = 'blur(3px)';
    for (let i = 0; i < n; i++) {
      const u = (rnd() + rnd() + rnd()) / 3;
      const v = (rnd() + rnd()) / 2;
      const x = w * (0.12 + 0.76 * u);
      const y = flat ? h * (0.38 + (v - 0.5) * 0.4 + Math.abs(u - 0.5) * 0.35) : h * (0.18 + 0.64 * v);
      const edge = flat ? 1 - Math.abs(u - 0.5) * 1.1 : 1 - Math.hypot(u - 0.5, v - 0.5) * 1.2;
      const r = Math.min(w, h * 1.4) * (0.07 + rnd() * 0.13) * Math.max(0.35, edge);
      const grd = g.createRadialGradient(x, y - r * 0.1, 0, x, y, r);
      grd.addColorStop(0, tint[0]);
      grd.addColorStop(0.35, tint[1]);
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.filter = 'none';
    g.globalCompositeOperation = 'source-atop';
    const sh = flat ? g.createLinearGradient(0, h * 0.25, 0, h) : g.createLinearGradient(w * 0.2, h * 0.15, w * 0.85, h * 0.95);
    sh.addColorStop(0, 'rgba(0,0,0,0)');
    sh.addColorStop(1, tint[2]);
    g.fillStyle = sh;
    g.fillRect(0, 0, w, h);
    return c;
  }
  function shadowOf(src) {
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    const g = c.getContext('2d');
    g.filter = 'blur(6px)';
    g.drawImage(src, 0, 0);
    g.filter = 'none';
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = 'rgba(2, 20, 45, 1)';
    g.fillRect(0, 0, c.width, c.height);
    return c;
  }
  function makeOcean() {
    const S = 512;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    g.fillStyle = '#0e4a73';
    g.fillRect(0, 0, S, S);
    const rnd = NB.rng(42);
    const tones = ['rgba(8,52,88,', 'rgba(26,104,150,', 'rgba(16,78,120,', 'rgba(40,130,170,'];
    for (let i = 0; i < 520; i++) {
      const x = rnd() * S, y = rnd() * S, r = 20 + rnd() * 90;
      const col = tones[Math.floor(rnd() * tones.length)];
      const a = 0.05 + rnd() * 0.12;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const px = x + dx * S, py = y + dy * S;
        if (px + r < 0 || px - r > S || py + r < 0 || py - r > S) continue;
        const gr = g.createRadialGradient(px, py, 0, px, py, r);
        gr.addColorStop(0, col + a + ')');
        gr.addColorStop(1, col + '0)');
        g.fillStyle = gr;
        g.fillRect(px - r, py - r, r * 2, r * 2);
      }
    }
    // fine swell lines
    g.strokeStyle = 'rgba(160,220,255,0.035)';
    g.lineWidth = 1;
    for (let i = 0; i < 140; i++) {
      const x = rnd() * S, y = rnd() * S, l = 8 + rnd() * 26;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + l * 0.15); g.stroke();
    }
    return c;
  }

  /* ---------- init ---------- */
  Sky.init = (canvas) => {
    cv = canvas; ctx = cv.getContext('2d');
    const rnd = NB.rng(7);
    for (let i = 0; i < 7; i++) {
      sprites.dusk.push(cloudSprite(rnd, 420, 190, ['rgba(255,246,238,0.95)', 'rgba(255,214,196,0.55)', 'rgba(120,86,140,0.55)'], true));
      sprites.night.push(cloudSprite(rnd, 420, 190, ['rgba(196,212,240,0.75)', 'rgba(120,145,190,0.4)', 'rgba(10,18,45,0.75)'], true));
    }
    for (let i = 0; i < 8; i++) {
      const s = cloudSprite(rnd, 340, 300, ['rgba(255,255,255,0.97)', 'rgba(240,246,255,0.6)', 'rgba(70,100,140,0.45)'], false);
      sprites.top.push(s);
      sprites.shadow.push(shadowOf(s));
    }
    oceanCanvas = makeOcean();
    oceanPat = ctx.createPattern(oceanCanvas, 'repeat');

    for (let i = 0; i < 130; i++) sea.push(newSea(rnd, true));
    for (let i = 0; i < 260; i++) stars.push([rnd(), rnd() * 0.62, rnd() * 1.3 + 0.2, rnd() * 6]);
    const layerDefs = [ { n: 14, s: [0.5, 1.0], a: 0.95 }, { n: 7, s: [1.1, 1.9], a: 0.55 } ];
    topLayers = layerDefs.map((d, li) => ({
      ...d,
      items: Array.from({ length: d.n }, () => ({ x: rnd(), y: rnd(), s: d.s[0] + rnd() * (d.s[1] - d.s[0]), k: Math.floor(rnd() * 8), r: rnd() * Math.PI * 2 })),
      li,
    }));
    resize();
    window.addEventListener('resize', resize);
    requestAnimationFrame(frame);
  };
  function newSea(rnd, anyZ) {
    return { x: (rnd() - 0.5) * 12, z: anyZ ? 0.25 + rnd() * 5.75 : 5.6 + rnd() * 0.4, s: 0.7 + rnd() * 1.1, k: Math.floor(rnd() * 7) };
  }
  function resize() {
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
  }

  /* ---------- public timelines ---------- */
  Sky.tilt = (p) => { st.pitchT = p; };
  Sky.setTopSpeed = (s) => { st.topSpeedT = s; };
  Sky.mode = () => mode;

  /** Reduced-motion stand-in for the camera moves: fade to white, swap the scene, fade back. */
  function crossfade(swap, done) {
    let swapped = false;
    anim = (t) => {
      st.fog = t < 0.35 ? t / 0.35 : Math.max(0, 1 - (t - 0.35) / 0.35);
      if (t >= 0.35 && !swapped) { swapped = true; swap(); }
      if (t >= 0.7) { st.fog = 0; anim = null; done(); }
    };
    anim.start = clock;
  }

  /** Plunge through the clouds. onWhite fires at full white-out (swap scene there). */
  Sky.dive = (onWhite) => new Promise((resolve) => {
    if (NB.reducedMotion) {
      return crossfade(() => {
        mode = 'top';
        st.wisps = 0; st.speed = 1; st.pitch = st.pitchT = 0; st.camH = 1; st.rush = 0;
        if (onWhite) onWhite();
      }, resolve);
    }
    const p0 = st.pitch, h0 = st.camH;
    let swapped = false;
    anim = (t) => {
      if (t < 1.7) {
        const e = NB.easeInOut(Math.min(1, t / 1.6));
        st.pitch = NB.lerp(p0, 0.62, e);
        st.camH = NB.lerp(h0, 0.08, e);
        st.speed = 1 + e * 9;
      }
      st.fog = NB.clamp((t - 0.9) / 0.9, 0, 1) ** 1.6;
      st.rush = NB.clamp((t - 0.7) / 1.1, 0, 1);
      if (t >= 1.8 && !swapped) {
        swapped = true;
        mode = 'top';
        st.wisps = 1;
        st.speed = 1; st.pitch = st.pitchT = 0; st.camH = 1; st.rush = 0;
        if (onWhite) onWhite();
      }
      if (t >= 1.8) {
        st.fog = 1 - NB.easeOut(NB.clamp((t - 1.85) / 1.3, 0, 1));
        st.wisps = 1 - NB.clamp((t - 1.8) / 2.2, 0, 1);
      }
      if (t >= 3.2) { st.fog = 0; anim = null; resolve(); }
    };
    anim.start = clock;
  });

  /** Climb back above the clouds (optionally into night). */
  Sky.rise = (night, onWhite) => new Promise((resolve) => {
    if (NB.reducedMotion) {
      return crossfade(() => {
        mode = 'hero';
        st.night = st.nightT = night ? 1 : 0;
        st.pitch = st.pitchT = 0; st.camH = 1; st.speed = 1; st.topSpeed = st.topSpeedT = 1;
        if (onWhite) onWhite();
      }, resolve);
    }
    let swapped = false;
    anim = (t) => {
      st.fog = NB.easeInOut(NB.clamp(t / 0.9, 0, 1));
      if (mode === 'top') st.topSpeed = 1 + t * 6;
      if (t >= 0.95 && !swapped) {
        swapped = true;
        mode = 'hero';
        st.night = st.nightT = night ? 1 : 0;
        st.pitch = 0.5; st.pitchT = 0; st.camH = 0.15; st.speed = 6; st.topSpeed = st.topSpeedT = 1;
        if (onWhite) onWhite();
      }
      if (t >= 0.95) {
        const e = NB.easeOut(NB.clamp((t - 0.95) / 1.6, 0, 1));
        st.fog = 1 - NB.easeOut(NB.clamp((t - 0.95) / 1.1, 0, 1));
        st.camH = NB.lerp(0.15, 1, e);
        st.speed = NB.lerp(6, 1, e);
        st.pitch = NB.lerp(0.5, 0, e);
      }
      if (t >= 2.6) { anim = null; resolve(); }
    };
    anim.start = clock;
  });

  /* ---------- frame ---------- */
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    if (anim) anim(clock - anim.start);
    else {
      st.pitch += (st.pitchT - st.pitch) * (1 - Math.exp(-dt * 2));
      st.night += (st.nightT - st.night) * (1 - Math.exp(-dt * 1.5));
    }
    st.topSpeed += (st.topSpeedT - st.topSpeed) * (1 - Math.exp(-dt * 1.5));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (mode === 'hero') drawHero(dt); else drawTop(dt);
    drawFog();
  }

  /* ---------- hero ---------- */
  const DUSK = ['#0a1631', '#1c3566', '#57598c', '#d98266', '#ffcf94'];
  const NIGHT = ['#02050e', '#061129', '#0d2146', '#1c3a68', '#36588a'];
  function mix(a, b, t) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const r = Math.round(NB.lerp(pa >> 16, pb >> 16, t)), g = Math.round(NB.lerp((pa >> 8) & 255, (pb >> 8) & 255, t)), bl = Math.round(NB.lerp(pa & 255, pb & 255, t));
    return `rgb(${r},${g},${bl})`;
  }
  function drawHero(dt) {
    const n = st.night;
    const hz = H * 0.6 - st.pitch * H * 1.05;
    // sky
    const sky = ctx.createLinearGradient(0, hz - H * 0.9, 0, hz);
    [0, 0.35, 0.62, 0.86, 1].forEach((o, i) => sky.addColorStop(o, mix(DUSK[i], NIGHT[i], n)));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // stars
    if (n > 0.02) {
      stars.forEach(([x, y, s, ph]) => {
        const sy = y * H * 1.1 + (hz - H * 0.6);
        if (sy > hz - 8) return;
        ctx.fillStyle = `rgba(255,255,255,${n * (0.35 + 0.35 * Math.sin(clock * 1.5 + ph))})`;
        ctx.fillRect(x * W, sy, s, s);
      });
    }

    // sun / moon
    const sx = W * 0.64, sy = hz - 6 - n * H * 0.32;
    const sr = NB.lerp(Math.max(W, H) * 0.42, H * 0.12, n);
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    sg.addColorStop(0, n > 0.5 ? 'rgba(225,235,255,0.55)' : 'rgba(255,236,200,0.95)');
    sg.addColorStop(0.08, n > 0.5 ? 'rgba(200,215,255,0.22)' : 'rgba(255,200,140,0.55)');
    sg.addColorStop(1, 'rgba(255,170,120,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = n > 0.5 ? 'rgba(240,244,255,0.95)' : 'rgba(255,248,230,0.95)';
    ctx.beginPath(); ctx.arc(sx, sy, NB.lerp(Math.min(W, H) * 0.03, Math.min(W, H) * 0.022, n), 0, Math.PI * 2); ctx.fill();

    // cloud deck base
    const deck = ctx.createLinearGradient(0, hz, 0, H);
    deck.addColorStop(0, mix('#f6c6a8', '#3a5175', n));
    deck.addColorStop(0.25, mix('#c99aae', '#1e2f50', n));
    deck.addColorStop(1, mix('#6c6597', '#0b1530', n));
    ctx.fillStyle = deck;
    ctx.fillRect(0, hz, W, H - hz + 2);

    // perspective cloud sea
    const f = H * 0.85, camH = Math.max(0.02, st.camH);
    const set = n > 0.5 ? sprites.night : sprites.dusk;
    const rnd = Math.random;
    sea.forEach((c) => {
      c.z -= dt * 0.22 * st.speed * (NB.reducedMotion ? 0.25 : 1);
      if (c.z < 0.18) Object.assign(c, newSea(rnd, false));
    });
    sea.sort((a, b) => b.z - a.z);
    for (const c of sea) {
      const sc = (f / c.z) * 0.0016 * c.s * W / 1400 * 1.6;
      const img = set[c.k];
      const w = img.width * sc, h = img.height * sc;
      const x = W / 2 + (f * c.x) / c.z * (W / 1400) - w / 2;
      const y = hz + (f * camH * 0.42) / c.z - h * 0.62;
      if (x > W || x + w < 0 || y > H + h) continue;
      ctx.globalAlpha = NB.clamp((6 - c.z) / 1.2, 0, 1) * NB.clamp(c.z / 0.7, 0, 1);
      ctx.drawImage(img, x, y, w, h);
    }
    ctx.globalAlpha = 1;

    // haze on horizon
    const hzG = ctx.createLinearGradient(0, hz - 40, 0, hz + 50);
    hzG.addColorStop(0, 'rgba(255,220,190,0)');
    hzG.addColorStop(0.5, n > 0.5 ? 'rgba(120,150,200,0.18)' : 'rgba(255,214,180,0.35)');
    hzG.addColorStop(1, 'rgba(255,220,190,0)');
    ctx.fillStyle = hzG;
    ctx.fillRect(0, hz - 40, W, 90);

    // rushing puffs during dive
    if (st.rush > 0) drawRush(dt, set);
    vignette(0.45);
  }

  function drawRush(dt, set) {
    if (rushers.length < 26 && Math.random() < st.rush * 0.9) {
      const a = Math.random() * Math.PI * 2;
      rushers.push({ a, d: 0.05 + Math.random() * 0.1, s: 0.3, k: Math.floor(Math.random() * set.length) });
    }
    rushers.forEach((r) => { r.d += dt * (0.5 + r.d * 3.2); r.s += dt * (1.2 + r.s * 2.6); });
    rushers = rushers.filter((r) => r.d < 1.4);
    rushers.forEach((r) => {
      const img = set[r.k];
      const w = img.width * r.s * 1.4, h = img.height * r.s * 1.4;
      const x = W / 2 + Math.cos(r.a) * r.d * W * 0.7 - w / 2;
      const y = H / 2 + Math.sin(r.a) * r.d * H * 0.7 - h / 2;
      ctx.globalAlpha = st.rush * NB.clamp(1.3 - r.d, 0, 1) * 0.85;
      ctx.drawImage(img, x, y, w, h);
    });
    ctx.globalAlpha = 1;
  }

  /* ---------- top-down ---------- */
  function drawTop(dt) {
    const sp = st.topSpeed * (NB.reducedMotion ? 0.25 : 1);
    topOff[0] += dt * 14 * sp;
    topOff[1] += dt * 34 * sp;
    topOff[2] += dt * 70 * sp;

    // ocean
    ctx.save();
    const ps = 1.6;
    ctx.translate(0, topOff[0] % (512 * ps));
    ctx.scale(ps, ps);
    ctx.fillStyle = oceanPat;
    ctx.fillRect(0, -512, W / ps + 4, H / ps + 1024);
    ctx.restore();

    // sun glint
    const gl = ctx.createRadialGradient(W * 0.28, H * 0.3, 0, W * 0.28, H * 0.3, Math.max(W, H) * 0.55);
    gl.addColorStop(0, 'rgba(255,245,220,0.28)');
    gl.addColorStop(0.4, 'rgba(180,230,255,0.08)');
    gl.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gl;
    ctx.fillRect(0, 0, W, H);

    // cloud layers (low → high) with shadows on the sea
    topLayers.forEach((L, li) => {
      const span = H + 600;
      L.items.forEach((c) => {
        const img = sprites.top[c.k];
        const sc = c.s * Math.max(W, 1200) / 1400;
        const w = img.width * sc, h = img.height * sc;
        const x = c.x * (W + w) - w;
        let y = ((c.y * span + topOff[li + 1]) % span) - 300 - h / 2;
        if (li === 0) {
          ctx.globalAlpha = 0.28;
          ctx.drawImage(sprites.shadow[c.k], x + 46 * sc, y + 70 * sc, w, h);
        }
        ctx.globalAlpha = L.a;
        ctx.drawImage(img, x, y, w, h);
      });
    });
    ctx.globalAlpha = 1;

    // altitude haze
    ctx.fillStyle = 'rgba(160,200,235,0.08)';
    ctx.fillRect(0, 0, W, H);

    // wisps passing over the camera right after the dive
    if (st.wisps > 0) {
      const e = 1 - st.wisps;
      for (let i = 0; i < 6; i++) {
        const img = sprites.top[i];
        const a = (i / 6) * Math.PI * 2 + 0.4;
        const sc = 2.6 + e * 3;
        const w = img.width * sc, h = img.height * sc;
        const d = 0.15 + e * 1.1;
        ctx.globalAlpha = st.wisps * 0.9;
        ctx.drawImage(img, W / 2 + Math.cos(a) * d * W * 0.6 - w / 2, H / 2 + Math.sin(a) * d * H * 0.6 - h / 2, w, h);
      }
      ctx.globalAlpha = 1;
    }
    vignette(0.5);
  }

  function vignette(a) {
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.78);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, `rgba(2,6,16,${a})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
  }

  function drawFog() {
    if (st.fog <= 0.001) return;
    const n = st.night;
    ctx.fillStyle = n > 0.5 ? `rgba(200,212,235,${st.fog})` : `rgba(250,246,244,${st.fog})`;
    ctx.fillRect(0, 0, W, H);
  }
})();
