/* Tests for js/trips.js, the booked trips remembered in this browser. */
(() => {
  const NOW = new Date('2026-12-01T09:30:00Z');
  /** A booking like the one app.js holds after "Confirm & pay". */
  const book = (from, to, date, seatNo = 0, last = 'Lovelace') => {
    const flight = NB.searchFlights(from, to, date)[0];
    const seat = Object.values(NB.buildSeatMap(flight.aircraft, flight).seats).filter((s) => !s.taken)[seatNo];
    return { flight, seat, pax: { first: 'Ada', last, email: 'ada@example.com' }, ticket: NB.issueTicket(flight, seat, last) };
  };
  const pnrs = (now) => NB.trips.list(now).map((t) => t.ticket.pnr).join();
  /** Run fn with no saved trips, then put back whatever this browser had. */
  const trial = (name, fn) => test('trips: ' + name, () => {
    const had = localStorage.getItem(NB.trips.KEY);
    localStorage.removeItem(NB.trips.KEY);
    try { fn(); } finally {
      if (had === null) localStorage.removeItem(NB.trips.KEY); else localStorage.setItem(NB.trips.KEY, had);
    }
  });

  trial('a ticket depends only on flight, seat and last name', () => {
    const a = book('JFK', 'LHR', '2026-12-22');
    assert.ok(/^[A-Z0-9]{6}$/.test(a.ticket.pnr), a.ticket.pnr);
    assert.ok(/^[A-D]\d{1,2}$/.test(a.ticket.gate), a.ticket.gate);
    assert.equal(a.ticket.code, a.ticket.pnr + a.seat.id);
    assert.equal(book('JFK', 'LHR', '2026-12-22').ticket.pnr, a.ticket.pnr, 'same booking');
    assert.ok(book('JFK', 'LHR', '2026-12-22', 1).ticket.pnr !== a.ticket.pnr, 'another seat');
    assert.ok(book('JFK', 'LHR', '2026-12-22', 0, 'Hopper').ticket.pnr !== a.ticket.pnr, 'another name');
  });

  trial('a saved trip comes back the same', () => {
    const b = book('SFO', 'HND', '2026-12-22', 5);
    NB.trips.add(b, NOW);
    const [t] = NB.trips.list(NOW);
    assert.equal(JSON.stringify(t.ticket), JSON.stringify(b.ticket), 'ticket');
    assert.equal(t.flight.id, b.flight.id, 'flight');
    assert.equal(t.flight.dep.getTime(), b.flight.dep.getTime(), 'departure');
    assert.equal(t.seat.id, b.seat.id, 'seat');
    assert.equal(t.cabinName, b.seat.cabinName, 'cabin');
    assert.equal(`${t.pax.first} ${t.pax.last}`, 'Ada Lovelace', 'name');
  });

  trial('the email address is never stored', () => {
    NB.trips.add(book('JFK', 'LHR', '2026-12-22'), NOW);
    assert.equal(localStorage.getItem(NB.trips.KEY).includes('@'), false);
  });

  trial('listed soonest first, booking twice keeps one, and remove takes out only that trip', () => {
    const later = book('JFK', 'LHR', '2026-12-22'), sooner = book('ORD', 'MIA', '2026-12-10');
    NB.trips.add(later, NOW);
    NB.trips.add(sooner, NOW);
    NB.trips.add(later, NOW);
    assert.equal(pnrs(NOW), [sooner.ticket.pnr, later.ticket.pnr].join());
    NB.trips.remove(sooner.ticket.pnr, NOW);
    assert.equal(pnrs(NOW), later.ticket.pnr);
  });

  trial('a trip stays listed in the air and goes once it has landed', () => {
    const b = book('JFK', 'LHR', '2026-12-22');
    NB.trips.add(b, NOW);
    assert.equal(NB.trips.list(new Date(b.flight.arr - 1000)).length, 1, 'a second before landing');
    assert.equal(NB.trips.list(b.flight.arr).length, 0, 'landed');
  });

  trial('a seat you booked shows as taken (and yours) when you open the same flight again', () => {
    const b = book('JFK', 'LHR', '2026-12-22', 3);
    NB.trips.add(b, NOW);
    const map = NB.buildSeatMap(b.flight.aircraft, b.flight);
    assert.equal(map.seats[b.seat.id].taken, false, 'free before marking');
    assert.equal(NB.trips.markBooked(map, b.flight, NOW), 1);
    assert.equal(map.seats[b.seat.id].taken, true, 'taken after marking');
    assert.equal(map.seats[b.seat.id].yours, true, 'marked as yours');
    const others = Object.values(map.seats).filter((s) => s.id !== b.seat.id);
    assert.equal(others.some((s) => s.yours), false, 'no other seat is yours');
    const fresh = Object.values(NB.buildSeatMap(b.flight.aircraft, b.flight).seats);
    assert.equal(others.filter((s) => s.taken).length, fresh.filter((s) => s.taken && s.id !== b.seat.id).length, 'other seats unchanged');
  });

  trial('every booked seat on the flight is marked; other flights and days are left alone', () => {
    const one = book('JFK', 'LHR', '2026-12-22', 0), two = book('JFK', 'LHR', '2026-12-22', 7, 'Hopper');
    NB.trips.add(one, NOW);
    NB.trips.add(two, NOW);
    assert.equal(NB.trips.markBooked(NB.buildSeatMap(one.flight.aircraft, one.flight), one.flight, NOW), 2, 'same flight');
    const nextDay = NB.searchFlights('JFK', 'LHR', '2026-12-23')[0];
    assert.equal(NB.trips.markBooked(NB.buildSeatMap(nextDay.aircraft, nextDay), nextDay, NOW), 0, 'next day');
    const later = NB.searchFlights('JFK', 'LHR', '2026-12-22')[1];
    assert.equal(NB.trips.markBooked(NB.buildSeatMap(later.aircraft, later), later, NOW), 0, 'later flight that day');
  });

  trial('a removed or landed trip frees its seat again', () => {
    const b = book('JFK', 'LHR', '2026-12-22', 2);
    NB.trips.add(b, NOW);
    const mark = (now) => NB.trips.markBooked(NB.buildSeatMap(b.flight.aircraft, b.flight), b.flight, now);
    assert.equal(mark(b.flight.arr), 0, 'landed');
    assert.equal(mark(NOW), 1, 'still listed');
    NB.trips.remove(b.ticket.pnr, NOW);
    assert.equal(mark(NOW), 0, 'removed');
  });

  trial('damaged records are skipped and good ones are kept', () => {
    const good = NB.trips.pack(book('JFK', 'LHR', '2026-12-22'));
    const bad = [
      null, 7, 'x', {}, { ...good, from: 'XXX' }, { ...good, from: 'constructor' }, { ...good, to: good.from }, { ...good, date: '2026-99-99' }, { ...good, date: '2026-02-30' },
      { ...good, date: undefined }, { ...good, seat: '99Z' }, { ...good, seat: 'constructor' }, { ...good, last: 5 },
      { ...good, number: 'NX 1' }, { ...good, dep: '2026-12-22T00:00:00.000Z' },   // the schedule changed
    ];
    bad.forEach((r, i) => assert.equal(NB.trips.unpack(r), null, `bad record ${i}`));
    localStorage.setItem(NB.trips.KEY, JSON.stringify([...bad, good]));
    assert.equal(NB.trips.list(NOW).length, 1);
    for (const junk of ['not json', '{}', 'null', '5']) {
      localStorage.setItem(NB.trips.KEY, junk);
      assert.equal(NB.trips.list(NOW).length, 0, junk);
    }
  });
})();
