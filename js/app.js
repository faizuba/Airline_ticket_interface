/* ==========================================================
   Nimbus Air — booking flow (state machine + panel views)
   ========================================================== */
(function () {
  const NB = window.NB;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const STEPS = [
    { id: 'search', label: 'Search' },
    { id: 'flights', label: 'Flights' },
    { id: 'aircraft', label: 'Aircraft' },
    { id: 'seat', label: 'Seat' },
    { id: 'details', label: 'Details' },
    { id: 'review', label: 'Pay' },
    { id: 'board', label: 'Board' },
  ];
  const idx = (id) => STEPS.findIndex((s) => s.id === id);

  const today = new Date(Date.now() + 14 * 86400000);
  const pad = (n) => String(n).padStart(2, '0');
  const S = {
    step: 'search', fromCode: 'JFK', toCode: 'LHR',
    date: `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`,
    from: null, to: null, flights: [], flight: null, map: null,
    cabin: null, cabinName: null, seat: null,
    pax: { first: '', last: '', email: '' }, meal: 'Standard', bags: 0, ticket: null,
    sort: 'time', seatFilter: null,
  };
  let busy = false;
  const inner = $('#panelInner');

  const I = {
    back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    plane: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg>',
    swap: '<svg viewBox="0 0 24 24"><path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" fill="currentColor"/></svg>',
    info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 11v6M12 7.5v.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    seat: '<svg viewBox="0 0 24 24"><path d="M6 4h9a2 2 0 0 1 2 2v7H8a2 2 0 0 1-2-2zM5 14h13v3H5zM7 17v3M16 17v3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 15V4M8 8l4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    spark: '<svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" fill="currentColor"/></svg>',
  };
  const backBtn = '<button class="back" data-back aria-label="Back">' + I.back + '</button>';

  /* ---------- chrome ---------- */
  function renderSteps() {
    const i = idx(S.step);
    $('#steps').innerHTML = STEPS.map((s, k) => `<li class="${k < i ? 'done' : k === i ? 'active' : ''}"><i>${k < i ? '✓' : k + 1}</i><span>${s.label}</span></li>`).join('');
  }
  function progress() {
    if (S.ticket) return 1;
    if (S.pax.first && S.pax.last && idx(S.step) >= idx('review')) return 0.82;
    if (S.seat) return 0.62;
    if (S.cabin) return 0.46;
    if (S.flight) return 0.32;
    if (S.from) return 0.14;
    return 0;
  }
  function syncPass() { NB.Pass.update(S, progress()); }
  /** Show (or clear, with null) what's wrong with one of the details fields, right in its label. */
  function markField(k, problem) {
    const input = $('#' + k), field = input.closest('.field');
    field.classList.toggle('invalid', !!problem);
    input.setAttribute('aria-invalid', problem ? 'true' : 'false');
    let note = $('.field-err', field);
    if (!problem) { if (note) note.remove(); input.removeAttribute('aria-describedby'); return; }
    if (!note) {
      note = document.createElement('em');
      note.className = 'field-err';
      note.id = k + 'Err';
      $('span', field).append(note);
      input.setAttribute('aria-describedby', note.id);
    }
    note.textContent = problem;
  }
  function toast(msg) {
    const t = $('#toast');
    t.innerHTML = msg;
    t.classList.add('on');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('on'), 2600);
  }
  function updateInsets() {
    const hud = $('#hud'), panel = $('#panel');
    const hudOn = S.step !== 'search' && getComputedStyle(hud).display !== 'none';
    const left = hudOn ? hud.offsetLeft + hud.offsetWidth + 12 : 0;
    const right = window.innerWidth - panel.offsetLeft + 12;
    NB.Plane.setInsets({ left, right: window.innerWidth < 720 ? 0 : right, top: 76, bottom: 20 });
  }

  function go(step) {
    S.step = step;
    document.body.dataset.step = step;
    renderSteps();
    inner.classList.add('out');
    setTimeout(() => {
      inner.innerHTML = VIEWS[step]();
      inner.scrollTop = 0;
      $$('[data-back]', inner).forEach((b) => b.addEventListener('click', back));
      if (BIND[step]) BIND[step]();
      inner.classList.remove('out');
    }, 230);
    updateInsets();
    syncPass();
  }

  function back() {
    if (busy) return;
    const s = S.step;
    if (s === 'flights') { NB.Sky.tilt(0); S.from = S.to = null; setLink(false); go('search'); }
    else if (s === 'aircraft') {
      busy = true;
      S.flight = null; S.cabin = null; S.seat = null;
      NB.Sky.rise(false, () => NB.Plane.setMode('hidden')).then(() => { busy = false; NB.Sky.tilt(0.12); });
      go('flights');
    } else if (s === 'seat') { S.seat = null; S.cabin = null; NB.Plane.select(null); NB.Plane.filter(null); NB.Plane.setMode('reveal'); go('aircraft'); }
    else if (s === 'details') { NB.Plane.setMode('cabin', { seat: S.seat.id }); go('seat'); }
    else if (s === 'review') go('details');
  }

  /* ---------- HUD ---------- */
  function renderRoute(f) {
    const A = S.from, B = S.to;
    const ref = f || S.flights[0];
    const dist = NB.distanceKm(A, B), brg = NB.bearing(A, B);
    const tz = (NB.tzOffsetMin(B.tz, ref.dep) - NB.tzOffsetMin(A.tz, ref.dep)) / 60;
    const gs = Math.round(dist / ((ref.blockMin - 30) / 60));
    $('#routeDir').textContent = brg < 180 ? 'Eastbound' : 'Westbound';
    $('#routeStats').innerHTML = `
      <div class="stat"><label>Distance</label><b>${Math.round(dist).toLocaleString()}<small>km</small></b></div>
      <div class="stat"><label>Block time</label><b>${NB.fmtDur(ref.blockMin)}</b></div>
      <div class="stat"><label>Heading</label><b>${String(Math.round(brg)).padStart(3, '0')}°<small>${NB.compass(brg)}</small></b></div>
      <div class="stat"><label>Cruise</label><b>FL${ref.fl}</b></div>
      <div class="stat"><label>Ground spd</label><b>${gs}<small>km/h</small></b></div>
      <div class="stat"><label>Time diff</label><b>${tz >= 0 ? '+' : ''}${Number.isInteger(tz) ? tz : tz.toFixed(1)}h</b></div>`;
    NB.Profile.set(ref);
    $('#profileLabels').innerHTML = `<span>${NB.fmtTime(ref.dep, A.tz)} ${A.code}</span><span>climb · cruise · descent</span><span>${NB.fmtTime(ref.arr, B.tz)} ${B.code}</span>`;
  }
  function renderAircraftCard() {
    const f = S.flight, ac = f.aircraft;
    const total = NB.seatCount(ac);
    const bars = ac.cabins.map((c) => {
      const n = (c.rows[1] - c.rows[0] + 1 - (c.skip ? c.skip.length : 0)) * c.layout.replace(/\|/g, '').length;
      return { c, n };
    });
    $('#aircraftCard').innerHTML = `
      <div class="card-head"><span>Your aircraft</span><span class="tag">${f.number}</span></div>
      <h3>${ac.maker} ${ac.name} ${ac.nick ? `<em>${ac.nick}</em>` : ''}</h3>
      <div class="spec-grid">
        <div class="stat"><label>Length</label><b>${ac.length}<small>m</small></b></div>
        <div class="stat"><label>Wingspan</label><b>${ac.span}<small>m</small></b></div>
        <div class="stat"><label>Cruise</label><b>${ac.cruiseKmh}<small>km/h</small></b></div>
        <div class="stat"><label>Range</label><b>${ac.range.toLocaleString()}<small>km</small></b></div>
        <div class="stat"><label>Seats</label><b>${total}</b></div>
        <div class="stat"><label>Ceiling</label><b>${ac.ceiling.toLocaleString()}<small>ft</small></b></div>
      </div>
      <div class="cfg-bar">${bars.map((b) => `<i style="flex:${b.n};background:${NB.cabinColor[b.c.id]}"></i>`).join('')}</div>
      <div class="cfg-legend">${bars.map((b) => `<span><i style="background:${NB.cabinColor[b.c.id]}"></i>${b.c.id} ${NB.cfgString(b.c)}</span>`).join('')}</div>`;
  }

  /* ---------- recent searches (kept only in this browser) ---------- */
  const RECENT_KEY = 'nimbus.recentSearches';
  function loadRecent() {
    try {
      const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      if (!Array.isArray(list)) return [];
      return list.filter((r) => r && NB.airports[r.from] && NB.airports[r.to] && r.from !== r.to && NB.isDay(r.date)).slice(0, 3);
    } catch (_) { return []; }
  }
  function saveRecent() {
    const entry = { from: S.fromCode, to: S.toCode, date: S.date };
    const list = [entry, ...loadRecent().filter((r) => !(r.from === entry.from && r.to === entry.to))].slice(0, 3);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch (_) { /* storage blocked: just don't remember */ }
  }
  function clearRecent() {
    try { localStorage.removeItem(RECENT_KEY); } catch (_) { /* nothing to clear */ }
  }
  function recentChips() {
    const list = loadRecent();
    if (!list.length) return '';
    return `<p class="section-label" style="display:flex;justify-content:space-between;align-items:center">Recent searches<button class="link-btn" id="clearRecent">Clear</button></p>
      <div class="chips">${list.map((r) => {
        const d = r.date >= NB.todayAt(r.from) ? r.date : '';
        return `<button class="chip" data-recent data-from="${r.from}" data-to="${r.to}" data-date="${d}"><b>${r.from}</b> → <b>${r.to}</b>${d ? ` · ${dayFmt(d, { day: 'numeric', month: 'short' })}` : ''}</button>`;
      }).join('')}</div>`;
  }

  /* ---------- booked trips (js/trips.js) ---------- */
  function tripRows() {
    const now = new Date();
    const trips = NB.trips.list(now);
    if (!trips.length) return '';
    return `<p class="section-label">Your trips</p>
      <div class="trips">${trips.map((t) => {
        const { flight: f, seat, ticket } = t;
        const { stage, text } = NB.trips.status(t, now); // boarding soon, boarding now or in the air
        return `
        <div class="trip" data-stage="${stage}">
          <button class="trip-open" data-trip="${ticket.pnr}" aria-label="Open the boarding pass for ${f.from.city} to ${f.to.city}, ${NB.fmtDate(f.dep, f.from.tz)}${text ? `. ${text}` : ''}">
            <b>${f.from.code} → ${f.to.code}</b><span>${NB.fmtDate(f.dep, f.from.tz)}, ${NB.fmtTime(f.dep, f.from.tz)} · seat ${seat.id}</span>${text ? `<em class="trip-status">${text}</em>` : ''}</button>
          <button class="trip-remove" data-trip-remove="${ticket.pnr}" aria-label="Remove the ${f.from.city} to ${f.to.city} trip from this list" title="Remove from this list">×</button>
        </div>`;
      }).join('')}</div>`;
  }

  /* ---------- flight list ---------- */
  const minFare = (f) => Math.min(...Object.values(f.fares));
  const SORTS = {
    time: { label: 'Earliest', fn: (a, b) => a.dep - b.dep },
    price: { label: 'Cheapest', fn: (a, b) => minFare(a) - minFare(b) || a.dep - b.dep },
    duration: { label: 'Fastest', fn: (a, b) => a.blockMin - b.blockMin || a.dep - b.dep },
  };
  const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const dayFmt = (d, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }).format(new Date(d + 'T00:00:00Z'));
  /** Lowest fare for each of the 3 days either side of the chosen date. Days before
      today at the origin airport (NB.todayAt) have nothing on sale. */
  function fareCalendar() {
    const t0 = NB.todayAt(S.from.code);
    const days = [-3, -2, -1, 0, 1, 2, 3].map((n) => addDays(S.date, n));
    const now = new Date();
    const fares = days.map((d) => (d < t0 ? null : NB.lowestOpenFare(NB.searchFlights(S.from.code, S.to.code, d), now)));
    const best = Math.min(...fares.filter((f) => f != null));
    return days.map((d, i) => `<button class="day ${d === S.date ? 'on' : ''} ${fares[i] === best ? 'best' : ''}" data-day="${d}" ${fares[i] == null ? 'disabled' : ''} aria-pressed="${d === S.date}" aria-label="${dayFmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}${fares[i] == null ? '' : ', from ' + NB.money(fares[i])}">
        <span>${dayFmt(d, { weekday: 'short' })}</span><b>${dayFmt(d, { day: 'numeric' })}</b><em>${fares[i] == null ? '—' : NB.money(fares[i])}</em></button>`).join('');
  }
  /** Flights on the chosen day that can still be booked right now. */
  const openFlights = (now = new Date()) => S.flights.filter((f) => NB.isBookable(f, now));
  function flightCards() {
    // badges compare only the flights you can still book; closed ones stay listed, greyed out
    const now = new Date();
    const open = openFlights(now);
    const cheapest = Math.min(...open.map(minFare));
    const fastest = Math.min(...open.map((f) => f.blockMin));
    const co2s = S.flights.map((f) => NB.co2(f));
    const openCO2s = open.map((f) => NB.co2(f));
    const leastCO2 = Math.min(...openCO2s), mostCO2 = Math.max(...openCO2s);
    return S.flights.map((f, i) => ({ f, i })).sort((a, b) => SORTS[S.sort].fn(a.f, b.f)).map(({ f, i }, k) => {
      const min = minFare(f);
      if (!NB.isBookable(f, now)) {
        const gone = f.dep <= now ? 'Departed' : 'Booking closed';
        return `<button class="flight closed" data-i="${i}" style="animation-delay:${k * 70}ms" disabled aria-label="${f.number} at ${NB.fmtTime(f.dep, f.from.tz)}: ${gone.toLowerCase()}">
          <div class="ft-times"><b>${NB.fmtTime(f.dep, f.from.tz)}</b><span class="ft-line">${I.plane}</span><b>${NB.fmtTime(f.arr, f.to.tz)}${f.dayDiff ? `<sup>${f.dayDiff > 0 ? '+' : ''}${f.dayDiff}</sup>` : ''}</b></div>
          <div class="ft-meta"><span>${f.from.code}</span><span>${NB.fmtDur(f.blockMin)} · Nonstop</span><span>${f.to.code}</span></div>
          <div class="ft-foot"><span class="ac-tag">${f.aircraft.maker} ${f.aircraft.name}</span><span class="ft-num">${f.number}</span><span class="price closed-tag">${gone}</span></div>
        </button>`;
      }
      const greener = co2s[i] === leastCO2 && leastCO2 < mostCO2 * 0.95; // only flag a real difference
      const badges = (min === cheapest ? '<span class="badge">Cheapest</span>' : '') + (f.blockMin === fastest ? '<span class="badge fast">Fastest</span>' : '') + (greener ? '<span class="badge eco">Lowest CO₂</span>' : '');
      return `<button class="flight" data-i="${i}" style="animation-delay:${k * 70}ms">
          ${badges ? `<span class="badges">${badges}</span>` : ''}
          <div class="ft-times"><b>${NB.fmtTime(f.dep, f.from.tz)}</b><span class="ft-line">${I.plane}</span><b>${NB.fmtTime(f.arr, f.to.tz)}${f.dayDiff ? `<sup>${f.dayDiff > 0 ? '+' : ''}${f.dayDiff}</sup>` : ''}</b></div>
          <div class="ft-meta"><span>${f.from.code}</span><span>${NB.fmtDur(f.blockMin)} · Nonstop · <i class="co2 ${greener ? 'low' : ''}">${NB.fmtCO2(co2s[i])} CO₂</i></span><span>${f.to.code}</span></div>
          <div class="ft-foot"><span class="ac-tag">${f.aircraft.maker} ${f.aircraft.name}</span><span class="ft-num">${f.number}</span><span class="price">from<b>${NB.money(min)}</b></span></div>
        </button>`;
    }).join('');
  }

  /* ---------- views ---------- */
  const airportOpts = (sel) => Object.values(NB.airports).map((a) => `<option value="${a.code}" ${a.code === sel ? 'selected' : ''}>${a.city} · ${a.name}</option>`).join('');
  const POPULAR = [['JFK', 'LHR'], ['SFO', 'HND'], ['LHR', 'SIN'], ['DXB', 'SYD'], ['LAX', 'JFK'], ['CDG', 'HKG'], ['ORD', 'MIA']];

  const VIEWS = {
    search: () => `
      <div class="ph"><div><h2>Where to?</h2><p>Nonstop flights on Nimbus Air</p></div></div>
      <div class="route-row">
        <label class="field"><span>From</span><select id="from">${airportOpts(S.fromCode)}</select><em class="code" id="fromCode">${S.fromCode}</em></label>
        <button class="swap" id="swap" aria-label="Swap airports">${I.swap}</button>
        <label class="field"><span>To</span><select id="to">${airportOpts(S.toCode)}</select><em class="code" id="toCode">${S.toCode}</em></label>
      </div>
      <div class="grid-2">
        <label class="field"><span>Depart</span><input type="date" id="date" value="${S.date}" min="${NB.todayAt(S.fromCode)}"></label>
        <label class="field"><span>Travellers</span><input value="1 Adult" readonly></label>
      </div>
      ${tripRows()}
      ${recentChips()}
      <p class="section-label">Popular routes</p>
      <div class="chips">${POPULAR.map(([a, b]) => `<button class="chip" data-route="${a}-${b}"><b>${a}</b> → <b>${b}</b></button>`).join('')}</div>
      <button class="btn primary block" id="searchBtn">Search flights ${I.plane.replace('<svg', '<svg style="transform:rotate(90deg)"')}</button>`,

    flights: () => {
      const nOpen = openFlights().length, n = S.flights.length;
      const count = nOpen === n ? `${n} nonstop flights` : `${nOpen} of ${n} flights still on sale`;
      const next = addDays(S.date, 1);
      const none = nOpen ? '' : `<div class="note flights-note">${I.clock}<span>Every flight on ${NB.fmtDate(S.flights[0].dep, S.from.tz)} has left or closed for booking (it closes ${NB.bookingCutoffMin} minutes before departure). <button class="link-btn" data-day="${next}">See ${dayFmt(next, { weekday: 'short', day: 'numeric', month: 'short' })}</button></span></div>`;
      return `
      <div class="ph">${backBtn}<div style="flex:1"><h2>${S.from.code} → ${S.to.code}</h2><p>${NB.fmtDate(S.flights[0].dep, S.from.tz)} · ${count} · ${Math.round(S.flights[0].dist).toLocaleString()} km</p></div><button class="back" id="shareBtn" aria-label="Share a link to this search" title="Share a link to this search">${I.share}</button></div>
      <div class="fare-cal" id="fareCal" role="group" aria-label="Fares on nearby dates">${fareCalendar()}</div>
      ${none}
      <div class="sortbar" id="sort" role="group" aria-label="Sort flights"><span>Sort</span>${Object.entries(SORTS).map(([k, v]) => `<button class="chip ${k === S.sort ? 'on' : ''}" data-sort="${k}" aria-pressed="${k === S.sort}">${v.label}</button>`).join('')}</div>
      <div class="flights" id="flightList">${flightCards()}</div>
      <p class="fine">CO₂ figures are rough per-person estimates in Economy, based on distance and aircraft type.</p>`;
    },

    aircraft: () => {
      const f = S.flight, ac = f.aircraft;
      return `
      <div class="ph">${backBtn}<div style="flex:1"><h2>Meet your aircraft</h2><p>${f.number} · ${ac.maker} ${ac.name}${ac.nick ? ' ' + ac.nick : ''}</p></div></div>
      <p class="muted" style="margin:-6px 0 6px;line-height:1.5">${ac.blurb}</p>
      <p class="section-label" style="margin-top:14px">Pick a cabin and we'll take you inside</p>
      <div class="cabins">${ac.cabins.map((c, i) => `
        <button class="cabin" data-c="${c.id}" style="animation-delay:${i * 80}ms">
          <div class="cabin-top"><b>${c.name}</b><span class="price"><b>${NB.money(f.fares[c.id])}</b></span></div>
          <div class="cabin-cfg"><span><i class="sw" style="background:${NB.cabinColor[c.id]}"></i>${NB.cfgString(c)}</span><span>${c.id === 'J' && ac.body === 'wide' ? 'lie-flat' : Math.round(c.pitch * 39.37) + '" pitch'}</span><span class="co2">${NB.fmtCO2(NB.co2(f, c.id))} CO₂</span></div>
          <ul class="perks">${c.perks.map((p) => `<li>${p}</li>`).join('')}</ul>
          <span class="left">${f.left[c.id]} left at this fare</span>
        </button>`).join('')}</div>`;
    },

    seat: () => `
      <div class="ph">${backBtn}<div style="flex:1"><h2>Choose your seat</h2><p id="seatSub">${S.cabinName} · tap any open seat on the aircraft</p></div></div>
      <div class="chips" id="jump" style="margin-bottom:14px">${S.map.cabins.map((c) => `<button class="chip ${c.id === S.cabin ? 'on' : ''}" data-jump="${c.id}">${c.name}</button>`).join('')}</div>
      <div class="sortbar wrap" id="filters" role="group" aria-label="Show only these seats"><span>Show</span>${shownFilters().map(([k, v]) => `<button class="chip" data-filter="${k}" aria-pressed="false">${v.label}</button>`).join('')}</div>
      <p class="filter-count" id="filterCount" aria-live="polite"></p>
      ${sunNote()}
      <div id="seatCard" aria-live="polite"></div>
      <div class="row-actions"><button class="btn ghost" id="bestBtn">${I.spark} Pick the best seat for me</button></div>
      <p class="section-label">Legend</p>
      <div class="legend">
        <span><i class="lg-free"></i>Available</span><span><i class="lg-extra"></i>Extra legroom</span>
        <span><i class="lg-prem"></i>Premium cabin</span><span><i class="lg-taken"></i>Taken</span>
        <span><i class="lg-sel"></i>Your seat</span>
        ${Object.values(S.map.seats).some((s) => s.yours) ? '<span><i class="lg-yours"></i>Booked by you</span>' : ''}
      </div>
      <button class="btn primary block" id="toDetails" ${S.seat ? '' : 'disabled'}>Continue</button>`,

    details: () => `
      <div class="ph">${backBtn}<div style="flex:1"><h2>Who's flying?</h2><p>Enter names exactly as they appear on the passport</p></div></div>
      <div class="grid-2" style="margin-top:0">
        <label class="field"><span>First name</span><input id="first" autocomplete="given-name" maxlength="${NB.nameMax}" value="${esc(S.pax.first)}" placeholder="Ada"></label>
        <label class="field"><span>Last name</span><input id="last" autocomplete="family-name" maxlength="${NB.nameMax}" value="${esc(S.pax.last)}" placeholder="Lovelace"></label>
      </div>
      <label class="field" style="margin-top:8px"><span>Email for your e-ticket</span><input id="email" type="email" autocomplete="email" value="${esc(S.pax.email)}" placeholder="you@example.com"></label>
      <p class="section-label">Meal preference</p>
      <div class="chips" id="meals">${['Standard', 'Vegetarian', 'Vegan', 'Halal', 'Kosher', 'Gluten-free'].map((m) => `<button class="chip ${m === S.meal ? 'on' : ''}" data-meal="${m}">${m}</button>`).join('')}</div>
      <p class="section-label">Checked bags</p>
      <div class="stepper"><div class="lbl"><b>23 kg bags</b><span id="bagNote"></span></div><div class="ctl"><span class="bag-fee" id="bagFee" aria-live="polite"></span><button id="bagMinus" aria-label="Fewer bags">−</button><span id="bagN">${S.bags}</span><button id="bagPlus" aria-label="More bags">+</button></div></div>
      <button class="btn primary block" id="toReview">Review & pay</button>`,

    review: () => {
      const f = S.flight, t = totals();
      return `
      <div class="ph">${backBtn}<div style="flex:1"><h2>Review & pay</h2><p>One last look before we print your pass</p></div></div>
      <div class="summary">
        <div class="sum-row"><span>Flight</span><span>${f.number} · ${f.from.code} → ${f.to.code}</span></div>
        <div class="sum-row"><span>Departs</span><span>${NB.fmtDate(f.dep, f.from.tz)}, ${NB.fmtTime(f.dep, f.from.tz)}</span></div>
        <div class="sum-row"><span>Arrives</span><span>${NB.fmtDate(f.arr, f.to.tz)}, ${NB.fmtTime(f.arr, f.to.tz)}</span></div>
        <div class="sum-row"><span>Aircraft</span><span>${f.aircraft.maker} ${f.aircraft.name}</span></div>
        <div class="sum-row"><span>CO₂ estimate</span><span>${NB.fmtCO2(NB.co2(f, S.cabin))} per person</span></div>
        <div class="sum-row"><span>Passenger</span><span>${esc(S.pax.first)} ${esc(S.pax.last)}</span></div>
        <div class="sum-row"><span>Seat</span><span>${S.seat.id} · ${S.seat.type} · ${S.cabinName}</span></div>
        <div class="sum-row"><span>Meal</span><span>${S.meal}</span></div>
        <div class="sum-row"><span>Checked bags</span><span>${NB.bagSummary(S.cabin, S.bags)}</span></div>
      </div>
      ${timeNote()}
      <p class="section-label">Price</p>
      <div class="summary">
        <div class="sum-row"><span>${S.cabinName} fare</span><span>${NB.money(t.fare)}</span></div>
        <div class="sum-row"><span>Seat ${S.seat.id}</span><span>${t.seatFee ? NB.money(t.seatFee) : 'Included'}</span></div>
        <div class="sum-row"><span>Bags</span><span>${t.bagFee ? NB.money(t.bagFee) : 'Included'}</span></div>
        <div class="sum-row"><span>Taxes & fees</span><span>${NB.money(t.taxes)}</span></div>
        <div class="sum-row total"><span>Total</span><span>${NB.money(t.total)}</span></div>
      </div>
      <label class="check"><input type="checkbox" id="agree" checked> I accept the fare rules and conditions of carriage</label>
      <div class="note">${I.info}<span>Demo checkout: no payment is taken and no real ticket is issued.</span></div>
      <button class="btn primary block" id="payBtn">Confirm & pay ${NB.money(t.total)}</button>`;
    },

    board: () => '',
  };

  /** Local arrival time, how far the clocks move, and a short tip for adjusting. */
  function timeNote() {
    const f = S.flight, A = f.from, B = f.to;
    const shift = NB.timeShift(f), body = NB.bodyShift(shift);
    const hrs = (h) => { const n = Math.abs(h); return `${Number.isInteger(n) ? n : n.toFixed(1)} hour${n === 1 ? '' : 's'}`; };
    const day = f.dayDiff === 0 ? 'the same day' : f.dayDiff === 1 ? 'the next day'
      : f.dayDiff > 1 ? `${f.dayDiff} days after you leave` : 'the calendar day before you left';
    const land = `You land in ${B.city} at <b>${NB.fmtTime(f.arr, B.tz)} on ${NB.fmtDate(f.arr, B.tz)}</b>, ${day}.`;
    if (!shift) return `<div class="note time">${I.clock}<span>${land} No time change: ${B.city} and ${A.city} share a clock.</span></div>`;
    const clock = `${B.city} is <b>${hrs(shift)} ${shift > 0 ? 'ahead of' : 'behind'}</b> ${A.city}, so it'll feel like ${NB.fmtTime(f.arr, A.tz)} to your body.`;
    const other = Math.sign(body) !== Math.sign(shift) ? ` Across the date line that's like moving ${hrs(body)} ${body > 0 ? 'ahead' : 'back'}.` : '';
    const tip = Math.abs(body) < 3 ? 'A small change, so jet lag should be mild.'
      : body > 0 ? 'Moving the clock forward is usually harder: try to sleep on board, and get daylight early in the day once you arrive.'
      : 'Moving the clock back is usually easier: stay up until local evening, and get daylight in the afternoon.';
    return `<div class="note time">${I.clock}<span>${land} ${clock}${other} ${tip}</span></div>`;
  }

  function totals() {
    return NB.priceBreakdown(S.flight.fares[S.cabin], S.cabin, S.seat, S.bags);
  }

  /* ---------- seat helpers ---------- */
  function seatFeatures(s) {
    const ac = S.flight.aircraft;
    const f = [];
    if (s.extra) f.push(['Extra legroom', 1]);
    if (s.cabin === 'J') f.push([ac.body === 'wide' ? 'Lie-flat bed' : 'Recliner', 1], ['Direct aisle access', 1]);
    if (s.type === 'Window') f.push(['Window view', 0]);
    if (s.type === 'Aisle') f.push(['Easy aisle access', 0]);
    if (s.type === 'Middle') f.push(['Middle seat', 0]);
    if (s.exitRow) f.push(['Exit row · 15+', 0]);
    const w0 = ac.length * ac.wing.rootLE, w1 = w0 + ac.wing.root;
    if (s.y > w0 && s.y < w1 && s.type === 'Window') f.push(['Wing view', 0]);
    const cab = S.map.cabins.find((c) => c.id === s.cabin);
    if (s.row - cab.first < 3) f.push(['Front of cabin', 1]);
    if (s.y > ac.length * 0.68) f.push(['Quieter rear cabin', 0]);
    if (s.type === 'Window' && S.sun && S.sun.side) f.push([onSunnySide(s) ? 'Sunny side' : 'Shady side', 0]);
    return f;
  }
  function renderSeatCard() {
    const box = $('#seatCard');
    if (!box) return;
    const s = S.seat;
    if (!s) {
      box.className = 'seat-card empty';
      box.innerHTML = `<div>${I.seat}<div>Tap an open seat on the aircraft</div><div style="font-size:12px;margin-top:4px;color:var(--faint)">Scroll to walk the cabin · arrow keys move between seats</div></div>`;
      return;
    }
    box.className = 'seat-card';
    box.innerHTML = `
      <div class="seat-big"><div class="num">${s.id}</div><div class="what"><b>${s.type} seat</b><span>Row ${s.row} · ${s.cabinName}${s.tier && s.cabin === 'Y' ? ' · ' + s.tier : ''}</span></div></div>
      <div class="seat-price">${s.price ? '+' + NB.money(s.price) : 'Included'}<small>${s.price ? 'seat fee' : 'with fare'}</small></div>
      <div class="seat-feats">${seatFeatures(s).map(([t, g]) => `<span class="${g ? 'g' : ''}">${t}</span>`).join('')}</div>`;
  }
  function pickSeat(seat) {
    if (S.step !== 'seat') return;
    const changed = seat.cabin !== S.cabin;
    S.seat = seat;
    S.cabin = seat.cabin;
    S.cabinName = seat.cabinName;
    NB.Plane.select(seat.id);
    renderSeatCard();
    const btn = $('#toDetails');
    if (btn) btn.disabled = false;
    if (changed) {
      applyFilter();
      $$('#jump .chip').forEach((c) => c.classList.toggle('on', c.dataset.jump === seat.cabin));
      const sub = $('#seatSub');
      if (sub) sub.textContent = `${S.cabinName} · tap any open seat on the aircraft`;
    }
    syncPass();
  }
  /** True if seat s is on the side of the aircraft that gets the sun (only call when S.sun.side is set). */
  const onSunnySide = (s) => NB.seats.sunny(s, S.sun.side);
  /** Window letters for the left and right walls of the chosen cabin. */
  function sideLetters() {
    const row = S.map.rows.find((r) => r.cabin === S.cabin) || S.map.rows[0];
    return [row.seats[0].letter, row.seats[row.seats.length - 1].letter];
  }
  function sunNote() {
    const sun = S.sun;
    if (!sun) return '';
    if (sun.night) return `<div class="sun-note night">${I.moon}<span>Night flight: it's dark for most of the way, so neither side gets sun glare.</span></div>`;
    if (!sun.side) return `<div class="sun-note">${I.sun}<span>The sun swaps sides during this flight, so neither window side stays sunnier.</span></div>`;
    const [l, r] = sideLetters();
    const sunny = sun.side === 'left' ? `left (${l})` : `right (${r})`;
    const shady = sun.side === 'left' ? `right (${r})` : `left (${l})`;
    return `<div class="sun-note">${I.sun}<span>Sun on the <b>${sunny}</b> side for most of the daylight. Pick the ${shady} side for shade.</span></div>`;
  }
  const FILTERS = {
    window: { label: 'Window', noun: ['window seat', 'window seats'], test: (s) => s.type === 'Window' },
    aisle: { label: 'Aisle', noun: ['aisle seat', 'aisle seats'], test: (s) => s.type === 'Aisle' },
    legroom: { label: 'Extra legroom', noun: ['extra-legroom seat', 'extra-legroom seats'], test: (s) => s.extra || s.cabin === 'J' },
    free: { label: 'No seat fee', noun: ['free seat', 'free seats'], test: (s) => !s.price },
    // offered only when one side of the aircraft gets most of the sun (see sunNote)
    shade: { label: 'Shady window', noun: ['shady window seat', 'shady window seats'], test: (s) => s.type === 'Window' && !onSunnySide(s), when: () => !!(S.sun && S.sun.side) },
  };
  const shownFilters = () => Object.entries(FILTERS).filter(([, v]) => !v.when || v.when());
  // Choosing seats (open seats, the best one, arrow-key moves) lives in js/seats.js so it can be tested.
  const openSeats = (test) => NB.seats.open(S.map, S.cabin, test);
  function applyFilter() {
    const f = S.seatFilter && FILTERS[S.seatFilter];
    NB.Plane.filter(f ? f.test : null);
    $$('[data-filter]').forEach((b) => { const on = b.dataset.filter === S.seatFilter; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    const out = $('#filterCount');
    if (!out) return;
    const n = f ? openSeats(f.test).length : 0;
    out.textContent = f ? `${n} ${f.noun[n === 1 ? 0 : 1]} open in ${S.cabinName}` : '';
  }
  function bestSeat() {
    const f = S.seatFilter && FILTERS[S.seatFilter];
    // on a sunny flight, a window on the shady side beats an equally good one in the glare
    return NB.seats.best(S.map, S.cabin, f && f.test, S.sun && S.sun.side);
  }

  /** Arrow-key seat picking: left/right along the row, up/down to the nearest open seat in the next row. */
  function moveSeat(dx, dy) {
    const f = S.seatFilter && FILTERS[S.seatFilter];
    const next = NB.seats.move(S.map, S.cabin, S.seat, dx, dy, f && f.test);
    if (!next) return;
    NB.Plane.focusSeat(next.id);
    pickSeat(next);
  }

  /* ---------- bindings ---------- */
  const BIND = {
    search() {
      const from = $('#from'), to = $('#to');
      const sync = () => {
        S.fromCode = from.value; S.toCode = to.value;
        $('#fromCode').textContent = S.fromCode; $('#toCode').textContent = S.toCode;
        $('#date').min = NB.todayAt(S.fromCode); // dates are local to the departure airport
      };
      from.addEventListener('change', sync);
      to.addEventListener('change', sync);
      $('#date').addEventListener('change', (e) => { if (e.target.value) S.date = e.target.value; });
      $('#swap').addEventListener('click', (e) => { e.preventDefault(); [from.value, to.value] = [to.value, from.value]; sync(); });
      $$('[data-route]').forEach((b) => b.addEventListener('click', () => {
        const [a, c] = b.dataset.route.split('-');
        from.value = a; to.value = c; sync();
        $$('[data-route]').forEach((x) => x.classList.toggle('on', x === b));
      }));
      $$('[data-recent]').forEach((b) => b.addEventListener('click', () => {
        from.value = b.dataset.from; to.value = b.dataset.to; sync();
        if (b.dataset.date) { S.date = b.dataset.date; $('#date').value = S.date; }
        search();
      }));
      $$('[data-trip]').forEach((b) => b.addEventListener('click', () => openTrip(b.dataset.trip)));
      $$('[data-trip-remove]').forEach((b) => b.addEventListener('click', () => { NB.trips.remove(b.dataset.tripRemove); go('search'); }));
      const clear = $('#clearRecent');
      if (clear) clear.addEventListener('click', () => { clearRecent(); go('search'); });
      $('#searchBtn').addEventListener('click', search);
    },
    flights() {
      const bindCards = () => $$('.flight').forEach((b) => {
        const f = S.flights[+b.dataset.i];
        b.addEventListener('mouseenter', () => renderRoute(f));
        b.addEventListener('focus', () => renderRoute(f));
        b.addEventListener('click', () => chooseFlight(f));
      });
      bindCards();
      $$('[data-day]').forEach((b) => b.addEventListener('click', () => {
        if (b.dataset.day === S.date) return;
        S.date = b.dataset.day;
        S.flights = NB.searchFlights(S.from.code, S.to.code, S.date);
        renderRoute();
        setLink(true);
        go('flights');
      }));
      $('#shareBtn').addEventListener('click', shareSearch);
      $$('[data-sort]').forEach((b) => b.addEventListener('click', () => {
        S.sort = b.dataset.sort;
        $$('[data-sort]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
        $('#flightList').innerHTML = flightCards();
        bindCards();
      }));
    },
    aircraft() {
      $$('.cabin').forEach((b) => b.addEventListener('click', () => {
        if (busy) return;
        const c = S.flight.aircraft.cabins.find((k) => k.id === b.dataset.c);
        S.cabin = c.id; S.cabinName = c.name;
        S.bags = NB.defaultBags(c.id); // start with the bags this fare includes, never a paid one
        b.classList.add('on');
        NB.Plane.setMode('cabin', { cabin: c.id });
        go('seat');
      }));
    },
    seat() {
      renderSeatCard();
      if (S.seat) NB.Plane.select(S.seat.id);
      $$('#jump .chip').forEach((c) => c.addEventListener('click', () => NB.Plane.focusCabin(c.dataset.jump)));
      applyFilter();
      $$('[data-filter]').forEach((b) => b.addEventListener('click', () => {
        S.seatFilter = S.seatFilter === b.dataset.filter ? null : b.dataset.filter;
        applyFilter();
      }));
      $('#bestBtn').addEventListener('click', () => {
        const s = bestSeat();
        if (!s) return toast(S.seatFilter ? 'No open seats match that filter in this cabin' : 'No open seats left in this cabin');
        NB.Plane.focusSeat(s.id);
        pickSeat(s);
      });
      $('#toDetails').addEventListener('click', () => { if (S.seat) go('details'); });
    },
    details() {
      $('#bagNote').textContent = NB.bagNote(S.cabin, S.cabinName);
      ['first', 'last', 'email'].forEach((k) => $('#' + k).addEventListener('input', (e) => {
        S.pax[k] = k === 'email' ? e.target.value.trim() : NB.cleanName(e.target.value);
        markField(k, null);
        syncPass();
      }));
      $$('[data-meal]').forEach((b) => b.addEventListener('click', () => {
        S.meal = b.dataset.meal;
        $$('[data-meal]').forEach((x) => x.classList.toggle('on', x === b));
      }));
      const syncBags = () => {
        $('#bagN').textContent = S.bags;
        const fee = $('#bagFee');
        fee.textContent = NB.bagFeeLabel(S.cabin, S.bags);
        fee.classList.toggle('paid', NB.bagFee(S.cabin, S.bags) > 0);
        $('#bagMinus').disabled = S.bags <= 0;
        $('#bagPlus').disabled = S.bags >= NB.bagMax;
      };
      $('#bagMinus').addEventListener('click', () => { S.bags = NB.clampBags(S.bags - 1); syncBags(); });
      $('#bagPlus').addEventListener('click', () => { S.bags = NB.clampBags(S.bags + 1); syncBags(); });
      syncBags();
      $('#toReview').addEventListener('click', () => {
        const problems = NB.paxProblems(S.pax);
        const bad = ['first', 'last', 'email'].filter((k) => problems[k]);
        ['first', 'last', 'email'].forEach((k) => markField(k, problems[k]));
        if (!bad.length) return go('review');
        $('#' + bad[0]).focus();
        toast(bad.length === 1 ? problems[bad[0]] : 'Check the fields marked in red');
      });
      NB.Plane.filter(null);
      NB.Plane.focusSeat(S.seat.id);
    },
    review() {
      $('#agree').addEventListener('change', (e) => { $('#payBtn').disabled = !e.target.checked; });
      $('#payBtn').addEventListener('click', pay);
    },
  };

  /* ---------- transitions ---------- */
  function search() {
    if (S.fromCode === S.toCode) return toast('Pick two different airports');
    // a search date is the local date at the departure airport, so "today" is read there too
    const today = NB.todayAt(S.fromCode);
    if (!S.date || S.date < today) return toast(`Pick a departure date from today onwards (it's ${dayFmt(today, { day: 'numeric', month: 'short' })} in ${NB.airports[S.fromCode].city})`);
    saveRecent();
    S.from = NB.airports[S.fromCode];
    S.to = NB.airports[S.toCode];
    S.flights = NB.searchFlights(S.fromCode, S.toCode, S.date);
    NB.Globe.setRoute(S.from, S.to);
    renderRoute();
    NB.Sky.tilt(0.12);
    setLink(true);
    go('flights');
  }

  /* ---------- shareable search links: ?from=JFK&to=LHR&date=2026-12-22 ---------- */
  /** Keep the address bar in step with the search, so it can be copied, bookmarked or shared. */
  function setLink(on) {
    try { history.replaceState(null, '', on ? `?from=${S.fromCode}&to=${S.toCode}&date=${S.date}` : location.pathname); } catch (_) { /* blocked in some sandboxes */ }
  }
  /** The search a shared link asks for, if it names two different airports we fly to. */
  function linkedSearch() {
    const q = new URLSearchParams(location.search);
    const from = (q.get('from') || '').toUpperCase(), to = (q.get('to') || '').toUpperCase(), date = q.get('date') || '';
    if (!NB.airports[from] || !NB.airports[to] || from === to) return null;
    const real = NB.isDay(date), ok = real && date >= NB.todayAt(from);
    // stale: a real day that has passed; impossible: something like 2027-02-30
    return { from, to, date: ok ? date : null, stale: real && !ok, impossible: !!date && !real };
  }
  function shareSearch() {
    const url = location.href;
    const title = `Nimbus Air: ${S.from.city} to ${S.to.city}, ${dayFmt(S.date, { day: 'numeric', month: 'short' })}`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { navigator.share({ title, url }).catch(() => {}); return; }
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject())
      .then(() => toast('Link copied: it opens straight onto these flights'), () => toast(`Copy this link: ${esc(url)}`));
  }

  function chooseFlight(f) {
    if (busy) return;
    if (!NB.isBookable(f)) { toast(`Booking for ${f.number} has just closed`); go('flights'); return; } // the list was open a while
    busy = true;
    S.flight = f;
    S.map = NB.buildSeatMap(f.aircraft, f);
    NB.trips.markBooked(S.map, f); // a seat you already booked on this flight shows as taken
    S.cabin = null; S.seat = null; S.seatFilter = null;
    S.sun = NB.sunSide(f);
    renderRoute(f);
    renderAircraftCard();
    document.body.classList.add('diving');
    go('aircraft');
    NB.Sky.dive(() => {
      NB.Plane.build(f.aircraft, S.map, f);
      updateInsets();
      NB.Plane.setMode('arrive');
    }).then(() => {
      document.body.classList.remove('diving');
      busy = false;
    });
  }

  function pay() {
    if (busy) return;
    if (!NB.isBookable(S.flight)) return toast(`Sorry, booking for ${S.flight.number} closed ${NB.bookingCutoffMin} minutes before departure. Go back to pick another flight.`);
    busy = true;
    const btn = $('#payBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span> Issuing your boarding pass…';
    setTimeout(() => {
      S.ticket = NB.issueTicket(S.flight, S.seat, S.pax.last);
      const pnr = S.ticket.pnr;
      NB.trips.add(S);
      NB.Plane.setMode('depart');
      showPass();
      setTimeout(() => toast(`Booking confirmed · reference <b style="font-family:var(--mono);color:var(--accent)">${pnr}</b>`), 1600);
    }, 1400);
  }

  /** The final step: climb into the night sky and bring the issued pass (S.ticket) to the centre. */
  function showPass() {
    busy = true;
    setLink(false); // a refresh now opens the search page, where the trip is listed
    go('board');
    preparePrint(); // so the browser's own Print command also gets the pass
    startCountdown();
    NB.Sky.rise(true, () => NB.Plane.setMode('hidden')).then(() => { busy = false; });
    setTimeout(() => NB.Pass.setFull(true), 500);
  }

  /** Reopen the boarding pass of a trip listed on the search page. */
  function openTrip(pnr) {
    if (busy) return;
    const trip = NB.trips.list().find((t) => t.ticket.pnr === pnr);
    if (!trip) { go('search'); return; } // it landed, or was removed in another tab, while the list was open
    Object.assign(S, trip);
    showPass();
  }

  /* ---------- departure countdown ---------- */
  let countdownTimer = null;
  function startCountdown() {
    const el = $('#countdown'), f = S.flight, ticket = S.ticket;
    const board = NB.boardingTime(f);
    const sub = `until ${f.number} departs · boarding ${NB.fmtTime(board, f.from.tz)} at gate ${ticket.gate}`;
    const tick = () => {
      const s = Math.max(0, Math.floor((f.dep - Date.now()) / 1000));
      if (!s) { el.innerHTML = `<div class="cd-sub">${f.number} has departed</div>`; return stopCountdown(); }
      const parts = [[Math.floor(s / 86400), 'days'], [Math.floor(s / 3600) % 24, 'hrs'], [Math.floor(s / 60) % 60, 'min'], [s % 60, 'sec']];
      el.innerHTML = `<div class="cd-segs">${parts.map(([v, l]) => `<span class="cd-seg"><b>${String(v).padStart(2, '0')}</b><i>${l}</i></span>`).join('')}</div><div class="cd-sub">${sub}</div>`;
    };
    stopCountdown();
    tick();
    countdownTimer = setInterval(tick, 1000);
  }
  function stopCountdown() { clearInterval(countdownTimer); countdownTimer = null; }

  /** Hand a file to the browser as a download. */
  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** Download the finished boarding pass as a PNG. */
  function savePass() {
    if (!S.ticket) return;
    NB.Pass.toCanvas().toBlob((blob) => {
      if (!blob) return toast('Sorry, the image could not be created');
      download(blob, `nimbus-boarding-pass-${S.ticket.pnr}.png`);
      toast('Boarding pass saved as an image');
    }, 'image/png');
  }

  /* ---------- calendar event (.ics): built by js/ics.js ---------- */
  /** Download the flight as a calendar event, with a reminder 3 hours before departure. */
  function saveCalendar() {
    if (!S.ticket) return;
    download(new Blob([NB.ics.flightEvent(S)], { type: 'text/calendar;charset=utf-8' }), `nimbus-${S.flight.number.replace(/\s+/g, '')}-${S.ticket.pnr}.ics`);
    toast('Calendar event downloaded: open it to add the flight');
  }

  /* ---------- printing ---------- */
  /** Fill the print-only sheet with a sharp image of the issued pass, or clear it when there is none.
      Resolves once the image is ready to print. */
  function preparePrint() {
    const sheet = $('#printSheet');
    document.body.classList.toggle('can-print', !!S.ticket);
    if (!S.ticket) { sheet.innerHTML = ''; return Promise.resolve(); }
    const f = S.flight, A = f.from, B = f.to;
    const board = NB.boardingTime(f);
    sheet.innerHTML = `
      <img alt="Boarding pass for ${f.number}, seat ${S.seat.id}">
      <p>Booking reference <b>${S.ticket.pnr}</b> · ${esc(S.pax.first)} ${esc(S.pax.last)}</p>
      <p>${f.number} · ${A.city} (${A.code}) → ${B.city} (${B.code})</p>
      <p>Departs ${NB.fmtDate(f.dep, A.tz)} at ${NB.fmtTime(f.dep, A.tz)} · arrives ${NB.fmtDate(f.arr, B.tz)} at ${NB.fmtTime(f.arr, B.tz)} (local times)</p>
      <p>Boarding ${NB.fmtTime(board, A.tz)} at gate ${S.ticket.gate} · seat ${S.seat.id}, ${S.cabinName}</p>
      <p class="ps-fine">Nimbus Air demo booking: not valid for travel.</p>`;
    const img = $('img', sheet);
    const ready = new Promise((r) => { img.onload = img.onerror = r; });
    img.src = NB.Pass.toCanvas(4).toDataURL('image/png');
    return ready;
  }
  function printPass() {
    if (!S.ticket) return;
    preparePrint().then(() => window.print());
  }

  function reset() {
    if (busy) return;
    busy = true;
    Object.assign(S, { from: null, to: null, flights: [], flight: null, map: null, cabin: null, cabinName: null, seat: null, pax: { first: '', last: '', email: '' }, meal: 'Standard', bags: 0, ticket: null });
    preparePrint();
    NB.Pass.reset();
    stopCountdown();
    NB.Sky.rise(false).then(() => { busy = false; });
    setLink(false);
    go('search');
  }

  /* ---------- boot ---------- */
  NB.Sky.init($('#sky'));
  NB.Globe.init($('#globe'), (t) => NB.Profile.progress(t));
  NB.Profile.init($('#profile'));
  NB.Pass.init($('#pass'));
  NB.Plane.init($('#stage'), {
    pick: pickSeat,
    hover: (s, x, y) => {
      const tip = $('#tip');
      if (!s) { tip.classList.remove('on'); return; }
      const fee = s.yours ? '<span class="tk">Booked by you</span>' : s.taken ? '<span class="tk">Taken</span>' : s.price ? `<span class="tp">+$${s.price}</span>` : '<span class="tp">Included</span>';
      tip.innerHTML = `<b>${s.id}</b>${s.type} · ${s.cabinName}${s.extra ? ' · Extra legroom' : ''} · ${fee}`;
      tip.style.left = x + 'px';
      tip.style.top = y + 'px';
      tip.classList.add('on');
    },
  });
  $('#againBtn').addEventListener('click', reset);
  $('#saveBtn').addEventListener('click', savePass);
  $('#calBtn').addEventListener('click', saveCalendar);
  $('#printBtn').addEventListener('click', printPass);
  window.addEventListener('resize', updateInsets);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && S.step === 'search' && !busy && document.activeElement.tagName !== 'BUTTON') search();
    if (S.step === 'seat' && !busy && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (d) { e.preventDefault(); moveSeat(d[0], d[1]); }
      else if (e.key === 'Enter' && S.seat && document.activeElement === document.body) go('details');
    }
  });
  const linked = linkedSearch();
  if (linked) {
    // a shared link opens straight onto its flights
    S.fromCode = linked.from;
    S.toCode = linked.to;
    if (linked.date) S.date = linked.date;
    search();
    const shown = dayFmt(S.date, { day: 'numeric', month: 'long' });
    if (linked.stale) setTimeout(() => toast(`That link's date has passed, so here are flights for ${shown}`), 600);
    if (linked.impossible) setTimeout(() => toast(`That link's date isn't a real day, so here are flights for ${shown}`), 600);
  } else {
    // start from the last search, if this browser has one (and its date hasn't passed)
    const last = loadRecent()[0];
    if (last) {
      S.fromCode = last.from;
      S.toCode = last.to;
      if (last.date >= NB.todayAt(last.from)) S.date = last.date;
    }
    go('search');
  }
})();
