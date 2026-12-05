/* ==========================================================
   Nimbus Air — the boarding pass that assembles itself as you book
   ========================================================== */
(function () {
  const NB = window.NB;
  const Pass = (NB.Pass = {});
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
    const f = s.flight;
    set('from', s.from && s.from.code);
    set('fromCity', s.from && s.from.city);
    set('to', s.to && s.to.code);
    set('toCity', s.to && s.to.city);
    set('flight', f && f.number);
    set('date', f && NB.fmtShortDate(f.dep, f.from.tz));
    set('dep', f && NB.fmtTime(f.dep, f.from.tz));
    set('aircraft', f && `${f.aircraft.maker === 'Boeing' ? 'B' : 'A'}${f.aircraft.name}`);
    set('cabin', s.cabin ? s.cabinName.toUpperCase() : null);
    set('seat', s.seat && s.seat.id);
    set('group', s.seat && NB.boardingGroup(s.seat));
    set('name', s.pax && s.pax.last ? `${s.pax.last.toUpperCase()}/${s.pax.first.toUpperCase()}` : null);
    set('gate', s.ticket && s.ticket.gate);
    set('board', s.ticket && NB.fmtTime(new Date(f.dep.getTime() - 40 * 60000), f.from.tz));
    set('pct', progress > 0 ? Math.round(progress * 100) + '%' : null);
    root.classList.toggle('ghost', !s.from);
    root.querySelector('.pass-progress i').style.width = progress * 100 + '%';
    const track = root.querySelector('.pass-track');
    track.querySelector('svg').style.left = progress * 100 + '%';
    track.querySelector('.tf').style.width = progress * 100 + '%';
    if (s.ticket) barcode(s.ticket.code); else barcode(null);
  };

  let lastCode;
  function barcode(code) {
    if (lastCode === code && code !== undefined) return;
    lastCode = code;
    const svg = root.querySelector('.pass-barcode');
    const rnd = NB.rng(NB.hash(code || 'placeholder'));
    let x = 0, out = '';
    while (x < 100) {
      const w = 0.6 + Math.floor(rnd() * 3) * 0.7;
      if (rnd() > 0.38) out += `<rect x="${x.toFixed(2)}" y="0" width="${w.toFixed(2)}" height="22"/>`;
      x += w + 0.5;
    }
    svg.innerHTML = `<g fill="${code ? '#0e1a2b' : 'rgba(14,26,43,.12)'}">${out}</g>`;
  }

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
