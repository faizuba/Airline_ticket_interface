/* ==========================================================
   Nimbus Air — booked trips, remembered in this browser
   Flights, seat maps and tickets are generated from seeds, so a
   trip is saved as the few choices that lead to it and rebuilt
   when it's opened.
   Kept apart from app.js so tests/index.html can check it.
   ========================================================== */
(function () {
  const NB = (window.NB = window.NB || {});
  const KEY = 'nimbus.trips';

  /** The ticket for a booking. The same flight, seat and last name always give the same one. */
  NB.issueTicket = (flight, seat, lastName) => {
    const rnd = NB.rng(NB.hash(flight.id + seat.id + lastName));
    const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const pnr = Array.from({ length: 6 }, () => (rnd() < 0.3 ? String(Math.floor(rnd() * 10)) : L[Math.floor(rnd() * L.length)])).join('');
    return { pnr, gate: 'ABCD'[Math.floor(rnd() * 4)] + (2 + Math.floor(rnd() * 46)), code: pnr + seat.id };
  };

  /** What gets saved for a booking. The email address is left out on purpose: the pass doesn't need it. */
  const pack = ({ flight: f, seat, pax }) => ({
    from: f.from.code, to: f.to.code, date: f.dateStr,
    number: f.number, dep: f.dep.toISOString(),
    seat: seat.id, first: pax.first, last: pax.last,
  });

  /** Rebuild the full booking from a saved record. Returns null if the record is damaged,
      or if that flight no longer exists (a change to data.js can alter the schedule). */
  function unpack(r) {
    const known = (code) => Object.keys(NB.airports).includes(code);
    if (!r || !known(r.from) || !known(r.to) || r.from === r.to) return null;
    if (!NB.isDay(r.date)) return null;
    if (typeof r.first !== 'string' || typeof r.last !== 'string') return null;
    const flight = NB.searchFlights(r.from, r.to, r.date).find((f) => f.number === r.number && f.dep.toISOString() === r.dep);
    if (!flight) return null;
    const map = NB.buildSeatMap(flight.aircraft, flight);
    const seat = Object.values(map.seats).find((s) => s.id === r.seat);
    if (!seat) return null;
    return {
      from: flight.from, to: flight.to, flight, map, seat,
      cabin: seat.cabin, cabinName: seat.cabinName,
      pax: { first: r.first, last: r.last, email: '' },
      ticket: NB.issueTicket(flight, seat, r.last),
    };
  }

  // Storage can be blocked or full. Then trips just aren't remembered.
  function read() {
    try {
      const list = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(list) ? list : [];
    } catch (_) { return []; }
  }
  function write(trips) {
    try { localStorage.setItem(KEY, JSON.stringify(trips.map(pack))); } catch (_) { /* not remembered */ }
  }

  /** Trips that haven't landed yet, soonest first. */
  const list = (now = new Date()) => read().map(unpack).filter((t) => t && t.flight.arr > now).sort((a, b) => a.flight.dep - b.flight.dep);
  const without = (trips, pnr) => trips.filter((t) => t.ticket.pnr !== pnr);
  /** Remember a booking. Landed and unreadable trips are cleared out at the same time. */
  const add = (booking, now) => write([...without(list(now), booking.ticket.pnr), booking]);
  const remove = (pnr, now) => write(without(list(now), pnr));

  /** Seats on this flight that you've already booked (trips still listed), marked taken in
      its seat map with yours: true, so the same seat can't be sold twice. Seat maps are
      generated from seeds and know nothing about bookings, so this is where they meet.
      Returns how many seats it marked. */
  const markBooked = (map, flight, now) => {
    let marked = 0;
    list(now).forEach((t) => {
      if (t.flight.id !== flight.id || !Object.prototype.hasOwnProperty.call(map.seats, t.seat.id)) return;
      const seat = map.seats[t.seat.id];
      seat.taken = true;
      seat.yours = true;
      marked++;
    });
    return marked;
  };

  /** How soon "soon" is: within this many hours of departure the list says when boarding starts. */
  const SOON_HOURS = 24;

  /** Where a listed trip is at `now`, for its row under Your trips: { stage, text }.
      stage is 'booked' (more than SOON_HOURS away; text is null, the row's date and time say it),
      'soon' (boarding time and gate), 'boarding' (from NB.boardingTime until departure),
      'in-air' (departed, landing time at the destination) or 'landed'.
      Times are local to the airport they happen at, like everywhere else. */
  const status = (trip, now = new Date()) => {
    const f = trip.flight, gate = trip.ticket.gate;
    const board = NB.boardingTime(f);
    if (now >= f.arr) return { stage: 'landed', text: 'Landed' };
    if (now >= f.dep) return { stage: 'in-air', text: `In the air · lands ${NB.fmtTime(f.arr, f.to.tz)} ${f.to.code} time` };
    if (now >= board) return { stage: 'boarding', text: `Boarding now at gate ${gate}` };
    if (f.dep - now <= SOON_HOURS * 3600000) return { stage: 'soon', text: `Boarding ${NB.fmtTime(board, f.from.tz)} at gate ${gate}` };
    return { stage: 'booked', text: null };
  };

  NB.trips = { KEY, pack, unpack, list, add, remove, markBooked, status, SOON_HOURS };
})();
