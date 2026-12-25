/* ==========================================================
   Nimbus Air — the boarding pass that assembles itself as you book
   The text for each field comes from NB.passFields(), which doesn't
   touch the page, so tests/index.html can check it.
   ========================================================== */
(function () {
  const NB = window.NB;
  const Pass = (NB.Pass = {});

  /** The short type code printed on the pass: B787-9, A350-900. Boeing names in data.js
      are bare numbers, Airbus names already start with the letter, so add it only if missing. */
  NB.aircraftCode = (a) => {
    const letter = a.maker.charAt(0).toUpperCase();
    return a.name.toUpperCase().startsWith(letter) ? a.name : letter + a.name;
  };

  /** The text of every pass field we know so far, from the booking state in app.js
      ({ from, to, flight, cabin, cabinName, seat, pax, ticket }; any of them may be missing).
      A field that isn't known yet is null. */
  NB.passFields = (s) => {
    const f = s.flight;
    const pax = s.pax && s.pax.last ? s.pax : null;
    return {
      from: s.from ? s.from.code : null,
      fromCity: s.from ? s.from.city : null,
      to: s.to ? s.to.code : null,
      toCity: s.to ? s.to.city : null,
      flight: f ? f.number : null,
      date: f ? NB.fmtShortDate(f.dep, f.from.tz) : null,
      dep: f ? NB.fmtTime(f.dep, f.from.tz) : null,
      aircraft: f ? NB.aircraftCode(f.aircraft) : null,
      cabin: s.cabin ? s.cabinName.toUpperCase() : null,
      seat: s.seat ? s.seat.id : null,
      group: s.seat ? NB.boardingGroup(s.seat) : null,
      name: pax ? [pax.last, pax.first].filter(Boolean).join('/').toUpperCase() : null,
      gate: s.ticket ? s.ticket.gate : null,
      board: s.ticket && f ? NB.fmtTime(NB.boardingTime(f), f.from.tz) : null,
    };
  };
  let root, vals = {};

  const planeIcon = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg>';

  Pass.init = (el) => {
    root = el;
    root.innerHTML = `
      <div class="pass-body">
        <div class="pass-main">
          <div class="pass-shine"></div>
          <div class="pass-top"><span>NIMBUS AIR</span><span class="pk" data-k="cabin"></span></div>
          <div class="pass-route">
            <div class="pc"><b data-k="from">···</b><small data-k="fromCity">Origin</small></div>
            <div class="pass-track"><span class="tf"></span>${planeIcon}</div>
            <div class="pc r"><b data-k="to">···</b><small data-k="toCity">Destination</small></div>
          </div>
          <div class="pass-grid">
            <div><label>Flight</label><span class="v" data-k="flight">—</span></div>
            <div><label>Date</label><span class="v" data-k="date">—</span></div>
            <div><label>Departs</label><span class="v" data-k="dep">—</span></div>
            <div><label>Gate</label><span class="v" data-k="gate">—</span></div>
          </div>
          <div class="pass-pax">
            <div><label>Passenger</label><span class="v" data-k="name">—</span></div>
            <div><label>Aircraft</label><span class="v" data-k="aircraft">—</span></div>
          </div>
        </div>
        <div class="pass-stub">
          <label>Seat</label>
          <span class="seat-v" data-k="seat">—</span>
          <div class="row2">
            <div><label>Group</label><span class="v" data-k="group">—</span></div>
            <div><label>Board</label><span class="v" data-k="board">—</span></div>
          </div>
          <svg class="pass-barcode" viewBox="0 0 100 22" preserveAspectRatio="none"></svg>
        </div>
      </div>
      <div class="pass-progress"><i></i></div>
      <div class="pass-caption"><span>Your boarding pass</span><span data-k="pct">0%</span></div>`;
    barcode(null);
    Pass.update({}, 0);
  };

  function set(k, v) {
    const node = root.querySelector(`[data-k="${k}"]`);
    if (!node) return;
    const val = v == null || v === '' ? null : String(v);
    if (vals[k] === val) return;
    vals[k] = val;
    node.textContent = val == null ? (k === 'from' || k === 'to' ? '···' : k === 'fromCity' ? 'Origin' : k === 'toCity' ? 'Destination' : k === 'cabin' ? 'BOARDING PASS' : k === 'pct' ? '' : '—') : val;
    node.classList.toggle('empty', val == null);
    if (val != null) {
      node.classList.remove('flip');
      void node.offsetWidth;
      node.classList.add('flip');
    }
  }

  /** Paint every field we know so far. progress is 0..1. */
  Pass.update = (s, progress) => {
    Object.entries(NB.passFields(s)).forEach(([k, v]) => set(k, v));
    set('pct', progress > 0 ? Math.round(progress * 100) + '%' : null);
    root.classList.toggle('ghost', !s.from);
    root.querySelector('.pass-progress i').style.width = progress * 100 + '%';
    const track = root.querySelector('.pass-track');
    track.querySelector('svg').style.left = progress * 100 + '%';
    track.querySelector('.tf').style.width = progress * 100 + '%';
    if (s.ticket) barcode(s.ticket.code); else barcode(null);
  };

  /** Barcode bars as [x, width] pairs on a 0–100 scale, seeded by the ticket code. */
  function bars(code) {
    const rnd = NB.rng(NB.hash(code || 'placeholder'));
    const out = [];
    let x = 0;
    while (x < 100) {
      const w = 0.6 + Math.floor(rnd() * 3) * 0.7;
      if (rnd() > 0.38) out.push([x, w]);
      x += w + 0.5;
    }
    return out;
  }

  let lastCode;
  function barcode(code) {
    if (lastCode === code && code !== undefined) return;
    lastCode = code;
    const svg = root.querySelector('.pass-barcode');
    const out = bars(code).map(([x, w]) => `<rect x="${x.toFixed(2)}" y="0" width="${w.toFixed(2)}" height="22"/>`).join('');
    svg.innerHTML = `<g fill="${code ? '#0e1a2b' : 'rgba(14,26,43,.12)'}">${out}</g>`;
  }

  /** Draw the pass onto a canvas, matching the on-screen design, so it can be saved as an image. */
  Pass.toCanvas = (scale = 4) => {
    const PAD = 18, W = 320, H = 158, CUT = 236;
    const c = document.createElement('canvas');
    c.width = (W + PAD * 2) * scale;
    c.height = (H + PAD * 2) * scale;
    const g = c.getContext('2d');
    g.scale(scale, scale);
    g.translate(PAD, PAD);
    const SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const MONO = '"SF Mono", ui-monospace, Menlo, Consolas, monospace';
    const INK = '#0e1a2b', DIM = 'rgba(14,26,43,.5)';
    const v = (k) => vals[k] || '—';
    const rr = (x, y, w, h, r) => {
      g.beginPath();
      g.moveTo(x + r, y);
      g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r);
      g.closePath();
    };
    const text = (s, x, y, font, color, align = 'left', spacing = 0, maxW) => {
      g.font = font;
      g.fillStyle = color;
      g.textAlign = align;
      if ('letterSpacing' in g) g.letterSpacing = spacing + 'px';
      if (maxW) g.fillText(s, x, y, maxW); else g.fillText(s, x, y);
      if ('letterSpacing' in g) g.letterSpacing = '0px';
    };
    const label = (s, x, y, align) => text(s.toUpperCase(), x, y, `700 7.5px ${SANS}`, DIM, align, 1);
    const value = (s, x, y, align, maxW) => text(s, x, y, `700 11px ${MONO}`, INK, align, 0, maxW);

    // body: shadow, then the two paper halves clipped to the rounded ticket
    g.save();
    g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = 14; g.shadowOffsetY = 6;
    rr(0, 0, W, H, 14); g.fillStyle = '#efe8db'; g.fill();
    g.restore();
    g.save();
    rr(0, 0, W, H, 14); g.clip();
    const main = g.createLinearGradient(0, 0, CUT * 0.5, H);
    main.addColorStop(0, '#fbf8f2'); main.addColorStop(1, '#efe8db');
    g.fillStyle = main; g.fillRect(0, 0, CUT, H);
    const stub = g.createLinearGradient(CUT, 0, W, H);
    stub.addColorStop(0, '#f3ede2'); stub.addColorStop(1, '#e6dccb');
    g.fillStyle = stub; g.fillRect(CUT, 0, W - CUT, H);
    g.restore();
    // tear-off notches and perforation
    g.save();
    g.globalCompositeOperation = 'destination-out';
    [0, H].forEach((y) => { g.beginPath(); g.arc(CUT, y, 9, 0, Math.PI * 2); g.fill(); });
    g.restore();
    g.setLineDash([3, 3]); g.strokeStyle = 'rgba(14,26,43,.2)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(CUT + 0.5, 13); g.lineTo(CUT + 0.5, H - 13); g.stroke();
    g.setLineDash([]);

    // header and route
    text('NIMBUS AIR', 14, 19, `800 8.5px ${SANS}`, INK, 'left', 1.7);
    text(v('cabin'), CUT - 14, 19, `800 8.5px ${SANS}`, '#b4610f', 'right', 1.7);
    text(v('from'), 14, 50, `700 25px ${MONO}`, INK);
    text(v('to'), CUT - 14, 50, `700 25px ${MONO}`, INK, 'right');
    text(v('fromCity'), 14, 61, `400 9px ${SANS}`, 'rgba(14,26,43,.55)', 'left', 0, 80);
    text(v('toCity'), CUT - 14, 61, `400 9px ${SANS}`, 'rgba(14,26,43,.55)', 'right', 0, 80);
    g.font = `700 25px ${MONO}`;
    const x0 = 14 + g.measureText(v('from')).width + 8;
    const x1 = CUT - 14 - g.measureText(v('to')).width - 8;
    g.strokeStyle = '#e08a2c'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x0, 41); g.lineTo(x1 - 8, 41); g.stroke();
    g.save();
    g.translate(x1 - 7, 41); g.rotate(Math.PI / 2); g.scale(15 / 24, 15 / 24); g.translate(-12, -12);
    g.fillStyle = '#e08a2c';
    g.fill(new Path2D('M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z'));
    g.restore();

    // flight details
    const cols = [14, 78, 134, 185];
    [['Flight', 'flight'], ['Date', 'date'], ['Departs', 'dep'], ['Gate', 'gate']].forEach(([l, k], i) => {
      label(l, cols[i], 82);
      value(v(k), cols[i], 95, 'left', 52);
    });
    g.fillStyle = 'rgba(14,26,43,.1)'; g.fillRect(14, 104, CUT - 28, 1);
    label('Passenger', 14, 117);
    value(v('name'), 14, 130, 'left', 130);
    label('Aircraft', CUT - 14, 117, 'right');
    value(v('aircraft'), CUT - 14, 130, 'right', 70);

    // stub: seat, group, boarding time, barcode
    const sx = CUT + 12, sr = W - 12;
    label('Seat', sx, 21);
    text(v('seat'), sx, 51, `800 30px ${MONO}`, INK, 'left', 0, sr - sx);
    const tight = (s, x, y, align) => text(s.toUpperCase(), x, y, `700 7px ${SANS}`, DIM, align, 0.3);
    tight('Group', sx, 66); value(v('group'), sx, 79);
    tight('Board', sr, 66, 'right'); value(v('board'), sr, 79, 'right');
    g.fillStyle = lastCode ? INK : 'rgba(14,26,43,.12)';
    const bw = sr - sx;
    bars(lastCode).forEach(([x, w]) => g.fillRect(sx + (x / 100) * bw, H - 34, (w / 100) * bw, 22));
    return c;
  };

  Pass.setFull = (on) => {
    root.classList.toggle('full', on);
    root.classList.toggle('issued', on);
  };
  Pass.reset = () => {
    vals = {};
    Pass.setFull(false);
    Pass.update({}, 0);
  };
})();
